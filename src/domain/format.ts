/** 表单、表格单元格里可能出现的值。 */
export type Cell = string | number | boolean | null | undefined;

export const PRODUCT = '达人绣';
export const ASSISTANT = PRODUCT + '助手';

export const money = (n: number | string | null | undefined): string =>
  '¥' + Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 });

export const percent = (n: number): string => Math.round(n * 1000) / 10 + '%';

export const clockTime = (): string =>
  new Date().toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });

export const stamp = (): string =>
  new Date().toLocaleDateString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  }) +
  ' ' +
  clockTime();

/** 填写了有限数值，0 也算。 */
export const isNumeric = (v: Cell): boolean =>
  String(v ?? '').trim() !== '' && Number.isFinite(Number(v));

/** 未提供的指标保持未提供，不当作 0。 */
export const metricCount = (v: Cell): string =>
  isNumeric(v) ? Number(v).toLocaleString('zh-CN') : '未提供';

export const reachRate = (plays: Cell, base: Cell): string =>
  isNumeric(plays) && Number(base) > 0
    ? percent(Number(plays) / Number(base))
    : '不可算';
