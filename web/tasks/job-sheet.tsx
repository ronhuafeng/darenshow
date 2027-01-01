import { evaluate, feeOf, inPool } from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import {
  allChecked,
  findJob,
  jobMessage,
  scopes,
  sourceCost,
  statusOf,
  steps,
  taskIndexOf,
  taskOf,
  usedCost,
} from '../../src/domain/jobs.ts';
import type { Job, Project, Task } from '../../src/domain/project.ts';
import { Badge, Button, Person } from '../shared/elements.tsx';
import { Sheet } from '../shared/sheet.tsx';
import {
  approvedIn,
  callFromJob,
  collectProbe,
  finishJob,
  huntAgain,
  joinFromJob,
  passCandidate,
  raiseCap,
  replaceHits,
  retryJob,
  seatFromJob,
  stepJob,
  stopJob,
  toggleJob,
  useOwnPool as limitToOwnPool,
  verifyFromJob,
} from '../state/jobs.ts';
import { openTaskFor } from '../state/projects.ts';
import { go, openSheet, project } from '../state/studio.ts';
import { JobAction, JobProgress, watchJob } from './job-status.tsx';

const ToTask = ({ job, kind }: { job: Job; kind?: 'primary' }) => (
  <Button kind={kind} onClick={() => openTaskFor(job.code)}>
    转为拍摄任务
  </Button>
);

/** 弹窗底部的下一步，取决于任务停在哪里。 */
export function NextStep({ p, job }: { p: Project; job: Job }) {
  const { id, reason } = job;
  const status = statusOf(p, job);
  const approved = approvedIn(p, job).length;
  const again = (label: string) => (
    <Button kind="primary" onClick={() => huntAgain(id)}>
      {label}
    </Button>
  );
  if (job.probe && status === 'wait' && job.hits.length && allChecked(job))
    return (
      <Button kind="primary" onClick={() => collectProbe(id)}>
        完成试搜
      </Button>
    );
  if (status === 'old')
    return (
      <Button kind="primary" onClick={() => go('hunt')}>
        按当前任务重找
      </Button>
    );
  if (status === 'run')
    return (
      <>
        <Button onClick={() => toggleJob(id)}>暂停</Button>
        <Button kind="primary" onClick={() => stepJob(id)}>
          立即执行下一步
        </Button>
      </>
    );
  if (status === 'hold') return <JobAction p={p} job={job} kind="primary" />;
  if (status === 'done')
    return job.probe ? (
      <ToTask job={job} kind="primary" />
    ) : (
      <Button kind="primary" onClick={() => go('match', taskIndexOf(p, job))}>
        打开匹配名单
      </Button>
    );
  if (status === 'stop') return again('重新发起');
  if (reason === 'cap' || reason === 'scope')
    return (
      <>
        <Button onClick={() => limitToOwnPool(id)}>只查内部库</Button>
        {reason === 'cap' ? (
          <Button kind="primary" onClick={() => raiseCap(id)}>
            确认模拟额度 {money(sourceCost(job))}
          </Button>
        ) : (
          <Button kind="primary" onClick={() => go('ledger')}>
            检查权限
          </Button>
        )}
      </>
    );
  if (reason === 'manual')
    return (
      <Button kind="primary" onClick={() => stepJob(id)}>
        手动执行一步
      </Button>
    );
  if (reason === 'limits')
    return (
      <>
        <Button kind="primary" onClick={() => go('brief')}>
          确认任务
        </Button>
        <Button onClick={() => retryJob(id)}>重试</Button>
      </>
    );
  if (reason === 'gap')
    return (
      <>
        <Button onClick={() => callFromJob(id)}>起草征集</Button>
        {again('调整条件')}
      </>
    );
  if (approved)
    return (
      <Button kind="primary" onClick={() => finishJob(id)}>
        交付 {approved} 位已复核候选
      </Button>
    );
  if (allChecked(job))
    return (
      <Button kind="primary" onClick={() => replaceHits(id)}>
        继续找替补
      </Button>
    );
  return <JobAction p={p} job={job} kind="primary" />;
}

