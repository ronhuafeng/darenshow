import {
  Check,
  ChevronRight,
  CircleAlert,
  FileText,
  Hand,
  History,
  ListChecks,
  PanelRightClose,
  ScanSearch,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Zap,
  Download,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { nameOf } from '../../src/domain/creators.ts';
import {
  candidates,
  evaluate,
  rosterIssues,
  totalFee,
} from '../../src/domain/eligibility.ts';
import { cutsOf } from '../../src/domain/film.ts';
import { ASSISTANT, money } from '../../src/domain/format.ts';
import { jobMessage, jobsIn } from '../../src/domain/jobs.ts';
import {
  confirmed,
  editable,
  levelText,
  type Project,
} from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  CloseButton,
  Codes,
  Face,
  IconButton,
  Person,
  Score,
  Track,
} from '../shared/elements.tsx';
import { Sheet } from '../shared/sheet.tsx';
import {
  applyPlan,
  command,
  dropPlan,
  leadFee,
  showNeeds,
  suggest,
} from '../state/assistant.ts';
import { LOCAL, markFrame } from '../state/film.ts';
import {
  downloadTemplate,
  exportPool,
  groupRows,
  poolIn,
} from '../state/intake.ts';
import { openJob } from '../state/jobs.ts';
import { openDraftForm } from '../state/projects.ts';
import { openNextReview, poolSize } from '../state/roster.ts';
import {
  currentTask,
  getState,
  go,
  isWide,
  openAgent,
  openSheet,
  type PendingPlan,
  project,
  projectOf,
  type State,
  taskIn,
  update,
  useStudio,
} from '../state/studio.ts';

export function toggleAgent(): void {
  const { page, agentOpen, agentHidden } = getState();
  if (isWide(page) || matchMedia('(max-width: 1150px)').matches) {
    if (agentOpen) update({ agentOpen: false });
    else openAgent();
  } else update({ agentHidden: !agentHidden });
}
const openPermissions = () => openSheet({ kind: 'permissions' });

interface Advice {
  title: string;
  note: string;
  action: string;
  run: () => void;
}
/** 当前页面最该做的一步。没有特别要做的事时返回 null。 */
function adviceFor(s: State, p: Project): Advice | null {
  const plan = () => suggest({ preview: true });
  if (s.page === 'hub') {
    const waiting = jobsIn(p, 'wait');
    const job = waiting[0] ?? jobsIn(p, 'run')[0];
    return job
      ? {
          title: waiting.length
            ? waiting.length + ' 项任务等你确认'
            : '正在主动寻人',
          note: job.title + '。' + jobMessage(p, job),
          action: '打开任务',
          run: () => openJob(job.id),
        }
      : {
          title: '可以继续寻找创作者',
          note: '描述镜头中想看到的动作，或拆解一件作品。',
          action: '主动寻人',
          run: () => go('hunt'),
        };
  }
  if (s.page === 'hunt')
    return {
      title: '先找动作，再看赛道',
      note: '试试“在青岛找 2 位会接戏的达人，报价不超 4500 元”。搜索前可核对来源、单价和模拟费用。',
      action: '查看取数权限',
      run: () => go('ledger'),
    };
  if (s.page === 'film')
    return s.reel.part === LOCAL
      ? {
          title: '本地素材',
          note: '视频仅在浏览器内处理。可导入同源字幕，查找含动作线索的语句。',
          action: '标记当前帧',
          run: markFrame,
        }
      : {
          title: '正在核对 ' + nameOf(s.reel.id),
          note: cutsOf(s.reel.id, s.reel.part)[s.reel.pos]?.why ?? '',
          action: '复核此段',
          run: () => openSheet({ kind: 'clip' }),
        };
  if (p.stage === 'done')
    return {
      title: '已经完成复盘',
      note: '同能力的验收记录可在达人详情中复用。',
      action: '查看复盘',
      run: () => go('after'),
    };
  if (p.stage === 'approved')
    return {
      title: '名单已经确认',
      note: `已核对 ${Object.keys(p.results).length} / ${p.tasks.length} 条交付，请分别录入自然和付费播放。`,
      action: '去验收',
      run: () => go('after'),
    };
  if (p.stage === 'review')
    return {
      title: '等待负责人确认',
      note: '已锁定本轮人选，需人工核实拍摄许可、档期和授权。',
      action: '打开确认单',
      run: openNextReview,
    };
  const unconfirmed = p.tasks.filter((t) => !confirmed(t)).length;
  if (unconfirmed)
    return {
      title: '有 ' + unconfirmed + ' 条任务待确认',
      note: '先核对内容点的差异化、历史延续和品牌沉淀，再按能力匹配。',
      action: '确认任务',
      run: () => go('brief'),
    };
  const all = candidates(p, taskIn(s));
  const need = all.filter((x) => x.status === 'need').length;
  if (!all.some((x) => x.ok))
    return {
      title: '本题暂无可入围人选',
      note: need
        ? '还有 ' + need + ' 位待补证，核完原作和授权后才能入围。'
        : '现有作品无法证明所需能力，可写一份征集草稿。',
      action: need ? '查看待补证' : '起草征集',
      run: need ? showNeeds : () => openDraftForm('call'),
    };
  const over = totalFee(p) - p.budget;
  if (over > 0)
    return {
      title: '主推费用超出 ' + money(over),
      note: '优先保留已锁定席位，重新核算未锁定人选。',
      action: '预览预算内方案',
      run: plan,
    };
  const open = p.tasks.filter((t) => t.lead === null).length;
  if (open)
    return {
      title: '还缺 ' + open + ' 位主推',
      note: '我会按入围条件、去重要求和预算检查所有任务。',
      action: '预览组单',
      run: plan,
    };
  if (s.page !== 'roster') return null;
  const [issue] = rosterIssues(p);
  return issue
    ? { title: '名单待调整', note: issue, action: '检查可行方案', run: plan }
    : {
        title: '名单满足提报条件',
        note: '主推和备选均已通过资格检查，请确认现场条件、授权与档期。',
        action: '打开内部复核单',
        run: openNextReview,
      };
}

