import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  detectAbility,
  extractBrief,
  extractHunt,
  readDay,
} from '../src/domain/brief.ts';
import { cases, preset, presets, tags } from '../src/domain/catalog.ts';
import { creators, nameOf } from '../src/domain/creators.ts';
import { toCSV } from '../src/domain/csv.ts';
import {
  candidates,
  evaluate,
  inPool,
  rosterIssues,
  totalFee,
} from '../src/domain/eligibility.ts';
import { cueHint, frameDelta, parseCaptions } from '../src/domain/film.ts';
import { findJob, statusOf, usedCost } from '../src/domain/jobs.ts';
import { planStrategy } from '../src/domain/lineup.ts';
import { demoProject, type Level, migrate } from '../src/domain/project.ts';
import { applyPlan, command, dropPlan } from '../web/state/assistant.ts';
import {
  approveApplication,
  memories,
  rejectApplication,
  resolveComment,
  saveDeal,
  saveFeedback,
  saveMessage,
  saveNote,
  saveReversePitch,
  submitApplication,
} from '../web/state/collab.ts';
import { resultRows, rosterRows } from '../web/state/exports.ts';
import { joinPool, openFilm, saveEvidence } from '../web/state/film.ts';
import {
  collectProbe,
  draftJob,
  finishJob,
  type HuntForm,
  raiseCap,
  replaceHits,
  saveLedger,
  searchExamples,
  startHunt,
  stopJob,
  targetFor,
  tick,
  toggleJob,
  useOwnPool as limitToOwnPool,
} from '../web/state/jobs.ts';
import {
  adoptPitch,
  closeProject,
  saveBrief,
  saveResult,
  saveTask,
  startProject,
  toggleCheck,
} from '../web/state/projects.ts';
import {
  advanceReview,
  applyStrategy,
  assign,
  backToDraft,
  openNextReview,
  openVersion,
  saveVerification,
  setLevel,
  toggleLock,
} from '../web/state/roster.ts';
import {
  currentTask,
  getState,
  go,
  type Page,
  pageNames,
  project,
  resetDemo,
  switchProject,
  undo,
} from '../web/state/studio.ts';

const job = (id: number) => {
  const found = findJob(project(), id);
  assert(found, '没有任务 ' + id);
  return found;
};
const task = (i = 0) => {
  const found = project().tasks[i];
  assert(found);
  return found;
};
const verdict = (id: number, i = 0) => evaluate(project(), task(i), id);
/** 按下确认弹窗里的按钮。 */
const confirm = () => {
  const { sheet } = getState();
  assert(sheet?.kind === 'confirm');
  sheet.run();
};
const lastReply = () => getState().chat.at(-1)?.text ?? '';
const hunt = (d: Partial<HuntForm>) => {
  const form: HuntForm = {
    goal: '反过来教爸妈',
    target: '0',
    city: '',
    limit: '3',
    max: '6000',
    source: 'mix',
    cap: '6',
    ...d,
  };
  const { next } = project().studio;
  startHunt(form);
  assert.equal(project().studio.next, next + 1);
  return next;
};
const deal = (stage: string, proposal: string, apply = false) => ({
  stage,
  proposal,
  date: project().date,
  follow: '',
  note: '档期冲突',
  apply,
});
const application = (two: string) => ({
  id: 3,
  price: '3600',
  date: project().date,
  one: '作品 A',
  two,
  note: '作品 A',
  rights: '本项目',
  idea: '试试新玩法',
});

beforeEach(() => {
  while (getState().projects.length > 1) getState().projects.pop();
  resetDemo();
});

test('示例项目：素材数量、名单和费用', () => {
  assert.equal(tags.length, 168);
  assert.equal(cases.length, 32);
  assert.equal(presets.length, 12);
  assert.equal(creators.filter((c) => inPool(project(), c.id)).length, 12);
  assert.equal(
    new Set(creators.flatMap((c) => c.works.map((w) => w.frame))).size,
    24,
  );
  assert.equal(getState().page, 'hub');
  assert.equal(project().studio.jobs.length, 3);
  assert.equal(usedCost(project()), 6);
  assert.equal(totalFee(project()), 10700);
  assert.deepEqual(rosterIssues(project()), []);
  assert.equal(candidates(project(), task(0))[0]?.id, 0);
  assert.equal(candidates(project(), task(1))[0]?.id, 4);
});

