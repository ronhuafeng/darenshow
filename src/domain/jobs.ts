import { term } from './catalog.ts';
import { creators, nameOf, PARTNERS_FROM } from './creators.ts';
import {
  evaluate,
  feeOf,
  inPool,
  rosterIssues,
  totalFee,
} from './eligibility.ts';
import { ASSISTANT, clockTime, money, stamp } from './format.ts';
import {
  confirmed,
  editable,
  type Job,
  type JobState,
  newJob,
  type Project,
  record,
  type Source,
  type Task,
  type WaitReason,
} from './project.ts';

export type JobStatus = JobState | 'old';

export const jobLabels: Record<JobStatus, string> = {
  run: '执行中',
  wait: '待决策',
  hold: '已暂停',
  done: '已完成',
  stop: '已终止',
  old: '已过期',
};
export const steps = [
  '理解需求',
  '多源寻人',
  '核对作品',
  '人工复核',
  '交付候选',
];
export const scopes: Record<Source, string> = {
  mix: '内部库 + 模拟伙伴库',
  own: '内部达人库',
  outside: '模拟伙伴库',
  forms: '已审核自荐',
};

/** 任务编辑后旧版本的寻人就失去对象。 */
export const taskOf = (p: Project, j: Job): Task | undefined =>
  j.probe ?? p.tasks.find((t) => t.uid === j.uid && t.version === j.v);
export const statusOf = (p: Project, j: Job): JobStatus =>
  taskOf(p, j) ? j.status : 'old';
export const findJob = (p: Project, id: number): Job | undefined =>
  p.studio.jobs.find((j) => j.id === id);
export const taskIndexOf = (p: Project, j: Job): number =>
  Math.max(
    0,
    p.tasks.findIndex((t) => t === taskOf(p, j)),
  );
export const jobsIn = (p: Project, status: JobStatus): Job[] =>
  p.studio.jobs.filter((j) => statusOf(p, j) === status);

export const sourceCost = (j: Pick<Job, 'source'>): number =>
  j.source === 'mix' || j.source === 'outside' ? 6 : 0;
export const usedCost = (p: Project): number =>
  p.studio.charges.reduce((sum, c) => sum + c.amount, 0);

export const allChecked = (j: Job): boolean =>
  j.hits.every((id) => !!j.checked[id]);
export const unchecked = (j: Job): number | undefined =>
  j.hits.find((id) => !j.checked[id]);

export function logJob(j: Job, text: string): void {
  j.log.push(text);
  j.at = clockTime();
}

export function searchMatches(p: Project, j: Job): number[] {
  const t = taskOf(p, j);
  if (!t) return [];
  const verified = p.studio.forms
    .filter((x) => x.state === '已核实')
    .map((x) => x.id);
  const inScope = (id: number) =>
    j.source === 'forms'
      ? verified.includes(id)
      : j.source === 'own'
        ? inPool(p, id)
        : j.source === 'outside'
          ? id >= PARTNERS_FROM
          : true;
  const cities = j.area ? j.area.split(/[，、, ]+/) : null;
  // 跨领域的新线索优先，其次按已有证据。
  const rank = (id: number, skill: string | undefined) =>
    id >= PARTNERS_FROM && !inPool(p, id)
      ? 120
      : (evaluate(p, t, id).score ?? (skill === j.code ? 65 : 45));
  return creators
    .filter(
      (c) =>
        inScope(c.id) &&
        c.skills.includes(j.code) &&
        !['out', 'ban'].includes(evaluate(p, t, c.id).status) &&
        feeOf(p, c.id) <= j.max &&
        (!cities || cities.includes(c.city)) &&
        !(j.omit ?? []).includes(c.id),
    )
    .sort(
      (a, b) =>
        rank(b.id, b.skills[0]) - rank(a.id, a.skills[0]) || a.id - b.id,
    )
    .slice(0, j.limit)
    .map((c) => c.id);
}

export function jobMessage(p: Project, j: Job): string {
  if (!taskOf(p, j)) return '原任务版本已变更，请用当前需求重新寻人。';
  if (j.status === 'stop') return '已终止，保留执行记录。';
  if (j.status === 'done')
    return j.probe
      ? '已完成独立试搜，未修改拍摄任务。'
      : Object.values(j.checked).filter((x) => x === '已通过').length +
          ' 位候选已交付，名单由你决定。';
  if (j.status === 'hold') return '已保存进度，可以随时继续。';
  if (j.status === 'run')
    return (
      steps[j.step] + '中，下一个节点为' + steps[Math.min(j.step + 1, 4)] + '。'
    );
  const waiting: Partial<Record<WaitReason, string>> = {
    cap: '预计模拟取数 ' + money(sourceCost(j)) + '，超出本次或项目剩余额度。',
    scope: '模拟伙伴库已停用。可切换到内部库。',
    gap: '没有符合限制的人选，请修改条件或转为创意征集。',
    limits: '请先在项目中确认内容点和任务编码。',
    manual: '当前为只读模式。可手动推进或切换授权等级。',
    extra: '部分线索需要补证。可补录原作，或继续寻找替代人选。',
  };
  return (
    (j.reason && waiting[j.reason]) ||
    (j.hits.length && allChecked(j)
      ? '本轮核对已结束，请在任务详情中处理结果。'
      : '请核对关键片段，再决定哪些线索值得跟进。')
  );
}

