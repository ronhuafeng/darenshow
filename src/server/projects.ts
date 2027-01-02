import { z } from 'zod';
import { ASSISTANT } from '../domain/format.ts';
import { statusOf } from '../domain/jobs.ts';
import {
  demoProject,
  newProject,
  type Project,
  record,
} from '../domain/project.ts';
import { perform, refuse } from '../operations/define.ts';
import {
  isOperation,
  operation,
  type OperationName,
} from '../operations/index.ts';
import { Brief } from '../operations/projects.ts';
import { type Actor, audit, Denied, need, reach } from './access.ts';
import { type Db, json, type Query } from './db.ts';

export interface Loaded {
  project: Project;
  version: number;
}
export interface Saved extends Loaded {
  message: string;
  undoable: boolean;
}
/** 改动前的内容只留最近几次。 */
const KEEP = 24;

export async function load(
  query: Query,
  id: number,
  lock = false,
): Promise<Loaded> {
  const [row] = await query<{ doc: Project; version: number }>(
    `select doc, version from projects where id = $1${lock ? ' for update' : ''}`,
    [id],
  );
  if (!row) throw new Denied(404, '没有这个项目，或你没有参与。');
  return { project: row.doc, version: row.version };
}

export interface Change {
  member: number | null;
  actor: string;
  via: 'web' | 'agent' | 'worker';
  operation: string;
  message: string;
  before: Project | null;
  /** 后台推进了哪些寻人。 */
  jobs?: number[];
  key?: string | undefined;
}
/**
 * 项目内容没变，但导入名单或授权变了：推进版本号，让开着页面的人重新读取。
 * 不写改动记录，所以不算冲突，也不影响撤销。
 */
export const touch = (query: Query, ids: number[]) =>
  query(
    `update projects set version = version + 1 where id in
       (select jsonb_array_elements_text($1::text::jsonb)::integer)`,
    [json(ids)],
  );

/** 存下新内容、改动记录和待执行的寻人。调用前要锁住这一行。 */
export async function store(
  query: Query,
  id: number,
  version: number,
  next: Project,
  change: Change,
): Promise<number> {
  const now = version + 1;
  await query(
    'update projects set doc = $2::text::jsonb, version = $3, updated_at = now() where id = $1',
    [id, json(next), now],
  );
  await query(
    `insert into changes (project, version, member, actor, via, operation, message, before, jobs, request_key)
     values ($1, $2, $3, $4, $5, $6, $7, $8::text::jsonb,
       array(select jsonb_array_elements_text($9::text::jsonb)::integer), $10)`,
    [
      id,
      now,
      change.member,
      change.actor,
      change.via,
      change.operation,
      change.message,
      change.before && json(change.before),
      json(change.jobs ?? []),
      change.key ?? null,
    ],
  );
  await query(
    `update changes set before = null where project = $1 and before is not null
       and version <= (select version from changes where project = $1 and before is not null
         order by version desc offset $2 limit 1)`,
    [id, KEEP],
  );
  const running = json(
    // 任务换版后旧寻人不再执行；撤销改动、任务复原后会重新排上。
    next.studio.jobs
      .filter((j) => statusOf(next, j) === 'run')
      .map((j) => j.id),
  );
  await query(
    `delete from job_runs where project = $1
       and job not in (select jsonb_array_elements_text($2::text::jsonb)::integer)`,
    [id, running],
  );
  await query(
    `insert into job_runs (project, job)
     select $1::integer, jsonb_array_elements_text($2::text::jsonb)::integer
     on conflict do nothing`,
    [id, running],
  );
  return now;
}

interface ChangeRow {
  version: number;
  member: number | null;
  actor: string;
  operation: string;
  before: Project | null;
}
/** 最近一次由人或助手做的、还没撤销的改动。 */
const lastChange = async (
  query: Query,
  id: number,
  withDoc = false,
): Promise<ChangeRow | undefined> =>
  (
    await query<ChangeRow>(
      `select version, member, actor, operation${withDoc ? ', before' : ', null as before'}
       from changes where project = $1 and via <> 'worker' and not undone
         and operation <> 'undo' and before is not null
       order by version desc limit 1`,
      [id],
    )
  )[0];
