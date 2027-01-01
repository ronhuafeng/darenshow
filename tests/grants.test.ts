import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGrants, type GrantClaim } from '../src/domain/grants.ts';

const day = '2027-01-01';
const nextDay = '2027-01-02';
const claim: GrantClaim = {
  rights: 'G-AB0001',
  grantStatus: 'active',
  grantUntil: day,
  allowReview: 'on',
  allowExport: 'on',
  checked: 'on',
};
const shared = () => {
  const records = new Map<string, string>();
  return {
    getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => void records.set(k, v),
  };
};

test('授权在标签页之间共享，过期和撤权后都不可用', () => {
  const storage = shared();
  const a = createGrants(storage);
  const b = createGrants(storage);
  assert(a.register(claim, false, day));
  assert.equal(b.blockReason(claim, false, day), '');
  assert(b.blockReason(claim, false, nextDay));
  assert(!b.register({ ...claim, grantUntil: nextDay }, false, day));
  assert(a.withdraw('g-ab0001', false));
  assert(b.revoked(claim, false));
  assert(createGrants(storage).revoked(claim, false));
  assert(!b.register(claim, false, day));
});
test('教学样例与业务授权互不影响', () => {
  const grants = createGrants(shared());
  grants.withdraw('G-AB0001', false);
  assert(grants.register(claim, true, day));
});
test('存储不可用或内容异常时不放行', () => {
  const broken = {
    getItem: () => {
      throw new Error();
    },
    setItem: () => undefined,
  };
  assert(!createGrants(broken).register(claim, false, day));
  const empty = { getItem: () => '', setItem: () => undefined };
  assert(createGrants(empty).blockReason(claim, false, day));
});
