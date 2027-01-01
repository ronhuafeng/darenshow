import {
  ArrowRight,
  Check,
  FileText,
  Film,
  Lightbulb,
  ListChecks,
  ListPlus,
  MessagesSquare,
  PencilLine,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { presets, term } from '../../src/domain/catalog.ts';
import {
  creator,
  creators,
  dimensions,
  nameOf,
  PARTNERS_FROM,
  workOf,
} from '../../src/domain/creators.ts';
import {
  evaluate,
  feeOf,
  inPool,
  seatOf,
} from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import { editable } from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  CloseButton,
  Empty,
  Facts,
  Meter,
  Person,
  Score,
  Still,
  Submit,
  Tabs,
} from '../shared/elements.tsx';
import { Area, Check as Tick, Field, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { viewSeat } from '../state/assistant.ts';
import {
  approveApplication,
  dealStages,
  deliveriesBy,
  rejectApplication,
  saveDeal,
  saveMessage,
  saveReversePitch,
  submitApplication,
} from '../state/collab.ts';
import { joinPool, openFilm } from '../state/film.ts';
import {
  closeSheet,
  currentTask,
  openSheet,
  project,
} from '../state/studio.ts';

const profileTabs = ['综合画像', '作品与证据', '合作历史', '风险与来源'];

export function ProfileSheet({
  id,
  index,
  tab,
}: {
  id: number;
  index: number;
  tab: number;
}) {
  const p = project();
  const t = p.tasks[index] ?? currentTask();
  const c = creator(id);
  const verdict = evaluate(p, t, id);
  const deal = p.studio.deals[id];
  const proofs = p.studio.proofs.filter((x) => x.id === id);
  const applied = p.studio.forms.filter((x) => x.id === id);
  const panes = [
    <>
      <Facts
        items={[
          ['合作报价', money(feeOf(p, id))],
          ['近 15 条均播', c.views + '万'],
          ['山东受众', c.local + '%'],
          ['合作进度', deal?.stage ?? '未接洽'],
        ]}
      />
      <div className="chips">
        {c.skills.map((code) => (
          <Badge key={code}>{term(code)}</Badge>
        ))}
      </div>
      <h3>
        {t.title} · {verdict.ok ? '可入围' : verdict.why}
      </h3>
      <div className="notice">{verdict.reason}</div>
      <div className="profileScores">
        {dimensions.map((name, i) => (
          <div key={name}>
            <div className="apart">
              <small>{name}</small>
              <b>{verdict.dims[i]}</b>
            </div>
            <Meter value={verdict.dims[i] ?? 0} max={100} />
          </div>
        ))}
      </div>
      <small>
        示例画像 ·
        未获取粉丝去重、年龄明细或真实成交数据。六维值仅用于验证流程。
      </small>
    </>,
    <>
      <div className="two">
        {c.works.map((w, k) => (
          <button
            key={w.title}
            type="button"
            className="profileWork"
            onClick={() => openFilm(id, k, index)}
          >
            <Still id={id} part={k} />
            <b>
              {w.title} · {w.span}
            </b>
            <small>{w.action}</small>
          </button>
        ))}
      </div>
      <h3>人工复核</h3>
      {proofs.map((x, i) => (
        <div key={i}>
          <Badge>{x.state}</Badge>　{x.note}
          <small>
            {x.source} · {x.range} · {x.at}
          </small>
        </div>
      ))}
      {!proofs.length && <small>暂无新增片段记录。</small>}
      {verdict.revision && (
        <p>
          {verdict.revision.note} · {verdict.revision.proof}
        </p>
      )}
    </>,
    <>
      <h3>报价与履约</h3>
      <p>
        初始参考价 {money(c.fee)}　·　当前 {money(feeOf(p, id))}
      </p>
      {(deal?.history ?? []).map((x, i) => (
        <div key={i} className="proofLine">
          <Badge>{x.stage}</Badge>
          <div>
            {money(x.quote)}　·　{x.date}
            <p>{x.note}</p>
            <small>{x.at}</small>
          </div>
        </div>
      ))}
      {!deal?.history?.length && <small>尚未记录商务沟通。</small>}
      <h3>过往验收</h3>
      {deliveriesBy(id).map((x, i) => (
        <div key={i}>
          {x.project} · {x.title} · {x.ok}
          <small>{x.note}</small>
        </div>
      ))}
      {!deliveriesBy(id).length && <small>暂无验收数据。</small>}
    </>,
    <>
      <h3>合作风险</h3>
      <div className={verdict.ok ? 'notice' : 'warn'}>
        {verdict.ok
          ? '当前任务通过基础筛选，仍须核对档期和授权凭证。'
          : verdict.why}
        {deal?.date && deal.date > p.date && ' 拟拍日期晚于首发日。'}
      </div>
      <p>授权记录　{p.risks[id]?.note ?? '未登记额外授权凭证'}</p>
      <p>来源　{id >= PARTNERS_FROM ? '模拟伙伴库' : '内部达人库'}</p>
      <h3>自荐资料</h3>
      {applied.map((x, i) => (
        <p key={i}>
          {x.at} · {x.state} · {x.rights}
        </p>
      ))}
      {!applied.length && <small>暂无自荐。</small>}
      <Button
        icon={ListChecks}
        onClick={() => openSheet({ kind: 'applications' })}
      >
        检查自荐资料
      </Button>
    </>,
  ];
  return (
    <Sheet
      title="达人档案"
      size="wide"
      foot={
        <>
          <Button icon={Film} onClick={() => openFilm(id, 0, index)}>
            视频理解
          </Button>
          <Button
            icon={MessagesSquare}
            onClick={() => openSheet({ kind: 'deal', id })}
          >
            商务跟进
          </Button>
          <Button
            icon={Lightbulb}
            kind="tint"
            onClick={() => openSheet({ kind: 'reverse', id })}
          >
            反向策划
          </Button>
          {inPool(p, id) ? (
            <Button
              icon={Check}
              kind="primary"
              onClick={() => viewSeat(index, id)}
            >
              核验与入围
            </Button>
          ) : (
            <Button icon={UserPlus} kind="primary" onClick={() => joinPool(id)}>
              登记线索
            </Button>
          )}
        </>
      }
    >
      <div className="apart">
        <Person id={id} size={52} />
        {inPool(p, id) ? (
          <Score verdict={verdict} />
        ) : (
          <Badge tone="amber">伙伴库线索</Badge>
        )}
      </div>
      <Tabs
        value={tab}
        onPick={(k) => openSheet({ kind: 'profile', id, index, tab: k })}
        items={profileTabs.map((name, k) => [k, name] as const)}
      />
      {panes[tab]}
    </Sheet>
  );
}

export const PickDealSheet = () => (
  <Sheet title="选择跟进达人">
    {creators
      .filter((c) => inPool(project(), c.id))
      .map((c) => (
        <button
          key={c.id}
          type="button"
          className="choice"
          onClick={() => openSheet({ kind: 'deal', id: c.id })}
        >
          <Person id={c.id} size={34} />
        </button>
      ))}
  </Sheet>
);

export function DealSheet({ id }: { id: number }) {
  const p = project();
  const deal = p.studio.deals[id];
  return (
    <Sheet
      title="记录商务进展"
      size="compact"
      foot={
        <>
          <Button
            icon={PencilLine}
            onClick={() => openSheet({ kind: 'message', id })}
          >
            拟邀约
          </Button>
          <Submit form="deal">保存跟进</Submit>
        </>
      }
    >
      <Person id={id} size={46} />
      <Form
        id="deal"
        onSubmit={(v) =>
          saveDeal(id, {
            stage: v('stage'),
            proposal: v('proposal'),
            date: v('date'),
            follow: v('follow'),
            note: v('note'),
            apply: v('apply') === 'on',
          })
        }
      >
        <Pick
          label="阶段"
          name="stage"
          defaultValue={deal?.stage}
          options={dealStages}
        />
        <div className="two">
          <Field
            label="本轮报价（元）"
            name="proposal"
            type="number"
            min={1}
            max={9999999}
            defaultValue={deal?.proposal ?? feeOf(p, id)}
          />
          <Field
            label="可拍日期"
            name="date"
            type="date"
            defaultValue={deal?.date ?? p.date}
          />
        </div>
        <Field
          label="下次跟进日期（可选）"
          name="follow"
          type="date"
          required={false}
          defaultValue={deal?.follow}
        />
        <Area
          label="沟通摘要或婉拒原因"
          name="note"
          defaultValue={deal?.note}
        />
        <Tick name="apply" disabled={!editable(p)}>
          把本轮报价用于方案试算
        </Tick>
        <small>
          当前计价 {money(feeOf(p, id))}
          。已审核名单须退回草稿后才能改价或记入婉拒。
        </small>
      </Form>
    </Sheet>
  );
}

export function MessageSheet({ id }: { id: number }) {
  const p = project();
  const t = p.tasks.find((x) => seatOf(x, id)) ?? currentTask();
  return (
    <Sheet
      title="邀约草稿"
      size="compact"
      foot={
        <>
          <CloseButton />
          <Submit form="message">保存草稿</Submit>
        </>
      }
    >
      <small>消息保存在当前项目，不对外发送。</small>
      <Form id="message" onSubmit={(v) => saveMessage(id, v('body'))}>
        <Area
          label={'给 ' + nameOf(id)}
          name="body"
          rows={7}
          defaultValue={
            p.studio.deals[id]?.message ??
            `${nameOf(id)}，你好！我们在策划「${p.title}」，希望邀请你拍摄「${t.title}」。${t.must} 计划 ${p.date} 首发。请确认拍摄档期、合作报价、可用授权及两条同类原作。`
          }
        />
      </Form>
    </Sheet>
  );
}

/** 达人视角：自荐或补交材料。form 为被补交的申请序号。 */
export function ApplySheet({ id, form }: { id: number; form: number }) {
  const p = project();
  const before = p.studio.forms[form];
  const c = creator(id);
  const t = p.tasks.find((x) => c.skills.includes(x.codes[2])) ?? currentTask();
  const ask = p.asks.find((x) => x.id === id);
  const blank = {
    price: before?.price ?? String(feeOf(p, id)),
    date: before?.date ?? p.date,
    one: before?.one ?? '',
    two: before?.two ?? '',
    note: before?.note ?? '',
    rights: before?.rights ?? '',
    report: before?.report ?? '',
    idea: before?.idea ?? '',
  };
  const [d, setForm] = useState(blank);
  const bind = (key: keyof typeof blank) => ({
    name: key,
    value: d[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...d, [key]: e.target.value }),
  });
  const fillSample = () => {
    const work = workOf(id, 0);
    setForm({
      ...d,
      one: 'DEMO-A · ' + work.span,
      two: 'DEMO-B · 00:11–00:40',
      note: work.action,
      rights: '示例 · 仅限本项目首发 30 天',
      report: '报告 DEMO-2027',
      idea: '让第一次来的游客亲自示范一个关键步骤',
    });
  };
  return (
    <Sheet
      title="达人工作台 · 自荐与补证"
      size="wide"
      foot={
        <>
          <Button icon={FileText} onClick={fillSample}>
            填入示例
          </Button>
          <Submit form="apply">提交审核</Submit>
        </>
      }
    >
      <div className="printhead">
        <small>达人绣　/　达人视角 · 仅本机模拟</small>
        <h2>{p.title}</h2>
        <p>{t.must}</p>
      </div>
      {before?.reason ? (
        <div className="warn">请补充 {before.reason}</div>
      ) : (
        ask && <div className="notice">补证要求　{ask.label}</div>
      )}
      <Form id="apply" onSubmit={() => submitApplication(form, { ...d, id })}>
        <Pick
          label="模拟身份 · 切换后重新填写"
          value={id}
          onChange={(e) =>
            openSheet({ kind: 'apply', id: Number(e.target.value), form: -1 })
          }
          options={creators.map((x) => [x.id, x.name])}
        />
        <div className="two">
          <Field
            label="单条报价（元）"
            type="number"
            min={1}
            max={9999999}
            {...bind('price')}
          />
          <Field label="可拍日期" type="date" {...bind('date')} />
        </div>
        <Field label="作品 A · 编号或链接及关键时间" {...bind('one')} />
        <Field label="作品 B · 可稍后补交" required={false} {...bind('two')} />
        <Area label="我在作品中做了什么" rows={2} {...bind('note')} />
        <Field label="可授权范围和期限" {...bind('rights')} />
        <Field
          label="补充数据或报告编号（可选）"
          required={false}
          {...bind('report')}
        />
        <Field label="我的创意（可选）" required={false} {...bind('idea')} />
        <Tick required>仅使用演示资料，同意进入本机模拟审核流程。</Tick>
      </Form>
    </Sheet>
  );
}
export const AppliedSheet = () => (
  <Sheet
    title="已提交审核"
    size="compact"
    foot={
      <>
        <Button onClick={closeSheet}>完成</Button>
        <Button
          icon={ArrowRight}
          kind="primary"
          onClick={() => openSheet({ kind: 'applications' })}
        >
          切回负责人审核
        </Button>
      </>
    }
  >
    <div className="notice">资料已存入当前项目，尚未对外发送。</div>
  </Sheet>
);

