import * as z from 'zod';
import { patrol } from '../domain/jobs.ts';
import { type Project, record, type Task } from '../domain/project.ts';

// 网页的内容安全策略不允许现场生成代码。
z.config({ jitless: true });

/** 只读、评审、运营、管理员，后者包含前者的权限。 */
export const roles = ['viewer', 'reviewer', 'operator', 'admin'] as const;
export type Role = (typeof roles)[number];
export const allows = (has: Role, needs: Role): boolean =>
  roles.indexOf(has) >= roles.indexOf(needs);

/**
 * agent 能否执行：
 * - never 只能由人做，例如核实证据、确认名单、对外沟通、授权；
 * - propose 先交给人确认；
 * - draft 授权到 L3 后可以直接做，都只影响草稿且能撤销。
 */
export type AgentUse = 'never' | 'propose' | 'draft';

/** 条件不满足，没有改动任何内容。原因给人看。 */
export class Refused extends Error {}
export const refuse = (why: string): never => {
  throw new Refused(why);
};

export interface Operation<S extends z.ZodType = z.ZodType> {
  title: string;
  /** 给 agent 的说明：什么时候用，结果是什么。 */
  hint: string;
  input: S;
  role: Role;
  agent: AgentUse;
  /** 模拟视角下的操作人。 */
  who?: string;
  /** 修改草稿并返回一句结果；条件不满足时 refuse。 */
  run: (p: Project, input: z.output<S>) => string;
}
export const define = <S extends z.ZodType>(op: Operation<S>): Operation<S> =>
  op;

/** 执行一项操作：校验输入、修改副本、记录并巡检。原项目不变。 */
export function perform(
  op: Operation,
  before: Project,
  raw: unknown,
  actor: string,
): { project: Project; message: string } {
  const parsed = op.input.safeParse(raw);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    throw new Refused(
      '输入有误：' + [issue?.path.join('.'), issue?.message].join(' '),
    );
  }
  const project = structuredClone(before);
  const message = op.run(project, parsed.data);
  record(project, message, op.who ?? actor);
  patrol(project);
  return { project, message };
}

export function taskOf(p: Project, uid: number): Task {
  const t = p.tasks.find((x) => x.uid === uid);
  return t ?? refuse('这条任务已不存在');
}
export function requireDraft(p: Project): void {
  if (p.stage !== 'draft') refuse('请先退回草稿。');
}
