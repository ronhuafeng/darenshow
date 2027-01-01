import {
  ArrowLeftRight,
  Bookmark,
  ChartNoAxesCombined,
  Check,
  ClipboardCheck,
  Columns2,
  Download,
  ListChecks,
  LockKeyhole,
  LockOpen,
  Presentation,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { term } from '../../src/domain/catalog.ts';
import { creator, nameOf } from '../../src/domain/creators.ts';
import { feeOf, rosterIssues, totalFee } from '../../src/domain/eligibility.ts';
import { money, PRODUCT } from '../../src/domain/format.ts';
import { planStrategy, strategies } from '../../src/domain/lineup.ts';
import {
  editable,
  type Project,
  type Seat,
  stageNames,
  type Task,
} from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  CloseButton,
  Heading,
  IconButton,
  Person,
  Submit,
  Track,
} from '../shared/elements.tsx';
import { Check as Tick, Form } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { suggest, viewSeat } from '../state/assistant.ts';
import { exportRoster } from '../state/exports.ts';
import {
  advanceReview,
  applyStrategy,
  assign,
  backToDraft,
  openVerify,
  openVersion,
  toggleLock,
} from '../state/roster.ts';
import {
  go,
  openSheet,
  project,
  projectOf,
  useStudio,
} from '../state/studio.ts';

function Issues({ p }: { p: Project }) {
  const list = rosterIssues(p);
  return list.length ? (
    <div className="warn">
      <b>需要处理 {list.length} 项</b>
      {list.map((x) => (
        <div key={x}>{x}</div>
      ))}
    </div>
  ) : (
    <div className="notice">
      <ShieldCheck size={18} aria-hidden />{' '}
      主推覆盖所有任务，备选比例和总费用通过检查。模拟材料仅供内审演练。
    </div>
  );
}

function SeatRow({
  p,
  t,
  index,
  seat,
}: {
  p: Project;
  t: Task;
  index: number;
  seat: Seat;
}) {
  const id = t[seat];
  const spare = t.alt;
  return (
    <div className="seat">
      <span className={'slot ' + seat}>
        {seat === 'lead' ? '主推' : '备选'}
      </span>
      {id === null ? (
        <span className="muted">暂缺</span>
      ) : (
        <>
          <button
            type="button"
            className="plain"
            onClick={() => viewSeat(index, id)}
          >
            <Person id={id} size={36} />
          </button>
          <strong>{money(feeOf(p, id))}</strong>
        </>
      )}
      <div className="actions">
        {seat === 'lead' && id !== null && spare !== null && (
          <IconButton
            icon={ArrowLeftRight}
            label="主备互换"
            onClick={() => assign(spare, 'lead', index)}
          />
        )}
        <Button kind="text" onClick={() => go('match', index)}>
          {id === null ? '选人' : '调整'}
        </Button>
      </div>
    </div>
  );
}

