import { ArrowRight, Pause, Play } from 'lucide-react';
import {
  findJob,
  jobLabels,
  statusOf,
  unchecked,
} from '../../src/domain/jobs.ts';
import type { Job, Project } from '../../src/domain/project.ts';
import { taskIndexOf } from '../../src/domain/jobs.ts';
import { Button } from '../shared/elements.tsx';
import { openFilm } from '../state/film.ts';
import { openJob, toggleJob } from '../state/jobs.ts';
import { project } from '../state/studio.ts';

export const JobChip = ({ p, job }: { p: Project; job: Job }) => (
  <span className={'statePill ' + statusOf(p, job)}>
    <i />
    {jobLabels[statusOf(p, job)]}
  </span>
);
export function watchJob(jobId: number, id: number): void {
  const job = findJob(project(), jobId);
  if (job) openFilm(id, 0, taskIndexOf(project(), job), jobId);
}
/** 这项寻人现在最该做的一件事。 */
export function JobAction({
  p,
  job,
  className = 'tint',
}: {
  p: Project;
  job: Job;
  className?: string;
}) {
  const status = statusOf(p, job);
  const next = unchecked(job);
  if (
    status === 'wait' &&
    next !== undefined &&
    (job.reason === 'review' || job.reason === 'extra')
  )
    return (
      <Button
        icon={Play}
        className={className}
        onClick={() => watchJob(job.id, next)}
      >
        复核视频
      </Button>
    );
  if (status === 'run' || status === 'hold')
    return (
      <Button
        icon={status === 'run' ? Pause : Play}
        className={className}
        onClick={() => toggleJob(job.id)}
      >
        {status === 'run' ? '暂停' : '继续执行'}
      </Button>
    );
  return (
    <Button
      icon={ArrowRight}
      className={className}
      onClick={() => openJob(job.id)}
    >
      {status === 'wait' ? '处理缺口' : '查看结果'}
    </Button>
  );
}
