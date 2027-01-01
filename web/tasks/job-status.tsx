import {
  findJob,
  jobLabels,
  type JobStatus,
  statusOf,
  taskIndexOf,
  unchecked,
} from '../../src/domain/jobs.ts';
import type { Job, Project } from '../../src/domain/project.ts';
import { Button, Stitches } from '../shared/elements.tsx';
import { openFilm } from '../state/film.ts';
import { openJob, toggleJob } from '../state/jobs.ts';
import { project } from '../state/studio.ts';

const tones: Record<JobStatus, '' | 'muted' | 'decide'> = {
  run: '',
  done: '',
  wait: 'decide',
  hold: 'muted',
  stop: 'muted',
  old: 'muted',
};
/** 五针进度加状态。 */
export function JobProgress({ p, job }: { p: Project; job: Job }) {
  const status = statusOf(p, job);
  return (
    <Stitches
      done={job.step + 1}
      total={5}
      tone={tones[status]}
      moving={status === 'run'}
    >
      {jobLabels[status]}
    </Stitches>
  );
}
export function watchJob(jobId: number, id: number): void {
  const job = findJob(project(), jobId);
  if (job) openFilm(id, 0, taskIndexOf(project(), job), jobId);
}
/** 这项寻人现在最该做的一件事。 */
export function JobAction({
  p,
  job,
  kind,
}: {
  p: Project;
  job: Job;
  kind?: 'primary';
}) {
  const status = statusOf(p, job);
  const next = unchecked(job);
  if (
    status === 'wait' &&
    next !== undefined &&
    (job.reason === 'review' || job.reason === 'extra')
  )
    return (
      <Button kind={kind} onClick={() => watchJob(job.id, next)}>
        复核视频
      </Button>
    );
  if (status === 'run' || status === 'hold')
    return (
      <Button kind={kind} onClick={() => toggleJob(job.id)}>
        {status === 'run' ? '暂停' : '继续执行'}
      </Button>
    );
  return (
    <Button kind={kind} onClick={() => openJob(job.id)}>
      {status === 'wait' ? '处理缺口' : '查看结果'}
    </Button>
  );
}
