import * as z from 'zod';
import { nameOf, workOf } from '../domain/creators.ts';
import { evaluate, inPool, reviewKey } from '../domain/eligibility.ts';
import { detectAbility } from '../domain/brief.ts';
import { presets, term } from '../domain/catalog.ts';
import { cutsOf, isTimecode, seconds } from '../domain/film.ts';
import { stamp } from '../domain/format.ts';
import {
  advanceJob,
  findJob,
  logJob,
  sourceCost,
  statusOf,
  taskOf as jobTask,
  usedCost,
} from '../domain/jobs.ts';
import {
  type Job,
  newJob,
  type Project,
  remember,
  type Task,
  taskFrom,
} from '../domain/project.ts';
import { define, type Operation, refuse, taskOf } from './define.ts';
import { CreatorId, Uid, Words } from './lineup.ts';

const JobId = z.number().int().describe('寻人任务编号');
/** 可以脱离项目任务单独试搜的模板。 */
export const PROBES = [0, 4, 1];
export const probeTask = (template: number): Task => {
  const shoot = presets[template];
  if (!shoot || !PROBES.includes(template)) return refuse('没有这个试搜方向');
  return { ...taskFrom(shoot, 'probe' + template), probeMode: true };
};
/** 要求里的动作和所选任务对不上时，返回识别到的能力。 */
export function mismatch(goal: string, t: Task): string {
  const ability = detectAbility(goal);
  return goal !== t.must && ability && ability !== t.codes[2] ? ability : '';
}
export const HuntInput = z.object({
  uid: Uid.nullable().describe('为哪条任务找；独立试搜时为 null'),
  probe: z
    .number()
    .int()
    .nullable()
    .default(null)
    .describe('独立试搜的方向：0 亲子引导，1 路线实测，4 即兴接话'),
  goal: Words.max(400).describe('希望镜头拍到的动作'),
  source: z
    .enum(['mix', 'own', 'outside', 'forms'])
    .default('mix')
    .describe(
      'mix 内部库加伙伴库，own 只查内部库，outside 伙伴库，forms 已审核自荐',
    ),
  area: z.string().max(80).default('').describe('城市，逗号分隔'),
  limit: z.number().int().min(1).max(15).default(3),
  max: z.number().positive().describe('单条最高价'),
  cap: z.number().min(0).max(9999).default(6).describe('本次模拟取数上限'),
});
/** 按要求生成一项寻人，不写入项目。 */
export function huntJob(
  p: Project,
  { uid, probe, goal, ...d }: z.infer<typeof HuntInput>,
): Job {
  if ((uid === null) === (probe === null)) refuse('任务和独立试搜二选一');
  const t = uid === null ? probeTask(probe ?? -1) : taskOf(p, uid);
  const other = mismatch(goal, t);
  if (other)
    refuse(`这句话要找的是「${term(other)}」，和所选任务不一致，请切换任务。`);
  return newJob(p, p.studio.next, t, {
    ...d,
    probe: uid === null ? t : null,
    title: goal.split(/[，。；,]/)[0]?.slice(0, 36) || t.title,
    goal,
  });
}
const jobOf = (p: Project, id: number): Job =>
  findJob(p, id) ?? refuse('没有这项寻人任务');

const edit = (
  title: string,
  hint: string,
  agent: Operation['agent'],
  message: string,
  run: (j: Job, p: Project) => void,
) =>
  define({
    title,
    hint,
    role: 'operator',
    agent,
    input: z.object({ job: JobId }),
    run(p, { job }) {
      const j = jobOf(p, job);
      run(j, p);
      logJob(j, message);
      return message;
    },
  });