function quickCommands(s: State, p: Project): string[] {
  if (s.page === 'hub') return ['查看待决策', '主动寻人', '取数费用'];
  if (s.page === 'hunt') return ['帮我找能接住 NPC 改词的街访达人', '任务中心'];
  if (s.page === 'film')
    return s.reel.part === LOCAL
      ? ['任务中心', '主动寻人']
      : ['解释当前片段', '寻找同类达人', '任务中心'];
  if (!editable(p)) return ['预览客户提案', '为什么推荐这位达人'];
  if (s.page === 'roster')
    return ['优先节省费用', '按均播优化组合', '预览客户提案'];
  return [
    '预算降到 9,000 元',
    taskIn(s).locked ? '解锁本条任务' : '锁定本条任务',
    '查看补证缺口',
  ];
}

const PlanPreview = ({ plan }: { plan: PendingPlan }) => (
  <div className="agentplan">
    <h3>方案变更预览</h3>
    <div className="apart">
      主推费用{' '}
      <b>
        {money(plan.was)} → {money(plan.cost)}
      </b>
    </div>
    {plan.cap !== plan.oldCap && (
      <p>
        预算上限由 {money(plan.oldCap)} 调整到 {money(plan.cap)}
      </p>
    )}
    {plan.changes.map((c) => (
      <div key={c.title} className="change">
        <b>{c.title}</b>
        <p>
          {c.from} → {c.to}
        </p>
        <small>
          备选　{c.fromAlt} → {c.toAlt}
        </small>
        <small>{c.score}</small>
      </div>
    ))}
    <div className="actions">
      <Button icon={Check} kind="primary" onClick={() => applyPlan()}>
        应用方案
      </Button>
      <Button kind="subtle" onClick={dropPlan}>
        放弃
      </Button>
    </div>
  </div>
);

function Panel({
  settings,
  children,
  foot,
}: {
  settings?: boolean;
  children: ReactNode;
  foot: ReactNode;
}) {
  const { chat, pending } = useStudio();
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current;
    if (el && (chat.length || pending)) el.scrollTop = el.scrollHeight;
  }, [chat, pending]);
  return (
    <aside className="agent" aria-label={ASSISTANT}>
      <div className="aihead">
        <span className="orb" />
        <h2>{ASSISTANT}</h2>
        <div className="spacer" />
        {settings && (
          <IconButton
            icon={SlidersHorizontal}
            label="授权设置"
            onClick={openPermissions}
          />
        )}
        <IconButton
          icon={PanelRightClose}
          label="收起助手"
          onClick={toggleAgent}
        />
      </div>
      <div className="aiscroll" ref={scroll}>
        {children}
      </div>
      <div className="compose">{foot}</div>
    </aside>
  );
}

