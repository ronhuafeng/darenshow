import {
  type Codes,
  type Kind,
  preset,
  presets,
  type Shoot,
} from '../../src/domain/catalog.ts';
import { clockTime, isNumeric } from '../../src/domain/format.ts';
import {
  createProject,
  type Pitch,
  type ProjectConfig,
  type Result,
  taskFrom,
} from '../../src/domain/project.ts';
import { requireDraft } from './roster.ts';
import {
  addProject,
  commit,
  confirmFirst,
  go,
  noFilters,
  openSheet,
  project,
  say,
} from './studio.ts';

export function openProjectEditor(edit: boolean, brief?: string): void {
  if (edit && !requireDraft('请先在名单页退回草稿。')) return;
  openSheet({ kind: 'project', edit, ...(brief ? { brief } : {}) });
}

/** 预算之外的资料变了，原来的人选和确认都不再成立。 */
export function saveBrief(d: ProjectConfig & { budget: number }): void {
  commit('项目简报已更新', (p) => {
    const keys = ['city', 'goal', 'date', 'people', 'title', 'brief'] as const;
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
  });
}
export function startProject(
  d: ProjectConfig & { budget: number },
  templates: number[],
): void {
  const p = createProject(
    d.title,
    templates.length ? templates : [0],
    d.budget,
  );
  Object.assign(p, d);
  for (const t of p.tasks) t.checks = [false, false, false];
  if (!templates.length)
    Object.assign(p.tasks[0] ?? {}, {
      title: '待定义的素材任务',
      place: p.city,
      must: p.brief,
      no: '请按本次需求定义反例。',
      verify: '核对体验项目、时间及拍摄许可。',
      provisional: true,
    });
  p.log.push({
    who: 'Feng',
    what: '新建项目，需确认任务与能力编码。',
    time: clockTime(),
  });
  addProject(p);
  go('brief');
}

export function openTaskEditor(
  index = -1,
  initial: Shoot = preset(0),
  pitch = -1,
): void {
  if (!requireDraft('请先退回草稿以调整任务。')) return;
  const t = project().tasks[index];
  if (t?.locked) return say('请先在名单页解除锁定。');
  openSheet({ kind: 'task', index, initial: t ?? initial, pitch });
}
/** 为某种能力新增任务。 */
export const openTaskFor = (ability: string): void =>
  openTaskEditor(-1, presets.find((x) => x.codes[2] === ability) ?? preset(4));

export interface TaskFields {
  title: string;
  place: string;
  must: string;
  no: string;
  verify: string;
  kind: Kind;
  role: string;
  codes: Codes;
}
export function saveTask(index: number, pitch: number, d: TaskFields): void {
  if ((d.kind === '搜索') !== ['城市KOC', '攻略Vlog'].includes(d.role))
    return say('搜索用攻略或城市 KOC，种草用创意或碎片。');
  commit(
    '已保存新任务版本，请确认三性。',
    (p) => {
      const t = p.tasks[index];
      const unconfirmed = {
        ...d,
        checks: [false, false, false],
        provisional: false,
      };
      if (t) {
        Object.assign(t, unconfirmed, {
          version: t.version + 1,
          lead: null,
          alt: null,
          excluded: {},
        });
        p.asks = p.asks.filter((x) => x.uid !== t.uid);
      } else {
        p.tasks.push({ ...taskFrom(d, ++p.serial), ...unconfirmed });
        const source = p.pitches[pitch];
        if (source) source.state = '已采纳';
      }
      // 种草先于搜索发布。
      p.tasks.sort(
        (a, b) => Number(a.kind === '搜索') - Number(b.kind === '搜索'),
      );
    },
    { view: { page: 'brief', idx: 0, filters: noFilters, pair: [] } },
  );
}
export function removeTask(index: number): void {
  confirmFirst(
    '删除任务',
    '同时移出本题入选者，其他任务保持不变。',
    '移除任务',
    () =>
      commit(
        '移除拍摄任务',
        (p) => {
          const [gone] = p.tasks.splice(index, 1);
          p.asks = p.asks.filter((a) => a.uid !== gone?.uid);
        },
        { view: { idx: 0, filters: noFilters, pair: [] } },
      ),
  );
}
export function toggleCheck(
  index: number,
  check: number,
  value: boolean,
): void {
  if (project().tasks[index]?.locked) return say('先解锁此任务。');
  commit('已更新内容点三性确认', (p) => {
    const t = p.tasks[index];
    if (!t) return;
    t.checks[check] = value;
    if (!value) t.lead = t.alt = null;
  });
}

export function saveResult(index: number, d: Result): void {
  const plays = [d.full, d.org, d.paid];
  if (!plays.some(isNumeric)) return say('请填入至少一项已核实的播放量。');
  if (
    isNumeric(d.full) &&
    [d.org, d.paid].some((x) => isNumeric(x) && Number(x) > Number(d.full))
  )
    return say('分项超过总播放，请确认相同统计日期和范围。');
  if (d.date < project().date) return say('统计日期不能早于计划首发日。');
  commit('已保存成片验收记录', (p) => {
    const t = p.tasks[index];
    if (t) p.results[t.uid] = d;
    if (p.stage === 'done') p.stage = 'approved';
  });
}
export function closeProject(): void {
  const p = project();
  if (!p.tasks.every((t) => p.results[t.uid]?.ok === '通过'))
    return say('所有成片通过动作验收后才能结案。');
  commit('项目已结案，意见记入复盘。', (d) => void (d.stage = 'done'));
}

const pitchFrames = [0, 20, 6, 1, 4, 10, 7, 23, 11, 11, 7, 9];
export const addPitch = (d: Omit<Pitch, 'img'>): void =>
  commit(
    '提案已录入',
    (p) =>
      void p.pitches.unshift({
        ...d,
        img: pitchFrames[Number(d.preset)] ?? 0,
      }),
  );
export const declinePitch = (index: number, feedback: string): void =>
  commit(
    '已保留退回原因。',
    (p) =>
      void Object.assign(p.pitches[index] ?? {}, {
        state: '已退回',
        feedback,
      }),
  );
export const reopenPitch = (index: number): void =>
  commit(
    '已恢复待审',
    (p) => void Object.assign(p.pitches[index] ?? {}, { state: '' }),
  );
export function adoptPitch(index: number): void {
  const pitch = project().pitches[index];
  if (!pitch) return;
  openTaskEditor(
    -1,
    {
      ...preset(Number(pitch.preset)),
      title: pitch.title,
      must: pitch.copy,
    },
    index,
  );
}
export const addCall = (d: {
  title: string;
  text: string;
  max: string;
  due: string;
}): void =>
  commit('已保存征集草稿。', (p) => void p.calls.unshift(d), {
    view: { page: 'ideas' },
  });
export function openDraftForm(
  type: 'exclude' | 'ask' | 'decline' | 'pitch' | 'call',
  arg = -1,
): void {
  if (requireDraft()) openSheet({ kind: 'freeform', type, arg });
}
