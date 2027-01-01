import { ChevronRight, Copy, SlidersHorizontal } from 'lucide-react';
import { money } from '../../src/domain/format.ts';
import { findJob, scopes, usedCost } from '../../src/domain/jobs.ts';
import { type Level, levelNames } from '../../src/domain/project.ts';
import { Badge, Button, Empty, Heading, Meter } from '../shared/elements.tsx';
import { Field, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { openJob, saveLedger } from '../state/jobs.ts';
import { poolSize, setLevel } from '../state/roster.ts';
import {
  closeSheet,
  confirmFirst,
  go,
  openSheet,
  project,
  projectOf,
  resetDemo,
  useStudio,
} from '../state/studio.ts';

export function Ledger() {
  const p = projectOf(useStudio());
  const { cap, charges, forms, partners } = p.studio;
  const used = usedCost(p);
  const pending = forms.filter((x) => x.state === '待审核').length;
  const sources = [
    ['内部达人库', poolSize() + ' 位示例达人', '本地'],
    [
      '伙伴库',
      '3 位跨领域线索 · 每次模拟 6 元',
      partners ? '已开启' : '已停用',
    ],
    ['达人自荐', '人工核实后可用于本项目召回', '待审核 ' + pending],
    ['抖音 / 星图', '仅核验手动导入的数据，刷新即清除', '未联网'],
  ];
  return (
    <>
      <Heading
        title="数据与权限"
        note="按项目核算模拟取数成本，授权范围由你决定。"
      >
        <Button
          icon={SlidersHorizontal}
          onClick={() => openSheet({ kind: 'permissions' })}
        >
          智能体授权
        </Button>
        <Button icon={Copy} kind="primary" onClick={() => go('connect')}>
          抖音接入
        </Button>
      </Heading>
      <div className="two ledgerGrid">
        <div className="block">
          <h2>数据来源</h2>
          {sources.map(([name, note, state]) => (
            <div key={name} className="apart sourceRow">
              <div>
                <b>{name}</b>
                <small>{note}</small>
              </div>
              <Badge tone="gray">{state}</Badge>
            </div>
          ))}
        </div>
        <Form
          key={cap + String(partners)}
          id="ledger"
          className="block"
          onSubmit={(v) => saveLedger(Number(v('cap')), v('access') === 'on')}
        >
          <div className="apart">
            <h2>取数控制</h2>
            <Badge>本地演示</Badge>
          </div>
          <div className="apart">
            <small>已使用 {money(used)}</small>
            <small>可用 {money(cap - used)}</small>
          </div>
          <Meter value={used} max={cap} />
          <Pick
            label="允许访问模拟伙伴库"
            name="access"
            defaultValue={partners ? 'on' : 'off'}
            options={[
              ['on', '允许'],
              ['off', '仅内部库和自荐'],
            ]}
          />
          <Field
            label="项目取数上限（元）"
            name="cap"
            type="number"
            min={used}
            max={100000}
            defaultValue={cap}
          />
          <button type="submit" className="primary">
            保存设置
          </button>
        </Form>
      </div>
      <div className="sectionHead">
        <h2>取数明细</h2>
        <small>独立于达人合作预算，金额均为示例</small>
      </div>
      <div className="paperBox inset">
        {charges.map((c, i) => (
          <div key={i} className="apart sourceRow">
            <div>
              <b>{findJob(p, c.job)?.title}</b>
              <small>
                {c.at}　·　{scopes[c.source]}　·　{c.count} 人　·　{c.reason}
              </small>
            </div>
            <div className="actions">
              {money(c.amount)}
              <Button
                icon={ChevronRight}
                kind="text"
                onClick={() => openJob(c.job)}
              >
                查看任务
              </Button>
            </div>
          </div>
        ))}
        {!charges.length && <Empty>还没有记录</Empty>}
      </div>
      <small className="fineprint">
        授权仅在本机原型内生效。已登记的线索保留在项目中。不会抓取平台数据、向外部服务发送素材或实际结算。
      </small>
    </>
  );
}

const levelNotes = [
  '仅分析，不自动改名单。每一步寻人由你手动推进。',
  '自动查找和归纳证据。你批准后才调整名单。',
  '收到指令后，在原预算内调整未锁定的草稿。',
  '包含 L3。项目变动时巡检空缺、超支和商务风险，自动在内部库补找，等你复核。',
];
export function PermissionsSheet() {
  const p = project();
  return (
    <Sheet
      title="智能体授权"
      size="compact"
      foot={
        <>
          <Button
            kind="danger"
            onClick={() =>
              confirmFirst(
                '重置示例项目',
                '仅替换鲁源村初始示例。你新建的其他项目会保留。',
                '确认',
                resetDemo,
              )
            }
          >
            重置示例
          </Button>
          <Button kind="primary" onClick={closeSheet}>
            完成
          </Button>
        </>
      }
    >
      <small>当前项目 · {p.title}</small>
      {levelNotes.map((note, i) => (
        <button
          key={note}
          type="button"
          className={'choice ' + (p.studio.level === i + 1 ? 'chosen' : '')}
          aria-pressed={p.studio.level === i + 1}
          onClick={() => setLevel((i + 1) as Level)}
        >
          <b>
            L{i + 1}　{levelNames[i]}
          </b>
          <span>{note}</span>
        </button>
      ))}
      <div className="notice">
        超额、证据核准、客户提案均由人决定。不会自动联络、付款或写回平台。
      </div>
      <small>
        示例与操作记录只保存在本机浏览器。Ctrl / ⌘ + K 打开助手，Ctrl / ⌘ + Z
        撤销上一步。
      </small>
    </Sheet>
  );
}
