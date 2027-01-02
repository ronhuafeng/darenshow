import * as z from 'zod';
import { findTag } from '../domain/catalog.ts';
import { isSpan } from '../domain/intake.ts';
import {
  type FactData,
  followStates,
  outcomeResults,
  rowOutcome,
  type ImportedRow,
} from '../domain/people.ts';
import { parseTable } from '../domain/csv.ts';
import { checkRows, type ParsedRow, today } from '../domain/intake.ts';
import { refuse, type Role } from './define.ts';
import { ImportInput } from './intake.ts';

/** 达人库的改动。网页和服务端用同一份输入说明。 */
const Text = (max: number) => z.string().trim().max(max).default('');
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '请填写日期');
const About = {
  person: z.number().int(),
  project: z.number().int().nullable().default(null),
};

export const PeopleImport = ImportInput.extend({
  batch: Text(60),
});
/** 检查一张名单。已在库里的保留原记录，每一行都说明去向。 */
export function readList(
  input: z.output<typeof PeopleImport>,
  existing: readonly ParsedRow[],
): { fresh: ParsedRow[]; rows: ImportedRow[] } {
  if (input.captured > today()) refuse('快照日期不能晚于今天。');
  const checked = checkRows(parseTable(input.raw), input.mapping, existing);
  return {
    fresh: checked.filter((r) => !r.issue),
    rows: checked.map((r) => rowOutcome(r.n, r.issue)),
  };
}

export const GrantInput = z.object({
  person: z.number().int(),
  claim: z.object({
    rights: z.string().trim().min(1).max(60),
    grantUntil: Day,
    checked: Text(2),
    allowReview: Text(2),
    allowExport: Text(2),
    allowModel: Text(2),
  }),
});
export const WorkInput = z.object({
  ...About,
  ability: z.string().refine((c) => !!findTag(c), '没有这项能力'),
  work: z.string().trim().min(1, '请填写作品编号').max(80),
  span: z.string().trim().refine(isSpan, '时间段按 00:08–00:24 填写'),
  saw: z.string().trim().min(1, '请写下看到了什么').max(500),
  verdict: z.enum(['yes', 'no', 'unsure']),
});
export const ReplyInput = z.object({
  ...About,
  fee: z.number().positive().max(10_000_000).nullable().default(null),
  spec: Text(120),
  free: z.union([Day, z.literal('')]).default(''),
  willing: z.enum(['yes', 'no', '']).default(''),
  clash: z.enum(['yes', 'no', '']).default(''),
  until: z.union([Day, z.literal('')]).default(''),
  note: Text(500),
});
export const FollowInput = z.object({
  ...About,
  owner: z.string().trim().min(1, '请填写负责人').max(40),
  state: z.enum(followStates),
  note: Text(500),
});
export const OutcomeInput = z.object({
  ...About,
  result: z.enum(outcomeResults),
  note: z.string().trim().min(1, '请写下原因或表现').max(500),
});

/** 记一条事实需要的角色，和整理成要存的内容。 */
export const factInputs = {
  work: { role: 'reviewer', input: WorkInput },
  reply: { role: 'operator', input: ReplyInput },
  follow: { role: 'operator', input: FollowInput },
  outcome: { role: 'operator', input: OutcomeInput },
} satisfies Record<FactData['kind'], { role: Role; input: z.ZodType }>;
export const isFactKind = (v: string): v is FactData['kind'] =>
  Object.hasOwn(factInputs, v);

export function readFact(
  kind: FactData['kind'],
  raw: unknown,
): { person: number; project: number | null; data: FactData } {
  const { person, project, ...rest } = factInputs[kind].input.parse(raw);
  const data = { kind, ...rest } as FactData;
  if (data.kind === 'reply') {
    const { fee, free, willing, clash, until, note, spec } = data;
    if (fee === null && !free && !willing && !clash && !note)
      refuse('请至少记下一项回复。');
    if ((fee !== null || free) && !until)
      refuse('报价和档期要写有效期，过后需要重新问。');
    if (fee !== null && !spec) refuse('请写明报价包含什么。');
    if ((willing || clash) && project === null)
      refuse('是否愿意和竞品情况要对应一个项目。');
  }
  if (data.kind === 'outcome' && project === null)
    refuse('合作结果要对应一个项目。');
  return { person, project, data };
}