export const undoable = async (
  query: Query,
  id: number,
  member: number,
): Promise<boolean> => (await lastChange(query, id))?.member === member;

/** 这一版之后有没有人或助手改过。后台推进寻人不算，操作本来就在最新内容上执行。 */
const changedByOthers = async (
  query: Query,
  id: number,
  version: number,
): Promise<boolean> =>
  (
    await query(
      `select 1 from changes where project = $1 and version > $2 and via <> 'worker' limit 1`,
      [id, version],
    )
  ).length > 0;

const whoOf = (actor: Actor): string =>
  actor.via === 'agent' ? ASSISTANT : actor.name;

export interface Request {
  /** 看着哪一版做的。不给时以最新为准。 */
  version?: number | undefined;
  /** 同一个键重复提交只生效一次。 */
  key?: string | undefined;
}
export async function operate(
  db: Db,
  actor: Actor,
  id: number,
  name: string,
  input: unknown,
  { version, key }: Request = {},
): Promise<Saved> {
  if (!isOperation(name)) throw new Denied(404, '没有这项操作。');
  const op = operation(name);
  return db.tx(async (query) => {
    await reach(query, actor, id);
    need(actor, op.role);
    const now = await load(query, id, true);
    if (key) {
      const [done] = await query<{ message: string }>(
        'select message from changes where project = $1 and request_key = $2',
        [id, key],
      );
      if (done)
        return {
          ...now,
          message: done.message,
          undoable: await undoable(query, id, actor.member),
        };
    }
    if (version !== undefined && (await changedByOthers(query, id, version)))
      throw new Denied(409, '内容刚被更新，已为你换成最新的，请再看一眼。');
    const { project, message } = perform(op, now.project, input, whoOf(actor));
    const next = await store(query, id, now.version, project, {
      member: actor.member,
      actor: whoOf(actor),
      via: actor.via,
      operation: name,
      message,
      before: now.project,
      key,
    });
    await audit(query, actor, name, 'project:' + id, 'done');
    return { project, version: next, message, undoable: true };
  });
}

/**
 * 撤销自己最近一次改动。后台在那之后推进的寻人和已记的取数费用保留，
 * 它们已经发生，不能当作没发生。
 */
export const undo = (db: Db, actor: Actor, id: number): Promise<Saved> =>
  db.tx(async (query) => {
    await reach(query, actor, id);
    need(actor, 'reviewer');
    const now = await load(query, id, true);
    const last = await lastChange(query, id, true);
    if (!last?.before) return refuse('当前没有可撤销的操作');
    if (last.member !== actor.member)
      return refuse(`上一步是${last.actor}做的，不能替对方撤销。`);
    const later = await query<{ jobs: number[] }>(
      `select jobs from changes where project = $1 and version > $2 and via = 'worker'`,
      [id, last.version],
    );
    const advanced = new Set(later.flatMap((r) => r.jobs));
    const created = now.project.studio.jobs.filter(
      (j) =>
        advanced.has(j.id) &&
        !last.before?.studio.jobs.some((b) => b.id === j.id),
    );
    if (created.length) return refuse('这次寻人已经开始执行，请改用「终止」。');
    const project = last.before;
    project.studio.jobs = project.studio.jobs.map((j) =>
      advanced.has(j.id)
        ? (now.project.studio.jobs.find((x) => x.id === j.id) ?? j)
        : j,
    );
    project.studio.charges = now.project.studio.charges;
    project.studio.next = now.project.studio.next;
    project.log = now.project.log;
    record(project, '撤销上次修改', actor.name);
    await query(
      'update changes set undone = true where project = $1 and version = $2',
      [id, last.version],
    );
    const version = await store(query, id, now.version, project, {
      member: actor.member,
      actor: actor.name,
      via: actor.via,
      operation: 'undo',
      message: '撤销上次修改',
      before: null,
    });
    await audit(query, actor, 'undo', 'project:' + id, 'done');
    return {
      project,
      version,
      message: '已恢复上一个版本',
      undoable: await undoable(query, id, actor.member),
    };
  });

