import { z } from 'zod';
import {
  createGrants,
  grantRef,
  type Grants,
  isGrantRef,
} from '../domain/grants.ts';
import { GRANT_PREFIX } from '../domain/grants.ts';
import { assess, type IntakeRow, intakeScope } from '../domain/intake.ts';
import type { Project, Task } from '../domain/project.ts';
import { refuse, taskOf } from '../operations/define.ts';
import {
  ImportInput,
  importRows,
  ProofInput,
  saveRowProof,
} from '../operations/intake.ts';
import { type Actor, audit, need, reach } from './access.ts';
import { type Db, json, type Query } from './db.ts';
import { load, touch } from './projects.ts';

interface GrantRow {
  ref: string;
  demo: boolean;
  policy: string | null;
  revoked: boolean;
}
const DEMO_PREFIX = 'demo.';
/** 本组织的授权，做成规则函数要用的键值形式。 */
async function grantsOf(
  query: Query,
  organization: number,
): Promise<{ business: Map<string, string>; demos: Map<string, string> }> {
  const business = new Map<string, string>();
  const demos = new Map<string, string>();
  for (const g of await query<GrantRow>(
    'select ref, demo, policy, revoked_at is not null as revoked from grants where organization = $1',
    [organization],
  )) {
    const [map, key] = g.demo
      ? [demos, DEMO_PREFIX + g.ref]
      : [business, GRANT_PREFIX + g.ref];
    if (g.policy !== null) map.set(key, g.policy);
    if (g.revoked) map.set(key + '.revoked', 'revoked');
  }
  return { business, demos };
}
const open = (business: Map<string, string>, demos: Map<string, string>) =>
  createGrants(
    {
      getItem: (k) => business.get(k) ?? null,
      setItem: (k, v) => void business.set(k, v),
    },
    demos,
  );

/** 所有撤过的编号，demo 也在内。撤权后任何版本都读不到引用它的行。 */
const LIVE = `not exists (select 1 from grants g
  where g.organization = $2 and g.ref = r.grant_ref and g.demo = r.demo
    and g.revoked_at is not null)`;
export async function rowsOf(
  query: Query,
  organization: number,
  project: number,
  scope?: string,
): Promise<Record<string, IntakeRow[]>> {
  const rows = await query<{ scope: string; data: IntakeRow }>(
    `select r.scope, r.data from intake_rows r where r.project = $1 and ${LIVE}
       and ($3::text is null or r.scope = $3) order by r.position`,
    [project, organization, scope ?? null],
  );
  const grouped: Record<string, IntakeRow[]> = {};
  for (const { scope: at, data } of rows) (grouped[at] ??= []).push(data);
  return grouped;
}
export async function intakeView(db: Db, actor: Actor, project: number) {
  await reach(db.query, actor, project);
  need(actor, 'reviewer');
  const { business, demos } = await grantsOf(db.query, actor.organization);
  return {
    rows: await rowsOf(db.query, actor.organization, project),
    grants: [...business],
    demos: [...demos],
  };
}

const At = z.object({ uid: z.number().int() });
const Withdraw = z.object({
  grant: z.string(),
  demo: z.boolean().default(false),
});