export function Roster() {
  const p = projectOf(useStudio());
  const used = totalFee(p);
  const left = p.budget - used;
  const filled = (seat: Seat) => p.tasks.filter((t) => t[seat] !== null).length;
  return (
    <>
      <Heading
        title="方案与提报"
        note={stageNames[p.stage] + ' · 备选不计入主推费用'}
      >
        <Button
          icon={Columns2}
          kind="tint"
          onClick={() =>
            openSheet({ kind: 'plans', strategy: 0, cap: 0, omit: null })
          }
        >
          组合推演
        </Button>
        <Button icon={Download} onClick={exportRoster}>
          内部清单
        </Button>
        <Button
          icon={Presentation}
          kind="primary"
          onClick={() => openSheet({ kind: 'client' })}
        >
          客户评审
        </Button>
      </Heading>
      <div className="block">
        <div className="apart">
          <h3>达人费用</h3>
          <Badge tone={left < 0 ? 'amber' : ''}>
            {left < 0 ? '超支 ' + money(-left) : '剩余 ' + money(left)}
          </Badge>
        </div>
        <div className="summaryNum">
          {money(used)} <span>/ {money(p.budget)}</span>
        </div>
        <Track share={used / p.budget} over={left < 0} />
        <div className="apart">
          <small>
            共 {p.tasks.length} 条素材 · 主推 {filled('lead')} 人 · 备选{' '}
            {filled('alt')} 人
          </small>
          <Button
            icon={Sparkles}
            kind="text"
            onClick={() => suggest({ preview: true })}
          >
            优化组合
          </Button>
        </div>
      </div>
      <div className="sectionHead">
        <h2>任务分工</h2>
        <Button
          icon={Bookmark}
          kind="text"
          onClick={() => openSheet({ kind: 'freeform', type: 'snap', arg: -1 })}
        >
          保存方案版本
        </Button>
      </div>
      <div className="pile">
        {p.tasks.map((t, i) => (
          <div key={t.uid} className="block">
            <div className="apart">
              <h3>
                {t.title}　<Badge tone="gray">{t.kind}</Badge>
              </h3>
              <Button
                icon={t.locked ? LockKeyhole : LockOpen}
                kind="text"
                aria-pressed={t.locked}
                onClick={() => toggleLock(i)}
              >
                {t.locked ? '已锁定' : '锁定'}
              </Button>
            </div>
            <p className="meta">{t.must}</p>
            <SeatRow p={p} t={t} index={i} seat="lead" />
            <SeatRow p={p} t={t} index={i} seat="alt" />
          </div>
        ))}
        <Issues p={p} />
        <div className="actions right">
          {p.stage === 'draft' ? (
            <Button
              icon={ClipboardCheck}
              kind="primary"
              onClick={() => openSheet({ kind: 'review' })}
            >
              发起内部复核
            </Button>
          ) : p.stage === 'review' ? (
            <>
              <Button onClick={backToDraft}>退回调整</Button>
              <Button
                icon={Check}
                kind="primary"
                onClick={() => openSheet({ kind: 'review' })}
              >
                模拟负责人确认
              </Button>
            </>
          ) : (
            <>
              <Button onClick={backToDraft}>重新编辑</Button>
              <Button
                icon={ChartNoAxesCombined}
                kind="primary"
                onClick={() => go('after')}
              >
                交付复盘
              </Button>
            </>
          )}
        </div>
        {p.asks.length > 0 && (
          <div className="block">
            <h3>补证清单</h3>
            {p.asks.map((a) => (
              <div key={a.uid + '-' + a.id} className="apart">
                <p>{a.label}</p>
                <Button kind="text" onClick={() => openVerify(a.id, a.uid)}>
                  复核
                </Button>
              </div>
            ))}
          </div>
        )}
        {p.versions.length > 0 && (
          <div className="block">
            <h3>方案版本</h3>
            {p.versions.map((v, i) => (
              <div key={i} className="apart">
                <p>
                  {v.title} · {money(totalFee(p, v.tasks))}
                </p>
                <Button kind="text" onClick={() => openVersion(i)}>
                  查看并恢复
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function PlansSheet({
  strategy,
  cap: asked,
  omit,
}: {
  strategy: number;
  cap: number;
  omit: number | null;
}) {
  const p = project();
  const cap = asked || p.budget;
  const options = strategies.map((_, k) => planStrategy(p, k, cap, omit));
  const chosen = options[strategy];
  const best = chosen?.best;
  const sum = (key: 'views' | 'local') =>
    (best?.ids ?? []).reduce((n, id) => n + creator(id)[key], 0);
  const show = (next: { strategy?: number; cap?: number }) =>
    openSheet({ kind: 'plans', strategy, cap, omit, ...next });
  return (
    <Sheet
      title="组合推演"
      size="wide"
      foot={
        <>
          <CloseButton />
          {best && editable(p) ? (
            <Button
              icon={Check}
              kind="primary"
              onClick={() => applyStrategy(strategy, cap, omit)}
            >
              确认应用方案
            </Button>
          ) : (
            <Button
              icon={ListChecks}
              kind="primary"
              onClick={() => go('roster')}
            >
              查看名单
            </Button>
          )}
        </>
      }
    >
      <Form id="plan" onSubmit={(v) => show({ cap: Number(v('cap')) })}>
        <div className="apart">
          <div>
            <small>现有主推费用</small>
            <h2>{money(totalFee(p))}</h2>
          </div>
          <div className="row">
            <input
              type="number"
              min={1}
              max={99999999}
              required
              name="cap"
              aria-label="试算预算"
              defaultValue={cap}
            />
            <button type="submit">按新预算试算</button>
          </div>
        </div>
      </Form>
      {omit !== null && (
        <div className="warn">
          此次推演排除 {nameOf(omit)}，保留其他锁定席位。
        </div>
      )}
      <div className="two">
        {options.map(({ best: b }, k) => (
          <button
            key={k}
            type="button"
            className={'choice strat ' + (k === strategy ? 'chosen' : '')}
            aria-pressed={k === strategy}
            onClick={() => show({ strategy: k })}
          >
            <div className="apart">
              <b>{strategies[k]?.name}</b>
              <span>{b ? money(b.cost) : '暂无组合'}</span>
            </div>
            <small>{strategies[k]?.how}</small>
            <p>
              {b
                ? b.ids.map(nameOf).join(' / ')
                : '请检查预算、锁定和入围资格。'}
            </p>
          </button>
        ))}
      </div>
      {best ? (
        <>
          <div className="notice">
            <b>
              主推 {money(totalFee(p))} → {money(best.cost)}
            </b>
            　·　项目预算 {money(p.budget)} → {money(cap)}
            <br />近 15 条均播合计 {sum('views').toFixed(
              1,
            )} 万　·　平均山东受众 {(sum('local') / best.ids.length).toFixed(1)}
            %
          </div>
          {p.tasks.map((t, i) => (
            <div key={t.uid} className="apart sourceRow">
              <div>
                <b>
                  {t.title}
                  {t.locked && ' · 已锁定'}
                </b>
                <p>
                  {nameOf(t.lead)} → {nameOf(best.ids[i])}
                </p>
                <small>
                  备选 {nameOf(t.alt)} → {nameOf(best.alts[i])}
                </small>
              </div>
              {money(feeOf(p, best.ids[i] ?? null))}
            </div>
          ))}
        </>
      ) : (
        <div className="warn">
          {chosen && Number.isFinite(chosen.min)
            ? '当前最低可行费用为 ' + money(chosen.min)
            : '没有满足全部条件的组合。请补足人选或检查席位锁定。'}
        </div>
      )}
      <small>
        主推和备选去重，备选覆盖至少 30%
        的任务。缺少受众重叠数据，均播合计不能代表独立触达。四个目标可能得到同一组合。确认后保留旧版。
      </small>
    </Sheet>
  );
}

export function ReviewSheet() {
  const p = project();
  const ok = !rosterIssues(p).length;
  return (
    <Sheet
      title={p.stage === 'draft' ? '内部复核单' : '项目负责人确认'}
      size="compact"
      foot={
        <>
          <CloseButton>返回</CloseButton>
          {ok && (
            <Submit form="review">
              {p.stage === 'draft' ? '进入复核' : '确认并冻结名单'}
            </Submit>
          )}
        </>
      }
    >
      <Issues p={p} />
      <p>
        项目　{p.title}
        <br />
        主推费用　{money(totalFee(p))} / {money(p.budget)}
      </p>
      {p.tasks.map((t) => (
        <div key={t.uid} className="block">
          <b>
            {t.title}　·　{nameOf(t.lead)}
          </b>
          <p>{t.verify}</p>
        </div>
      ))}
      {ok && (
        <Form id="review" onSubmit={advanceReview}>
          <Tick required>已核实现场与许可、三性和排期</Tick>
          <Tick required>已核实原作、受众及近 15 条均播</Tick>
          <Tick required>已确认风险、报价、档期和授权凭证</Tick>
        </Form>
      )}
      <small>
        复核仅在此原型中模拟，不会提交至飞书或触发真实审批。负责人确认后冻结本名单的粉丝量。
      </small>
    </Sheet>
  );
}

export function ProposalSheet() {
  const p = project();
  const locked = p.stage === 'approved' || p.stage === 'done';
  return (
    <Sheet
      title="客户版预览"
      size="wide"
      foot={
        <>
          <CloseButton>返回</CloseButton>
          <Button icon={Printer} kind="primary" onClick={() => window.print()}>
            打印 / 存为 PDF
          </Button>
        </>
      }
    >
      <div className="paper">
        <div className="printhead">
          <small>
            {PRODUCT}　/　{locked ? '客户提案' : '内部预览 · 待确认'}
          </small>
          <h1>{p.title}</h1>
          <p>
            {p.goal} · {p.people} · 抖音
          </p>
        </div>
        <div className="apart">
          <b>{p.tasks.length} 条拍摄任务</b>
          <span>
            主推费用 <b>{money(totalFee(p))}</b>　预算 {money(p.budget)}
          </span>
        </div>
        {p.tasks.map((t, i) => (
          <div key={t.uid} className="printblock">
            <small>
              第 {i + 1} 条　{t.kind} · {t.place}
            </small>
            <h2>{t.title}</h2>
            <p>{t.must}</p>
            {t.lead === null ? (
              <b>人选待定</b>
            ) : (
              <>
                <div className="apart">
                  <Person id={t.lead} />
                  <b>{money(feeOf(p, t.lead))}</b>
                </div>
                {/* 客户只看公开的推荐理由，不带内部复核记录。 */}
                <p>
                  推荐依据　
                  {creator(t.lead).skills[0] === t.codes[2]
                    ? creator(t.lead).reason
                    : `本项目已复核其「${term(t.codes[2])}」作品。`}
                </p>
              </>
            )}
            <p>
              备选　{nameOf(t.alt)}　{t.alt !== null && money(feeOf(p, t.alt))}
            </p>
            <p className="meta">现场配合　{t.verify}</p>
          </div>
        ))}
        <small>
          模拟提案 · 为演示使用虚构账号，无真实合作效力。报价不含投流。首发计划{' '}
          {p.date}。
        </small>
      </div>
    </Sheet>
  );
}
