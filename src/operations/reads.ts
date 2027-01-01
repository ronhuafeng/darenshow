import * as z from 'zod';
import { detectAbility, diagnoseBrief, extractBrief } from '../domain/brief.ts';
import { cases, findTag, tags, term } from '../domain/catalog.ts';
import { creator, creators, dimensions, nameOf } from '../domain/creators.ts';
import {
  candidates,
  evaluate,
  feeOf,
  inPool,
  provenWorks,
  rosterIssues,
  seatOf,
  totalFee,
} from '../domain/eligibility.ts';
import {
  findJob,
  jobMessage,
  scopes,
  statusOf,
  steps,
  usedCost,
} from '../domain/jobs.ts';
import { planLineup } from '../domain/lineup.ts';
import {
  type Job,
  levelNames,
  type Project,
  stageNames,
  type Task,
} from '../domain/project.ts';
import { refuse, taskOf } from './define.ts';
import { CreatorId, Uid } from './lineup.ts';

/** agent 用来了解项目的查询，都不改动内容。 */
export interface Read<S extends z.ZodType = z.ZodType> {
  title: string;
  hint: string;
  input: S;
  run: (p: Project, input: z.output<S>) => unknown;
}
const read = <S extends z.ZodType>(r: Read<S>): Read<S> => r;

const seat = (p: Project, id: number | null) =>
  id === null ? null : { id, name: nameOf(id), fee: feeOf(p, id) };
const taskView = (p: Project, t: Task) => ({
  uid: t.uid,
  version: t.version,
  title: t.title,
  kind: t.kind,
  role: t.role,
  place: t.place,
  must: t.must,
  not_enough: t.no,
  verify: t.verify,
  codes: t.codes.map((c) => `${c} ${term(c)}`),
  confirmed: t.checks.every(Boolean) && !t.provisional,
  locked: t.locked,
  lead: seat(p, t.lead),
  alt: seat(p, t.alt),
});
const jobView = (p: Project, j: Job) => ({
  job: j.id,
  title: j.title,
  status: statusOf(p, j),
  step: steps[j.step],
  message: jobMessage(p, j),
  source: scopes[j.source],
  candidates: j.hits.map((id) => ({
    id,
    name: nameOf(id),
    decision: j.checked[id] ?? '待人复核',
  })),
});

