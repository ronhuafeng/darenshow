import * as z from 'zod';
import { findTag, presets } from '../domain/catalog.ts';
import { isNumeric } from '../domain/format.ts';
import { taskFrom } from '../domain/project.ts';
import { define, refuse, requireDraft, taskOf } from './define.ts';
import { Uid, Words } from './lineup.ts';

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 2027-03-20');
export const Brief = z.object({
  title: Words.max(45),
  brief: Words.max(8000),
  people: Words,
  city: Words,
  date: Day.describe('首发日期'),
  goal: Words,
  budget: z.number().positive().max(99999999),
});
const code = (group: string) =>
  z
    .string()
    .refine(
      (c) => c.startsWith(group) && !!findTag(c),
      `要用 ${group} 组的标签编码`,
    );
export const Shoot = z.object({
  title: Words,
  place: Words,
  kind: z.enum(['种草', '搜索']),
  role: z.enum(['创意类', '碎片类', '攻略Vlog', '城市KOC']),
  codes: z
    .tuple([code('P'), code('M'), code('A'), code('S')])
    .describe('产品、动机、能力、结构的标签编码，用 search_tags 查'),
  must: Words.describe('必拍动作与验收标准'),
  no: Words.describe('不足以证明能力的情形'),
  verify: Words.describe('拍摄前要核实的事'),
});
const At = z.number().int().min(0);
const Plays = z.string().default('');

