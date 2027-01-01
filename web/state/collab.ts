import { presets } from '../../src/domain/catalog.ts';
import { creator, creators, nameOf } from '../../src/domain/creators.ts';
import { feeOf, inPool, reviewKey } from '../../src/domain/eligibility.ts';
import { money, stamp } from '../../src/domain/format.ts';
import {
  type Application,
  editable,
  type Project,
  remember,
} from '../../src/domain/project.ts';
import {
  commit,
  confirmFirst,
  getState,
  openSheet,
  project,
  say,
} from './studio.ts';

export const dealStages = ['待联系', '已邀约', '洽谈中', '已确认', '已婉拒'];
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
export function saveDeal(id: number, d: DealFields): void {
  const before = project().studio.deals[id];
  const { apply, ...fields } = d;
  if (!editable(project()) && (d.stage === '已婉拒' || apply))
    return say('请先退回草稿。');
  const quote = apply ? Number(d.proposal) : before?.quote || creator(id).fee;
  commit('已登记商务进展，当前计价 ' + money(quote) + '。', (p) => {
    p.studio.deals[id] = {
      ...before,
      ...fields,
      id,
      quote,
      history: [
        {
          stage: d.stage,
          date: d.date,
          note: d.note,
          quote: Number(d.proposal),
          at: stamp(),
        },
        ...(before?.history ?? []),
      ],
    };
    remember(
      p,
      '商务进展',
      nameOf(id) + ' · ' + d.stage,
      d.note + ' · 本轮报价 ' + money(d.proposal),
      id,
    );
  });
}
export const saveMessage = (id: number, message: string): void =>
  commit('已保存邀约草稿，未发送。', (p) => {
    p.studio.deals[id] = {
      id,
      stage: '待联系',
      ...p.studio.deals[id],
      message,
    };
  });

export type ApplicationFields = Omit<Application, 'at' | 'state' | 'reason'>;
/** form 是被补交的旧申请序号，-1 为新申请。 */
export function submitApplication(form: number, d: ApplicationFields): void {
  if (d.two && d.one.trim() === d.two.trim()) return say('两件原作不能重复。');
  commit(
    '已交给本机项目负责人审核。',
    (p) => {
      const next: Application = { ...d, at: stamp(), state: '待审核' };
      if (form >= 0) p.studio.forms[form] = next;
      else p.studio.forms.unshift(next);
    },
    { who: '模拟达人' },
  );
  openSheet({ kind: 'applied' });
}
export function approveApplication(form: number): void {
  const x = project().studio.forms[form];
  if (!x?.two || x.one.trim() === x.two.trim())
    return say('还缺第二件独立作品。');
  confirmFirst(
    '核实自荐资料',
    '请确认身份、两件独立原作、报价与授权说明均已核实。确认后进入自荐来源，仍需判断任务能力。',
    '确认核实',
    () =>
      commit('自荐资料已核实。', (p) => {
        const f = p.studio.forms[form];
        if (!f) return;
        f.state = '已核实';
        if (!inPool(p, f.id)) p.studio.joined.push(f.id);
        if (!f.idea) return;
        const { skills, works } = creator(f.id);
        p.pitches.unshift({
          author: nameOf(f.id),
          price: f.price,
          date: f.date,
          preset: Math.max(
            0,
            presets.findIndex((x) => skills.includes(x.codes[2])),
          ),
          title: f.idea,
          copy: f.note,
          img: works[0]?.frame ?? 0,
        });
      }),
  );
}
export const rejectApplication = (form: number, reason: string): void =>
  commit(
    '已记录补交要求。',
    (p) =>
      void Object.assign(p.studio.forms[form] ?? {}, {
        state: '待补交',
        reason,
      }),
  );

export function saveFeedback(
  index: number,
  verdict: string,
  note: string,
): void {
  commit(
    '已保存反馈，当前名单保持不变。',
    (p) => {
      const t = p.tasks[index];
      if (!t) return;
      p.studio.comments.unshift({
        verdict,
        note,
        key: reviewKey(t, t.lead),
        title: t.title,
        id: t.lead,
        v: t.version,
        at: stamp(),
      });
      remember(
        p,
        '客户反馈',
        nameOf(t.lead) + ' · ' + verdict,
        note,
        t.lead,
        t.codes[2],
      );
    },
    { who: '模拟客户' },
  );
  openSheet({ kind: 'client' });
}
export const resolveComment = (index: number): void =>
  commit('该条意见已处理。', (p) => {
    const c = p.studio.comments[index];
    if (c) c.resolved = true;
  });

export const saveNote = (title: string, body: string, index: number): void =>
  commit(
    '新增项目经验。',
    (p) => remember(p, '项目经验', title, body, null, p.tasks[index]?.codes[2]),
    { view: { memory: { kind: '全部', query: '' } } },
  );
export const keepBrief = (text: string): void =>
  commit('已保存需求原文。', (p) => remember(p, '项目经验', '需求简报', text));
export const saveReversePitch = (
  id: number,
  d: { title: string; copy: string; preset: string },
): void =>
  commit(
    '已提交创意草案，待内部采纳。',
    (p) =>
      void p.pitches.unshift({
        ...d,
        author: nameOf(id),
        price: feeOf(p, id),
        date: p.date,
        img: creator(id).works[0]?.frame ?? 0,
      }),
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
