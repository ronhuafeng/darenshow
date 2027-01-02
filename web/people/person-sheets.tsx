import { useState } from 'react';
import { tags, term } from '../../src/domain/catalog.ts';
import { parseTable } from '../../src/domain/csv.ts';
import { money } from '../../src/domain/format.ts';
import {
  checkRows,
  guessColumns,
  type IdKind,
  idNames,
  type Mapping,
  originNames,
  today,
} from '../../src/domain/intake.ts';
import {
  answerNames,
  type Fact,
  fitOf,
  followStates,
  type ImportedRow,
  outcomeResults,
  type Person,
  questionsFor,
  type RowOutcome,
  rowOutcome,
  usable,
} from '../../src/domain/people.ts';
import {
  Badge,
  Button,
  CloseButton,
  FileButton,
  Submit,
} from '../shared/elements.tsx';
import { Area, Check, Field, Form, Pick } from '../shared/form.tsx';
import { readText } from '../shared/read-text.ts';
import { Sheet } from '../shared/sheet.tsx';
import { withdrawGrant } from '../state/intake.ts';
import {
  importPeople,
  needOf,
  removePerson,
  saveFact,
  voidFact,
} from '../state/people.ts';
import {
  type PersonForm,
  getState,
  openSheet,
  projectOf,
  say,
  useStudio,
} from '../state/studio.ts';
import { answerTone } from './library.tsx';

const verdictNames = {
  yes: '看到了',
  no: '没有',
  unsure: '看不出来',
} as const;
const dayOf = (at: string) =>
  new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
const can = (role: 'reviewer' | 'operator' | 'admin'): boolean => {
  const order = ['viewer', 'reviewer', 'operator', 'admin'];
  const mine = getState().remote?.role ?? 'viewer';
  return order.indexOf(mine) >= order.indexOf(role);
};
const Gone = () => (
  <Sheet title="这位达人已不在库里" size="compact" foot={<CloseButton />}>
    <p>可能已被移除，或授权已撤销。</p>
  </Sheet>
);

function describe({ data: d }: Fact): { head: string; text: string } {
  switch (d.kind) {
    case 'work':
      return {
        head: `${term(d.ability)}：${verdictNames[d.verdict]}`,
        text: `${d.work} ${d.span}　${d.saw}`,
      };
    case 'reply':
      return {
        head:
          [
            d.fee !== null && `${money(d.fee)}（${d.spec}）`,
            d.free && `${d.free} 起可拍`,
            d.willing && (d.willing === 'yes' ? '愿意接' : '不愿意接'),
            d.clash && (d.clash === 'yes' ? '有竞品冲突' : '没有竞品冲突'),
          ]
            .filter(Boolean)
            .join('，') || '其他回复',
        text: [d.until && `有效到 ${d.until}`, d.note]
          .filter(Boolean)
          .join('　'),
      };
    case 'follow':
      return { head: `${d.state}，由${d.owner}负责`, text: d.note };
    case 'outcome':
      return { head: d.result, text: d.note };
  }
}
function History({
  person,
  title,
  facts,
  add,
}: {
  person: Person;
  title: string;
  facts: Fact[];
  add: { label: string; form: PersonForm } | null;
}) {
  return (
    <section className="block">
      <div className="apart">
        <h3>{title}</h3>
        {add && (
          <Button
            kind="text"
            onClick={() =>
              openSheet({ kind: 'personForm', id: person.id, form: add.form })
            }
          >
            {add.label}
          </Button>
        )}
      </div>
      {facts.toReversed().map((f) => {
        const { head, text } = describe(f);
        return (
          <div key={f.id} className={f.voidedBy ? 'fact voided' : 'fact'}>
            <div>
              <b>{head}</b>
              {text && <p>{text}</p>}
              <small>
                {[f.by, dayOf(f.at), f.projectTitle]
                  .filter(Boolean)
                  .join(' · ')}
                {f.voidedBy && `　已由${f.voidedBy}作废`}
              </small>
            </div>
            {f.mine && !f.voidedBy && (
              <Button kind="text" onClick={() => voidFact(person.id, f.id)}>
                作废
              </Button>
            )}
          </div>
        );
      })}
      {!facts.length && <small>还没有记录</small>}
    </section>
  );
}

