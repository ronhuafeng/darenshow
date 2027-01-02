import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { today } from '../src/domain/intake.ts';
import {
  type Fact,
  type FactData,
  fitOf,
  type ImportedRow,
  matchPeople,
  type Need,
  type Person,
  questionsFor,
} from '../src/domain/people.ts';
import { type Kit, startKit } from './server-kit.ts';

const DAY = '2027-01-02';
const need: Need = {
  project: 1,
  ability: 'A02-04',
  max: 5000,
  date: '2027-03-20',
};
let n = 0;
const fact = (data: FactData, project: number | null = 1): Fact => ({
  id: ++n,
  by: '测试',
  at: '2027-01-01T00:00:00Z',
  project,
  projectTitle: '',
  voidedBy: '',
  mine: true,
  data,
});
const person = (id: number, facts: Fact[], until = '2027-12-31'): Person => ({
  id,
  name: '样例' + id,
  idKind: 'star',
  account: '9000000' + id,
  src: 'own',
  captured: DAY,
  batch: '',
  demo: false,
  claim: { rights: 'G-TEST01', grantUntil: until },
  blocked: '',
  facts,
});
const work = (id: string, verdict: 'yes' | 'no' | 'unsure' = 'yes') =>
  fact({
    kind: 'work',
    ability: 'A02-04',
    work: id,
    span: '00:01–00:09',
    saw: '看到了',
    verdict,
  });
const reply = (
  patch: Partial<Extract<FactData, { kind: 'reply' }>>,
  project = 1,
) =>
  fact(
    {
      kind: 'reply',
      fee: null,
      spec: '一条',
      free: '',
      willing: '',
      clash: '',
      until: '2027-02-01',
      note: '',
      ...patch,
    },
    project,
  );
const answers = (p: Person, day = DAY) =>
  fitOf(p, need, day).conditions.map((c) => c.answer);

test('匹配：没问过和过期的是还不知道，不是不符合', () => {
  assert.equal(fitOf(person(1, []), need, DAY).answer, 'unknown');
  const full = person(1, [
    work('a'),
    work('b'),
    reply({ fee: 4800, free: '2027-02-01', willing: 'yes', clash: 'no' }),
  ]);
  assert.equal(fitOf(full, need, DAY).answer, 'yes');
  assert.deepEqual(answers(full, '2027-02-02'), [
    'yes',
    'unknown',
    'unknown',
    'yes',
    'yes',
  ]);
  const dear = person(1, [reply({ fee: 5001, free: '2027-03-21' })]);
  assert.deepEqual(answers(dear).slice(1, 3), ['no', 'no']);
});

test('匹配：同一件作品只算一次，以最后的结论为准；作废的不算', () => {
  const works = (...facts: Fact[]) => answers(person(1, facts))[0];
  assert.equal(works(work('a'), work('a')), 'unknown');
  assert.equal(works(work('a'), work('b')), 'yes');
  assert.equal(works(work('a'), work('b'), work('b', 'no')), 'unknown');
  assert.equal(works(work('a', 'no'), work('b', 'no')), 'no');
  const gone = { ...work('b'), voidedBy: '测试' };
  assert.equal(works(work('a'), gone), 'unknown');
});

test('匹配：意愿和竞品只对问的那个项目有效', () => {
  const other = person(1, [reply({ willing: 'yes', clash: 'no' }, 2)]);
  assert.deepEqual(answers(other).slice(3), ['unknown', 'unknown']);
});

test('匹配：符合的在前，再看证据；授权失效的不参与', () => {
  const list = matchPeople(
    [
      person(1, [work('a', 'no'), work('b', 'no')]),
      person(2, []),
      person(3, [work('a')]),
      person(4, [work('a'), work('b')], '2027-01-01'),
      { ...person(5, []), blocked: '授权已撤回' },
    ],
    need,
    DAY,
  );
  assert.deepEqual(
    list.map((m) => m.person.id),
    [3, 2, 1],
  );
});

test('提问：只问还不知道的事', () => {
  const p = person(1, [work('a'), work('b'), reply({ fee: 3000 })]);
  const asks = questionsFor(fitOf(p, need, DAY), need, {
    must: '孩子教父母',
    city: '曲阜',
  });
  assert.equal(asks.length, 3);
  assert(!asks.some((x) => x.includes('报价')));
});