test('早期保存的项目能打开，授权沿用', () => {
  const { studio: _studio, ...old } = demoProject();
  const p = migrate({ ...old, policy: 'auto' });
  assert.equal(p.studio.level, 3);
  assert.equal(p.studio.jobs.length, 3);
});

test('简报识别', () => {
  assert.equal(readDay('时间为2027年3月9日'), '2027-03-09');
  const found = extractBrief(
    '鲁源村春日亲子游，曲阜亲子家庭，预算 1.2 万元，想拍迎宾礼和带娃路线攻略。',
  );
  assert.equal(found.budget, 12000);
  assert.equal(found.people, '亲子家庭');
  assert.deepEqual(found.presets, [0, 1]);
  const text = '在青岛找 2 位会接戏的达人，报价不超 4500 元';
  assert.deepEqual(extractHunt(text), { city: '青岛', max: 4500, limit: 2 });
  assert.equal(targetFor(detectAbility(text), '0'), 'probe4');
});

test('字幕与抽帧', () => {
  const srt =
    '1\n00:00:02,030 --> 00:00:08,100\n开场\n\n2\n00:00:09,000 --> 00:00:10,200\n结束';
  assert.equal(parseCaptions(srt)[0]?.start, 2.03);
  assert.equal(
    parseCaptions('WEBVTT\n\n00:03.200 --> 00:07.500\n<em>作品</em>')[0]?.text,
    '作品',
  );
  assert.equal(cueHint('你看，应该这样放。', 'A02-04'), '纠正或示范');
  assert.equal(cueHint('排队用了10分钟', 'A08-03'), '用时或距离');
  assert.equal(
    frameDelta(new Uint8Array(32).fill(44), new Uint8Array(32).fill(89)),
    45,
  );
});

test('片段复核：通过后可交付，否决会拦住已选主推，撤销可恢复', () => {
  const clip = {
    source: '作品一',
    from: '00:18',
    to: '00:34',
    note: '孩子主动示范',
  };
  openFilm(0, 0, 0, 1);
  saveEvidence('yes', clip);
  assert.equal(job(1).checked[0], '已通过');
  finishJob(1);
  assert.equal(job(1).status, 'done');
  assert.equal(totalFee(project()), 10700);
  openFilm(0, 0, 0, 1);
  saveEvidence('no', clip);
  assert(!verdict(0).ok);
  assert(rosterIssues(project()).length > 0);
  assert.equal(project().asks[0]?.id, 0);
  undo();
  assert(verdict(0).ok);
});
test('片段复核：时间不合法不保存', () => {
  openFilm(0);
  for (const to of ['00:10', '99:59', '乱写'])
    saveEvidence('yes', { source: 'x', from: '00:18', to, note: 'n' });
  assert.equal(project().studio.proofs.length, 0);
});
test('伙伴库线索登记后仍须补证', () => {
  openFilm(13, 0, 0, 1);
  joinPool(13);
  assert(inPool(project(), 13));
  assert(!verdict(13).ok);
  saveVerification(13, {
    source: '证据一',
    source2: '证据一',
    note: 'x',
    user: 'y',
  });
  assert(!verdict(13).ok);
  saveVerification(13, {
    source: '证据一',
    source2: '证据二',
    note: '审核完毕',
    user: '项目负责人',
  });
  assert(verdict(13).ok);
});

