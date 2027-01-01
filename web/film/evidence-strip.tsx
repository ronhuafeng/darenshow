import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cutsOf, hasStoryboard, timecode } from '../../src/domain/film.ts';
import { Still } from '../shared/elements.tsx';

/** 大图是当前一段，下面按时间排开全部分镜，虚线标出动作线索。 */
export function EvidenceStrip({
  id,
  part = 0,
  pos,
  onPick,
}: {
  id: number;
  part?: number;
  pos: number;
  onPick: (pos: number) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const cuts = cutsOf(id, part);
  const split = hasStoryboard(id, part);
  const cut = cuts[pos] ?? cuts[0];
  const last = cuts.length - 1;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      onPick(pos + 1);
      if (pos + 1 >= last) setPlaying(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [playing, pos, last, onPick]);
  if (!cut) return null;
  return (
    <div className="evidence">
      <div className="stage">
        <Still id={id} part={part} cut={pos} />
        {split && (
          <button
            type="button"
            className="play"
            aria-label={playing ? '暂停分镜' : '播放分镜'}
            onClick={() => {
              if (!playing && pos === last) onPick(0);
              setPlaying(!playing);
            }}
          >
            {playing ? (
              <Pause size={20} fill="currentColor" aria-hidden />
            ) : (
              <Play size={20} fill="currentColor" aria-hidden />
            )}
          </button>
        )}
        {split && <span className="spoken">「{cut.caption}」</span>}
      </div>
      {split ? (
        <>
          <div className="cuts">
            {cuts.map((x, k) => (
              <button
                key={x.from}
                type="button"
                className={x.evidence ? 'clue' : ''}
                aria-pressed={k === pos}
                aria-label={timecode(x.from) + ' ' + x.title}
                onClick={() => {
                  setPlaying(false);
                  onPick(k);
                }}
              >
                <Still id={id} part={part} cut={k} />
                <span>
                  {timecode(x.from)} <span className="wide">{x.title}</span>
                </span>
              </button>
            ))}
          </div>
          <small>蓝色虚线标出的是动作线索，其余只交代情境。</small>
        </>
      ) : (
        <small>仅有关键帧，没有连续分镜。</small>
      )}
    </div>
  );
}