export function ApplicationsSheet() {
  const { forms } = project().studio;
  return (
    <Sheet
      title="自荐与补证审核"
      foot={
        <Button
          icon={UserPlus}
          kind="primary"
          onClick={() => openSheet({ kind: 'apply', id: 3, form: -1 })}
        >
          打开达人工作台
        </Button>
      }
    >
      <small>
        审核后可按自荐来源搜索。报价需商务确认。入围另需按任务核对动作和授权。
      </small>
      {forms.map((x, i) => (
        <div key={i} className="block">
          <div className="apart">
            <Person id={x.id} size={38} />
            <Badge tone={x.state === '待审核' ? 'amber' : 'gray'}>
              {x.state}
            </Badge>
          </div>
          <p>{x.note}</p>
          <small>
            作品 A　{x.one}
            <br />
            作品 B　{x.two || '缺失'}
            <br />
            报价 {money(x.price)}　·　档期 {x.date}　·　{x.rights}
            <br />
            数据　{x.report || '待补充'}　·　创意　{x.idea || '未提交'}
          </small>
          {x.reason && <p>{x.reason}</p>}
          <div className="actions">
            {x.state === '待审核' ? (
              <>
                <Button
                  icon={Check}
                  kind="primary"
                  disabled={!x.two}
                  onClick={() => approveApplication(i)}
                >
                  核实资料
                </Button>
                <Button
                  icon={ListPlus}
                  onClick={() =>
                    openSheet({ kind: 'rejectApplication', form: i })
                  }
                >
                  要求补交
                </Button>
              </>
            ) : x.state === '待补交' ? (
              <Button
                icon={UserRound}
                onClick={() => openSheet({ kind: 'apply', id: x.id, form: i })}
              >
                模拟达人补交
              </Button>
            ) : (
              <>
                <Button
                  icon={UserRound}
                  onClick={() =>
                    openSheet({ kind: 'profile', id: x.id, index: 0, tab: 0 })
                  }
                >
                  查看档案
                </Button>
                <Button
                  icon={MessagesSquare}
                  onClick={() => openSheet({ kind: 'deal', id: x.id })}
                >
                  跟进报价
                </Button>
              </>
            )}
          </div>
        </div>
      ))}
      {!forms.length && <Empty>暂无自荐，切换到达人视角可提交样例。</Empty>}
    </Sheet>
  );
}
export const RejectApplicationSheet = ({ form }: { form: number }) => (
  <Sheet
    title="要求补交"
    size="compact"
    foot={<Submit form="reject">记录补交要求</Submit>}
  >
    <Form id="reject" onSubmit={(v) => rejectApplication(form, v('reason'))}>
      <Area
        label="待补材料"
        name="reason"
        defaultValue={
          project().studio.forms[form]?.two
            ? '请补充授权范围证明。'
            : '请补交第二件独立原作及关键时间。'
        }
      />
    </Form>
  </Sheet>
);

