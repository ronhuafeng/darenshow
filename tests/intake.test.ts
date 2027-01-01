import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { parseTable, toCSV } from '../src/domain/csv.ts';
import { totalFee } from '../src/domain/eligibility.ts';
import { metricCount, reachRate } from '../src/domain/format.ts';
import {
  checkRows,
  guessColumns,
  type ProofForm,
  sampleProof,
  today,
} from '../src/domain/intake.ts';
import {
  acceptImport,
  assessRow,
  clearPool,
  groupRows,
  importSample,
  pool,
  prepareImport,
  removeRow,
  reportRows,
  saveProof,
  setMapping,
  withdrawGrant,
} from '../web/state/intake.ts';
import { saveBrief } from '../web/state/projects.ts';
import {
  currentTask,
  getState,
  go,
  grants,
  project,
  resetDemo,
} from '../web/state/studio.ts';

// 授权要写进浏览器存储并读回一致才算登记。
const records = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => void records.set(k, v),
  },
});

const confirm = () => {
  const { sheet } = getState();
  assert(sheet?.kind === 'confirm');
  sheet.run();
};
const exported = () =>
  reportRows()
    .slice(1)
    .map((r) => r[8]);
const row = (i: number) => {
  const found = pool()[i];
  assert(found);
  return found;
};
const importText = (raw: string) => prepareImport(raw, 'own', today());

beforeEach(() => {
  resetDemo();
  go('connect', 0);
});

test('样例：逐行原因、补齐后可内审，缺一项就没有分', () => {
  importSample();
  const stage = getState().intakeStage;
  assert(stage);
  assert.deepEqual(
    checkRows(stage.table, stage.mapping).map((x) => x.issue),
    ['', '', '重复行', '平台非抖音或缺失', '编号疑似失真，请按文本重导'],
  );
  acceptImport();
  assert.equal(pool().length, 2);
  assert.equal(row(0).id, '00087031');
  assert.equal(assessRow(row(0)).score, null);
  const proof = sampleProof(0, currentTask());
  saveProof(0, proof);
  assert.equal(groupRows(pool()).ready.length, 1);
  const check = (patch: ProofForm) =>
    assessRow({ src: 'demo', proof: { ...row(0).proof, ...patch } });
  assert.equal(check({ plays: '100 200' }).score, null);
  assert.equal(check({ plays: Array(15).fill('0').join(' ') }).score, null);
  assert.equal(check({ s0: '' }).status, '待评分');
  assert.equal(check({ risk: 'ban' }).status, '风险否决');
  assert.equal(check({ risk: 'ban' }).score, null);
  assert.equal(check({ until: '2023-02-01' }).cpm, null);
  assert.equal(check({ rate: '' }).score, null);
  assert((check({ rate: '0' }).score ?? 0) > 70);
  assert.equal(check({ second: proof.first }).score, null);
  assert.equal(check({ span1: '00:35-00:09' }).score, null);
  assert.equal(check({ s0: '0', s1: '0' }).status, '未达 70 分');
  saveProof(1, proof);
  assert.deepEqual(row(1).proof, {});
  const report = reportRows();
  assert.equal(report.length, 2);
  assert.equal(report[0]?.length, report[1]?.length);
  assert.equal(parseTable(toCSV(report))[1]?.[8], '00087031');
});

test('名单按任务版本隔离，不写进浏览器存储和演示名单', () => {
  importSample();
  acceptImport();
  go('connect', 1);
  assert.equal(pool().length, 0);
  go('connect', 0);
  assert.equal(pool().length, 2);
  assert(![...records.values()].some((x) => x.includes('杉杉的假期')));
  assert.equal(totalFee(project()), 10700);
  removeRow(0);
  confirm();
  assert.equal(pool().length, 1);
  clearPool();
  confirm();
  assert.equal(pool().length, 0);
});

