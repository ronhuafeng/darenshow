import { money } from './format.ts';
import type { GrantClaim } from './grants.ts';
import type { IdKind, Origin } from './intake.ts';

/**
 * 达人库：人属于组织，不属于某个项目。看过的作品、对方的回复和合作结果
 * 只追加，不覆盖，换个项目接着用。
 */
export interface WorkSeen {
  kind: 'work';
  /** 能力编码，例如 A02-04。 */
  ability: string;
  /** 作品的内部编号，用来判断是不是两件独立原作。 */
  work: string;
  span: string;
  saw: string;
  verdict: 'yes' | 'no' | 'unsure';
}
export interface Reply {
  kind: 'reply';
  fee: number | null;
  spec: string;
  /** 最早可拍日期。 */
  free: string;
  /** 是否愿意接、有没有竞品冲突，只对问的那个项目有效。 */
  willing: 'yes' | 'no' | '';
  clash: 'yes' | 'no' | '';
  /** 报价和档期的有效期，过后算不知道。 */
  until: string;
  note: string;
}
export interface Follow {
  kind: 'follow';
  owner: string;
  state: FollowState;
  note: string;
}
export interface Outcome {
  kind: 'outcome';
  result: OutcomeResult;
  note: string;
}
export type FactData = WorkSeen | Reply | Follow | Outcome;
export type FactKind = FactData['kind'];

export const followStates = [
  '待联系',
  '已联系',
  '等回复',
  '已回复',
  '暂不跟进',
] as const;
export type FollowState = (typeof followStates)[number];
export const outcomeResults = [
  '已交付',
  '未选中',
  '对方拒绝',
  '中途取消',
] as const;
export type OutcomeResult = (typeof outcomeResults)[number];

export interface Fact<D extends FactData = FactData> {
  id: number;
  by: string;
  at: string;
  project: number | null;
  /** 看的人没参与那个项目时为空。 */
  projectTitle: string;
  /** 作废的人，空为有效。 */
  voidedBy: string;
  /** 当前登录的人能不能作废它。 */
  mine: boolean;
  data: D;
}
export interface Person {
  id: number;
  name: string;
  idKind: IdKind;
  account: string;
  src: Origin;
  captured: string;
  batch: string;
  demo: boolean;
  claim: GrantClaim;
  /** 授权不能使用的原因。有原因时不给出任何记录。 */
  blocked: string;
  facts: Fact[];
}

/** 要找什么样的人。 */
export interface Need {
  project: number;
  ability: string;
  /** 单条最高价，0 为没有上限。 */
  max: number;
  /** 最晚要能开拍的日期。 */
  date: string;
}
export type Answer = 'yes' | 'no' | 'unknown';
export const answerNames: Record<Answer, string> = {
  yes: '符合',
  no: '不符合',
  unknown: '还不知道',
};
export type Topic = 'works' | 'fee' | 'free' | 'willing' | 'clash';
export interface Condition {
  topic: Topic;
  label: string;
  answer: Answer;
  why: string;
}
export interface Fit {
  answer: Answer;
  conditions: Condition[];
  /** 已核实拍得出来的独立原作件数。 */
  proven: number;
}
export const WORKS_NEEDED = 2;
/** 三名主推加一名备选。 */
export const SEATS = 4;

export const factsOf = <K extends FactKind>(
  p: Person,
  kind: K,
): Fact<Extract<FactData, { kind: K }>>[] =>
  p.facts.filter(
    (f): f is Fact<Extract<FactData, { kind: K }>> =>
      f.data.kind === kind && !f.voidedBy,
  );
/** 最近一条满足条件的记录。编号随时间递增。 */
const latest = <D extends FactData>(
  facts: Fact<D>[],
  has: (f: Fact<D>) => boolean,
): Fact<D> | undefined =>
  facts
    .filter(has)
    .reduce<Fact<D> | undefined>(
      (a, b) => (!a || b.id > a.id ? b : a),
      undefined,
    );

/** 每件作品以最后一次的结论为准。 */
function worksFor(p: Person, ability: string): WorkSeen[] {
  const byWork = new Map<string, Fact<WorkSeen>>();
  for (const f of factsOf(p, 'work')) {
    const before = byWork.get(f.data.work);
    if (f.data.ability === ability && (!before || f.id > before.id))
      byWork.set(f.data.work, f);
  }
  return [...byWork.values()].map((f) => f.data);
}

const condition = (
  topic: Topic,
  label: string,
  answer: Answer,
  why: string,
): Condition => ({ topic, label, answer, why });

function seenWorks(works: WorkSeen[]): Condition {
  const count = (v: WorkSeen['verdict']) =>
    works.filter((w) => w.verdict === v).length;
  const yes = count('yes');
  const label = '拍得出来';
  if (yes >= WORKS_NEEDED)
    return condition('works', label, 'yes', `${yes} 件原作里看到了`);
  if (!yes && count('no') >= WORKS_NEEDED)
    return condition('works', label, 'no', `看了 ${count('no')} 件，都没有`);
  return condition(
    'works',
    label,
    'unknown',
    `还缺 ${WORKS_NEEDED - yes} 件原作`,
  );
}

