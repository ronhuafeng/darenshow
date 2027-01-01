import * as z from 'zod';
import { presets } from '../domain/catalog.ts';
import { creator, nameOf } from '../domain/creators.ts';
import { feeOf, inPool, reviewKey } from '../domain/eligibility.ts';
import { money, stamp } from '../domain/format.ts';
import { type Application, type Project, remember } from '../domain/project.ts';
import { define, refuse, requireDraft, taskOf } from './define.ts';
import { CreatorId, Uid, Words } from './lineup.ts';

export const dealStages = [
  '待联系',
  '已邀约',
  '洽谈中',
  '已确认',
  '已婉拒',
] as const;
const At = z.number().int().min(0);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Optional = z.string().max(2000).default('');
const formOf = (p: Project, index: number): Application =>
  p.studio.forms[index] ?? refuse('没有这份自荐');

export const collabOperations = {
  save_deal: define({
    title: '记录商务进展',
    hint: '只能由人记录真实沟通。勾选 apply 后按本轮报价计价。',
    role: 'operator',
    agent: 'never',
    input: z.object({
      id: CreatorId,
      stage: z.enum(dealStages),
      proposal: z.number().positive().max(9999999),
      date: Day,
      follow: z.union([Day, z.literal('')]).default(''),
      note: Words,
      apply: z.boolean().default(false),
    }),
    run(p, { id, stage, proposal, date, follow, note, apply }) {
      if (stage === '已婉拒' || apply) requireDraft(p);
      const before = p.studio.deals[id];
      const quote = apply ? proposal : before?.quote || creator(id).fee;
      p.studio.deals[id] = {
        ...before,
        id,
        stage,
        date,
        follow,
        note,
        quote,
        proposal: String(proposal),
        history: [
          { stage, date, note, quote: proposal, at: stamp() },
          ...(before?.history ?? []),
        ],
      };
      remember(
        p,
        '商务进展',
        nameOf(id) + ' · ' + stage,
        note + ' · 本轮报价 ' + money(proposal),
        id,
      );
      return '已登记商务进展，当前计价 ' + money(quote) + '。';
    },
  }),
  draft_message: define({
    title: '保存邀约草稿',
    hint: '为一位达人起草邀约。只存草稿，由人复制后自行发送。',
    role: 'operator',
    agent: 'draft',
    input: z.object({ id: CreatorId, message: Words }),
    run(p, { id, message }) {
      p.studio.deals[id] = {
        id,
        stage: '待联系',
        ...p.studio.deals[id],
        message,
      };
      return '已保存给' + nameOf(id) + '的邀约草稿，未发送。';
    },
  }),
  submit_application: define({
    title: '提交自荐',
    hint: '只能由达人本人或其代理提交。',
    role: 'operator',
    agent: 'never',
    who: '模拟达人',
    input: z.object({
      form: At.nullable().describe('补交时为原申请序号'),
      id: CreatorId,
      price: z.string(),
      date: Day,
      one: Words,
      two: Optional,
      note: Words,
      rights: Words,
      report: Optional,
      idea: Optional,
    }),
    run(p, { form, ...d }) {
      if (d.two && d.one === d.two.trim()) refuse('两件原作不能重复。');
      const next: Application = { ...d, at: stamp(), state: '待审核' };
      if (form === null) p.studio.forms.unshift(next);
      else {
        formOf(p, form);
        p.studio.forms[form] = next;
      }
      return '已交给项目负责人审核。';
    },
  }),
  approve_application: define({
    title: '核实自荐资料',
    hint: '只能由人核实身份、两件原作、报价和授权。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({ form: At }),
    run(p, { form }) {
      const f = formOf(p, form);
      if (!f.two || f.one.trim() === f.two.trim())
        refuse('还缺第二件独立作品。');
      f.state = '已核实';
      if (!inPool(p, f.id)) p.studio.joined.push(f.id);
      if (f.idea) {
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
      }
      return '自荐资料已核实。';
    },
  }),
  reject_application: define({
    title: '要求补交',
    hint: '只能由人要求达人补交材料。',
    role: 'reviewer',
    agent: 'never',
    input: z.object({ form: At, reason: Words }),
    run(p, { form, reason }) {
      Object.assign(formOf(p, form), { state: '待补交', reason });
      return '已记录补交要求。';
    },
  }),
  save_feedback: define({
    title: '记录客户反馈',
    hint: '只能记录客户真实的意见，不改名单。',
    role: 'viewer',
    agent: 'never',
    who: '模拟客户',
    input: z.object({
      uid: Uid,
      verdict: z.enum(['认可', '换人', '调整拍法']),
      note: Words,
    }),
    run(p, { uid, verdict, note }) {
      const t = taskOf(p, uid);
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
      return '已保存反馈，当前名单保持不变。';
    },
  }),
  resolve_comment: define({
    title: '标记意见已处理',
    hint: '客户意见处理完后标记。',
    role: 'operator',
    agent: 'propose',
    input: z.object({ index: At }),
    run(p, { index }) {
      const c = p.studio.comments[index] ?? refuse('没有这条意见');
      c.resolved = true;
      return '该条意见已处理。';
    },
  }),
  add_note: define({
    title: '记录项目经验',
    hint: '把可复用的经验写进组织记忆，写清适用场景和例外。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      title: Words,
      body: Words.max(8000),
      uid: Uid.nullable(),
    }),
    run(p, { title, body, uid }) {
      const code = uid === null ? '' : taskOf(p, uid).codes[2];
      remember(p, '项目经验', title, body, null, code);
      return '新增项目经验。';
    },
  }),
  pitch_from_creator: define({
    title: '从达人能力反推创意',
    hint: '按一位达人做过的动作起草拍法，进入创意征集待采纳。',
    role: 'operator',
    agent: 'draft',
    input: z.object({
      id: CreatorId,
      title: Words,
      copy: Words,
      preset: z
        .number()
        .int()
        .min(0)
        .max(presets.length - 1),
    }),
    run(p, { id, ...d }) {
      p.pitches.unshift({
        ...d,
        author: nameOf(id),
        price: feeOf(p, id),
        date: p.date,
        img: creator(id).works[0]?.frame ?? 0,
      });
      return '已提交创意草案，待内部采纳。';
    },
  }),
};