test('导入：保留前导零，异名暂缓，样例不与业务资料混用', () => {
  importText(
    '平台,抖音 ID,达人昵称,星图参考价\n抖音,00009873418967839139,"福,田",4500\n抖音,00ab123,=1+1,4300\n抖音,000001,老名,4700\n抖音,000001,新名,4900\n小红书,0033,小红书昵称,6000\n抖音,000123,<em>注入</em>,4300',
  );
  const stage = getState().intakeStage;
  assert(stage);
  assert.equal(stage.mapping.kind, 'old');
  assert.throws(() =>
    checkRows(stage.table, { ...stage.mapping, platform: -1 }),
  );
  acceptImport();
  assert.deepEqual(
    pool().map((x) => x.nick),
    ['福,田', '=1+1', '<em>注入</em>'],
  );
  assert.equal(row(0).id, '00009873418967839139');
  importSample();
  acceptImport();
  assert.equal(pool().length, 3);
});
test('导入：拒绝敏感列、错误标识类型和开放平台编号', () => {
  assert.throws(() => parseTable('昵称,星图ID,手机号\nAA,001,123'));
  assert.throws(() => parseTable('abc'));
  assert.throws(() => parseTable('昵称,星图ID\n"AA,001'));
  assert.equal(guessColumns(['抖音 UID', '达人昵称']).kind, 'uid');
  const map = { key: 0, name: 1, platform: -1 };
  assert.throws(() =>
    checkRows(
      [
        ['抖音号', '昵称'],
        ['abc', 'A'],
      ],
      { ...map, kind: 'uid' },
    ),
  );
  assert.throws(() =>
    checkRows(
      [
        ['Open_ID', '昵称'],
        ['abc', 'A'],
      ],
      { ...map, kind: 'dy' },
    ),
  );
  importSample();
  setMapping({ kind: 'star', key: -1, name: 2, platform: 0 });
  acceptImport();
  assert.equal(pool().length, 0);
});

test('指标：未提供不当作 0', () => {
  assert.equal(metricCount(''), '未提供');
  assert.equal(metricCount('0'), '0');
  assert.equal(reachRate('', 150), '不可算');
  assert.equal(reachRate('0', 150), '0%');
});

test('授权：未核实、过期、缺导出许可都不导出，撤权清除所有版本', () => {
  const seed = () => {
    importText(
      '平台,抖音ID,抖音昵称\n抖音,0000001,合成一\n抖音,0000002,合成二',
    );
    acceptImport();
  };
  seed();
  const first: ProofForm = {
    ...sampleProof(0, currentTask()),
    rights: 'G-ALPHA001',
  };
  const second: ProofForm = {
    ...sampleProof(1, currentTask()),
    rights: 'G-BRAVO002',
  };
  const bad: ProofForm[] = [
    { rights: '' },
    { rights: '已撤回' },
    { rights: '已过期' },
    { rights: '待确认' },
    { grantUntil: '' },
    { grantUntil: '2023-02-01' },
    { grantUntil: '2099-02-30' },
    { allowReview: '' },
    { allowReview: 'false' },
    { grantStatus: 'pending' },
    { grantStatus: 'revoked' },
    { checked: '' },
  ];
  for (const patch of bad) {
    saveProof(0, { ...first, ...patch });
    const a = assessRow(row(0));
    assert.deepEqual(
      [a.score, a.cpm, a.avg],
      [null, null, null],
      JSON.stringify(patch),
    );
    assert.deepEqual(exported(), []);
  }
  saveProof(0, first);
  assert.deepEqual(exported(), ['0000001']);
  for (const patch of bad.slice(0, 6)) {
    saveProof(0, { ...first, ...patch });
    assert.deepEqual(exported(), []);
  }
  saveProof(0, first);
  saveProof(1, { ...second, allowExport: '' });
  assert.equal(groupRows(pool()).ready.length, 2);
  assert.deepEqual(exported(), ['0000001']);
  assert(!toCSV(reportRows()).includes('合成二'));
  // 同一份授权不能靠补勾选扩大用途。
  saveProof(1, second);
  assert(!assessRow(row(1)).canExport);
  saveProof(1, { ...second, rights: 'G-DELTA004' });
  assert.deepEqual(exported(), ['0000001', '0000002']);
  saveProof(0, { ...first, risk: 'ban' });
  assert.deepEqual(exported(), ['0000002']);
  saveProof(0, first);
  const stale = row(0);

  // 换一个首发日，等于另一个适用范围。
  const { title, brief, people, city, goal, budget, date } = project();
  const keep = { title, brief, people, city, goal, budget };
  saveBrief({ ...keep, date: '2027-03-21' });
  go('connect', 0);
  seed();
  saveProof(0, first);
  withdrawGrant('g-alpha001', false);
  confirm();
  assert.equal(pool().length, 1);
  assert(!JSON.stringify(getState().intake).includes('合成一'));
  assert.equal(assessRow(stale).score, null);
  assert.equal(grants.blockReason(first, false, today()), '已撤权');
  saveProof(0, first);
  assert.deepEqual(row(0).proof, {});
  assert.equal(date, '2027-03-20');
  withdrawGrant('不是编号', false);
  assert.notEqual(getState().sheet?.kind, 'confirm');
});
