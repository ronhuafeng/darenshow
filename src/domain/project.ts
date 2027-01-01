import { type Codes, preset, type Shoot } from './catalog.ts';
import { ASSISTANT, clockTime, stamp } from './format.ts';

export type Seat = 'lead' | 'alt';
export type Stage = 'draft' | 'review' | 'approved' | 'done';
export type Level = 1 | 2 | 3 | 4;

export interface Task extends Shoot {
  uid: number | string;
  version: number;
  lead: number | null;
  alt: number | null;
  locked: boolean;
  /** 差异化、历史延续、品牌沉淀。 */
  checks: boolean[];
  excluded: Record<string, string>;
  provisional?: boolean;
  /** 独立试搜用的临时任务，不在项目里。 */
  probeMode?: boolean;
}

export interface Review {
  note: string;
  proof: string;
  user: string;
}
export interface Rights {
  source: string;
  note: string;
  user: string;
}
export interface Ask {
  id: number;
  uid: number | string;
  label: string;
}
export interface Pitch {
  author: string;
  title: string;
  copy: string;
  price: number | string;
  date: string;
  preset: number | string;
  img: number;
  state?: string;
  feedback?: string;
}
export interface Call {
  title: string;
  text: string;
  max: number | string;
  due: string;
}
export interface Result {
  source: string;
  xt?: string;
  order?: string;
  date: string;
  full?: string;
  org?: string;
  paid?: string;
  ok: string;
  note: string;
}
export interface LogEntry {
  who: string;
  what: string;
  time: string;
}

export type Source = 'mix' | 'own' | 'outside' | 'forms';
export type JobState = 'run' | 'wait' | 'hold' | 'done' | 'stop';
export type WaitReason =
  'cap' | 'scope' | 'gap' | 'limits' | 'manual' | 'extra' | 'review';

export interface Job {
  id: number;
  uid: number | string;
  v: number;
  code: string;
  goal: string;
  title: string;
  source: Source;
  area: string;
  limit: number;
  max: number;
  cap: number;
  status: JobState;
  step: number;
  hits: number[];
  checked: Record<string, string>;
  log: string[];
  at: string;
  reason?: WaitReason;
  probe?: Task | null;
  omit?: number[];
}
export interface Charge {
  job: number;
  source: Source;
  amount: number;
  at: string;
  count: number;
  reason: string;
}
export interface Note {
  kind: string;
  title: string;
  body: string;
  id: number | null;
  code: string;
  at: string;
}
export interface DealRecord {
  stage: string;
  quote: number;
  date: string;
  note: string;
  at: string;
}
export interface Deal {
  id: number;
  stage: string;
  quote?: number;
  proposal?: string;
  date?: string;
  follow?: string;
  note?: string;
  message?: string;
  history?: DealRecord[];
}
export interface Application {
  id: number;
  price: string;
  date: string;
  one: string;
  two: string;
  note: string;
  rights: string;
  report?: string;
  idea?: string;
  at: string;
  state: '待审核' | '待补交' | '已核实';
  reason?: string;
}
export interface Comment {
  verdict: string;
  note: string;
  key: string;
  title: string;
  id: number | null;
  v: number;
  at: string;
  resolved?: boolean;
}
export interface Proof {
  key: string;
  id: number;
  state: string;
  note: string;
  range: string;
  source: string;
  at: string;
}

/** 寻人、取数和协作的记录。 */
export interface Studio {
  jobs: Job[];
  next: number;
  charges: Charge[];
  cap: number;
  partners: boolean;
  joined: number[];
  notes: Note[];
  blocks: Record<string, string>;
  forms: Application[];
  deals: Record<string, Deal>;
  comments: Comment[];
  level: Level;
  proofs: Proof[];
  /** 每个任务版本上次巡检到的缺口，避免重复补位。 */
  gaps: Record<string, string>;
}

export interface ProjectConfig {
  city: string;
  title: string;
  goal: string;
  date: string;
  people: string;
  brief: string;
}
export interface Version {
  title: string;
  config: ProjectConfig;
  budget: number;
  tasks: Task[];
  asks: Ask[];
  review: Record<string, Review>;
  risks: Record<string, Rights>;
  pitches: Pitch[];
  results: Record<string, Result>;
  frozen: Record<string, number>;
}

