import { useSyncExternalStore } from 'react';
import type { Shoot } from '../../src/domain/catalog.ts';
import type { Standing } from '../../src/domain/eligibility.ts';
import { createGrants } from '../../src/domain/grants.ts';
import type { IntakeRow, Mapping, Origin } from '../../src/domain/intake.ts';
import { type JobStatus, patrol } from '../../src/domain/jobs.ts';
import type { Lineup } from '../../src/domain/lineup.ts';
import {
  demoProject,
  type Job,
  migrate,
  type Project,
  record,
  type Task,
} from '../../src/domain/project.ts';

export type Page =
  | 'hub'
  | 'hunt'
  | 'film'
  | 'brief'
  | 'match'
  | 'roster'
  | 'crm'
  | 'after'
  | 'library'
  | 'ideas'
  | 'memory'
  | 'tags'
  | 'connect'
  | 'ledger';

export const pageNames: Record<Page, string> = {
  hub: '任务中心',
  hunt: '主动寻人',
  film: '视频理解',
  brief: '需求诊断',
  match: '达人匹配',
  roster: '方案与提报',
  crm: '商务跟进',
  after: '交付复盘',
  library: '达人档案',
  ideas: '创意征集',
  memory: '组织记忆',
  tags: '标签与案例',
  connect: '抖音接入',
  ledger: '数据与权限',
};

export type FreeformKind =
  'exclude' | 'ask' | 'decline' | 'call' | 'pitch' | 'snap' | 'result';
export type ClipVerdict = 'yes' | 'need' | 'no';

/** 当前打开的弹窗，一次只有一个。 */
export type Sheet =
  | { kind: 'job'; id: number }
  | { kind: 'huntPlan'; job: Job }
  | { kind: 'permissions' }
  | { kind: 'creator'; id: number; part: number }
  | { kind: 'seat'; id: number }
  | { kind: 'comparison' }
  | { kind: 'verify'; id: number }
  | { kind: 'term'; code: string }
  | { kind: 'projects' }
  | { kind: 'project'; edit: boolean; brief?: string }
  | { kind: 'task'; index: number; initial: Shoot; pitch: number }
  | { kind: 'freeform'; type: FreeformKind; arg: number }
  | { kind: 'filters' }
  | { kind: 'history' }
  | { kind: 'proposal' }
  | { kind: 'callsheet'; index: number }
  | { kind: 'reference' }
  | { kind: 'review' }
  | { kind: 'trace' }
  | { kind: 'copy'; title: string; text: string }
  | {
      kind: 'confirm';
      title: string;
      text: string;
      label: string;
      run: () => void;
    }
  | { kind: 'clip' }
  | { kind: 'clipReview'; verdict: ClipVerdict; from: string; to: string }
  | { kind: 'roles' }
  | { kind: 'profile'; id: number; index: number; tab: number }
  | { kind: 'diagnose'; text: string }
  | { kind: 'plans'; strategy: number; cap: number; omit: number | null }
  | { kind: 'pickDeal' }
  | { kind: 'deal'; id: number }
  | { kind: 'message'; id: number }
  | { kind: 'apply'; id: number; form: number }
  | { kind: 'applied' }
  | { kind: 'applications' }
  | { kind: 'rejectApplication'; form: number }
  | { kind: 'client' }
  | { kind: 'feedback'; task: number; verdict: string }
  | { kind: 'inbox' }
  | { kind: 'note' }
  | { kind: 'reverse'; id: number }
  | { kind: 'intakeImport'; src: Origin; raw?: string; captured?: string }
  | { kind: 'intakeMapping' }
  | { kind: 'intakeReview'; index: number }
  | { kind: 'intakeGuide' }
  | { kind: 'intakeWithdraw' };

export type GridFilter = 'all' | Standing | 'selected' | 'other';
export type GridSort = 'score' | 'price' | 'reach' | 'local';

export interface Filters {
  query: string;
  filter: GridFilter;
  sort: GridSort;
  ceiling: number;
  minFans: number;
  /** 参考图相似度排出的顺序。 */
  sight: number[];
}
export const noFilters: Filters = {
  query: '',
  filter: 'all',
  sort: 'score',
  ceiling: 0,
  minFans: 0,
  sight: [],
};

export interface Chat {
  text: string;
  human?: boolean;
  act?: { label: string; run: () => void };
}
export interface PlanChange {
  title: string;
  from: string;
  to: string;
  fromAlt: string;
  toAlt: string;
  score: string;
}
export interface PendingPlan extends Lineup {
  changes: PlanChange[];
  cap: number;
  was: number;
  oldCap: number;
}
/** 正在看哪位达人的哪件作品。part 为 2 是本地素材。 */
export interface Reel {
  id: number;
  part: number;
  pos: number;
  job: number;
}
export interface IntakeStage {
  src: Origin;
  captured: string;
  table: string[][];
  scope: string;
  mapping: Mapping;
}
export type IntakeFilter = '' | 'need' | 'ready' | 'stop';

export interface State {
  projects: Project[];
  focus: number;
  page: Page;
  /** 当前拍摄任务的序号。 */
  idx: number;
  filters: Filters;
  pair: number[];
  sheet: Sheet | null;
  chat: Chat[];
  pending: PendingPlan | null;
  undo: Project[];
  toast: { text: string; n: number } | null;
  menuOpen: boolean;
  agentOpen: boolean;
  agentHidden: boolean;
  jobFilter: JobStatus | 'all' | 'more';
  hunt: { job: number | null; draft: string };
  reel: Reel;
  crmStage: string;
  memory: { kind: string; query: string };
  tagGroup: string;
  /** 导入名单，按任务版本隔离，不写进浏览器存储。 */
  intake: Record<string, IntakeRow[]>;
  intakeStage: IntakeStage | null;
  intakeView: { filter: IntakeFilter; page: number };
}

