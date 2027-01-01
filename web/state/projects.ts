import {
  type Codes,
  type Kind,
  preset,
  presets,
  type Shoot,
} from '../../src/domain/catalog.ts';
import {
  newProject,
  type Pitch,
  type ProjectConfig,
  type Result,
} from '../../src/domain/project.ts';
import type { InputOf } from '../../src/operations/index.ts';
import { requireDraft } from './roster.ts';
import {
  act,
  addProject,
  confirmFirst,
  connected,
  explain,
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

export const saveBrief = (d: ProjectConfig & { budget: number }): void =>
  act('save_brief', d);
export function startProject(
  d: ProjectConfig & { budget: number },
  templates: number[],
): void {
  const remote = connected();
  if (remote)
    return void remote.create(d, templates).then(() => go('brief'), explain);
  addProject(newProject(d, templates));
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
const uidAt = (index: number): number => Number(project().tasks[index]?.uid);
const top = { idx: 0, filters: noFilters, pair: [] };
export const saveTask = (index: number, pitch: number, d: TaskFields): void =>
  act(
    'save_task',
    {
      uid: index < 0 ? null : uidAt(index),
      pitch: pitch < 0 ? null : pitch,
      task: d as InputOf<'save_task'>['task'],
    },
    { view: { page: 'brief', ...top } },
  );
export const removeTask = (index: number): void =>
  confirmFirst(
    '删除任务',
    '同时移出本题入选者，其他任务保持不变。',
    '移除任务',
    () => act('remove_task', { uid: uidAt(index) }, { view: top }),
  );
export const toggleCheck = (
  index: number,
  check: number,
  value: boolean,
): void => act('confirm_check', { uid: uidAt(index), check, value });
export const saveResult = (index: number, d: Result): void =>
  act('save_result', {
    uid: uidAt(index),
    result: d as InputOf<'save_result'>['result'],
  });
export const closeProject = (): void => act('close_project', {});
export const addPitch = (d: Omit<Pitch, 'img'>): void =>
  act('add_pitch', {
    author: d.author,
    title: d.title,
    copy: d.copy,
    date: d.date,
    price: Number(d.price),
    preset: Number(d.preset),
  });
export const declinePitch = (index: number, feedback: string): void =>
  act('decline_pitch', { index, feedback });
export const reopenPitch = (index: number): void =>
  act('reopen_pitch', { index });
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
  act('add_call', { ...d, max: Number(d.max) }, { view: { page: 'ideas' } });
export function openDraftForm(
  type: 'exclude' | 'ask' | 'decline' | 'pitch' | 'call',
  arg = -1,
): void {
  if (requireDraft()) openSheet({ kind: 'freeform', type, arg });
}
