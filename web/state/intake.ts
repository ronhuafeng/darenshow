import { toCSV, parseTable } from '../../src/domain/csv.ts';
import { type Cell, clockTime, PRODUCT } from '../../src/domain/format.ts';
import { GRANT_PREFIX, grantRef, isGrantRef } from '../../src/domain/grants.ts';
import {
  type Assessment,
  assess,
  checkRows,
  guessColumns,
  intakeReport,
  type IntakeRow,
  intakeScope,
  isOrigin,
  isSpan,
  type Mapping,
  originNames,
  type ProofForm,
  sampleTable,
  today,
} from '../../src/domain/intake.ts';
import { download } from './download.ts';
import {
  closeSheet,
  confirmFirst,
  currentTask,
  getState,
  go,
  grants,
  openSheet,
  project,
  say,
  type State,
  projectOf,
  taskIn,
  update,
} from './studio.ts';

export const PAGE_SIZE = 20;
const MAX_ROWS = 1000;

const scopeNow = () => intakeScope(project(), currentTask());
export const poolIn = (s: State): IntakeRow[] =>
  s.intake[intakeScope(projectOf(s), taskIn(s))] ?? [];
export const pool = (): IntakeRow[] => poolIn(getState());
const setPool = (rows: IntakeRow[]): void => {
  const { [scopeNow()]: _old, ...rest } = getState().intake;
  update({ intake: rows.length ? { ...rest, [scopeNow()]: rows } : rest });
};

export const assessRow = (
  row: Pick<IntakeRow, 'src' | 'proof'>,
  preview = false,
): Assessment => assess(row, currentTask(), grants, preview);

export interface Listed {
  row: IntakeRow;
  index: number;
  result: Assessment;
}
export function groupRows(rows: IntakeRow[]): {
  all: Listed[];
  need: Listed[];
  ready: Listed[];
  stop: Listed[];
} {
  const all = rows.map((row, index) => ({
    row,
    index,
    result: assessRow(row),
  }));
  return {
    all,
    ready: all.filter((x) => x.result.ready),
    need: all.filter((x) => x.result.missing.length && !x.result.hold),
    stop: all.filter((x) => x.result.hold || x.result.status === '未达 70 分'),
  };
}

/** 校验失败时提示原因，不中断页面。 */
function attempt(run: () => void): void {
  try {
    run();
  } catch (e) {
    say(e instanceof Error ? e.message : '处理失败，请重试。');
  }
}

export const prepareImport = (
  raw: string,
  src: string,
  captured: string,
): void =>
  attempt(() => {
    if (
      !isOrigin(src) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(captured) ||
      captured > today()
    )
      throw new Error('请确认来源和快照日期。');
    const table = parseTable(raw);
    update({
      intakeStage: {
        src,
        captured,
        table,
        scope: scopeNow(),
        mapping: guessColumns(table[0] ?? []),
      },
    });
    openSheet({ kind: 'intakeMapping' });
  });
export const importSample = (): void =>
  prepareImport(sampleTable, 'demo', today());
export function setMapping(mapping: Mapping): void {
  const { intakeStage } = getState();
  if (intakeStage) update({ intakeStage: { ...intakeStage, mapping } });
}
export function backToImport(): void {
  const stage = getState().intakeStage;
  if (!stage || stage.src === 'demo') return closeSheet();
  openSheet({
    kind: 'intakeImport',
    src: stage.src,
    captured: stage.captured,
    raw: stage.table
      .map((row) =>
        row.map((s) => '"' + s.replaceAll('"', '""') + '"').join('\t'),
      )
      .join('\n'),
  });
}
export const acceptImport = (): void =>
  attempt(() => {
    const stage = getState().intakeStage;
    if (!stage || stage.scope !== scopeNow())
      throw new Error('当前任务发生变化，请重新导入。');
    const existing = pool();
    const incoming = checkRows(stage.table, stage.mapping, existing).filter(
      (x) => !x.issue,
    );
    if (existing.some((x) => (x.src === 'demo') !== (stage.src === 'demo')))
      throw new Error('教学样例和业务资料分开核验，请先清空本题核验池。');
    if (!incoming.length)
      throw new Error('没有可导入的行。请检查字段、重复和平台。');
    if (existing.length + incoming.length > MAX_ROWS)
      throw new Error('当前任务最多保留 1,000 条，请拆分任务。');
    const batch = [originNames[stage.src], stage.captured, clockTime()].join(
      ' · ',
    );
    const { src, captured } = stage;
    setPool([
      ...existing,
      ...incoming.map((r) => ({ ...r, src, captured, batch, proof: {} })),
    ]);
    go('connect');
    say('已导入 ' + incoming.length + ' 条，暂不参与模拟组单。');
  });

