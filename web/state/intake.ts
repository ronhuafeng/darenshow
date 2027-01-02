import { toCSV, parseTable } from '../../src/domain/csv.ts';
import { type Cell, PRODUCT } from '../../src/domain/format.ts';
import { GRANT_PREFIX, grantRef, isGrantRef } from '../../src/domain/grants.ts';
import {
  type Assessment,
  assess,
  guessColumns,
  intakeReport,
  type IntakeRow,
  intakeScope,
  isOrigin,
  type Mapping,
  type ProofForm,
  sampleTable,
  today,
} from '../../src/domain/intake.ts';
import {
  importRows,
  saveRowProof,
  withoutRevoked,
} from '../../src/operations/intake.ts';
import { download } from './download.ts';
import {
  closeSheet,
  confirmFirst,
  connected,
  currentTask,
  explain,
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
        raw,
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
    raw: stage.raw,
  });
}
/** 服务端模式交给服务端；演示模式在本页执行同一份规则。 */
function change(
  action: string,
  body: Record<string, unknown>,
  local: () => string,
  done: () => void = () => undefined,
): void {
  const remote = connected();
  const finish = (message: string) => {
    closeSheet();
    done();
    say(message);
  };
  if (remote)
    remote
      .intake(action, { uid: Number(currentTask().uid), ...body })
      .then(finish, explain);
  else attempt(() => finish(local()));
}
export const acceptImport = (): void => {
  const stage = getState().intakeStage;
  if (!stage || stage.scope !== scopeNow())
    return say('当前任务发生变化，请重新导入。');
  const { raw, src, captured, mapping } = stage;
  const input = { raw, src, captured, mapping };
  change(
    'import',
    input,
    () => {
      const { rows, added } = importRows(pool(), input);
      setPool(rows);
      return '已导入 ' + added + ' 条，暂不参与模拟组单。';
    },
    () => go('connect'),
  );
};
export function saveProof(index: number, form: ProofForm): void {
  const row = pool()[index];
  if (!row) return say('原记录已变化，请重新打开。');
  const proof = Object.fromEntries(
    Object.entries(form).map(([k, v]) => [k, v ?? '']),
  );
  change(
    'proof',
    { key: row.key, proof },
    () => {
      const rows = saveRowProof(pool(), { key: row.key, proof }, grants);
      setPool(rows);
      const saved = rows.find((x) => x.key === row.key);
      if (!saved) return '该编号已撤权，这条记录已移除。';
      const result = assessRow(saved);
      return result.blocked || '已保存 · ' + result.status;
    },
    () =>
      update({
        intakeView: { filter: '', page: Math.floor(index / PAGE_SIZE) },
      }),
  );
}
export const removeRow = (index: number): void => {
  const key = pool()[index]?.key;
  confirmFirst(
    '移除本题记录',
    '这条候选及其核验信息会移除，不改动来源表。',
    '移除',
    () => {
      change('remove', { key }, () => {
        setPool(pool().filter((x) => x.key !== key));
        return '已移除';
      });
    },
  );
};
export const clearPool = (): void =>
  confirmFirst(
    '清空本题核验池',
    '当前任务版本的记录会全部移除，其他任务和原表保持不变。',
    '清空',
    () =>
      change(
        'clear',
        {},
        () => {
          setPool([]);
          return '已清空本题';
        },
        () => update({ intakeView: { filter: '', page: 0 } }),
      ),
  );

/** 一份授权可能用在多个任务版本里，撤权后全部清掉。 */
export function purgeRevoked(): void {
  const { intake, page } = getState();
  const entries = Object.entries(intake).map(
    ([scope, rows]) => [scope, withoutRevoked(rows, grants)] as const,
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
        ' 将在所有引用它的任务和版本中失效，关联核验记录和达人库里的人会被移除。此操作不能撤销，已下载文件须另行处理。',
      '撤销授权',
      () =>
        change('withdraw', { grant: id, demo }, () => {
          const stored = grants.withdraw(id, demo);
          purgeRevoked();
          return stored
            ? '已撤权，所有引用此编号的版本已停止使用。'
            : '仅本页已停用。浏览器未能保存撤权标记，请暂停使用其他页面。';
        }),
    );
  });

const TEXT_TIP = '请将标识列以文本格式打开，避免长数字失真。';
export function downloadTemplate(): void {
  download(PRODUCT + '-抖音导入模板.csv', toCSV([['平台', '星图 ID', '昵称']]));
  say(TEXT_TIP);
}
export const reportRows = (): Cell[][] =>
  intakeReport(project(), currentTask(), pool(), grants);
/** 服务端模式先核对最新授权，核对不了就不导出。 */
export function exportPool(): void {
  const remote = connected();
  if (remote)
    remote
      .recheck()
      .then(writePool, () =>
        say('没能核对最新授权，没有导出。请检查网络后再试。'),
      );
  else writePool();
}
function writePool(): void {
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
