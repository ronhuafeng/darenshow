import type { LucideIcon } from 'lucide-react';
import { ScanSearch, Upload, X } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { creator, nameOf } from '../../src/domain/creators.ts';
import type { Verdict } from '../../src/domain/eligibility.ts';
import { hasStoryboard } from '../../src/domain/film.ts';
import { closeSheet, openSheet } from '../state/studio.ts';

type ButtonKind =
  'primary' | 'tint' | 'soft' | 'subtle' | 'text' | 'danger' | 'plain';

export function Button({
  icon: Icon,
  kind,
  className = '',
  children,
  ...rest
}: {
  icon?: LucideIcon;
  kind?: ButtonKind;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={[kind, className].filter(Boolean).join(' ')}
      {...rest}
    >
      {Icon && <Icon size={17} aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({
  icon: Icon,
  label,
  className = '',
  ...rest
}: {
  icon: LucideIcon;
  label: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={'ib ' + className}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
export const CloseButton = ({
  children = '取消',
}: {
  children?: ReactNode;
}) => <Button onClick={closeSheet}>{children}</Button>;
/** 提交弹窗正文里的表单。 */
export const Submit = ({
  form,
  children,
}: {
  form: string;
  children: ReactNode;
}) => (
  <button type="submit" form={form} className="primary">
    {children}
  </button>
);

export const Badge = ({
  tone = '',
  children,
}: {
  tone?: '' | 'gray' | 'blue' | 'amber' | 'red';
  children: ReactNode;
}) => <span className={'badge ' + tone}>{children}</span>;

export const Empty = ({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) => (
  <div className="empty">
    <ScanSearch size={28} aria-hidden />
    <p>{children}</p>
    {action}
  </div>
);

export const Heading = ({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="heading">
    <div>
      <h1>{title}</h1>
      {note && <p>{note}</p>}
    </div>
    <div className="actions">{children}</div>
  </div>
);

/** 横向的一组切换，当前项由 aria-pressed 标明。 */
export function Tabs<T extends string | number>({
  items,
  value,
  onPick,
  className = 'taskTabs',
}: {
  items: readonly (readonly [T, ReactNode])[];
  value: T;
  onPick: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      {items.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={key === value ? 'sel' : ''}
          aria-pressed={key === value}
          onClick={() => onPick(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export const Meter = ({ value, max = 1 }: { value: number; max?: number }) => (
  <span className="jMeter">
    <i
      style={{ width: Math.min(100, (value / Math.max(1, max)) * 100) + '%' }}
    />
  </span>
);
export const Track = ({ share, over }: { share: number; over?: boolean }) => (
  <div className={over ? 'track over' : 'track'}>
    <i style={{ width: Math.min(100, share * 100) + '%' }} />
  </div>
);
export const Facts = ({
  items,
}: {
  items: readonly (readonly [string, ReactNode])[];
}) => (
  <div className="facts">
    {items.map(([label, value]) => (
      <span key={label}>
        <small>{label}</small>
        <b>{value}</b>
      </span>
    ))}
  </div>
);

export function Face({ id, size = 42 }: { id: number; size?: number }) {
  const { face, name } = creator(id);
  const style = { '--s': size + 'px' };
  return face === null ? (
    <span className={'face guest g' + id} style={style} aria-hidden>
      {name[0]}
    </span>
  ) : (
    <span
      className="face"
      aria-hidden
      style={{
        ...style,
        backgroundPosition: `${((face % 4) * 100) / 3}% ${Math.floor(face / 4) * 50}%`,
      }}
    />
  );
}
export const Person = ({ id, size = 41 }: { id: number; size?: number }) => (
  <span className="person">
    <Face id={id} size={size} />
    <span>
      <b>{nameOf(id)}</b>
      <small>
        {creator(id).city} · {creator(id).fans}万粉丝
      </small>
    </span>
  </span>
);

/** 模拟作品的一帧。 */
export const Shot = ({
  frame,
  label = '模拟作品画面',
}: {
  frame: number;
  label?: string;
}) => (
  <span className="shot" role="img" aria-label={label}>
    <span
      className={frame < 12 ? 'frames' : 'extra'}
      style={{
        backgroundPosition: `${(frame % 3) * 50}% ${(Math.floor((frame % 12) / 3) * 100) / 3}%`,
      }}
    />
  </span>
);
/** 有分镜的样片显示指定分镜，其余显示作品关键帧。 */
export function Still({
  id,
  part = 0,
  cut = 3,
}: {
  id: number;
  part?: number;
  cut?: number;
}) {
  if (!hasStoryboard(id, part)) {
    const { works } = creator(id);
    const work = works[part] ?? works[0];
    return <Shot frame={work?.frame ?? 0} label={work?.title} />;
  }
  return (
    <span
      className={'stillTile ' + (id === 12 ? 'interview' : 'lesson')}
      style={{
        backgroundPosition: `${(cut % 3) * 50}% ${Math.floor(cut / 3) * 100}%`,
      }}
    />
  );
}

const standings = {
  ok: '',
  out: '已排除',
  pause: '待确认',
  ban: '已否决',
  need: '待补证',
};
export const Score = ({ verdict: v }: { verdict: Verdict }) =>
  v.ok ? (
    <span className="score">
      {v.value.toFixed(1)}
      <small> 匹配分</small>
    </span>
  ) : (
    <Badge tone={v.status === 'need' ? 'amber' : 'red'}>
      {standings[v.status]}
    </Badge>
  );

export const TermButton = ({ code }: { code: string }) => (
  <button
    type="button"
    className="tag"
    onClick={() => openSheet({ kind: 'term', code })}
  >
    {term(code)}
  </button>
);
export const Codes = ({ codes }: { codes: readonly string[] }) => (
  <div className="codes">
    {codes.map((code) => (
      <button
        key={code}
        type="button"
        onClick={() => openSheet({ kind: 'term', code })}
      >
        <b>{code[0]}</b>
        {term(code)}
      </button>
    ))}
  </div>
);

export const FileButton = ({
  accept,
  icon: Icon = Upload,
  onFile,
  children,
}: {
  accept: string;
  icon?: LucideIcon;
  onFile: (file: File) => void;
  children: ReactNode;
}) => (
  <label className="upFile">
    <Icon size={16} aria-hidden />
    {children}
    <input
      type="file"
      accept={accept}
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) onFile(file);
      }}
    />
  </label>
);
export const CloseIcon = X;