/** 推进一步。到人工判断、额度或权限边界就停下等待。 */
export function advanceJob(p: Project, j: Job, manual = false): void {
  const t = taskOf(p, j);
  const s = p.studio;
  if (!t || j.status !== 'run') return;
  const waitFor = (reason: WaitReason) => {
    j.reason = reason;
    j.status = 'wait';
    logJob(j, jobMessage(p, j));
  };
  if (j.step > 0 && !confirmed(t)) return waitFor('limits');
  if (!manual && s.level === 1) return waitFor('manual');
  if (j.step === 0) {
    if (!confirmed(t)) return waitFor('limits');
    logJob(j, '识别「' + term(j.code) + '」 · ' + j.goal);
    j.step = 1;
  } else if (j.step === 1) {
    // 没找到人而停下后可以再查，同一来源已经付过的不再计费。
    const paid = s.charges.some((c) => c.job === j.id && c.source === j.source);
    const cost = paid ? 0 : sourceCost(j);
    if (sourceCost(j) && !s.partners) return waitFor('scope');
    if (cost > j.cap || cost + usedCost(p) > s.cap) return waitFor('cap');
    j.hits = searchMatches(p, j);
    if (!paid)
      s.charges.unshift({
        job: j.id,
        source: j.source,
        amount: cost,
        at: stamp(),
        count: j.hits.length,
        reason: '按能力、报价和城市筛选',
      });
    logJob(
      j,
      scopes[j.source] +
        ' · 找到 ' +
        j.hits.length +
        ' 人 · ' +
        (paid ? '已取过，不再计费' : '模拟 ' + money(cost)),
    );
    if (!j.hits.length) return waitFor('gap');
    j.step = 2;
  } else if (j.step === 2) {
    j.step = 3;
    j.reason = 'review';
    j.status = 'wait';
    const gaps = j.hits.filter((id) => !evaluate(p, t, id).ok).length;
    logJob(
      j,
      '检查 ' +
        j.hits.length * 2 +
        ' 条作品索引 · ' +
        gaps +
        ' 人存在证据或授权缺口。等待人工判断。',
    );
  }
}

/** L4 巡检：每个新出现的主推缺口只在内部库补找一次，不动原席位。 */
export function patrol(p: Project): void {
  const s = p.studio;
  if (s.level !== 4 || !editable(p)) return;
  for (const t of p.tasks) {
    const slot = t.uid + 'v' + t.version;
    const { lead } = t;
    const verdict = lead === null ? null : evaluate(p, t, lead);
    const why = !verdict
      ? '缺少主推'
      : !verdict.ok
        ? verdict.why
        : totalFee(p) > p.budget
          ? '项目超预算'
          : '';
    if (!why) {
      delete s.gaps[slot];
      continue;
    }
    if (t.locked || !confirmed(t)) continue;
    const remaining = p.budget - (totalFee(p) - feeOf(p, lead));
    const signature = [why, lead, remaining].join('|');
    if (remaining <= 0 || s.gaps[slot] === signature) continue;
    s.gaps[slot] = signature;
    const omit = p.tasks
      .flatMap((a) => (a === t ? [a.lead] : [a.lead, a.alt]))
      .filter((id) => id !== null);
    const j = newJob(p, s.next++, t, {
      title: '自动补位 · ' + t.title,
      source: 'own',
      max: remaining,
      cap: 0,
      omit: [...new Set(omit)],
      log: ['巡检发现' + why + '，仅在内部库查找，保留原席位。'],
    });
    s.jobs.unshift(j);
    record(p, j.title + ' · ' + why + '，可用 ' + money(remaining), ASSISTANT);
  }
}

export const patrolFindings = (p: Project): string[] => [
  ...new Set([
    ...rosterIssues(p),
    ...Object.values(p.studio.deals)
      .filter((x) => x.date && x.date > p.date)
      .map((x) => nameOf(x.id) + ' 档期晚于首发日'),
    ...p.asks.map((a) => a.label),
  ]),
];