export interface Project extends ProjectConfig {
  id: number;
  budget: number;
  platform: string;
  tasks: Task[];
  serial: number;
  review: Record<string, Review>;
  risks: Record<string, Rights>;
  asks: Ask[];
  pitches: Pitch[];
  calls: Call[];
  results: Record<string, Result>;
  stage: Stage;
  /** 确认名单时冻结的粉丝量。 */
  frozen: Record<string, number>;
  log: LogEntry[];
  versions: Version[];
  studio: Studio;
}

export const stageNames: Record<Stage, string> = {
  draft: '选人草稿',
  review: '内部复核',
  approved: '提案已确认',
  done: '已复盘',
};
export const levelNames = [
  '只读分析',
  '先提议后执行',
  '授权调整草稿',
  '持续检查',
];
export const levelText = (p: Project): string =>
  'L' + p.studio.level + ' · ' + levelNames[p.studio.level - 1];

export const editable = (p: Project): boolean => p.stage === 'draft';
export const confirmed = (t: Task): boolean =>
  !t.provisional && t.checks.every(Boolean);

export const taskFrom = (shoot: Shoot, uid: number | string): Task => ({
  title: shoot.title,
  place: shoot.place,
  kind: shoot.kind,
  role: shoot.role,
  codes: [...shoot.codes] as Codes,
  must: shoot.must,
  no: shoot.no,
  verify: shoot.verify,
  uid,
  version: 1,
  lead: null,
  alt: null,
  locked: false,
  checks: [true, true, true],
  excluded: {},
});

export const newJob = (
  project: Pick<Project, 'budget'>,
  id: number,
  t: Task,
  extra: Partial<Job> = {},
): Job => ({
  id,
  uid: t.uid,
  v: t.version,
  code: t.codes[2],
  goal: t.must,
  title: t.title,
  source: 'mix',
  area: '',
  limit: 3,
  max: project.budget,
  cap: 6,
  status: 'run',
  step: 0,
  hits: [],
  checked: {},
  log: [],
  at: clockTime(),
  ...extra,
});

const emptyStudio = (level: Level = 2): Studio => ({
  jobs: [],
  next: 1,
  charges: [],
  cap: 36,
  partners: true,
  joined: [],
  notes: [],
  blocks: {},
  forms: [],
  deals: {},
  comments: [],
  level,
  proofs: [],
  gaps: {},
});

export function createProject(
  title = '鲁源村 · 春日亲子游',
  indexes: readonly number[] = [0, 1],
  budget = 12000,
): Project {
  return {
    id: Date.now() + Math.random(),
    title,
    city: '曲阜',
    people: '亲子家庭',
    budget,
    platform: '抖音',
    date: '2027-03-20',
    goal: '激发周末出游兴趣',
    brief:
      '周末吸引亲子家庭到鲁源村看迎宾礼。一条拍孩子教爸妈行礼，另一条实测推车路线，解决家长怕走回头路的顾虑。',
    tasks: indexes.map((i, j) => taskFrom(preset(i), j + 1)),
    serial: indexes.length,
    review: {},
    risks: {},
    asks: [],
    pitches: [],
    calls: [],
    results: {},
    stage: 'draft',
    frozen: {},
    log: [],
    versions: [],
    studio: emptyStudio(),
  };
}

/** 按简报建项目。任务都要先由人确认，没选模板时留一条待定义的任务。 */
export function newProject(
  d: ProjectConfig & { budget: number },
  templates: readonly number[],
  who = 'Feng',
): Project {
  const p = createProject(
    d.title,
    templates.length ? templates : [0],
    d.budget,
  );
  Object.assign(p, d);
  for (const t of p.tasks) t.checks = [false, false, false];
  if (!templates.length)
    Object.assign(p.tasks[0] ?? {}, {
      title: '待定义的素材任务',
      place: p.city,
      must: p.brief,
      no: '请按本次需求定义反例。',
      verify: '核对体验项目、时间及拍摄许可。',
      provisional: true,
    });
  record(p, '新建项目，需确认任务与能力编码。', who);
  return p;
}