test('寻人：停在额度边界，批准后继续，到人工复核停下', () => {
  toggleJob(2);
  tick();
  assert.equal(job(2).reason, 'cap');
  assert.equal(usedCost(project()), 6);
  raiseCap(2);
  tick();
  tick();
  assert.equal(usedCost(project()), 12);
  assert.equal(job(2).hits[0], 14);
  assert.equal(job(2).reason, 'review');
  tick();
  assert.equal(job(2).step, 3);
});
test('寻人：替补不重复，终止与任务换版后失效', () => {
  const id = hunt({});
  for (let i = 0; i < 3; i++) tick();
  assert(job(id).hits.includes(13));
  replaceHits(id);
  const next = job(id + 1);
  tick();
  tick();
  assert(!job(next.id).hits.some((x) => job(id).hits.includes(x)));
  stopJob(next.id);
  confirm();
  assert.equal(job(next.id).status, 'stop');
  saveTask(0, -1, { ...preset(0) });
  assert.equal(statusOf(project(), job(id)), 'old');
});
test('寻人：伙伴库停用后只查内部库，条件过严时提示缺口', () => {
  saveLedger(10, false);
  const id = hunt({});
  tick();
  tick();
  assert.equal(job(id).reason, 'scope');
  limitToOwnPool(id);
  tick();
  assert(!job(id).hits.includes(13));
  assert.equal(usedCost(project()), 6);
  const none = hunt({ city: '深圳', source: 'own' });
  tick();
  tick();
  assert.equal(job(none).reason, 'gap');
});
test('寻人：没找到人时继续再查，同一来源只计一次费', () => {
  saveLedger(99, true);
  const before = usedCost(project());
  const id = hunt({ city: '深圳' });
  tick();
  tick();
  assert.equal(job(id).reason, 'gap');
  for (let i = 0; i < 3; i++) {
    toggleJob(id);
    tick();
    assert.equal(job(id).reason, 'gap');
  }
  assert.equal(usedCost(project()), before + 6);
  const charges = project().studio.charges.filter((c) => c.job === id);
  assert.equal(charges.length, 1);
  assert.match(job(id).log.join(), /不再计费/);
});
test('寻人：动作和任务不一致时不启动', () => {
  const goal = searchExamples[1]?.goal ?? '';
  assert.equal(
    draftJob({
      goal,
      target: '0',
      city: '',
      limit: '3',
      max: '6000',
      source: 'mix',
      cap: '6',
    }),
    undefined,
  );
});
test('独立试搜不改变项目', () => {
  const id = hunt({
    goal: searchExamples[1]?.goal ?? '',
    target: 'probe4',
    max: '7000',
  });
  for (let i = 0; i < 3; i++) tick();
  assert.deepEqual(job(id).hits, [12, 7]);
  openFilm(12, 0, 0, id);
  saveEvidence('yes', {
    source: '街访',
    from: '00:16',
    to: '00:21',
    note: '接话',
  });
  assert.equal(job(id).checked[12], '已记录');
  openFilm(7, 0, 0, id);
  saveEvidence('no', {
    source: '角落',
    from: '00:14',
    to: '00:23',
    note: '没有回应对方',
  });
  assert.equal(project().asks.length, 0);
  collectProbe(id);
  assert.equal(job(id).status, 'done');
  assert.equal(project().tasks.length, 2);
  assert.equal(totalFee(project()), 10700);
});

test('授权等级：L1 停下等人，L4 对新缺口只补位一次且不动席位', () => {
  setLevel(1);
  const id = hunt({});
  tick();
  assert.equal(job(id).reason, 'manual');
  resetDemo();
  setLevel(4);
  saveDeal(0, deal('已婉拒', '5800'));
  assert.equal(project().studio.jobs.length, 4);
  assert(job(4).title.includes('自动补位'));
  assert.equal(job(4).source, 'own');
  assert.equal(task().lead, 0);
  for (let i = 0; i < 3; i++) tick();
  assert(!job(4).hits.includes(0));
  assert.equal(usedCost(project()), 6);
  saveNote('a', 'b', 0);
  assert.equal(project().studio.jobs.length, 4);
});
test('锁定的席位不自动补位，也不参与重排', () => {
  toggleLock(0);
  setLevel(4);
  saveDeal(0, deal('已婉拒', '5800'));
  assert.equal(project().studio.jobs.length, 3);
  assert.equal(planStrategy(project(), 0).best, null);
});