/** 切换项目时清掉的临时状态。 */
const freshWorkspace = {
  idx: 0,
  filters: noFilters,
  pair: [],
  sheet: null,
  chat: [],
  pending: null,
  undo: [],
  jobFilter: 'all',
  hunt: { job: null, draft: '' },
  reel: { id: 0, part: 0, pos: 3, job: 0 },
  crmStage: '全部',
  memory: { kind: '全部', query: '' },
  intakeStage: null,
  intakeView: { filter: '', page: 0 },
} satisfies Partial<State>;

const STORE_KEY = 'darenxiu-studio-2027-v3';

function load(): { projects: Project[]; focus: number } {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as {
      projects?: Parameters<typeof migrate>[0][];
      focus?: number;
    } | null;
    const projects = stored?.projects?.map(migrate) ?? [];
    const focus = stored?.focus ?? 0;
    if (projects[focus]) return { projects, focus };
  } catch {
    // 存储不可用或内容损坏时从示例开始。
  }
  return { projects: [demoProject()], focus: 0 };
}

let state: State = {
  ...freshWorkspace,
  ...load(),
  page: 'hub',
  toast: null,
  menuOpen: false,
  agentOpen: false,
  agentHidden: false,
  tagGroup: 'P',
  intake: {},
};
const listeners = new Set<() => void>();

export const getState = (): State => state;
export function update(patch: Partial<State>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useStudio = (): State => useSyncExternalStore(subscribe, getState);

export const grants = createGrants({
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
});

export function projectOf(s: State): Project {
  const p = s.projects[s.focus];
  if (!p) throw new Error('没有打开的项目');
  return p;
}
export function taskIn(s: State): Task {
  const { tasks } = projectOf(s);
  const t = tasks[s.idx] ?? tasks[0];
  if (!t) throw new Error('项目没有拍摄任务');
  return t;
}
export const project = (): Project => projectOf(state);
export const currentTask = (): Task => taskIn(state);

export const say = (text: string): void =>
  update({ toast: { text, n: (state.toast?.n ?? 0) + 1 } });
export const openSheet = (sheet: Sheet): void => update({ sheet });
export const closeSheet = (): void =>
  update({ sheet: null, intakeStage: null });
export const confirmFirst = (
  title: string,
  text: string,
  label: string,
  run: () => void,
): void => openSheet({ kind: 'confirm', title, text, label, run });

function save(): boolean {
  try {
    const { projects, focus } = state;
    localStorage.setItem(STORE_KEY, JSON.stringify({ projects, focus }));
    return true;
  } catch {
    return false;
  }
}
const replaceProject = (next: Project): Project[] =>
  state.projects.map((p, i) => (i === state.focus ? next : p));

/** 不进撤销记录的修改，例如后台任务推进。 */
export function change(edit: (p: Project) => void): void {
  const next = structuredClone(project());
  edit(next);
  update({ projects: replaceProject(next) });
  save();
}

/** 一次可撤销的修改：记录、巡检、保存，并关闭当前弹窗。 */
export function commit(
  message: string,
  edit: (p: Project) => void,
  { who, view }: { who?: string; view?: Partial<State> } = {},
): void {
  const before = project();
  const next = structuredClone(before);
  edit(next);
  record(next, message, who);
  patrol(next);
  update({
    projects: replaceProject(next),
    undo: [...state.undo, before].slice(-24),
    pending: null,
    sheet: null,
    intakeStage: null,
    ...view,
  });
  say(save() ? message : '浏览器存储受限，本次修改仅在当前页面生效。');
}

export function undo(): void {
  const previous = state.undo.at(-1);
  if (!previous) return say('当前没有可撤销的操作');
  const next = structuredClone(previous);
  record(next, '撤销上次修改');
  update({
    projects: replaceProject(next),
    undo: state.undo.slice(0, -1),
    chat: [],
    pending: null,
    idx: Math.min(next.tasks.length - 1, state.idx),
    filters: noFilters,
    pair: [],
    sheet: null,
  });
  save();
  say('已恢复上一个版本');
}

export function go(page: Page, idx = state.idx): void {
  update({
    page,
    idx: Math.max(0, Math.min(project().tasks.length - 1, idx)),
    filters: noFilters,
    pair: [],
    sheet: null,
    intakeStage: null,
    menuOpen: false,
    agentOpen: false,
    ...(page === 'hub' ? { jobFilter: 'all' as const } : {}),
    ...(page === 'connect'
      ? { intakeView: { filter: '' as const, page: 0 } }
      : {}),
  });
}

export function switchProject(focus: number): void {
  update({ ...freshWorkspace, focus });
  save();
  go('hub', 0);
}
export function addProject(p: Project): void {
  update({ projects: [...state.projects, p] });
  switchProject(state.projects.length - 1);
}
/** 只替换初始示例，其他项目保留。 */
export function resetDemo(): void {
  const id = state.projects[0]?.id;
  update({
    projects: [demoProject(), ...state.projects.slice(1)],
    intake: Object.fromEntries(
      Object.entries(state.intake).filter(
        ([scope]) => (JSON.parse(scope) as unknown[])[0] !== id,
      ),
    ),
  });
  switchProject(0);
}

/** 这些页面用满宽度，助手改为浮层。 */
export const isWide = (page: Page): boolean =>
  ['hub', 'hunt', 'film', 'crm', 'memory', 'ledger'].includes(page);
export const openAgent = (): void =>
  update({ agentHidden: false, agentOpen: true, menuOpen: false });
