import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { totalFee } from '../src/domain/eligibility.ts';
import { sampleProof, today } from '../src/domain/intake.ts';
import type { Project } from '../src/domain/project.ts';
import { migrate } from '../src/server/db.ts';
import { startWorker } from '../src/server/worker.ts';
import { type Kit, startKit, testDb } from './server-kit.ts';

let kit: Kit;
before(async () => {
  kit = await startKit();
});
after(() => kit.close());

/** 每个测试用自己的项目，互不影响。 */
async function fresh() {
  const admin = await kit.signIn('admin');
  const { body } = await admin.call<{ id: number }>('POST', '/v1/projects', {
    brief: {
      title: '测试项目',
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
      await admin.act(body.id, 'confirm_check', { uid, check, value: true });
  const { body: done } = await admin.act(body.id, 'apply_lineup', {
    ids: [0, 4],
    alts: [1, 5],
    budget: 12000,
  });
  return { admin, id: body.id, version: done.version };
}
async function mcp(admin: Awaited<ReturnType<Kit['signIn']>>, id: number) {
  const { body } = await admin.call<{ token: string }>(
    'POST',
    `/v1/projects/${id}/tokens`,
    { name: '测试' },
  );
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(kit.origin() + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + body.token } },
    }),
  );
  const use = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const [first] = r.content as { text: string }[];
    return { failed: !!r.isError, text: first?.text ?? '' };
  };
  const names = async () => (await client.listTools()).tools.map((t) => t.name);
  return { client, use, names };
}

test('迁移：升级、回滚、再升级', async () => {
  const db = await testDb();
  await migrate(db);
  await db.query("insert into organizations (name) values ('x')");
  await migrate(db, 0);
  await assert.rejects(db.query('select 1 from organizations'));
  await migrate(db);
  assert.equal((await db.query('select 1 from organizations')).length, 0);
  await db.close();
});

test('未登录 401，密码错不说明原因，登出后立即失效', async () => {
  const anonymous = await kit.app.inject('/v1/projects');
  assert.equal(anonymous.statusCode, 401);
  const wrong = await kit.app.inject({
    method: 'POST',
    url: '/v1/session',
    payload: { email: 'nobody@example.test', password: 'x' },
  });
  assert.equal(wrong.statusCode, 401);
  const viewer = await kit.signIn('viewer');
  assert.equal((await viewer.call('GET', '/v1/session')).status, 200);
  await viewer.call('DELETE', '/v1/session');
  assert.equal((await viewer.call('GET', '/v1/session')).status, 401);
});

test('隔离：别的组织和没参与的项目都是 404', async () => {
  const [operator, outsider, admin] = await Promise.all([
    kit.signIn('operator'),
    kit.signIn('outsider'),
    kit.signIn('admin'),
  ]);
  const list = async (who: typeof admin) =>
    (await who.call<{ project: Project }[]>('GET', '/v1/projects')).body.map(
      (x) => x.project.id,
    );
  assert.deepEqual(await list(operator), [1]);
  assert.deepEqual(await list(outsider), [3]);
  assert((await list(admin)).includes(2));
  for (const url of ['', '/intake', '/agent', '/events'])
    for (const [who, id] of [
      [operator, 2],
      [outsider, 1],
      [admin, 3],
    ] as const)
      assert.equal(
        (await who.call('GET', `/v1/projects/${id}${url}`)).status,
        404,
      );
  const move = await outsider.act(1, 'lock_task', { uid: 1, locked: true });
  assert.equal(move.status, 404);
  const other = await outsider.call('POST', '/v1/session/organization', {
    organization: 1,
  });
  assert.equal(other.status, 404);
});

