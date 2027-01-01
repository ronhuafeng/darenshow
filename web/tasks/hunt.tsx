import {
  Copy,
  History,
  LayoutDashboard,
  ListChecks,
  Play,
  Plus,
  Radar,
  ScanSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { detectAbility, extractHunt } from '../../src/domain/brief.ts';
import { preset, term } from '../../src/domain/catalog.ts';
import { money } from '../../src/domain/format.ts';
import {
  findJob,
  scopes,
  sourceCost,
  usedCost,
} from '../../src/domain/jobs.ts';
import type { Job, Source, Task } from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  CloseButton,
  Heading,
  Still,
} from '../shared/elements.tsx';
import { Field, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { openFilm } from '../state/film.ts';
import {
  draftJob,
  type HuntForm,
  mismatch,
  openJob,
  probeTargets,
  searchExamples,
  startJob,
  targetFor,
  targetTask,
} from '../state/jobs.ts';
import { openTaskFor } from '../state/projects.ts';
import { poolSize } from '../state/roster.ts';
import {
  getState,
  go,
  openSheet,
  project,
  projectOf,
  useStudio,
} from '../state/studio.ts';

function Recognised({ goal, task }: { goal: string; task: Task }) {
  const other = mismatch(goal, task);
  if (task.probeMode)
    return (
      <>
        <small>独立试搜　·　{term(task.codes[2])}　·　不会改变项目名单</small>
        <p>先核对作品，再决定是否建立正式拍摄任务。</p>
      </>
    );
  if (other)
    return (
      <>
        <p>
          识别到「{term(other)}
          」，与所选任务不同。请切换任务，或为此能力新增拍摄任务。
        </p>
        <Button icon={Plus} kind="text" onClick={() => openTaskFor(other)}>
          新增「{term(other)}」任务
        </Button>
      </>
    );
  return (
    <>
      <small>
        按 {task.codes[2]} · {term(task.codes[2])}{' '}
        召回，报价和城市按下方字段筛选。
      </small>
      <p>反例　{task.no}</p>
    </>
  );
}

/** 从助手指令、上次任务或当前拍摄任务开始。 */
function initialForm(): HuntForm {
  const { hunt, idx } = getState();
  const p = project();
  const old = hunt.job === null ? undefined : findJob(p, hunt.job);
  const must = p.tasks[idx]?.must ?? '';
  const goal = hunt.draft || old?.goal || must;
  const ability =
    goal === must ? (p.tasks[idx]?.codes[2] ?? '') : detectAbility(goal);
  const found = hunt.draft ? extractHunt(goal) : {};
  return {
    goal,
    target: old?.probe
      ? String(old.probe.uid)
      : targetFor(ability, String(idx)),
    city: found.city ?? old?.area ?? '',
    limit: String(found.limit ?? old?.limit ?? 3),
    max: String(found.max ?? old?.max ?? Math.min(6000, p.budget)),
    source: old?.source ?? 'mix',
    cap: String(old?.cap ?? 6),
  };
}

export function Hunt() {
  const s = useStudio();
  const p = projectOf(s);
  const form = useRef<HTMLDivElement>(null);
  const [d, setForm] = useState(initialForm);
  const set = (patch: Partial<HuntForm>) => setForm({ ...d, ...patch });
  const describe = (goal: string) => {
    const ability = detectAbility(goal);
    const found = extractHunt(goal);
    set({
      goal,
      ...(ability && targetTask(d.target).codes[2] !== ability
        ? { target: targetFor(ability, String(s.idx)) }
        : {}),
      ...(found.city ? { city: found.city } : {}),
      ...(found.max ? { max: String(found.max) } : {}),
      ...(found.limit ? { limit: String(found.limit) } : {}),
    });
  };
  const text = (key: 'city' | 'limit' | 'max' | 'cap') => ({
    name: key,
    value: d[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      set({ [key]: e.target.value }),
  });
  const { jobs, partners, forms, cap } = p.studio;
  return (
    <>
      <Heading
        title="主动寻人"
        note="从镜头里的动作出发，跨领域找可验证的创作能力。"
      >
        <Button icon={LayoutDashboard} onClick={() => go('hub')}>
          任务中心
        </Button>
        <Button icon={ShieldCheck} onClick={() => go('ledger')}>
          数据与权限
        </Button>
      </Heading>
      <div className="huntGrid">
        <div className="pile" ref={form}>
          <Form
            id="hunt"
            className="paperBox searchForm"
            onSubmit={() => {
              const job = draftJob(d);
              if (job) startJob(job);
            }}
          >
            <div className="apart">
              <h2>这次想找谁？</h2>
              <Badge tone="gray">本地规则演示</Badge>
            </div>
            <textarea
              name="goal"
              aria-label="想找的动作"
              rows={3}
              maxLength={400}
              required
              placeholder="描述必拍动作、希望看到的结果或反例"
              value={d.goal}
              onChange={(e) => describe(e.target.value)}
            />
            <div className="actions">
              {searchExamples.map(({ label, goal }) => (
                <Button
                  key={label}
                  icon={Sparkles}
                  kind="tint"
                  onClick={() => describe(goal)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Pick
              label="寻人方向 · 可选项目任务或独立试搜"
              value={d.target}
              onChange={(e) =>
                set({
                  target: e.target.value,
                  goal: targetTask(e.target.value).must,
                })
              }
              options={[
                ...p.tasks.map(
                  (t, i) =>
                    [String(i), t.title + ' · ' + term(t.codes[2])] as const,
                ),
                ...probeTargets.map(
                  (n) =>
                    [
                      'probe' + n,
                      '独立试搜 · ' + term(preset(n).codes[2]),
                    ] as const,
                ),
              ]}
            />
            <div className="huntCheck">
              <Recognised goal={d.goal} task={targetTask(d.target)} />
            </div>
            <div className="two">
              <Field
                label="城市 · 可用逗号分隔"
                required={false}
                placeholder="不限城市"
                maxLength={80}
                {...text('city')}
              />
              <Field
                label="目标人数"
                type="number"
                min={1}
                max={15}
                {...text('limit')}
              />
              <Field
                label="单条最高价（元）"
                type="number"
                min={1}
                max={9999999}
                {...text('max')}
              />
              <Pick
                label="搜索范围"
                value={d.source}
                onChange={(e) => set({ source: e.target.value as Source })}
                options={Object.entries(scopes)}
              />
            </div>
            <div className="two">
              <Field
                label="本次模拟取数上限（元）"
                type="number"
                min={0}
                max={9999}
                {...text('cap')}
              />
              <div className="costPreview">
                <small>项目模拟取数余额</small>
                <b>{money(cap - usedCost(p))}</b>
                <small>伙伴库 6 元 / 次，内部库和自荐免费</small>
              </div>
            </div>
            <div className="apart">
              <Button
                icon={ScanSearch}
                kind="soft"
                onClick={() => {
                  if (!form.current?.querySelector('form')?.reportValidity())
                    return;
                  const job = draftJob(d);
                  if (job) openSheet({ kind: 'huntPlan', job });
                }}
              >
                检查搜索计划
              </Button>
              <button type="submit" className="primary">
                <Radar size={18} aria-hidden /> 启动寻人任务
              </button>
            </div>
          </Form>
        </div>
        <aside className="pile">
          <div className="paperBox huntShot">
            <div className="coverH">
              <Still id={12} />
              <span>跨领域找人 · 演示</span>
            </div>
            <div className="inset">
              <h3>街访主持人，能不能接住 NPC 的戏？</h3>
              <p>
                先看对方临时改词后，她有没有顺势追问。只看“古风”标签会错过这条线索。
              </p>
              <Button icon={Play} kind="tint" onClick={() => openFilm(12)}>
                拆解街访样片
              </Button>
            </div>
          </div>
          <section className="paperBox inset pile">
            <h3>可用来源</h3>
            <small>
              内部库 {poolSize()} 人　·　模拟伙伴库{' '}
              {partners ? '已开启' : '已关闭'}
              <br />
              已核实自荐 {forms.filter((x) => x.state === '已核实').length} 份
            </small>
            <p>抖音未联网。真实授权材料可在独立入口核验，不写入模拟搜索库。</p>
            <div className="row">
              <Button icon={Copy} kind="text" onClick={() => go('connect')}>
                抖音接入
              </Button>
              <Button
                icon={ListChecks}
                kind="text"
                onClick={() => openSheet({ kind: 'applications' })}
              >
                自荐审核
              </Button>
            </div>
          </section>
          <div className="paperBox inset pile">
            <h3>最近的任务</h3>
            {jobs.slice(0, 3).map((j) => (
              <Button
                key={j.id}
                icon={History}
                className="jumpLink"
                onClick={() => openJob(j.id)}
              >
                {j.title}
              </Button>
            ))}
            {!jobs.length && <small>还没有任务。</small>}
          </div>
        </aside>
      </div>
    </>
  );
}

export function HuntPlanSheet({ job }: { job: Job }) {
  const p = project();
  const cost = sourceCost(job);
  return (
    <Sheet
      title="检查搜索计划"
      size="compact"
      foot={
        <>
          <CloseButton>返回修改</CloseButton>
          <Button kind="primary" onClick={() => startJob(job)}>
            确认启动
          </Button>
        </>
      }
    >
      <h3>
        {term(job.code)} · {job.goal}
      </h3>
      <div className="notice">
        1　从 {scopes[job.source]} 召回能力相近的账号。
        <br />
        2　筛选 {job.area || '所有城市'}、报价 ≤ {money(job.max)} 的候选，取前{' '}
        {job.limit} 人。
        <br />
        3　核对每人两条原作，提交人工复核。
      </div>
      <p>
        模拟取数 {money(cost)}，本次上限 {money(job.cap)}。
        {cost > job.cap || usedCost(p) + cost > p.studio.cap
          ? '会在取数前暂停。'
          : '不会发生真实支付。'}
      </p>
      <small>
        跨领域新线索优先，其次按已有动作证据排序。最终入围仍需核查授权与作品。
      </small>
    </Sheet>
  );
}
