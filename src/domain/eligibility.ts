import { term } from './catalog.ts';
import {
  type Creator,
  creator,
  creators,
  nameOf,
  PARTNERS_FROM,
  PASS_SCORE,
  weighted,
} from './creators.ts';
import { money } from './format.ts';
import { confirmed, type Project, type Review, type Task } from './project.ts';

/** 可入围、已排除、待确认任务、已否决、待补证。 */
export type Standing = 'ok' | 'out' | 'pause' | 'ban' | 'need';

export interface Verdict {
  status: Standing;
  ok: boolean;
  value: number;
  /** 有资格才有分。 */
  score: number | null;
  dims: number[];
  why: string;
  reason: string;
  fit: boolean;
  revision: Review | undefined;
}
export type Candidate = Omit<Creator, 'reason'> & Verdict;

export const reviewKey = (t: Task, id: number | null): string =>
  t.uid + '_' + t.version + '_' + id;

export const inPool = (p: Project, id: number): boolean =>
  id < PARTNERS_FROM || p.studio.joined.includes(id);

export const feeOf = (p: Project, id: number | null): number =>
  id === null ? 0 : p.studio.deals[id]?.quote || creators[id]?.fee || 0;

export const totalFee = (p: Project, tasks: Task[] = p.tasks): number =>
  tasks.reduce((sum, t) => sum + feeOf(p, t.lead), 0);

/** 一位达人能不能接这条任务。否决优先，其次排除、任务未确认、缺证。 */
export function evaluate(p: Project, t: Task, id: number): Verdict {
  const c = creator(id);
  const ability = t.codes[2];
  const fit = c.skills.includes(ability);
  const exact = c.skills[0] === ability;
  const key = reviewKey(t, id);
  const revision = p.review[key];
  const deal = p.studio.deals[id];
  const dims = [...c.scores];
  if (!exact) dims[2] = fit ? 82 : 55;
  const value = weighted(dims);
  const reason =
    revision?.note ||
    (exact
      ? c.reason
      : fit
        ? '具备相关题材记录，需核对两段「' + term(ability) + '」证据。'
        : '现有作品以' +
          c.category +
          '为主，缺少「' +
          term(ability) +
          '」的动作证据。');

  const [status, why] = ((): [Standing, string] => {
    if (deal?.stage === '已婉拒') return ['ban', '已婉拒本项目'];
    if (deal?.date && deal.date > p.date) return ['ban', '可拍日期晚于首发日'];
    if (p.studio.blocks[key]) return ['need', '视频复核待补证'];
    if (c.issue === 'veto') return ['ban', '竞品排他期冲突'];
    const excluded = t.excluded[id];
    if (excluded) return ['out', excluded];
    if (!confirmed(t))
      return [
        'pause',
        t.provisional ? '待定义素材任务' : '内容点三性尚未全部确认',
      ];
    if (!fit || (!revision && (c.issue === 'evidence' || !exact)))
      return ['need', '缺独立原作证据'];
    if (c.issue === 'rights' && !p.risks[id]) return ['need', '待确认商业授权'];
    if (value < PASS_SCORE) return ['out', '未到 70 分入围线'];
    return ['ok', ''];
  })();
  const ok = status === 'ok';
  return {
    status,
    ok,
    value,
    score: ok ? value : null,
    dims,
    why,
    reason,
    fit,
    revision,
  };
}

/** 已成立的原作件数，满两件才能入围。 */
export function provenWorks(p: Project, t: Task, id: number): 0 | 1 | 2 {
  const key = reviewKey(t, id);
  if (p.studio.blocks[key]) return 1;
  if (p.review[key]) return 2;
  const c = creator(id);
  if (c.skills[0] !== t.codes[2]) return 0;
  return c.issue === 'evidence' ? 1 : 2;
}

/** 内部库里有相关能力的人，有分的在前，其次待补证。 */
export function candidates(p: Project, t: Task): Candidate[] {
  const rank = (c: Candidate) => c.score ?? (c.status === 'need' ? -1 : -2);
  return creators
    .filter((c) => inPool(p, c.id) && c.skills.includes(t.codes[2]))
    .map((c) => ({ ...c, fee: feeOf(p, c.id), ...evaluate(p, t, c.id) }))
    .sort((a, b) => rank(b) - rank(a));
}

export const seatOf = (t: Task, id: number): '主推' | '备选' | '' =>
  id === t.lead ? '主推' : id === t.alt ? '备选' : '';

export const seatedElsewhere = (
  p: Project,
  t: Task,
  id: number,
): Task | undefined =>
  p.tasks.find((x) => x.uid !== t.uid && seatOf(x, id) !== '');

export const backupsNeeded = (p: Project): number =>
  Math.ceil(p.tasks.length * 0.3);

/** 名单提报前还要处理的问题，空即可提报。 */
export function rosterIssues(p: Project): string[] {
  const found = new Set<string>();
  const seen = new Set<number>();
  let backups = 0;
  p.tasks.forEach((t, i) => {
    if (t.lead === null) found.add(t.title + ' 缺主推');
    if (t.provisional) found.add(t.title + ' 请先编辑任务并核实四个编码');
    if (!t.checks.every(Boolean)) found.add(t.title + ' 待确认三性');
    for (const id of [t.lead, t.alt]) {
      if (id === null) continue;
      if (seen.has(id)) found.add(nameOf(id) + ' 重复占位');
      seen.add(id);
      const verdict = evaluate(p, t, id);
      if (!verdict.ok) found.add(nameOf(id) + ' ' + verdict.why);
    }
    if (t.alt !== null) backups++;
    if (
      t.kind === '搜索' &&
      p.tasks.some((q, j) => q.kind === '种草' && q.place === t.place && j > i)
    )
      found.add(t.title + ' 的发布顺序早于同内容点种草稿');
  });
  const missing = backupsNeeded(p) - backups;
  if (missing > 0) found.add('还缺 ' + missing + ' 位备选');
  const over = totalFee(p) - p.budget;
  if (over > 0) found.add('超预算 ' + money(over));
  return [...found];
}
