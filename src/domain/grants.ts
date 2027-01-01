/**
 * 原型的信任边界是当前浏览器，不是服务端授权。
 * 只保存授权编号与期限、用途，不含身份、作品或价格。
 */
export interface GrantClaim {
  rights?: string;
  grantStatus?: string;
  grantUntil?: string;
  allowReview?: string;
  allowExport?: string;
  /** 允许交给模型分析，助手才看得到这一行。 */
  allowModel?: string;
  checked?: string;
}
export type GrantStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const GRANT_PREFIX = 'darenxiu.grant.v1.';

export const grantRef = (value: string | undefined): string =>
  String(value ?? '')
    .trim()
    .toUpperCase();
export const isGrantRef = (id: string): boolean =>
  /^G-[A-Z0-9][A-Z0-9-]{5,47}$/.test(id) && /[0-9]/.test(id);
export const isOn = (v: unknown): boolean => v === 'on';

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === value;
}

export type Grants = ReturnType<typeof createGrants>;

/** 教学样例（demo）和业务授权分开存放，互不相干。 */
export function createGrants(
  storage: GrantStorage,
  demos: Map<string, string> = new Map(),
) {
  const denied = new Set<string>();
  const scope = (id: string, demo: boolean) =>
    (demo ? 'demo.' : GRANT_PREFIX) + id;

  function read(key: string, demo: boolean): string | null {
    if (denied.has(key)) return 'revoked';
    if (demo) return demos.get(key) ?? null;
    try {
      // 并发登记不能盖过撤权，所以撤权标记单独存放，且先读它。
      if (storage.getItem(key + '.revoked') != null) return 'revoked';
      return storage.getItem(key) ?? null;
    } catch {
      return 'unavailable';
    }
  }
  function write(key: string, demo: boolean, value: string): void {
    if (demo) {
      demos.set(key, value);
      return;
    }
    storage.setItem(key, value);
    if (storage.getItem(key) !== value) throw new Error('授权状态未保存');
  }
  const policy = (c: GrantClaim) =>
    c.grantUntil +
    (isOn(c.allowExport) ? '/export' : '/review') +
    (isOn(c.allowModel) ? '/model' : '');

  /** 不能使用的原因，空即可用。preview 时不要求已登记。 */
  function blockReason(
    c: GrantClaim,
    demo: boolean,
    today: string,
    preview = false,
  ): string {
    const id = grantRef(c.rights);
    if (!isGrantRef(id)) return '待核授权编号';
    const saved = read(scope(id, demo), demo);
    if (saved === 'revoked') return '已撤权';
    if (saved === 'unavailable') return '授权存储不可用';
    if (c.grantStatus !== 'active' || !isOn(c.allowReview) || !isOn(c.checked))
      return '未确认内部评估许可';
    const until = c.grantUntil ?? '';
    if (!isDate(until)) return '授权日期无效';
    if (until < today) return '授权已过期';
    if (saved === null) return preview ? '' : '尚未登记授权';
    return saved === policy(c) ? '' : '授权范围或期限不一致';
  }
  function register(c: GrantClaim, demo: boolean, today: string): boolean {
    if (blockReason(c, demo, today, true)) return false;
    const key = scope(grantRef(c.rights), demo);
    if (read(key, demo) === null) write(key, demo, policy(c));
    return !blockReason(c, demo, today);
  }
  /** 当前页面立即停用；返回撤权标记是否也写进了浏览器。 */
  function withdraw(value: string, demo: boolean): boolean {
    const id = grantRef(value);
    if (!isGrantRef(id)) throw new Error('请填写有效的授权编号');
    const key = scope(id, demo);
    denied.add(key);
    try {
      write(key + '.revoked', demo, 'revoked');
      return true;
    } catch {
      return false;
    }
  }
  function revoked(c: GrantClaim, demo: boolean): boolean {
    const id = grantRef(c.rights);
    return isGrantRef(id) && read(scope(id, demo), demo) === 'revoked';
  }
  return { blockReason, register, withdraw, revoked };
}
