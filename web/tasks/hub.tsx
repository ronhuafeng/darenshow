import {
  ArrowRight,
  CheckCheck,
  ChevronRight,
  Columns2,
  FileText,
  Film,
  History,
  type LucideIcon,
  MessagesSquare,
  Play,
  Plus,
  Radar,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { term } from '../../src/domain/catalog.ts';
import { creator, nameOf, workOf } from '../../src/domain/creators.ts';
import { inPool } from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import {
  allChecked,
  jobLabels,
  jobMessage,
  jobsIn,
  type JobStatus,
  patrolFindings,
  statusOf,
  steps,
  taskOf,
  unchecked,
  usedCost,
} from '../../src/domain/jobs.ts';
import { type Job, levelText, type Project } from '../../src/domain/project.ts';
import {
  Button,
  Empty,
  Face,
  Heading,
  IconButton,
  Meter,
  Still,
  Tabs,
} from '../shared/elements.tsx';
import { openJob } from '../state/jobs.ts';
import {
  go,
  openSheet,
  projectOf,
  type State,
  update,
  useStudio,
} from '../state/studio.ts';
import { JobAction, JobChip, watchJob } from './job-status.tsx';

function Patrol({ p }: { p: Project }) {
  const findings = patrolFindings(p);
  return (
    <section className="block watch">
      <div className="apart">
        <h3>L4 · 项目巡检</h3>
        <Button icon={ArrowRight} kind="text" onClick={() => go('roster')}>
          查看名单
        </Button>
      </div>
      {findings.map((x) => (
        <p key={x}>{x}</p>
      ))}
      {!findings.length && (
        <small>当前预算、席位和已登记的档期未发现冲突。</small>
      )}
    </section>
  );
}

function Featured({ p, job }: { p: Project; job: Job | undefined }) {
  if (!job)
    return (
      <section className="feature">
        <span className="heroArt">
          <Still id={0} />
        </span>
        <div className="featureBody">
          <div className="featureEyebrow">
            <span className="miniOrb" /> 达人绣智能体 <i /> 准备就绪
          </div>
          <h2>从一个拍摄动作，找到合适的达人</h2>
          <p>描述希望镜头拍到什么，我会根据能力、报价和作品寻找候选。</p>
          <div className="row">
            <Button icon={Radar} className="heroAct" onClick={() => go('hunt')}>
              开始寻人
            </Button>
            <Button
              icon={FileText}
              className="heroMore"
              onClick={() => go('brief')}
            >
              检查需求
            </Button>
          </div>
        </div>
      </section>
    );
  const focus =
    unchecked(job) ??
    job.hits.find((id) => job.checked[id] === '已通过') ??
    job.hits[0];
  const reviewing =
    job.reason === 'review' && focus !== undefined && !job.checked[focus];
  const stuck =
    job.status === 'wait' &&
    (!['review', 'extra'].includes(job.reason ?? '') || allChecked(job));
  return (
    <section className="feature">
      <span className="heroArt">
        <Still id={focus ?? 0} cut={focus === 12 ? 5 : 3} />
      </span>
      <div className="featureBody">
        <div className="featureEyebrow">
          <span className="miniOrb" /> 达人绣智能体 <i />{' '}
          {jobLabels[statusOf(p, job)]}　/　{steps[job.step]}
        </div>
        <h2>{job.title}</h2>
        <p>
          {reviewing
            ? `已找到 ${job.hits.length} 位候选。请核对「${nameOf(focus)}」的关键动作。`
            : jobMessage(p, job)}
        </p>
        <div className="row">
          <JobAction p={p} job={job} className="heroAct" />
          {!stuck ? (
            <Button className="heroMore" onClick={() => openJob(job.id)}>
              任务详情
              <ArrowRight size={16} aria-hidden />
            </Button>
          ) : job.reason === 'cap' || job.reason === 'scope' ? (
            <Button
              icon={ShieldCheck}
              className="heroMore"
              onClick={() => go('ledger')}
            >
              取数设置
            </Button>
          ) : (
            <Button
              icon={Radar}
              className="heroMore"
              onClick={() => go('hunt')}
            >
              再次寻人
            </Button>
          )}
        </div>
      </div>
      {focus !== undefined && (
        <Button
          icon={Film}
          className="featureCap"
          onClick={() => watchJob(job.id, focus)}
        >
          演示片段　{workOf(focus, 0).span}
        </Button>
      )}
    </section>
  );
}

function JobRow({ p, job }: { p: Project; job: Job }) {
  const status = statusOf(p, job);
  const Icon =
    status === 'wait' ? Film : status === 'done' ? CheckCheck : Radar;
  return (
    <article className="jRow">
      <button type="button" className="jOpen" onClick={() => openJob(job.id)}>
        <span className={'jGlyph ' + status}>
          <Icon size={20} aria-hidden />
        </span>
        <span className="jWords">
          <b>{job.title}</b>
          <small>
            {job.at}　·　{term(job.code)}　·　
            {job.hits.length ? job.hits.length + ' 位候选' : steps[job.step]}
          </small>
        </span>
      </button>
      <div className="jStep">
        <JobChip p={p} job={job} />
        <Meter value={job.step + 1} max={5} />
      </div>
      <div className="row">
        <JobAction p={p} job={job} />
        <IconButton
          icon={ChevronRight}
          label="任务详情"
          onClick={() => openJob(job.id)}
        />
      </div>
    </article>
  );
}

const tools: [LucideIcon, string, string, () => void][] = [
  [
    FileText,
    '诊断简报',
    '查缺项，拆任务',
    () => openSheet({ kind: 'diagnose', text: '' }),
  ],
  [Film, '分析新视频', '导入本地素材', () => go('film')],
  [
    Columns2,
    '组合推演',
    '比较四种方案',
    () => openSheet({ kind: 'plans', strategy: 0, cap: 0, omit: null }),
  ],
];

export function Hub() {
  const s = useStudio();
  const p = projectOf(s);
  const { jobs, cap, forms, comments, level } = p.studio;
  const waiting = jobsIn(p, 'wait');
  const running = jobsIn(p, 'run');
  const closed = (j: Job) => ['old', 'stop'].includes(statusOf(p, j));
  const shown = jobs.filter((j) =>
    s.jobFilter === 'all'
      ? true
      : s.jobFilter === 'more'
        ? closed(j)
        : statusOf(p, j) === s.jobFilter,
  );
  const live = (status: JobStatus) => ['done', 'wait', 'run'].includes(status);
  const finds = jobs
    .filter((j) => live(statusOf(p, j)))
    .flatMap((j) =>
      j.hits.filter((id) => j.checked[id] !== '已否决').map((id) => ({ id })),
    )
    .filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i)
    .slice(0, 4);
  const filters: [State['jobFilter'], React.ReactNode][] = [
    ['all', '全部'],
    ['run', '执行中'],
    ['wait', <>待决策{waiting.length > 0 && <em>{waiting.length}</em>}</>],
    ['hold', '已暂停'],
    ['done', '已完成'],
  ];
  if (jobs.some(closed)) filters.push(['more', '其他']);
  return (
    <>
      <Heading
        title="智能体任务中心"
        note={`当前项目有 ${running.length} 项正在执行，${waiting.length} 项需要你决定。`}
      >
        <Button
          icon={SlidersHorizontal}
          kind="soft"
          onClick={() => openSheet({ kind: 'permissions' })}
        >
          {levelText(p)}
        </Button>
        <Button icon={Plus} kind="primary" onClick={() => go('hunt')}>
          发起寻人
        </Button>
      </Heading>
      {level === 4 && <Patrol p={p} />}
      <Featured p={p} job={running[0] ?? waiting[0] ?? jobsIn(p, 'hold')[0]} />
      <div className="hubCols">
        <div className="pile hubLeft">
          <section className="paperBox queuePanel">
            <div className="apart inset">
              <h2>
                任务队列 <small>{jobs.length}</small>
              </h2>
              <Button
                icon={History}
                kind="text"
                onClick={() => openSheet({ kind: 'history' })}
              >
                执行记录
              </Button>
            </div>
            <Tabs
              className="taskTabs queueTabs"
              items={filters}
              value={s.jobFilter}
              onPick={(jobFilter) => update({ jobFilter })}
            />
            {shown.map((j) => (
              <JobRow key={j.id} p={p} job={j} />
            ))}
            {!shown.length && (
              <Empty
                action={
                  <Button icon={Radar} onClick={() => go('hunt')}>
                    发起寻人
                  </Button>
                }
              >
                此状态下暂无任务
              </Empty>
            )}
          </section>
          <div className="deskTools">
            {tools.map(([Icon, name, note, run]) => (
              <button key={name} type="button" onClick={run}>
                <Icon size={22} aria-hidden />
                <span>
                  <b>{name}</b>
                  <small>{note}</small>
                </span>
                <ChevronRight size={15} aria-hidden />
              </button>
            ))}
          </div>
        </div>
        <div className="pile hubSide">
          <section className="paperBox finds">
            <div className="apart">
              <h2>最新发现</h2>
              <Button kind="text" onClick={() => go('hunt')}>
                继续找人
                <ArrowRight size={15} aria-hidden />
              </Button>
            </div>
            {finds.map(({ id }) => {
              const job = jobs.find((x) => taskOf(p, x) && x.hits.includes(id));
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => job && watchJob(job.id, id)}
                >
                  <Face id={id} size={38} />
                  <span>
                    <b>{nameOf(id)}</b>
                    {!inPool(p, id) && <em>新线索</em>}
                    <small>
                      {creator(id).category} · {creator(id).city}
                    </small>
                  </span>
                  <i className="thumb">
                    <Still id={id} cut={id === 0 ? 4 : 2} />
                    <Play size={13} aria-hidden />
                  </i>
                </button>
              );
            })}
            {!finds.length && (
              <small>发起寻人后，这里会出现候选和代表作。</small>
            )}
          </section>
          <section className="paperBox panelCost">
            <div className="apart">
              <h3>模拟取数费用</h3>
              <Button kind="text" onClick={() => go('ledger')}>
                看明细
              </Button>
            </div>
            <div className="apart">
              <b>
                {money(usedCost(p))} <small>/ {money(cap)}</small>
              </b>
              <small>仅演示，无扣费</small>
            </div>
            <Meter value={usedCost(p)} max={cap} />
          </section>
        </div>
      </div>
      <div className="notice apart">
        <div>
          协作收件箱　·　{p.asks.length} 项补证　·　
          {forms.filter((f) => f.state === '待审核').length} 份自荐待审　·　
          {comments.filter((x) => !x.resolved).length} 条客户意见
        </div>
        <div className="actions">
          <Button
            icon={MessagesSquare}
            kind="text"
            onClick={() => openSheet({ kind: 'inbox' })}
          >
            处理协作事项
          </Button>
          <Button
            icon={Users}
            kind="text"
            onClick={() => openSheet({ kind: 'roles' })}
          >
            切换视角
          </Button>
        </div>
      </div>
      <small className="fineprint">
        本地交互演示 ·
        寻人和语义分析使用示例数据。任务在当前项目打开时推进，不会外发消息或产生费用。
      </small>
    </>
  );
}
