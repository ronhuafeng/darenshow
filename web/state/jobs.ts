import { presets, term } from '../../src/domain/catalog.ts';
import { detectAbility } from '../../src/domain/brief.ts';
import { creator, nameOf } from '../../src/domain/creators.ts';
import { evaluate, inPool } from '../../src/domain/eligibility.ts';
import { ASSISTANT } from '../../src/domain/format.ts';
import {
  advanceJob,
  findJob,
  jobsIn,
  logJob,
  sourceCost,
  taskIndexOf,
  taskOf,
  usedCost,
} from '../../src/domain/jobs.ts';
import {
  type Job,
  newJob,
  type Project,
  record,
  type Source,
  type Task,
  taskFrom,
} from '../../src/domain/project.ts';
import { openTaskEditor } from './projects.ts';
import { chooseSeat, openVerify } from './roster.ts';
import {
  change,
  commit,
  confirmFirst,
  currentTask,
  getState,
  go,
  noFilters,
  openSheet,
  project,
  say,
  update,
} from './studio.ts';

/** 项目里的任务用序号，独立试搜用 probe 加模板序号。 */
export type HuntTarget = string;
export const probeTargets = [0, 4, 1];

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
  const shoot = target.startsWith('probe')
    ? presets[Number(target.slice(5))]
    : undefined;
  if (shoot) return { ...taskFrom(shoot, target), probeMode: true };
  return project().tasks[Number(target)] ?? currentTask();
}
/** 要求里的动作和所选任务对不上时，返回识别到的能力。 */
export function mismatch(goal: string, t: Task): string {
  const ability = detectAbility(goal);
  return goal !== t.must && ability && ability !== t.codes[2] ? ability : '';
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
export function draftJob(d: HuntForm): Job | undefined {
  const t = targetTask(d.target);
  if (!d.goal.trim()) return void say('请填写希望核对的动作');
  if (mismatch(d.goal, t))
    return void say('需要匹配的动作和拍摄任务不一致，请切换任务。');
  return newJob(project(), project().studio.next, t, {
    probe: t.probeMode ? t : null,
    title: d.goal.split(/[，。；,]/)[0]?.slice(0, 36) || t.title,
    goal: d.goal,
    source: d.source,
    area: d.city.trim(),
    max: Number(d.max),
    limit: Number(d.limit),
    cap: Number(d.cap),
  });
}
export function startJob(j: Job): void {
  commit(
    '已创建寻人任务，进度可随时暂停。',
    (p) => {
      p.studio.next++;
      p.studio.jobs.unshift(j);
    },
    {
      view: {
        idx: taskIndexOf(project(), j),
        page: 'hub',
        jobFilter: 'all',
        hunt: { job: null, draft: '' },
        menuOpen: false,
        agentOpen: false,
        filters: noFilters,
        pair: [],
      },
    },
  );
}

export const openJob = (id: number): void => openSheet({ kind: 'job', id });

/** 修改一项寻人并留下记录。stay 时回到任务详情。 */
function edit(
  id: number,
  message: string,
  fn: (j: Job, p: Project) => void,
  stay = true,
): void {
  const { page } = getState();
  commit(message, (p) => {
    const j = findJob(p, id);
    if (!j) return;
    fn(j, p);
    logJob(j, message);
  });
  if (stay && (page === 'hub' || page === 'film')) openJob(id);
}

export function toggleJob(id: number): void {
  const running = findJob(project(), id)?.status === 'run';
  edit(
    id,
    running ? '已暂停，进度保留。' : '已继续执行。',
    (j) => void (j.status = running ? 'hold' : 'run'),
    false,
  );
}
export function stepJob(id: number): void {
  commit('已手动推进一步。', (p) => {
    const j = findJob(p, id);
    if (!j) return;
    j.status = 'run';
    advanceJob(p, j, true);
  });
  openJob(id);
}
export const retryJob = (id: number): void =>
  edit(id, '已重新检查条件。', (j) => void (j.status = 'run'));
export const stopJob = (id: number): void =>
  confirmFirst(
    '终止这次寻人',
    '本次任务不再执行，保留已有取数和决策记录。',
    '终止任务',
    () => edit(id, '任务已终止。', (j) => void (j.status = 'stop'), false),
  );
export const useOwnPool = (id: number): void =>
  edit(id, '已切换为内部库。', (j) => {
    j.source = 'own';
    j.status = 'run';
  });
export const raiseCap = (id: number): void =>
  edit(id, '已更新模拟额度。', (j, p) => {
    j.cap = sourceCost(j);
    p.studio.cap = Math.max(p.studio.cap, usedCost(p) + j.cap);
    j.status = 'run';
  });
export const collectProbe = (id: number): void =>
  edit(
    id,
    '已完成独立试搜。',
    (j) => {
      j.status = 'done';
      j.step = 4;
    },
    false,
  );
export const joinFromJob = (id: number, who: number): void =>
  edit(id, '已登记为线索，仍须补证。', (_, p) => {
    if (!inPool(p, who)) p.studio.joined.push(who);
  });
export function passCandidate(id: number, who: number): void {
  const p = project();
  const j = findJob(p, id);
  const t = j && taskOf(p, j);
  if (!t || !evaluate(p, t, who).ok || !inPool(p, who))
    return say('请先补齐证据。');
  edit(
    id,
    nameOf(who) + ' 已通过人工复核。',
    (x) => void (x.checked[who] = '已通过'),
  );
}
/** 已通过复核且仍有资格的候选。 */
export function approvedIn(p: Project, j: Job): number[] {
  const t = taskOf(p, j);
  return t
    ? j.hits.filter((id) => j.checked[id] === '已通过' && evaluate(p, t, id).ok)
    : [];
}
export function finishJob(id: number): void {
  const j = findJob(project(), id);
  if (!j || !approvedIn(project(), j).length)
    return say('请先复核至少一位有效候选。');
  edit(
    id,
    '候选已交付，未改动主推和备选。',
    (x) => {
      x.step = 4;
      x.status = 'done';
    },
    false,
  );
}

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
/** 排除这一批，同样条件再找一组。 */
export const replaceHits = (id: number): void =>
  withTask(id, (j) => {
    const p = project();
    const t = taskOf(p, j);
    if (!t) return;
    startJob(
      newJob(p, p.studio.next, t, {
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

export function saveLedger(cap: number, partners: boolean): void {
  if (cap < usedCost(project())) return say('额度不能低于历史模拟费用。');
  commit('已更新项目数据权限和取数上限。', (p) => {
    p.studio.cap = cap;
    p.studio.partners = partners;
  });
}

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