function TalkBox({ p }: { p: Project }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    setText('');
    command(text);
  };
  return (
    <form
      className="talkbox"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        id="say"
        aria-label={`给${ASSISTANT}指令`}
        rows={2}
        maxLength={400}
        placeholder="输入要求，或让我调整名单…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing)
            return;
          e.preventDefault();
          send();
        }}
      />
      <div className="apart">
        <Button
          icon={p.studio.level >= 3 ? Zap : Hand}
          kind="text"
          onClick={openPermissions}
        >
          {levelText(p)}
        </Button>
        <button type="submit" className="send" aria-label="提交指令">
          <Send size={16} aria-hidden />
        </button>
      </div>
    </form>
  );
}

function IntakeAssistant({ s }: { s: State }) {
  const { all, need, ready, stop } = groupRows(poolIn(s));
  const first = need[0];
  const gaps = new Map<string, number>();
  for (const { result } of need)
    for (const x of result.missing) gaps.set(x, (gaps.get(x) ?? 0) + 1);
  const guide = () => openSheet({ kind: 'intakeGuide' });
  return (
    <Panel
      foot={
        <Button icon={FileText} kind="soft" onClick={guide}>
          查看平台接口与适用范围
        </Button>
      }
    >
      <div className="minirow">
        <Badge tone="gray">本地检查</Badge>
        <Button icon={ShieldCheck} kind="text" onClick={guide}>
          数据边界
        </Button>
      </div>
      <div className="aiintro">
        <h3>
          {!all.length
            ? '先看你能取得哪份名单'
            : first
              ? '还有 ' + need.length + ' 人待核验'
              : '已完成本题检查'}
        </h3>
        <p>
          {all.length
            ? `${ready.length} 人可交人工复核，${stop.length} 人已拦截。通过且单独获准导出的记录可生成内审清单，原型不会向客户发送。`
            : '有 L3 及以上导出权益，可从星图达人广场筛选。不具备时，直接用已有的历史记录或商务报名表。'}
        </p>
        {!all.length ? (
          <Button icon={Download} kind="tint" onClick={downloadTemplate}>
            下载导入模板
          </Button>
        ) : first ? (
          <Button
            icon={ScanSearch}
            kind="tint"
            onClick={() =>
              openSheet({ kind: 'intakeReview', index: first.index })
            }
          >
            核验下一位
          </Button>
        ) : (
          <Button icon={Download} kind="tint" onClick={exportPool}>
            导出核验清单
          </Button>
        )}
      </div>
      <div className="aibudget">
        <h3>{first ? '缺失项分布' : '采集顺序'}</h3>
        {[...gaps]
          .sort((a, b) => b[1] - a[1])
          .map(([label, n]) => (
            <div key={label} className="apart dyline">
              <span>{label}</span>
              <b>{n} 人</b>
            </div>
          ))}
        {!first && (
          <p>
            先核对账号与用途，再看两件独立原作。仅为确有拍摄能力的候选补目标客源地、播放和当期报价。
          </p>
        )}
      </div>
      <div className="aiwarn">
        <CircleAlert size={16} aria-hidden />
        <span>
          达人 IP 驻地不代表客源地。星图预计播放和播放中位数均不能替代近期均播。
        </span>
      </div>
      <div className="divider topgap" />
      <p className="meta topgap">
        抖音开放平台的移动或网站应用授权受用途限制。本页不接收该渠道用户数据用于评定资格。
      </p>
    </Panel>
  );
}