/** 初始示例的寻人记录。 */
function seedJobs(p: Project): void {
  const s = p.studio;
  const [a, b] = p.tasks;
  if (p.id !== 1 || a?.codes[2] !== 'A02-04' || a.version !== 1) return;
  s.jobs.push(
    newJob(p, s.next++, a, {
      title: '寻找能让孩子反过来教爸妈的达人',
      max: 6000,
      step: 3,
      status: 'wait',
      reason: 'review',
      hits: [0, 13, 1],
      at: '10:26',
      log: [
        '按「亲子引导」找真实的角色互换。',
        '从亲子、科普和手作账号召回 3 人。',
        '已定位青禾和小满的动作片段，等待复核。',
      ],
    }),
  );
  s.charges.push({
    job: 1,
    source: 'mix',
    amount: 6,
    at: '10:25',
    count: 3,
    reason: '扩展至跨领域账号',
  });
  if (b?.codes[2] === 'A08-03' && b.version === 1)
    s.jobs.push(
      newJob(p, s.next++, b, {
        title: '补充一位会实测推车路线的达人',
        step: 1,
        status: 'hold',
        max: 4000,
        at: '10:18',
        limit: 1,
        cap: 3,
        log: ['按推车、无障碍和等候时间扩展召回，已手动暂停。'],
      }),
    );
  s.jobs.push(
    newJob(p, s.next++, a, {
      title: '筛查曲阜本地亲子创作者',
      area: '曲阜',
      step: 4,
      status: 'done',
      source: 'own',
      hits: [2],
      checked: { 2: '已通过' },
      limit: 1,
      at: '09:45',
      log: ['内部库召回 1 人。', '已核对两条独立原作，栗子周末游可进入候选。'],
    }),
  );
  s.charges.push({
    job: s.next - 1,
    source: 'own',
    amount: 0,
    at: '09:44',
    count: 1,
    reason: '内部库筛选',
  });
}

export function demoProject(): Project {
  const p = createProject();
  p.id = 1;
  Object.assign(p.tasks[0] ?? {}, { lead: 0, alt: 1 });
  Object.assign(p.tasks[1] ?? {}, { lead: 4, alt: 5 });
  p.pitches = [
    {
      author: '阿哲带娃记',
      title: '让孩子当一回小先生',
      copy: '爸爸故意做错一个细节，先请孩子找出区别，再请老师核实礼仪，最后父子交换角色。',
      price: 4600,
      date: '2027-03-18',
      preset: 0,
      img: 12,
    },
    {
      author: '乔乔的工坊',
      title: '带一张自己做的纸回家',
      copy: '记录捞浆失败、找到原因、再试一次的过程，最后问孩子想把这张纸送给谁。',
      price: 2800,
      date: '2027-03-19',
      preset: 3,
      img: 1,
    },
    {
      author: '小路走齐鲁',
      title: '推着童车，哪条路先到',
      copy: '用相同起点、相同终点，分段测两条路线。坡道、卫生间和排队都算进总用时。',
      price: 4900,
      date: '2027-03-20',
      preset: 1,
      img: 20,
    },
  ];
  p.log = [
    {
      time: '项目启动',
      what: '根据迎宾礼拆出两条任务，按样片和六维评分生成首版名单。',
      who: ASSISTANT,
    },
  ];
  seedJobs(p);
  return p;
}

export function record(p: Project, what: string, who = 'Feng'): void {
  p.log.unshift({ who, what, time: clockTime() });
  p.log = p.log.slice(0, 120);
}

export function remember(
  p: Project,
  kind: string,
  title: string,
  body: string,
  id: number | null = null,
  code = '',
): void {
  p.studio.notes.unshift({ kind, title, body, id, code, at: stamp() });
}

export function saveVersion(p: Project, title: string): void {
  const { city, title: name, goal, date, people, brief } = p;
  p.versions.unshift(
    structuredClone({
      title,
      config: { city, title: name, goal, date, people, brief },
      budget: p.budget,
      tasks: p.tasks,
      asks: p.asks,
      review: p.review,
      risks: p.risks,
      pitches: p.pitches,
      results: p.results,
      frozen: p.frozen,
    }),
  );
  p.versions = p.versions.slice(0, 20);
}

export function restoreVersion(p: Project, index: number): void {
  const found = p.versions[index];
  if (!found) return;
  const v = structuredClone(found);
  Object.assign(p, v.config, {
    tasks: v.tasks,
    budget: v.budget,
    review: v.review,
    risks: v.risks,
    asks: v.asks,
    pitches: v.pitches,
  });
}

/** 浏览器里已存的项目：早期版本没有寻人记录，授权写在 policy 里。 */
export function migrate(
  stored: Omit<Project, 'studio'> & {
    studio?: Partial<Studio>;
    policy?: string;
    notes?: unknown;
  },
): Project {
  const { policy, notes: _unused, studio, ...rest } = stored;
  const level: Level = policy === 'auto' ? 3 : 2;
  const p: Project = {
    ...rest,
    studio: { ...emptyStudio(level), ...studio },
  };
  if (!studio) seedJobs(p);
  return p;
}
