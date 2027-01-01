import { creators, nameOf } from '../../src/domain/creators.ts';
import type { Application, Project } from '../../src/domain/project.ts';
import type { InputOf } from '../../src/operations/index.ts';
import { act, confirmFirst, getState, openSheet } from './studio.ts';

export { dealStages } from '../../src/operations/collab.ts';
export const dealStage = (p: Project, id: number): string =>
  p.studio.deals[id]?.stage ?? '待联系';

export interface DealFields {
  stage: string;
  proposal: string;
  date: string;
  follow: string;
  note: string;
  /** 把本轮报价用于方案试算。 */
  apply: boolean;
}
export const saveDeal = (id: number, d: DealFields): void =>
  act('save_deal', {
    ...d,
    id,
    stage: d.stage as InputOf<'save_deal'>['stage'],
    proposal: Number(d.proposal),
  });
export const saveMessage = (id: number, message: string): void =>
  act('draft_message', { id, message });

export type ApplicationFields = Omit<Application, 'at' | 'state' | 'reason'>;
/** form 是被补交的旧申请序号，-1 为新申请。 */
export const submitApplication = (form: number, d: ApplicationFields): void =>
  act(
    'submit_application',
    { ...d, form: form < 0 ? null : form },
    { after: () => openSheet({ kind: 'applied' }) },
  );
export const approveApplication = (form: number): void =>
  confirmFirst(
    '核实自荐资料',
    '请确认身份、两件独立原作、报价与授权说明均已核实。确认后进入自荐来源，仍需判断任务能力。',
    '确认核实',
    () => act('approve_application', { form }),
  );
export const rejectApplication = (form: number, reason: string): void =>
  act('reject_application', { form, reason });

const uidAt = (index: number): number =>
  Number(getState().projects[getState().focus]?.tasks[index]?.uid);
export const saveFeedback = (
  index: number,
  verdict: string,
  note: string,
): void =>
  act(
    'save_feedback',
    {
      uid: uidAt(index),
      verdict: verdict as InputOf<'save_feedback'>['verdict'],
      note,
    },
    { after: () => openSheet({ kind: 'client' }) },
  );
export const resolveComment = (index: number): void =>
  act('resolve_comment', { index });
export const saveNote = (title: string, body: string, index: number): void =>
  act(
    'add_note',
    { title, body, uid: uidAt(index) },
    { view: { memory: { kind: '全部', query: '' } } },
  );
export const keepBrief = (text: string): void =>
  act('add_note', { title: '需求简报', body: text, uid: null });
export const saveReversePitch = (
  id: number,
  d: { title: string; copy: string; preset: string },
): void =>
  act(
    'pitch_from_creator',
    { ...d, id, preset: Number(d.preset) },
    { view: { page: 'ideas' } },
  );

export interface Memory {
  kind: string;
  title: string;
  body: string;
  project: string;
  at: string;
  id: number | null;
  code: string;
}
export const memoryKinds = [
  '全部',
  '视频复核',
  '原作证据',
  '客户反馈',
  '商务进展',
  '交付复盘',
  '项目经验',
];
/** 汇总本浏览器里所有项目的经验。 */
export const memories = (projects: readonly Project[]): Memory[] =>
  projects.flatMap((p) => [
    ...p.studio.notes.map((x) => ({ ...x, project: p.title })),
    ...p.tasks.flatMap((t) => {
      const r = p.results[t.uid];
      return r
        ? [
            {
              kind: '交付复盘',
              title: nameOf(t.lead) + ' · ' + t.title,
              body: r.ok + ' · ' + r.note,
              id: t.lead,
              code: t.codes[2],
              project: p.title,
              at: r.date,
            },
          ]
        : [];
    }),
    ...Object.entries(p.review).map(([key, r]) => {
      const id = Number(key.split('_').at(-1));
      return {
        kind: '原作证据',
        title: nameOf(id) + ' · 原作复核',
        body: r.note,
        project: p.title,
        at: '人工核验',
        id: creators[id] ? id : null,
        code: '',
      };
    }),
  ]);
export const deliveriesBy = (
  id: number,
): {
  project: string;
  title: string;
  done: boolean;
  code: string;
  ok: string;
  note: string;
  org?: string;
  paid?: string;
}[] =>
  getState().projects.flatMap((p) =>
    p.tasks.flatMap((t) => {
      const r = p.results[t.uid];
      return r && t.lead === id
        ? [
            {
              project: p.title,
              title: t.title,
              done: p.stage === 'done',
              code: t.codes[2],
              ok: r.ok,
              note: r.note,
              ...(r.org === undefined ? {} : { org: r.org }),
              ...(r.paid === undefined ? {} : { paid: r.paid }),
            },
          ]
        : [];
    }),
  );
