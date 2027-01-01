import type { ReactNode } from 'react';
import { nameOf } from '../../src/domain/creators.ts';
import { totalFee } from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import {
  allChecked,
  jobMessage,
  jobsIn,
  patrolFindings,
  statusOf,
  usedCost,
} from '../../src/domain/jobs.ts';
import type { Job, Project } from '../../src/domain/project.ts';
import { Button, Empty, Stitches, Tabs } from '../shared/elements.tsx';
import { openJob } from '../state/jobs.ts';
import {
  go,
  openSheet,
  projectOf,
  serverMode,
  type State,
  update,
  useStudio,
} from '../state/studio.ts';
import { Decision, reviewTarget } from './decision.tsx';
import { JobAction, JobProgress } from './job-status.tsx';

/** 一行说清这项寻人停在哪里。 */
function summary(p: Project, job: Job): string {
  const next = reviewTarget(job);
  if (statusOf(p, job) !== 'wait' || next === undefined)
    return jobMessage(p, job);
  const left = job.hits.filter((id) => !job.checked[id]).length - 1;
  return '等你复核：' + nameOf(next) + (left ? '，还有 ' + left + ' 位' : '');
}

function Situation({ p }: { p: Project }) {
  const seats = (key: 'lead' | 'alt') =>
    p.tasks.filter((t) => t[key] !== null).length;
  const used = totalFee(p);
  const left = p.budget - used;
  const { forms, comments, cap } = p.studio;
  const inbox =
    p.asks.length +
    forms.filter((f) => f.state === '待审核').length +
    comments.filter((c) => !c.resolved).length;
  const items: [string, ReactNode, string, () => void][] = [
    [
      '名单',
      `主推 ${seats('lead')} / ${p.tasks.length}，备选 ${seats('alt')}`,
      seats('lead') === p.tasks.length
        ? '每条任务都有人'
        : `还缺 ${p.tasks.length - seats('lead')} 位主推`,
      () => go('roster'),
    ],
    [
      '达人费用',
      `${money(used)} / ${money(p.budget)}`,
      left < 0 ? '超出 ' + money(-left) : '还剩 ' + money(left),
      () => go('roster'),
    ],
    [
      '模拟取数',
      `${money(usedCost(p))} / ${money(cap)}`,
      '仅演示，无扣费',
      () => go('ledger'),
    ],
    [
      '协作收件箱',
      inbox ? inbox + ' 件待处理' : '没有待处理',
      '补证、自荐和客户意见',
      () => openSheet({ kind: 'inbox' }),
    ],
  ];
  return (
    <section className="situation" aria-label="项目情况">
      {items.map(([label, value, note, open]) => (
        <button key={label} type="button" onClick={open}>
          <small>{label}</small>
          <b>{value}</b>
          <small>{note}</small>
        </button>
      ))}
    </section>
  );
}

export function Hub() {
  const s = useStudio();
  const p = projectOf(s);
  const { jobs, level } = p.studio;
  const waiting = jobsIn(p, 'wait');
  const running = jobsIn(p, 'run');
  const now = waiting[0];
  const closed = (j: Job) => ['old', 'stop'].includes(statusOf(p, j));
  const shown = jobs.filter((j) =>
    s.jobFilter === 'all'
      ? true
      : s.jobFilter === 'more'
        ? closed(j)
        : statusOf(p, j) === s.jobFilter,
  );
  const filters: [State['jobFilter'], string, number][] = [
    ['all', '全部', jobs.length],
    ['run', '执行中', running.length],
    ['wait', '待决策', waiting.length],
    ['hold', '已暂停', jobsIn(p, 'hold').length],
    ['done', '已完成', jobsIn(p, 'done').length],
    ['more', '其他', jobs.filter(closed).length],
  ];
  const findings = level === 4 ? patrolFindings(p) : [];
  const target = now && reviewTarget(now);
  return (
    <>
      <div className="heading">
        <h1>
          {now ? (
            <>
              <span className="decide">{waiting.length}</span> 件事等你决定
            </>
          ) : (
            '现在没有事等你决定'
          )}
        </h1>
        {now && target !== undefined && (
          <span className="muted">
            {now.title}，候选 {now.hits.indexOf(target) + 1} / {now.hits.length}
          </span>
        )}
      </div>
      {now ? (
        <Decision p={p} job={now} />
      ) : (
        <div className="stuck">
          {running[0] ? (
            <>
              <Stitches done={running[0].step + 1} total={5} moving>
                正在{running[0].title}
              </Stitches>
              <p>可以先离开这一页，结果会留在这里。</p>
            </>
          ) : (
            <p>写下希望镜头拍到的动作，就能开始找人。</p>
          )}
          <div className="actions">
            <Button kind="primary" onClick={() => go('hunt')}>
              发起寻人
            </Button>
            <Button kind="text" onClick={() => go('roster')}>
              查看名单
            </Button>
          </div>
        </div>
      )}
      <Situation p={p} />
      {level === 4 && (
        <section>
          <h2>项目巡检</h2>
          {findings.map((x) => (
            <p key={x}>{x}</p>
          ))}
          {!findings.length && (
            <p className="muted">预算、席位和档期没有发现冲突。</p>
          )}
        </section>
      )}
      <section>
        <div className="sectionHead">
          <h2>寻人任务</h2>
          <div className="row">
            <Tabs
              value={s.jobFilter}
              onPick={(jobFilter) => update({ jobFilter })}
              items={filters
                .filter(
                  ([key, , n]) => key === 'all' || n || key === s.jobFilter,
                )
                .map(([key, label, n]) => [key, label + ' ' + n] as const)}
            />
            {now && <Button onClick={() => go('hunt')}>发起寻人</Button>}
          </div>
        </div>
        <ul className="rows">
          {shown.map((j) => (
            <li key={j.id} className="job">
              <button
                type="button"
                className="plain"
                onClick={() => openJob(j.id)}
              >
                <b>{j.title}</b>
                <small>{summary(p, j)}</small>
              </button>
              <JobProgress p={p} job={j} />
              <div className="actions">
                {j === now && !allChecked(j) ? (
                  <small>正在上方处理</small>
                ) : (
                  <JobAction p={p} job={j} />
                )}
              </div>
            </li>
          ))}
        </ul>
        {!shown.length && <Empty>这个状态下没有任务。</Empty>}
      </section>
      <small className="fineprint">
        寻人和语义分析使用示例数据。
        {serverMode
          ? '任务由后台推进，关掉页面也会继续，'
          : '任务在当前项目打开时推进，'}
        不会外发消息或产生费用。
      </small>
    </>
  );
}
