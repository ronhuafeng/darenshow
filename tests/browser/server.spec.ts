import { type Browser, expect, type Page, test } from '@playwright/test';
import { DEV_PASSWORD, devUsers } from '../../src/server/seed.ts';

/** 没登录、没权限和冲突时的状态码是预期的，其余报错都算失败。 */
function watch(page: Page): void {
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of (401|403|409|422)/.test(m.text()))
      problems.push(m.text());
  });
}
let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  watch(page);
});
test.afterEach(() => expect(problems).toEqual([]));

const sheet = (page: Page) => page.getByRole('dialog');
async function signIn(page: Page, who: keyof typeof devUsers): Promise<void> {
  await page.goto('/#tasks');
  await page.getByLabel('邮箱').fill(devUsers[who]);
  await page.getByLabel('密码').fill(DEV_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByLabel('助手', { exact: true })).toBeVisible();
}
/** 每个测试新建自己的项目，两条任务都已确认。 */
async function ownProject(page: Page): Promise<{ id: number; title: string }> {
  const title = '流程测试 ' + Math.random().toString(36).slice(2, 8);
  const post = async (url: string, data: object) =>
    (await (await page.request.post(url, { data })).json()) as { id: number };
  const { id } = await post('/v1/projects', {
    brief: {
      title,
      brief: '自测',
      people: '亲子家庭',
      city: '曲阜',
      date: '2027-03-20',
      goal: '兴趣',
      budget: 12000,
    },
    templates: [0, 1],
  });
  for (const uid of [1, 2])
    for (const check of [0, 1, 2])
      await post(`/v1/projects/${id}/operations/confirm_check`, {
        input: { uid, check, value: true },
      });
  await openOwn(page, title);
  return { id, title };
}
async function openOwn(page: Page, title: string): Promise<void> {
  await page.reload();
  await page.locator('.project').click();
  await sheet(page).getByRole('button', { name: title }).click();
  await expect(page.locator('.project')).toContainText(title);
}
async function another(browser: Browser, title: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  watch(page);
  await signIn(page, 'admin');
  await openOwn(page, title);
  return page;
}
const visit = (page: Page, slug: string) =>
  page.evaluate((x) => void (location.hash = x), slug);

test('登录：密码不对时说明，退出后页面不留内容', async ({ page, isMobile }) => {
  await page.goto('/#roster');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '登录达人绣',
  );
  await page.getByLabel('邮箱').fill(devUsers.operator);
  await page.getByLabel('密码').fill('wrong');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('alert')).toHaveText('邮箱或密码不对。');
  await page.getByLabel('密码').fill(DEV_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '方案与提报',
  );
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '方案与提报',
  );
  if (isMobile) await page.getByRole('button', { name: '更多' }).click();
  await page.getByRole('button', { name: /小林/ }).click();
  await sheet(page).getByRole('button', { name: '退出登录' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '登录达人绣',
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe('{}');
});

test('只读成员改不了，并得到说明', async ({ page }) => {
  await signIn(page, 'viewer');
  await visit(page, 'ledger');
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByText(/你的角色不能做这件事/)).toBeVisible();
});

test('两个人同时改：实时看到对方的修改，冲突时不覆盖、不丢草稿', async ({
  page,
  browser,
}) => {
  await signIn(page, 'admin');
  const { title, id } = await ownProject(page);
  const other = await another(browser, title);
  await visit(page, 'brief');
  await page
    .getByRole('button', { name: /编辑简报|编辑项目|修改/ })
    .first()
    .click();
  await sheet(page).getByLabel('目标人群').fill('我的草稿');
  await other.request.post(`/v1/projects/${id}/operations/lock_task`, {
    data: { input: { uid: 1, locked: false } },
  });
  await page.waitForTimeout(1200);
  await sheet(page).locator('button[type=submit]').click();
  await expect(page.getByText(/内容刚被更新/)).toBeVisible();
  await expect(sheet(page).getByLabel('目标人群')).toHaveValue('我的草稿');
  await sheet(page).locator('button[type=submit]').click();
  await expect(sheet(page)).toHaveCount(0);
  await visit(other, 'brief');
  await expect(other.getByRole('main')).toContainText('我的草稿');
  await other.context().close();
});