export const NewProject = z.object({
  brief: Brief,
  templates: z.array(z.number().int().min(0).max(11)).max(12),
  client: z.string().trim().max(100).default(''),
});
async function insertProject(
  query: Query,
  organization: number,
  client: string,
  make: () => Project,
): Promise<number> {
  const [row] = await query<{ id: number }>(
    `insert into projects (organization, client, doc) values ($1, $2, '{}'::jsonb) returning id`,
    [organization, client],
  );
  const id = row?.id ?? 0;
  const doc = { ...make(), id };
  await query('update projects set doc = $2::text::jsonb where id = $1', [
    id,
    json(doc),
  ]);
  return id;
}
export const createProject = (
  db: Db,
  actor: Actor,
  { brief, templates, client }: z.output<typeof NewProject>,
): Promise<number> =>
  db.tx(async (query) => {
    need(actor, 'operator');
    const id = await insertProject(query, actor.organization, client, () =>
      newProject(brief, templates, actor.name),
    );
    await query('insert into project_members values ($1, $2)', [
      id,
      actor.member,
    ]);
    await audit(query, actor, 'create_project', 'project:' + id, 'done');
    return id;
  });
/** 开发环境的示例项目。 */
export const insertDemo = (
  query: Query,
  organization: number,
  client: string,
): Promise<number> => insertProject(query, organization, client, demoProject);

export async function listProjects(
  query: Query,
  actor: Actor,
): Promise<(Loaded & { undoable: boolean })[]> {
  const rows = await query<{ id: number; doc: Project; version: number }>(
    `select p.id, p.doc, p.version from projects p
     where p.organization = $1 and ($2 or exists (
       select 1 from project_members pm where pm.project = p.id and pm.member = $3))
     order by p.id`,
    [actor.organization, actor.role === 'admin', actor.member],
  );
  return Promise.all(
    rows.map(async ({ id, doc, version }) => ({
      project: doc,
      version,
      undoable: await undoable(query, id, actor.member),
    })),
  );
}

/** 输入里的数字，用人看得懂的话写出来。 */
const amounts: Record<
  string,
  (n: number, yuan: (n: number) => string) => string
> = {
  limit: (n) => `最多 ${n} 人`,
  max: (n, yuan) => '单价不超过 ' + yuan(n),
  cap: (n, yuan) => '费用上限 ' + yuan(n),
  price: (n, yuan) => '报价 ' + yuan(n),
  budget: (n, yuan) => '预算 ' + yuan(n),
};
/** 一项操作会带来什么，逐条写给人看。不落库，也不用「已完成」的说法。 */
export function preview(
  now: Project,
  name: OperationName,
  input: unknown,
  describe: (id: number | null) => string,
  yuan: (n: number) => string,
): { title: string; lines: string[] } {
  const op = operation(name);
  const { project: next } = perform(op, now, input, ASSISTANT);
  const lines: string[] = [];
  for (const t of next.tasks) {
    const old = now.tasks.find((x) => x.uid === t.uid);
    if (!old) continue;
    for (const [seat, label] of [
      ['lead', '主推'],
      ['alt', '备选'],
    ] as const)
      if (old[seat] !== t[seat])
        lines.push(
          `${t.title}：${label} ${describe(old[seat])} → ${describe(t[seat])}`,
        );
  }
  if (now.budget !== next.budget)
    lines.push(`预算上限 ${yuan(now.budget)} → ${yuan(next.budget)}`);
  const given = input as Record<string, unknown>;
  const task = now.tasks.find((t) => t.uid === given.uid)?.title;
  const who = typeof given.id === 'number' ? describe(given.id) : '';
  const about = [task, who].filter(Boolean).join('，');
  if (about) lines.push(about);
  // 新增或修改任务时，内容在 task 里。
  const fields = { ...given, ...(given.task as object | undefined) };
  for (const value of Object.values(fields))
    if (typeof value === 'string' && /[\u4e00-\u9fff]/.test(value))
      lines.push(value);
  if (!lines.some((x) => x.includes('→')))
    for (const [key, say] of Object.entries(amounts)) {
      const value = fields[key as keyof typeof fields];
      if (typeof value === 'number') lines.push(say(value, yuan));
    }
  return { title: op.title, lines };
}
