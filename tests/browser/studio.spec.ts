import { expect, type Page, test } from '@playwright/test';

/** 任何未捕获的错误或控制台报错都算失败。 */
test.beforeEach(({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  test.info().annotations.push({ type: 'problems' });
  Object.assign(page, { problems });
});
test.afterEach(({ page }) => {
  expect((page as Page & { problems: string[] }).problems).toEqual([]);
});

const sheet = (page: Page) => page.getByRole('dialog');

const places: [string, string][] = [
  ['tasks', '智能体任务中心'],
  ['discover', '主动寻人'],
  ['video', '视频理解'],
  ['brief', '需求诊断'],
  ['match', '达人匹配'],
  ['roster', '方案与提报'],
  ['deals', '商务跟进'],
  ['results', '交付复盘'],
  ['creators', '达人档案'],
  ['ideas', '创意征集'],
  ['memory', '组织记忆'],
  ['tags', '标签与案例'],
  ['douyin', '抖音数据接入'],
  ['ledger', '数据与权限'],
];
for (const [slug, title] of places)
  test(`${title}能从地址打开，不横向溢出`, async ({ page }) => {
    await page.goto('/#' + slug);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

test('后退回到上一页，刷新后修改还在', async ({ page }) => {
  await page.goto('/#roster');
  await page.getByRole('button', { name: '锁定', exact: true }).first().click();
  await expect(
    page.getByRole('button', { name: '已锁定', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: '已锁定', exact: true }),
  ).toBeVisible();
  await page.evaluate(() => (location.hash = 'ideas'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('创意征集');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '方案与提报',
  );
});

test('弹窗：Esc 关闭，焦点回到打开它的按钮', async ({ page }) => {
  await page.goto('/#match');
  const opener = page.getByRole('button', { name: '详情' }).first();
  await opener.click();
  await expect(sheet(page)).toContainText('六维评分');
  await sheet(page)
    .getByRole('button', { name: /原作 2/ })
    .click();
  await expect(sheet(page)).toContainText('再教妈妈做一次');
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await expect(opener).toBeFocused();
});

test('寻人：从描述识别条件，自动推进到人工复核', async ({ page }) => {
  await page.goto('/#discover');
  await page
    .getByLabel('想找的动作')
    .fill('在青岛找 2 位会接戏的达人，报价不超 4500 元');
  await expect(page.getByLabel('单条最高价（元）')).toHaveValue('4500');
  await expect(page.getByLabel(/城市/)).toHaveValue('青岛');
  await page.getByRole('button', { name: '启动寻人任务' }).click();
  await expect(page.getByText('4').first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: '复核视频' }).first(),
  ).toBeVisible({ timeout: 12000 });
});

test('视频：复核片段写进任务', async ({ page }) => {
  await page.goto('/#tasks');
  await page.getByRole('button', { name: '复核视频' }).first().click();
  await expect(page.getByText('孩子主动纠正妈妈的手势').first()).toBeVisible();
  await page.getByRole('button', { name: '复核此段' }).first().click();
  await sheet(page).getByRole('button', { name: '认可片段' }).click();
  await sheet(page).getByRole('button', { name: '保存复核' }).click();
  await expect(sheet(page)).toContainText('交付 1 位已复核候选');
});

test('内部复核：三项核实后确认并冻结名单', async ({ page }) => {
  await page.goto('/#roster');
  for (const [open, done] of [
    ['发起内部复核', '进入复核'],
    ['模拟负责人确认', '确认并冻结名单'],
  ] as const) {
    await page.getByRole('button', { name: open }).click();
    for (const box of await sheet(page).getByRole('checkbox').all())
      await box.check();
    await sheet(page).getByRole('button', { name: done }).click();
  }
  await expect(page.getByText(/提案已确认/)).toBeVisible();
});

test('客户视角不出现报价、评分和内部记录', async ({ page }) => {
  await page.goto('/#deals');
  await page.getByRole('button', { name: '跟进', exact: true }).first().click();
  await sheet(page).getByLabel('沟通摘要或婉拒原因').fill('内部报价测试');
  await sheet(page).getByRole('button', { name: '保存跟进' }).click();
  await page.goto('/#roster');
  await page.getByRole('button', { name: '客户评审' }).click();
  const text = await sheet(page).innerText();
  for (const secret of [
    '内部报价测试',
    '报价',
    '匹配分',
    '粉丝画像',
    '预算',
    '¥',
  ])
    expect(text).not.toContain(secret);
});

test('抖音样例：导入、填凭证、保存后可内审', async ({ page }) => {
  await page.goto('/#douyin');
  await page.getByRole('button', { name: '试用 5 行样例' }).click();
  await expect(sheet(page)).toContainText('可导入 2 行');
  await sheet(page).getByRole('button', { name: '导入可用行' }).click();
  await page.getByRole('button', { name: '核验资料' }).first().click();
  await sheet(page).getByRole('button', { name: '填入模拟凭证' }).click();
  await sheet(page).getByRole('button', { name: '保存核验' }).click();
  await expect(page.getByText('已保存 · 可内审')).toBeVisible();
  await page.reload();
  await expect(page.getByText('杉杉的假期')).toHaveCount(0);
});

test('助手：快捷键打开，预览后应用，再撤销', async ({ page }) => {
  await page.goto('/#match');
  await page.keyboard.press('Control+k');
  const say = page.getByLabel('给达人绣助手指令');
  await expect(say).toBeFocused();
  await say.fill('预算降到 9000 元');
  await say.press('Enter');
  await page.getByRole('button', { name: '应用方案' }).click();
  await expect(page.getByText('/ ¥9,000').first()).toBeVisible();
  await page.getByRole('button', { name: '撤销变更' }).click();
  await expect(page.getByText('/ ¥12,000').first()).toBeVisible();
});

test('以图找人：按画面相似度重排', async ({ page }) => {
  await page.goto('/#match');
  await page.getByRole('button', { name: '上传参考图或找相似画面' }).click();
  await sheet(page)
    .getByRole('button', { name: '用第 2 张参考图检索' })
    .click();
  await expect(page.getByText(/按参考素材的色彩相似度排列/)).toBeVisible();
});
