import { creators, nameOf } from '../../src/domain/creators.ts';
import {
  inPool,
  rosterIssues,
  seatedElsewhere,
} from '../../src/domain/eligibility.ts';
import { editable, type Level, type Seat } from '../../src/domain/project.ts';
import { needsRights as rightsMissing } from '../../src/operations/lineup.ts';
import {
  act,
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

/** 草稿之外不能改名单。返回是否可以继续。 */
export function requireDraft(message = '请先退回草稿。'): boolean {
  if (editable(project())) return true;
  say(message);
  return false;
}

const uidAt = (index: number): number => Number(project().tasks[index]?.uid);

export const assign = (
  id: number | null,
  seat: Seat,
  index = getState().idx,
): void => act('assign_seat', { uid: uidAt(index), seat, id });

export function chooseSeat(id: number): void {
  const p = project();
  const t = currentTask();
  if (seatedElsewhere(p, t, id)) return say('已占用其他任务席位，请先移出。');
  if (!editable(p) || t.locked) return say('请先退回草稿或解除任务锁定。');
  openSheet({ kind: 'seat', id });
}

export const toggleLock = (index: number): void =>
  act('lock_task', {
    uid: uidAt(index),
    locked: !project().tasks[index]?.locked,
  });
export const exclude = (id: number, note: string): void =>
  act('exclude_creator', { uid: uidAt(getState().idx), id, note });
export const include = (id: number): void =>
  act('include_creator', { uid: uidAt(getState().idx), id });
export const askEvidence = (id: number, label: string): void =>
  act('ask_evidence', { uid: uidAt(getState().idx), id, label });

export function openVerify(id: number, uid?: number | string): void {
  if (!requireDraft()) return;
  if (uid !== undefined)
    update({
      idx: Math.max(
        0,
        project().tasks.findIndex((t) => t.uid === uid),
      ),
    });
  openSheet({ kind: 'verify', id });
}
export const needsRights = (id: number): boolean =>
  rightsMissing(project(), id);
export const saveVerification = (
  id: number,
  d: { source: string; source2?: string; note: string; user: string },
): void =>
  act(
    'verify_evidence',
    { uid: uidAt(getState().idx), id, ...d },
    { view: { filters: { ...getState().filters, filter: 'all' } } },
  );
export const advanceReview = (): void => act('advance_review', {});
export function openNextReview(): void {
  go('roster');
  const { stage } = project();
  if (
    !rosterIssues(project()).length &&
    (stage === 'draft' || stage === 'review')
  )
    openSheet({ kind: 'review' });
}
export const backToDraft = (): void =>
  confirmFirst(
    '退回选人草稿',
    '当前冻结记录和交付结果将归入旧版本。可以撤销。',
    '确认退回',
    () => act('return_to_draft', {}),
  );
export const snapshot = (title: string): void => act('save_version', { title });
export function openVersion(index: number): void {
  const v = project().versions[index];
  if (!v || !requireDraft('请先退回草稿以恢复版本。')) return;
  confirmFirst(
    v.title,
    v.tasks.map((t) => t.title + ' · ' + nameOf(t.lead)).join('，') +
      '。将恢复该版本的任务、预算及项目设定，现有锁定也会替换。',
    '恢复为草稿',
    () =>
      act(
        'restore_version',
        { index },
        { view: { idx: 0, chat: [], filters: noFilters, pair: [] } },
      ),
  );
}
export const applyStrategy = (
  strategy: number,
  cap: number,
  omit: number | null,
): void =>
  act('apply_strategy', { strategy, cap, omit }, { view: { page: 'roster' } });
export const setLevel = (level: Level): void => act('set_level', { level });

export function togglePair(id: number): void {
  const { pair } = getState();
  if (pair.includes(id)) update({ pair: pair.filter((x) => x !== id) });
  else if (pair.length >= 3) say('最多选择三人进行对比。');
  else update({ pair: [...pair, id] });
}
export const poolSize = (): number =>
  creators.filter((c) => inPool(project(), c.id)).length;