/** 逐项回答。没问过、过期的都算还不知道，不算不符合。 */
export function fitOf(p: Person, need: Need, today: string): Fit {
  const replies = factsOf(p, 'reply');
  const fee = latest(replies, (r) => r.data.fee !== null);
  const free = latest(replies, (r) => r.data.free !== '');
  const here = replies.filter((r) => r.project === need.project);
  const willing = latest(here, (r) => r.data.willing !== '')?.data.willing;
  const clash = latest(here, (r) => r.data.clash !== '')?.data.clash;
  const works = worksFor(p, need.ability);

  const price = ((): Condition => {
    const label = '报价合适';
    if (!fee?.data.fee)
      return condition('fee', label, 'unknown', '没有当期报价');
    if (fee.data.until < today)
      return condition('fee', label, 'unknown', '报价已过期');
    const asked = money(fee.data.fee);
    return need.max && fee.data.fee > need.max
      ? condition('fee', label, 'no', `${asked}，上限 ${money(need.max)}`)
      : condition('fee', label, 'yes', asked);
  })();
  const slot = ((): Condition => {
    const label = '档期合适';
    if (!free) return condition('free', label, 'unknown', '没有问过档期');
    if (free.data.until < today)
      return condition('free', label, 'unknown', '档期答复已过期');
    return free.data.free > need.date
      ? condition('free', label, 'no', `${free.data.free} 起才能拍`)
      : condition('free', label, 'yes', `${free.data.free} 起可拍`);
  })();
  const conditions = [
    seenWorks(works),
    price,
    slot,
    condition(
      'willing',
      '愿意接',
      willing || 'unknown',
      willing === 'yes'
        ? '本人已答应'
        : willing === 'no'
          ? '本人拒绝了这个项目'
          : '这个项目还没问',
    ),
    condition(
      'clash',
      '没有竞品冲突',
      clash === 'yes' ? 'no' : clash === 'no' ? 'yes' : 'unknown',
      clash === 'yes'
        ? '有竞品冲突'
        : clash === 'no'
          ? '已确认没有'
          : '这个项目还没问',
    ),
  ];
  const has = (a: Answer) => conditions.some((c) => c.answer === a);
  return {
    answer: has('no') ? 'no' : has('unknown') ? 'unknown' : 'yes',
    conditions,
    proven: works.filter((w) => w.verdict === 'yes').length,
  };
}

/** 授权现在能不能用。服务端给过原因，跨过午夜也要再看一次。 */
export const usable = (p: Person, today: string): boolean =>
  !p.blocked && (p.claim.grantUntil ?? '') >= today;

export interface Match {
  person: Person;
  fit: Fit;
}
/**
 * 符合的在前，其次是证据多、缺口少的，不符合的在最后。
 * 这是先看谁的顺序，不是分数。没有有效授权的人不参与。
 */
export function matchPeople(
  people: readonly Person[],
  need: Need,
  today: string,
): Match[] {
  const order: Answer[] = ['yes', 'unknown', 'no'];
  const gaps = (f: Fit) =>
    f.conditions.filter((c) => c.answer === 'unknown').length;
  return people
    .filter((p) => usable(p, today))
    .map((person) => ({ person, fit: fitOf(person, need, today) }))
    .sort(
      (a, b) =>
        order.indexOf(a.fit.answer) - order.indexOf(b.fit.answer) ||
        b.fit.proven - a.fit.proven ||
        gaps(a.fit) - gaps(b.fit) ||
        a.person.id - b.person.id,
    );
}

/** 针对还不知道的事，起草给达人的问题。由人修改和发送。 */
export function questionsFor(
  fit: Fit,
  need: Need,
  shoot: { must: string; city: string },
): string[] {
  const ask: Record<Topic, string> = {
    works: `您有没有拍过类似的内容：${shoot.must}方便发两条您本人出镜或引导的原作链接，并标一下大概在几分几秒吗？`,
    fee: '一条抖音短视频含制作的报价是多少？包含哪些费用，报价到哪天有效？',
    free: `${need.date} 之前您最早哪天可以到${shoot.city}拍摄？`,
    willing: '这个方向您愿意接吗？有没有不想拍或不方便拍的部分？',
    clash: '近三个月有没有接过其他景区或文旅项目，是否有排他约定？',
  };
  return fit.conditions
    .filter((c) => c.answer === 'unknown')
    .map((c) => ask[c.topic]);
}

export type RowOutcome = '新增' | '重复' | '冲突' | '拒绝';
export interface ImportedRow {
  n: number;
  outcome: RowOutcome;
  why: string;
}
/** 名单检查的原因归成四类，每行都有去向。 */
export function rowOutcome(n: number, issue: string): ImportedRow {
  if (!issue) return { n, outcome: '新增', why: '' };
  if (issue.startsWith('已在本题'))
    return { n, outcome: '重复', why: '库里已有，保留原记录' };
  if (issue === '重复行') return { n, outcome: '重复', why: '这张表里出现过' };
  if (issue.includes('同标识异名')) return { n, outcome: '冲突', why: issue };
  return { n, outcome: '拒绝', why: issue };
}
