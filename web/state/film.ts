import { nameOf } from '../../src/domain/creators.ts';
import { evaluate, inPool, reviewKey } from '../../src/domain/eligibility.ts';
import {
  type Cue,
  cutsOf,
  frameDelta,
  hasStoryboard,
  isTimecode,
  seconds,
  timecode,
} from '../../src/domain/film.ts';
import { stamp } from '../../src/domain/format.ts';
import { findJob, logJob, statusOf, taskOf } from '../../src/domain/jobs.ts';
import { type Job, remember, type Task } from '../../src/domain/project.ts';
import { useSyncExternalStore } from 'react';
import { openJob } from './jobs.ts';
import {
  type ClipVerdict,
  commit,
  currentTask,
  getState,
  go,
  openSheet,
  project,
  say,
  update,
} from './studio.ts';

export const LOCAL = 2;

/** 只在当前页面使用的本地视频，不进项目也不保存。 */
export interface Movie {
  name: string;
  url: string;
  time: number;
  duration: number;
  size: string;
  status: string;
  frames: { image: string; time: number; flag: string }[];
  cues: Cue[];
}
let movie: Movie | null = null;
let player: HTMLVideoElement | null = null;
const watchers = new Set<() => void>();
function setMovie(next: Movie | null): void {
  movie = next;
  for (const watcher of watchers) watcher();
}
export const useMovie = (): Movie | null =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => void watchers.delete(w);
    },
    () => movie,
  );
const patchMovie = (url: string, patch: Partial<Movie>): void => {
  if (movie?.url === url) setMovie({ ...movie, ...patch });
};
export const attachPlayer = (el: HTMLVideoElement | null): void => {
  player = el;
};
export const seek = (time: number): void => {
  if (player) player.currentTime = time;
};

/** 复核针对的任务：独立试搜用它自己的任务。 */
export function reelContext(): { job: Job | undefined; task: Task } {
  const job = findJob(project(), getState().reel.job);
  return { job, task: job?.probe ?? currentTask() };
}

export function openFilm(
  id: number,
  part = 0,
  idx = getState().idx,
  job = 0,
): void {
  const shown = part === LOCAL && !movie ? 0 : part;
  go('film', idx < 0 ? getState().idx : idx);
  update({
    reel: { id, part: shown, pos: hasStoryboard(id, shown) ? 3 : 0, job },
  });
}
export const showPart = (part: number): void => {
  const { reel, idx } = getState();
  openFilm(reel.id, part, idx, reel.job);
};
export const showCut = (pos: number): void =>
  update({ reel: { ...getState().reel, pos } });

export function joinPool(id: number): void {
  commit('线索已登记，待补证。', (p) => {
    if (!inPool(p, id)) p.studio.joined.push(id);
  });
}

/** 从当前分镜或播放位置开始一条复核。 */
export function reviewClip(verdict: ClipVerdict): void {
  const { id, part, pos } = getState().reel;
  let from: number;
  let to: number;
  if (part === LOCAL) {
    if (!player) return;
    player.pause();
    from = player.currentTime;
    to = Math.ceil(Math.min(player.duration || from, from + 5));
  } else {
    const cut = cutsOf(id, part)[pos];
    from = cut?.from ?? 0;
    to = cut?.to ?? 0;
  }
  openSheet({
    kind: 'clipReview',
    verdict,
    from: timecode(from),
    to: timecode(to),
  });
}

export interface Evidence {
  source: string;
  from: string;
  to: string;
  note: string;
}
/** 视频理解页的复核：校验填写的时间，再记录。 */
export function saveEvidence(verdict: ClipVerdict, d: Evidence): void {
  const { id, part, job } = getState().reel;
  if (
    !isTimecode(d.from) ||
    !isTimecode(d.to) ||
    seconds(d.to) <= seconds(d.from)
  )
    return say('请按分:秒填写有效的起止时间。');
  if (part !== LOCAL && seconds(d.to) > (cutsOf(id, part).at(-1)?.to ?? 0))
    return say('请在当前作品的时间范围内标记。');
  if (part === LOCAL && seconds(d.to) > Math.ceil(movie?.duration ?? 0))
    return say('结束时间超出视频时长。');
  recordEvidence(id, job, verdict, d);
  if (findJob(project(), job)?.status === 'wait') openJob(job);
}

