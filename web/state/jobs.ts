import { presets, term } from '../../src/domain/catalog.ts';
import { creator } from '../../src/domain/creators.ts';
import { ASSISTANT } from '../../src/domain/format.ts';
import {
  advanceJob,
  findJob,
  jobsIn,
  taskIndexOf,
  taskOf,
} from '../../src/domain/jobs.ts';
import {
  type Job,
  type Project,
  record,
  type Source,
  type Task,
} from '../../src/domain/project.ts';
import { Refused } from '../../src/operations/define.ts';
import type { InputOf } from '../../src/operations/index.ts';
import {
  huntJob,
  HuntInput,
  PROBES,
  probeTask,
} from '../../src/operations/jobs.ts';
import { openTaskEditor } from './projects.ts';
import { chooseSeat, openVerify } from './roster.ts';
import {
  act,
  change,
  confirmFirst,
  currentTask,
  explain,
  getState,
  go,
  noFilters,
  openSheet,
  project,
  say,
  type State,
  update,
} from './studio.ts';

export { approvedIn, mismatch } from '../../src/operations/jobs.ts';
/** 项目里的任务用序号，独立试搜用 probe 加模板序号。 */
export type HuntTarget = string;
export const probeTargets = PROBES;

export const searchExamples = [
  {
    label: '亲子反向教学',
    goal: '找能引导孩子主动纠正爸妈手势的达人，不限亲子赛道。',
  },
  {
    label: 'NPC 即兴接话',
    goal: '找能接住 NPC 临时改词的人，也看看街头采访和即兴喜剧。',
  },
  {
    label: '推车路线实测',
    goal: '找会推着童车走完路线、分段计时的达人，优先实际体验。',
  },
];

export function targetFor(ability: string, fallback: HuntTarget): HuntTarget {
  if (!ability) return fallback;
  const inProject = project().tasks.findIndex((t) => t.codes[2] === ability);
  if (inProject >= 0) return String(inProject);
  const template = presets.findIndex((t) => t.codes[2] === ability);
  return probeTargets.includes(template) ? 'probe' + template : fallback;
}
export function targetTask(target: HuntTarget): Task {
  if (target.startsWith('probe')) return probeTask(Number(target.slice(5)));
  return project().tasks[Number(target)] ?? currentTask();
}

export interface HuntForm {
  goal: string;
  target: HuntTarget;
  city: string;
  limit: string;
  max: string;
  source: Source;
  cap: string;
}
const huntInput = (d: HuntForm): InputOf<'start_hunt'> => ({
  uid: d.target.startsWith('probe')
    ? null
    : Number(project().tasks[Number(d.target)]?.uid),
  probe: d.target.startsWith('probe') ? Number(d.target.slice(5)) : null,
  goal: d.goal,
  source: d.source,
  area: d.city.trim(),
  limit: Number(d.limit),
  max: Number(d.max),
  cap: Number(d.cap),
});
/** 预览这次寻人，不创建任务。条件不对时说明原因。 */
export function draftJob(d: HuntForm): Job | undefined {
  try {
    return huntJob(project(), HuntInput.parse(huntInput(d)));
  } catch (e) {
    return void (e instanceof Refused
      ? explain(e)
      : say('请填写希望核对的动作，并检查数字。'));
  }
}
const toHub: Partial<State> = {
  page: 'hub',
  jobFilter: 'all',
  hunt: { job: null, draft: '' },
  agentOpen: false,
  filters: noFilters,
  pair: [],
};
export const startHunt = (d: HuntForm): void =>
  act('start_hunt', huntInput(d), { view: toHub });

export const openJob = (id: number): void => openSheet({ kind: 'job', id });

type JobOperation =
  'resume_hunt' | 'step_hunt' | 'use_own_pool' | 'raise_hunt_cap';
/** 做完后留在任务详情；任务中心本来就看得到结果，不再弹出。 */
const thenOpen = (name: JobOperation, job: number): void => {
  const stay = getState().sheet?.kind === 'job';
  act(name, { job }, stay ? { after: () => openJob(job) } : {});
};
export const toggleJob = (job: number): void =>
  act(
    findJob(project(), job)?.status === 'run' ? 'pause_hunt' : 'resume_hunt',
    { job },
  );
export const stepJob = (job: number): void => thenOpen('step_hunt', job);
export const retryJob = (job: number): void => thenOpen('resume_hunt', job);
export const useOwnPool = (job: number): void => thenOpen('use_own_pool', job);
export const raiseCap = (job: number): void => thenOpen('raise_hunt_cap', job);
export const stopJob = (job: number): void =>
  confirmFirst(
    '终止这次寻人',
    '本次任务不再执行，保留已有取数和决策记录。',
    '终止任务',
    () => act('stop_hunt', { job }),
  );
export const collectProbe = (job: number): void => act('finish_probe', { job });
export const joinFromJob = (job: number, id: number): void =>
  act('join_pool', { id }, { after: () => openJob(job) });
export const passCandidate = (job: number, id: number): void =>
  act('pass_candidate', { job, id }, { after: () => openJob(job) });
export const finishJob = (job: number): void => act('finish_hunt', { job });
export const replaceHits = (job: number): void =>
  act('replace_hits', { job }, { view: toHub });

const withTask = (id: number, run: (j: Job, index: number) => void): void => {
  const j = findJob(project(), id);
  if (j) run(j, taskIndexOf(project(), j));
};
export const verifyFromJob = (id: number, who: number): void =>
  withTask(id, (_, idx) => {
    update({ idx });
    openVerify(who);
  });
export const seatFromJob = (id: number, who: number): void =>
  withTask(id, (_, idx) => {
    update({ idx });
    chooseSeat(who);
  });
export const callFromJob = (id: number): void =>
  withTask(id, (j, idx) => {
    if (j.probe) return openTaskEditor(-1, j.probe);
    update({ idx });
    openSheet({ kind: 'freeform', type: 'call', arg: -1 });
  });
export const huntAgain = (id: number): void =>
  withTask(id, (j, idx) => {
    if (!taskOf(project(), j)) return go('hunt');
    update({ hunt: { job: id, draft: '' } });
    go('hunt', idx);
  });
/** 按这位达人的主要能力再找人。 */
export function huntSimilar(id: number): void {
  const ability = creator(id).skills[0] ?? '';
  const shoot = presets.find((x) => x.codes[2] === ability);
  const index = project().tasks.findIndex((t) => t.codes[2] === ability);
  update({
    hunt: {
      job: null,
      draft: shoot?.must ?? '寻找具备' + term(ability) + '能力的达人。',
    },
  });
  go('hunt', index < 0 ? getState().idx : index);
}

export const saveLedger = (cap: number, partners: boolean): void =>
  act('set_ledger', { cap, partners });

/** 前台调度：执行中的任务各推进一步。 */
export const TICK_MS = 1900;
export const hasRunning = (p: Project): boolean => jobsIn(p, 'run').length > 0;
export const tick = (): void =>
  change((p) => {
    for (const j of jobsIn(p, 'run')) {
      advanceJob(p, j);
      record(p, j.title + ' · ' + j.log.at(-1), ASSISTANT);
    }
  });
