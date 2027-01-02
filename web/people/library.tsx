import { useEffect, useState } from 'react';
import { money } from '../../src/domain/format.ts';
import { idNames, today } from '../../src/domain/intake.ts';
import {
  answerNames,
  factsOf,
  type Match,
  matchPeople,
  type Person,
  SEATS,
  usable,
} from '../../src/domain/people.ts';
import { term } from '../../src/domain/catalog.ts';
import {
  Badge,
  Button,
  Criteria,
  Empty,
  Heading,
  Tabs,
} from '../shared/elements.tsx';
import { Options } from '../shared/form.tsx';
import {
  addSamples,
  clearSamples,
  loadPeople,
  needOf,
} from '../state/people.ts';
import {
  openSheet,
  projectOf,
  serverMode,
  update,
  useStudio,
} from '../state/studio.ts';

export const answerTone = { yes: '', no: 'red', unknown: 'gray' } as const;
const open = (p: Person) => () => openSheet({ kind: 'person', id: p.id });

export function People() {
  const s = useStudio();
  const { remote, people, peopleFailed } = s;
  const waiting = !!remote && remote.role !== 'viewer' && !people;
  useEffect(() => {
    if (waiting) loadPeople();
  }, [waiting]);
  const [view, setView] = useState<'find' | 'all'>('find');

  if (!serverMode || !remote)
    return (
      <>
        <Heading title="达人库" />
        <Empty>
          演示模式没有达人库。用 npm run serve
          启动服务端后，可以导入名单、记录看过的作品和对方的回复。
        </Empty>
      </>
    );
  if (remote.role === 'viewer')
    return (
      <>
        <Heading title="达人库" />
        <Empty>只读成员看不到达人库，请找项目负责人。</Empty>
      </>
    );
  if (!people)
    return (
      <>
        <Heading title="达人库" />
        {peopleFailed ? (
          <Empty action={<Button onClick={loadPeople}>再试一次</Button>}>
            没能读到达人库，已存的内容还在。
          </Empty>
        ) : (
          <Empty>正在读取…</Empty>
        )}
      </>
    );

  const ready = people.filter((p) => usable(p, today())).length;
  const edits = remote.role !== 'reviewer';
  const samples = people.some((p) => p.demo);
  if (!people.length)
    return (
      <>
        <Heading
          title="达人库"
          note="还没有人。导入有权使用的名单，再逐个登记授权。"
        >
          {edits && (
            <>
              <Button onClick={addSamples}>放入教学样例</Button>
              <Button
                kind="primary"
                onClick={() => openSheet({ kind: 'peopleImport' })}
              >
                导入名单
              </Button>
            </>
          )}
        </Heading>
      </>
    );
  return (
    <>
      <Heading
        title="达人库"
        note={
          `${people.length} 人，${ready} 人可以参与匹配。` +
          (samples ? '现在都是虚构的教学样例。' : '')
        }
      >
        {edits &&
          (samples ? (
            <Button onClick={clearSamples}>移除教学样例</Button>
          ) : (
            <Button onClick={() => openSheet({ kind: 'peopleImport' })}>
              导入名单
            </Button>
          ))}
      </Heading>
      <Tabs
        items={[
          ['find', '为任务找人'],
          ['all', `全部 ${people.length}`],
        ]}
        value={view}
        onPick={setView}
      />
      {view === 'find' ? (
        <Find people={people} onAll={() => setView('all')} />
      ) : (
        <All people={people} />
      )}
    </>
  );
}

