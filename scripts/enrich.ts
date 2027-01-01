import { readFileSync } from 'node:fs';
import {
  fieldsOf,
  fillPage,
  isFilled,
  linkOf,
  nickOf,
  repeated,
  type Row,
  tally,
  textOf,
} from './records.ts';

function positive(v: unknown): number | null {
  const s = textOf(v);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number.isFinite(+s) && +s > 0 ? +s : null;
}
function date(s: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s ? +d : null;
}
/** 解析一批冻结编号的历史档案。不联网，输出不含原始备注、昵称和链接。 */
export function enrich(
  input: readonly Row[],
  keys: readonly string[],
  asOf: string,
) {
  const today = date(asOf);
  if (today === null) throw new Error('无效核查日');
  const wanted = new Set(keys.map(textOf));
  if (!wanted.size || wanted.size !== keys.length || wanted.has(''))
    throw new Error('批次主键重复或缺失');
  const byKey = new Map<string, Row>();
  for (const item of input) {
    const r = fieldsOf(item),
      key = textOf(r.达人编号);
    if (!wanted.has(key)) continue;
    if (byKey.has(key) || textOf(r.平台) !== '抖音')
      throw new Error('来源主键冲突或平台不符');
    byKey.set(key, r);
  }
  if (byKey.size !== wanted.size)
    throw new Error('来源行缺失，禁止替换历史批次');
  const rows = [...wanted].map((k) => byKey.get(k) ?? {});
  const notes = rows.map((r) => textOf(r.历史档案备注));
  const section = (s: string, k: string) =>
    s.match(new RegExp('【' + k + '】([^【\\n\\r]*)'))?.[1]?.trim() || '';
  const sourceCounts = tally(notes.map((n) => section(n, '源库编号')));
  const idCounts = tally(rows.map((r) => textOf(r.抖音ID)));
  const linkCounts = tally(rows.map(linkOf));
  const names = tally(rows.map(nickOf));
  return rows.map((r, i) => {
    const warnings: string[] = [];
    const note = notes[i] ?? '',
      src = section(note, '源库编号');
    const account = textOf(r.抖音ID);
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,89}$/.test(account) ||
      /^[+-]?\d+(\.\d+)?e[+-]?\d+$|^\d+\.0+$/i.test(account)
    )
      warnings.push('旧标识缺失或格式待核');
    if (!src || sourceCounts.get(src) !== 1) warnings.push('迁移主键待核');
    if (
      repeated(idCounts, account) ||
      repeated(linkCounts, linkOf(r)) ||
      repeated(names, nickOf(r))
    )
      warnings.push('同标识、同昵称或同链接待核');
    if (!/^https:\/\/v\.douyin\.com\/[^/\s]+$/i.test(linkOf(r)))
      warnings.push('短链形态待核');
    if (section(note, '曾用名')) warnings.push('有曾用名，核对同一主体');
    const history = section(note, '历史出现').match(
      /^出现(\d+)次·涉及(\d+)个项目·来源文件(\d+)个$/,
    );
    const mentions = history ? Number(history[1]) : null,
      projects = history ? Number(history[2]) : null,
      files = history ? Number(history[3]) : null;
    const list = section(note, '涉及项目').split('、').filter(Boolean);
    if (
      !history ||
      !mentions ||
      !projects ||
      !files ||
      mentions < projects ||
      list.length !== projects
    )
      warnings.push('历史计数待复核');
    if (list.some((x) => !/\(\d{2}\/(0[1-9]|1[0-2])\)$/.test(x)))
      warnings.push('项目条目缺标准月份');
    const tm = section(note, '时间').match(
      /^首次(\d{4}-\d{2}-\d{2})\s*\/\s*最近(\d{4}-\d{2}-\d{2})$/,
    );
    const first = tm?.[1] ?? '',
      last = tm?.[2] ?? '';
    const from = date(first),
      to = date(last);
    const ok = from !== null && to !== null && from <= to && to <= today;
    if (!ok) warnings.push('档案日期待复核');
    const memo = section(note, '历史备注');
    if (/档期/.test(memo)) warnings.push('旧档期不可沿用');
    if (/已拍/.test(memo)) warnings.push('已拍字样需关联订单');
    if (/\]\s*\d+(?:\.\d+)?\s*$/.test(memo))
      warnings.push('无口径数字不补价格');
    const ip = textOf(r.IP驻地);
    const location = !ip
      ? '未填'
      : /^[-—–]+$/.test(ip)
        ? '占位符'
        : ip === '全国'
          ? '泛范围'
          : '已有地域文本';
    const fans = positive(r.粉丝量);
    const tier = !fans
      ? '待核'
      : fans >= 1e6
        ? '头部≥100万'
        : fans >= 2e5
          ? '腰部20-100万'
          : fans >= 5e4
            ? 'KOC5-20万'
            : '素人<5万';
    if (!fans || textOf(r.粉丝层级自动) !== tier)
      warnings.push('粉丝层级待复核');
    const legacy = section(note, '等级标签');
    const bounds = legacy.match(
      /^(\d+)(?:-(\d+))?(?:万粉|[wW])(?:及以上|\s|$)/,
    );
    let tierCheck = '无旧标签';
    if (legacy) {
      tierCheck = '口径待核';
      if (fans && bounds && (bounds[2] || legacy.includes('及以上'))) {
        const mismatch =
          fans < Number(bounds[1]) * 10000 ||
          (!!bounds[2] && fans > Number(bounds[2]) * 10000);
        tierCheck = mismatch ? '超出旧区间' : '落在旧区间';
        if (mismatch) warnings.push('粉丝量与历史等级不一致，核实快照日期');
      }
    }
    const actual = positive(r.实际成交价),
      ref = positive(r.星图参考价),
      used = actual ?? ref;
    const pricing =
      !used || used > 5000
        ? '重核入池条件'
        : !actual
          ? '仅星图参考'
          : !ref
            ? '仅历史成交'
            : ref > 5000
              ? '双价跨预算'
              : '双价在预算内';
    if (!used || positive(r.有效报价元) !== used) warnings.push('价格公式待核');
    const raw = textOf(r.原始内容类型);
    const clues: string[] = [];
    if (/亲子|遛娃/.test(raw)) clues.push('亲子遛娃');
    if (/攻略/.test(raw)) clues.push('旅游攻略');
    if (/情侣日常/.test(raw)) clues.push('情侣日常');
    if (/素人职人KOC/.test(raw)) clues.push('素人职人KOC');
    if (/城市Vlog/i.test(raw)) clues.push('城市Vlog');
    const onsite = /探店|实探/.test(raw);
    const family = clues.includes('亲子遛娃'),
      route = clues.includes('旅游攻略');
    const ask = family
      ? '亲子引导'
      : route
        ? '路线实测'
        : onsite
          ? '现场体验'
          : /风景短片/.test(raw)
            ? '影像拍摄'
            : /城市品宣/.test(raw)
              ? '城市内容'
              : '题材待核';
    const prompts: Record<string, string> = {
      亲子引导:
        '请提供成人提问、留白和孩子自主回应的连续片段，先确认监护人授权。',
      路线实测:
        '请提供从起点到终点的路线、换乘与实测用时片段，标明本人实际参与环节。',
      现场体验:
        '请确认体验对象和亲自到场的环节，提供过程与结论片段，不预设美食或带货。',
      影像拍摄:
        '请标明实拍机位、运镜及本人负责的部分，区分自摄、素材与团队制作。',
      城市内容: '请说明城市项目中本人担任的角色，提供现场讲解或出镜片段。',
      题材待核: '请先说明适合哪种文旅题材，附本人主导的代表作品与负责环节。',
    };
    const priceAsk: Record<string, string> = {
      双价跨预算:
        '历史成交与参考价分处预算线两侧，请分列发布、制作、差旅和授权费用，确认可否控制在 5,000 元内。',
      双价在预算内:
        '核实两种旧价格对应的规格，重新确认本次含制作报价与有效期。',
      仅星图参考:
        '缺历史成交依据，请索取本次正式报价与有效期，不沿用平台参考价。',
      仅历史成交: '请确认原合作规格及最新报价有效期，避免把旧成交当现价。',
      重核入池条件: '原入池口径不再成立，先复核来源和预算。',
    };
    const manual: string[] = [];
    if (!positive(r.近15条均播)) manual.push('均播');
    if (!textOf(r.粉丝客源地)) manual.push('客源');
    if (!isFilled(r.数据凭证)) manual.push('数据凭证');
    if (!isFilled(r.授权项)) manual.push('授权项');
    const evidence = (
      [
        [/亲子/, '亲子'],
        [/遛娃/, '遛娃'],
        [/攻略/, '攻略'],
        [/情侣日常/, '情侣日常'],
        [/城市品宣/, '城市品宣'],
        [/风景短片/, '风景短片'],
        [/探店/, '探店'],
        [/实探/, '实探'],
        [/娱乐/, '娱乐'],
        [/Vlog/i, 'Vlog'],
        [/KOC/i, 'KOC'],
        [/分享/, '分享'],
        [/旅行/, '旅行'],
      ] as const
    )
      .filter(([rx]) => rx.test(raw))
      .map(([, label]) => label);
    return {
      evidence,
      key: textOf(r.达人编号),
      mentions,
      projects,
      files,
      first: ok ? first : null,
      last: ok ? last : null,
      age: ok ? (today - to) / 86400000 : null,
      location,
      tier,
      tierCheck,
      pricing,
      relationship:
        actual && ref
          ? actual < ref
            ? '成交低于参考'
            : actual === ref
              ? '双价相同'
              : '成交高于参考'
          : '缺对照',
      existingTag: !!textOf(r.内容题材标签),
      clues,
      ask,
      prompts: prompts[ask],
      priceAsk: priceAsk[pricing],
      warnings,
      manual,
      permission: '未验证',
      hasOrder: isFilled((r.结算记录 as Row | undefined)?.link_record_ids),
    };
  });
}

if (import.meta.main) {
  const { records, keys, asOf } = JSON.parse(readFileSync(0, 'utf8')) as {
    records: Row[];
    keys: string[];
    asOf: string;
  };
  const rows = enrich(records, keys, asOf);
  const page = new URL('followup.template.html', import.meta.url);
  process.stdout.write(
    process.argv[2] === '--page'
      ? fillPage(readFileSync(page, 'utf8'), { asOf, rows })
      : JSON.stringify(rows, null, 2) + '\n',
  );
}
