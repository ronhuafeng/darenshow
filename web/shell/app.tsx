import {
  Bookmark,
  ChartNoAxesCombined,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  FileText,
  Film as FilmIcon,
  History,
  Layers,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  type LucideIcon,
  Menu,
  MessagesSquare,
  Plus,
  Radar,
  ScanFace,
  Settings2,
  ShieldCheck,
  Undo2,
  UsersRound,
} from 'lucide-react';
import { type ComponentType, Fragment, useEffect, useRef } from 'react';
import { ASSISTANT, PRODUCT } from '../../src/domain/format.ts';
import { jobsIn } from '../../src/domain/jobs.ts';
import type { Project } from '../../src/domain/project.ts';
import logo from '../art/logo.svg';
import { Assistant, toggleAgent } from '../assistant/assistant.tsx';
import { Film } from '../film/film.tsx';
import { Connect } from '../intake/connect.tsx';
import { Dictionary, Memories } from '../knowledge/pages.tsx';
import { Match } from '../lineup/match.tsx';
import { Roster } from '../lineup/roster.tsx';
import { Crm, Library } from '../people/pages.tsx';
import { After, Brief, Ideas } from '../projects/pages.tsx';
import { Button, IconButton } from '../shared/elements.tsx';
import { watchGrants } from '../state/intake.ts';
import { hasRunning, tick, TICK_MS } from '../state/jobs.ts';
import { openProjectEditor } from '../state/projects.ts';
import {
  getState,
  go,
  isWide,
  openAgent,
  openSheet,
  type Page,
  pageNames,
  projectOf,
  undo,
  update,
  useStudio,
} from '../state/studio.ts';
import { Hub } from '../tasks/hub.tsx';
import { Hunt } from '../tasks/hunt.tsx';
import { Ledger } from '../tasks/ledger.tsx';
import { pageAt, slugs } from './address.ts';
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
  ideas: Ideas,
  memory: Memories,
  tags: Dictionary,
  connect: Connect,
  ledger: Ledger,
};

const sections: [string, [Page, LucideIcon][]][] = [
  [
    '智能工作台',
    [
      ['hub', LayoutDashboard],
      ['hunt', Radar],
      ['film', FilmIcon],
    ],
  ],
  [
    '项目协作',
    [
      ['brief', FileText],
      ['match', ScanFace],
      ['roster', ListChecks],
      ['crm', MessagesSquare],
      ['after', ChartNoAxesCombined],
    ],
  ],
  [
    '资源与数据',
    [
      ['library', UsersRound],
      ['ideas', Lightbulb],
      ['memory', Bookmark],
      ['tags', Layers],
      ['connect', Copy],
      ['ledger', ShieldCheck],
    ],
  ],
];

function Sidebar({ p, page }: { p: Project; page: Page }) {
  const counts: Partial<Record<Page, number>> = {
    hub: jobsIn(p, 'wait').length,
    ideas: p.pitches.filter((x) => !x.state).length,
  };
  return (
    <nav className="nav" aria-label="主导航">
      <button type="button" className="brand" onClick={() => go('hub')}>
        <img src={logo} alt="" width="34" />
        <b>{PRODUCT}</b>
      </button>
      {sections.map(([name, items]) => (
        <Fragment key={name}>
          <div className="sideSection">{name}</div>
          {items.map(([id, Icon]) => (
            <button
              key={id}
              type="button"
              className={'navItem ' + (page === id ? 'on' : '')}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={18} aria-hidden />
              {pageNames[id]}
              {!!counts[id] && <small>{counts[id]}</small>}
            </button>
          ))}
        </Fragment>
      ))}
      <div className="spacer" />
      <button
        type="button"
        className="user"
        onClick={() => openSheet({ kind: 'permissions' })}
      >
        <span className="avatarF">F</span>
        <span>
          Feng<small>负责人 · L{p.studio.level} 授权</small>
        </span>
        <Settings2 size={16} aria-hidden />
      </button>
    </nav>
  );
}

function TopBar({ p, canUndo }: { p: Project; canUndo: boolean }) {
  return (
    <header className="top">
      <IconButton
        icon={Menu}
        label="打开导航"
        className="menuBtn"
        onClick={() =>
          update({ menuOpen: !getState().menuOpen, agentOpen: false })
        }
      />
      <span className="crumb">
        项目空间 <ChevronRight size={15} aria-hidden />
      </span>
      <button
        type="button"
        className="projectpick"
        onClick={() => openSheet({ kind: 'projects' })}
      >
        <span>{p.title}</span>
        <ChevronsUpDown size={15} aria-hidden />
      </button>
      <span className="demo">交互原型</span>
      <div className="spacer" />
      <Button
        icon={Plus}
        kind="subtle"
        className="mkProj"
        onClick={() => openProjectEditor(false)}
      >
        新建项目
      </Button>
      <Button
        icon={UsersRound}
        kind="subtle"
        className="mkRoles"
        onClick={() => openSheet({ kind: 'roles' })}
      >
        切换视角
      </Button>
      <IconButton
        icon={Undo2}
        label="撤销上一步 · Ctrl Z"
        className={canUndo ? '' : 'muted'}
        onClick={undo}
      />
      <IconButton
        icon={History}
        label="查看操作记录"
        className="topHist"
        onClick={() => openSheet({ kind: 'history' })}
      />
      <i className="vsep" />
      <button type="button" className="agentBtn" onClick={toggleAgent}>
        <span className="miniOrb" />
        {ASSISTANT}
      </button>
    </header>
  );
}

/** 浮在弹窗之上，几秒后自己消失。 */
function Toast() {
  const { toast } = useStudio();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !toast) return;
    el.hidePopover();
    el.showPopover();
    const timer = setTimeout(() => el.hidePopover(), 3100);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div
      ref={box}
      className="toast"
      popover="manual"
      role="status"
      aria-live="polite"
    >
      {toast?.text}
    </div>
  );
}

function onKeyDown(e: KeyboardEvent): void {
  const { sheet } = getState();
  if (sheet) return;
  if (e.key === 'Escape') update({ menuOpen: false, agentOpen: false });
  if (!e.metaKey && !e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === 'k') {
    e.preventDefault();
    openAgent();
    requestAnimationFrame(() => document.getElementById('say')?.focus());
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
  const main = useRef<HTMLElement>(null);
  const running = hasRunning(p);

  useEffect(() => {
    main.current?.scrollTo(0, 0);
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
  // 任务只在页面可见时推进。
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) tick();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running, p.id]);

  const PageView = pages[page];
  const pageKey =
    page === 'hunt' ? [s.focus, idx, s.hunt.job, s.hunt.draft].join('|') : page;
  return (
    <>
      <div
        className={[
          'frame',
          isWide(page) && 'wideStage',
          s.agentHidden && 'hideagent',
          s.menuOpen && 'menu',
          s.agentOpen && 'autoOpen',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Sidebar p={p} page={page} />
        <TopBar p={p} canUndo={s.undo.length > 0} />
        <main className="work" ref={main}>
          <div className="inner">
            <PageView key={pageKey} />
          </div>
        </main>
        <Assistant />
        <button
          type="button"
          className="veil"
          aria-label="收起侧栏"
          onClick={() => update({ menuOpen: false, agentOpen: false })}
        />
      </div>
      {s.sheet && <OpenSheet sheet={s.sheet} />}
      <Toast />
    </>
  );
}
