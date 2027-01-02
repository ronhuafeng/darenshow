import { useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { dimensions, weights } from '../../src/domain/creators.ts';
import { parseTable } from '../../src/domain/csv.ts';
import { money } from '../../src/domain/format.ts';
import { grantRef, isGrantRef } from '../../src/domain/grants.ts';
import {
  checkRows,
  type IdKind,
  idNames,
  type Mapping,
  type Origin,
  originNames,
  type ParsedRow,
  type ProofForm,
  sampleProof,
  today,
} from '../../src/domain/intake.ts';
import { Badge, Button, CloseButton, Submit } from '../shared/elements.tsx';
import { Field, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import {
  acceptImport,
  assessRow,
  backToImport,
  downloadTemplate,
  importSample,
  pool,
  prepareImport,
  removeRow,
  saveProof,
  setMapping,
  withdrawGrant,
} from '../state/intake.ts';
import {
  closeSheet,
  currentTask,
  grants,
  say,
  useStudio,
  serverMode,
} from '../state/studio.ts';
import { metric, StatusBadge } from './connect.tsx';

export function ImportSheet({
  src: initial,
  raw: initialRaw = '',
  captured,
}: {
  src: Origin;
  raw?: string;
  captured?: string;
}) {
  const t = currentTask();
  const [src, setSrc] = useState<string>(initial);
  const [raw, setRaw] = useState(initialRaw);
  const readFile = async (file: File) => {
    setRaw('');
    if (file.size > 1_500_000 || !/\.(tsv|csv|txt)$/i.test(file.name))
      return say('请使用 1.5 MB 以内的 UTF-8 CSV 或 TSV。');
    try {
      const text = await file.text();
      parseTable(text);
      setRaw(text);
    } catch (e) {
      say(e instanceof Error ? e.message : '文件读取失败。');
    }
  };
  return (
    <Sheet
      title="导入抖音候选"
      foot={
        <>
          <CloseButton />
          <Submit form="intake">预览字段</Submit>
        </>
      }
    >
      <div>
        {t.title} · V{t.version}　<Badge>只在本页处理</Badge>
      </div>
      <Form
        id="intake"
        onSubmit={(v) => prepareImport(raw, src, v('captured'))}
      >
        <div className="two">
          <Pick
            label="来源"
            value={src}
            onChange={(e) => setSrc(e.target.value)}
            options={Object.entries(originNames).filter(
              ([key]) => key !== 'demo',
            )}
          />
          <Field
            label="原始快照日期"
            name="captured"
            type="date"
            max={today()}
            defaultValue={captured ?? today()}
          />
        </div>
        <small>
          {src === 'star'
            ? '星图客户达到 L3 并有导出权限时，可从「找达人」筛选后导出，在站内信中打开飞书表格。'
            : '可以从已有授权的飞书达人表复制。标识列请用文本格式，避免长数字丢失精度。'}{' '}
          只取平台、标识和昵称。不要导入联系方式、登录信息、私有链接或凭证原件。
        </small>
        <label className="upload">
          {' '}
          选择 UTF-8 CSV / TSV 文件
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
        </label>
        <label className="field">
          <span>或粘贴表格（含第一行表头）</span>
          <textarea
            name="raw"
            rows={6}
            required
            placeholder={
              '平台　星图 ID　昵称\n从飞书直接复制，或用英文逗号分列'
            }
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        </label>
        <div className="apart">
          <Button kind="text" onClick={downloadTemplate}>
            下载 CSV 模板
          </Button>
          <Button kind="text" onClick={importSample}>
            使用教学样例
          </Button>
        </div>
        <label className="inline">
          <input type="checkbox" required />
          已确认数据来源允许本项目内部筛选，表内仅使用获准的抖音候选资料。
        </label>
      </Form>
    </Sheet>
  );
}

function Preview({ kind, rows }: { kind: IdKind; rows: ParsedRow[] }) {
  const ok = rows.filter((r) => !r.issue).length;
  return (
    <>
      <div className="notice">
        共 {rows.length} 行　可导入 <b>{ok}</b> 行　跳过 {rows.length - ok} 行
      </div>
      <div className="tablebox dypre topgap">
        <table className="dytable">
          <thead>
            <tr>
              <th>表格行</th>
              <th>{idNames[kind]}</th>
              <th>昵称</th>
              <th>处理</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n}>
                <td>{r.n}</td>
                <td>{r.id.slice(0, 65)}</td>
                <td>{r.nick.slice(0, 45)}</td>
                <td>
                  <Badge tone={r.issue ? 'amber' : ''}>
                    {r.issue || '进入核验池'}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function MappingSheet() {
  const { intakeStage: stage } = useStudio();
  if (!stage) return null;
  const t = currentTask();
  const { mapping: m } = stage;
  const columns = (stage.table[0] ?? []).map(
    (name, i) => [i, i + 1 + ' · ' + name.slice(0, 40)] as const,
  );
  const column = (
    label: string,
    key: Exclude<keyof Mapping, 'kind'>,
    none = '请选择',
  ) => (
    <Pick
      label={label}
      value={m[key]}
      onChange={(e) => setMapping({ ...m, [key]: Number(e.target.value) })}
      options={[[-1, none], ...columns]}
    />
  );
  let rows: ParsedRow[] = [];
  let problem = '';
  try {
    rows = checkRows(stage.table, m, pool());
  } catch (e) {
    problem = e instanceof Error ? e.message : '无法识别这张表。';
  }
  return (
    <Sheet
      title="确认字段与去重结果"
      size="wide"
      foot={
        <>
          <Button onClick={backToImport}>返回</Button>
          <Button kind="primary" onClick={acceptImport}>
            导入可用行
          </Button>
        </>
      }
    >
      <div>
        <Badge>{originNames[stage.src]}</Badge>　{stage.captured}　{t.title} · V
        {t.version}
      </div>
      <div className="two">
        <Pick
          label="标识类型"
          value={m.kind}
          onChange={(e) => setMapping({ ...m, kind: e.target.value as IdKind })}
          options={Object.entries(idNames)}
        />
        {column('标识列', 'key')}
        {column('昵称列', 'name')}
        {column('平台列', 'platform', '无此列 · 全表为抖音')}
      </div>
      <small>
        同类型标识做精确去重。昵称相同也不会跨标识合并。报价、IP
        驻地和预估播放不自动带入审核。
      </small>
      {problem ? (
        <div className="warn">{problem}</div>
      ) : (
        <div>
          <Preview kind={m.kind} rows={rows} />
        </div>
      )}
    </Sheet>
  );
}

export function IntakeReviewSheet({ index: opened }: { index: number }) {
  // 名单会随别人的改动刷新，序号可能变，所以认编号。
  const [key] = useState(() => pool()[opened]?.key);
  const index = pool().findIndex((x) => x.key === key);
  const row = pool()[index];
  const [d, setForm] = useState<ProofForm>(row?.proof ?? {});
  if (!row)
    return (
      <Sheet title="这条记录已不在名单里" size="compact" foot={<CloseButton />}>
        <p>可能已被移除，或授权已撤销。</p>
      </Sheet>
    );
  const t = currentTask();
  const demo = row.src === 'demo';
  const result = assessRow({ ...row, proof: d }, true);
  const day = today();
  const saved = row.proof;
  const registered = isGrantRef(grantRef(saved.rights));
  const frozen = registered && !grants.blockReason(saved, demo, day);
  const text = (
    label: string,
    key: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <Field
      label={label}
      name={key}
      required={false}
      value={d[key] ?? ''}
      onChange={(e) => setForm({ ...d, [key]: e.target.value })}
      {...extra}
    />
  );
  const tick = (key: string, label: string) => (
    <label className="inline">
      <input
        type="checkbox"
        checked={d[key] === 'on'}
        onChange={(e) => setForm({ ...d, [key]: e.target.checked ? 'on' : '' })}
      />
      {label}
    </label>
  );
  const choose = (
    label: string,
    key: string,
    options: readonly (readonly [string, string])[],
  ) => (
    <Pick
      label={label}
      value={d[key] ?? options[0]?.[0]}
      onChange={(e) => setForm({ ...d, [key]: e.target.value })}
      options={options}
    />
  );
  return (
    <Sheet
      title="按任务核验资料"
      size="wide"
      foot={
        <>
          <Button kind="danger" onClick={() => removeRow(index)}>
            移除此条
          </Button>
          <div className="spacer" />
          <CloseButton />
          <Submit form="proof">保存核验</Submit>
        </>
      }
    >
      <div className="apart">
        <h2>{row.nick}</h2>
        <StatusBadge result={result} />
      </div>
      <p className="meta">
        {idNames[row.kind]}　{row.id} · {row.batch} · 原表第 {row.n} 行
      </p>
      <div className="notice">
        <b>
          {t.title} · {term(t.codes[2])}
        </b>
        <p>{t.must}</p>
      </div>
      <div className="apart">
        <small>
          可分次填写。证据使用内部编号，{serverMode ? '服务端' : '浏览器'}
          会保留非教学授权的编号、期限、用途和撤权标记。
        </small>
        {demo && (
          <Button onClick={() => setForm(sampleProof(index, t))}>
            填入模拟凭证
          </Button>
        )}
      </div>
      <Form id="proof" onSubmit={() => saveProof(index, d)}>
        <h3>账号归属与用途</h3>
        <div className="two">
          {text('核对后的内部账号编号', 'bound')}
          {text('复核人代号', 'owner')}
        </div>
        {tick(
          'checked',
          '已核实本次账号归属、资料有效期和用于筛选的许可。未使用受限的开放平台用户数据评定资格。',
        )}
        <div className="divider" />
        <h3>作品与动作</h3>
        <small>
          须核对两件独立原作。无法观看时留空。时间段按分秒填写，例如
          00:10–00:24。
        </small>
        <div className="two">
          {text('原作 A 编号', 'first')}
          {text('A 起止时间', 'span1')}
          {text('原作 B 编号', 'second')}
          {text('B 起止时间', 'span2')}
        </div>
        {text('观察到的动作及反例核查', 'action')}
        {tick(
          'observed',
          '已观看并核实两件独立作品，确认动作均由该达人完成或引导',
        )}
        <div className="divider" />
        <h3>可用于本次评估的指标</h3>
        <div className="two">
          {text('凭证索引与来源', 'ref')}
          {text('统计截止日', 'at', { type: 'date', max: day })}
          {text('粉丝快照（人）', 'fans', { type: 'number', min: 1 })}
          {text('目标客源城市或省份', 'region')}
        </div>
        {text('该地区粉丝占比（%）', 'rate', {
          type: 'number',
          min: 0,
          max: 100,
          step: 'any',
        })}
        <label className="field">
          <span>最近 15 条有效作品播放次数，按空格或换行分隔，不加千分位</span>
          <textarea
            rows={3}
            value={d.plays ?? ''}
            onChange={(e) => setForm({ ...d, plays: e.target.value })}
          />
        </label>
        <div className="meta">
          近 15 条均播　{metric(result.avg)}　　预估 CPM　
          {result.cpm === null ? '不可算' : money(result.cpm)}
        </div>
        {tick(
          'metrics',
          '已核对后台来源、统计口径、样本顺序和剔除记录。未用播放中位数、预计播放或 IP 驻地代填。',
        )}
        <div className="divider" />
        <h3>核实本次合作</h3>
        {text('规格与费用范围', 'spec')}
        <div className="two">
          {text('本次报价（元）', 'fee', {
            type: 'number',
            min: 0,
            step: 0.01,
          })}
          {text('报价有效期至', 'until', { type: 'date' })}
        </div>
        {tick('available', '已确认档期、拍摄条件及本次交付范围')}
        <div className="divider" />
        <h3>授权与撤权</h3>
        <small>
          每份授权用唯一的非个人编号，例如
          G-AB1234。有效期含截止日，按北京时间判断。每个任务须独立核对授权用途。变更权限请撤销旧编号后重新核验。
        </small>
        <div className="two">
          {text('授权编号', 'rights', { readOnly: frozen })}
          {text('授权有效至', 'grantUntil', { type: 'date' })}
        </div>
        {choose('当前凭证状态', 'grantStatus', [
          ['pending', '待核实'],
          ['active', '已核实有效'],
        ])}
        {tick('allowReview', '授权明确允许本任务的内部评估')}
        {tick('allowExport', '另有许可导出内部核验清单（仅含可内审行）')}
        {tick('allowModel', '另有许可交给模型分析，助手才能看到这一行')}
        {registered && (
          <Button
            kind="danger"
            onClick={() => withdrawGrant(saved.rights, demo)}
          >
            撤销这份授权
          </Button>
        )}
        {choose('账号与本次合作风险', 'risk', [
          ['', '尚未核实'],
          ['ok', '两项均已核实通过'],
          ['ban', '存在否决项'],
        ])}
        <div className="divider" />
        <h3>人工评分</h3>
        <small>
          各项 0–100 分。资料不足时可先保存，缺项不计算综合分。风险否决优先。
        </small>
        <div className="dygrades">
          {dimensions.map((name, i) => (
            <div key={name}>
              {text(name + ' · ' + weights[i] + '%', 's' + i, {
                type: 'number',
                min: 0,
                max: 100,
                step: 'any',
              })}
            </div>
          ))}
        </div>
        <div className="notice" role="status">
          {result.status}　
          {result.hold
            ? '停止提报，需人工处理风险。'
            : result.score !== null
              ? '加权分 ' +
                metric(result.score) +
                '。仅用于内部复核，未变更演示名单。'
              : result.missing.join('、')}
        </div>
      </Form>
    </Sheet>
  );
}

export const WithdrawSheet = () => (
  <Sheet
    title="按编号撤销授权"
    foot={
      <>
        <CloseButton />
        <Submit form="withdraw">下一步</Submit>
      </>
    }
  >
    <Form id="withdraw" onSubmit={(v) => withdrawGrant(v('grant'), false)}>
      <Field label="非教学授权编号" name="grant" />
      <p>
        撤销会清除{serverMode ? '本组织' : '本浏览器内'}
        所有任务及版本中使用该编号的核验记录，并阻止编号复用。无法召回已下载的文件，也不会修改飞书。
      </p>
    </Form>
  </Sheet>
);

const guide = [
  {
    topic: '投前发现',
    title: '巨量星图 · 达人广场',
    note: 'L3 及以上客户可查看导出权益。在「找达人」筛选后导出，从站内信获取飞书表格。实际字段、次数和额度以客户账号为准。系统只接收获准的列。',
    url: 'https://www.xingtu.cn/help-center/demander/120115',
  },
  {
    topic: '历史与自荐',
    title: '内部飞书表 / 达人提交',
    note: '无导出权益时，可以用已有授权的内部记录或商务报名表启动。当前支持粘贴和 UTF-8 CSV。正式飞书连接需获表格访问及业务使用许可。历史价仅作询价线索。',
  },
  {
    topic: '标识核对',
    title: '星图 ID、抖音 UID、抖音号分开存',
    note: '官方权限清单列有 UID 与星图标识查询。申请相应权限后才能核验关联。旧表的抖音 ID 先当作历史标识，不能用昵称自动归并，也不能将抖音号直接当作 UID。',
    url: 'https://open.oceanengine.com/labels/34/docs/1699352157034496?origin=left_nav',
  },
  {
    topic: '作品与商务',
    title: '核验来源、样片与报价',
    note: '星图中的播放中位数、预计播放不能替代近 15 条有效作品的平均播放量。按拍摄规格另核报价、授权及有效期。第三方数据仅在来源、使用目的、留存及对客展示权清楚时使用。',
    url: 'https://www.xingtu.cn/help-center/demander/114908',
  },
  {
    topic: '用途限制',
    title: '抖音开放平台 · 移动 / 网站应用',
    note: '用户同意授权后，仍需遵守能力用途限制。本方案不将该渠道的用户数据用于资格评定，也不把授权视为允许跨客户复用。',
    url: 'https://developer.open-douyin.com/docs/resource/zh-cn/dop/operation-standard/platform-capabilities/usage-spec',
  },
  {
    topic: '投后回收',
    title: '巨量引擎商业开放平台 · 星图',
    note: '按已获准的客户账号读取本账号的任务、订单、作品与投后报表。按客户、任务、订单和作品关联，保留时间窗和流量口径。本原型未调用 API。',
    url: 'https://open.oceanengine.com/docs/1696710606442496',
  },
  {
    topic: '归因复核',
    title: '营销报告与生活服务',
    note: '任务报告可核对排除营销流量后的指标。缺少自然和付费拆分时留空。景区团购、核销需另核商户权限和归因凭证，避免将全店成交归给某位达人。',
    url: 'https://www.xingtu.cn/help-center/demander/115182',
  },
];
const Link = ({ url, children }: { url: string; children: string }) => (
  <a href={url} rel="noreferrer noopener" target="_blank">
    {children}
  </a>
);
export const GuideSheet = () => (
  <Sheet
    title="数据路径与使用范围"
    foot={
      <Button kind="primary" onClick={closeSheet}>
        完成
      </Button>
    }
  >
    <div className="notice">
      当前仅开放本地表格核验。平台接口、自动同步和客户授权均未连接。
    </div>
    {guide.map((x) => (
      <div key={x.topic} className="block">
        <div className="apart">
          <Badge tone="gray">{x.topic}</Badge>
          {x.url && <Link url={x.url}>官方说明</Link>}
        </div>
        <h3>{x.title}</h3>
        <p>{x.note}</p>
      </div>
    ))}
    <Link url="https://developer.open-douyin.com/docs/resource/zh-CN/local-life/develop/capability/basic/order-query-introduce">
      抖音生活服务 · 订单查询说明
    </Link>
  </Sheet>
);
