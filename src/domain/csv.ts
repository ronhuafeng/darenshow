import type { Cell } from './format.ts';

/** 以 = + - @ 开头的单元格会被表格软件当公式执行，前面加单引号。 */
export const toCSV = (rows: readonly (readonly Cell[])[]): string =>
  '\ufeff' +
  rows
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            String(x ?? '')
              .replace(/^\s*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');

const MAX_CHARS = 1_500_000;
const SENSITIVE =
  /手机|微信号|身份证|银行卡|cookie|secret|token|password|口令|密码|密钥/i;

/** 解析表头加数据行，拒绝过大、编码错误或带敏感列的表。 */
export function parseTable(input: string): string[][] {
  if (input.length > MAX_CHARS)
    throw new Error('单次请使用 1.5 MB 以内的表格。');
  const raw = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const separator = raw.split('\n')[0]?.includes('\t') ? '\t' : ',';
  const all: string[][] = [];
  let line: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    line.push(cell.trim());
    cell = '';
    if (line.length > 120)
      throw new Error('请先选出需要的列。每次最多 120 列。');
  };
  const endLine = () => {
    endCell();
    if (line.some(Boolean)) all.push(line);
    line = [];
  };
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"' && quoted && raw[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"' && (quoted || !cell)) quoted = !quoted;
    else if (!quoted && c === separator) endCell();
    else if (!quoted && c === '\n') endLine();
    else cell += c;
  }
  if (quoted) throw new Error('有未闭合的引号，请检查 CSV。');
  endLine();
  const head = all[0];
  if (!head || all.length < 2 || head.length < 2)
    throw new Error('请包含表头、标识和昵称，使用飞书复制的表格或 UTF-8 CSV。');
  if (all.length > 1001) throw new Error('请分批导入，每批最多 1,000 行。');
  if (head.some((k) => SENSITIVE.test(k)))
    throw new Error('检测到敏感列，请删除后再导入。只需要平台、标识与昵称。');
  if (head.join('').includes('\uFFFD'))
    throw new Error('文件编码不匹配。请另存为 UTF-8 CSV。');
  return all;
}