function Find({ people, onAll }: { people: Person[]; onAll: () => void }) {
  const s = useStudio();
  const p = projectOf(s);
  const { task, max } = s.seek;
  const t = p.tasks[task] ?? p.tasks[0];
  const need = needOf(s, task, max);
  if (!t || !need) return <Empty>这个项目还没有拍摄任务。</Empty>;
  const day = today();
  const list = matchPeople(people, need, day);
  const fits = list.filter((m) => m.fit.answer === 'yes').length;
  const maybe = list.filter((m) => m.fit.answer === 'unknown').length;
  const out = people.length - list.length;
  return (
    <>
      <div className="seek">
        <label className="field">
          <span>拍摄任务</span>
          <select
            value={task}
            onChange={(e) =>
              update({ seek: { ...s.seek, task: Number(e.target.value) } })
            }
          >
            <Options options={p.tasks.map((x, i) => [i, x.title])} />
          </select>
        </label>
        <label className="field">
          <span>单条最高价（元），0 为不限</span>
          <input
            type="number"
            min={0}
            value={max}
            onChange={(e) =>
              update({
                seek: {
                  ...s.seek,
                  max: Math.max(0, Number(e.target.value) || 0),
                },
              })
            }
          />
        </label>
      </div>
      <Criteria task={t} />
      <h2 className="seekResult">
        {fits >= SEATS
          ? `${fits} 人符合，够 3 主 1 备`
          : fits
            ? `${fits} 人符合，还差 ${SEATS - fits} 人`
            : '还没有完全符合的人'}
      </h2>
      {fits < SEATS && (
        <p className="meta">
          {maybe
            ? `先补齐排在前面 ${maybe} 人还不知道的事。`
            : '库里没有可以继续核实的人，需要导入新名单。'}
        </p>
      )}
      <ul className="rows">
        {list.map((m) => (
          <MatchRow key={m.person.id} {...m} />
        ))}
      </ul>
      {!list.length && <Empty>没有可以参与匹配的人。</Empty>}
      {out > 0 && (
        <div className="apart">
          <small>另有 {out} 人没有有效授权，没有参与匹配。</small>
          <Button kind="text" onClick={onAll}>
            去登记授权
          </Button>
        </div>
      )}
    </>
  );
}
const MatchRow = ({ person: p, fit }: Match) => (
  <li className="matchRow">
    <div className="apart">
      <span>
        <b>{p.name}</b> <small>{p.id} 号</small>
      </span>
      <Badge tone={answerTone[fit.answer]}>
        {fit.answer === 'unknown'
          ? `还有 ${fit.conditions.filter((c) => c.answer === 'unknown').length} 件事不知道`
          : answerNames[fit.answer]}
      </Badge>
    </div>
    <dl className="conditions">
      {fit.conditions.map((c) => (
        <div key={c.topic} className={'answer-' + c.answer}>
          <dt>{c.label}</dt>
          <dd>{c.why}</dd>
        </div>
      ))}
    </dl>
    <Button onClick={open(p)} aria-label={'查看' + p.name}>
      查看依据
    </Button>
  </li>
);

function All({ people }: { people: Person[] }) {
  const [query, setQuery] = useState('');
  const [batch, setBatch] = useState('');
  const [state, setState] = useState('');
  const day = today();
  const followOf = (p: Person) => factsOf(p, 'follow').at(-1)?.data;
  const batches = [...new Set(people.map((p) => p.batch))];
  const shown = people.filter(
    (p) =>
      (p.name + ' ' + p.account + ' ' + p.id + ' 号').includes(query.trim()) &&
      (!batch || p.batch === batch) &&
      (!state ||
        (state === 'grant'
          ? !usable(p, day)
          : usable(p, day) && (followOf(p)?.state ?? '待联系') === state)),
  );
  return (
    <>
      <div className="seek">
        <label className="field">
          <span>昵称、标识或编号</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className="field">
          <span>名单批次</span>
          <select value={batch} onChange={(e) => setBatch(e.target.value)}>
            <Options options={[['', '全部批次'], ...batches]} />
          </select>
        </label>
        <label className="field">
          <span>进展</span>
          <select value={state} onChange={(e) => setState(e.target.value)}>
            <Options
              options={[
                ['', '全部进展'],
                ['grant', '要登记授权'],
                '待联系',
                '已联系',
                '等回复',
                '已回复',
                '暂不跟进',
              ]}
            />
          </select>
        </label>
      </div>
      <ul className="rows">
        {shown.map((p) => {
          const follow = followOf(p);
          const fee = factsOf(p, 'reply').findLast(
            (r) => r.data.fee !== null && r.data.until >= day,
          )?.data.fee;
          const abilities = [
            ...new Set(
              factsOf(p, 'work')
                .filter((w) => w.data.verdict === 'yes')
                .map((w) => term(w.data.ability)),
            ),
          ];
          return (
            <li key={p.id}>
              <button
                type="button"
                className="plain personRow"
                onClick={open(p)}
              >
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.id} 号 · {idNames[p.idKind]} {p.account}
                  </small>
                </span>
                {usable(p, day) ? (
                  <>
                    <span>
                      {abilities.join('、') || '还没看到能拍什么'}
                      <small>{fee ? money(fee) : '没有当期报价'}</small>
                    </span>
                    <span>
                      {follow?.state ?? '待联系'}
                      <small>{follow?.owner ?? '没有负责人'}</small>
                    </span>
                  </>
                ) : (
                  <Badge tone="amber">{p.blocked || '授权已过期'}</Badge>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!shown.length && <Empty>没有符合条件的人。</Empty>}
    </>
  );
}
