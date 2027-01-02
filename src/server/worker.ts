import { randomUUID } from 'node:crypto';
import { ASSISTANT } from '../domain/format.ts';
import { advanceJob, findJob, logJob, statusOf } from '../domain/jobs.ts';
import { record } from '../domain/project.ts';
import type { Db } from './db.ts';
import { load, store } from './projects.ts';

const LEASE = '30 seconds';
/** 同一步连续失败这么多次就停下来等人。 */
const MAX_ATTEMPTS = 5;

interface Claim {
  project: number;
  job: number;
  attempts: number;
}
/** 领取一项到点且没人在做的寻人。多个进程同时领取也不会重复。 */
const claim = async (db: Db, worker: string): Promise<Claim | undefined> =>
  (
    await db.query<Claim>(
      `update job_runs set worker = $1, attempts = attempts + 1,
         lease_until = now() + interval '${LEASE}'
       where (project, job) in (
         select project, job from job_runs
         where next_at <= now() and (lease_until is null or lease_until < now())
         order by next_at limit 1 for update skip locked)
       returning project, job, attempts`,
      [worker],
    )
  )[0];

/**
 * 推进一步。读取、计费和写回在同一个事务里，中断则整步没发生，
 * 所以重做不会重复计费。
 */
const step = (
  db: Db,
  worker: string,
  { project: id, job: jobId, attempts }: Claim,
  delay: number,
): Promise<void> =>
  db.tx(async (query) => {
    const { project, version } = await load(query, id, true);
    const [mine] = await query(
      `select 1 from job_runs where project = $1 and job = $2 and worker = $3`,
      [id, jobId, worker],
    );
    const job = findJob(project, jobId);
    // 等锁时任务可能已被暂停、撤销，或租约到期后由别人接手。
    if (!mine) return;
    if (!job || statusOf(project, job) !== 'run') {
      await query('delete from job_runs where project = $1 and job = $2', [
        id,
        jobId,
      ]);
      return;
    }
    if (attempts > MAX_ATTEMPTS) {
      job.status = 'hold';
      logJob(job, '连续执行失败，已暂停，请稍后继续。');
    } else advanceJob(project, job);
    const message = job.title + ' · ' + job.log.at(-1);
    record(project, message, ASSISTANT);
    await store(query, id, version, project, {
      member: null,
      actor: ASSISTANT,
      via: 'worker',
      operation: 'advance_hunt',
      message,
      before: null,
      jobs: [jobId],
    });
    await query(
      `update job_runs set worker = null, lease_until = null, attempts = 0,
         next_at = now() + make_interval(secs => $3) where project = $1 and job = $2`,
      [id, jobId, delay / 1000],
    );
  });

export interface Worker {
  /** 做一步，没有可做的返回 false。 */
  once: () => Promise<boolean>;
  stop: () => Promise<void>;
}
/** delay 是同一项寻人两步之间的间隔。 */
export function startWorker(
  db: Db,
  {
    delay = 1900,
    idle = 500,
    auto = true,
    onError = () => undefined,
  }: {
    delay?: number;
    idle?: number;
    auto?: boolean;
    onError?: (e: unknown) => void;
  } = {},
): Worker {
  const worker = randomUUID();
  let stopped = false;
  const once = async () => {
    const claimed = await claim(db, worker);
    if (!claimed) return false;
    try {
      await step(db, worker, claimed, delay);
    } catch (e) {
      onError(e);
      await db.query(
        `update job_runs set worker = null, lease_until = null,
           next_at = now() + make_interval(secs => least(60, 2 ^ attempts))
         where project = $1 and job = $2 and worker = $3`,
        [claimed.project, claimed.job, worker],
      );
    }
    return true;
  };
  const loop = (async () => {
    while (auto && !stopped) {
      const worked = await once().catch((e: unknown) => {
        onError(e);
        return false;
      });
      if (!worked) await new Promise((r) => setTimeout(r, idle));
    }
  })();
  return {
    once,
    stop: async () => {
      stopped = true;
      await loop;
    },
  };
}
