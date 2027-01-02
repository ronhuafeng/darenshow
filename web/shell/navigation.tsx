import { jobsIn } from '../../src/domain/jobs.ts';
import { levelText, type Project } from '../../src/domain/project.ts';
import { Button } from '../shared/elements.tsx';
import { Sheet } from '../shared/sheet.tsx';
import {
  getState,
  go,
  openSheet,
  type Page,
  pageNames,
  project,
  useStudio,
} from '../state/studio.ts';
import { slugs } from './address.ts';

const groups: [string, Page[]][] = [
  ['今天', ['hub']],
  ['这个项目', ['brief', 'hunt', 'film', 'match', 'roster', 'crm', 'after']],
  [
    '资料',
    ['people', 'library', 'ideas', 'memory', 'tags', 'connect', 'ledger'],
  ],
];
function NavLink({ p, page, id }: { p: Project; page: Page; id: Page }) {
  const count =
    id === 'hub'
      ? jobsIn(p, 'wait').length
      : id === 'ideas'
        ? p.pitches.filter((x) => !x.state).length
        : 0;
  return (
    <a
      href={'#' + slugs[id]}
      aria-current={page === id ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(id);
      }}
    >
      {pageNames[id]}
      {count > 0 && (
        <span className={id === 'hub' ? 'count decide' : 'count'}>{count}</span>
      )}
    </a>
  );
}
export const NavGroups = ({ p, page }: { p: Project; page: Page }) =>
  groups.map(([name, items]) => (
    <div key={name}>
      <small>{name}</small>
      {items.map((id) => (
        <NavLink key={id} p={p} page={page} id={id} />
      ))}
    </div>
  ));
export function Level({ p }: { p: Project }) {
  const { remote } = useStudio();
  return (
    <div className="level">
      <button
        type="button"
        className="plain"
        onClick={() => openSheet({ kind: remote ? 'account' : 'permissions' })}
      >
        <b>{remote?.user.name ?? 'Feng'}</b>
        {remote && <small>{remote.organization.name}</small>}
      </button>
      <button
        type="button"
        className="plain"
        onClick={() => openSheet({ kind: 'permissions' })}
      >
        <small>{levelText(p)}</small>
      </button>
    </div>
  );
}

/** 手机上放不进底部的页面和操作。 */
export function MoreSheet() {
  const p = project();
  return (
    <Sheet title="更多">
      <nav className="more" aria-label="全部页面">
        <NavGroups p={p} page={getState().page} />
      </nav>
      <div className="actions">
        <Button onClick={() => openSheet({ kind: 'roles' })}>切换视角</Button>
        <Button onClick={() => openSheet({ kind: 'history' })}>操作记录</Button>
      </div>
      <Level p={p} />
    </Sheet>
  );
}
