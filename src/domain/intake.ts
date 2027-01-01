import { term } from './catalog.ts';
import { dimensions, PASS_SCORE, weighted } from './creators.ts';
import { type Cell, isNumeric } from './format.ts';
import { type GrantClaim, type Grants, isOn } from './grants.ts';
import { confirmed, type Project, type Task } from './project.ts';

/** 抖音名单的导入与核验。导入的记录只在当前页面，不进演示数据。 */
export type Origin = 'star' | 'own' | 'direct' | 'vendor' | 'demo';
export type IdKind = 'star' | 'dy' | 'uid' | 'old' | 'hh';

export const originNames: Record<Origin, string> = {
  star: '星图导出表',
  own: '内部达人库',
  direct: '达人 / 商务提交',
  vendor: '许可数据服务商',
  demo: '教学样例',
};
export const idNames: Record<IdKind, string> = {
  star: '星图 ID',
  dy: '抖音号',
  uid: '抖音 UID',
  old: '旧表抖音 ID（待核）',
  hh: '内部记录号',
};
export const isOrigin = (v: string): v is Origin =>
  Object.hasOwn(originNames, v);
export const isIdKind = (v: string): v is IdKind => Object.hasOwn(idNames, v);

/** 表单字段原样保存，勾选为 'on'。 */
export type ProofForm = GrantClaim & Record<string, string | undefined>;

export interface Mapping {
  kind: IdKind;
  /** 列序号，-1 为未选。 */
  key: number;
  name: number;
  platform: number;
}
export interface ParsedRow {
  n: number;
  id: string;
  nick: string;
  key: string;
  kind: IdKind;
  issue: string;
}
export interface IntakeRow extends ParsedRow {
  src: Origin;
  captured: string;
  batch: string;
  proof: ProofForm;
}

const shanghai = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
});
export const today = (): string => shanghai.format(new Date());

/** 换了项目、任务版本或首发日，已导入的名单就不再适用。 */
export const intakeScope = (p: Project, t: Task): string =>
  JSON.stringify([p.id, t.uid, t.version, t.codes, t.must, t.title, p.date]);

export const sampleTable =
  '平台\t星图 ID\t昵称\t星图参考价\tIP 驻地\n抖音\t00087031\t杉杉的假期\t4800\t山东\n抖音\t00087032\t周末地图册\t4500\t江苏\n抖音\t00087031\t杉杉的假期\t4800\t山东\n小红书\t00087033\t山间一日\t3200\t浙江\n抖音\t1.92E+18\t影子游记\t5800\t陕西';

export function guessColumns(header: readonly string[]): Mapping {
  const names = header.map((x) => x.toLowerCase().replace(/[\s_()（）]/g, ''));
  const col = (pattern: RegExp) => names.findIndex((x) => pattern.test(x));
  const ids: [IdKind, number][] = [
    [
      'star',
      col(/^(星图id|星图达人id|达人星图id|星图账号id|xingtu(id)?|starid)$/),
    ],
    ['uid', col(/^(抖音uid|awemeauthorid|douyinuid)$/)],
    ['dy', col(/^(抖音号|抖音账号)$/)],
    ['old', col(/^(抖音id|douyinid)$/)],
    [
      'hh',
      col(
        /^(达人绣记录号|.{1,6}记录号|记录编号|记录id|内部编号|达人编号|recordid)$/,
      ),
    ],
  ];
  const [kind, key] = ids.find(([, i]) => i >= 0) ?? ['star', -1];
  return {
    kind,
    key,
    name: col(
      /^(昵称|达人|达人名称|达人昵称|达人名字|账号昵称|账号名称|抖音昵称|nickname|name)$/,
    ),
    platform: col(/^(平台|所属平台|发布平台|platform)$/),
  };
}

const isDistorted = (id: string) =>
  /^[+-]?\d+(\.\d+)?e[+-]?\d+$/i.test(id) || /^\d+\.0+$/.test(id);