test('寻人在后台推进，关掉页面也继续', async ({ page, browser }) => {
  await signIn(page, 'admin');
  const { id, title } = await ownProject(page);
  const post = await page.request.post(
    `/v1/projects/${id}/operations/start_hunt`,
    { data: { input: { uid: 1, goal: '反过来教爸妈', max: 6000 } } },
  );
  expect(post.ok()).toBe(true);
  await page.goto('about:blank');
  await page.waitForTimeout(8000);
  const later = await another(browser, title);
  await expect(later.getByRole('heading', { level: 1 })).toHaveText(
    '1 件事等你决定',
  );
  await later.context().close();
});

test('抖音样例：保存在服务端，刷新后还在', async ({ page }) => {
  await signIn(page, 'admin');
  await ownProject(page);
  await visit(page, 'douyin');
  await page.getByRole('button', { name: '试用 5 行样例' }).click();
  await sheet(page).getByRole('button', { name: '导入可用行' }).click();
  await page.getByRole('button', { name: '核验资料' }).first().click();
  await sheet(page).getByRole('button', { name: '填入模拟凭证' }).click();
  await sheet(page).getByRole('button', { name: '保存核验' }).click();
  await expect(page.getByText('已保存 · 可内审')).toBeVisible();
  await page.reload();
  await expect(page.getByText('杉杉的假期').first()).toBeVisible();
});

test('撤权：别人开着的页面随即移除，核对不了授权就不导出', async ({
  page,
  browser,
}) => {
  await signIn(page, 'admin');
  const { title, id } = await ownProject(page);
  await visit(page, 'douyin');
  await page.getByRole('button', { name: '试用 5 行样例' }).click();
  await sheet(page).getByRole('button', { name: '导入可用行' }).click();
  await page.getByRole('button', { name: '核验资料' }).first().click();
  await sheet(page).getByRole('button', { name: '填入模拟凭证' }).click();
  // 撤过的编号不能再用，每次换一个。
  const grant = `G-FLOW${id}${Date.now()}`;
  await sheet(page).getByLabel('授权编号').fill(grant);
  await sheet(page).getByRole('button', { name: '保存核验' }).click();
  await expect(page.getByText('已保存 · 可内审')).toBeVisible();

  const other = await another(browser, title);
  await visit(other, 'douyin');
  const row = other.getByText('杉杉的假期').first();
  await expect(row).toBeVisible();
  const download = other.waitForEvent('download');
  await other.getByRole('button', { name: '导出核验清单' }).click();
  await download;
  // 读不到最新授权时不导出。
  await other.route('**/intake', (r) => r.fulfill({ status: 403, json: {} }));
  await other.getByRole('button', { name: '导出核验清单' }).click();
  await expect(other.getByText(/没能核对最新授权/)).toBeVisible();
  await other.unroute('**/intake');

  await other.getByRole('button', { name: '查看依据' }).click();
  await expect(sheet(other)).toContainText('杉杉的假期');
  await page.request.post(`/v1/projects/${id}/intake/withdraw`, {
    data: { grant, demo: true },
  });
  await expect(sheet(other)).toContainText('这条记录已不在名单里');
  await sheet(other).getByRole('button', { name: '关闭' }).last().click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText('杉杉的假期')).toHaveCount(0);
  await other.context().close();
});

test('助手：提议先等确认，应用后可以撤销', async ({ page }) => {
  await signIn(page, 'admin');
  const { id } = await ownProject(page);
  await page.request.post(`/v1/projects/${id}/operations/apply_lineup`, {
    data: { input: { ids: [0, 4], alts: [1, 5], budget: 12000 } },
  });
  await visit(page, 'roster');
  const say = page.getByLabel('助手', { exact: true });
  await say.fill('把这条任务锁定');
  await say.press('Enter');
  const card = page.getByRole('region', { name: /待确认/ });
  await expect(card).toBeVisible({ timeout: 15000 });
  const locked = page.getByRole('button', { name: '已锁定', exact: true });
  await expect(locked).toHaveCount(0);
  await card.getByRole('button', { name: '应用' }).click();
  await expect(locked).toHaveCount(1);
  await expect(card).toHaveCount(0);
  await page.locator('.toast').getByRole('button', { name: '撤销' }).click();
  await expect(locked).toHaveCount(0);
});

