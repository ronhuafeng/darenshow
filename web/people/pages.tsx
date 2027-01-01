import {
  ChevronRight,
  Copy,
  ListChecks,
  MessagesSquare,
  PencilLine,
  Plus,
  Radar,
  ScanLine,
  Search,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { term } from '../../src/domain/catalog.ts';
import { creators } from '../../src/domain/creators.ts';
import { feeOf, inPool, seatOf } from '../../src/domain/eligibility.ts';
import { money } from '../../src/domain/format.ts';
import {
  Badge,
  Button,
  Empty,
  Heading,
  Person,
  Shot,
  Tabs,
} from '../shared/elements.tsx';
import { dealStage, dealStages } from '../state/collab.ts';
import {
  go,
  noFilters,
  openSheet,
  projectOf,
  update,
  useStudio,
} from '../state/studio.ts';

export function Library() {
  const s = useStudio();
  const p = projectOf(s);
  const { sight } = s.filters;
  const [query, setQuery] = useState('');
  const shown = creators.filter(
    (c) =>
      inPool(p, c.id) &&
      [
        c.name,
        c.city,
        c.category,
        ...c.skills.map(term),
        ...c.works.flatMap((w) => [w.title, w.span, w.action]),
      ]
        .join()
        .includes(query),
  );
  if (sight.length)
    shown.sort((a, b) => sight.indexOf(a.id) - sight.indexOf(b.id));
  return (
    <>
      <Heading
        title="达人档案"
        note="打开档案，核对能力、受众、报价和合作记录。"
      >
        <Button
          icon={ListChecks}
          onClick={() => openSheet({ kind: 'applications' })}
        >
          自荐审核
        </Button>
        <Button
          icon={UserPlus}
          kind="primary"
          onClick={() => openSheet({ kind: 'apply', id: 3, form: -1 })}
        >
          达人自荐
        </Button>
        <Button icon={Copy} onClick={() => go('connect')}>
          抖音接入
        </Button>
        <Button
          icon={ScanLine}
          kind="soft"
          onClick={() => openSheet({ kind: 'reference' })}
        >
          以图找人
        </Button>
      </Heading>
      <div className="tools">
        <div className="row searchcell">
          <Search size={18} aria-hidden />
          <input
            aria-label="搜索达人档案"
            placeholder="搜昵称、城市、能力或作品"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="pile">
        {sight.length > 0 && (
          <div className="notice">
            按参考图色彩相似度排序 ·{' '}
            <Button kind="text" onClick={() => update({ filters: noFilters })}>
              重置
            </Button>
          </div>
        )}
        {shown.map((c) => (
          <button
            key={c.id}
            type="button"
            className="librow"
            onClick={() =>
              openSheet({ kind: 'profile', id: c.id, index: s.idx, tab: 0 })
            }
          >
            <Person id={c.id} size={44} />
            <span className="minishots">
              {c.works.map((w) => (
                <Shot key={w.title} frame={w.frame} label={w.title} />
              ))}
            </span>
            <span className="libcat">
              {c.category}
              <small>{c.skills.map(term).join(' / ')}</small>
            </span>
            <b>{money(feeOf(p, c.id))}</b>
            <ChevronRight size={16} aria-hidden />
          </button>
        ))}
        {!shown.length && <Empty>没有匹配的记录。</Empty>}
      </div>
    </>
  );
}

export function Crm() {
  const s = useStudio();
  const p = projectOf(s);
  const { deals, forms } = p.studio;
  const ids = [
    ...new Set([
      ...p.tasks.flatMap((t) => [t.lead, t.alt]).filter((id) => id !== null),
      ...Object.keys(deals).map(Number),
      ...forms.filter((x) => x.state === '已核实').map((x) => x.id),
    ]),
  ];
  const inStage = (stage: string) =>
    ids.filter((id) => stage === '全部' || dealStage(p, id) === stage);
  const shown = inStage(s.crmStage);
  const add = () => openSheet({ kind: 'pickDeal' });
  return (
    <>
      <Heading
        title="商务跟进"
        note="主推、备选和已建立联系的达人。仅记录模拟沟通，不发送消息。"
      >
        <Button
          icon={MessagesSquare}
          onClick={() => openSheet({ kind: 'inbox' })}
        >
          协作收件箱
        </Button>
        <Button icon={Plus} kind="primary" onClick={add}>
          新增跟进
        </Button>
      </Heading>
      <Tabs
        value={s.crmStage}
        onPick={(crmStage) => update({ crmStage })}
        items={['全部', ...dealStages].map(
          (stage) =>
            [
              stage,
              <>
                {stage} <em>{inStage(stage).length}</em>
              </>,
            ] as const,
        )}
      />
      <div className="paperBox inset">
        {shown.map((id) => {
          const deal = deals[id];
          const index = p.tasks.findIndex((t) => seatOf(t, id));
          const t = p.tasks[index];
          const stage = dealStage(p, id);
          const lost = stage === '已婉拒';
          return (
            <div key={id} className="crmLine">
              <button
                type="button"
                className="plain"
                onClick={() =>
                  openSheet({
                    kind: 'profile',
                    id,
                    index: Math.max(index, 0),
                    tab: 0,
                  })
                }
              >
                <Person id={id} />
              </button>
              <div>
                <b>{t ? seatOf(t, id) + ' · ' + t.title : '储备人选'}</b>
                <small>
                  {deal?.note || '尚无沟通记录'}
                  {deal?.follow && ' · 下次 ' + deal.follow}
                </small>
              </div>
              <div>
                <b>{money(feeOf(p, id))}</b>
                <small>
                  {deal?.date || '待定档'}
                  {deal?.date && deal.date > p.date && ' · 晚于首发'}
                </small>
              </div>
              <Badge tone={lost ? 'amber' : 'gray'}>{stage}</Badge>
              <div className="actions">
                {lost ? (
                  <Button
                    icon={Radar}
                    kind="tint"
                    onClick={() =>
                      openSheet({
                        kind: 'plans',
                        strategy: 0,
                        cap: 0,
                        omit: id,
                      })
                    }
                  >
                    找替补
                  </Button>
                ) : (
                  <Button
                    icon={PencilLine}
                    kind="text"
                    onClick={() => openSheet({ kind: 'message', id })}
                  >
                    拟邀约
                  </Button>
                )}
                <Button
                  icon={MessagesSquare}
                  onClick={() => openSheet({ kind: 'deal', id })}
                >
                  跟进
                </Button>
              </div>
            </div>
          );
        })}
        {!shown.length && (
          <Empty
            action={
              <Button icon={Plus} onClick={add}>
                新增跟进
              </Button>
            }
          >
            暂无此阶段的人选
          </Empty>
        )}
      </div>
      <div className="notice topgap">
        确认报价后，草稿会按成交价重算。婉拒会阻止此账号再次入围。替补方案需要你确认。
      </div>
    </>
  );
}
