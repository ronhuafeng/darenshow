import { createGrants, GRANT_PREFIX, type Grants } from '../domain/grants.ts';
import type { Query } from './db.ts';

interface GrantRow {
  ref: string;
  demo: boolean;
  policy: string | null;
  revoked: boolean;
}
const DEMO_PREFIX = 'demo.';
export interface GrantMaps {
  business: Map<string, string>;
  demos: Map<string, string>;
}
/** 本组织的授权，做成规则函数要用的键值形式。 */
export async function openGrants(
  query: Query,
  organization: number,
): Promise<GrantMaps & { grants: Grants; before: Set<string> }> {
  const business = new Map<string, string>();
  const demos = new Map<string, string>();
  for (const g of await query<GrantRow>(
    'select ref, demo, policy, revoked_at is not null as revoked from grants where organization = $1',
    [organization],
  )) {
    const [map, key] = g.demo
      ? [demos, DEMO_PREFIX + g.ref]
      : [business, GRANT_PREFIX + g.ref];
    if (g.policy !== null) map.set(key, g.policy);
    if (g.revoked) map.set(key + '.revoked', 'revoked');
  }
  const grants = createGrants(
    {
      getItem: (k) => business.get(k) ?? null,
      setItem: (k, v) => void business.set(k, v),
    },
    demos,
  );
  return {
    business,
    demos,
    grants,
    before: new Set([...business.keys(), ...demos.keys()]),
  };
}
/** 存下这次新登记的授权。 */
export async function saveGrants(
  query: Query,
  organization: number,
  { business, demos }: GrantMaps,
  before: Set<string>,
): Promise<void> {
  for (const [map, demo, prefix] of [
    [business, false, GRANT_PREFIX],
    [demos, true, DEMO_PREFIX],
  ] as const)
    for (const [key, policy] of map)
      if (!before.has(key))
        await query(
          `insert into grants (organization, ref, demo, policy) values ($1, $2, $3, $4)
           on conflict do nothing`,
          [organization, key.slice(prefix.length), demo, policy],
        );
}