/** 逐行检查，问题行带原因。昵称相同不合并，同标识异名全部暂缓。 */
export function checkRows(
  table: readonly string[][],
  m: Mapping,
  existing: readonly ParsedRow[] = [],
): ParsedRow[] {
  const head = table[0] ?? [];
  if (
    m.key < 0 ||
    m.name < 0 ||
    new Set([m.key, m.name, m.platform]).size !== 3 ||
    !isIdKind(m.kind)
  )
    throw new Error('请分别选择标识和昵称，不能复用同一列。');
  const idHeader = head[m.key] ?? '';
  if (
    /^(openid|unionid|ip驻地|粉丝量|手机号|手机号码|星图参考价|报价)$/i.test(
      idHeader.replace(/[ _]/g, ''),
    )
  )
    throw new Error(
      '请选择本项目允许使用的账号标识，不能以开放平台 OpenID 或指标代替。',
    );
  const known = guessColumns([idHeader]);
  if (known.key === 0 && known.kind !== m.kind)
    throw new Error(
      '标识类型与表头不符。请选择「' + idNames[known.kind] + '」。',
    );
  const { platform } = guessColumns(head);
  if (platform >= 0 && m.platform !== platform)
    throw new Error('表内已有平台列，请保留平台校验。');

  const before = new Map(existing.map((c) => [c.key, c.nick]));
  const accepted = new Map<string, ParsedRow>();
  return table.slice(1).map((cells, i) => {
    const id = cells[m.key] ?? '';
    const nick = cells[m.name] ?? '';
    const key = m.kind + '|' + id;
    const row: ParsedRow = { n: i + 2, id, nick, key, kind: m.kind, issue: '' };
    const first = accepted.get(key);
    if (cells.length > head.length) row.issue = '超出表头列数';
    else if (
      m.platform >= 0 &&
      !/^(抖音|抖音短视频|douyin)$/i.test(cells[m.platform] ?? '')
    )
      row.issue = '平台非抖音或缺失';
    else if (!id || !nick) row.issue = '缺少标识或昵称';
    else if (isDistorted(id)) row.issue = '编号疑似失真，请按文本重导';
    else if (
      !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,89}$/.test(id) ||
      nick.length > 80 ||
      /[\r\n\t]/.test(nick)
    )
      row.issue = '标识或昵称格式异常';
    else if (before.has(key))
      row.issue =
        before.get(key) === nick ? '已在本题，跳过' : '同标识异名，未覆盖';
    else if (first && (first.nick !== nick || first.issue))
      row.issue = first.issue = '同标识异名，暂缓';
    else if (first) row.issue = '重复行';
    else accepted.set(key, row);
    return row;
  });
}

/** 「00:08–00:24」，结束晚于开始。 */
export function isSpan(text: string | undefined): boolean {
  const m = text?.match(
    /^(\d{1,3}):([0-5]\d)\s*[-–—~至]\s*(\d{1,3}):([0-5]\d)$/,
  );
  return (
    !!m && Number(m[1]) * 60 + Number(m[2]) < Number(m[3]) * 60 + Number(m[4])
  );
}

export type IntakeStatus =
  '风险否决' | '待评分' | '待核验' | '未达 70 分' | '可内审';
export interface Assessment {
  avg: number | null;
  cpm: number | null;
  score: number | null;
  missing: string[];
  status: IntakeStatus;
  hold: boolean;
  ready: boolean;
  /** 授权不能使用的原因。 */
  blocked: string;
  canExport: boolean;
}

/** 缺任何一项就不给分；授权不可用时连指标也不显示。 */
export function assess(
  row: Pick<IntakeRow, 'src' | 'proof'>,
  t: Task,
  grants: Grants,
  preview = false,
): Assessment {
  const v = row.proof;
  const day = today();
  const missing: string[] = [];
  const blocked = grants.blockReason(v, row.src === 'demo', day, preview);
  if (blocked) missing.push(blocked);
  const plays = (v.plays ?? '')
    .trim()
    .split(/[\s,，、]+/)
    .filter(Boolean);
  const avg =
    plays.length === 15 && plays.every((n) => /^\d{1,11}$/.test(n))
      ? plays.reduce((sum, n) => sum + Number(n), 0) / 15
      : null;
  const sourced = !!(v.metrics && v.ref && v.at && v.at <= day);
  const rated =
    isNumeric(v.rate) && Number(v.rate) >= 0 && Number(v.rate) <= 100;
  const priced =
    isNumeric(v.fee) &&
    Number(v.fee) > 0 &&
    !!v.spec &&
    !!v.until &&
    v.until >= day;
  const covered =
    v.first &&
    v.second &&
    v.first !== v.second &&
    isSpan(v.span1) &&
    isSpan(v.span2) &&
    v.action &&
    v.observed;
  const hold = v.risk === 'ban';
  if (!confirmed(t)) missing.push('确认任务三性');
  if (!v.owner || !v.bound || !v.checked) missing.push('核对账号和资料用途');
  if (!covered) missing.push('两件独立作品和必拍动作');
  if (!(avg && sourced)) missing.push('近 15 条有效播放及来源');
  if (
    !(v.region && rated && sourced) ||
    !isNumeric(v.fans) ||
    Number(v.fans) <= 0
  )
    missing.push('粉丝快照与目标客源地');
  if (!priced) missing.push('有效报价与规格');
  if (!v.available || !v.rights) missing.push('档期及商用授权');
  if (!v.risk) missing.push('账号与合作风险');
  const marks = dimensions.map((_, i) => v['s' + i]);
  const marked = marks.every(
    (x) => isNumeric(x) && Number(x) >= 0 && Number(x) <= 100,
  );
  if (!marked) missing.push('六项人工评分');
  const score = missing.length || hold ? null : weighted(marks.map(Number));
  const status: IntakeStatus = hold
    ? '风险否决'
    : score === null
      ? missing.length === 1 && !marked
        ? '待评分'
        : '待核验'
      : score < PASS_SCORE
        ? '未达 70 分'
        : '可内审';
  const cpm = priced && avg && sourced ? (Number(v.fee) * 1000) / avg : null;
  const ready = status === '可内审';
  return {
    avg: blocked ? null : avg,
    cpm: blocked ? null : cpm,
    score,
    missing,
    status,
    hold,
    ready,
    blocked,
    canExport: !blocked && ready && isOn(v.allowExport),
  };
}

