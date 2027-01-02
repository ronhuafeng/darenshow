import { nameOf } from '../../src/domain/creators.ts';
import { cutsOf } from '../../src/domain/film.ts';
import { createGrants } from '../../src/domain/grants.ts';
import type { IntakeRow } from '../../src/domain/intake.ts';
import type { Person } from '../../src/domain/people.ts';
import type { Project } from '../../src/domain/project.ts';
import {
  type Backend,
  type PeopleChanged,
  connect,
  explain,
  getState,
  go,
  pageNames,
  type Remote,
  type RemoteAgent,
  say,
  showGrants,
  subscribe,
  switchProject,
  taskIn,
  update,
} from './studio.ts';

interface Loaded {
  project: Project;
  version: number;
  undoable: boolean;
}
type Account = Pick<Remote, 'user' | 'organization' | 'organizations' | 'role'>;
class Failed extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const UNREACHABLE = '连不上服务，内容没有改动。请检查网络后再试。';
async function call<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  key?: string,
): Promise<T> {
  const res = await fetch('/v1' + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(key ? { 'idempotency-key': key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch(() => {
    throw new Failed(0, UNREACHABLE);
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message: string };
  };
  if (res.ok) return data;
  if (res.status === 401 && getState().gate === null) leave();
  throw new Failed(
    res.status,
    data.error?.message ?? '服务暂时不可用，请稍后再试。',
  );
}

const noAgent: RemoteAgent = {
  model: '',
  running: false,
  doing: '',
  partial: '',
  messages: [],
  proposals: [],
};
const patch = (next: Partial<Remote>): void => {
  const { remote } = getState();
  if (remote) update({ remote: { ...remote, ...next } });
};
const openId = (): number => {
  const { projects, focus } = getState();
  return projects[focus]?.id ?? 0;
};

/** 打开弹窗时看到的版本。别人在此期间改过，保存时就会提示。 */
let seen = 0;
const versionNow = (id: number) => getState().remote?.versions[id] ?? 0;
let sheetOpen = false;
subscribe(() => {
  const open = !!getState().sheet;
  if (open && !sheetOpen) seen = versionNow(openId());
  sheetOpen = open;
});

function receive(d: Loaded): void {
  const { projects, remote } = getState();
  const { id } = d.project;
  if (!remote || d.version < versionNow(id)) return;
  update({
    projects: projects.map((p) => (p.id === id ? d.project : p)),
    remote: {
      ...remote,
      versions: { ...remote.versions, [id]: d.version },
      undoable: { ...remote.undoable, [id]: d.undoable },
    },
  });
}
const refresh = async (id: number): Promise<void> =>
  receive(await call<Loaded>('GET', '/projects/' + id));

let intakeTurn = 0;
/** 返回这次读到的内容有没有用上。 */
async function loadIntake(id: number): Promise<boolean> {
  if (getState().remote?.role === 'viewer') return true;
  const turn = ++intakeTurn;
  const d = await call<{
    rows: Record<string, IntakeRow[]>;
    grants: [string, string][];
    demos: [string, string][];
  }>('GET', `/projects/${id}/intake`);
  // 先发的请求可能后到，只用最后一次的，免得撤权的记录又回来。
  if (openId() !== id || turn !== intakeTurn) return false;
  const stored = new Map(d.grants);
  showGrants(
    createGrants(
      {
        getItem: (k) => stored.get(k) ?? null,
        setItem: (k, v) => void stored.set(k, v),
      },
      new Map(d.demos),
    ),
  );
  update({ intake: d.rows });
  return true;
}

let peopleTurn = 0;
/** 先发的请求可能后到，只用最后一次的。 */
async function loadPeople(): Promise<void> {
  const turn = ++peopleTurn;
  const mine = getState().remote?.organization.id;
  try {
    const d = await call<{ people: Person[] }>('GET', '/people');
    if (turn === peopleTurn && getState().remote?.organization.id === mine)
      update({ people: d.people, peopleFailed: false });
  } catch (e) {
    if (turn === peopleTurn) update({ people: null, peopleFailed: true });
    throw e;
  }
}

/** 助手边说边更新。上一次还没取完时只记一笔，取完再取一次。 */
let agentBusy = false;
let agentAgain = false;
async function loadAgent(): Promise<void> {
  if (agentBusy) {
    agentAgain = true;
    return;
  }
  agentBusy = true;
  try {
    do {
      agentAgain = false;
      const id = openId();
      if (!id) break;
      const agent = await call<RemoteAgent>('GET', `/projects/${id}/agent`);
      if (openId() === id) patch({ agent });
      await new Promise((r) => setTimeout(r, 120));
    } while (agentAgain);
  } catch {
    // 下一次通知再取。
  } finally {
    agentBusy = false;
  }
}

let events: EventSource | null = null;
function listen(id: number): void {
  events?.close();
  const source = new EventSource(`/v1/projects/${id}/events`);
  events = source;
  source.onopen = () => {
    if (getState().remote?.offline) {
      loadIntake(id).catch(() => undefined);
      if (getState().people) loadPeople().catch(() => undefined);
    }
    patch({ offline: false });
  };
  source.onerror = () => {
    if (events !== source) return;
    patch({ offline: true });
    // 被移出项目或登录过期时浏览器不再重连，问一次原因。
    if (source.readyState === EventSource.CLOSED)
      refresh(id).then(
        () => setTimeout(() => events === source && listen(id), 3000),
        (e: unknown) => {
          if (e instanceof Failed && e.status === 0)
            setTimeout(() => events === source && listen(id), 3000);
          else if (e instanceof Failed && e.status === 404) void enter();
        },
      );
  };
  source.onmessage = (e: MessageEvent<string>) => {
    const d = JSON.parse(e.data) as {
      version?: number;
      people?: number;
      agent?: true;
    };
    if (d.people && getState().people) loadPeople().catch(() => undefined);
    if (d.agent) void loadAgent();
    if (d.version && d.version > versionNow(id)) {
      refresh(id).catch(() => undefined);
      loadIntake(id).catch(() => undefined);
    }
  };
}
const LAST = 'darenshow.project';
function openProject(id: number): void {
  sessionStorage.setItem(LAST, String(id));
  patch({ agent: { ...noAgent, model: getState().remote?.agent.model ?? '' } });
  update({ intake: {} });
  listen(id);
  refresh(id).catch(explain);
  loadIntake(id).catch(explain);
}

async function load(account: Account): Promise<void> {
  const list = await call<Loaded[]>('GET', '/projects');
  // 刷新后回到刚才的项目。只记编号，不记内容。
  const last = openId() || Number(sessionStorage.getItem(LAST));
  const kept = list.findIndex((x) => x.project.id === last);
  update({
    projects: list.map((x) => x.project),
    focus: Math.max(0, kept),
    sheet: null,
    remote: {
      ...account,
      versions: Object.fromEntries(list.map((x) => [x.project.id, x.version])),
      undoable: Object.fromEntries(list.map((x) => [x.project.id, x.undoable])),
      offline: false,
      agent: noAgent,
    },
    gate: list.length ? null : 'empty',
    people: null,
    peopleFailed: false,
  });
  if (list.length) openProject(openId());
}
function leave(): void {
  events?.close();
  events = null;
  sessionStorage.removeItem(LAST);
  // 退出后页面里不留任何项目内容。
  update({
    gate: 'login',
    projects: [],
    focus: 0,
    intake: {},
    people: null,
    peopleFailed: false,
    chat: [],
    pending: null,
    sheet: null,
    agentOpen: false,
    remote: null,
  });
}
/** 打开页面时看看是否已登录。连不上服务时如实说明，不改用演示数据。 */
export async function enter(): Promise<void> {
  connect(backend);
  try {
    await load(await call<Account>('GET', '/session'));
  } catch (e) {
    if (e instanceof Failed && e.status === 401) leave();
    else update({ gate: 'unreachable' });
  }
}
export async function signIn(email: string, password: string): Promise<void> {
  await load(await call<Account>('POST', '/session', { email, password }));
}
export const signOut = (): void =>
  void call('DELETE', '/session').then(leave, explain);
export const switchOrganization = (organization: number): void =>
  void call<Account>('POST', '/session/organization', { organization })
    .then(load)
    .then(() => getState().gate === null && go('hub', 0))
    .catch(explain);

/** 没收到回应时用同一个键再试一次，服务端保证只生效一次。 */
async function once<T>(path: string, body: unknown): Promise<T> {
  const key = crypto.randomUUID();
  try {
    return await call<T>('POST', path, body, key);
  } catch (e) {
    if (!(e instanceof Failed) || e.status !== 0) throw e;
    return call<T>('POST', path, body, key);
  }
}
type Saved = Loaded & { message: string };
const inFlight = new Set<string>();
/** 连点两下只算一次。 */
async function single<T>(name: string, run: () => Promise<T>): Promise<T> {
  if (inFlight.has(name)) throw new Error('正在保存，请稍候。');
  inFlight.add(name);
  try {
    return await run();
  } finally {
    inFlight.delete(name);
  }
}
async function save(path: string, body: unknown): Promise<string> {
  const id = openId();
  try {
    const saved = await once<Saved>(path, body);
    receive(saved);
    if (openId() === id) seen = saved.version;
    return saved.message;
  } catch (e) {
    if (e instanceof Failed && e.status === 409) {
      await refresh(id);
      seen = versionNow(id);
    }
    throw e;
  }
}

const backend: Backend = {
  act: (name, input) =>
    single('act', () => {
      const id = openId();
      const version = getState().sheet ? seen : versionNow(id);
      return save(`/projects/${id}/operations/${name}`, { input, version });
    }),
  undo: () => single('act', () => save(`/projects/${openId()}/undo`, {})),
  intake: (action, body) =>
    single('intake', async () => {
      const id = openId();
      const { message } = await call<{ message: string }>(
        'POST',
        `/projects/${id}/intake/${action}`,
        body,
      );
      await loadIntake(id);
      return message;
    }),
  loadPeople,
  people: (action, body) =>
    single('people', async () => {
      const done = await call<PeopleChanged>('POST', '/people/' + action, body);
      await loadPeople();
      return done;
    }),
  recheck: async () => {
    if (!(await loadIntake(openId()))) throw new Error('名单正在更新');
  },
  create: (brief, templates) =>
    single('create', async () => {
      const { id } = await call<{ id: number }>('POST', '/projects', {
        brief,
        templates,
      });
      const made = await call<Loaded>('GET', '/projects/' + id);
      const { projects, remote } = getState();
      if (!remote) return;
      update({
        projects: [...projects, made.project],
        remote: {
          ...remote,
          versions: { ...remote.versions, [id]: made.version },
          undoable: { ...remote.undoable, [id]: made.undoable },
        },
        gate: null,
      });
      switchProject(getState().projects.length - 1);
    }),
  open: (index) => {
    const id = getState().projects[index]?.id;
    if (id) openProject(id);
  },
};

// 助手
/** 用户正在看什么，「这条任务」「这段」指的就是它。 */
function looking(): string {
  const s = getState();
  const t = taskIn(s);
  return [
    pageNames[s.page],
    `任务「${t.title}」uid ${t.uid}`,
    s.page === 'film' && s.reel.part < 2
      ? `${nameOf(s.reel.id)}（编号 ${s.reel.id}）的第 ${s.reel.part + 1} 件作品，第 ${s.reel.pos + 1} 段：${cutsOf(s.reel.id, s.reel.part)[s.reel.pos]?.why ?? ''}`
      : '',
  ]
    .filter(Boolean)
    .join('，')
    .slice(0, 300);
}
export function askAgent(text: string): void {
  update({ chat: [], pending: null });
  call('POST', `/projects/${openId()}/agent`, { text, looking: looking() })
    .then(loadAgent)
    .catch(explain);
}
export const stopAgent = (): void =>
  void call('DELETE', `/projects/${openId()}/agent`).catch(explain);
export const decideProposal = (id: number, apply: boolean): void =>
  void single('act', async () => {
    if (apply) say(await save('/proposals/' + id, { apply }), true);
    else
      say((await call<Saved>('POST', '/proposals/' + id, { apply })).message);
  })
    .catch(explain)
    .then(loadAgent);
export const connectOther = (): void =>
  void call<{ token: string; url: string; hours: number }>(
    'POST',
    `/projects/${openId()}/tokens`,
    { name: '外部助手' },
  ).then(
    (d) =>
      update({
        sheet: {
          kind: 'copy',
          title: `MCP 连接信息，${d.hours} 小时内有效`,
          text: JSON.stringify(
            {
              mcpServers: {
                darenshow: {
                  type: 'http',
                  url: d.url,
                  headers: { Authorization: 'Bearer ' + d.token },
                },
              },
            },
            null,
            2,
          ),
        },
      }),
    explain,
  );