export const projectOperations = {
  save_brief: define({
    title: '更新项目简报',
    hint: '改预算之外的任何一项，都会清空人选和确认，需要重新选人。',
    role: 'operator',
    agent: 'propose',
    input: Brief,
    run(p, d) {
      requireDraft(p);
      const keys = [
        'city',
        'goal',
        'date',
        'people',
        'title',
        'brief',
      ] as const;
      if (keys.some((k) => d[k] !== p[k])) {
        for (const t of p.tasks) {
          t.checks = [false, false, false];
          t.lead = t.alt = null;
          t.locked = false;
          t.version++;
        }
        p.asks = [];
        p.review = {};
        p.risks = {};
      }
      Object.assign(p, d);
      return '项目简报已更新';
    },
  }),
  save_task: define({
    title: '新增或修改拍摄任务',
    hint: 'uid 为 null 时新增。修改会清空这条任务的人选。保存后由人确认三性才能选人。',
    role: 'operator',
    agent: 'propose',
    input: z.object({
      uid: Uid.nullable(),
      task: Shoot,
      pitch: At.nullable().default(null).describe('采纳的提案序号'),
    }),
    run(p, { uid, task, pitch }) {
      requireDraft(p);
      if (
        (task.kind === '搜索') !==
        ['城市KOC', '攻略Vlog'].includes(task.role)
      )
        refuse('搜索用攻略或城市 KOC，种草用创意或碎片。');
      const unconfirmed = {
        ...task,
        checks: [false, false, false],
        provisional: false,
      };
      if (uid === null) {
        p.tasks.push({ ...taskFrom(task, ++p.serial), ...unconfirmed });
        const source = pitch === null ? undefined : p.pitches[pitch];
        if (source) source.state = '已采纳';
      } else {
        const t = taskOf(p, uid);
        if (t.locked) refuse('请先在名单页解除锁定。');
        Object.assign(t, unconfirmed, {
          version: t.version + 1,
          lead: null,
          alt: null,
          excluded: {},
        });
        p.asks = p.asks.filter((x) => x.uid !== uid);
      }
      // 种草先于搜索发布。
      p.tasks.sort(
        (a, b) => Number(a.kind === '搜索') - Number(b.kind === '搜索'),
      );
      return '已保存新任务版本，请确认三性。';
    },
  }),
  remove_task: define({
    title: '移除拍摄任务',
    hint: '同时移出本题入选者。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ uid: Uid }),
    run(p, { uid }) {
      requireDraft(p);
      taskOf(p, uid);
      if (p.tasks.length === 1) refuse('至少保留一条任务');
      p.tasks = p.tasks.filter((t) => t.uid !== uid);
      p.asks = p.asks.filter((a) => a.uid !== uid);
      return '移除拍摄任务';
    },
  }),
  confirm_check: define({
    title: '确认内容点三性',
    hint: '只能由人确认差异化、历史延续和品牌沉淀。',
    role: 'operator',
    agent: 'never',
    input: z.object({
      uid: Uid,
      check: z.number().int().min(0).max(2),
      value: z.boolean(),
    }),
    run(p, { uid, check, value }) {
      requireDraft(p);
      const t = taskOf(p, uid);
      if (t.locked) refuse('先解锁此任务。');
      t.checks[check] = value;
      if (!value) t.lead = t.alt = null;
      return '已更新内容点三性确认';
    },
  }),
  save_result: define({
    title: '录入交付结果',
    hint: '只能由人按报表填写。未提供的分项留空，不推算。',
    role: 'operator',
    agent: 'never',
    input: z.object({
      uid: Uid,
      result: z.object({
        source: Words,
        xt: z.string().default(''),
        order: z.string().default(''),
        date: Day,
        full: Plays,
        org: Plays,
        paid: Plays,
        ok: z.enum(['通过', '须返工']),
        note: Words,
      }),
    }),
    run(p, { uid, result: d }) {
      taskOf(p, uid);
      if (p.stage !== 'approved' && p.stage !== 'done')
        refuse('先完成内部复核，再录入交付。');
      if (![d.full, d.org, d.paid].some(isNumeric))
        refuse('请填入至少一项已核实的播放量。');
      if (
        isNumeric(d.full) &&
        [d.org, d.paid].some((x) => isNumeric(x) && Number(x) > Number(d.full))
      )
        refuse('分项超过总播放，请确认相同统计日期和范围。');
      if (d.date < p.date) refuse('统计日期不能早于计划首发日。');
      p.results[uid] = d;
      p.stage = 'approved';
      return '已保存成片验收记录';
    },
  }),
  close_project: define({
    title: '项目结案',
    hint: '只能由人结案。所有成片都要通过动作验收。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({}),
    run(p) {
      if (!p.tasks.every((t) => p.results[t.uid]?.ok === '通过'))
        refuse('所有成片通过动作验收后才能结案。');
      p.stage = 'done';
      return '项目已结案，意见记入复盘。';
    },
  }),
  add_pitch: define({
    title: '录入创意提案',
    hint: '把一个具体拍法放进创意征集，等运营采纳。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      author: Words,
      title: Words,
      copy: Words,
      price: z.number().positive(),
      date: Day,
      preset: z
        .number()
        .int()
        .min(0)
        .max(presets.length - 1),
      img: z.number().int().min(0).max(23).optional(),
    }),
    run(p, { img, ...d }) {
      const frames = [0, 20, 6, 1, 4, 10, 7, 23, 11, 11, 7, 9];
      p.pitches.unshift({ ...d, img: img ?? frames[d.preset] ?? 0 });
      return '提案已录入';
    },
  }),
  decline_pitch: define({
    title: '退回提案',
    hint: '写明退回原因。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ index: At, feedback: Words }),
    run(p, { index, feedback }) {
      const x = p.pitches[index] ?? refuse('没有这份提案');
      Object.assign(x, { state: '已退回', feedback });
      return '已保留退回原因。';
    },
  }),
  reopen_pitch: define({
    title: '重新评审提案',
    hint: '把退回的提案恢复待审。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ index: At }),
    run(p, { index }) {
      const x = p.pitches[index] ?? refuse('没有这份提案');
      x.state = '';
      return '已恢复待审';
    },
  }),
  add_call: define({
    title: '保存征集草稿',
    hint: '起草一份给创作者的征集要求。只存草稿，不对外发送。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      title: Words,
      text: Words,
      max: z.number().positive().describe('单条最高预算'),
      due: Day.describe('截止日期'),
    }),
    run(p, d) {
      p.calls.unshift(d);
      return '已保存征集草稿。';
    },
  }),
};
