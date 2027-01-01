import { readFileSync } from 'node:fs';
import {
  fieldsOf,
  isFilled,
  linkOf,
  nickOf,
  repeated,
  type Row,
  tally,
  textOf,
} from './records.ts';

const topics: [string, RegExp][] = [
  ['亲子', /亲子|遛娃|带娃/],
  ['路线与攻略', /路线|攻略|自驾/],
  ['到店体验', /探店|实探/],
  ['城市传播', /城市品宣|城市宣传/],
  ['影像风光', /风景|航拍|电影氛围|转场/],
  ['现场对话', /街访|主持|接戏/],
  ['娱乐资讯', /娱乐资讯/],
  ['旅行', /旅行|文旅|旅游|出游/],
];
/** 互斥的跟进队列与独立检查列。不联网、不写回来源、不推断身份。 */
export function govern(input: readonly Row[]): Record<string, string>[] {
  const rows = input.map(fieldsOf).filter((r) => textOf(r.平台) === '抖音');
  const keys = rows.map((r) => textOf(r.达人编号));
  if (keys.some((k) => !k) || tally(keys).size !== rows.length)
    throw new Error('内部编号缺失或重复，停止写入');
  const ids = rows.map((r) => textOf(r.抖音ID));
  const names = rows.map(nickOf);
  const links = rows.map(linkOf);
  const byId = tally(ids),
    byName = tally(names),
    byLink = tally(links);
  return rows.map((r, i) => {
    const id = ids[i] ?? '',
      name = names[i] ?? '',
      link = links[i] ?? '';
    const short = /^https:\/\/v\.douyin\.com\/[^/]+$/i.test(link);
    const risk: string[] = [];
    if (repeated(byId, id)) risk.push('同旧ID');
    if (repeated(byLink, link)) risk.push('同链接');
    if (repeated(byName, name)) risk.push('同昵称');
    let identity = '格式通过·类型待核';
    if (!id) identity = !link ? '缺ID及链接' : '缺ID·有链接';
    else if (/^[+-]?\d+(\.\d+)?e[+-]?\d+$|^\d+\.0+$/i.test(id))
      identity = '疑似失真';
    else if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,89}$/.test(id))
      identity = '格式待核';
    else if (!name || name.length > 80 || /[\r\n\t]/.test(name))
      identity = '昵称待核';
    const category = textOf(r.原始内容类型);
    const hints = topics.filter(([, rx]) => rx.test(category)).map(([t]) => t);
    const actual = Number(r.实际成交价),
      ref = Number(r.星图参考价);
    const price = actual > 0 ? actual : ref;
    const source = actual > 0 ? '历史成交' : ref > 0 ? '星图参考' : '无正价';
    const priceBand =
      price > 0 ? source + (price <= 5000 ? '≤5000' : '＞5000') : source;
    const gaps: string[] = [];
    if (!(Number(r.粉丝量) > 0)) gaps.push('粉丝');
    if (!category) gaps.push('题材');
    if (!(price > 0)) gaps.push('价格');
    if (!(Number(r.近15条均播) > 0)) gaps.push('均播');
    if (!textOf(r.粉丝客源地)) gaps.push('客源');
    if (!isFilled(r.数据凭证)) gaps.push('凭证');
    if (!isFilled(r.授权项)) gaps.push('授权项');
    // 队列互斥。题材和历史价格从不代表资格。
    const queue = !id
      ? link
        ? '补ID·人工查链'
        : '补源·回查历史'
      : identity !== '格式通过·类型待核'
        ? '复核原始标识'
        : risk.length
          ? '核对同名或重复'
          : !(price > 0)
            ? '补价格'
            : !category
              ? '补题材'
              : price <= 5000
                ? '优先核实档期与授权'
                : '复询预算与规格';
    return {
      达人编号: keys[i] ?? '',
      核查队列: queue,
      旧ID检查: identity,
      主页形态: !link
        ? '缺失'
        : short
          ? '短链待核'
          : /^https:\/\/v\.douyin\.com\//i.test(link)
            ? '多段短链待核'
            : '其他链接待核',
      重复线索: risk.join('、') || '未见精确重复',
      题材线索: hints.join('、') || (category ? '其他待归类' : '缺失'),
      价格口径: priceBand,
      待补字段: gaps.join('、') || '逐项核实',
      处理权限: '未验证·禁止评分和导出',
    };
  });
}
// 只在获准环境离线运行。输出含内部编号，不得进入 Git。
if (import.meta.main) {
  const out = govern(JSON.parse(readFileSync(0, 'utf8')) as Row[]);
  const expected = process.argv[2];
  if (expected !== undefined && out.length !== Number(expected))
    throw new Error('平台行数不符');
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