export function PersonSheet({ id }: { id: number }) {
  const s = useStudio();
  const person = s.people?.find((p) => p.id === id);
  if (!person) return <Gone />;
  const p = projectOf(s);
  const t = p.tasks[s.seek.task] ?? p.tasks[0];
  const need = needOf(s, s.seek.task, s.seek.max);
  const day = today();
  const ok = usable(person, day);
  const fit = ok && need ? fitOf(person, need, day) : null;
  const asks =
    fit && need && t
      ? questionsFor(fit, need, { must: t.must, city: p.city })
      : [];
  const twins = s.people?.filter(
    (x) => x.id !== id && x.name === person.name,
  ).length;
  const of = (kind: Fact['data']['kind']) =>
    person.facts.filter((f) => f.data.kind === kind);
  const form = (x: PersonForm) => () =>
    openSheet({ kind: 'personForm', id, form: x });
  const lacksWorks = fit?.conditions.some(
    (c) => c.topic === 'works' && c.answer === 'unknown',
  );
  return (
    <Sheet
      title={person.name}
      size="wide"
      foot={
        <>
          {can('admin') && (
            <Button kind="danger" onClick={() => removePerson(person)}>
              移除
            </Button>
          )}
          <div className="spacer" />
          {!ok ? (
            can('operator') && (
              <Button kind="primary" onClick={form('grant')}>
                登记授权
              </Button>
            )
          ) : lacksWorks || !can('operator') ? (
            can('reviewer') && (
              <Button kind="primary" onClick={form('work')}>
                记下看过的作品
              </Button>
            )
          ) : (
            <Button kind="primary" onClick={form('reply')}>
              记下对方的回复
            </Button>
          )}
        </>
      }
    >
      <p className="meta">
        {person.id} 号 · {idNames[person.idKind]} {person.account} ·{' '}
        {person.batch}
      </p>
      {!!twins && (
        <div className="warn">
          库里还有 {twins} 位同名、标识不同的达人，请核对是不是同一个人。
        </div>
      )}
      {!ok && (
        <div className="warn">
          {person.blocked || '授权已过期'}
          。登记有效授权前，不能看作品、记录或参与匹配。
        </div>
      )}
      {fit && t && (
        <section className="block">
          <div className="apart">
            <h3>能不能拍「{t.title}」</h3>
            <Badge tone={answerTone[fit.answer]}>
              {answerNames[fit.answer]}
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
        </section>
      )}
      {asks.length > 0 && (
        <section className="block">
          <div className="apart">
            <h3>可以这样问</h3>
            <Button
              kind="text"
              onClick={() =>
                void navigator.clipboard.writeText(asks.join('\n')).then(
                  () => say('已复制，发送前请再看一遍。'),
                  () => say('没能复制，请手动选中文字。'),
                )
              }
            >
              复制
            </Button>
          </div>
          <ol className="asks">
            {asks.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
          <small>只是草稿，由你修改和发送。</small>
        </section>
      )}
      {ok && (
        <>
          <History
            person={person}
            title="看过的作品"
            facts={of('work')}
            add={can('reviewer') ? { label: '记一件', form: 'work' } : null}
          />
          <History
            person={person}
            title="对方的回复"
            facts={of('reply')}
            add={can('operator') ? { label: '记回复', form: 'reply' } : null}
          />
          <History
            person={person}
            title="跟进"
            facts={of('follow')}
            add={can('operator') ? { label: '更新跟进', form: 'follow' } : null}
          />
          <History
            person={person}
            title="合作结果"
            facts={of('outcome')}
            add={can('operator') ? { label: '记结果', form: 'outcome' } : null}
          />
          <section className="block">
            <div className="apart">
              <small>
                授权 {person.claim.rights}，有效到 {person.claim.grantUntil}
              </small>
              {can('reviewer') && (
                <Button
                  kind="text"
                  className="danger"
                  onClick={() =>
                    withdrawGrant(person.claim.rights, person.demo)
                  }
                >
                  撤销这份授权
                </Button>
              )}
            </div>
          </section>
        </>
      )}
    </Sheet>
  );
}

const formTitles: Record<PersonForm, string> = {
  grant: '登记授权',
  work: '记下看过的作品',
  reply: '记下对方的回复',
  follow: '更新跟进',
  outcome: '记下合作结果',
};
const abilities = tags
  .filter((t) => t[0]?.startsWith('A'))
  .map((t) => [t[0] ?? '', t[3] ?? ''] as const);

export function PersonFormSheet({
  id,
  form,
}: {
  id: number;
  form: PersonForm;
}) {
  const s = useStudio();
  const person = s.people?.find((p) => p.id === id);
  if (!person) return <Gone />;
  const p = projectOf(s);
  const t = p.tasks[s.seek.task] ?? p.tasks[0];
  const project = p.id;
  const follow = person.facts.findLast((f) => f.data.kind === 'follow')?.data;
  const save = (body: object) => saveFact(form, id, body);
  return (
    <Sheet
      title={formTitles[form]}
      foot={
        <>
          <Button onClick={() => openSheet({ kind: 'person', id })}>
            返回
          </Button>
          <Submit form="person">保存</Submit>
        </>
      }
    >
      <p className="meta">
        {person.name} · {person.id} 号
      </p>
      {form === 'grant' && (
        <Form
          id="person"
          onSubmit={(v) =>
            save({
              claim: {
                rights: v('rights'),
                grantUntil: v('grantUntil'),
                checked: v('checked'),
                allowReview: v('allowReview'),
                allowExport: v('allowExport'),
                allowModel: v('allowModel'),
              },
            })
          }
        >
          <Field label="授权编号，例如 G-AB1234，不含个人信息" name="rights" />
          <Field label="有效到" name="grantUntil" type="date" min={today()} />
          <Check name="checked" required>
            已核对账号归属和授权凭证
          </Check>
          <Check name="allowReview" required>
            授权明确允许内部评估
          </Check>
          <Check name="allowExport">另外允许导出</Check>
          <Check name="allowModel">
            另外允许交给模型分析，助手才能看到这位达人
          </Check>
        </Form>
      )}
      {form === 'work' && (
        <Form
          id="person"
          onSubmit={(v) =>
            save({
              project,
              ability: v('ability'),
              work: v('work'),
              span: v('span'),
              saw: v('saw'),
              verdict: v('verdict'),
            })
          }
        >
          {t && (
            <div className="notice">
              <b>需要看到</b>
              <p>{t.must}</p>
              <b>容易误判</b>
              <p>{t.no}</p>
            </div>
          )}
          <Pick
            label="看的是哪种能力"
            name="ability"
            defaultValue={t?.codes[2]}
            options={abilities}
          />
          <Field label="作品编号，同一件原作用同一个编号" name="work" />
          <Field label="时间段" name="span" placeholder="00:08–00:24" />
          <Area label="看到了什么，谁做的" name="saw" />
          <Pick
            label="结论"
            name="verdict"
            defaultValue="unsure"
            options={[
              ['yes', '看到了，是本人做的'],
              ['no', '没有看到'],
              ['unsure', '看不出来'],
            ]}
          />
        </Form>
      )}
      {form === 'reply' && (
        <Form
          id="person"
          onSubmit={(v) =>
            save({
              project,
              fee: v('fee') ? Number(v('fee')) : null,
              spec: v('spec'),
              free: v('free'),
              willing: v('willing'),
              clash: v('clash'),
              until: v('until'),
              note: v('note'),
            })
          }
        >
          <small>只填对方明确回答的，没问到的留空。</small>
          <Field
            label="报价（元）"
            name="fee"
            type="number"
            min={1}
            required={false}
          />
          <Field
            label="报价包含什么"
            name="spec"
            placeholder="一条短视频，含制作"
            required={false}
          />
          <Field
            label="最早可拍日期"
            name="free"
            type="date"
            required={false}
          />
          <Field
            label="报价和档期有效到"
            name="until"
            type="date"
            required={false}
          />
          <Pick
            label={`愿不愿意接「${p.title}」`}
            name="willing"
            options={[
              ['', '没问到'],
              ['yes', '愿意'],
              ['no', '不愿意'],
            ]}
          />
          <Pick
            label="和这个项目有没有竞品冲突"
            name="clash"
            options={[
              ['', '没问到'],
              ['no', '没有'],
              ['yes', '有'],
            ]}
          />
          <Area label="其他回复" name="note" required={false} />
        </Form>
      )}
      {form === 'follow' && (
        <Form
          id="person"
          onSubmit={(v) =>
            save({
              project,
              owner: v('owner'),
              state: v('state'),
              note: v('note'),
            })
          }
        >
          <Field
            label="负责人"
            name="owner"
            defaultValue={
              follow?.kind === 'follow' ? follow.owner : s.remote?.user.name
            }
          />
          <Pick
            label="进展"
            name="state"
            defaultValue={follow?.kind === 'follow' ? follow.state : undefined}
            options={followStates}
          />
          <Area label="备注" name="note" required={false} />
        </Form>
      )}
      {form === 'outcome' && (
        <Form
          id="person"
          onSubmit={(v) =>
            save({ project, result: v('result'), note: v('note') })
          }
        >
          <p className="meta">项目：{p.title}</p>
          <Pick label="结果" name="result" options={outcomeResults} />
          <Area label="原因或实际表现" name="note" />
        </Form>
      )}
      {(form === 'work' || form === 'reply' || form === 'outcome') && (
        <small>
          记录会留在达人名下，其他项目的同事也能看到。不要写客户名称和联系方式。
        </small>
      )}
    </Sheet>
  );
}

const outcomes: RowOutcome[] = ['新增', '重复', '冲突', '拒绝'];
const Rows = ({ rows }: { rows: ImportedRow[] }) => {
  const other = rows.filter((r) => r.why);
  return (
    <>
      <div className="facts">
        {outcomes.map((o) => (
          <span key={o}>
            <small>{o}</small>
            <b>{rows.filter((r) => r.outcome === o).length} 行</b>
          </span>
        ))}
      </div>
      {other.length > 0 && (
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>原表行</th>
                <th>去向</th>
                <th>原因</th>
              </tr>
            </thead>
            <tbody>
              {other.map((r) => (
                <tr key={r.n}>
                  <td>{r.n}</td>
                  <td>{r.outcome}</td>
                  <td>{r.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

/** 贴入名单、核对字段、看每行去向，三步在一个弹窗里。 */
export function PeopleImportSheet() {
  const { people } = useStudio();
  const [raw, setRaw] = useState('');
  const [meta, setMeta] = useState({
    src: 'own',
    captured: today(),
    batch: '',
  });
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [result, setResult] = useState<ImportedRow[] | null>(null);

  if (result)
    return (
      <Sheet title="名单已处理" foot={<CloseButton>完成</CloseButton>}>
        <Rows rows={result} />
        <small>新增的人还没有授权，登记后才能参与匹配。</small>
      </Sheet>
    );
  if (!mapping)
    return (
      <Sheet
        title="导入名单"
        foot={
          <>
            <CloseButton />
            <Submit form="list">核对字段</Submit>
          </>
        }
      >
        <Form
          id="list"
          onSubmit={(v) => {
            try {
              const table = parseTable(raw);
              setMeta({
                src: v('src'),
                captured: v('captured'),
                batch: v('batch'),
              });
              setMapping(guessColumns(table[0] ?? []));
            } catch (e) {
              say(e instanceof Error ? e.message : '没能读懂这张表。');
            }
          }}
        >
          <small>
            只导入有权使用的名单。需要平台、账号标识和昵称三列，其他列不会保存。
          </small>
          <Area
            label="贴入表格，含表头"
            rows={8}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          <FileButton
            accept=".csv,.tsv,.txt"
            onFile={(f) => void readText(f, setRaw)}
          >
            选择 CSV 文件
          </FileButton>
          <Pick
            label="来源"
            name="src"
            defaultValue={meta.src}
            options={Object.entries(originNames).filter(([k]) => k !== 'demo')}
          />
          <Field
            label="名单日期"
            name="captured"
            type="date"
            max={today()}
            defaultValue={meta.captured}
          />
          <Field
            label="这批叫什么，例如「优先复询」"
            name="batch"
            required={false}
            defaultValue={meta.batch}
          />
        </Form>
      </Sheet>
    );

  const table = parseTable(raw);
  const columns = (table[0] ?? []).map((name, i) => [i, name] as const);
  let rows: ImportedRow[] = [];
  let problem = '';
  try {
    rows = checkRows(
      table,
      mapping,
      (people ?? []).map((p) => ({
        key: p.idKind + '|' + p.account,
        nick: p.name,
        n: 0,
        id: p.account,
        kind: p.idKind,
        issue: '',
      })),
    ).map((r) => rowOutcome(r.n, r.issue));
  } catch (e) {
    problem = e instanceof Error ? e.message : '字段不对，请重新选择。';
  }
  const fresh = rows.filter((r) => r.outcome === '新增').length;
  const pick = (label: string, key: 'key' | 'name' | 'platform') => (
    <Pick
      label={label}
      value={mapping[key]}
      onChange={(e) =>
        setMapping({ ...mapping, [key]: Number(e.target.value) })
      }
      options={[[-1, '没有这一列'], ...columns]}
    />
  );
  return (
    <Sheet
      title="核对字段"
      foot={
        <>
          <Button onClick={() => setMapping(null)}>返回</Button>
          <Button
            kind="primary"
            disabled={!fresh}
            onClick={() => importPeople({ raw, ...meta, mapping }, setResult)}
          >
            {fresh ? `导入 ${fresh} 人` : '没有可导入的人'}
          </Button>
        </>
      }
    >
      <Pick
        label="标识类型"
        value={mapping.kind}
        onChange={(e) =>
          setMapping({ ...mapping, kind: e.target.value as IdKind })
        }
        options={Object.entries(idNames)}
      />
      {pick('标识在哪一列', 'key')}
      {pick('昵称在哪一列', 'name')}
      {pick('平台在哪一列', 'platform')}
      {problem ? <div className="warn">{problem}</div> : <Rows rows={rows} />}
    </Sheet>
  );
}
