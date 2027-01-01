import { Check, ListPlus, X } from 'lucide-react';
import { term } from '../../src/domain/catalog.ts';
import { nameOf, workOf } from '../../src/domain/creators.ts';
import { cutsOf, timecode } from '../../src/domain/film.ts';
import {
  Badge,
  Button,
  CloseButton,
  Person,
  Submit,
} from '../shared/elements.tsx';
import { Area, Field, Form } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { LOCAL, reelContext, reviewClip, saveEvidence } from '../state/film.ts';
import { type ClipVerdict, getState, project } from '../state/studio.ts';

export function ClipSheet() {
  const { id, part, pos } = getState().reel;
  const { job, task } = reelContext();
  const cut = cutsOf(id, part)[pos];
  if (!cut) return null;
  return (
    <Sheet
      title="复核此段"
      size="compact"
      foot={
        <>
          <Button icon={X} kind="danger" onClick={() => reviewClip('no')}>
            否决片段
          </Button>
          {!job?.probe && (
            <Button icon={ListPlus} onClick={() => reviewClip('need')}>
              要求补证
            </Button>
          )}
          <Button icon={Check} kind="primary" onClick={() => reviewClip('yes')}>
            认可片段
          </Button>
        </>
      }
    >
      <small>
        {nameOf(id)}　·　{timecode(cut.from)}–{timecode(cut.to)}
      </small>
      <h3>
        {cut.title} · {cut.action}
      </h3>
      <div className="notice">{cut.why}</div>
      <p>需要看到　{task.must}</p>
      <p>排除反例　{task.no}</p>
    </Sheet>
  );
}

const titles = { yes: '认可片段', need: '要求补证', no: '否决片段' };
export function ClipReviewSheet({
  verdict,
  from,
  to,
}: {
  verdict: ClipVerdict;
  from: string;
  to: string;
}) {
  const { id, part, pos } = getState().reel;
  const { task } = reelContext();
  const local = part === LOCAL;
  const note =
    verdict === 'need'
      ? '请补交另一条独立原作，需看到' + task.must
      : verdict === 'no'
        ? task.no
        : local
          ? ''
          : cutsOf(id, part)[pos]?.why;
  return (
    <Sheet
      title={titles[verdict]}
      size="compact"
      foot={
        <>
          <CloseButton />
          <Submit form="evidence">保存复核</Submit>
        </>
      }
    >
      <div className="apart">
        <Person id={id} size={40} />
        <Badge>{term(task.codes[2])}</Badge>
      </div>
      <Form
        id="evidence"
        onSubmit={(v) =>
          saveEvidence(verdict, {
            source: v('source'),
            from: v('from'),
            to: v('to'),
            note: v('note'),
          })
        }
      >
        <Field
          label="作品标识 · 保存在本机"
          name="source"
          defaultValue={
            local
              ? '本地素材 ' + (project().studio.proofs.length + 1)
              : workOf(id, part).title
          }
        />
        <div className="two">
          <Field label="开始（分:秒）" name="from" defaultValue={from} />
          <Field label="结束（分:秒）" name="to" defaultValue={to} />
        </div>
        <Area
          label={
            verdict === 'yes' ? '谁做了什么，如何证明能力' : '原因与待确认事项'
          }
          name="note"
          rows={4}
          defaultValue={note}
        />
        <div className={verdict === 'yes' ? 'notice' : 'warn'}>
          {task.probeMode
            ? '仅记录该次探索的观察意见，不改正式任务。'
            : verdict === 'yes'
              ? '记录片段证据。只有已满足两条原作及其他要求的候选可标为通过。'
              : '本题将标为待补证，暂时无法交付该达人。已选席位会保留并提示风险。'}
          {local && '仅保存手填说明和时间，不保存视频。'}
        </div>
      </Form>
    </Sheet>
  );
}
