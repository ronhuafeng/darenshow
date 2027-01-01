import { term } from '../../src/domain/catalog.ts';
import { nameOf } from '../../src/domain/creators.ts';
import {
  type Candidate,
  candidates,
  feeOf,
  provenWorks,
  seatOf,
  totalFee,
} from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import type { Project, Task } from '../../src/domain/project.ts';
import {
  Button,
  CloseButton,
  Empty,
  Face,
  Shot,
  Person,
  Stitches,
  Submit,
  Tabs,
  Track,
} from '../shared/elements.tsx';
import { Field, Form, Options, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { suggest } from '../state/assistant.ts';
import { poolIn } from '../state/intake.ts';
import { openTaskEditor } from '../state/projects.ts';
import { chooseSeat, openVerify, togglePair } from '../state/roster.ts';
import {
  closeSheet,
  type Filters,
  getState,
  go,
  type GridFilter,
  type GridSort,
  noFilters,
  openSheet,
  projectOf,
  taskIn,
  update,
  useStudio,
} from '../state/studio.ts';

const setFilters = (patch: Partial<Filters>): void =>
  update({ filters: { ...getState().filters, ...patch } });

const blocked = (c: Candidate) => ['ban', 'out', 'pause'].includes(c.status);
const inGroup = (c: Candidate, t: Task, filter: GridFilter): boolean =>
  filter === 'all' ||
  c.status === filter ||
  (filter === 'selected' && seatOf(t, c.id) !== '') ||
  (filter === 'other' && blocked(c));

const orders: Record<
  Exclude<GridSort, 'score'>,
  (a: Candidate, b: Candidate) => number
> = {
  price: (a, b) => a.fee - b.fee,
  reach: (a, b) => b.views - a.views,
  local: (a, b) => b.local - a.local,
};
/** 筛选、搜索并排序后的候选。参考图的顺序优先。 */
export function shownCandidates(
  all: Candidate[],
  t: Task,
  f: Filters,
): Candidate[] {
  const shown = all.filter(
    (c) =>
      (!f.ceiling || c.fee <= f.ceiling) &&
      c.fans >= f.minFans &&
      inGroup(c, t, f.filter) &&
      [
        c.name,
        c.city,
        c.category,
        c.reason,
        ...c.works.flatMap((w) => [w.title, w.span, w.action]),
        term(t.codes[2]),
      ]
        .join()
        .includes(f.query),
  );
  if (f.sight.length)
    return shown.sort((a, b) => f.sight.indexOf(a.id) - f.sight.indexOf(b.id));
  return f.sort === 'score' ? shown : shown.sort(orders[f.sort]);
}

const openCreator = (id: number, part = 0): void =>
  openSheet({ kind: 'creator', id, part });

function Evidence({ p, t, c }: { p: Project; t: Task; c: Candidate }) {
  const done = provenWorks(p, t, c.id);
  return (
    <Stitches done={done} total={2} tone={c.ok ? '' : 'muted'}>
      {done < 2 ? `还缺 ${2 - done} 件` : c.ok ? '两件原作齐全' : '原作齐全'}
    </Stitches>
  );
}

function CandidateRow({
  p,
  t,
  c,
  paired,
}: {
  p: Project;
  t: Task;
  c: Candidate;
  paired: boolean;
}) {
  const seat = seatOf(t, c.id);
  return (
    <li className="candidate">
      <div className="works">
        {c.works.map((w, part) => (
          <button
            key={w.title}
            type="button"
            aria-label={'核验样片 · ' + w.title}
            onClick={() => openCreator(c.id, part)}
          >
            <Shot frame={w.frame} label={w.title} />
            <span>
              <span className="muted">{w.span.split('–')[0]}</span> {w.title}
            </span>
          </button>
        ))}
      </div>
      <div className="why">
        <div className="who">
          <button
            type="button"
            className="plain"
            onClick={() => openCreator(c.id)}
          >
            <Person id={c.id} />
          </button>
          <span className="score">
            {c.value.toFixed(1)}
            <small>匹配分</small>
          </span>
        </div>
        <p>{c.reason}</p>
        <Evidence p={p} t={t} c={c} />
      </div>
      <div className="terms">
        <dl className="pairs">
          <div>
            <dt>报价</dt>
            <dd>{money(c.fee)}</dd>
          </div>
          <div>
            <dt>均播</dt>
            <dd>{c.views} 万</dd>
          </div>
          <div>
            <dt>山东受众</dt>
            <dd>{c.local}%</dd>
          </div>
        </dl>
        <div className="seatcell">
          <Button
            className={seat === '主推' ? 'lead' : seat ? 'alt' : ''}
            onClick={() => chooseSeat(c.id)}
          >
            {seat ? seat + '，调整' : '加入名单'}
          </Button>
          <label className="inline">
            <input
              type="checkbox"
              checked={paired}
              onChange={() => togglePair(c.id)}
            />
            放进对比
          </label>
        </div>
      </div>
    </li>
  );
}

/** 还不能用的人：写清缺什么，按钮就是补它的那一步。 */
function BriefRow({ p, t, c }: { p: Project; t: Task; c: Candidate }) {
  const need = c.status === 'need';
  return (
    <li className="brief">
      <button
        type="button"
        className="plain pair"
        aria-label={'核验 ' + c.name}
        onClick={() => openCreator(c.id)}
      >
        {c.works.map((w) => (
          <Shot key={w.title} frame={w.frame} label={w.title} />
        ))}
      </button>
      <p>
        <b>{c.name}</b>{' '}
        <span className="muted">
          {c.city}，{c.fans} 万粉丝
        </span>
        <br />
        {need && provenWorks(p, t, c.id) < 2 ? c.reason : c.why + '。'}
      </p>
      {need ? (
        <Evidence p={p} t={t} c={c} />
      ) : (
        <span className={c.status === 'pause' ? 'muted' : 'decide'}>
          {c.status === 'pause' ? '待确认任务' : '已拦截'}
        </span>
      )}
      {need ? (
        <Button onClick={() => openVerify(c.id)}>去补证</Button>
      ) : (
        <Button onClick={() => openCreator(c.id)}>查原因</Button>
      )}
    </li>
  );
}

const sections: readonly {
  title: string;
  note: string;
  has: (c: Candidate) => boolean;
}[] = [
  {
    title: '可入围',
    note: '证据、授权和档期都齐',
    has: (c) => c.ok,
  },
  {
    title: '待补证',
    note: '补齐前不参与组单',
    has: (c) => c.status === 'need',
  },
  { title: '已拦截', note: '', has: blocked },
];

/** 选人时一直看得到已选的人和剩余预算。窄屏收成一行。 */
function RosterPanel({ p, idx }: { p: Project; idx: number }) {
  const used = totalFee(p);
  const left = p.budget - used;
  const leads = p.tasks.flatMap((t) => (t.lead === null ? [] : [t.lead]));
  const plan = (
    <Button kind="primary" onClick={() => suggest({ preview: true })}>
      智能组单
    </Button>
  );
  return (
    <aside className="roster" aria-label="项目名单">
      <div className="roster-line">
        <span className="faces">
          {leads.slice(0, 3).map((id) => (
            <Face key={id} id={id} size={34} />
          ))}
        </span>
        <button type="button" className="plain" onClick={() => go('roster')}>
          主推 {leads.length} / {p.tasks.length}
          <small>
            {money(used)} / {money(p.budget)}
          </small>
        </button>
        {plan}
      </div>
      <div className="roster-full">
        <div className="apart">
          <h2>项目名单</h2>
          <Button kind="text" onClick={() => go('roster')}>
            方案与提报
          </Button>
        </div>
        {p.tasks.map((t, i) => (
          <section key={t.uid}>
            <button
              type="button"
              className="plain"
              aria-current={i === idx || undefined}
              onClick={() => go('match', i)}
            >
              <b>{t.title}</b>
            </button>
            {(['lead', 'alt'] as const).map((seat) => {
              const id = t[seat];
              const role = seat === 'lead' ? '主推' : '备选';
              return id === null ? (
                <small key={seat}>还缺{role}</small>
              ) : (
                <div key={seat} className="seatline">
                  <Face id={id} size={32} />
                  <span>
                    {nameOf(id)}
                    <small>{role}</small>
                  </span>
                  <b>{seat === 'lead' ? money(feeOf(p, id)) : '不计费'}</b>
                </div>
              );
            })}
          </section>
        ))}
        <section className="total">
          <div className="apart">
            <span>主推费用</span>
            <span>
              <b>{money(used)}</b> / {money(p.budget)}
            </span>
          </div>
          <Track share={used / p.budget} over={left < 0} />
          <small className={left < 0 ? 'decide' : ''}>
            {left < 0 ? '超出 ' + money(-left) : '还剩 ' + money(left)}
          </small>
        </section>
        {plan}
        <Button
          onClick={() =>
            openSheet({ kind: 'plans', strategy: 0, cap: 0, omit: null })
          }
        >
          组合推演
        </Button>
        <Button onClick={() => go('hunt')}>主动寻人</Button>
        <small>智能组单先给预览，你确认后才改名单。</small>
      </div>
    </aside>
  );
}

export function Match() {
  const s = useStudio();
  const p = projectOf(s);
  const t = taskIn(s);
  const f = s.filters;
  const all = candidates(p, t);
  const shown = shownCandidates(all, t, f);
  const imported = poolIn(s).length;
  const clear = () => update({ filters: noFilters });
  return (
    <>
      <div className="tasks">
        <Tabs
          value={s.idx}
          onPick={(i) => go('match', i)}
          items={p.tasks.map(
            (x, i) => [i, x.title + (x.locked ? '，已锁定' : '')] as const,
          )}
        />
        <Button kind="text" onClick={() => openTaskEditor()}>
          添加任务
        </Button>
      </div>
      <div className="with-roster">
        <section className="ask-for">
          <small>
            {t.kind}，{t.role}，{t.place}
          </small>
          <h1>{t.must}</h1>
          <p>
            <span className="muted">不算数：</span>
            {t.no}
          </p>
          <div className="row">
            {t.codes.map((code, i) => (
              <button
                key={code}
                type="button"
                className={i === 2 ? 'tag key' : 'tag'}
                onClick={() => openSheet({ kind: 'term', code })}
              >
                {term(code)}
              </button>
            ))}
            <Button kind="text" onClick={() => openTaskEditor(s.idx)}>
              编辑要求
            </Button>
            <Button kind="text" onClick={() => openSheet({ kind: 'trace' })}>
              匹配依据
            </Button>
          </div>
        </section>
        <RosterPanel p={p} idx={s.idx} />
        <div className="found">
          {!t.checks.every(Boolean) && (
            <div className="warn apart">
              这条任务还没确认差异化、历史延续和品牌沉淀，确认后才能选人。
              <Button onClick={() => go('brief')}>去确认</Button>
            </div>
          )}
          {imported > 0 && (
            <div className="notice apart">
              以下为模拟账号。本题另有 {imported} 条独立导入记录。
              <Button kind="text" onClick={() => go('connect')}>
                前往核验
              </Button>
            </div>
          )}
          <div className="tools">
            <Tabs
              value={f.filter}
              onPick={(filter) => setFilters({ filter })}
              items={groupNames
                .map(
                  ([key, name]) =>
                    [
                      key,
                      name,
                      all.filter((c) => inGroup(c, t, key)).length,
                    ] as const,
                )
                .filter(([key, , n]) => key === 'all' || n || key === f.filter)
                .map(([key, name, n]) => [key, name + ' ' + n] as const)}
            />
            <div className="row">
              <input
                type="search"
                aria-label="搜索达人和作品"
                placeholder="搜达人或作品"
                value={f.query}
                onChange={(e) => setFilters({ query: e.target.value })}
              />
              <select
                aria-label="排序规则"
                value={f.sort}
                onChange={(e) =>
                  setFilters({ sort: e.target.value as GridSort, sight: [] })
                }
              >
                <Options options={sortNames} />
              </select>
              <Button onClick={() => openSheet({ kind: 'filters' })}>
                {f.ceiling || f.minFans ? '已筛选' : '筛选'}
              </Button>
              <Button onClick={() => openSheet({ kind: 'reference' })}>
                以图找人
              </Button>
            </div>
          </div>
          {f.sight.length > 0 && (
            <div className="notice apart">
              按参考素材的色彩相似度排列，资格不变。
              <Button kind="text" onClick={clear}>
                清除参考
              </Button>
            </div>
          )}
          {sections.map(({ title, note, has }) => {
            const group = shown.filter(has);
            if (!group.length) return null;
            return (
              <section key={title} aria-label={title}>
                <h2>
                  {title} {group.length}
                  {note && <small>{note}</small>}
                </h2>
                <ul className="rows">
                  {group.map((c) =>
                    c.ok ? (
                      <CandidateRow
                        key={c.id}
                        p={p}
                        t={t}
                        c={c}
                        paired={s.pair.includes(c.id)}
                      />
                    ) : (
                      <BriefRow key={c.id} p={p} t={t} c={c} />
                    ),
                  )}
                </ul>
              </section>
            );
          })}
          {!shown.length &&
            (all.length ? (
              <Empty action={<Button onClick={clear}>清除筛选</Button>}>
                没有符合条件的人。
              </Empty>
            ) : (
              <Empty
                action={
                  <Button onClick={() => go('ideas')}>查看创意征集</Button>
                }
              >
                模拟库里没有做过这个动作的人，可以发起创意征集。
              </Empty>
            ))}
          {s.pair.length > 0 && (
            <div className="comparebar">
              <span className="faces">
                {s.pair.map((id) => (
                  <Face key={id} id={id} size={32} />
                ))}
              </span>
              已选 {s.pair.length} / 3
              <Button kind="text" onClick={() => update({ pair: [] })}>
                清空
              </Button>
              <Button
                disabled={s.pair.length < 2}
                onClick={() => openSheet({ kind: 'comparison' })}
              >
                {s.pair.length < 2 ? '再选一位才能对比' : '对比候选'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

const groupNames: readonly [GridFilter, string][] = [
  ['all', '全部'],
  ['ok', '可入围'],
  ['need', '待补证'],
  ['selected', '已选'],
  ['other', '已拦截'],
];
const sortNames: readonly [GridSort, string][] = [
  ['score', '匹配优先'],
  ['price', '报价从低到高'],
  ['reach', '均播优先'],
  ['local', '山东受众优先'],
];

export function FiltersSheet() {
  const f = getState().filters;
  return (
    <Sheet
      title="筛选候选"
      size="compact"
      foot={
        <>
          <CloseButton />
          <Button
            onClick={() => {
              update({ filters: noFilters });
              closeSheet();
            }}
          >
            清除条件
          </Button>
          <Submit form="filters">应用筛选</Submit>
        </>
      }
    >
      <Form
        id="filters"
        onSubmit={(v) => {
          setFilters({
            query: v('query').trim(),
            filter: v('filter') as GridFilter,
            ceiling: Number(v('ceiling')),
            minFans: Number(v('fans')),
          });
          closeSheet();
        }}
      >
        <Field
          label="昵称、关键词或城市"
          name="query"
          type="search"
          required={false}
          defaultValue={f.query}
        />
        <Pick
          label="入围进度"
          name="filter"
          defaultValue={f.filter}
          options={groupNames}
        />
        <Field
          label="单条最高价（元）"
          name="ceiling"
          type="number"
          min={1}
          required={false}
          defaultValue={f.ceiling || ''}
        />
        <Field
          label="最低粉丝量（万）"
          name="fans"
          type="number"
          min={0}
          step={0.1}
          required={false}
          defaultValue={f.minFans || ''}
        />
      </Form>
    </Sheet>
  );
}