test('角色：只读、评审、运营、管理员各有边界', async () => {
  const [viewer, reviewer, operator] = await Promise.all([
    kit.signIn('viewer'),
    kit.signIn('reviewer'),
    kit.signIn('operator'),
  ]);
  const lock = { uid: 1, locked: false };
  assert.equal((await viewer.act(1, 'lock_task', lock)).status, 403);
  assert.equal((await viewer.call('GET', '/v1/projects/1/intake')).status, 403);
  assert.equal((await reviewer.act(1, 'lock_task', lock)).status, 403);
  assert.equal((await operator.act(1, 'lock_task', lock)).status, 200);
  assert.equal((await operator.act(1, 'set_level', { level: 4 })).status, 403);
  assert.equal((await operator.call('GET', '/v1/members')).status, 403);
  const say = { uid: 1, verdict: '认可', note: '可以' } as const;
  assert.equal((await viewer.act(1, 'save_feedback', say)).status, 200);
});

test('停用成员后，旧会话的下一次请求就被拒绝', async () => {
  const admin = await kit.signIn('admin');
  const member = {
    email: 'temp@example.test',
    name: '临时',
    role: 'operator',
    projects: [1],
  };
  const made = await admin.call('POST', '/v1/members', {
    ...member,
    password: 'darenshow-local-only',
  });
  assert.equal(made.status, 200);
  const login = await kit.app.inject({
    method: 'POST',
    url: '/v1/session',
    payload: { email: member.email, password: 'darenshow-local-only' },
  });
  const cookies = Object.fromEntries(
    login.cookies.map((c) => [c.name, c.value]),
  );
  const look = () => kit.app.inject({ url: '/v1/projects/1', cookies });
  assert.equal((await look()).statusCode, 200);
  await admin.call('POST', '/v1/members', { ...member, projects: [] });
  assert.equal((await look()).statusCode, 404);
  await admin.call('POST', '/v1/members', { ...member, disabled: true });
  assert.equal((await look()).statusCode, 401);
});

