/** 飞书导出的一行：扁平字段，或包在 fields 里。 */
export type Row = Record<string, unknown>;
export const fieldsOf = (r: Row): Row =>
  r.fields && typeof r.fields === 'object' ? (r.fields as Row) : r;

/** 飞书的富文本、公式和链接都取成一段文字。 */
export function textOf(v: unknown): string {
  if (Array.isArray(v)) return v.map(textOf).join('');
  if (v && typeof v === 'object') {
    const { value, text, link } = v as Row;
    return textOf(value ?? text ?? link);
  }
  return String(
    (v as string | number | boolean | null | undefined) ?? '',
  ).trim();
}
export function linkOf(r: Row): string {
  const v = r.主页链接;
  const link =
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Row).link : null;
  return textOf(link ?? v)
    .split(/[?#]/)[0]!
    .replace(/\/+$/, '');
}
export const nickOf = (r: Row): string =>
  textOf(r.抖音昵称).normalize('NFKC').toLowerCase();
export const isFilled = (v: unknown): boolean =>
  (Array.isArray(v) || typeof v === 'string') && v.length > 0;

/** 每个非空值出现几次。 */
export function tally(values: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}
export const repeated = (counts: Map<string, number>, v: string): boolean =>
  (counts.get(v) ?? 0) > 1;

/** 数据放进离线页面，不能提前结束 script 标签。 */
export const fillPage = (template: string, data: unknown): string =>
  template.replace('__DATA__', () =>
    JSON.stringify(data).replace(/</g, '\\u003c'),
  );
