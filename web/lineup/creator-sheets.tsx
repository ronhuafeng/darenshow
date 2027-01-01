import {
  Check,
  ClipboardCheck,
  Film,
  ImagePlus,
  ListPlus,
  MessagesSquare,
  Minus,
  ScanLine,
  ScanSearch,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { term } from '../../src/domain/catalog.ts';
import {
  creator,
  dimensions,
  nameOf,
  weights,
  workOf,
} from '../../src/domain/creators.ts';
import {
  evaluate,
  feeOf,
  seatOf,
  totalFee,
} from '../../src/domain/eligibility.ts';
import { metricCount, money } from '../../src/domain/format.ts';
import { editable } from '../../src/domain/project.ts';
import {
  Button,
  CloseButton,
  Face,
  Facts,
  Person,
  Score,
  Shot,
  Submit,
  Tabs,
  TermButton,
  Track,
} from '../shared/elements.tsx';
import { Area, Check as Tick, Field, Form } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { deliveriesBy } from '../state/collab.ts';
import { openFilm } from '../state/film.ts';
import { openDraftForm } from '../state/projects.ts';
import {
  assign,
  chooseSeat,
  include,
  needsRights,
  openVerify,
  saveVerification,
} from '../state/roster.ts';
import {
  closeSheet,
  currentTask,
  getState,
  openSheet,
  project,
} from '../state/studio.ts';
import { searchByImage } from '../state/visual-search.ts';

export function CreatorSheet({ id, part }: { id: number; part: number }) {
  const p = project();
  const t = currentTask();
  const c = creator(id);
  const verdict = evaluate(p, t, id);
  const work = workOf(id, part);
  const pickable = verdict.ok && editable(p) && !t.locked;
  const asked = p.asks.some((x) => x.uid === t.uid && x.id === id);
  const lessons = deliveriesBy(id)
    .filter((x) => x.done && x.code === t.codes[2])
    .slice(-3);
  const next = verdict.ok ? (
    <Button
      icon={UserPlus}
      kind="primary"
      disabled={!pickable}
      onClick={() => chooseSeat(id)}
    >
      {seatOf(t, id) ? '调整人选' : '加入名单'}
    </Button>
  ) : verdict.status === 'need' && verdict.fit ? (
    <>
      {!asked && (
        <Button icon={ListPlus} onClick={() => openDraftForm('ask', id)}>
          加入补证清单
        </Button>
      )}
      <Button
        icon={ClipboardCheck}
        kind="primary"
        onClick={() => openVerify(id)}
      >
        人工复核
      </Button>
    </>
  ) : t.excluded[id] ? (
    <Button onClick={() => include(id)}>恢复候选</Button>
  ) : (
    <Button onClick={closeSheet}>知道了</Button>
  );
  return (
    <Sheet
      title="达人与作品核验"
      foot={
        <>
          <Button
            icon={ScanSearch}
            kind="subtle"
            onClick={() => void searchByImage(work.frame)}
          >
            相似画面
          </Button>
          {pickable && (
            <Button kind="subtle" onClick={() => openDraftForm('exclude', id)}>
              本题排除
            </Button>
          )}
          {next}
        </>
      }
    >
      <div className="actions">
        <Button icon={Film} kind="tint" onClick={() => openFilm(id, part)}>
          视频理解
        </Button>
        <Button
          icon={UserRound}
          onClick={() =>
            openSheet({ kind: 'profile', id, index: getState().idx, tab: 0 })
          }
        >
          完整档案
        </Button>
        <Button
          icon={MessagesSquare}
          onClick={() => openSheet({ kind: 'deal', id })}
        >
          商务跟进
        </Button>
      </div>
      <div className="apart">
        <Person id={id} size={52} />
        <Score verdict={verdict} />
      </div>
      <Facts
        items={[
          ['报价 / 条', money(feeOf(p, id))],
          ['近 15 条均播', c.views + '万'],
          ['预估 CPM', (feeOf(p, id) / (10 * c.views)).toFixed(1) + ' 元'],
          ['山东受众', c.local + '%'],
        ]}
      />
      <h3>
        {t.title} · {term(t.codes[2])}
      </h3>
      <div className={verdict.ok ? 'notice' : 'warn'}>
        {verdict.ok ? '' : verdict.why + '。'}
        {verdict.reason}
      </div>
      <Tabs
        className="tabs"
        value={part}
        onPick={(k) => openSheet({ kind: 'creator', id, part: k })}
        items={c.works.map(
          (w, k) => [k, '原作 ' + (k + 1) + ' · ' + w.title] as const,
        )}
      />
      <div className="still">
        <Shot frame={work.frame} label={work.title} />
        <span>
          <ScanLine size={16} aria-hidden /> 模拟片段 · {work.span}
        </span>
      </div>
      <p className="meta">
        模拟记录 · DRX-{id + 1}-{part + 1}　{c.name}　2026 年 12 月
      </p>
      <p>
        <strong>观察到的动作</strong>　{work.action}
      </p>
      <p>
        <strong>反例检查</strong>　{t.no}
      </p>
      {verdict.revision && (
        <div className="notice">
          人工记录 · {verdict.revision.note}　{verdict.revision.proof} · 复核人{' '}
          {verdict.revision.user}
        </div>
      )}
      <div className="apart">
        <h3>六维评分</h3>
        <small>合格线 70 分 · 缺证不出总分</small>
      </div>
      <div className="meters">
        {dimensions.map((name, i) => (
          <div key={name}>
            <span>
              {name} <small>{weights[i]}%</small>
            </span>
            <Track share={(verdict.dims[i] ?? 0) / 100} />
            <b>{verdict.dims[i]}</b>
          </div>
        ))}
      </div>
      <div className="chips">
        {c.skills.map((code) => (
          <TermButton key={code} code={code} />
        ))}
      </div>
      {lessons.length > 0 && <h3>同一能力的已结案记录</h3>}
      {lessons.map((x, i) => (
        <div key={i} className="block">
          <b>
            {x.project} · {x.title}
          </b>
          <p>{x.note}</p>
          <small>
            自然播放 {metricCount(x.org)}　付费播放 {metricCount(x.paid)} ·
            仅供复核，不改评分
          </small>
        </div>
      ))}
      <div className="meta">
        商务资料 · 模拟核验
        <br />
        账号、画像及均播已核对。
        {c.issue === 'veto'
          ? '存在排他冲突。'
          : needsRights(id)
            ? '授权范围待确认。'
            : '档期与授权可用。'}
        <br />
        样片为合成画面，时间段和指标均为演示数据。
      </div>
    </Sheet>
  );
}

export function SeatSheet({ id }: { id: number }) {
  const p = project();
  const t = currentTask();
  const seat = seatOf(t, id);
  const cost = totalFee(p) - feeOf(p, t.lead) + feeOf(p, id);
  return (
    <Sheet
      title="确定分工"
      size="compact"
      foot={
        <>
          {seat && (
            <Button
              icon={Minus}
              kind="danger"
              onClick={() => assign(null, seat === '主推' ? 'lead' : 'alt')}
            >
              移出名单
            </Button>
          )}
          {seat !== '备选' && (
            <Button onClick={() => assign(id, 'alt')}>设为备选</Button>
          )}
          {seat !== '主推' && (
            <Button
              icon={Check}
              kind="primary"
              onClick={() => assign(id, 'lead')}
            >
              设为主推
            </Button>
          )}
        </>
      }
    >
      <Person id={id} size={48} />
      <h3>{t.title}</h3>
      <p>
        主推 · {nameOf(t.lead)}　备选 · {nameOf(t.alt)}
      </p>
      <p>
        设为主推后，项目费用为 {money(cost)}，
        {cost > p.budget
          ? '超出预算 ' + money(cost - p.budget)
          : '预算剩余 ' + money(p.budget - cost)}
        。
      </p>
      <small>同一账号只占一个席位。将备选改为主推时，原主推转为备选。</small>
    </Sheet>
  );
}

export function ComparisonSheet() {
  const p = project();
  const t = currentTask();
  const people = getState().pair.map((id) => ({
    c: creator(id),
    v: evaluate(p, t, id),
  }));
  type Row = (x: (typeof people)[number]) => ReactNode;
  const rows: [string, Row][] = [
    [
      '达人',
      ({ c }) => (
        <>
          <Face id={c.id} />
          <br />
          {c.name}
        </>
      ),
    ],
    ['匹配', ({ v }) => <Score verdict={v} />],
    ['依据', ({ v }) => v.reason],
    ['报价', ({ c }) => money(feeOf(p, c.id))],
    ['近 15 条均播', ({ c }) => c.views + ' 万'],
    ['山东受众', ({ c }) => c.local + '%'],
    ...dimensions.map((name, i): [string, Row] => [name, ({ v }) => v.dims[i]]),
    [
      '分工',
      ({ c, v }) =>
        v.ok ? (
          <Button kind="tint" onClick={() => chooseSeat(c.id)}>
            {seatOf(t, c.id) || '选用'}
          </Button>
        ) : (
          <Button
            onClick={() => openSheet({ kind: 'creator', id: c.id, part: 0 })}
          >
            复核
          </Button>
        ),
    ],
  ];
  return (
    <Sheet
      title={'候选对比 · ' + t.title}
      size="wide"
      foot={<CloseButton>返回名单</CloseButton>}
    >
      <div className="tablebox">
        <table>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {people.map((x) => (
                  <td key={x.c.id}>{cell(x)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Sheet>
  );
}

export function VerifySheet({ id }: { id: number }) {
  const rights = needsRights(id);
  return (
    <Sheet
      title={rights ? '确认授权凭证' : '补录关键动作证据'}
      size="compact"
      foot={
        <>
          <Button onClick={() => openSheet({ kind: 'creator', id, part: 0 })}>
            返回
          </Button>
          <Submit form="verify">确认复核</Submit>
        </>
      }
    >
      <p>
        {nameOf(id)}　/　{term(currentTask().codes[2])}
      </p>
      <p className="meta">仅用于模拟复核，原作及审批须由负责人实际核实。</p>
      <Form
        id="verify"
        onSubmit={(v) =>
          saveVerification(id, {
            source: v('source'),
            source2: v('source2'),
            note: v('note'),
            user: v('user'),
          })
        }
      >
        {rights ? (
          <>
            <Field label="授权记录编号" name="source" />
            <Area label="授权范围和期限" name="note" rows={2} />
          </>
        ) : (
          <>
            <Field label="独立原作 A · 编号及起止秒" name="source" />
            <Field label="独立原作 B · 编号及起止秒" name="source2" />
            <Area label="谁做了什么动作，反例为何不成立" name="note" />
          </>
        )}
        <Field label="复核人" name="user" />
        <Tick required>已核实原始记录和角色归属</Tick>
      </Form>
    </Sheet>
  );
}

export const ReferenceSheet = () => (
  <Sheet title="以图找人" size="compact" foot={<CloseButton>返回</CloseButton>}>
    <p>从参考画面找相似作品，再检查达人是否能完成任务。</p>
    <div className="refs">
      {[0, 4, 3, 7, 9, 10].map((frame, i) => (
        <button
          key={frame}
          type="button"
          className="plain"
          aria-label={`用第 ${i + 1} 张参考图检索`}
          onClick={() => void searchByImage(frame)}
        >
          <Shot frame={frame} />
        </button>
      ))}
    </div>
    <label className="upload">
      <ImagePlus size={24} aria-hidden /> 上传一张参考图
      <input
        type="file"
        accept="image/png,image/webp,image/jpeg"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void searchByImage(file);
        }}
      />
    </label>
    <small>
      本地比较颜色分布和构图区域，不上传原图。相似结果仅供发现候选，不会修改资格与评分。
    </small>
  </Sheet>
);
