import {
  ArrowLeftRight,
  Check,
  ListChecks,
  PencilLine,
  Presentation,
  Printer,
  Radar,
  UserRound,
} from 'lucide-react';
import { creator, nameOf } from '../../src/domain/creators.ts';
import { reviewKey } from '../../src/domain/eligibility.ts';
import {
  Badge,
  Button,
  CloseButton,
  Person,
  Still,
  Submit,
} from '../shared/elements.tsx';
import { Area, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { resolveComment, saveFeedback } from '../state/collab.ts';
import { openVerify } from '../state/roster.ts';
import { go, openSheet, project } from '../state/studio.ts';

const verdicts = [
  { name: '认可', icon: Check, kind: 'primary' },
  { name: '换人', icon: ArrowLeftRight, kind: undefined },
  { name: '调整拍法', icon: PencilLine, kind: undefined },
] as const;

/** 客户看不到报价、预算、评分和内部复核记录。 */
export function ClientSheet() {
  const p = project();
  const settled = p.stage === 'approved' || p.stage === 'done';
  return (
    <Sheet
      title="客户评审 · 本地预览"
      size="wide"
      foot={
        <>
          <CloseButton>退出客户视角</CloseButton>
          <Button icon={Printer} onClick={() => window.print()}>
            打印当前页
          </Button>
        </>
      }
    >
      <div className="printhead">
        <small>达人绣　/　客户视角　·　{settled ? '确认版' : '讨论稿'}</small>
        <h1>{p.title}</h1>
        <p>
          {p.goal}　·　{p.people}　·　{p.date} 首发
        </p>
      </div>
      <p>逐条查看候选与拍法。反馈将交给项目负责人，不会自动换人。</p>
      {p.tasks.map((t, i) => {
        const said = p.studio.comments.find(
          (x) => x.key === reviewKey(t, t.lead),
        );
        return (
          <article key={t.uid} className="block">
            <div className="apart">
              <h2>{t.title}</h2>
              <Badge tone="gray">{t.kind}</Badge>
            </div>
            <p>{t.must}</p>
            {t.lead === null ? (
              <small>正在寻找合适的人选。</small>
            ) : (
              <>
                <div className="clientCard">
                  <div>
                    <Still id={t.lead} />
                  </div>
                  <div>
                    <Person id={t.lead} />
                    <p>
                      {creator(t.lead).skills[0] === t.codes[2]
                        ? creator(t.lead).reason
                        : '已提交相关作品，供本题复核。'}
                    </p>
                    <small>备选　{nameOf(t.alt)}</small>
                  </div>
                </div>
                {said && (
                  <div className="notice">
                    已反馈　{said.verdict} · {said.note}
                  </div>
                )}
                <div className="actions">
                  {verdicts.map(({ name, icon, kind }) => (
                    <Button
                      key={name}
                      icon={icon}
                      kind={kind}
                      onClick={() =>
                        openSheet({ kind: 'feedback', task: i, verdict: name })
                      }
                    >
                      {name}
                    </Button>
                  ))}
                </div>
              </>
            )}
          </article>
        );
      })}
      <small>私有原型，仅演示评审流程。反馈不具备签约或审批效力。</small>
    </Sheet>
  );
}

export function FeedbackSheet({
  task,
  verdict,
}: {
  task: number;
  verdict: string;
}) {
  const t = project().tasks[task];
  if (!t) return null;
  return (
    <Sheet
      title="客户反馈"
      size="compact"
      foot={
        <>
          <Button onClick={() => openSheet({ kind: 'client' })}>返回</Button>
          <Submit form="feedback">提交本地反馈</Submit>
        </>
      }
    >
      <h3>
        {t.title}　·　{nameOf(t.lead)}
      </h3>
      <Form
        id="feedback"
        onSubmit={(v) => saveFeedback(task, v('verdict'), v('note'))}
      >
        <Pick
          label="建议"
          name="verdict"
          defaultValue={verdict}
          options={verdicts.map((x) => x.name)}
        />
        <Area
          label="具体意见"
          name="note"
          rows={4}
          defaultValue={verdict === '认可' ? '认可本条人选与拍法。' : ''}
        />
      </Form>
    </Sheet>
  );
}

export function InboxSheet() {
  const p = project();
  const { forms, comments } = p.studio;
  return (
    <Sheet
      title="协作收件箱"
      foot={
        <Button
          icon={Presentation}
          onClick={() => openSheet({ kind: 'client' })}
        >
          预览客户评审
        </Button>
      }
    >
      <div className="apart">
        <h3>达人自荐</h3>
        <Button
          icon={ListChecks}
          kind="tint"
          onClick={() => openSheet({ kind: 'applications' })}
        >
          {forms.filter((x) => x.state === '待审核').length} 份待审核
        </Button>
      </div>
      <h3>补证清单</h3>
      {p.asks.map((a) => (
        <div key={a.uid + '-' + a.id} className="block">
          <p>{a.label}</p>
          <div className="row">
            <Button
              icon={UserRound}
              onClick={() => openSheet({ kind: 'apply', id: a.id, form: -1 })}
            >
              预览补交
            </Button>
            <Button
              icon={Check}
              kind="tint"
              onClick={() => openVerify(a.id, a.uid)}
            >
              人工复核
            </Button>
          </div>
        </div>
      ))}
      {!p.asks.length && <small>暂无补证项。</small>}
      <h3>客户意见</h3>
      {comments.map((x, i) => (
        <div key={i} className="block">
          <div className="apart">
            <b>
              {nameOf(x.id)} · {x.verdict}
            </b>
            <Badge tone="gray">{x.resolved ? '已处理' : '待处理'}</Badge>
          </div>
          <p>{x.note}</p>
          <small>
            {x.title} · v{x.v} · {x.at}
          </small>
          {!x.resolved && (
            <div className="actions">
              {x.verdict === '换人' &&
                p.tasks.some((t) => reviewKey(t, t.lead) === x.key) && (
                  <Button
                    icon={Radar}
                    kind="tint"
                    onClick={() =>
                      openSheet({
                        kind: 'plans',
                        strategy: 0,
                        cap: 0,
                        omit: x.id,
                      })
                    }
                  >
                    推演替补
                  </Button>
                )}
              <Button icon={Check} onClick={() => resolveComment(i)}>
                标记已处理
              </Button>
            </div>
          )}
        </div>
      ))}
      {!comments.length && <small>暂无客户意见。</small>}
    </Sheet>
  );
}

export function RolesSheet() {
  const roles: [string, string, () => void][] = [
    ['项目负责人', '发现、复核、审批与跟进', () => go('hub')],
    [
      '达人工作台',
      '提交作品、报价、档期和创意',
      () => openSheet({ kind: 'apply', id: 3, form: -1 }),
    ],
    [
      '客户评审',
      '逐人反馈，确认或建议换人',
      () => openSheet({ kind: 'client' }),
    ],
  ];
  return (
    <Sheet
      title="切换视角"
      size="compact"
      foot={<CloseButton>关闭</CloseButton>}
    >
      <small>
        三种本机预览共用同一个示例项目。不会创建外部账号或发送链接。
      </small>
      {roles.map(([name, note, run]) => (
        <button key={name} type="button" className="choice" onClick={run}>
          <b>{name}</b>
          <span>{note}</span>
        </button>
      ))}
    </Sheet>
  );
}
