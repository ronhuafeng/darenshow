import { readAmount } from '../../src/domain/brief.ts';
import { term } from '../../src/domain/catalog.ts';
import { creators, nameOf } from '../../src/domain/creators.ts';
import {
  candidates,
  evaluate,
  feeOf,
  inPool,
  rosterIssues,
  seatOf,
  totalFee,
} from '../../src/domain/eligibility.ts';
import { cutsOf } from '../../src/domain/film.ts';
import { ASSISTANT, money } from '../../src/domain/format.ts';
import { jobMessage, jobsIn, usedCost } from '../../src/domain/jobs.ts';
import { planLineup, seatLineup } from '../../src/domain/lineup.ts';
import { editable } from '../../src/domain/project.ts';
import { huntSimilar, openJob } from './jobs.ts';
import { openDraftForm } from './projects.ts';
import {
  type Chat,
  commit,
  currentTask,
  getState,
  go,
  noFilters,
  openAgent,
  openSheet,
  project,
  type Sheet,
  undo,
  update,
} from './studio.ts';

const push = (entry: Chat) => update({ chat: [...getState().chat, entry] });
const reply = (text: string, label?: string, run?: () => void): void =>
  push({ text, ...(label && run ? { act: { label, run } } : {}) });
const open = (sheet: Sheet) => () => openSheet(sheet);
const toRoster = () => go('roster');

/** 去匹配页核对某人在某条任务里的依据。 */
export function viewSeat(idx: number, id: number): void {
  update({ idx, filters: noFilters, pair: [] });
  openSheet({ kind: 'creator', id, part: 0 });
}
export function showNeeds(): void {
  go('match');
  update({ filters: { ...noFilters, filter: 'need' } });
}

interface Suggestion {
  cap?: number;
  cheap?: boolean;
  byViews?: boolean;
  /** 即使获得授权也先给预览。 */
  preview?: boolean;
  keep?: number | null;
  omit?: number | null;
}
export function suggest({
  cap = project().budget,
  cheap = false,
  byViews = false,
  preview = false,
  keep = null,
  omit = null,
}: Suggestion = {}): void {
  const p = project();
  openAgent();
  if (!editable(p))
    return reply(
      '名单已进入审核或执行。若要重排，请先退回草稿。',
      '查看复核状态',
      toRoster,
    );
  if (p.studio.level === 1)
    return reply(
      '只读模式下可查看方案对比。需要我起草变更时，可在授权中切换到 L2。',
      '查看四种策略',
      open({ kind: 'plans', strategy: 0, cap: p.budget, omit: null }),
    );
  const by = byViews ? 'views' : 'score';
  const { best, min } = planLineup(p, { cap, cheap, by, keep, omit });
  if (!best)
    return reply(
      Number.isFinite(min)
        ? '目前满足锁定、去重与备选要求的最低主推费用为 ' +
            money(min) +
            '，比目标上限多 ' +
            money(min - cap) +
            '。我保留了原名单。'
        : '当前授权下找不到完整组合。请检查锁定、三性、备选数量及证据缺口。原名单未修改。',
      '查找缺口',
      toRoster,
    );
  const score = (i: number, id: number | null | undefined) => {
    const t = p.tasks[i];
    return t && id != null
      ? (evaluate(p, t, id).score?.toFixed(1) ?? '—')
      : '—';
  };
  const changes = p.tasks.flatMap((t, i) =>
    t.lead === best.ids[i] && t.alt === best.alts[i]
      ? []
      : [
          {
            title: t.title,
            from: nameOf(t.lead),
            to: nameOf(best.ids[i]),
            fromAlt: nameOf(t.alt),
            toAlt: nameOf(best.alts[i]),
            score:
              t.lead === null
                ? ''
                : `匹配分 ${score(i, t.lead)} → ${score(i, best.ids[i])}`,
          },
        ],
  );
  const was = totalFee(p);
  if (!changes.length && p.budget === cap) {
    const saving = planLineup(p, { cap, cheap: true, by, keep, omit }).best;
    if (preview && saving && saving.cost < was)
      return reply(
        '当前方案已是匹配分优先的组合。若改为费用优先，主推合计可从 ' +
          money(was) +
          ' 降到 ' +
          money(saving.cost) +
          '。',
        '对比省钱方案',
        () => suggest({ cheap: true, preview: true }),
      );
    return reply(
      '当前名单已满足这一目标。无需修改，费用共 ' + money(was) + '。',
      '查看名单',
      toRoster,
    );
  }
  update({ pending: { ...best, changes, cap, was, oldCap: p.budget } });
  if (p.studio.level >= 3 && cap === p.budget && !preview) applyPlan(true);
}

