import assert from 'node:assert/strict';
import { test } from 'node:test';
import { govern } from '../scripts/govern.ts';

test('治理：平台范围、主键、冲突、题材与价格来源，不改动输入', () => {
  const row = (i: number, patch: Record<string, unknown> = {}) => ({
    平台: '抖音',
    达人编号: 'A' + i,
    抖音昵称: '样本' + i,
    抖音ID: '00' + i,
    粉丝量: 22,
    星图参考价: 5000,
    原始内容类型: '亲子攻略',
    ...patch,
  });
  const all = [
    row(1),
    row(2, { 平台: '小红书' }),
    row(3, { 抖音ID: '_3' }),
    row(4, { 抖音ID: '', 主页链接: { link: 'https://v.douyin.com/example/' } }),
    row(5, { 抖音ID: '' }),
    row(6, { 抖音ID: '001' }),
    row(7, { 抖音昵称: '样本8' }),
    row(8),
    row(9, { 实际成交价: 5100 }),
    row(10, { 星图参考价: 0 }),
    row(11, { 原始内容类型: '' }),
    row(12),
    row(13, { 抖音ID: '1e15' }),
    row(14, { 抖音ID: '014', 原始内容类型: '纯空白描述' }),
  ];
  const prior = JSON.stringify(all),
    out = govern(all);
  assert.equal(JSON.stringify(all), prior);
  assert.equal(out.length, 13);
  assert.deepEqual(govern(all.map((fields) => ({ fields }))), out);
  assert.deepEqual(
    out.map((x) => x.核查队列),
    [
      '核对同名或重复',
      '复核原始标识',
      '补ID·人工查链',
      '补源·回查历史',
      '核对同名或重复',
      '核对同名或重复',
      '核对同名或重复',
      '复询预算与规格',
      '补价格',
      '补题材',
      '优先核实档期与授权',
      '复核原始标识',
      '优先核实档期与授权',
    ],
  );
  assert(out.every((x) => x.处理权限 === '未验证·禁止评分和导出'));
  assert.equal(out[0]?.题材线索, '亲子、路线与攻略');
  assert(!JSON.stringify(out).includes('样本'));
  assert(!JSON.stringify(out).includes('https:'));
  assert.throws(() => govern([row(1), row(1)]));
  assert.throws(() => govern([row(1, { 达人编号: '' })]));
  const batch = Array.from({ length: 617 }, (_, i) =>
    row(i, { 平台: i < 501 ? '抖音' : '小红书' }),
  );
  assert.equal(govern(batch).length, 501);
});
