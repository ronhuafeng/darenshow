import * as z from 'zod';
import { creator, creators, nameOf } from '../domain/creators.ts';
import {
  evaluate,
  inPool,
  reviewKey,
  rosterIssues,
  seatedElsewhere,
} from '../domain/eligibility.ts';
import { clockTime, money } from '../domain/format.ts';
import { planStrategy, seatLineup, strategies } from '../domain/lineup.ts';
import {
  levelNames,
  type Project,
  restoreVersion,
  saveVersion,
  type Seat,
} from '../domain/project.ts';
import { define, refuse, requireDraft, taskOf } from './define.ts';

export const Uid = z.number().int().describe('拍摄任务的 uid');
export const CreatorId = z
  .number()
  .int()
  .refine((id) => !!creators[id], '没有这位达人')
  .describe('达人编号');
export const Words = z.string().trim().min(1).max(2000);
const Cap = z.number().positive().max(99999999);
const seatNames: Record<Seat, string> = { lead: '主推', alt: '备选' };

export const needsRights = (p: Project, id: number): boolean =>
  creator(id).issue === 'rights' && !p.risks[id];

export const lineupOperations = {
  assign_seat: define({
    title: '安排席位',
    hint: '把一位可入围的达人设为某条任务的主推或备选。id 为 null 时移出该席位。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      uid: Uid,
      seat: z.enum(['lead', 'alt']).describe('lead 主推，alt 备选'),
      id: CreatorId.nullable(),
    }),
    run(p, { uid, seat, id }) {
      requireDraft(p);
      const t = taskOf(p, uid);
      if (t.locked) refuse('先解锁任务或退回草稿');
      if (id !== null) {
        if (!evaluate(p, t, id).ok || !inPool(p, id))
          refuse('尚未满足入围条件');
        if (seatedElsewhere(p, t, id))
          refuse('该账号已在其他任务中，先移出原席位');
      }
      if (t[seat] === id) refuse('席位没有变化');
      const other: Seat = seat === 'lead' ? 'alt' : 'lead';
      if (id !== null && t[other] === id) t[other] = t[seat];
      t[seat] = id;
      return `${t.title} · ${seatNames[seat]}${id === null ? '已移出' : '改为' + nameOf(id)}`;
    },
  }),
  apply_lineup: define({
    title: '应用组合',
    hint: '一次换上整组主推和备选，可同时改预算上限。先用 plan_lineup 得到 ids 和 alts。锁定的任务不动。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      ids: z.array(CreatorId).describe('按任务顺序的主推'),
      alts: z.array(CreatorId.nullable()).describe('按任务顺序的备选'),
      budget: Cap.describe('项目预算上限'),
    }),
    run(p, { ids, alts, budget }) {
      requireDraft(p);
      if (ids.length !== p.tasks.length || alts.length !== p.tasks.length)
        refuse('组合和任务数量对不上');
      seatLineup(p, { ids, alts, cost: 0, value: 0 });
      p.budget = budget;
      const [issue] = rosterIssues(p);
      if (issue) refuse('这个组合不可行：' + issue);
      return '已更新组合，预算上限 ' + money(budget);
    },
  }),
  apply_strategy: define({
    title: '应用推演方案',
    hint: '按固定目标重排：0 内容优先，1 触达优先，2 山东客源优先，3 成本优先。原方案自动存档。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      strategy: z.number().int().min(0).max(3),
      cap: Cap,
      omit: CreatorId.nullable().default(null).describe('不再使用的达人'),
    }),
    run(p, { strategy, cap, omit }) {
      requireDraft(p);
      const { best } = planStrategy(p, strategy, cap, omit);
      if (!best) return refuse('没有可行的组合，请重新试算。');
      saveVersion(p, '调整前 · ' + clockTime());
      p.budget = cap;
      seatLineup(p, best);
      return `已应用${strategies[strategy]?.name}组合，原方案已存档。`;
    },
  }),
  lock_task: define({
    title: '锁定或解锁任务',
    hint: '锁定后自动重排不会动这条任务的主推和备选。',
    role: 'operator',
    agent: 'draft',
    input: z.object({ uid: Uid, locked: z.boolean() }),
    run(p, { uid, locked }) {
      requireDraft(p);
      const t = taskOf(p, uid);
      if (locked && t.lead === null) refuse('选定主推后才能锁定。');
      t.locked = locked;
      return locked ? '已锁定本题主推和备选' : '已解除锁定';
    },
  }),
  exclude_creator: define({
    title: '本题排除',
    hint: '让一位达人不再参与某条任务，其他任务不受影响。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ uid: Uid, id: CreatorId, note: Words }),
    run(p, { uid, id, note }) {
      requireDraft(p);
      const t = taskOf(p, uid);
      t.excluded[id] = note;
      if (t.lead === id) t.lead = null;
      if (t.alt === id) t.alt = null;
      return '已按任务排除' + nameOf(id) + '，其他任务不受影响。';
    },
  }),
  include_creator: define({
    title: '恢复候选',
    hint: '撤回本题排除。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ uid: Uid, id: CreatorId }),
    run(p, { uid, id }) {
      requireDraft(p);
      delete taskOf(p, uid).excluded[id];
      return '已恢复本题候选';
    },
  }),
  ask_evidence: define({
    title: '加入补证清单',
    hint: '记下某位达人还缺什么材料，由运营去补。',
    role: 'operator',
    agent: 'draft',
    input: z.object({ uid: Uid, id: CreatorId, label: Words }),
    run(p, { uid, id, label }) {
      requireDraft(p);
      taskOf(p, uid);
      if (p.asks.some((a) => a.uid === uid && a.id === id))
        refuse('已在补证清单里');
      p.asks.push({ label, id, uid });
      return '已添加补证项';
    },
  }),
  verify_evidence: define({
    title: '核实两件原作或授权',
    hint: '只能由人核对原始记录后填写。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({
      uid: Uid,
      id: CreatorId,
      source: Words,
      source2: z.string().default(''),
      note: Words,
      user: Words,
    }),
    run(p, { uid, id, source, source2, note, user }) {
      requireDraft(p);
      const t = taskOf(p, uid);
      if (needsRights(p, id)) p.risks[id] = { source, note, user };
      else {
        if (!source2.trim()) refuse('还缺第二件独立原作');
        if (source === source2.trim()) refuse('两件原作不能重复。');
        const key = reviewKey(t, id);
        delete p.studio.blocks[key];
        p.review[key] = { note, user, proof: source + ' / ' + source2 };
      }
      p.asks = p.asks.filter((a) => a.id !== id || a.uid !== uid);
      return '已记录人工复核，重新判断资格。';
    },
  }),
  advance_review: define({
    title: '提交复核或确认名单',
    hint: '只能由人确认。草稿进入内部复核，复核后确认并冻结粉丝量。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({}),
    run(p) {
      if (rosterIssues(p).length) refuse('请先修复名单中的问题。');
      if (p.stage === 'draft') {
        p.stage = 'review';
        return '内审草稿已锁定，等待负责人确认。';
      }
      if (p.stage !== 'review') refuse('名单已经确认过');
      p.stage = 'approved';
      for (const t of p.tasks)
        if (t.lead !== null)
          p.frozen[t.uid] = Math.round(creator(t.lead).fans * 10000);
      return '已确认模拟方案，冻结粉丝量。';
    },
  }),
  return_to_draft: define({
    title: '退回选人草稿',
    hint: '冻结记录和交付结果归入旧版本，名单恢复可改。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({}),
    run(p) {
      if (p.stage === 'draft') refuse('已经是草稿');
      saveVersion(p, '历史 · ' + clockTime());
      p.stage = 'draft';
      p.frozen = {};
      p.results = {};
      return '已保存旧版，退回选人草稿';
    },
  }),
  save_version: define({
    title: '保存方案版本',
    hint: '把当前名单存成一个可恢复的版本。',
    role: 'operator',
    agent: 'draft',
    input: z.object({ title: Words }),
    run(p, { title }) {
      saveVersion(p, title);
      return '方案已保存为独立版本。';
    },
  }),
  restore_version: define({
    title: '恢复方案版本',
    hint: '用旧版本的任务、预算和设定替换当前草稿。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ index: z.number().int().min(0) }),
    run(p, { index }) {
      requireDraft(p);
      if (!p.versions[index]) refuse('没有这个版本');
      restoreVersion(p, index);
      return '已恢复方案版本';
    },
  }),
  set_level: define({
    title: '设置助手授权',
    hint: '只能由人设置助手能做什么。',
    role: 'admin',
    agent: 'never',
    input: z.object({
      level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    }),
    run(p, { level }) {
      p.studio.level = level;
      return `授权已切换为 L${level} · ${levelNames[level - 1]}`;
    },
  }),
};