test('自荐：缺第二件作品不能核实，核实后进入自荐来源', () => {
  submitApplication(-1, application(''));
  const form = () => project().studio.forms[0];
  assert.equal(form()?.state, '待审核');
  approveApplication(0);
  assert.equal(form()?.state, '待审核');
  rejectApplication(0, '补第二条');
  assert.equal(form()?.state, '待补交');
  submitApplication(0, application('作品 B'));
  approveApplication(0);
  confirm();
  assert.equal(form()?.state, '已核实');
  assert.equal(project().pitches.length, 4);
  assert(!verdict(3).ok);
  const id = hunt({ source: 'forms' });
  tick();
  tick();
  assert.deepEqual(job(id).hits, [3]);
});

test('商务：报价用于试算，婉拒后不再入围', () => {
  saveMessage(0, '秘密草稿');
  assert.equal(project().studio.deals[0]?.message, '秘密草稿');
  saveDeal(0, deal('洽谈中', '4700', true));
  assert.equal(totalFee(project()), 9600);
  assert.equal(project().studio.deals[0]?.message, '秘密草稿');
  saveDeal(0, deal('已婉拒', '4700'));
  assert(!verdict(0).ok);
  assert.notEqual(planStrategy(project(), 0).best?.ids[0], 0);
});

test('组合推演：四种目标、换人与撤销', () => {
  const best = (k: number, cap?: number) =>
    planStrategy(project(), k, cap).best;
  assert.equal(best(3)?.cost, 7200);
  assert.equal(best(0, 9000)?.cost, 8400);
  assert.equal(best(2)?.ids[0], 2);
  assert.equal(best(1)?.ids[0], 0);
  saveFeedback(0, '换人', '调整一下');
  assert.equal(task().lead, 0);
  resolveComment(0);
  applyStrategy(0, 12000, 0);
  assert.notEqual(task().lead, 0);
  assert.equal(project().versions.length, 1);
  undo();
  assert.equal(task().lead, 0);
});

test('助手：按预算重排要先确认', () => {
  command('保留青禾和小满，预算降到9000元');
  assert.equal(getState().pending, null);
  assert(lastReply().includes('9,500'));
  command('预算降到9000元');
  assert.equal(getState().pending?.cost, 8400);
  assert.equal(totalFee(project()), 10700);
  dropPlan();
  assert.equal(getState().pending, null);
  command('两组人预算降到0.9万元');
  assert.equal(getState().pending?.cap, 9000);
  applyPlan();
  assert.equal(totalFee(project()), 8400);
  assert.equal(project().budget, 9000);
  undo();
  assert.equal(totalFee(project()), 10700);
});
test('助手：换掉指定的人、锁定任务', () => {
  command('不要青禾和小满');
  const plan = getState().pending;
  assert(plan && !plan.ids.includes(0) && !plan.alts.includes(0));
  dropPlan();
  command('锁定本条任务');
  assert(task().locked);
  command('预算降到 9,000 元');
  assert.equal(getState().pending, null);
  assert(lastReply().includes('500'));
  command('解锁本条任务');
  assert(!task().locked);
});
test('助手：获得授权后直接调整，预算不变', () => {
  setLevel(3 satisfies Level);
  command('按均播优化组合');
  command('优先节省费用');
  assert.equal(totalFee(project()), 7200);
  assert.equal(project().budget, 12000);
});
test('助手：查询、跳转和搜索', () => {
  command('查看待决策');
  assert.equal(getState().chat.at(-1)?.act?.label, '处理第一项');
  command('帮我找能接住 NPC 改词的街访达人');
  assert.equal(getState().page, 'hunt');
  assert(getState().hunt.draft.includes('NPC'));
  openFilm(0);
  command('解释当前片段');
  assert.equal(getState().chat.at(-1)?.act?.label, '复核此段');
  command('寻找同类达人');
  assert.equal(getState().page, 'hunt');
  command('为什么推荐这位');
  assert(lastReply().includes('青禾和小满'));
});

