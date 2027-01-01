import { readFileSync } from 'node:fs';
import { fillPage } from './records.ts';

const queues = [
  '优先核实档期与授权',
  '核对同名或重复',
  '复核原始标识',
  '补ID·人工查链',
  '补源·回查历史',
  '补价格',
  '补题材',
  '复询预算与规格',
];
const columns = [
  '达人编号',
  '核查队列',
  '旧ID检查',
  '主页形态',
  '重复线索',
  '题材线索',
  '价格口径',
  '待补字段',
  '处理权限',
];
/** 把治理结果做成可筛选的离线工作台。只接受治理脚本的最小字段集。 */
export function review(
  rows: readonly Record<string, string>[],
  date: string | undefined,
): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error('请提供快照日期 YYYY-MM-DD');
  if (!rows.length || new Set(rows.map((r) => r.达人编号)).size !== rows.length)
    throw new Error('无记录或编号重复');
  for (const r of rows) {
    if (
      Object.keys(r).length !== columns.length ||
      columns.some((k) => typeof r[k] !== 'string' || !r[k]) ||
      !queues.includes(r.核查队列 ?? '') ||
      r.处理权限 !== '未验证·禁止评分和导出'
    )
      throw new Error('只接受治理脚本的最小字段集');
  }
  const rank = (r: Record<string, string>) => queues.indexOf(r.核查队列 ?? '');
  const sorted = rows.slice().sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.达人编号 ?? '').localeCompare(b.达人编号 ?? '', 'zh-CN', {
        numeric: true,
      }),
  );
  const template = readFileSync(
    new URL('review.template.html', import.meta.url),
    'utf8',
  );
  return fillPage(template, { date, rows: sorted });
}

if (import.meta.main)
  process.stdout.write(
    review(
      JSON.parse(readFileSync(0, 'utf8')) as Record<string, string>[],
      process.argv[2],
    ),
  );
