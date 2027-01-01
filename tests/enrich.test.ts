import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { enrich } from '../scripts/enrich.ts';
import { openPage } from './mock-page.ts';

const asOf = '2027-01-01';
function sample(n: number, extra: Record<string, unknown> = {}) {
  return {
    达人编号: 'TEST' + n,
    平台: '抖音',
    抖音昵称: '假设' + n,
    抖音ID: '000' + n,
    主页链接: { link: 'https://v.douyin.com/synthetic' + n + '/' },
    历史档案备注: [
      {
        text:
          '【源库编号】Z' +
          n +
          '\n【等级标签】1-5万粉\n【历史出现】出现3次·涉及1个项目·来源文件1个\n【时间】首次2026-08-09 / 最近2026-09-01\n【涉及项目】内部项目(26/08)\n【历史备注】旧档期\n【曾用名】不可导出',
      },
    ],
    粉丝量: 200000,
    粉丝层级自动: { value: [{ text: '腰部20-100万' }] },
    原始内容类型: '旅游攻略',
    实际成交价: 5000,
    星图参考价: 6000,
    有效报价元: { value: [5000] },
    IP驻地: '全国',
    ...extra,
  };
}
const records = [
  sample(0),
  sample(1, { 实际成交价: null, 星图参考价: 4800, 原始内容类型: '探店' }),
  sample(2, { 星图参考价: null, 原始内容类型: '亲子日常', IP驻地: '—' }),
  sample(3, { 星图参考价: 5000, 原始内容类型: '城市品宣' }),
  sample(4, { 实际成交价: 5001, 星图参考价: 4200, 原始内容类型: '分享' }),
  sample(5, {
    历史档案备注: '【时间】首次2026-02-29 / 最近2027-01-03',
    实际成交价: 0,
    星图参考价: 0,
  }),
];
const keys = records.map((r) => String(r.达人编号));
const frozen = JSON.stringify(records);
const run = (data: unknown) =>
  execFileSync(process.execPath, ['scripts/enrich.ts', '--page'], {
    input: JSON.stringify(data),
    encoding: 'utf8',
  });

test('复询：冻结主键、日期与价格边界、字段来源和脱敏', () => {
  const rows = enrich(records, keys, asOf);
  assert.equal(frozen, JSON.stringify(records));
  assert.deepEqual(
    rows,
    enrich(
      [...records].reverse().map((fields) => ({ fields })),
      keys,
      asOf,
    ),
  );
  assert.throws(() => enrich(records.slice(1), keys, asOf));
  assert.throws(() => enrich(records, [...keys, ...keys.slice(1, 2)], asOf));
  assert.throws(() => enrich([...records, sample(0)], keys, asOf));
  assert.throws(() =>
    enrich([sample(0, { 平台: '其他' })], keys.slice(0, 1), asOf),
  );
  assert.throws(() => enrich(records, keys, '2027-02-29'));
  assert.deepEqual(
    rows.map((r) => r.pricing),
    [
      '双价跨预算',
      '仅星图参考',
      '仅历史成交',
      '双价在预算内',
      '重核入池条件',
      '重核入池条件',
    ],
  );
  assert.equal(rows[0]?.age, 122);
  assert.equal(rows[0]?.tierCheck, '超出旧区间');
  assert.deepEqual(rows[0]?.clues, ['旅游攻略']);
  assert.deepEqual(rows[1]?.clues, []);
  assert.equal(rows[1]?.ask, '现场体验');
  assert.equal(rows[2]?.ask, '亲子引导');
  assert.equal(rows[0]?.location, '泛范围');
  assert.equal(rows[2]?.location, '占位符');
  assert.equal(rows[0]?.projects, 1);
  assert.equal(rows[0]?.mentions, 3);
  assert.equal(rows[5]?.age, null);
  assert(
    rows.every((r) => r.permission === '未验证' && r.manual.includes('客源')),
  );
  assert(
    !/不可导出|内部项目|假设|douyin\.com|抖音ID/.test(JSON.stringify(rows)),
  );
  const fixture = run({ asOf, records, keys });
  assert(!fixture.includes('__DATA__'));
  assert(!fixture.includes('不可导出'));
  const malicious = sample(7, { 达人编号: '</script><img>' });
  assert(
    !run({ asOf, records: [malicious], keys: [malicious.达人编号] }).includes(
      '</script><img>',
    ),
  );
});

/** 载入页面，核对各筛选的数量、空结果和刷新后的进度。 */
function checkPage(
  html: string,
  expected: { rows: number; crossBudget: number; family: number },
): void {
  const { el, run: reload, data } = openPage(html);
  const shown = () => el('list').children.length;
  assert.equal(data.rows.length, expected.rows);
  assert.equal(shown(), Math.min(12, expected.rows));
  el('metrics').children[1]?.onclick();
  assert.equal(shown(), expected.crossBudget);
  el('reset').onclick();
  el('q').value = '亲子';
  el('q').oninput();
  assert.equal(shown(), expected.family);
  const box = el('review')
    .children.flatMap((x) => x.children)
    .find((x) => x.type === 'checkbox');
  assert(box);
  box.checked = true;
  box.onchange();
  reload();
  el('progress').selectedIndex = 2;
  el('progress').onchange();
  assert.equal(shown(), 1);
  el('reset').onclick();
  el('q').value = 'NO-MATCH-XX';
  el('q').oninput();
  assert.equal(shown(), 0);
}

test('复询页面：合成数据', () =>
  checkPage(run({ asOf, records, keys }), {
    rows: 6,
    crossBudget: 1,
    family: 1,
  }));

const privatePage = process.env.FOLLOWUP_PAGE;
test(
  '复询页面：本次 91 条私有批次',
  { skip: privatePage ? false : '未设置 FOLLOWUP_PAGE' },
  () =>
    checkPage(readFileSync(privatePage ?? '', 'utf8'), {
      rows: 91,
      crossBudget: 8,
      family: 3,
    }),
);