/** 从达人擅长的动作反推选题。 */
export function ReverseSheet({ id }: { id: number }) {
  const p = project();
  const c = creator(id);
  const work = workOf(id, 0);
  const template = presets.findIndex((x) => c.skills.includes(x.codes[2]));
  const t = p.tasks.find((x) => c.skills.includes(x.codes[2]));
  const model = t ?? presets[template];
  return (
    <Sheet
      title="从达人能力反推创意"
      foot={
        <>
          <CloseButton />
          <Submit form="reverse">存入创意征集</Submit>
        </>
      }
    >
      <Person id={id} size={44} />
      <div className="notice">
        {c.reason}
        <br />
        参考原作 · {work.title} {work.span}
      </div>
      <Form
        id="reverse"
        onSubmit={(v) =>
          saveReversePitch(id, {
            title: v('title'),
            copy: v('copy'),
            preset: v('preset'),
          })
        }
      >
        <Field
          label="创意标题"
          name="title"
          defaultValue={
            (t?.place ?? p.city) + ' · ' + (model?.title ?? c.category)
          }
        />
        <Pick
          label="参考模板"
          name="preset"
          defaultValue={Math.max(0, template)}
          options={presets.map((x, k) => [k, x.title])}
        />
        <Area
          label="拍法草案 · 人工确认后再立项"
          name="copy"
          rows={4}
          defaultValue={`以「${work.title}」里的动作开场。${model?.must ?? c.reason} 最后让观众看到前后变化。`}
        />
      </Form>
    </Sheet>
  );
}
