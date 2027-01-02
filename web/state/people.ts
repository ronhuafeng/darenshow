import type { ImportedRow, Need, Person } from '../../src/domain/people.ts';
import {
  closeSheet,
  confirmFirst,
  connected,
  explain,
  openSheet,
  projectOf,
  say,
  type Sheet,
  type State,
} from './studio.ts';

/** 读取达人库。没有读到时页面会说明并可重试。 */
export const loadPeople = (): void =>
  void connected()
    ?.loadPeople()
    .catch(() => undefined);

/** 保存后回到 next，失败时弹窗和填写的内容都留着。 */
function send(
  action: string,
  body: unknown,
  next: Sheet | null,
  after?: (rows: ImportedRow[]) => void,
): void {
  connected()
    ?.people(action, body)
    .then(({ message, rows }) => {
      if (next) openSheet(next);
      else if (!after) closeSheet();
      say(message);
      after?.(rows ?? []);
    }, explain);
}
export const saveFact = (
  kind: 'work' | 'reply' | 'follow' | 'outcome' | 'grant',
  person: number,
  body: object,
): void => send(kind, { person, ...body }, { kind: 'person', id: person });
export const importPeople = (
  body: object,
  after: (rows: ImportedRow[]) => void,
): void => send('import', body, null, after);
export const addSamples = (): void => send('samples', {}, null);
export const clearSamples = (): void =>
  confirmFirst(
    '移除教学样例',
    '只移除虚构的样例达人和他们的记录，业务资料不受影响。',
    '移除',
    () => send('clear_samples', {}, null),
  );
export const voidFact = (person: number, fact: number): void =>
  confirmFirst(
    '作废这条记录',
    '作废后不再用于匹配，但会留下记录和是谁作废的。',
    '作废',
    () => send('void', { fact }, { kind: 'person', id: person }),
  );
export const removePerson = (p: Person): void =>
  confirmFirst(
    '移除这位达人',
    `${p.name} 和名下全部记录会一起删除，不能恢复。`,
    '移除',
    () => send('remove', { person: p.id }, null),
  );

/** 当前项目里，为第几条任务找人。 */
export function needOf(s: State, index: number, max: number): Need | null {
  const p = projectOf(s);
  const t = p.tasks[index] ?? p.tasks[0];
  return t ? { project: p.id, ability: t.codes[2], max, date: p.date } : null;
}
