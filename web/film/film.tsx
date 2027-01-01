import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  Check,
  FileText,
  Film as FilmIcon,
  LayoutDashboard,
  ListPlus,
  Pause,
  Play,
  Plus,
  Radar,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { creator, creators } from '../../src/domain/creators.ts';
import { evaluate, inPool, reviewKey } from '../../src/domain/eligibility.ts';
import {
  cueHint,
  cutsOf,
  hasStoryboard,
  parseCaptions,
  timecode,
} from '../../src/domain/film.ts';
import type { Job, Project, Task } from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  FileButton,
  Heading,
  IconButton,
  Still,
} from '../shared/elements.tsx';
import { Options } from '../shared/form.tsx';
import { readText } from '../shared/read-text.ts';
import {
  attachPlayer,
  importMovie,
  joinPool,
  LOCAL,
  markFrame,
  type Movie,
  movieFailed,
  movieLoaded,
  moviePlayed,
  openFilm,
  reelContext,
  removeMovie,
  reviewClip,
  seek,
  setCues,
  showCut,
  showPart,
  useMovie,
} from '../state/film.ts';
import { huntSimilar, openJob } from '../state/jobs.ts';
import { openTaskFor } from '../state/projects.ts';
import { chooseSeat, openVerify } from '../state/roster.ts';
import {
  go,
  openSheet,
  projectOf,
  type Reel,
  useStudio,
} from '../state/studio.ts';

function Sample({ reel }: { reel: Reel }) {
  const { id, part, pos } = reel;
  const [playing, setPlaying] = useState(false);
  const cuts = cutsOf(id, part);
  const split = hasStoryboard(id, part);
  const cut = cuts[pos] ?? cuts[0];
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (pos + 1 < cuts.length) showCut(pos + 1);
      if (pos + 2 >= cuts.length) setPlaying(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [playing, pos, cuts.length]);
  if (!cut) return null;
  const pick = (k: number) => {
    setPlaying(false);
    showCut(k);
  };
  const decide = () => {
    setPlaying(false);
    openSheet({ kind: 'clip' });
  };
  return (
    <div className="filmGrid">
      <section className="filmDesk">
        <div className="screen">
          <Still id={id} part={part} cut={pos} />
          <span className="demoClip">
            {split ? '演示分镜 · 模拟语义' : '示例作品 · 静帧'}
          </span>
          <div className="caption">{cut.caption}</div>
        </div>
        <div className="movieTools">
          {split ? (
            <IconButton
              icon={playing ? Pause : Play}
              label="播放或暂停分镜"
              onClick={() => {
                if (!playing && pos === cuts.length - 1) showCut(0);
                setPlaying(!playing);
              }}
            />
          ) : (
            <FilmIcon size={18} aria-hidden />
          )}
          <span>
            {timecode(cut.from)} / {timecode(cuts.at(-1)?.to ?? 0)}
          </span>
          <input
            aria-label="分镜位置"
            type="range"
            min={0}
            max={cuts.length - 1}
            value={pos}
            disabled={!split}
            onChange={(e) => pick(Number(e.target.value))}
          />
          <span>
            {pos + 1} / {cuts.length}
          </span>
          <Button icon={Check} className="fastCheck" onClick={decide}>
            复核此段
          </Button>
        </div>
        <div className="strip">
          {split ? (
            cuts.map((x, k) => (
              <button
                key={x.from}
                type="button"
                className={k === pos ? 'isCut' : ''}
                title={x.title}
                onClick={() => pick(k)}
              >
                <Still id={id} part={part} cut={k} />
                <span>{timecode(x.from)}</span>
              </button>
            ))
          ) : (
            <small>仅有作品关键帧，不能播放连续分镜。</small>
          )}
        </div>
        <div className="frameNote">
          <div className="apart">
            <h3>
              {cut.title} · {cut.action}
            </h3>
            <Badge tone="gray">{cut.mood}</Badge>
          </div>
          <p>{cut.why}</p>
        </div>
      </section>
      <section className="paperBox analysisPane">
        <div className="apart">
          <h2>镜头拆解</h2>
          <Badge tone="gray">{cuts.length} 段</Badge>
        </div>
        <small>
          {split
            ? '点击任一段查看对应画面和判断依据。'
            : '请结合第二件原作交叉核对。'}
        </small>
        <div className="timelineCuts">
          {cuts.map((x, k) => (
            <button
              key={x.from}
              type="button"
              className={k === pos ? 'activeCut' : ''}
              aria-pressed={k === pos}
              onClick={() => pick(k)}
            >
              <span>{timecode(x.from)}</span>
              <div>
                <div className="apart">
                  <b>{x.title}</b>
                  <Badge tone={x.evidence ? '' : 'gray'}>
                    {x.evidence ? '动作线索' : '证据不足'}
                  </Badge>
                </div>
                <small>{x.action}</small>
              </div>
            </button>
          ))}
        </div>
        <div className="insight">
          <b>
            <Sparkles size={16} aria-hidden /> 复核提示
          </b>
          <p>{creator(id).reason}</p>
        </div>
        <Button
          icon={ArrowLeftRight}
          kind="text"
          onClick={() => showPart(1 - part)}
        >
          核对另一件原作
        </Button>
      </section>
    </div>
  );
}