export function applyPlan(auto = false): void {
  const { pending: plan } = getState();
  const p = project();
  if (!plan || !editable(p) || p.studio.level === 1) return;
  const message =
    (auto ? '已按授权' : '已按确认') +
    '更新 ' +
    plan.changes.length +
    ' 条任务，主推合计 ' +
    money(plan.cost) +
    '。';
  commit(
    message,
    (d) => {
      seatLineup(d, plan);
      d.budget = plan.cap;
    },
    { who: ASSISTANT },
  );
  reply(message, '撤销变更', undo);
}
export function dropPlan(): void {
  update({ pending: null });
  reply('方案已放弃，原名单保持不变。');
}

/** 本地规则解析一句指令。先到先得，顺序就是优先级。 */
export function command(input: string): void {
  const text = input.trim();
  if (!text) return;
  update({ pending: null });
  push({ human: true, text });
  openAgent();
  const plain = text.replace(/[,，]/g, '');
  const has = (pattern: RegExp) => pattern.test(plain);
  const p = project();
  const { page, reel, idx } = getState();
  const { level } = p.studio;

  if (has(/主动寻人|找达人|帮我找|搜人|找人|找.*(?:达人|博主|街访|创作者)/)) {
    update({
      hunt: { job: null, draft: plain === '主动寻人' ? '' : text },
    });
    return go('hunt');
  }
  if (has(/待决策|需我确认/)) {
    const waiting = jobsIn(p, 'wait');
    const first = waiting[0];
    return first
      ? reply(
          '有 ' +
            waiting.length +
            ' 项待决策。' +
            first.title +
            ' · ' +
            jobMessage(p, first),
          '处理第一项',
          () => openJob(first.id),
        )
      : reply('当前没有待决策的寻人任务。', '任务中心', () => go('hub'));
  }
  if (has(/取数费用|取数成本/))
    return reply(
      '项目已使用模拟取数费用 ' +
        money(usedCost(p)) +
        '，可用 ' +
        money(p.studio.cap - usedCost(p)) +
        '。',
      '费用明细',
      () => go('ledger'),
    );
  if (has(/相同能力|同类达人/) && page === 'film') return huntSimilar(reel.id);
  if (has(/当前片段/) && page === 'film' && reel.part !== 2)
    return reply(
      (cutsOf(reel.id, reel.part)[reel.pos]?.why ?? '') +
        ' 请核对原作与画面中的实际角色。',
      '复核此段',
      open({ kind: 'clip' }),
    );
  if (has(/视频理解|看视频|分析视频/)) return go('film');
  if (has(/任务中心|任务进度/)) return go('hub');
  if (has(/抖音接入|导入|接入数据|数据接入|星图名单|飞书表格|同步抖音/))
    return go('connect');
  if (level === 1 && has(/锁定|换人|重排|预算|省钱|排除|替换/))
    return reply(
      '只读模式下不会改动名单。',
      '查看授权',
      open({ kind: 'permissions' }),
    );

  const amount =
    plain.match(
      /(?:预算|费用|降低|节省|到|不超|压至|控在|少花|省下|减少)\D{0,6}?(\d+(?:\.\d+)?)\s*(万|千|[kK])?\s*(?:元|块)?/,
    ) ||
    plain.match(/(\d+(?:\.\d+)?)\s*(万|千|[kK])?\s*(?:元|块)/) ||
    plain.match(/(\d{3,})(?!\d)/);
  const amountOr = (fallback: number) =>
    amount ? readAmount(amount[1], amount[2]) : fallback;
  let at = has(/路线|实测|攻略|搜索/)
    ? p.tasks.findIndex((t) => t.kind === '搜索')
    : has(/教谁|引导|种草/)
      ? p.tasks.findIndex((t) => t.kind === '种草')
      : idx;
  const mentioned = creators.filter((c) => plain.includes(c.name));
  const named = mentioned.find((c) => inPool(p, c.id));
  const hold = has(/保留|不动|别动|锁定|不换|不变/);
  const drop = has(/换掉|不要|排除/);

  if (drop || (hold && has(/预算|费用|省钱|重排|优化/))) {
    if (!named)
      return reply(
        '请写明要保留或换掉的达人全名。也可以在名单中锁定整条任务。',
        '核对人选',
        toRoster,
      );
    if ((hold && drop) || mentioned.length > 1)
      return reply(
        '演示中一次仅调整一位指定达人。请先锁定要保留的席位，再提出替换要求。',
        '查看人选',
        toRoster,
      );
    if (hold && !p.tasks.some((t) => t.lead === named.id))
      return reply(
        '这位达人当前不是主推，请先在对应任务中调整分工。',
        '核对人选',
        toRoster,
      );
    if (drop && p.tasks.some((t) => t.locked && seatOf(t, named.id)))
      return reply('锁定的席位不能自动替换。', '检查锁定', toRoster);
    const cap = amountOr(p.budget);
    if (!cap || cap > 99999999) return reply('请核对新的费用上限。');
    return suggest({
      cap,
      cheap: has(/省钱|节省/),
      preview: true,
      keep: hold ? named.id : null,
      omit: drop ? named.id : null,
    });
  }
  if (has(/解锁|锁定/) || (hold && named)) {
    if (named) at = p.tasks.findIndex((t) => seatOf(t, named.id));
    const t = p.tasks[at];
    if (!t) return reply('没有找到这类任务，当前未改动。');
    if (!editable(p)) return reply('先把名单退回草稿，才能调整锁定状态。');
    const lock = !plain.includes('解锁');
    if (t.lead === null && lock) return reply('请先选定主推，再锁定这条任务。');
    if (t.locked !== lock)
      commit(
        (lock ? '锁定' : '解锁') + t.title,
        (d) => {
          const task = d.tasks[at];
          if (task) task.locked = lock;
        },
        { who: ASSISTANT },
      );
    return reply(
      '「' +
        t.title +
        '」' +
        (lock
          ? '的主推和备选已锁定。自动调整会保留这些人选。'
          : '已解除锁定。'),
      '查看名单',
      toRoster,
    );
  }
  if (
    has(
      /预算|节省|少花|省钱|便宜|成本|降低|压到|控在|重排|组合|省一点|性价比|优化|均播|配齐|匹配名单|自动组|智能组单/,
    )
  ) {
    let cap = amountOr(p.budget);
    if (amount && has(/节省|省下|少花|降低|减少/) && !has(/到|以内|不超/))
      cap = totalFee(p) - cap;
    if (cap <= 0 || cap > 99999999)
      return reply('目标预算需要在 1 至 99,999,999 元内。');
    return suggest({
      cap,
      cheap: !amount && has(/省|便宜|低成本|性价比/),
      byViews: has(/均播|曝光/),
    });
  }
  if (has(/补证|缺口|风险|资料|不足/)) {
    const gaps = new Set(
      p.tasks.flatMap((t) =>
        candidates(p, t)
          .filter((c) => c.status === 'need')
          .map((c) => c.name + ' · ' + c.why),
      ),
    );
    return reply(
      gaps.size
        ? '当前需核对 ' + [...gaps].join('，') + '。资料齐全前不纳入名单。'
        : '可见人选暂无待补证记录。',
      '查看本题补证',
      showNeeds,
    );
  }
  if (has(/提案|客户|复核|审批/))
    return reply(
      rosterIssues(p).join('。') ||
        '名单基本条件已齐备，可预览客户版。不会自动发送。',
      '查看客户版',
      open({ kind: 'proposal' }),
    );
  if (has(/征集|拍法/))
    return reply(
      '可以邀请本地创作者提出另一种拍法，附上两条相似作品和可拍日期。',
      '写征集草稿',
      () => openDraftForm('call'),
    );
  const t = p.tasks[at] ?? currentTask();
  if (named || has(/推荐|原因|证据|为什么|选谁|评估|谁适合|适合谁|人选/)) {
    const id = named?.id ?? t.lead ?? candidates(p, t).find((x) => x.ok)?.id;
    if (id === undefined)
      return reply(
        '没有证据齐备的人选。先检查可拍条件或发起创意征集。',
        '查看征集',
        () => go('ideas'),
      );
    const verdict = evaluate(p, t, id);
    return reply(
      '「' +
        t.title +
        '」需要' +
        term(t.codes[2]) +
        '。' +
        nameOf(id) +
        ' · ' +
        (verdict.why ? verdict.why + '。' : '') +
        verdict.reason,
      '核对原作',
      () => viewSeat(p.tasks.indexOf(t), id),
    );
  }
  if (has(/查找|找|搜索/)) {
    const query = plain
      .replace(/找一下|帮我|查找|找|搜索|达人|的|一下/g, '')
      .trim();
    go('match', at >= 0 ? at : idx);
    update({ filters: { ...noFilters, query } });
    openAgent();
    return reply('已在本题的候选作品中搜索「' + query + '」。');
  }
  reply(
    '当前演示支持按金额重排、锁定任务、核对推荐依据、查看补证和预览客户提案。没有改动项目。',
    '查看授权范围',
    open({ kind: 'permissions' }),
  );
}
export const leadFee = (id: number | null): string =>
  id === null ? '—' : money(feeOf(project(), id));
