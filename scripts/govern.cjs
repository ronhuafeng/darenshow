'use strict';
// Accept flat rows or Feishu record-search items. No network, source writes or identity inference.
function textOf(x) {
  if (Array.isArray(x)) return x.map(textOf).join('');
  if (x != null && typeof x === 'object') return textOf(x.text ?? x.link);
  return String(x ?? '').trim();
}
function counts(list) {
  const result = new Map();
  for (const value of list) if (value) result.set(value, (result.get(value) || 0) + 1);
  return result;
}
const topics = [
  ['亲子', /亲子|遛娃|带娃/], ['路线与攻略', /路线|攻略|自驾/],
  ['到店体验', /探店|实探/], ['城市传播', /城市品宣|城市宣传/],
  ['影像风光', /风景|航拍|电影氛围|转场/], ['现场对话', /街访|主持|接戏/],
  ['娱乐资讯', /娱乐资讯/], ['旅行', /旅行|文旅|旅游|出游/]
];
function govern(input) {
  const rows = input.map(r => r.fields || r).filter(r => textOf(r.平台) === '抖音');
  const keys = rows.map(r => textOf(r.达人编号));
  if (keys.some(k => !k) || counts(keys).size !== rows.length) throw Error('内部编号缺失或重复，停止写入');
  const ids = rows.map(r => textOf(r.抖音ID));
  const names = rows.map(r => textOf(r.抖音昵称).normalize('NFKC').toLowerCase());
  const links = rows.map(r => textOf(r.主页链接?.link ?? r.主页链接).split(/[?#]/)[0].replace(/\/+$/, ''));
  const [byId, byName, byLink] = [ids, names, links].map(counts);
  return rows.map((r, i) => {
    const id = ids[i], name = names[i], link = links[i];
    const short = /^https:\/\/v\.douyin\.com\/[^/]+$/i.test(link);
    const risk = [];
    if (byId.get(id) > 1) risk.push('同旧ID');
    if (byLink.get(link) > 1) risk.push('同链接');
    if (byName.get(name) > 1) risk.push('同昵称');
    let identity = '格式通过·类型待核';
    if (!id) identity = !link ? '缺ID及链接' : '缺ID·有链接';
    else if (/^[+-]?\d+(\.\d+)?e[+-]?\d+$|^\d+\.0+$/i.test(id)) identity = '疑似失真';
    else if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,89}$/.test(id)) identity = '格式待核';
    else if (!name || name.length > 80 || /[\r\n\t]/.test(name)) identity = '昵称待核';
    const category = textOf(r.原始内容类型);
    const hints = topics.filter(([,rx]) => rx.test(category)).map(([t]) => t);
    const actual = Number(r.实际成交价), ref = Number(r.星图参考价);
    const price = actual > 0 ? actual : ref;
    const source = actual > 0 ? '历史成交' : ref > 0 ? '星图参考' : '无正价';
    const priceBand = price > 0 ? source + (price <= 5000 ? '≤5000' : '＞5000') : source;
    const gaps = [];
    if (!(Number(r.粉丝量) > 0)) gaps.push('粉丝');
    if (!category) gaps.push('题材');
    if (!(price > 0)) gaps.push('价格');
    if (!(Number(r.近15条均播) > 0)) gaps.push('均播');
    if (!textOf(r.粉丝客源地)) gaps.push('客源');
    if (!r.数据凭证?.length) gaps.push('凭证');
    if (!r.授权项?.length) gaps.push('授权项');
    // Mutually exclusive work queues. Topic and historical prices never establish qualification.
    const queue = !id ? (link ? '补ID·人工查链' : '补源·回查历史')
      : identity !== '格式通过·类型待核' ? '复核原始标识'
      : risk.length ? '核对同名或重复'
      : !(price > 0) ? '补价格'
      : !category ? '补题材'
      : price <= 5000 ? '优先核实档期与授权' : '复询预算与规格';
    return {
      达人编号: keys[i], 核查队列: queue, 旧ID检查: identity,
      主页形态: !link ? '缺失' : short ? '短链待核' : /^https:\/\/v\.douyin\.com\//i.test(link) ? '多段短链待核' : '其他链接待核',
      重复线索: risk.join('、') || '未见精确重复',
      题材线索: hints.join('、') || (category ? '其他待归类' : '缺失'),
      价格口径: priceBand, 待补字段: gaps.join('、') || '逐项核实',
      处理权限: '未验证·禁止评分和导出'
    };
  });
}
module.exports = { govern };

// Run offline on approved JSON only. Output contains internal keys. Keep it out of Git.
if (require.main === module) {
  const all = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const out = govern(all);
  const expected = process.argv[2];
  if (expected !== undefined && out.length !== Number(expected)) throw Error('平台行数不符');
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
