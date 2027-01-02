import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type GrantClaim, grantRef, type Grants } from '../domain/grants.ts';
import {
  type IdKind,
  type Origin,
  originNames,
  today,
} from '../domain/intake.ts';
import {
  type Fact,
  type FactData,
  type ImportedRow,
  matchPeople,
  type Need,
  type Person,
  usable,
} from '../domain/people.ts';
import type { Project, Task } from '../domain/project.ts';
import { refuse } from '../operations/define.ts';
import {
  factInputs,
  GrantInput,
  isFactKind,
  PeopleImport,
  readFact,
  readList,
} from '../operations/people.ts';
import { type Actor, audit, Denied, need, reach } from './access.ts';
import { type Db, json, type Query } from './db.ts';
import { openGrants, saveGrants } from './grants.ts';
import { samplePeople } from './sample-people.ts';

interface PersonRow {
  id: number;
  name: string;
  demo: boolean;
  claim: GrantClaim;
  data: {
    idKind: IdKind;
    account: string;
    src: Origin;
    captured: string;
    batch: string;
  };
}
interface FactRow {
  id: number;
  person: number;
  project: number | null;
  title: string | null;
  seen: boolean;
  member: number | null;
  by: string | null;
  voided: string | null;
  at: Date;
  data: FactData;
}

/** 本组织的达人。没有有效授权的人只给身份，不给任何记录。 */
async function listPeople(
  query: Query,
  actor: Actor,
  grants: Grants,
): Promise<Person[]> {
  const rows = await query<PersonRow>(
    'select id, name, demo, claim, data from people where organization = $1 order by id',
    [actor.organization],
  );
  const facts = new Map<number, Fact[]>();
  for (const f of await query<FactRow>(
    `select f.id, f.person, f.project, pr.doc->>'title' as title, f.member, u.name as by,
       v.name as voided, f.at, f.data,
       ($2 or exists (select 1 from project_members pm
         where pm.project = f.project and pm.member = $3)) as seen
     from facts f join people p on p.id = f.person
     left join projects pr on pr.id = f.project
     left join users u on u.id = f.member left join users v on v.id = f.voided_by
     where p.organization = $1 order by f.id`,
    [actor.organization, actor.role === 'admin', actor.member],
  )) {
    const list = facts.get(f.person) ?? [];
    list.push({
      id: f.id,
      by: f.by ?? '',
      at: new Date(f.at).toISOString(),
      project: f.seen ? f.project : null,
      projectTitle:
        f.project === null ? '' : f.seen ? (f.title ?? '') : '其他项目',
      voidedBy: f.voided ?? '',
      mine: actor.role === 'admin' || f.member === actor.member,
      data: f.data,
    });
    facts.set(f.person, list);
  }
  return rows.map(({ data, ...p }) => {
    const blocked = grants.blockReason(p.claim, p.demo, today());
    return {
      ...p,
      ...data,
      blocked,
      facts: blocked ? [] : (facts.get(p.id) ?? []),
    };
  });
}

export async function peopleView(db: Db, actor: Actor) {
  need(actor, 'reviewer');
  const { grants } = await openGrants(db.query, actor.organization);
  const [row] = await db.query<{ version: number }>(
    'select people_version as version from organizations where id = $1',
    [actor.organization],
  );
  return {
    version: row?.version ?? 0,
    people: await listPeople(db.query, actor, grants),
  };
}

/** 让开着达人库的人重新读取。 */
export const touchPeople = (query: Query, organization: number) =>
  query(
    'update organizations set people_version = people_version + 1 where id = $1',
    [organization],
  );

const At = z.object({ person: z.number().int() });
const Void = z.object({ fact: z.number().int() });
const roleFor = (action: string) =>
  isFactKind(action)
    ? factInputs[action].role
    : action === 'remove'
      ? 'admin'
      : action === 'void'
        ? 'reviewer'
        : 'operator';

