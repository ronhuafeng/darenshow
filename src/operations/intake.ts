import * as z from 'zod';
import { parseTable } from '../domain/csv.ts';
import { grantRef, type Grants } from '../domain/grants.ts';
import {
  checkRows,
  type IntakeRow,
  isIdKind,
  isOrigin,
  isSpan,
  originNames,
  type ProofForm,
  today,
} from '../domain/intake.ts';
import { clockTime } from '../domain/format.ts';
import { refuse } from './define.ts';

/** 名单的改动。规则和演示模式一致，服务端与浏览器共用。 */
export const MAX_ROWS = 1000;

export const ImportInput = z.object({
  raw: z.string().min(1).max(1_500_000),
  src: z.string().refine(isOrigin, '未知来源'),
  captured: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mapping: z.object({
    kind: z.string().refine(isIdKind, '未知标识类型'),
    key: z.number().int(),
    name: z.number().int(),
    platform: z.number().int(),
  }),
});
export interface ImportResult {
  rows: IntakeRow[];
  added: number;
  /** 每个跳过的行和原因。 */
  skipped: { n: number; issue: string }[];
}
export function importRows(
  existing: readonly IntakeRow[],
  input: z.infer<typeof ImportInput>,
): ImportResult {
  const { src, captured, mapping } = input;
  if (captured > today()) refuse('请确认来源和快照日期。');
  const checked = checkRows(parseTable(input.raw), mapping, existing);
  const incoming = checked.filter((x) => !x.issue);
  if (existing.some((x) => (x.src === 'demo') !== (src === 'demo')))
    refuse('教学样例和业务资料分开核验，请先清空本题核验池。');
  if (!incoming.length) refuse('没有可导入的行。请检查字段、重复和平台。');
  if (existing.length + incoming.length > MAX_ROWS)
    refuse('当前任务最多保留 1,000 条，请拆分任务。');
  const batch = [originNames[src], captured, clockTime()].join(' · ');
  return {
    rows: [
      ...existing,
      ...incoming.map((r) => ({ ...r, src, captured, batch, proof: {} })),
    ],
    added: incoming.length,
    skipped: checked.flatMap(({ n, issue }) => (issue ? [{ n, issue }] : [])),
  };
}

export const ProofInput = z.object({
  key: z.string().min(1),
  proof: z.record(z.string().max(40), z.string().max(4000)),
});
/** 保存一行的核验。授权在这里登记，编号撤过就不能再用。 */
export function saveRowProof(
  rows: readonly IntakeRow[],
  { key, proof }: z.infer<typeof ProofInput>,
  grants: Grants,
): IntakeRow[] {
  const row = rows.find((r) => r.key === key);
  if (!row) return refuse('原记录已变化，请重新打开。');
  const v: ProofForm = Object.fromEntries(
    Object.entries(proof).map(([k, x]) => [k, x.trim()]),
  );
  if (v.first && v.first === v.second) refuse('两条作品编号相同，请检查原作。');
  if (v.bound && rows.some((x) => x !== row && x.proof.bound === v.bound))
    refuse('此内部账号已绑定本题另一条记录，请先复核标识，避免重复计入。');
  for (const span of [v.span1, v.span2])
    if (span && !isSpan(span))
      refuse('请按 00:08–00:24 填写时间段，结束时间需晚于开始。');
  const demo = row.src === 'demo';
  v.rights = grantRef(v.rights);
  if (grants.revoked(v, demo)) refuse('该编号已撤权，请核实新的授权。');
  if (grants.revoked(row.proof, demo)) return rows.filter((x) => x !== row);
  grants.register(v, demo, today());
  return rows.map((x) => (x === row ? { ...row, proof: v } : x));
}
/** 去掉引用了已撤授权的行。 */
export const withoutRevoked = (
  rows: readonly IntakeRow[],
  grants: Grants,
): IntakeRow[] =>
  rows.filter((r) => !grants.revoked(r.proof, r.src === 'demo'));
