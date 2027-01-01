import {
  ClipboardCheck,
  Download,
  FileText,
  Hand,
  Layers,
  ListChecks,
  type LucideIcon,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { money } from '../../src/domain/format.ts';
import {
  type Assessment,
  idNames,
  type Origin,
  originNames,
} from '../../src/domain/intake.ts';
import {
  Badge,
  Button,
  Codes,
  Empty,
  Heading,
  Tabs,
} from '../shared/elements.tsx';
import {
  clearPool,
  exportPool,
  groupRows,
  importSample,
  PAGE_SIZE,
  poolIn,
} from '../state/intake.ts';
import {
  go,
  type IntakeFilter,
  openSheet,
  projectOf,
  taskIn,
  update,
  useStudio,
} from '../state/studio.ts';

export const StatusBadge = ({ result: r }: { result: Assessment }) => (
  <Badge
    tone={r.hold || r.status === '未达 70 分' ? 'red' : r.ready ? '' : 'amber'}
  >
    {r.status}
  </Badge>
);
export const metric = (x: number | null): string =>
  x === null ? '待核' : x.toLocaleString('zh-CN', { maximumFractionDigits: 2 });

const origins: [Origin, LucideIcon, string, string][] = [
  [
    'star',
    ListChecks,
    '星图导出名单',
    '有达人广场导出权益时，从飞书表格复制星图 ID 和昵称。',
  ],
  [
    'own',
    Layers,
    '内部达人库',
    '复制飞书中的平台、记录编号和昵称，从已知账号开始。',
  ],
  [
    'direct',
    Hand,
    '自主报名与商务',
    '用已获许可的达人自荐或商务登记记录补充候选。',
  ],
  [
    'vendor',
    ShieldCheck,
    '许可数据服务商',
    '先确认合同允许本项目筛选、处理和保留的范围。',
  ],
];

export function Connect() {
  const s = useStudio();
  const p = projectOf(s);
  const t = taskIn(s);
  const groups = groupRows(poolIn(s));
  const { filter } = s.intakeView;
  const shown = filter ? groups[filter] : groups.all;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.max(0, Math.min(s.intakeView.page, pages - 1));
  const view = (next: { filter?: IntakeFilter; page?: number }) =>
    update({ intakeView: { filter, page: 0, ...next } });
  const guide = () => openSheet({ kind: 'intakeGuide' });
  const counts: [IntakeFilter, string, number][] = [
    ['', '本题候选', groups.all.length],
    ['need', '待核验 / 评分', groups.need.length],
    ['ready', '可内审', groups.ready.length],
    ['stop', '已拦截', groups.stop.length],
  ];
  return (
    <>
      <Heading title="抖音数据接入" note="当前项目 · 每条拍摄任务独立核验">
        <Button icon={FileText} onClick={guide}>
          接入说明
        </Button>
        <Button
          kind="soft"
          onClick={() => openSheet({ kind: 'intakeWithdraw' })}
        >
          按编号撤权
        </Button>
        <Button
          icon={Plus}
          kind="primary"
          onClick={() => openSheet({ kind: 'intakeImport', src: 'own' })}
        >
          导入候选
        </Button>
      </Heading>
      <Tabs
        value={s.idx}
        onPick={(i) => go('connect', i)}
        items={p.tasks.map(
          (x, i) =>
            [
              i,
              <>
                <em>{x.kind}</em>
                {x.title}
              </>,
            ] as const,
        )}
      />
      <div className="block dyhead">
        <div className="apart">
          <Badge>抖音 · 本地核验</Badge>
          <small>接口未连接　/　V{t.version}</small>
        </div>
        <h2>{t.must}</h2>
        <Codes codes={t.codes} />
        <div className="dycounts">
          {counts.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'isactive' : ''}
              aria-pressed={filter === key}
              onClick={() => view({ filter: key })}
            >
              <strong>{n}</strong>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="sectionHead">
        <h2>候选核验池</h2>
        <div className="actions">
          {groups.all.length ? (
            <>
              <Button kind="text" onClick={clearPool}>
                清空本题
              </Button>
              <Button icon={Download} kind="soft" onClick={exportPool}>
                导出核验清单
              </Button>
            </>
          ) : (
            <Button icon={Sparkles} kind="tint" onClick={importSample}>
              试用 5 行样例
            </Button>
          )}
        </div>
      </div>
      <div className="dyprivacy">
        <ShieldCheck size={18} aria-hidden />
        <span>
          候选仅在本页。非教学授权编号、期限、用途及撤权标记保留在本浏览器。仅可内审且已获导出许可的行可导出。清空本题不会跨任务撤权。
        </span>
      </div>
      {groups.all.length > 0 ? (
        <>
          <div className="pile topgap">
            {shown
              .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
              .map(({ row, index, result: r }) => (
                <div key={row.key} className="block dyslot">
                  <div className="apart">
                    <div>
                      <b>{row.nick}</b>　<StatusBadge result={r} />
                      <small>
                        {originNames[row.src]} · {idNames[row.kind]} {row.id} ·{' '}
                        {row.captured}
                      </small>
                    </div>
                    <Button
                      icon={ClipboardCheck}
                      kind="soft"
                      onClick={() => openSheet({ kind: 'intakeReview', index })}
                    >
                      {r.hold ? '核对风险' : r.ready ? '查看依据' : '核验资料'}
                    </Button>
                  </div>
                  <p className="meta">
                    {r.hold
                      ? '风险否决，停止提报。'
                      : r.score !== null
                        ? `内部加权分 ${metric(r.score)}　·　近 15 条均播 ${metric(r.avg)}　·　报价 ${money(row.proof.fee)}　·　预估 CPM ${money(r.cpm)}`
                        : '待补　' + r.missing.join('、')}
                  </p>
                </div>
              ))}
            {!shown.length && (
              <Empty
                action={
                  <Button onClick={() => view({ filter: '' })}>查看全部</Button>
                }
              >
                该分组暂时没有记录。
              </Empty>
            )}
          </div>
          {pages > 1 && (
            <div className="apart topgap">
              <Button disabled={!page} onClick={() => view({ page: page - 1 })}>
                上一页
              </Button>
              第 {page + 1} / {pages} 页
              <Button
                disabled={page + 1 >= pages}
                onClick={() => view({ page: page + 1 })}
              >
                下一页
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="dychoices topgap">
          {origins.map(([src, Icon, name, note]) => (
            <button
              key={src}
              type="button"
              className="block dysource"
              onClick={() => openSheet({ kind: 'intakeImport', src })}
            >
              <Icon size={22} aria-hidden />
              <b>{name}</b>
              <span>{note}</span>
            </button>
          ))}
        </div>
      )}
      <details className="block topgap">
        <summary>投后数据如何回来</summary>
        <p>
          用客户账号、星图任务号、订单号和作品号关联投后报告。确认统计日期与指标口径后，再录入自然播放和付费播放。只有总播放时，保持未拆分。
        </p>
        <div className="actions">
          <Button kind="text" onClick={guide}>
            查看接入说明
          </Button>
          <Button kind="text" onClick={() => go('after')}>
            演示交付复盘
          </Button>
        </div>
      </details>
    </>
  );
}