export const Verdict = z.enum(['yes', 'need', 'no']);
export const jobOperations = {
  start_hunt: define({
    title: '发起寻人',
    hint: '创建一项寻人任务，后台逐步执行，停在额度、权限或人工复核处。',
    role: 'operator',
    agent: 'draft',
    input: HuntInput,
    run(p, d) {
      p.studio.jobs.unshift(huntJob(p, d));
      p.studio.next++;
      return '已创建寻人任务，进度可随时暂停。';
    },
  }),
  pause_hunt: edit(
    '暂停寻人',
    '保留进度。',
    'draft',
    '已暂停，进度保留。',
    (j) => {
      if (j.status !== 'run') refuse('任务没有在执行');
      j.status = 'hold';
    },
  ),
  resume_hunt: edit(
    '继续寻人',
    '从暂停或等待处继续。',
    'draft',
    '已继续执行。',
    (j) => {
      if (j.status !== 'hold' && j.status !== 'wait') refuse('任务不能继续');
      if (j.step >= 3) refuse('已到人工复核，请先判断候选。');
      j.status = 'run';
    },
  ),
  step_hunt: define({
    title: '手动执行一步',
    hint: '只读授权下由人手动推进。',
    role: 'operator',
    agent: 'never',
    input: z.object({ job: JobId }),
    run(p, { job }) {
      const j = jobOf(p, job);
      j.status = 'run';
      advanceJob(p, j, true);
      return '已手动推进一步。';
    },
  }),
  stop_hunt: edit(
    '终止寻人',
    '不再执行，保留取数和决策记录。',
    'propose',
    '任务已终止。',
    (j) => {
      j.status = 'stop';
    },
  ),
  use_own_pool: edit(
    '只查内部库',
    '不再使用伙伴库，不产生模拟取数。',
    'draft',
    '已切换为内部库。',
    (j) => {
      j.source = 'own';
      j.status = 'run';
    },
  ),
  raise_hunt_cap: edit(
    '提高取数额度',
    '只能由人批准额度。',
    'never',
    '已更新模拟额度。',
    (j, p) => {
      j.cap = sourceCost(j);
      p.studio.cap = Math.max(p.studio.cap, usedCost(p) + j.cap);
      j.status = 'run';
    },
  ),
  finish_probe: edit(
    '完成试搜',
    '独立试搜的候选都看过后收尾。',
    'propose',
    '已完成独立试搜。',
    (j) => {
      if (!j.probe) refuse('这不是独立试搜');
      j.status = 'done';
      j.step = 4;
    },
  ),
  replace_hits: define({
    title: '排除本批，另找一组',
    hint: '用同样条件再找，不重复之前的人。',
    role: 'operator',
    agent: 'draft',
    input: z.object({ job: JobId }),
    run(p, { job }) {
      const j = jobOf(p, job);
      const t = jobTask(p, j) ?? refuse('原任务版本已变更');
      p.studio.jobs.unshift(
        newJob(p, p.studio.next++, t, {
          probe: j.probe ?? null,
          title: '补位 · ' + t.title,
          source: j.source,
          goal: j.goal,
          max: j.max,
          cap: j.cap,
          area: j.area,
          limit: j.limit,
          omit: [...new Set([...(j.omit ?? []), ...j.hits])],
        }),
      );
      return '已按同样条件另找一组。';
    },
  }),
  join_pool: define({
    title: '登记伙伴库线索',
    hint: '登记后进入内部库，仍须补齐两件原作。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ id: CreatorId }),
    run(p, { id }) {
      if (inPool(p, id)) refuse('已在内部库');
      p.studio.joined.push(id);
      return '线索已登记，待补证。';
    },
  }),
  pass_candidate: define({
    title: '核准候选',
    hint: '只能由人核准。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({ job: JobId, id: CreatorId }),
    run(p, { job, id }) {
      const j = jobOf(p, job);
      const t = jobTask(p, j);
      if (!t || !evaluate(p, t, id).ok || !inPool(p, id))
        refuse('请先补齐证据。');
      j.checked[id] = '已通过';
      const message = nameOf(id) + ' 已通过人工复核。';
      logJob(j, message);
      return message;
    },
  }),
  finish_hunt: define({
    title: '交付候选',
    hint: '只能由人交付已复核的候选。不改主推和备选。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({ job: JobId }),
    run(p, { job }) {
      const j = jobOf(p, job);
      if (!approvedIn(p, j).length) refuse('请先复核至少一位有效候选。');
      j.step = 4;
      j.status = 'done';
      const message = '候选已交付，未改动主推和备选。';
      logJob(j, message);
      return message;
    },
  }),
  review_clip: define({
    title: '复核作品片段',
    hint: '只能由人看过片段后判断。yes 认可，need 要求补证，no 否决。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({
      id: CreatorId,
      uid: Uid.nullable().describe('独立试搜时为 null'),
      job: JobId.nullable(),
      verdict: Verdict,
      source: Words,
      from: z.string().refine(isTimecode, '按分:秒填写'),
      to: z.string().refine(isTimecode, '按分:秒填写'),
      note: Words,
      /** 标准作品的序号；本地素材没有，时长由浏览器核对。 */
      part: z.number().int().min(0).max(1).nullable().default(null),
    }),
    run(p, { id, uid, job, verdict, source, from, to, note, part }) {
      if (seconds(to) <= seconds(from)) refuse('请按分:秒填写有效的起止时间。');
      if (part !== null) {
        workOf(id, part);
        if (seconds(to) > (cutsOf(id, part).at(-1)?.to ?? 0))
          refuse('请在当前作品的时间范围内标记。');
      }
      const j = job === null ? undefined : jobOf(p, job);
      const t = j
        ? (jobTask(p, j) ?? refuse('原任务版本已变更，请重新寻人。'))
        : taskOf(p, uid ?? -1);
      const s = p.studio;
      const key = reviewKey(t, id);
      const range = from + '–' + to;
      const state = { yes: '认可片段', need: '需要补证', no: '已否决' }[
        verdict
      ];
      s.proofs.unshift({ key, id, state, note, range, source, at: stamp() });
      remember(
        p,
        '视频复核',
        nameOf(id) + ' · ' + state,
        source + ' ' + range + '　' + note,
        id,
        t.codes[2],
      );
      if (verdict !== 'yes' && !t.probeMode) {
        s.blocks[key] = note;
        if (!p.asks.some((a) => a.uid === t.uid && a.id === id))
          p.asks.push({ id, uid: t.uid, label: nameOf(id) + ' · ' + note });
      }
      if (j?.hits.includes(id) && ['wait', 'done'].includes(statusOf(p, j))) {
        const ok = verdict === 'yes' && evaluate(p, t, id).ok && inPool(p, id);
        const mark =
          t.probeMode && verdict === 'yes'
            ? '已记录'
            : ok
              ? '已通过'
              : verdict === 'no'
                ? '已否决'
                : '待补证';
        j.checked[id] = mark;
        logJob(j, [nameOf(id), range, mark, note].join(' · '));
        if (!ok || j.status !== 'done') {
          j.step = 3;
          j.status = 'wait';
          j.reason = ok || t.probeMode ? 'review' : 'extra';
        }
      }
      return nameOf(id) + ' · ' + state + '，记录已写入档案。';
    },
  }),
  set_ledger: define({
    title: '设置取数额度和来源',
    hint: '只能由人设置。',
    role: 'admin',
    agent: 'never',
    input: z.object({
      cap: z.number().min(0).max(100000),
      partners: z.boolean(),
    }),
    run(p, { cap, partners }) {
      if (cap < usedCost(p)) refuse('额度不能低于历史模拟费用。');
      p.studio.cap = cap;
      p.studio.partners = partners;
      return '已更新项目数据权限和取数上限。';
    },
  }),
};

/** 已通过复核且仍有资格的候选。 */
export function approvedIn(p: Project, j: Job): number[] {
  const t = jobTask(p, j);
  return t
    ? j.hits.filter((id) => j.checked[id] === '已通过' && evaluate(p, t, id).ok)
    : [];
}
