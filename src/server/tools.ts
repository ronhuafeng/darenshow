import { z } from 'zod';
import { nameOf } from '../domain/creators.ts';
import { money } from '../domain/format.ts';
import type { Project } from '../domain/project.ts';
import { allows, Refused, taskOf } from '../operations/define.ts';
import {
  isOperation,
  operation,
  type OperationName,
  operations,
} from '../operations/index.ts';
import { type Read, reads } from '../operations/reads.ts';
import { type Actor, audit, Denied, need, reach } from './access.ts';
import { type Db, json } from './db.ts';
import { intakeForAgent } from './intake.ts';
import { peopleForAgent } from './people.ts';
import { load, operate, preview } from './projects.ts';

export interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
}
const INTAKE = 'intake_status';
const IntakeInput = z.object({
  uid: z.number().int().describe('拍摄任务的 uid'),
});
const PEOPLE = 'match_people';
const PeopleInput = z.object({
  uid: z.number().int().describe('拍摄任务的 uid'),
  max: z.number().min(0).default(0).describe('单条最高价，单位元；0 为不限'),
});
const schema = (s: z.ZodType): Record<string, unknown> => {
  const { $schema: _, ...rest } = z.toJSONSchema(s, { io: 'input' });
  return rest;
};

/** 授权 L1 只能查；L2 起可以提出改动；只能由人做的操作从不列出。 */
export async function listTools(
  db: Db,
  actor: Actor,
  id: number,
): Promise<Tool[]> {
  await reach(db.query, actor, id);
  const { project } = await load(db.query, id);
  const list: Tool[] = Object.entries(reads).map(([name, r]) => ({
    name,
    title: r.title,
    description: r.title + '。' + r.hint,
    inputSchema: schema(r.input),
    readOnly: true,
  }));
  list.push({
    name: INTAKE,
    title: '名单核验情况',
    description:
      '名单核验情况。一条任务的抖音导入名单有多少条、各缺什么。只有数量，不含昵称和标识。',
    inputSchema: schema(IntakeInput),
    readOnly: true,
  });
  list.push({
    name: PEOPLE,
    title: '从达人库找人',
    description:
      '从达人库找人。按一条拍摄任务，列出真实达人库里先看谁、各符合什么、还不知道什么。用编号指代，不含昵称。search_creators 查的是虚构的演示达人，不是这个库。',
    inputSchema: schema(PeopleInput),
    readOnly: true,
  });
  if (project.studio.level === 1) return list;
  for (const [name, op] of Object.entries(operations)) {
    if (op.agent === 'never' || !allows(actor.role, op.role)) continue;
    const direct = project.studio.level >= 3 && op.agent === 'draft';
    list.push({
      name,
      title: op.title,
      description: `${op.title}。${op.hint}${direct ? '会直接生效，可以撤销。' : '不会直接生效，先交给用户确认。'}`,
      inputSchema: schema(op.input),
      readOnly: false,
    });
  }
  return list;
}

/** L3 只能在原预算内调整，要加预算仍须人确认。 */
function raisesBudget(
  p: Project,
  name: OperationName,
  input: unknown,
): boolean {
  const { budget, cap } = input as { budget?: number; cap?: number };
  return (
    (name === 'apply_lineup' && (budget ?? 0) > p.budget) ||
    (name === 'apply_strategy' && (cap ?? 0) > p.budget)
  );
}

/** 执行一次工具调用，返回给模型看的内容。 */
export async function callTool(
  db: Db,
  actor: Actor,
  id: number,
  name: string,
  input: unknown,
): Promise<unknown> {
  await reach(db.query, actor, id);
  const { project, version } = await load(db.query, id);
  if (name === INTAKE) {
    need(actor, 'reviewer');
    const { uid } = IntakeInput.parse(input);
    return intakeForAgent(
      db.query,
      actor.organization,
      project,
      taskOf(project, uid),
    );
  }
  if (name === PEOPLE) {
    need(actor, 'reviewer');
    const { uid, max } = PeopleInput.parse(input);
    return peopleForAgent(db.query, actor, project, taskOf(project, uid), max);
  }
  if (Object.hasOwn(reads, name)) {
    const r = reads[name as keyof typeof reads] as unknown as Read;
    return r.run(project, r.input.parse(input));
  }
  if (!isOperation(name) || operation(name).agent === 'never') {
    await audit(db.query, actor, name, 'project:' + id, 'refused');
    throw new Denied(403, '这件事只能由人在页面上做，请告诉用户在哪里完成。');
  }
  const { level } = project.studio;
  if (level === 1) throw new Denied(403, '当前授权为只读，不能提出改动。');
  const op = operation(name);
  need(actor, op.role);
  const parsed = op.input.parse(input);
  if (
    level >= 3 &&
    op.agent === 'draft' &&
    !raisesBudget(project, name, parsed)
  ) {
    const { message } = await operate(db, actor, id, name, parsed);
    return { done: true, message, note: '已生效，用户可以撤销。' };
  }
  // 先在副本上试一遍，不可行的不打扰用户。
  const { title, lines } = preview(
    project,
    name,
    parsed,
    (who) => nameOf(who),
    money,
  );
  const open = await db.query<{ id: number }>(
    `select id from proposals where project = $1 and member = $2 and state = 'open'
       and operation = $3 and input = $4::text::jsonb`,
    [id, actor.member, name, json(parsed)],
  );
  if (!open.length) {
    await db.query(
      `insert into proposals (project, member, operation, input, title, lines, version)
       values ($1, $2, $3, $4::text::jsonb, $5, $6::text::jsonb, $7)`,
      [id, actor.member, name, json(parsed), title, json(lines), version],
    );
    await audit(db.query, actor, name, 'project:' + id, 'proposed');
  }
  return {
    done: false,
    proposed: lines,
    note: '还没有生效。已放在用户面前等待确认，不要重复提交，也不要说已经改好。',
  };
}
/** 工具失败时告诉模型原因；内部错误不外露。 */
export function toolError(e: unknown): string {
  if (e instanceof Refused || e instanceof Denied) return e.message;
  if (e instanceof z.ZodError)
    return (
      '输入有误：' +
      e.issues.map((i) => i.path.join('.') + ' ' + i.message).join('；')
    );
  throw e;
}