/** 导入、核验、移除、清空和撤权。返回一句结果。 */
export const changeIntake = (
  db: Db,
  actor: Actor,
  id: number,
  action: string,
  body: unknown,
): Promise<string> =>
  db.tx(async (query) => {
    await reach(query, actor, id);
    need(actor, action === 'withdraw' ? 'reviewer' : 'operator');
    const org = actor.organization;
    // 同组织的登记和撤权排队进行，登记不会盖过刚提交的撤权。
    await query('select 1 from organizations where id = $1 for update', [org]);
    const done = async (
      message: string,
      object = 'project:' + id,
      touched: number[] = [],
    ) => {
      await touch(query, [id, ...touched]);
      await audit(query, actor, 'intake_' + action, object, 'done');
      return message;
    };
    if (action === 'withdraw') {
      const { grant, demo } = Withdraw.parse(body);
      const ref = grantRef(grant);
      if (!isGrantRef(ref))
        return refuse('编号格式应为 G- 加至少六位字母或数字，含至少一个数字。');
      await query(
        `insert into grants (organization, ref, demo, revoked_at) values ($1, $2, $3, now())
         on conflict (organization, ref, demo)
         do update set revoked_at = coalesce(grants.revoked_at, now())`,
        [org, ref, demo],
      );
      const removed = await query<{ project: number }>(
        `delete from intake_rows r using projects p
         where p.id = r.project and p.organization = $1 and r.grant_ref = $2 and r.demo = $3
         returning r.project`,
        [org, ref, demo],
      );
      return done(
        '已撤权，本组织所有引用此编号的版本已停止使用。已下载的文件须另行处理。',
        'grant:' + ref,
        removed.map((r) => r.project),
      );
    }
    const { uid } = At.parse(body);
    const { project } = await load(query, id, true);
    const scope = intakeScope(project, taskOf(project, uid));
    const rows = (await rowsOf(query, org, id, scope))[scope] ?? [];
    const save = async (next: IntakeRow[]) => {
      await query('delete from intake_rows where project = $1 and scope = $2', [
        id,
        scope,
      ]);
      await query(
        `insert into intake_rows (project, scope, key, position, grant_ref, demo, data)
         select $1, $2, r.data->>'key', r.at, coalesce(r.data->'proof'->>'rights', ''),
           r.data->>'src' = 'demo', r.data
         from jsonb_array_elements($3::text::jsonb) with ordinality as r(data, at)`,
        [id, scope, json(next)],
      );
    };
    switch (action) {
      case 'import': {
        const result = importRows(rows, ImportInput.parse(body));
        await save(result.rows);
        return done(
          `已导入 ${result.added} 条${result.skipped.length ? `，跳过 ${result.skipped.length} 条` : ''}，暂不参与模拟组单。`,
        );
      }
      case 'proof': {
        const input = ProofInput.parse(body);
        const { business, demos } = await grantsOf(query, org);
        const before = new Map([...business, ...demos]);
        const grants = open(business, demos);
        const next = saveRowProof(rows, input, grants);
        for (const [map, demo, prefix] of [
          [business, false, GRANT_PREFIX],
          [demos, true, DEMO_PREFIX],
        ] as const)
          for (const [key, policy] of map)
            if (!before.has(key))
              await query(
                `insert into grants (organization, ref, demo, policy) values ($1, $2, $3, $4)
                 on conflict do nothing`,
                [org, key.slice(prefix.length), demo, policy],
              );
        await save(next);
        const saved = next.find((x) => x.key === input.key);
        if (!saved) return done('该编号已撤权，这条记录已移除。');
        const result = assess(saved, taskOf(project, uid), grants);
        return done(result.blocked || '已保存 · ' + result.status);
      }
      case 'remove': {
        const { key } = z.object({ key: z.string() }).parse(body);
        await save(rows.filter((x) => x.key !== key));
        return done('已移除');
      }
      case 'clear':
        await save([]);
        return done('已清空本题');
      default:
        return refuse('没有这项操作。');
    }
  });

/**
 * 给助手看的名单情况：只有数量和缺口。
 * 授权明确允许模型分析的行才给出指标，仍不含昵称和平台标识。
 */
export async function intakeForAgent(
  query: Query,
  organization: number,
  p: Project,
  t: Task,
) {
  const scope = intakeScope(p, t);
  const rows = (await rowsOf(query, organization, p.id, scope))[scope] ?? [];
  const { business, demos } = await grantsOf(query, organization);
  const grants: Grants = open(business, demos);
  const missing: Record<string, number> = {};
  const counts: Record<string, number> = {};
  const readable = [];
  for (const [i, row] of rows.entries()) {
    const r = assess(row, t, grants);
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    for (const x of r.missing) missing[x] = (missing[x] ?? 0) + 1;
    if (!r.blocked && row.proof.allowModel === 'on')
      readable.push({
        row: i + 1,
        status: r.status,
        score: r.score,
        average_plays: r.avg,
        cpm: r.cpm,
        fee: row.proof.fee,
        region: row.proof.region,
        missing: r.missing,
      });
  }
  return {
    total: rows.length,
    counts,
    missing,
    readable,
    note: '昵称和平台标识不提供给助手；没有模型分析许可的行只计数。',
  };
}