function CandidateAction({
  p,
  job,
  task,
  who,
}: {
  p: Project;
  job: Job;
  task: Task;
  who: number;
}) {
  const status = statusOf(p, job);
  const passed = job.checked[who] === '已通过';
  if (
    ['run', 'stop', 'hold'].includes(status) ||
    (status === 'done' && !passed)
  )
    return null;
  if (!inPool(p, who))
    return <Button onClick={() => joinFromJob(job.id, who)}>登记线索</Button>;
  if (job.probe) return <ToTask job={job} />;
  if (!evaluate(p, task, who).ok)
    return <Button onClick={() => verifyFromJob(job.id, who)}>补证复核</Button>;
  return passed ? (
    <Button onClick={() => seatFromJob(job.id, who)}>安排席位</Button>
  ) : (
    <Button onClick={() => passCandidate(job.id, who)}>核准候选</Button>
  );
}

export function JobSheet({ id }: { id: number }) {
  const p = project();
  const job = findJob(p, id);
  if (!job) return null;
  const task = taskOf(p, job);
  const status = statusOf(p, job);
  const index = taskIndexOf(p, job);
  return (
    <Sheet
      title={'任务详情 · ' + String(id).padStart(3, '0')}
      size="wide"
      foot={
        <>
          {['run', 'hold', 'wait'].includes(status) && (
            <Button kind="danger" onClick={() => stopJob(id)}>
              终止
            </Button>
          )}
          <NextStep p={p} job={job} />
        </>
      }
    >
      <div className="apart">
        <small>
          {job.at} 更新　·　
          {job.probe ? '独立试搜' : '素材任务 v' + job.v}
        </small>
      </div>
      <h2>{job.title}</h2>
      <p>{job.goal}</p>
      <JobProgress p={p} job={job} />
      <ol className="process">
        {steps.map((label, k) => (
          <li
            key={label}
            aria-current={
              job.step === k && status !== 'done' ? 'step' : undefined
            }
          >
            {label}
          </li>
        ))}
      </ol>
      <div className={status === 'wait' ? 'warn' : 'notice'}>
        {jobMessage(p, job)}
        {status === 'wait' && job.reason === 'cap' && (
          <small>
            单次额度 {money(job.cap)} · 项目剩余{' '}
            {money(p.studio.cap - usedCost(p))}。确认后仅提高不足的额度。
          </small>
        )}
      </div>
      <div className="apart">
        <small>
          {scopes[job.source]}　/　{job.area || '不限城市'}　/　单条 ≤{' '}
          {money(job.max)}　/　目标 {job.limit} 人
        </small>
        {task && (
          <Button kind="text" onClick={() => huntAgain(id)}>
            修改条件重跑
          </Button>
        )}
      </div>
      {job.probe && (
        <div className="notice apart">
          本次只探索线索，不占项目席位。
          <ToTask job={job} />
        </div>
      )}
      {task && job.hits.length > 0 && <h3>候选线索 · {job.hits.length} 人</h3>}
      {task &&
        job.hits.map((who) => {
          const verdict = evaluate(p, task, who);
          const mark = job.checked[who];
          return (
            <div key={who} className="block cand">
              <div className="apart">
                <Person id={who} size={38} />
                <div className="row">
                  <Badge tone={mark === '已通过' ? '' : 'gray'}>
                    {mark ??
                      (!inPool(p, who)
                        ? '伙伴库线索'
                        : verdict.ok
                          ? '待复核'
                          : verdict.why)}
                  </Badge>
                  <b>{money(feeOf(p, who))}</b>
                </div>
              </div>
              <p>{verdict.reason}</p>
              <div className="actions">
                <Button onClick={() => watchJob(id, who)}>看作品</Button>
                {!job.probe && (
                  <Button
                    onClick={() =>
                      openSheet({ kind: 'profile', id: who, index, tab: 0 })
                    }
                  >
                    完整档案
                  </Button>
                )}
                <CandidateAction p={p} job={job} task={task} who={who} />
              </div>
            </div>
          );
        })}
      <details className="wDetails" open>
        <summary>执行记录 · {job.log.length} 步</summary>
        {job.log.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        {!job.log.length && <p>已加入队列。</p>}
      </details>
      {status === 'wait' && job.hits.length > 0 && (
        <Button kind="text" onClick={() => replaceHits(id)}>
          排除本批，另找一组
        </Button>
      )}
    </Sheet>
  );
}
