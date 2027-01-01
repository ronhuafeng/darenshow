import {
  Check,
  CheckCheck,
  Clock3,
  Columns2,
  Copy,
  Film,
  ImagePlus,
  ListFilter,
  LockKeyhole,
  MapPin,
  PencilLine,
  Plus,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  SquareCheck,
} from 'lucide-react';
import { term } from '../../src/domain/catalog.ts';
import {
  type Candidate,
  candidates,
  seatOf,
} from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import type { Task } from '../../src/domain/project.ts';
import {
  Button,
  CloseButton,
  Codes,
  Empty,
  Face,
  Heading,
  IconButton,
  Person,
  Score,
  Shot,
  Submit,
  Tabs,
} from '../shared/elements.tsx';
import { Field, Form, Options, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { suggest } from '../state/assistant.ts';
import { poolIn } from '../state/intake.ts';
import { openTaskEditor } from '../state/projects.ts';
import { chooseSeat, togglePair } from '../state/roster.ts';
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

function CandidateCard({
  c,
  t,
  paired,
}: {
  c: Candidate;
  t: Task;
  paired: boolean;
}) {
  const seat = seatOf(t, c.id);
  const open = (part = 0) => openSheet({ kind: 'creator', id: c.id, part });
  const Mark = c.ok ? Sparkles : c.status === 'need' ? Clock3 : ShieldAlert;
  const Box = paired ? SquareCheck : Square;
  return (
    <article className={'creator ' + (seat === '主推' ? 'picked' : '')}>
      <div className="apart">
        <button type="button" className="plain" onClick={() => open()}>
          <Person id={c.id} size={44} />
        </button>
        <Score verdict={c} />
      </div>
      <div className="twoshots">
        {c.works.map((w, part) => (
          <button
            key={w.title}
            type="button"
            aria-label={'核验样片 · ' + w.title}
            onClick={() => open(part)}
          >
            <Shot frame={w.frame} label={w.title} />
            <span className="cliptime">
              <Film size={13} aria-hidden />
              {w.span.split('–')[0]}
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="reason plain" onClick={() => open()}>
        <Mark size={16} aria-hidden />
        <span>{c.ok ? c.reason : c.why + ' · ' + c.reason}</span>
      </button>
      <div className="stats">
        <span>
          <small>合作报价</small>
          <b>{money(c.fee)}</b>
        </span>
        <span>
          <small>近 15 条均播</small>
          <b>{c.views}万</b>
        </span>
        <span>
          <small>山东受众</small>
          <b>{c.local}%</b>
        </span>
      </div>
      <div className="cardbottom">
        <button
          type="button"
          className={'compare plain ' + (paired ? 'marked' : '')}
          aria-pressed={paired}
          onClick={() => togglePair(c.id)}
        >
          <Box size={16} aria-hidden />
          对比
        </button>
        <div className="actions">
          <Button kind="subtle" onClick={() => open()}>
            详情
          </Button>
          {seat ? (
            <Button
              icon={seat === '主推' ? CheckCheck : Check}
              kind={seat === '主推' ? 'tint' : 'soft'}
              onClick={() => chooseSeat(c.id)}
            >
              {seat}
            </Button>
          ) : c.ok ? (
            <Button icon={Plus} kind="soft" onClick={() => chooseSeat(c.id)}>
              加入名单
            </Button>
          ) : (
            <Button kind="soft" onClick={() => open()}>
              {c.status === 'need' ? '去补证' : '查原因'}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

const groupNames: readonly [GridFilter, string][] = [
  ['all', '全部候选'],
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
      <Heading title="达人匹配">
        <Button icon={Radar} kind="tint" onClick={() => go('hunt')}>
          主动寻人
        </Button>
        <Button
          icon={Copy}
          kind="subtle"
          className="dyshot"
          onClick={() => go('connect')}
        >
          抖音接入{imported > 0 && ' · ' + imported}
        </Button>
        <Button icon={Plus} kind="subtle" onClick={() => openTaskEditor()}>
          添加任务
        </Button>
        <Button
          icon={Sparkles}
          kind="primary"
          onClick={() => suggest({ preview: true })}
        >
          智能组单
        </Button>
      </Heading>
      <Tabs
        value={s.idx}
        onPick={(i) => go('match', i)}
        items={p.tasks.map(
          (x, i) =>
            [
              i,
              <>
                <em>{x.kind}</em>
                {x.title}
                {x.locked && <LockKeyhole size={14} aria-label="已锁定" />}
              </>,
            ] as const,
        )}
      />
      <div className="scenic">
        <div>
          <div className="row gap8">
            <span className="place">
              <MapPin size={15} aria-hidden />
              {t.place}
            </span>
            <span className="sep">/</span>
            <span>{t.role}</span>
            <IconButton
              icon={PencilLine}
              label="编辑拍摄要求"
              className="mini"
              onClick={() => openTaskEditor(s.idx)}
            />
          </div>
          <h2>{t.must}</h2>
          <Codes codes={t.codes} />
        </div>
      </div>
      {t.provisional && (
        <div className="warn">
          编辑自定义任务，确认产品、动机、能力与结构后再匹配。
        </div>
      )}
      <div className="tools">
        <div className="row searchcell">
          <Search size={18} aria-hidden />
          <input
            aria-label="搜索达人和作品"
            placeholder="搜达人、作品或城市"
            value={f.query}
            onChange={(e) => setFilters({ query: e.target.value })}
          />
          <IconButton
            icon={ImagePlus}
            label="上传参考图或找相似画面"
            onClick={() => openSheet({ kind: 'reference' })}
          />
        </div>
        <div className="actions">
          <Button
            icon={ListFilter}
            kind="soft"
            onClick={() => openSheet({ kind: 'filters' })}
          >
            {f.ceiling || f.minFans ? '已筛选' : '筛选'}
          </Button>
          <select
            aria-label="排序规则"
            value={f.sort}
            onChange={(e) =>
              setFilters({ sort: e.target.value as GridSort, sight: [] })
            }
          >
            <Options options={sortNames} />
          </select>
        </div>
      </div>
      {imported > 0 && (
        <div className="notice apart">
          <span>以下为模拟账号。本题另有 {imported} 条独立导入记录。</span>
          <Button kind="text" onClick={() => go('connect')}>
            前往核验
          </Button>
        </div>
      )}
      <Tabs
        className="tabs"
        value={f.filter}
        onPick={(filter) => setFilters({ filter })}
        items={groupNames
          .filter(([key]) => key !== 'other' || all.some(blocked))
          .map(
            ([key, name]) =>
              [
                key,
                <>
                  {name}{' '}
                  <span>{all.filter((c) => inGroup(c, t, key)).length}</span>
                </>,
              ] as const,
          )}
      />
      {f.sight.length > 0 && (
        <div className="notice row">
          按参考素材的色彩相似度排列，资格不变。
          <Button kind="text" onClick={clear}>
            清除参考
          </Button>
        </div>
      )}
      {!t.checks.every(Boolean) && (
        <div className="warn">请先在项目简报中确认内容点三性。</div>
      )}
      <div className="cards">
        {shown.map((c) => (
          <CandidateCard
            key={c.id}
            c={c}
            t={t}
            paired={s.pair.includes(c.id)}
          />
        ))}
        {!shown.length &&
          (all.length ? (
            <Empty action={<Button onClick={clear}>清除条件</Button>}>
              当前筛选没有结果。
            </Empty>
          ) : (
            <Empty
              action={<Button onClick={() => go('ideas')}>查看创意征集</Button>}
            >
              模拟库暂无这项能力的样片，可发起创意征集。
            </Empty>
          ))}
      </div>
      {s.pair.length > 0 && (
        <div className="comparebar">
          <div className="comparestrip">
            <div className="stackfaces">
              {s.pair.map((id) => (
                <Face key={id} id={id} size={29} />
              ))}
            </div>
            已选 {s.pair.length} / 3{' '}
            <Button kind="text" onClick={() => update({ pair: [] })}>
              清空
            </Button>
            <Button
              icon={Columns2}
              kind="primary"
              disabled={s.pair.length < 2}
              onClick={() => openSheet({ kind: 'comparison' })}
            >
              对比候选
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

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