export interface PeopleChanged {
  message: string;
  rows?: ImportedRow[];
}
/** 导入、登记授权、记录和作废。 */
export const changePeople = (
  db: Db,
  actor: Actor,
  action: string,
  body: unknown,
): Promise<PeopleChanged> =>
  db.tx(async (query) => {
    need(actor, roleFor(action));
    const org = actor.organization;
    // 与撤权排队进行，刚撤的授权不会又被记录用上。
    await query('select 1 from organizations where id = $1 for update', [org]);
    const done = async (
      message: string,
      object: string,
    ): Promise<PeopleChanged> => {
      await touchPeople(query, org);
      await audit(query, actor, 'people_' + action, object, 'done');
      return { message };
    };
    const find = async (id: number): Promise<PersonRow> => {
      const [row] = await query<PersonRow>(
        'select id, name, demo, claim, data from people where id = $1 and organization = $2',
        [id, org],
      );
      if (!row) throw new Denied(404, '这位达人已不在库里。');
      return row;
    };

    if (isFactKind(action)) {
      const { person, project, data } = readFact(action, body);
      const row = await find(person);
      if (project !== null) await reach(query, actor, project);
      const { grants } = await openGrants(query, org);
      const why = grants.blockReason(row.claim, row.demo, today());
      if (why) refuse(`${why}，请先登记有效授权。`);
      await query(
        `insert into facts (person, project, member, kind, data)
         values ($1, $2, $3, $4, $5::text::jsonb)`,
        [person, project, actor.member, action, json(data)],
      );
      return done('已记下', 'person:' + person);
    }
    switch (action) {
      case 'import': {
        const input = PeopleImport.parse(body);
        if (input.src === 'demo') refuse('教学样例请用「放入教学样例」。');
        const existing = await query<{
          key: string;
          name: string;
          demo: boolean;
        }>('select key, name, demo from people where organization = $1', [org]);
        if (existing.some((p) => p.demo))
          refuse('教学样例和业务资料不能混放，请先移除教学样例。');
        const { fresh, rows } = readList(
          input,
          existing.map(({ key, name }) => ({
            key,
            nick: name,
            n: 0,
            id: '',
            kind: 'old',
            issue: '',
          })),
        );
        const src: Origin = input.src;
        const batch = input.batch || `${originNames[src]} ${input.captured}`;
        await query(
          `insert into people (organization, key, name, data)
           select $1, r->>'key', r->>'name', r->'data'
           from jsonb_array_elements($2::text::jsonb) as r`,
          [
            org,
            json(
              fresh.map((r) => ({
                key: r.key,
                name: r.nick,
                data: {
                  idKind: r.kind,
                  account: r.id,
                  src,
                  captured: input.captured,
                  batch,
                },
              })),
            ),
          ],
        );
        await query(
          `insert into people_imports (organization, member, batch, rows)
           values ($1, $2, $3, $4::text::jsonb)`,
          [org, actor.member, batch, json(rows)],
        );
        const result = await done(
          `新增 ${fresh.length} 人，其余 ${rows.length - fresh.length} 行没有放入`,
          'people',
        );
        return { ...result, rows };
      }
      case 'grant': {
        const { person, claim } = GrantInput.parse(body);
        const row = await find(person);
        const next: GrantClaim = {
          ...claim,
          rights: grantRef(claim.rights),
          grantStatus: 'active',
        };
        const { grants, before, ...maps } = await openGrants(query, org);
        if (grants.revoked(next, row.demo))
          refuse('该编号已撤权，请核实新的授权。');
        grants.register(next, row.demo, today());
        const why = grants.blockReason(next, row.demo, today());
        if (why) refuse(why + '，没有保存。');
        await saveGrants(query, org, maps, before);
        await query(
          'update people set claim = $2::text::jsonb, grant_ref = $3 where id = $1',
          [person, json(next), next.rights],
        );
        return done('已登记授权，可以参与匹配', 'person:' + person);
      }
      case 'void': {
        const { fact } = Void.parse(body);
        const [row] = await query<{ person: number; member: number | null }>(
          `select f.person, f.member from facts f join people p on p.id = f.person
           where f.id = $1 and p.organization = $2 and f.voided_at is null`,
          [fact, org],
        );
        if (!row) throw new Denied(404, '这条记录已经作废或不存在。');
        if (row.member !== actor.member) need(actor, 'admin');
        await query(
          'update facts set voided_by = $2, voided_at = now() where id = $1',
          [fact, actor.member],
        );
        return done('已作废，记录仍保留', 'person:' + row.person);
      }
      case 'remove': {
        const { person } = At.parse(body);
        await find(person);
        await query('delete from people where id = $1', [person]);
        return done('已移除这位达人和全部记录', 'person:' + person);
      }
      case 'samples':
        return addSamples();
      case 'clear_samples':
        await query('delete from people where organization = $1 and demo', [
          org,
        ]);
        return done('已移除教学样例', 'people');
      default:
        return refuse('没有这项操作。');
    }

    async function addSamples(): Promise<PeopleChanged> {
      const [any] = await query(
        'select 1 from people where organization = $1 limit 1',
        [org],
      );
      if (any) refuse('达人库里已有人，不放入教学样例。');
      const { grants, before, ...maps } = await openGrants(query, org);
      for (const s of samplePeople()) {
        const claim: GrantClaim = s.granted
          ? {
              // 撤过的编号不能再用，所以每次换新的。
              rights: 'G-DEMO1' + randomUUID().slice(0, 8).toUpperCase(),
              grantStatus: 'active',
              grantUntil: s.until,
              checked: 'on',
              allowReview: 'on',
              allowModel: 'on',
            }
          : {};
        if (s.granted) grants.register(claim, true, today());
        const [row] = await query<{ id: number }>(
          `insert into people (organization, key, name, demo, grant_ref, claim, data)
           values ($1, $2, $3, true, $4, $5::text::jsonb, $6::text::jsonb) returning id`,
          [
            org,
            'star|' + s.account,
            s.name,
            claim.rights ?? '',
            json(claim),
            json({
              idKind: 'star',
              account: s.account,
              src: 'demo',
              captured: today(),
              batch: '教学样例',
            }),
          ],
        );
        for (const data of s.facts)
          await query(
            'insert into facts (person, member, kind, data) values ($1, $2, $3, $4::text::jsonb)',
            [row?.id, actor.member, data.kind, json(data)],
          );
      }
      await saveGrants(query, org, maps, before);
      return done('已放入 6 位虚构达人', 'people');
    }
  });

/**
 * 给助手看的匹配情况。只含授权明确允许模型分析的人，
 * 用编号指代，不给昵称、平台标识和人写的文字。
 */
export async function peopleForAgent(
  query: Query,
  actor: Actor,
  p: Project,
  t: Task,
  max: number,
) {
  const { grants } = await openGrants(query, actor.organization);
  const people = await listPeople(query, actor, grants);
  const day = today();
  const ready = people.filter((x) => usable(x, day));
  const readable = ready.filter((x) => x.claim.allowModel === 'on');
  const wanted: Need = {
    project: p.id,
    ability: t.codes[2],
    max,
    date: p.date,
  };
  return {
    in_library: people.length,
    without_valid_grant: people.length - ready.length,
    hidden_from_model: ready.length - readable.length,
    people: matchPeople(readable, wanted, day)
      .slice(0, 20)
      .map(({ person, fit }) => ({
        person: person.id,
        answer: fit.answer,
        proven_works: fit.proven,
        conditions: fit.conditions.map((c) => ({
          what: c.label,
          answer: c.answer,
          why: c.why,
        })),
      })),
    note: '按先看谁排序，不是分数。用编号指代达人，在「达人库」页能看到对应的人。unknown 是还没有资料，不等于不符合。',
  };
}