export const reads = {
  get_project: read({
    title: '项目概况',
    hint: '先调用它。返回简报、每条拍摄任务和人选、预算、名单里的问题，以及各类待办数量。',
    input: z.object({}),
    run: (p) => ({
      title: p.title,
      brief: p.brief,
      city: p.city,
      people: p.people,
      goal: p.goal,
      first_publish: p.date,
      stage: stageNames[p.stage],
      editable: p.stage === 'draft',
      level: `L${p.studio.level} ${levelNames[p.studio.level - 1]}`,
      budget: p.budget,
      lead_cost: totalFee(p),
      remaining: p.budget - totalFee(p),
      tasks: p.tasks.map((t) => taskView(p, t)),
      problems: rosterIssues(p),
      waiting: {
        evidence: p.asks.map((a) => a.label),
        pitches: p.pitches.flatMap((x, index) =>
          x.state ? [] : [{ index, title: x.title, author: x.author }],
        ),
        applications: p.studio.forms.filter((f) => f.state === '待审核').length,
        client_comments: p.studio.comments.flatMap((c, index) =>
          c.resolved
            ? []
            : [
                {
                  index,
                  about: nameOf(c.id),
                  verdict: c.verdict,
                  note: c.note,
                },
              ],
        ),
      },
      hunts: p.studio.jobs.map((j) => jobView(p, j)),
      hunt_budget: { used: usedCost(p), cap: p.studio.cap },
    }),
  }),
  list_candidates: read({
    title: '候选名单',
    hint: '一条任务的候选、匹配分、资格和缺口。没有资格的人没有分数。',
    input: z.object({ uid: Uid }),
    run: (p, { uid }) => {
      const t = taskOf(p, uid);
      return candidates(p, t).map((c) => ({
        id: c.id,
        name: c.name,
        city: c.city,
        fee: c.fee,
        average_plays_wan: c.views,
        shandong_percent: c.local,
        status: {
          ok: '可入围',
          need: '待补证',
          out: '已排除',
          ban: '已拦截',
          pause: '任务待确认',
        }[c.status],
        score: c.score === null ? null : Number(c.score.toFixed(1)),
        proven_works: provenWorks(p, t, c.id),
        why: c.why || c.reason,
        seat: seatOf(t, c.id) || null,
      }));
    },
  }),
  get_creator: read({
    title: '达人档案',
    hint: '一位达人的作品动作、六维评分、报价和在某条任务里的资格。',
    input: z.object({ id: CreatorId, uid: Uid.optional() }),
    run: (p, { id, uid }) => {
      const c = creator(id);
      const t = uid === undefined ? p.tasks[0] : taskOf(p, uid);
      if (!t) return refuse('项目没有拍摄任务');
      const v = evaluate(p, t, id);
      return {
        id,
        name: c.name,
        city: c.city,
        category: c.category,
        fans_wan: c.fans,
        average_plays_wan: c.views,
        shandong_percent: c.local,
        fee: feeOf(p, id),
        in_pool: inPool(p, id),
        skills: c.skills.map(term),
        works: c.works.map((w) => ({
          title: w.title,
          at: w.span,
          action: w.action,
        })),
        task: t.title,
        eligible: v.ok,
        why: v.why || v.reason,
        dimensions: Object.fromEntries(
          dimensions.map((d, i) => [d, v.dims[i]]),
        ),
        deal_stage: p.studio.deals[id]?.stage ?? '未接洽',
      };
    },
  }),
  search_creators: read({
    title: '搜索达人',
    hint: '按姓名、城市、能力或作品动作搜，包含还没登记的伙伴库线索。',
    input: z.object({ query: z.string().min(1).max(60) }),
    run: (p, { query }) =>
      creators
        .filter((c) =>
          [
            c.name,
            c.city,
            c.category,
            c.reason,
            ...c.skills.map(term),
            ...c.works.flatMap((w) => [w.title, w.action]),
          ]
            .join(' ')
            .includes(query),
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          city: c.city,
          fee: feeOf(p, c.id),
          skills: c.skills.map(term),
          reason: c.reason,
          in_pool: inPool(p, c.id),
        })),
  }),
  plan_lineup: read({
    title: '试算组合',
    hint: '按预算和条件算出可行的整组人选，不改名单。得到 ids 和 alts 后可交给 apply_lineup。没有可行组合时返回最低费用。',
    input: z.object({
      budget: z.number().positive().optional().describe('默认用项目预算'),
      prefer: z
        .enum(['score', 'cost', 'views', 'local'])
        .default('score')
        .describe('score 匹配分，cost 省钱，views 均播，local 山东受众'),
      keep: CreatorId.optional().describe('保留这位现任主推'),
      omit: CreatorId.optional().describe('不再使用这位'),
    }),
    run: (p, { budget = p.budget, prefer, keep, omit }) => {
      const { best, min } = planLineup(p, {
        cap: budget,
        cheap: prefer === 'cost',
        by: prefer === 'cost' ? 'score' : prefer,
        keep: keep ?? null,
        omit: omit ?? null,
      });
      if (!best)
        return {
          feasible: false,
          lowest_cost: Number.isFinite(min) ? min : null,
          budget,
        };
      return {
        feasible: true,
        budget,
        ids: best.ids,
        alts: best.alts,
        cost: best.cost,
        current_cost: totalFee(p),
        tasks: p.tasks.map((t, i) => ({
          uid: t.uid,
          title: t.title,
          now: [nameOf(t.lead), nameOf(t.alt)],
          next: [nameOf(best.ids[i]), nameOf(best.alts[i])],
        })),
      };
    },
  }),
  get_hunt: read({
    title: '寻人进度',
    hint: '一项寻人停在哪里、找到谁、执行记录。',
    input: z.object({ job: z.number().int() }),
    run: (p, { job }) => {
      const j = findJob(p, job);
      return j
        ? { ...jobView(p, j), goal: j.goal, log: j.log }
        : refuse('没有这项寻人任务');
    },
  }),
  diagnose_brief: read({
    title: '诊断简报',
    hint: '检查一段客户需求缺哪些关键信息，并提取能识别的字段。',
    input: z.object({ text: z.string().min(1).max(8000) }),
    run: (_, { text }) => ({
      checks: diagnoseBrief(text),
      fields: extractBrief(text),
      ability: detectAbility(text) && term(detectAbility(text)),
    }),
  }),
  search_tags: read({
    title: '查标签和案例',
    hint: '查产品 P、动机 M、能力 A、结构 S 的标签编码和定义，以及策划案例。新增任务前用它找编码。',
    input: z.object({
      query: z.string().max(60).default(''),
      group: z.enum(['P', 'M', 'A', 'S', 'C']).optional(),
    }),
    run: (_, { query, group }) => [
      ...tags
        .filter(
          (t) =>
            (!group || t[0]?.startsWith(group)) && t.join().includes(query),
        )
        .slice(0, 30)
        .map((t) => ({
          code: t[0],
          name: t[3],
          meaning: t[5],
          signal: t[6],
          counter: t[7],
        })),
      ...cases
        .filter(
          (c) =>
            (!group || group === 'C') &&
            [c.title, c.destination, c.place].join().includes(query),
        )
        .slice(0, 12)
        .map((c) => ({
          code: c.code,
          name: c.title,
          meaning: c.place,
          codes: c.codes.map((x) => `${x} ${findTag(x)?.[3]}`),
        })),
    ],
  }),
  search_memory: read({
    title: '查组织记忆',
    hint: '查本项目记录过的复核、反馈、商务和经验。引用前要重新核对时效。',
    input: z.object({ query: z.string().max(60).default('') }),
    run: (p, { query }) =>
      p.studio.notes
        .filter((n) => [n.kind, n.title, n.body].join(' ').includes(query))
        .slice(0, 20),
  }),
};
