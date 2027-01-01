import { useEffect, useRef, useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { nameOf } from '../../src/domain/creators.ts';
import {
  candidates,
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
  Button,
  CloseButton,
  Codes,
  Person,
  Score,
} from '../shared/elements.tsx';
import { Sheet } from '../shared/sheet.tsx';
import {
  applyPlan,
  command,
  dropPlan,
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
import { askAgent, decideProposal, stopAgent } from '../state/remote.ts';
import { openNextReview, poolSize } from '../state/roster.ts';
import {
  currentTask,
  go,
  openAgent,
  openSheet,
  type PendingPlan,
  project,
  projectOf,
  type RemoteAgent,
  type State,
  taskIn,
  update,
  useStudio,
} from '../state/studio.ts';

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
  if (s.page === 'connect') {
    const { all, need, ready } = groupRows(poolIn(s));
    const first = need[0];
    const gaps = new Map<string, number>();
    for (const { result } of need)
      for (const x of result.missing) gaps.set(x, (gaps.get(x) ?? 0) + 1);
    const most = [...gaps].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (!all.length)
      return {
        title: '先看你能取得哪份名单',
        note: '有 L3 及以上导出权益，可从星图达人广场筛选。没有时，用已有的历史记录或商务报名表。',
        action: '下载导入模板',
        run: downloadTemplate,
      };
    return first
      ? {
          title: '还有 ' + need.length + ' 人待核验',
          note:
            '缺得最多的是' +
            most.map(([x, n]) => x + '（' + n + ' 人）').join('、') +
            '。IP 驻地不代表客源地，预计播放不能替代近期均播。',
          action: '核验下一位',
          run: () => openSheet({ kind: 'intakeReview', index: first.index }),
        }
      : {
          title: '已完成本题检查',
          note:
            ready.length + ' 人可交人工复核。获准导出的记录可生成内审清单。',
          action: '导出核验清单',
          run: exportPool,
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

/** 只是打开页面的快捷项，不用问模型。 */
const onlyOpens = ['任务中心', '主动寻人', '预览客户提案', '寻找同类达人'];
function quickCommands(s: State, p: Project): string[] {
  if (s.page === 'connect') return ['查看补证缺口', '任务中心'];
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
  <div className="pile">
    <p>
      可以做到。主推费用从 {money(plan.was)} 变为 {money(plan.cost)}
      {plan.cap !== plan.oldCap &&
        `，预算上限从 ${money(plan.oldCap)} 改为 ${money(plan.cap)}`}
      。<b>名单还没改。</b>
    </p>
    <div className="tablebox">
      <table>
        <thead>
          <tr>
            <th scope="col">任务</th>
            <th scope="col">现在</th>
            <th scope="col">改为</th>
          </tr>
        </thead>
        <tbody>
          {plan.changes.map((c) => (
            <tr key={c.title}>
              <td>{c.title}</td>
              <td>
                {c.from}
                <small>备选 {c.fromAlt}</small>
              </td>
              <td>
                {c.to === c.from ? '不变' : <b>{c.to}</b>}
                <small>备选 {c.toAlt === c.fromAlt ? '不变' : c.toAlt}</small>
                {c.score && <small>{c.score}</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="actions">
      <Button kind="primary" onClick={() => applyPlan()}>
        应用方案
      </Button>
      <Button onClick={dropPlan}>放弃</Button>
    </div>
  </div>
);

/** 服务端助手的对话：已说的、正在说的，以及等用户确认的改动。 */
function RemoteTalk({ agent }: { agent: RemoteAgent }) {
  const { messages, running, doing, partial, proposals } = agent;
  return (
    <>
      {messages.map((m) => (
        <div key={m.id} className={m.role === 'user' ? 'mine' : 'reply'}>
          {m.text}
        </div>
      ))}
      {running && partial && <div className="reply">{partial}</div>}
      {running && (
        <div className="row">
          <small role="status">{doing}</small>
          <Button kind="text" onClick={stopAgent}>
            停下
          </Button>
        </div>
      )}
      {proposals.map((x) => (
        <section key={x.id} className="block" aria-label={'待确认：' + x.title}>
          <p>
            <b>{x.title}，等你确认</b>
          </p>
          <ul>
            {x.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="actions">
            <Button
              kind="primary"
              disabled={running}
              onClick={() => decideProposal(x.id, true)}
            >
              应用
            </Button>
            <Button onClick={() => decideProposal(x.id, false)}>放弃</Button>
          </div>
        </section>
      ))}
    </>
  );
}

/** 平时是页面底部的一行，打开后在上方展开对话。 */
export function Assistant() {
  const s = useStudio();
  const p = projectOf(s);
  const { agentOpen, chat, pending } = s;
  const [text, setText] = useState('');
  const talk = useRef<HTMLDivElement>(null);
  const advice = adviceFor(s, p);
  const agent = s.remote?.agent;
  // 配好模型时交给助手，否则由本页按关键词处理。
  const ask = (x: string) => {
    if (!agent?.model || onlyOpens.includes(x)) return command(x);
    openAgent();
    askAgent(x);
  };
  useEffect(() => {
    const el = talk.current;
    if (el && (chat.length || pending || agent?.messages.length))
      el.scrollTop = el.scrollHeight;
  }, [agentOpen, chat, pending, agent]);
  return (
    <aside
      className={agentOpen ? 'assistant open' : 'assistant'}
      aria-label={ASSISTANT}
    >
      {agentOpen && (
        <div className="talk" ref={talk}>
          <div className="apart">
            <Button
              kind="text"
              onClick={() => openSheet({ kind: 'permissions' })}
            >
              {levelText(p)}
            </Button>
            <Button kind="text" onClick={() => update({ agentOpen: false })}>
              收起
            </Button>
          </div>
          {advice && (
            <div className="apart">
              <p>
                <b>{advice.title}</b>
                <br />
                {advice.note}
              </p>
              <Button onClick={advice.run}>{advice.action}</Button>
            </div>
          )}
          <div className="row">
            {quickCommands(s, p).map((x) => (
              <button
                key={x}
                type="button"
                className="tag"
                disabled={agent?.running}
                onClick={() => ask(x)}
              >
                {x}
              </button>
            ))}
          </div>
          {agent && (
            <small>
              {agent.model
                ? `由 ${agent.model} 回答，项目资料会发给这个模型服务`
                : '还没有配置模型，按关键词回答'}
            </small>
          )}
          <div className="pile" aria-live="polite">
            {agent && <RemoteTalk agent={agent} />}
            {chat.map((x, i) => (
              <div key={i} className={x.human ? 'mine' : 'reply'}>
                {x.text}
                {x.act && (
                  <Button kind="text" onClick={x.act.run}>
                    {x.act.label}
                  </Button>
                )}
              </div>
            ))}
            {pending && <PlanPreview plan={pending} />}
          </div>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || agent?.running) return;
          setText('');
          ask(text);
        }}
      >
        <label htmlFor="say">助手</label>
        <input
          id="say"
          autoComplete="off"
          maxLength={400}
          placeholder="写下想看到的镜头，或让我改名单"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {!agentOpen && (
          <Button kind="text" onClick={openAgent}>
            展开
          </Button>
        )}
        <button type="submit" disabled={agent?.running}>
          发送
        </button>
      </form>
    </aside>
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