/** 记下对一段作品的判断，并更新它所属的寻人任务。 */
export function recordEvidence(
  id: number,
  jobId: number,
  verdict: ClipVerdict,
  d: Evidence,
): void {
  const job = findJob(project(), jobId);
  const t = (job && taskOf(project(), job)) ?? currentTask();
  const key = reviewKey(t, id);
  const range = d.from + '–' + d.to;
  const state = { yes: '认可片段', need: '需要补证', no: '已否决' }[verdict];
  const probing = !!job?.probe;
  commit(nameOf(id) + ' · ' + state + '，记录已写入档案。', (p) => {
    const s = p.studio;
    s.proofs.unshift({
      key,
      id,
      state,
      note: d.note,
      range,
      source: d.source,
      at: stamp(),
    });
    remember(
      p,
      '视频复核',
      nameOf(id) + ' · ' + state,
      d.source + ' ' + range + '　' + d.note,
      id,
      t.codes[2],
    );
    if (verdict !== 'yes' && !probing) {
      s.blocks[key] = d.note;
      if (!p.asks.some((a) => a.uid === t.uid && a.id === id))
        p.asks.push({
          id,
          uid: t.uid,
          label: nameOf(id) + ' · ' + d.note,
        });
    }
    const j = findJob(p, jobId);
    const jobTask = j && taskOf(p, j);
    if (
      !j ||
      !jobTask ||
      reviewKey(jobTask, id) !== key ||
      !j.hits.includes(id) ||
      !['wait', 'done'].includes(statusOf(p, j))
    )
      return;
    const ok =
      verdict === 'yes' && evaluate(p, jobTask, id).ok && inPool(p, id);
    const mark =
      probing && verdict === 'yes'
        ? '已记录'
        : ok
          ? '已通过'
          : verdict === 'no'
            ? '已否决'
            : '待补证';
    j.checked[id] = mark;
    logJob(j, nameOf(id) + ' · ' + range + ' · ' + mark + ' · ' + d.note);
    if (!ok || j.status !== 'done') {
      j.step = 3;
      j.status = 'wait';
      j.reason = ok || probing ? 'review' : 'extra';
    }
  });
}

function grabFrame(v: HTMLVideoElement): {
  image: string;
  pixels: Uint8ClampedArray;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 108;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('无法读取画面');
  const scale = Math.min(192 / v.videoWidth, 108 / v.videoHeight);
  const w = scale * v.videoWidth;
  const h = scale * v.videoHeight;
  g.drawImage(v, (192 - w) / 2, (108 - h) / 2, w, h);
  return {
    image: canvas.toDataURL('image/jpeg', 0.72),
    pixels: g.getImageData(0, 0, 192, 108).data,
  };
}
/** 像素差超过这个值时标为疑似切镜。 */
const CUT_DELTA = 37;

/** 用另一个播放器按间隔抽帧，不影响正在看的画面。 */
function sampleFrames(url: string, duration: number): void {
  const reader = document.createElement('video');
  reader.muted = true;
  reader.playsInline = true;
  reader.preload = 'auto';
  const count = Math.max(2, Math.min(24, Math.ceil(duration / 2)));
  const frames: Movie['frames'] = [];
  let previous: Uint8ClampedArray | undefined;
  const failed = () =>
    patchMovie(url, {
      status: '无法自动抽帧，请播放视频后手动标记。',
    });
  reader.onerror = failed;
  reader.onloadedmetadata = () => {
    reader.currentTime = Math.min(0.04, duration / 4);
  };
  reader.onseeked = () => {
    if (movie?.url !== url) return;
    try {
      const { image, pixels } = grabFrame(reader);
      const jumped = previous && frameDelta(previous, pixels) > CUT_DELTA;
      previous = pixels;
      const frame = {
        image,
        time: reader.currentTime,
        flag: jumped ? '疑似切镜' : '',
      };
      frames.push(frame);
      patchMovie(url, {
        frames: [...movie.frames, frame],
        status:
          frames.length < count
            ? '抽帧 ' + frames.length + ' / ' + count
            : '已抽取 ' +
              count +
              ' 帧，发现 ' +
              frames.filter((x) => x.flag).length +
              ' 处画面变化。',
      });
      if (frames.length < count)
        reader.currentTime = (frames.length * duration) / count;
    } catch {
      failed();
    }
  };
  reader.src = url;
}

export function disposeMovie(): void {
  if (movie) URL.revokeObjectURL(movie.url);
  setMovie(null);
}
export function importMovie(file: File): void {
  disposeMovie();
  setMovie({
    name: file.name,
    url: URL.createObjectURL(file),
    time: 0,
    duration: 0,
    size: '正在读取媒体信息…',
    status: '正在分析…',
    frames: [],
    cues: [],
  });
  showPart(LOCAL);
}
export function removeMovie(): void {
  disposeMovie();
  showPart(0);
}
export function movieLoaded(v: HTMLVideoElement): void {
  if (!movie) return;
  const { url, duration: known, time } = movie;
  patchMovie(url, {
    duration: v.duration,
    size:
      v.videoWidth +
      ' × ' +
      v.videoHeight +
      '　·　' +
      timecode(v.duration) +
      '　·　仅本机读取',
  });
  if (time) v.currentTime = time;
  if (!known && Number.isFinite(v.duration) && v.duration > 0)
    sampleFrames(url, v.duration);
}
export const moviePlayed = (time: number): void => {
  if (movie) patchMovie(movie.url, { time });
};
export const movieFailed = (): void => {
  if (movie)
    patchMovie(movie.url, {
      size: '浏览器无法播放此文件，请尝试其他视频格式。',
    });
};
export function markFrame(): void {
  if (!movie || !player || player.readyState < 2)
    return say('请先播放一段视频。');
  try {
    const { image } = grabFrame(player);
    const time = player.currentTime;
    patchMovie(movie.url, {
      frames: [{ image, time, flag: '标记' }, ...movie.frames],
    });
    say('已标记 ' + timecode(time));
  } catch {
    say('此视频暂时无法抽帧。');
  }
}
export function setCues(cues: Cue[]): void {
  if (movie) patchMovie(movie.url, { cues });
  say(
    cues.length
      ? '已匹配 ' + cues.length + ' 条字幕。'
      : '没有识别到字幕时间码。',
  );
}