test('并发：后提交的人得到冲突提示，重复提交只生效一次', async () => {
  const { admin, id, version } = await fresh();
  const [a, b] = await Promise.all([
    admin.act(id, 'save_version', { title: '甲' }, { version }),
    admin.act(id, 'save_version', { title: '乙' }, { version }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  const key = 'same-key';
  await admin.act(id, 'save_version', { title: '丙' }, { key });
  const again = await admin.act(id, 'save_version', { title: '丙' }, { key });
  assert.equal(
    again.body.project.versions.filter((v) => v.title === '丙').length,
    1,
  );
});

test('不满足条件时什么都不改，并说明原因', async () => {
  const { admin, id, version } = await fresh();
  const r = await admin.act(id, 'assign_seat', { uid: 1, seat: 'lead', id: 3 });
  assert.equal(r.status, 422);
  assert.match(r.body.error?.message ?? '', /入围条件/);
  const bad = await admin.act(id, 'assign_seat', {
    uid: 1,
    seat: 'lead',
    id: 999,
  });
  assert.equal(bad.status, 422);
  const now = await admin.call('GET', `/v1/projects/${id}`);
  assert.equal(now.body.version, version);
});

test('撤销：只撤自己的，后台已发生的取数保留', async () => {
  const admin = await kit.signIn('admin');
  const operator = await kit.signIn('operator');
  await operator.act(1, 'save_version', { title: '运营存的' });
  const refused = await admin.call('POST', '/v1/projects/1/undo');
  assert.equal(refused.status, 422);
  assert.equal(
    (await operator.call('POST', '/v1/projects/1/undo')).status,
    200,
  );

  const { id } = await fresh();
  const hunt = { uid: 1, goal: '反过来教爸妈', max: 6000 };
  await admin.act(id, 'start_hunt', hunt);
  await admin.act(id, 'add_note', { title: '记', body: '录', uid: null });
  await kit.drain();
  const undone = await admin.call('POST', `/v1/projects/${id}/undo`);
  const { studio } = undone.body.project;
  assert.equal(studio.notes.length, 0);
  assert.equal(studio.jobs[0]?.status, 'wait');
  assert.equal(studio.charges[0]?.amount, 6);
  const started = await admin.call('POST', `/v1/projects/${id}/undo`);
  assert.match(started.body.error?.message ?? '', /终止/);
});

test('寻人：两个进程同时领取不重复计费，中断后接着做', async () => {
  const { admin, id } = await fresh();
  await admin.act(id, 'start_hunt', {
    uid: 1,
    goal: '反过来教爸妈',
    max: 6000,
  });
  // 模拟一个进程领走后崩溃：租约到期前别人不能动。
  await kit.db.query(
    "update job_runs set worker = 'dead', lease_until = now() + interval '1 hour' where project = $1",
    [id],
  );
  assert.equal(await kit.worker.once(), false);
  await kit.db.query(
    "update job_runs set lease_until = now() - interval '1 second' where project = $1",
    [id],
  );
  const second = startWorker(kit.db, { auto: false, delay: 0 });
  for (let i = 0; i < 5; i++)
    await Promise.all([kit.worker.once(), second.once()]);
  await second.stop();
  const { body } = await admin.call('GET', `/v1/projects/${id}`);
  const { jobs, charges } = body.project.studio;
  assert.equal(jobs[0]?.reason, 'review');
  assert.equal(charges.length, 1);
  assert.equal(charges[0]?.amount, 6);
});
test('寻人：暂停后后台不再推进', async () => {
  const { admin, id } = await fresh();
  await admin.act(id, 'start_hunt', {
    uid: 1,
    goal: '反过来教爸妈',
    max: 6000,
  });
  await kit.worker.once();
  await admin.act(id, 'pause_hunt', { job: 1 });
  await kit.drain();
  const { body } = await admin.call('GET', `/v1/projects/${id}`);
  assert.equal(body.project.studio.jobs[0]?.step, 1);
  assert.equal(body.project.studio.charges.length, 0);
});
test('寻人：任务换版后停下，不再写入记录，撤销换版后接着做', async () => {
  const { admin, id } = await fresh();
  await admin.act(id, 'start_hunt', {
    uid: 1,
    goal: '反过来教爸妈',
    max: 6000,
  });
  const queued = async () =>
    (await kit.db.query('select 1 from job_runs where project = $1', [id]))
      .length;
  assert.equal(await queued(), 1);
  const changed = await admin.act(id, 'save_brief', {
    title: '测试项目',
    brief: '自测',
    people: '亲子家庭',
    city: '济南',
    date: '2027-03-20',
    goal: '兴趣',
    budget: 12000,
  });
  assert.equal(changed.status, 200);
  assert.equal(await queued(), 0);
  // 升级前已经排在队列里的，领取后也只清掉，不写记录。
  await kit.db.query('insert into job_runs (project, job) values ($1, 1)', [
    id,
  ]);
  await kit.drain();
  assert.equal(await queued(), 0);
  const now = await admin.call('GET', `/v1/projects/${id}`);
  assert.equal(now.body.version, changed.body.version);
  assert.equal(now.body.project.studio.charges.length, 0);

  await admin.call('POST', `/v1/projects/${id}/undo`);
  assert.equal(await queued(), 1);
  await kit.drain();
  const after = await admin.call('GET', `/v1/projects/${id}`);
  assert.equal(after.body.project.studio.jobs[0]?.reason, 'review');
});

test('撤权：受影响的项目都通知页面重读，不算别人的改动', async () => {
  const one = await fresh();
  const two = await fresh();
  const same = await fresh();
  const reviewer = await kit.signIn('reviewer');
  const { admin } = one;
  const versionOf = async (id: number) =>
    (await admin.call('GET', `/v1/projects/${id}`)).body.version;
  const body = {
    uid: 1,
    raw: '平台,抖音ID,抖音昵称\n抖音,0000001,合成一',
    src: 'own',
    captured: today(),
    mapping: { kind: 'old', key: 1, name: 2, platform: 0 },
  };
  for (const { id } of [one, two]) {
    await admin.call('POST', `/v1/projects/${id}/intake/import`, body);
    await admin.call('POST', `/v1/projects/${id}/intake/proof`, {
      uid: 1,
      key: 'old|0000001',
      proof: { ...sampleProof(0, { must: 'x' } as never), rights: 'G-ECHO005' },
    });
  }
  const before = [await versionOf(one.id), await versionOf(two.id)];
  const untouched = await versionOf(same.id);
  // 另一个人从别的项目撤权，重复撤也不出错。
  for (let i = 0; i < 2; i++) {
    const r = await reviewer.call('POST', '/v1/projects/1/intake/withdraw', {
      grant: 'G-ECHO005',
    });
    assert.equal(r.status, 200);
  }
  assert.ok((await versionOf(one.id)) > (before[0] ?? 0));
  assert.ok((await versionOf(two.id)) > (before[1] ?? 0));
  assert.equal(await versionOf(same.id), untouched);
  // 正在编辑的人不会因此收到冲突，也仍能撤销自己的改动。
  const saved = await admin.act(
    one.id,
    'save_version',
    { title: '照常保存' },
    { version: before[0] ?? 0 },
  );
  assert.equal(saved.status, 200);
  assert.equal(
    (await admin.call('POST', `/v1/projects/${one.id}/undo`)).status,
    200,
  );
});

test('授权：跨项目撤权，重复导入不能恢复', async () => {
  const one = await fresh();
  const two = await fresh();
  const { admin } = one;
  const mapping = { kind: 'old', key: 1, name: 2, platform: 0 };
  const raw =
    '平台,抖音ID,抖音昵称\n抖音,0000001,合成一\n抖音,0000002,合成二\n小红书,0000003,合成三';
  const load = (id: number) =>
    admin.call<{ message: string }>(
      'POST',
      `/v1/projects/${id}/intake/import`,
      {
        uid: 1,
        raw,
        src: 'own',
        captured: today(),
        mapping,
      },
    );
  const proofFor = (i: number, rights: string) => ({
    ...sampleProof(i, { must: 'x' } as never),
    rights,
    allowModel: 'on',
  });
  const prove = (id: number, i: number, rights: string) =>
    admin.call<{ message: string; error?: { message: string } }>(
      'POST',
      `/v1/projects/${id}/intake/proof`,
      { uid: 1, key: 'old|000000' + (i + 1), proof: proofFor(i, rights) },
    );
  const keys = async (id: number) =>
    Object.values(
      (
        await admin.call<{ rows: Record<string, { key: string }[]> }>(
          'GET',
          `/v1/projects/${id}/intake`,
        )
      ).body.rows,
    )
      .flat()
      .map((r) => r.key);
  for (const { id } of [one, two]) {
    assert.match((await load(id)).body.message, /已导入 2 条，跳过 1 条/);
    assert.match((await prove(id, 0, 'G-ALPHA001')).body.message, /可内审/);
    assert.match((await prove(id, 1, 'G-BRAVO002')).body.message, /可内审/);
  }
  assert.equal((await load(one.id)).status, 422);
  await admin.call('POST', `/v1/projects/${one.id}/intake/withdraw`, {
    grant: 'g-alpha001',
  });
  for (const { id } of [one, two])
    assert.deepEqual(await keys(id), ['old|0000002']);
  await load(two.id);
  const again = await prove(two.id, 0, 'G-ALPHA001');
  assert.equal(again.status, 422);
  assert.match(again.body.error?.message ?? '', /已撤权/);
  // 助手只看得到数量和获准分析的指标，看不到昵称和标识。
  const { use, client } = await mcp(admin, one.id);
  const { text } = await use('intake_status', { uid: 1 });
  assert.match(text, /"total":1/);
  assert.doesNotMatch(text, /合成|000000/);
  await client.close();
});

test('MCP：令牌只管一个项目，无效时 401', async () => {
  const { admin, id } = await fresh();
  const { client, use } = await mcp(admin, id);
  const { text } = await use('get_project');
  assert.match(text, /测试项目/);
  await client.close();
  const bad = await fetch(kit.origin() + '/mcp', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer nope',
      'content-type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(bad.status, 401);
});

test('MCP：L1 只能查，只由人做的事从不提供也调不动', async () => {
  const { admin, id } = await fresh();
  const { client, use, names } = await mcp(admin, id);
  const all = await names();
  for (const name of [
    'verify_evidence',
    'advance_review',
    'review_clip',
    'save_deal',
    'set_level',
    'raise_hunt_cap',
  ])
    assert(!all.includes(name), name);
  const forced = await use('advance_review');
  assert(forced.failed);
  assert.match(forced.text, /只能由人/);
  await admin.act(id, 'set_level', { level: 1 });
  assert(!(await names()).includes('assign_seat'));
  assert((await use('lock_task', { uid: 1, locked: true })).failed);
  await client.close();
});

test('MCP：L2 先提议，用户确认后才生效，内容变了就作废', async () => {
  const { admin, id } = await fresh();
  const { client, use } = await mcp(admin, id);
  const plan = JSON.parse(
    (await use('plan_lineup', { budget: 9000 })).text,
  ) as { ids: number[]; alts: number[]; cost: number };
  assert.equal(plan.cost, 8400);
  const change = { ids: plan.ids, alts: plan.alts, budget: 9000 };
  assert.match((await use('apply_lineup', change)).text, /"done":false/);
  await use('apply_lineup', change);
  const look = async () =>
    (
      await admin.call<{ proposals: { id: number; lines: string[] }[] }>(
        'GET',
        `/v1/projects/${id}/agent`,
      )
    ).body.proposals;
  const [proposal, ...rest] = await look();
  assert.equal(rest.length, 0);
  assert(proposal?.lines.some((x) => x.includes('预算上限 ¥12,000 → ¥9,000')));
  const before = await admin.call('GET', `/v1/projects/${id}`);
  assert.equal(totalFee(before.body.project), 10700);
  const yes = await admin.call('POST', `/v1/proposals/${proposal?.id}`, {
    apply: true,
  });
  assert.equal(totalFee(yes.body.project), 8400);
  assert.equal(yes.body.project.log[0]?.who, '达人绣助手');
  assert.equal(
    (await admin.call('POST', `/v1/proposals/${proposal?.id}`, { apply: true }))
      .status,
    404,
  );
  assert.equal(
    (await admin.call('POST', `/v1/projects/${id}/undo`)).status,
    200,
  );

  await use('lock_task', { uid: 1, locked: true });
  const [stale] = await look();
  await admin.act(id, 'save_version', { title: '别的改动' });
  const late = await admin.call('POST', `/v1/proposals/${stale?.id}`, {
    apply: true,
  });
  assert.equal(late.status, 409);
  // 不可行的改动直接告诉模型，不打扰用户。
  const no = await use('assign_seat', { uid: 1, seat: 'lead', id: 3 });
  assert(no.failed);
  assert.equal((await look()).length, 0);
  await client.close();
});

test('MCP：L3 直接改草稿，但加预算仍要确认，可以撤销', async () => {
  const { admin, id } = await fresh();
  await admin.act(id, 'set_level', { level: 3 });
  const { client, use } = await mcp(admin, id);
  assert.match(
    (await use('lock_task', { uid: 1, locked: true })).text,
    /"done":true/,
  );
  const more = await use('apply_lineup', {
    ids: [0, 4],
    alts: [1, 5],
    budget: 20000,
  });
  assert.match(more.text, /"done":false/);
  assert.match(
    (await use('exclude_creator', { uid: 2, id: 5, note: '档期' })).text,
    /"done":false/,
  );
  const undone = await admin.call('POST', `/v1/projects/${id}/undo`);
  assert.equal(undone.body.project.tasks[0]?.locked, false);
  await client.close();
});

interface Talk {
  running: boolean;
  messages: { role: string; text: string }[];
  proposals: { id: number; title: string }[];
}
/** 说一句话，等助手答完。 */
async function talk(
  admin: Awaited<ReturnType<Kit['signIn']>>,
  id: number,
  text: string,
): Promise<Talk> {
  const sent = await admin.call('POST', `/v1/projects/${id}/agent`, { text });
  assert.equal(sent.status, 202);
  return settled(admin, id);
}
async function settled(
  admin: Awaited<ReturnType<Kit['signIn']>>,
  id: number,
): Promise<Talk> {
  for (let i = 0; i < 200; i++) {
    const { body } = await admin.call<Talk>('GET', `/v1/projects/${id}/agent`);
    if (!body.running) return body;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('助手没有答完');
}

test('助手：经 pi 和 MCP 提出改动，只有项目工具，记得上文，别人看不到对话', async () => {
  const { admin, id } = await fresh();
  const first = await talk(admin, id, '把这条任务锁定');
  assert.deepEqual(
    first.messages.map((m) => m.role),
    ['user', 'assistant'],
  );
  assert.equal(first.proposals[0]?.title, '锁定或解锁任务');
  const tools =
    kit.model.asked.at(-1)?.tools?.map((t) => t.function.name) ?? [];
  assert(tools.length > 20);
  assert(
    tools.every((name) => name.startsWith('mcp__darenshow__')),
    tools.join(),
  );
  await talk(admin, id, '你好');
  assert.match(
    JSON.stringify(kit.model.asked.at(-1)?.messages),
    /把这条任务锁定/,
  );
  const tokens = await kit.db.query(
    "select 1 from tokens where project = $1 and name = 'agent run'",
    [id],
  );
  assert.equal(tokens.length, 0);
});
test('助手：可以停下，出错时不泄露细节，都能接着问', async () => {
  const { admin, id } = await fresh();
  await admin.call('POST', `/v1/projects/${id}/agent`, { text: '慢慢说' });
  const again = await admin.call('POST', `/v1/projects/${id}/agent`, {
    text: '再问',
  });
  assert.equal(again.status, 409);
  await new Promise((r) => setTimeout(r, 600));
  await admin.call('DELETE', `/v1/projects/${id}/agent`);
  assert.equal((await settled(admin, id)).messages.at(-1)?.text, '已停下。');
  await admin.call('POST', `/v1/projects/${id}/agent`, { text: '慢慢说' });
  await admin.call('DELETE', `/v1/projects/${id}/agent`);
  assert.equal((await settled(admin, id)).messages.at(-1)?.text, '已停下。');
  const failed = (await talk(admin, id, '报错')).messages.at(-1);
  assert.equal(failed?.role, 'error');
  assert.doesNotMatch(failed?.text ?? '', /secret-detail/);
  assert.equal((await talk(admin, id, '你好')).messages.at(-1)?.text, '收到。');
});

test('审计：记录谁做了什么和被拒绝的访问，不含密码和令牌', async () => {
  const admin = await kit.signIn('admin');
  await admin.call('POST', '/v1/projects/1/tokens', { name: '审计' });
  const viewer = await kit.signIn('viewer');
  assert.equal((await viewer.call('GET', '/v1/projects/2')).status, 404);
  const { body } = await admin.call<{ action: string; outcome: string }[]>(
    'GET',
    '/v1/audit',
  );
  assert(body.some((x) => x.action === 'issue_token'));
  assert(body.some((x) => x.outcome === 'denied'));
  assert.doesNotMatch(JSON.stringify(body), /darenshow-local-only|Bearer/);
});