let kit: Kit;
before(async () => {
  kit = await startKit();
});
after(() => kit.close());

type Who = Awaited<ReturnType<Kit['signIn']>>;
interface Done {
  message: string;
  rows?: ImportedRow[];
  error?: { message: string };
}
const change = (who: Who, action: string, body: object) =>
  who.call<Done>('POST', '/v1/people/' + action, body);
const library = async (who: Who) =>
  (await who.call<{ people: Person[] }>('GET', '/v1/people')).body.people;
const list = (...lines: string[]) => ({
  raw: ['平台,标识,昵称', ...lines].join('\n'),
  src: 'own',
  captured: today(),
  batch: '测试批次',
  mapping: { kind: 'star', key: 1, name: 2, platform: 0 },
});
const claim = (rights: string, more: object = {}) => ({
  rights,
  grantUntil: '2099-12-31',
  checked: 'on',
  allowReview: 'on',
  ...more,
});
const seen = (person: number, project: number | null = 1) => ({
  person,
  project,
  ability: 'A02-04',
  work: 'W-1',
  span: '00:08–00:24',
  saw: '孩子自己讲',
  verdict: 'yes',
});
/** 导入一位达人，返回编号。 */
async function addOne(who: Who, id: string, rights?: string, more = {}) {
  const r = await change(who, 'import', list(`抖音,${id},达人${id}`));
  assert.equal(r.status, 200);
  const found = (await library(who)).find((p) => p.account === id);
  assert(found);
  if (rights) {
    const body = { person: found.id, claim: claim(rights, more) };
    assert.equal((await change(who, 'grant', body)).status, 200);
  }
  return found.id;
}

test('导入：每行说明去向，重复导入不覆盖', async () => {
  const who = await kit.signIn('operator');
  const first = await change(
    who,
    'import',
    list(
      '抖音,81000001,甲',
      '抖音,81000001,甲',
      '小红书,81000002,乙',
      '抖音,81000003,丙',
      '抖音,81000003,丁',
    ),
  );
  assert.deepEqual(
    first.body.rows?.map((r) => r.outcome),
    ['新增', '重复', '拒绝', '冲突', '冲突'],
  );
  const before = await library(who);
  const again = await change(
    who,
    'import',
    list('抖音,81000001,甲', '抖音,81000001,改了名'),
  );
  assert(again.body.rows?.every((r) => r.outcome !== '新增'));
  assert.deepEqual(await library(who), before);
  const renamed = await change(who, 'import', list('抖音,81000001,改了名'));
  assert.equal(renamed.body.rows?.[0]?.outcome, '冲突');
});

test('授权：没有授权不能记录；撤权后人和记录一起移除，编号不能再用', async () => {
  const who = await kit.signIn('operator');
  const id = await addOne(who, '82000001');
  const early = await change(who, 'work', seen(id));
  assert.equal(early.status, 422);
  const body = { person: id, claim: claim('G-LIB001') };
  assert.equal((await change(who, 'grant', body)).status, 200);
  assert.equal((await change(who, 'work', seen(id))).status, 200);

  const pull = await who.call('POST', '/v1/projects/1/intake/withdraw', {
    grant: 'G-LIB001',
    demo: false,
  });
  assert.equal(pull.status, 200);
  assert(!(await library(who)).some((p) => p.id === id));
  assert.equal(
    (await kit.db.query('select 1 from facts where person = $1', [id])).length,
    0,
  );
  const back = await addOne(who, '82000001');
  const reuse = { person: back, claim: claim('G-LIB001') };
  assert.equal((await change(who, 'grant', reuse)).status, 422);
});

test('授权到期后，服务端不再给出记录', async () => {
  const who = await kit.signIn('operator');
  const id = await addOne(who, '82000002', 'G-LIB002');
  await change(who, 'work', seen(id));
  // 授权的内容不能改，只能模拟到期后的样子。
  await kit.db.query(
    `update grants set policy = replace(policy, '2099-12-31', '2020-01-01') where ref = 'G-LIB002'`,
  );
  await kit.db.query(
    `update people set claim = claim || '{"grantUntil":"2020-01-01"}'::jsonb where id = $1`,
    [id],
  );
  const p = (await library(who)).find((x) => x.id === id);
  assert(p?.blocked);
  assert.deepEqual(p.facts, []);
});