function Local({ movie, ability }: { movie: Movie; ability: string }) {
  const hints = movie.cues.map((c) => cueHint(c.text, ability));
  const subtitle = movie.cues.find(
    (c) => c.start <= movie.time && c.end > movie.time,
  );
  return (
    <div className="filmGrid">
      <section className="filmDesk localDesk">
        <video
          key={movie.url}
          ref={attachPlayer}
          src={movie.url}
          playsInline
          controls
          aria-label="本地视频播放器"
          onLoadedMetadata={(e) => movieLoaded(e.currentTarget)}
          onTimeUpdate={(e) => moviePlayed(e.currentTarget.currentTime)}
          onError={movieFailed}
        />
        <div className="movieTools">
          <span>{timecode(movie.time)}</span>
          <span className="spacer" />
          <Button icon={Bookmark} onClick={markFrame}>
            标记当前帧
          </Button>
          <Button icon={X} onClick={removeMovie}>
            移除视频
          </Button>
        </div>
        <div className="localStrip">
          {movie.frames.map((f, i) => (
            <button
              key={i}
              type="button"
              title={f.flag}
              onClick={() => seek(f.time)}
            >
              <img src={f.image} alt="关键帧" />
              <span>
                {timecode(f.time)} {f.flag}
              </span>
            </button>
          ))}
        </div>
        <div className="frameNote">
          <small>字幕 · 按时间定位</small>
          <p>
            {subtitle?.text ??
              (movie.cues.length
                ? '本段无字幕。'
                : '可导入同一视频的 SRT 字幕。')}
          </p>
        </div>
      </section>
      <div className="paperBox analysisPane">
        <h2>本地视频分析</h2>
        <b>{movie.name}</b>
        <small>{movie.size}</small>
        <p role="status">{movie.status}</p>
        <div className="actions">
          <FileButton
            accept=".srt,.vtt"
            icon={FileText}
            onFile={(f) =>
              void readText(f, (text) => setCues(parseCaptions(text)))
            }
          >
            导入 SRT / VTT
          </FileButton>
        </div>
        <div className="transcripts">
          {movie.cues.length > 0 && (
            <small>
              {movie.cues.length} 条字幕　·　{hints.filter(Boolean).length} 条「
              {term(ability)}」相关词句
            </small>
          )}
          {movie.cues.map((c, i) => (
            <button
              key={i}
              type="button"
              className={hints[i] ? 'cueHit' : ''}
              onClick={() => seek(c.start)}
            >
              <small>{timecode(c.start)}</small>
              <span>
                {hints[i] && <Badge>{hints[i]}</Badge>} {c.text}
              </span>
            </button>
          ))}
        </div>
        <div className="notice">
          浏览器按间隔抽帧，比较像素差异并标出疑似切镜。按当前任务标记字幕中的相关词句，需回看画面确认动作和说话人。视频和字幕仅在当前页面使用。
        </div>
      </div>
    </div>
  );
}

/** 当前片段之外，还差哪一步才能用这位达人。 */
function FollowUp({
  p,
  id,
  task,
  job,
}: {
  p: Project;
  id: number;
  task: Task;
  job: Job | undefined;
}) {
  const verdict = evaluate(p, task, id);
  if (job?.probe)
    return (
      <Button icon={Plus} onClick={() => openTaskFor(job.code)}>
        转为拍摄任务
      </Button>
    );
  if (!verdict.fit)
    return (
      <Button
        icon={Plus}
        onClick={() => openTaskFor(creator(id).skills[0] ?? '')}
      >
        新建对应任务
      </Button>
    );
  if (!inPool(p, id))
    return (
      <Button icon={UserPlus} onClick={() => joinPool(id)}>
        登记线索
      </Button>
    );
  if (!verdict.ok)
    return (
      <Button icon={ShieldCheck} onClick={() => openVerify(id)}>
        核验两件原作
      </Button>
    );
  if (job?.hits.includes(id))
    return (
      <Button icon={ArrowRight} kind="tint" onClick={() => openJob(job.id)}>
        去交付候选
      </Button>
    );
  return (
    <Button icon={UserPlus} kind="tint" onClick={() => chooseSeat(id)}>
      安排席位
    </Button>
  );
}