test('席位：主备互换、重复占位和缺证都有保护', () => {
  assign(1, 'lead');
  assert.deepEqual([task().lead, task().alt], [1, 0]);
  assign(4, 'alt');
  assign(3, 'alt');
  assert.deepEqual([task().lead, task().alt], [1, 0]);
  assert.equal(verdict(11).status, 'ban');
  saveVerification(3, {
    source: 'A',
    source2: 'B',
    note: '独立实测',
    user: '复核人',
  });
  assert(verdict(3).ok);
});

test('复核、交付、结案，再退回并恢复旧版', () => {
  go('roster');
  openNextReview();
  assert.equal(getState().sheet?.kind, 'review');
  advanceReview();
  assert.equal(project().stage, 'review');
  advanceReview();
  assert.equal(project().stage, 'approved');
  assert.equal(project().frozen[1], 386000);
  const result = {
    source: 'v',
    date: '2027-03-21',
    org: '52000',
    paid: '2400',
    ok: '通过',
    note: '通过',
  };
  saveResult(0, { ...result, full: '100' });
  assert.equal(project().results[1], undefined);
  saveResult(0, result);
  closeProject();
  assert.equal(project().stage, 'approved');
  saveResult(1, result);
  closeProject();
  assert.equal(project().stage, 'done');
  assert.equal(resultRows(project()).length, 3);
  assert(memories(getState().projects).some((x) => x.kind === '交付复盘'));
  backToDraft();
  confirm();
  assert.equal(project().stage, 'draft');
  assert.deepEqual(project().results, {});
  openVersion(0);
  confirm();
  assert.equal(totalFee(project()), 10700);
});

test('任务：采纳提案、确认三性、改简报后重选', () => {
  adoptPitch(1);
  const { sheet } = getState();
  assert(sheet?.kind === 'task');
  saveTask(-1, sheet.pitch, { ...sheet.initial, role: '攻略Vlog' });
  assert.equal(project().tasks.length, 2);
  saveTask(-1, sheet.pitch, sheet.initial);
  assert.equal(project().tasks.length, 3);
  assert.equal(project().pitches[1]?.state, '已采纳');
  const added = project().tasks.findIndex(
    (t) => t.title === sheet.initial.title,
  );
  assert.equal(task(added).lead, null);
  for (let k = 0; k < 3; k++) toggleCheck(added, k, true);
  assert(task(added).checks.every(Boolean));
  const { title, brief, people, city, date, goal } = project();
  saveBrief({ title, brief, people, city, date, goal, budget: 9999 });
  assert.equal(task(0).lead, 0);
  saveBrief({ title, brief, people, city, date, goal: '新目标', budget: 9999 });
  assert.equal(task(0).lead, null);
});
test('新项目要先确认任务，切换后互不影响', () => {
  const fields = {
    title: '新项目',
    brief: '自测',
    people: '亲子家庭',
    city: '曲阜',
    date: '2027-03-02',
    goal: '兴趣',
    budget: 6400,
  };
  startProject(fields, [0, 1]);
  assert.equal(project().title, '新项目');
  assert.equal(getState().page, 'brief');
  assert(rosterIssues(project()).length > 0);
  startProject(fields, []);
  assert(currentTask().provisional);
  switchProject(0);
  assert.equal(totalFee(project()), 10700);
});
test('反向策划进入创意征集', () => {
  saveReversePitch(0, { preset: '0', title: '互动任务', copy: '邀请游客参与' });
  assert.equal(getState().page, 'ideas');
  assert.equal(project().pitches[0]?.author, nameOf(0));
});

test('导出：公式转义，每行与表头等长', () => {
  const rows = rosterRows(project());
  assert(rows.every((r) => r.length === rows[0]?.length));
  assert(toCSV([['=1+1']]).includes("'=1+1"));
});
test('每个页面都能进入', () => {
  for (const page of Object.keys(pageNames) as Page[]) {
    go(page);
    assert.equal(getState().page, page);
  }
});