test('角色和组织：只读看不到，评审只能记作品，别的组织查不到', async () => {
  const [viewer, reviewer, operator, outsider, admin] = await Promise.all([
    kit.signIn('viewer'),
    kit.signIn('reviewer'),
    kit.signIn('operator'),
    kit.signIn('outsider'),
    kit.signIn('admin'),
  ]);
  const id = await addOne(operator, '83000001', 'G-LIB003');
  assert.equal((await viewer.call('GET', '/v1/people')).status, 403);
  assert.equal((await change(reviewer, 'work', seen(id))).status, 200);
  const follow = { person: id, owner: '小林', state: '已联系' };
  assert.equal((await change(reviewer, 'follow', follow)).status, 403);
  assert.equal((await change(operator, 'follow', follow)).status, 200);
  assert(!(await library(outsider)).some((p) => p.id === id));
  assert.equal((await change(outsider, 'follow', follow)).status, 404);
  assert.equal((await change(operator, 'work', seen(id, 2))).status, 404);

  // 没参与的项目不显示名称。
  assert.equal((await change(admin, 'work', seen(id, 2))).status, 200);
  const facts = async (who: Who) =>
    (await library(who)).find((p) => p.id === id)?.facts ?? [];
  assert.equal((await facts(operator)).at(-1)?.projectTitle, '其他项目');
  assert.equal((await facts(operator)).at(-1)?.project, null);
  assert.equal((await facts(admin)).at(-1)?.project, 2);

  // 只能作废自己的，记录保留。
  const last = (await facts(admin)).at(-1)?.id;
  assert.equal((await change(operator, 'void', { fact: last })).status, 403);
  assert.equal((await change(admin, 'void', { fact: last })).status, 200);
  assert((await facts(admin)).find((f) => f.id === last)?.voidedBy);
  assert.equal((await change(operator, 'remove', { person: id })).status, 403);
  assert.equal((await change(admin, 'remove', { person: id })).status, 200);
});

test('回复：报价要有规格和有效期，意愿要对应项目', async () => {
  const who = await kit.signIn('operator');
  const id = await addOne(who, '84000001', 'G-LIB004');
  const say = (more: object) =>
    change(who, 'reply', { person: id, project: 1, ...more });
  assert.equal((await say({})).status, 422);
  assert.equal((await say({ fee: 3000, spec: '一条' })).status, 422);
  assert.equal((await say({ fee: 3000, until: '2099-01-01' })).status, 422);
  assert.equal((await say({ willing: 'yes', project: null })).status, 422);
  assert.equal(
    (await say({ fee: 3000, spec: '一条', until: '2099-01-01' })).status,
    200,
  );
});

test('助手：只看得到允许模型分析的人，不含昵称、标识和人写的文字', async () => {
  const admin = await kit.signIn('admin');
  const open = await addOne(admin, '85000001', 'G-LIB005', {
    allowModel: 'on',
  });
  const shut = await addOne(admin, '85000002', 'G-LIB006');
  await change(admin, 'work', seen(open));
  const { body } = await admin.call<{ token: string }>(
    'POST',
    '/v1/projects/1/tokens',
    { name: '测试' },
  );
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(kit.origin() + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + body.token } },
    }),
  );
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert(names.includes('match_people'));
  for (const human of ['work', 'reply', 'grant', 'import'])
    assert(!names.includes(human));
  const r = await client.callTool({
    name: 'match_people',
    arguments: { uid: 1, max: 0 },
  });
  const text = (r.content as { text: string }[])[0]?.text ?? '';
  const seenBy = JSON.parse(text) as { people: { person: number }[] };
  const ids = seenBy.people.map((p) => p.person);
  assert(ids.includes(open) && !ids.includes(shut));
  assert(!/达人8500|85000001|孩子自己讲/.test(text));
  await client.close();
});

test('教学样例：不和业务资料混放', async () => {
  const outsider = await kit.signIn('outsider');
  const before = (await library(outsider)).length;
  assert.equal(before, 0);
  const admin = await kit.signIn('admin');
  assert.equal((await change(admin, 'samples', {})).status, 422);
});