test('服务中断时如实说明，不改用演示数据', async ({ page }) => {
  await page.route('**/v1/session', (r) => r.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '连不上服务',
  );
  await page.unroute('**/v1/session');
  await page.getByRole('button', { name: '再试一次' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '登录达人绣',
  );
  problems = problems.filter((x) => !x.includes('ERR_FAILED'));
});

test('达人库：导入、登记授权、记作品和回复，另一边随即更新', async ({
  page,
  browser,
}) => {
  await signIn(page, 'admin');
  const { title } = await ownProject(page);
  const other = await another(browser, title);
  const account = '7' + Math.random().toString().slice(2, 10);
  const name = '流程达人' + account.slice(-4);

  await visit(page, 'people');
  await page.getByRole('button', { name: '导入名单' }).click();
  await sheet(page)
    .getByLabel('贴入表格，含表头')
    .fill(`平台,星图ID,昵称\n抖音,${account},${name}\n抖音,${account},${name}`);
  await sheet(page).getByRole('button', { name: '核对字段' }).click();
  await expect(sheet(page)).toContainText('这张表里出现过');
  await sheet(page).getByRole('button', { name: '导入 1 人' }).click();
  await expect(sheet(page)).toContainText('名单已处理');
  await sheet(page).getByRole('button', { name: '完成' }).click();

  await page.getByRole('button', { name: /^全部 \d+$/ }).click();
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(sheet(page)).toContainText('登记有效授权前');
  await sheet(page).getByRole('button', { name: '登记授权' }).click();
  await sheet(page)
    .getByLabel(/授权编号/)
    .fill('G-W' + account);
  await sheet(page).getByLabel('有效到').fill('2099-12-31');
  await sheet(page).getByLabel('已核对账号归属和授权凭证').check();
  await sheet(page).getByLabel('授权明确允许内部评估').check();
  await sheet(page).getByRole('button', { name: '保存' }).click();
  await expect(sheet(page)).toContainText('还缺 2 件原作');

  await visit(other, 'people');
  const row = other.locator('.matchRow', { hasText: name });
  await expect(row).toContainText('还有 5 件事不知道');

  for (const work of ['W-1', 'W-2']) {
    await sheet(page).getByRole('button', { name: '记下看过的作品' }).click();
    await sheet(page)
      .getByLabel(/作品编号/)
      .fill(work);
    await sheet(page).getByLabel('时间段').fill('00:08–00:24');
    await sheet(page)
      .getByLabel(/看到了什么/)
      .fill('孩子自己说出理由');
    await sheet(page).getByLabel('结论').selectOption('yes');
    await sheet(page).getByRole('button', { name: '保存' }).click();
    await expect(sheet(page)).toContainText(work);
  }
  await sheet(page).getByRole('button', { name: '记下对方的回复' }).click();
  await sheet(page).getByLabel('报价（元）').fill('4800');
  await sheet(page).getByLabel('报价包含什么').fill('一条短视频');
  await sheet(page).getByLabel('最早可拍日期').fill('2027-02-01');
  await sheet(page).getByLabel('报价和档期有效到').fill('2099-12-31');
  await sheet(page)
    .getByLabel(/愿不愿意接/)
    .selectOption('yes');
  await sheet(page)
    .getByLabel(/有没有竞品冲突/)
    .selectOption('no');
  await sheet(page).getByRole('button', { name: '保存' }).click();
  await expect(sheet(page)).toContainText('2 件原作里看到了');
  await expect(row.locator('.badge')).toHaveText('符合');

  // 改了上限，立刻看出谁不合适。
  await other.getByLabel(/单条最高价/).fill('4000');
  await expect(row.locator('.badge')).toHaveText('不符合');
  await expect(row).toContainText('上限');

  // 撤权后两边都看不到。
  await sheet(page).getByRole('button', { name: '撤销这份授权' }).click();
  await sheet(page).getByRole('button', { name: '撤销授权' }).click();
  await expect(row).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('达人库：只读成员看不到，读取失败可以重试', async ({ page }) => {
  await signIn(page, 'viewer');
  await visit(page, 'people');
  await expect(page.getByRole('main')).toContainText('只读成员看不到达人库');
  await page.context().clearCookies();
  await page.reload();
  await signIn(page, 'operator');
  // 422 不算意外报错，借它模拟一次失败。
  await page.route('**/v1/people', (r) => r.fulfill({ status: 422, json: {} }));
  await visit(page, 'people');
  await expect(page.getByRole('main')).toContainText('没能读到达人库');
  await page.unroute('**/v1/people');
  await page.getByRole('button', { name: '再试一次' }).click();
  await expect(page.getByRole('main')).not.toContainText('没能读到达人库');
});
