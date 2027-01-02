import { type ComponentType, useEffect, useRef } from 'react';
import { PRODUCT } from '../../src/domain/format.ts';
import logo from '../art/logo.svg';
import { Assistant } from '../assistant/assistant.tsx';
import { Film } from '../film/film.tsx';
import { Connect } from '../intake/connect.tsx';
import { Dictionary, Memories } from '../knowledge/pages.tsx';
import { Match } from '../lineup/match.tsx';
import { Roster } from '../lineup/roster.tsx';
import { People } from '../people/library.tsx';
import { Crm, Library } from '../people/pages.tsx';
import { After, Brief, Ideas } from '../projects/pages.tsx';
import { Button } from '../shared/elements.tsx';
import { watchGrants } from '../state/intake.ts';
import { hasRunning, tick, TICK_MS } from '../state/jobs.ts';
import {
  canUndo,
  getState,
  go,
  openAgent,
  openSheet,
  type Page,
  pageNames,
  projectOf,
  serverMode,
  undo,
  update,
  useStudio,
} from '../state/studio.ts';
import { Hub } from '../tasks/hub.tsx';
import { Hunt } from '../tasks/hunt.tsx';
import { Ledger } from '../tasks/ledger.tsx';
import { pageAt, slugs } from './address.ts';
import { Level, NavGroups } from './navigation.tsx';
import { OpenSheet } from './sheets.tsx';

const pages: Record<Page, ComponentType> = {
  hub: Hub,
  hunt: Hunt,
  film: Film,
  brief: Brief,
  match: Match,
  roster: Roster,
  crm: Crm,
  after: After,
  library: Library,
  people: People,
  ideas: Ideas,
  memory: Memories,
  tags: Dictionary,
  connect: Connect,
  ledger: Ledger,
};

/** 手机底部直接能去的页面，其余在「更多」。 */
const footPages: [Page, string][] = [
  ['hub', '任务'],
  ['hunt', '寻人'],
  ['match', '匹配'],
  ['roster', '提报'],
];

/** 浮在弹窗之上。指针或焦点在上面时不消失。 */
export function Toast() {
  const s = useStudio();
  const { toast } = s;
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const hideSoon = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => box.current?.hidePopover(), 5000);
  };
  const hold = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!toast) return;
    box.current?.hidePopover();
    box.current?.showPopover();
    hideSoon();
    return hold;
  }, [toast]);
  return (
    <div
      ref={box}
      className="toast"
      popover="manual"
      role="status"
      onPointerEnter={hold}
      onPointerLeave={hideSoon}
      onFocus={hold}
      onBlur={hideSoon}
    >
      {toast?.text}
      {toast?.undoable && s.projects.length > 0 && canUndo(s) && (
        <button type="button" onClick={undo}>
          撤销
        </button>
      )}
    </div>
  );
}

function onKeyDown(e: KeyboardEvent): void {
  if (getState().sheet) return;
  if (e.key === 'Escape') update({ agentOpen: false });
  if (!e.metaKey && !e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === 'k') {
    e.preventDefault();
    openAgent();
    document.getElementById('say')?.focus();
  }
  const typing =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement;
  if (key === 'z' && !e.shiftKey && !typing) {
    e.preventDefault();
    undo();
  }
}

export function App() {
  const s = useStudio();
  const p = projectOf(s);
  const { page, idx } = s;
  const running = hasRunning(p);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = pageNames[page] + ' · ' + PRODUCT;
    if (pageAt(location.hash) !== page) location.hash = slugs[page];
  }, [page, idx, s.focus]);
  useEffect(() => {
    const onHash = () => {
      const next = pageAt(location.hash);
      if (next && next !== getState().page) go(next);
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKeyDown);
    const stop = watchGrants();
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKeyDown);
      stop();
    };
  }, []);
  // 演示模式由页面推进任务，且只在可见时；服务端模式由后台推进。
  useEffect(() => {
    if (!running || serverMode) return;
    const timer = setInterval(() => {
      if (!document.hidden) tick();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running, p.id]);

  const PageView = pages[page];
  const pageKey =
    page === 'hunt' ? [s.focus, idx, s.hunt.job, s.hunt.draft].join('|') : page;
  return (
    <div className="app">
      <nav className="side" aria-label="主导航">
        <a
          className="brand"
          href="#tasks"
          onClick={(e) => {
            e.preventDefault();
            go('hub');
          }}
        >
          <img src={logo} alt="" width="30" height="30" />
          {PRODUCT}
        </a>
        <NavGroups p={p} page={page} />
        <Level p={p} />
      </nav>
      <div className="main">
        <header className="top">
          <button
            type="button"
            className="plain project"
            onClick={() => openSheet({ kind: 'projects' })}
          >
            <b>{p.title}</b> <span aria-hidden>▾</span>
          </button>
          <small role={s.remote?.offline ? 'status' : undefined}>
            {s.remote?.offline
              ? '连接断开，正在重连。看到的可能不是最新内容'
              : page === 'people'
                ? ''
                : '交互原型，达人均为虚构'}
          </small>
          <span className="spacer" />
          <Button
            kind="text"
            className="desk"
            onClick={() => openSheet({ kind: 'roles' })}
          >
            {serverMode ? '预览视角' : '切换视角'}
          </Button>
          <Button
            kind="text"
            className="desk"
            onClick={() => openSheet({ kind: 'history' })}
          >
            操作记录
          </Button>
          <Button
            kind="text"
            title="撤销上一步，Ctrl 或 ⌘ 加 Z"
            disabled={!canUndo(s)}
            onClick={undo}
          >
            撤销
          </Button>
        </header>
        <main className={'page page-' + page}>
          <PageView key={pageKey} />
        </main>
        <Assistant />
      </div>
      <nav className="foot" aria-label="常用页面">
        {footPages.map(([id, name]) => (
          <a
            key={id}
            href={'#' + slugs[id]}
            aria-current={page === id ? 'page' : undefined}
          >
            {name}
          </a>
        ))}
        <button
          type="button"
          aria-current={
            footPages.some(([id]) => id === page) ? undefined : 'page'
          }
          onClick={() => openSheet({ kind: 'more' })}
        >
          更多
        </button>
      </nav>
      {s.sheet && <OpenSheet sheet={s.sheet} />}
      <Toast />
    </div>
  );
}