/** 教学样例的模拟凭证。 */
export const sampleProof = (i: number, t: Task): ProofForm => ({
  bound: '教学账号-' + (i + 1),
  owner: '演示复核人',
  checked: 'on',
  first: 'DEMO-A-' + i,
  second: 'DEMO-B-' + i,
  span1: '00:08–00:24',
  span2: '00:32–00:48',
  action: '教学演示，假设已在两件素材逐一核对以下动作。' + t.must,
  observed: 'on',
  ref: '教学案例 · 统计表 07',
  at: today(),
  fans: '120000',
  region: '济南',
  rate: '18',
  plays:
    '51000 78000 65000 90000 47000 52000 81000 43000 60800 79000 66000 75000 38200 60500 84000',
  metrics: 'on',
  spec: '一条抖音短视频 / 含制作',
  fee: '4500',
  until: today(),
  rights: 'G-SAMPLE0' + i,
  grantStatus: 'active',
  grantUntil: today(),
  allowReview: 'on',
  allowExport: 'on',
  available: 'on',
  risk: 'ok',
  s0: '88',
  s1: '84',
  s2: '95',
  s3: '81',
  s4: '93',
  s5: '90',
});

/** 核验清单，第一行为表头，只含可内审且获准导出的行。 */
export function intakeReport(
  p: Project,
  t: Task,
  rows: readonly IntakeRow[],
  grants: Grants,
): Cell[][] {
  const yes = (v: unknown) => (v ? '已核实' : '待核');
  const head = [
    '项目',
    '任务',
    '任务版本',
    '所需能力',
    '来源',
    '原表行',
    '原始快照日',
    '标识类型',
    '标识（文本）',
    '昵称',
    '内部账号编号',
    '状态',
    '待补项',
    '凭证索引',
    '指标日期',
    '粉丝快照',
    '目标客源地',
    '粉丝占比%',
    '近15条均播',
    '报价（元）',
    '规格',
    '报价有效至',
    '预估CPM',
    '原作A',
    '时间A',
    '原作B',
    '时间B',
    '动作核查',
    '授权索引',
    '档期确认',
    '风险',
    '复核人',
    ...dimensions,
    '内部综合分',
    '批次',
    '归属与用途核实',
    '动作已核实',
    '统计口径已核实',
    '授权有效至',
    '内部导出许可',
  ];
  const body = rows.flatMap((c) => {
    const a = assess(c, t, grants);
    const v = c.proof;
    if (!a.canExport) return [];
    return [
      [
        p.title,
        t.title,
        t.version,
        t.codes[2] + ' ' + term(t.codes[2]),
        originNames[c.src],
        c.n,
        c.captured,
        idNames[c.kind],
        c.id,
        c.nick,
        v.bound,
        a.status,
        a.missing.join('、'),
        v.ref,
        v.at,
        v.fans,
        v.region,
        v.rate,
        a.avg?.toFixed(2),
        v.fee,
        v.spec,
        v.until,
        a.cpm?.toFixed(2),
        v.first,
        v.span1,
        v.second,
        v.span2,
        v.action,
        v.rights,
        v.available ? '已确认' : '待核',
        v.risk === 'ban' ? '否决' : v.risk === 'ok' ? '已核' : '待核',
        v.owner,
        ...dimensions.map((_, j) => v['s' + j]),
        a.score?.toFixed(2),
        c.batch,
        yes(v.checked),
        yes(v.observed),
        yes(v.metrics),
        v.grantUntil,
        '已核实',
      ],
    ];
  });
  return [head, ...body];
}