export function Assistant() {
  const s = useStudio();
  const p = projectOf(s);
  if (s.page === 'connect') return <IntakeAssistant s={s} />;
  const t = taskIn(s);
  const all = candidates(p, t);
  const eligible = all.filter((x) => x.ok).length;
  const need = all.filter((x) => x.status === 'need').length;
  const advice = adviceFor(s, p);
  const used = totalFee(p);
  return (
    <Panel
      settings
      foot={
        <>
          <div className="quick">
            {quickCommands(s, p).map((text) => (
              <Button
                key={text}
                className="quickbtn"
                onClick={() => command(text)}
              >
                {text}
              </Button>
            ))}
          </div>
          <TalkBox p={p} />
        </>
      }
    >
      <div className="minirow">
        <Badge tone="gray">本地模拟</Badge>
        <Button
          icon={History}
          kind="text"
          onClick={() => openSheet({ kind: 'history' })}
        >
          操作记录
        </Button>
      </div>
      <div className="aiintro">
        {advice ? (
          <>
            <h3>{advice.title}</h3>
            <p>{advice.note}</p>
            <Button kind="tint" onClick={advice.run}>
              {advice.action}
            </Button>
          </>
        ) : t.lead !== null ? (
          <>
            <h3>已为这条任务选好主推</h3>
            <p>
              建议由 <b>{nameOf(t.lead)}</b> 拍摄「{t.title}」。
              {evaluate(p, t, t.lead).reason}
            </p>
          </>
        ) : (
          <>
            <h3>先确认这条任务的拍法</h3>
            <p>
              「{t.title}」要求<b>{term(t.codes[2])}</b>。当前有 {eligible}{' '}
              人具备可复核的样片证据。
            </p>
          </>
        )}
        <button
          type="button"
          className="trace"
          onClick={() => openSheet({ kind: 'trace' })}
        >
          <ListChecks size={16} aria-hidden />
          查看匹配依据 · {all.length} 位候选
          <ChevronRight size={15} aria-hidden />
        </button>
      </div>
      <div className="aibudget">
        <div className="apart">
          <b>项目名单</b>
          <Button kind="text" onClick={() => go('roster')}>
            查看
          </Button>
        </div>
        {p.tasks.slice(0, 5).map((x, i) => (
          <button
            key={x.uid}
            type="button"
            className="miniassign"
            onClick={() => go('match', i)}
          >
            {x.lead === null ? (
              <UserRound size={18} aria-hidden />
            ) : (
              <Face id={x.lead} size={30} />
            )}
            <span>
              {nameOf(x.lead)}
              <small>
                {term(x.codes[2])} {x.locked && '· 已锁定'}
              </small>
            </span>
            <b>{leadFee(x.lead)}</b>
          </button>
        ))}
        <div className="divider" />
        <div className="apart">
          <small>主推费用</small>
          <span className={'costs ' + (used > p.budget ? 'bad' : '')}>
            <b>{money(used)}</b> / {money(p.budget)}
          </span>
        </div>
        <Track share={used / p.budget} />
      </div>
      {need > 0 && eligible > 0 && editable(p) && (
        <div className="aiwarn">
          <CircleAlert size={16} aria-hidden />
          <span>{need} 位达人还需补证，暂不参与自动组单。</span>
        </div>
      )}
      <div aria-live="polite">
        {s.chat.map((x, i) => (
          <div key={i} className={x.human ? 'talk human' : 'talk'}>
            {x.text}
            {x.act && (
              <Button kind="text" onClick={x.act.run}>
                {x.act.label}
              </Button>
            )}
          </div>
        ))}
        {s.pending && <PlanPreview plan={s.pending} />}
      </div>
    </Panel>
  );
}

export function TraceSheet() {
  const p = project();
  const t = currentTask();
  const pool = candidates(p, t);
  return (
    <Sheet title="匹配依据" foot={<CloseButton>完成</CloseButton>}>
      <p>
        {t.title} · 第 {t.version} 版
      </p>
      <Codes codes={t.codes} />
      <div className="block">
        <h3>需求拆解</h3>
        <p>{t.must}</p>
        <p>反例 · {t.no}</p>
      </div>
      <div className="block">
        <h3>作品与资格检查</h3>
        <p>
          模拟库 {poolSize()} 人，按「{term(t.codes[2])}」找到 {pool.length}{' '}
          位候选。核对独立原作、风险与授权后，
          {pool.filter((c) => c.ok).length} 位可入围。
        </p>
      </div>
      <p className="meta">
        评分采用画像 25%、真实性 25%、适配 20%、性价比 15%、配合 10%、安全
        5%。任一否决、缺证或内容点未通过均不进入自动名单。
      </p>
      {pool.map((c) => (
        <button
          key={c.id}
          type="button"
          className="apart compactRow"
          onClick={() => openSheet({ kind: 'creator', id: c.id, part: 0 })}
        >
          <Person id={c.id} size={34} />
          {c.ok ? <Score verdict={c} /> : c.why}
        </button>
      ))}
      <small>
        示例素材与核验数据为模拟。授权调整只改草稿，预算和对外动作由人确认。
      </small>
    </Sheet>
  );
}
