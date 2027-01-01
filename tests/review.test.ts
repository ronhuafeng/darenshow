import assert from 'node:assert/strict';
import { test } from 'node:test';
import { govern } from '../scripts/govern.ts';
import { review } from '../scripts/review.ts';
import { openPage } from './mock-page.ts';

test('治理工作台：筛选、翻页、总数和刷新后的进度', () => {
  const input = Array.from({ length: 501 }, (_, n) => ({
    平台: '抖音',
    达人编号: 'A' + n,
    抖音ID: '00' + n,
    抖音昵称: '示例' + n,
    星图参考价: n < 91 ? 5000 : 6000,
    原始内容类型: n < 9 ? '亲子' : '旅行',
  }));
  const rows = govern(input);
  assert.throws(() => review(input as never, '2027-01-01'));
  assert.throws(() => review([...rows, ...rows.slice(0, 1)], '2027-01-01'));
  const { el, run } = openPage(review(rows, '2027-01-01'));
  const shown = () => el('grid').children;
  const summary = () => el('summary').textContent;
  assert.equal(shown().length, 35);
  assert(summary().includes('501 / 501'));
  el('queues').children[0]?.onclick();
  assert(summary().includes('91 / 501'));
  el('next').onclick();
  el('next').onclick();
  assert.equal(shown().length, 21);
  el('reset').onclick();
  el('find').value = '亲子';
  el('find').oninput();
  assert.equal(shown().length, 9);
  const select = shown()[0]?.children[7]?.children[0];
  assert(select);
  select.value = '已复核';
  select.onchange();
  run();
  assert(summary().includes('已复核 1'));
  el('status').value = '已复核';
  el('status').selectedIndex = 3;
  el('status').onchange();
  assert.equal(shown().length, 1);
});
