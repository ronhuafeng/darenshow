import { useCallback, useEffect, useRef, useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { nameOf, workOf } from '../../src/domain/creators.ts';
import { inPool } from '../../src/domain/eligibility.ts';
import { cutsOf, hasStoryboard, timecode } from '../../src/domain/film.ts';
import { jobMessage, taskOf, unchecked } from '../../src/domain/jobs.ts';
import type { Job, Project } from '../../src/domain/project.ts';
import { EvidenceStrip } from '../film/evidence-strip.tsx';
import { Button, Criteria, Face, Person } from '../shared/elements.tsx';
import { Area, Form } from '../shared/form.tsx';
import { recordEvidence } from '../state/film.ts';
import { openJob } from '../state/jobs.ts';
import { openSheet } from '../state/studio.ts';
import { NextStep } from './job-sheet.tsx';

/** 正等人核对作品的候选，没有时返回 undefined。 */
export const reviewTarget = (job: Job): number | undefined =>
  job.reason === 'review' || job.reason === 'extra'
    ? unchecked(job)
    : undefined;

function ReviewClip({ p, job, id }: { p: Project; job: Job; id: number }) {
  const [pos, setPos] = useState(hasStoryboard(id, 0) ? 3 : 0);
  const [reason, setReason] = useState<'need' | 'no' | null>(null);
  const onPick = useCallback((k: number) => setPos(k), []);
  const task = taskOf(p, job);
  const cut = cutsOf(id, 0)[pos];
  if (!task || !cut) return null;
  const work = workOf(id, 0);
  const ability = term(task.codes[2]);
  const record = (verdict: 'yes' | 'need' | 'no', note: string) =>
    recordEvidence(id, job.id, verdict, {
      source: work.title,
      from: timecode(cut.from),
      to: timecode(cut.to),
      note,
    });
  return (
    <div className="decision">
      <EvidenceStrip id={id} pos={pos} onPick={onPick} />
      <div className="judge">
        <button
          type="button"
          className="plain"
          onClick={() =>
            openSheet({
              kind: 'profile',
              id,
              index: Math.max(0, p.tasks.indexOf(task)),
              tab: 0,
            })
          }
        >
          <Person
            id={id}
            size={48}
            note={`${work.title}，${timecode(cut.from)}–${timecode(cut.to)}`}
          />
        </button>
        <h2>
          {hasStoryboard(id, 0) ? cut.action : `「${work.title}」里的动作`}
          ，算不算「{ability}」？
        </h2>
        <p>{cut.why}</p>
        <Criteria task={task} />
        {reason ? (
          <Form
            key={reason}
            id="reason"
            onSubmit={(v) => record(reason, v('note'))}
          >
            <Area
              label={reason === 'need' ? '还需要对方补什么' : '为什么不算'}
              name="note"
              autoFocus
              defaultValue={
                reason === 'need'
                  ? '请补交另一条独立原作，需看到' + task.must
                  : task.no
              }
            />
            <div className="actions">
              <button type="submit" className="primary">
                {reason === 'need' ? '要求补证' : '否决片段'}
              </button>
              <Button onClick={() => setReason(null)}>取消</Button>
            </div>
          </Form>
        ) : (
          <div className="actions decide-row">
            <Button kind="primary" onClick={() => record('yes', cut.why)}>
              认可片段
            </Button>
            {!job.probe && (
              <Button onClick={() => setReason('need')}>要求补证</Button>
            )}
            <Button kind="danger" onClick={() => setReason('no')}>
              否决
            </Button>
          </div>
        )}
        <ul className="lineup">
          {job.hits.map((who) => (
            <li key={who}>
              <Face id={who} size={36} />
              <span>
                <b>{nameOf(who)}</b>
                <small>
                  {who === id
                    ? '正在看'
                    : (job.checked[who] ??
                      (inPool(p, who) ? '内部库' : '伙伴库线索'))}
                </small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** 任务中心最上面的一件事。看作品时直接判断，其余情况给出能往下走的一步。 */
export function Decision({ p, job }: { p: Project; job: Job }) {
  const id = reviewTarget(job);
  const section = useRef<HTMLDivElement>(null);
  const shown = useRef(id);
  // 决定之后换成下一位，焦点跟过去。
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    section.current?.focus({ preventScroll: true });
  }, [id]);
  return (
    <div ref={section} tabIndex={-1} className="quiet-focus">
      {id === undefined ? (
        <div className="stuck">
          <h2>{job.title}</h2>
          <p>{jobMessage(p, job)}</p>
          <div className="actions">
            <NextStep p={p} job={job} />
            <Button kind="text" onClick={() => openJob(job.id)}>
              任务详情
            </Button>
          </div>
        </div>
      ) : (
        <ReviewClip key={job.id + '-' + id} p={p} job={job} id={id} />
      )}
    </div>
  );
}