export function Film() {
  const s = useStudio();
  const movie = useMovie();
  const p = projectOf(s);
  const { reel, idx } = s;
  const { id, part } = reel;
  const { job, task } = reelContext();
  const local = part === LOCAL && movie;
  const verdict = evaluate(p, task, id);
  const proofs = p.studio.proofs.filter((x) => x.key === reviewKey(task, id));
  const usable = inPool(p, id) && verdict.ok;
  return (
    <>
      <Heading
        title="视频理解"
        note="逐段查看镜头、台词和动作。复核结果绑定当前达人及任务版本。"
      >
        {job ? (
          <Button icon={ArrowLeft} onClick={() => openJob(job.id)}>
            返回任务
          </Button>
        ) : (
          <Button icon={LayoutDashboard} onClick={() => go('hub')}>
            任务中心
          </Button>
        )}
        <FileButton accept="video/*" onFile={importMovie}>
          导入本地视频
        </FileButton>
      </Heading>
      <div className="filmTop">
        <div className="row">
          <select
            aria-label="当前达人"
            value={id}
            onChange={(e) => openFilm(Number(e.target.value))}
          >
            <Options
              options={creators.map((c) => [
                c.id,
                c.name + (inPool(p, c.id) ? '' : ' · 伙伴库'),
              ])}
            />
          </select>
          {job?.probe ? (
            <Badge>独立试搜 · {term(job.code)}</Badge>
          ) : (
            <select
              aria-label="关联任务"
              value={idx}
              onChange={(e) => openFilm(id, part, Number(e.target.value))}
            >
              <Options options={p.tasks.map((t, i) => [i, t.title])} />
            </select>
          )}
        </div>
        <div className="row">
          {job?.probe ? (
            <Button
              icon={Plus}
              kind="text"
              onClick={() => openTaskFor(job.code)}
            >
              转为拍摄任务
            </Button>
          ) : (
            <Button
              icon={UserRound}
              kind="text"
              onClick={() =>
                openSheet({ kind: 'profile', id, index: idx, tab: 0 })
              }
            >
              达人档案
            </Button>
          )}
          <Button icon={Radar} kind="text" onClick={() => huntSimilar(id)}>
            按此能力找人
          </Button>
        </div>
      </div>
      <div className="taskTabs movieTabs">
        {creator(id).works.map((w, i) => (
          <Button
            key={w.title}
            icon={FilmIcon}
            className={part === i ? 'sel' : ''}
            aria-pressed={part === i}
            onClick={() => showPart(i)}
          >
            作品 {i + 1}　{w.title}
          </Button>
        ))}
        {movie && (
          <Button
            icon={Upload}
            className={local ? 'sel' : ''}
            aria-pressed={!!local}
            onClick={() => showPart(LOCAL)}
          >
            本地素材
          </Button>
        )}
      </div>
      {local ? (
        <Local movie={movie} ability={task.codes[2]} />
      ) : (
        <Sample key={id + '-' + part} reel={reel} />
      )}
      <div className="paperBox inset proofBoard">
        <div className="apart">
          <h2>能力判定</h2>
          <Badge tone="gray">{term(task.codes[2])}</Badge>
        </div>
        <div className="verdict">
          <div>
            <small>需要看到</small>
            <p>{task.must}</p>
          </div>
          <div>
            <small>容易误判</small>
            <p>{task.no}</p>
          </div>
        </div>
        <div className={usable ? 'notice' : 'warn'}>
          {!verdict.fit
            ? `样片体现的是「${term(creator(id).skills[0] ?? '')}」。请切换到相关拍摄任务，或为此能力新增任务。`
            : !inPool(p, id)
              ? '来自伙伴库的线索，可先登记，再人工核实两个独立原作。'
              : verdict.ok
                ? '现有资料满足初选要求。仍需由你复核当前片段和原作。'
                : verdict.why + '。一段视频不能独立证明稳定能力。'}
        </div>
        <div className="actions">
          <Button icon={Check} kind="primary" onClick={() => reviewClip('yes')}>
            {local ? '记录支持证据' : '认可片段'}
          </Button>
          {!job?.probe && (
            <Button icon={ListPlus} onClick={() => reviewClip('need')}>
              要求补证
            </Button>
          )}
          <Button icon={X} kind="danger" onClick={() => reviewClip('no')}>
            否决片段
          </Button>
          <FollowUp p={p} id={id} task={task} job={job} />
        </div>
        {proofs.length > 0 && <h3>复核记录 · {proofs.length}</h3>}
        {proofs.map((v, i) => (
          <div key={i} className="proofLine">
            <Badge tone={v.state === '认可片段' ? '' : 'gray'}>{v.state}</Badge>
            <span>
              {v.note}
              <small>
                {v.source} · {v.range} · {v.at}
              </small>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
