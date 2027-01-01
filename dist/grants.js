// Prototype trust boundary: the current browser origin, not a server authorization service.
// Only opaque grant keys and policy metadata survive reload. No identity, works or price.
const dyGrants = (() => {
  const prefix = 'darenxiu.grant.v1.';
  const denied = new Set();
  const demos = new Map();
  const ref = x => String(x || '').trim().toUpperCase();
  const valid = id => /^G-[A-Z0-9][A-Z0-9-]{5,47}$/.test(id) && /[0-9]/.test(id);
  const scope = (id,demo) => (demo ? 'demo.' : prefix) + id;
  const isOn = v => v === 'on' || v === true;
  function dateOK(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value+'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0,10) === value;
  }
  function read(k,demo) {
    if (denied.has(k)) return 'revoked';
    try {
      // A concurrent registration must never overwrite a revocation.
      if (!demo && localStorage.getItem(k+'.revoked') != null) return 'revoked';
      return (demo ? demos.get(k) : localStorage.getItem(k)) ?? null;
    }
    catch { return 'unavailable'; }
  }
  function write(k,demo,value) {
    if (demo) demos.set(k,value);
    else {
      localStorage.setItem(k,value);
      if (localStorage.getItem(k)!==value) throw Error('授权状态未保存');
    }
  }
  const policy = p => p.grantUntil + (isOn(p.allowExport) ? '/export' : '/review');
  function blockReason(p,demo,today,preview=false) {
    const id=ref(p.rights);
    if (!valid(id)) return '待核授权编号';
    const k=scope(id,demo), saved=read(k,demo);
    if (saved==='revoked') return '已撤权';
    if (saved==='unavailable') return '授权存储不可用';
    if (p.grantStatus!=='active' || !isOn(p.allowReview) || !isOn(p.checked)) return '未确认内部评估许可';
    if (!dateOK(p.grantUntil)) return '授权日期无效';
    if (p.grantUntil < today) return '授权已过期';
    if (saved===null) return preview ? '' : '尚未登记授权';
    return saved===policy(p) ? '' : '授权范围或期限不一致';
  }
  function register(p,demo,today) {
    if (blockReason(p,demo,today,true)) return false;
    const k=scope(ref(p.rights),demo);
    if (read(k,demo)===null) write(k,demo,policy(p));
    return !blockReason(p,demo,today);
  }
  function withdraw(id,demo) {
    id=ref(id);
    if (!valid(id)) throw Error('请填写有效的授权编号');
    const k=scope(id,demo);
    denied.add(k);
    try { write(k+'.revoked',demo,'revoked'); return true; }
    catch { return false; }
  }
  function revoked(p,demo) {
    const id=ref(p.rights);
    return valid(id) && read(scope(id,demo),demo)==='revoked';
  }
  return {prefix,ref,valid,isOn,register,withdraw,revoked,blockReason};
})();
