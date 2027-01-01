import { creator, creators, nameOf } from '../../src/domain/creators.ts';
import {
  evaluate,
  inPool,
  reviewKey,
  rosterIssues,
  seatedElsewhere,
} from '../../src/domain/eligibility.ts';
import { clockTime } from '../../src/domain/format.ts';
import {
  planStrategy,
  seatLineup,
  strategies,
} from '../../src/domain/lineup.ts';
import {
  editable,
  type Level,
  levelNames,
  restoreVersion,
  saveVersion,
  type Seat,
} from '../../src/domain/project.ts';
import {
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

/** 草稿之外不能改名单。返回是否可以继续。 */
export function requireDraft(message = '请先退回草稿。'): boolean {
  if (editable(project())) return true;
  say(message);
  return false;
}

export function assign(
  id: number | null,
  seat: Seat,
  index = getState().idx,
): void {
  const p = project();
  const t = p.tasks[index];
  if (!t) return;
  if (!editable(p) || t.locked) return say('先解锁任务或退回草稿');
  if (id !== null) {
    if (!evaluate(p, t, id).ok || !inPool(p, id))
      return say('尚未满足入围条件');
    if (seatedElsewhere(p, t, id))
      return say('该账号已在其他任务中，先移出原席位');
  }
  if (t[seat] === id) return;
  const other: Seat = seat === 'lead' ? 'alt' : 'lead';
  commit(
    t.title +
      ' · ' +
      (seat === 'lead' ? '主推' : '备选') +
      (id === null ? '已移出' : '改为' + nameOf(id)),
    (d) => {
      const task = d.tasks[index];
      if (!task) return;
      if (id !== null && task[other] === id) task[other] = task[seat];
      task[seat] = id;
    },
  );
}

export function chooseSeat(id: number): void {
  const p = project();
  const t = currentTask();
  if (seatedElsewhere(p, t, id)) return say('已占用其他任务席位，请先移出。');
  if (!editable(p) || t.locked) return say('请先退回草稿或解除任务锁定。');
  openSheet({ kind: 'seat', id });
}

export function toggleLock(index: number): void {
  const t = project().tasks[index];
  if (!t) return;
  if (!editable(project()) || t.lead === null)
    return say('在草稿中选定主推后可锁定。');
  commit(t.locked ? '已解除锁定' : '已锁定本题主推和备选', (d) => {
    const task = d.tasks[index];
    if (task) task.locked = !task.locked;
  });
}

export function exclude(id: number, note: string): void {
  const { uid } = currentTask();
  commit('已按任务排除，其他任务不受影响。', (d) => {
    const t = d.tasks.find((x) => x.uid === uid);
    if (!t) return;
    t.excluded[id] = note;
    if (t.lead === id) t.lead = null;
    if (t.alt === id) t.alt = null;
  });
}
export function include(id: number): void {
  if (!requireDraft()) return;
  const { uid } = currentTask();
  commit('已恢复本题候选', (d) => {
    const t = d.tasks.find((x) => x.uid === uid);
    if (t) delete t.excluded[id];
  });
}
export function askEvidence(id: number, label: string): void {
  const { uid } = currentTask();
  commit('已添加补证项', (d) => void d.asks.push({ label, id, uid }));
}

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
  creator(id).issue === 'rights' && !project().risks[id];

export function saveVerification(
  id: number,
  d: { source: string; source2?: string; note: string; user: string },
): void {
  if (d.source2 && d.source.trim() === d.source2.trim())
    return say('两件原作不能重复。');
  const t = currentTask();
  const rights = needsRights(id);
  const { note, user, source } = d;
  commit(
    '已记录人工复核，重新判断资格。',
    (p) => {
      if (rights) p.risks[id] = { source, note, user };
      else {
        const key = reviewKey(t, id);
        delete p.studio.blocks[key];
        p.review[key] = { note, user, proof: source + ' / ' + d.source2 };
      }
      p.asks = p.asks.filter((a) => a.id !== id || a.uid !== t.uid);
    },
    { view: { filters: { ...getState().filters, filter: 'all' } } },
  );
}

export function advanceReview(): void {
  if (rosterIssues(project()).length) return say('请先修复名单中的问题。');
  const first = editable(project());
  commit(
    first ? '内审草稿已锁定，等待负责人确认。' : '已确认模拟方案，冻结粉丝量。',
    (p) => {
      p.stage = first ? 'review' : 'approved';
      if (first) return;
      for (const t of p.tasks)
        if (t.lead !== null)
          p.frozen[t.uid] = Math.round(creator(t.lead).fans * 10000);
    },
  );
}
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
    '当前冻结记录和交付结果将归入旧版本。可以在操作记录中撤销。',
    '确认退回',
    () =>
      commit('已保存旧版，退回选人草稿', (p) => {
        saveVersion(p, '历史 · ' + clockTime());
        p.stage = 'draft';
        p.frozen = {};
        p.results = {};
      }),
  );
export const snapshot = (title: string): void =>
  commit('方案已保存为独立版本。', (p) => saveVersion(p, title));
export function openVersion(index: number): void {
  const v = project().versions[index];
  if (!v || !requireDraft('请先退回草稿以恢复版本。')) return;
  confirmFirst(
    v.title,
    v.tasks.map((t) => t.title + ' · ' + nameOf(t.lead)).join('，') +
      '。将恢复该版本的任务、预算及项目设定，现有锁定也会替换。',
    '恢复为草稿',
    () =>
      commit('已恢复方案版本', (p) => restoreVersion(p, index), {
        view: { idx: 0, chat: [], filters: noFilters, pair: [] },
      }),
  );
}

export function applyStrategy(
  index: number,
  cap: number,
  omit: number | null,
): void {
  const { best } = planStrategy(project(), index, cap, omit);
  if (!best || !editable(project())) return say('条件已变，请重新试算。');
  commit(
    '已应用' + strategies[index]?.name + '组合，原方案已存档。',
    (p) => {
      saveVersion(p, '调整前 · ' + clockTime());
      p.budget = cap;
      seatLineup(p, best);
    },
    { view: { page: 'roster' } },
  );
}
export const setLevel = (level: Level): void =>
  commit(
    '授权已切换为 L' + level + ' · ' + levelNames[level - 1],
    (p) => void (p.studio.level = level),
  );

export function togglePair(id: number): void {
  const { pair } = getState();
  if (pair.includes(id)) update({ pair: pair.filter((x) => x !== id) });
  else if (pair.length >= 3) say('最多选择三人进行对比。');
  else update({ pair: [...pair, id] });
}
export const poolSize = (): number =>
  creators.filter((c) => inPool(project(), c.id)).length;