export const saveProof = (index: number, form: ProofForm): void =>
  attempt(() => {
    const rows = pool();
    const row = rows[index];
    if (!row) throw new Error('原记录已变化，请重新打开。');
    const v: ProofForm = Object.fromEntries(
      Object.entries(form).map(([k, x]) => [k, x?.trim()]),
    );
    if (v.first && v.first === v.second)
      throw new Error('两条作品编号相同，请检查原作。');
    if (
      v.bound &&
      rows.some((x, j) => j !== index && x.proof.bound === v.bound)
    )
      throw new Error(
        '此内部账号已绑定本题另一条记录，请先复核标识，避免重复计入。',
      );
    for (const span of [v.span1, v.span2])
      if (span && !isSpan(span))
        throw new Error('请按 00:08–00:24 填写时间段，结束时间需晚于开始。');
    const demo = row.src === 'demo';
    v.rights = grantRef(v.rights);
    if (grants.revoked(v, demo))
      throw new Error('该编号已撤权，请核实新的授权。');
    if (grants.revoked(row.proof, demo)) return purgeRevoked();
    grants.register(v, demo, today());
    const saved = { ...row, proof: v };
    const result = assessRow(saved);
    setPool(rows.map((x, j) => (j === index ? saved : x)));
    update({
      intakeView: { filter: '', page: Math.floor(index / PAGE_SIZE) },
    });
    closeSheet();
    say(result.blocked || '已保存 · ' + result.status);
  });

export const removeRow = (index: number): void =>
  confirmFirst(
    '移除本题记录',
    '这条候选及其核验信息会从本页移除，不改动来源表。',
    '移除',
    () => {
      setPool(pool().filter((_, j) => j !== index));
      closeSheet();
    },
  );
export const clearPool = (): void =>
  confirmFirst(
    '清空本题核验池',
    '当前任务版本的临时记录会全部移除，其他任务和原表保持不变。',
    '清空',
    () => {
      setPool([]);
      update({ intakeView: { filter: '', page: 0 } });
      closeSheet();
    },
  );

/** 一份授权可能用在多个任务版本里，撤权后全部清掉。 */
export function purgeRevoked(): void {
  const { intake, page } = getState();
  const entries = Object.entries(intake).map(
    ([scope, rows]) =>
      [
        scope,
        rows.filter((c) => !grants.revoked(c.proof, c.src === 'demo')),
      ] as const,
  );
  update({
    intake: Object.fromEntries(entries.filter(([, rows]) => rows.length)),
  });
  if (page !== 'connect') return;
  update({ intakeView: { filter: '', page: 0 } });
  closeSheet();
}
export const withdrawGrant = (value: string | undefined, demo: boolean): void =>
  attempt(() => {
    const id = grantRef(value);
    if (!isGrantRef(id))
      throw new Error('编号格式应为 G- 加至少六位字母或数字，含至少一个数字。');
    confirmFirst(
      '确认撤销授权',
      id +
        ' 将在所有引用它的任务和版本中失效，关联核验记录会被移除。此操作不能撤销，已下载文件须另行处理。',
      '撤销授权',
      () => {
        const stored = grants.withdraw(id, demo);
        purgeRevoked();
        closeSheet();
        say(
          stored
            ? '已撤权，所有引用此编号的版本已停止使用。'
            : '仅本页已停用。浏览器未能保存撤权标记，请暂停使用其他页面。',
        );
      },
    );
  });

const TEXT_TIP = '请将标识列以文本格式打开，避免长数字失真。';
export function downloadTemplate(): void {
  download(PRODUCT + '-抖音导入模板.csv', toCSV([['平台', '星图 ID', '昵称']]));
  say(TEXT_TIP);
}
export const reportRows = (): Cell[][] =>
  intakeReport(project(), currentTask(), pool(), grants);
export function exportPool(): void {
  const rows = reportRows();
  if (rows.length < 2) return say('没有同时满足内审和导出授权的记录。');
  const t = currentTask();
  download(
    PRODUCT + '-抖音内部核验-' + t.uid + '-v' + t.version + '.csv',
    toCSV(rows),
  );
  say(TEXT_TIP);
}

/** 其他标签页撤权、跨过午夜或从缓存恢复时，重新检查授权。 */
export function watchGrants(): () => void {
  let day = today();
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === null ||
      (e.key.startsWith(GRANT_PREFIX) &&
        (e.key.endsWith('.revoked') || e.newValue === null))
    )
      purgeRevoked();
  };
  const checkDay = () => {
    if (today() === day) return;
    day = today();
    purgeRevoked();
  };
  const onShow = (e: PageTransitionEvent) => {
    if (e.persisted) purgeRevoked();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', checkDay);
  window.addEventListener('pageshow', onShow);
  const timer = setInterval(checkDay, 30000);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', checkDay);
    window.removeEventListener('pageshow', onShow);
    clearInterval(timer);
  };
}
