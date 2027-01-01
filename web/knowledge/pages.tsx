import {
  ChevronRight,
  FileText,
  Layers,
  Plus,
  Search,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { cases, findTag, tags, term } from '../../src/domain/catalog.ts';
import { creators } from '../../src/domain/creators.ts';
import {
  Badge,
  Button,
  CloseButton,
  Codes,
  Empty,
  Heading,
  Submit,
  Tabs,
} from '../shared/elements.tsx';
import { Area, Field, Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { memories, memoryKinds, saveNote } from '../state/collab.ts';
import { openTaskEditor } from '../state/projects.ts';
import {
  getState,
  openSheet,
  project,
  projectOf,
  update,
  useStudio,
} from '../state/studio.ts';

export function Memories() {
  const s = useStudio();
  const p = projectOf(s);
  const { kind, query } = s.memory;
  const shown = memories(s.projects).filter(
    (x) =>
      (kind === '全部' || kind === x.kind) &&
      [x.project, x.title, x.body, x.code, x.code && term(x.code)]
        .join(' ')
        .includes(query),
  );
  const add = () => openSheet({ kind: 'note' });
  return (
    <>
      <Heading
        title="组织记忆"
        note="汇总本浏览器内的项目经验。复用前请核对场景、权限和时效。"
      >
        <Button icon={Plus} kind="primary" onClick={add}>
          添加经验
        </Button>
      </Heading>
      <Tabs
        value={kind}
        onPick={(next) => update({ memory: { kind: next, query } })}
        items={memoryKinds.map((x) => [x, x] as const)}
      />
      <div className="tools">
        <div className="row searchcell">
          <Search size={18} aria-hidden />
          <input
            aria-label="搜索组织记忆"
            placeholder="查项目、达人、能力或反馈"
            value={query}
            onChange={(e) =>
              update({ memory: { kind, query: e.target.value } })
            }
          />
        </div>
      </div>
      <div className="pile">
        {shown.map((x, i) => (
          <article key={i} className="block">
            <div className="apart">
              <div className="row">
                <Badge>{x.kind}</Badge>
                <b>{x.title}</b>
              </div>
              <small>
                {x.project} · {x.at}
              </small>
            </div>
            <p>{x.body}</p>
            <div className="actions">
              {x.code && (
                <Button
                  icon={Layers}
                  kind="text"
                  onClick={() => openSheet({ kind: 'term', code: x.code })}
                >
                  {term(x.code)}
                </Button>
              )}
              {x.id !== null && creators[x.id] && (
                <Button
                  icon={UserRound}
                  kind="text"
                  onClick={() =>
                    openSheet({
                      kind: 'profile',
                      id: x.id ?? 0,
                      index: s.idx,
                      tab: 0,
                    })
                  }
                >
                  本项目档案
                </Button>
              )}
              <Button
                icon={FileText}
                kind="tint"
                onClick={() =>
                  openSheet({
                    kind: 'diagnose',
                    text: p.brief + '\n参考经验（需重新核验）　' + x.body,
                  })
                }
              >
                复用到新简报
              </Button>
            </div>
          </article>
        ))}
        {!shown.length && (
          <Empty
            action={
              <Button icon={Plus} kind="primary" onClick={add}>
                记录第一条经验
              </Button>
            }
          >
            暂无匹配的项目记录。复核视频、处理反馈或提交验收后会在这里出现。
          </Empty>
        )}
      </div>
    </>
  );
}

export const NoteSheet = () => (
  <Sheet
    title="新增项目经验"
    size="compact"
    foot={<Submit form="note">保存经验</Submit>}
  >
    <Form
      id="note"
      onSubmit={(v) => saveNote(v('title'), v('body'), Number(v('task')))}
    >
      <Field label="经验标题" name="title" />
      <Pick
        label="关联任务"
        name="task"
        defaultValue={getState().idx}
        options={project().tasks.map((t, i) => [i, t.title])}
      />
      <Area label="适用场景、证据和例外" name="body" rows={5} />
    </Form>
  </Sheet>
);

const groups = [
  ['P', '产品'],
  ['M', '动机'],
  ['A', '能力'],
  ['S', '结构'],
  ['C', '案例'],
] as const;
/** 标签和案例统一成一种条目。 */
const entries = [
  ...tags.map((t) => ({
    code: t[0] ?? '',
    name: t[3] ?? '',
    group: t[2] ?? '',
    note: t[5] ?? '',
    text: t.join().toLowerCase(),
  })),
  ...cases.map((c) => ({
    code: c.code,
    name: c.title,
    group: c.destination,
    note: c.codes.map(term).join(' · '),
    text: [
      c.code,
      c.destination,
      c.title,
      c.place,
      c.people,
      ...c.codes,
      c.verify,
    ]
      .join()
      .toLowerCase(),
  })),
];

export function Dictionary() {
  const { tagGroup } = useStudio();
  const [query, setQuery] = useState('');
  const inGroup = (group: string) =>
    entries.filter((x) => x.code.startsWith(group));
  const shown = inGroup(tagGroup).filter((x) =>
    x.text.includes(query.toLowerCase()),
  );
  return (
    <>
      <Heading
        title="标签与案例"
        note={`42 个维度 · ${tags.length} 个标签 · ${cases.length} 条策划示例`}
      />
      <Tabs
        className="tabs dictionary"
        value={tagGroup}
        onPick={(next) => update({ tagGroup: next })}
        items={groups.map(
          ([group, name]) =>
            [group, name + ' ' + inGroup(group).length] as const,
        )}
      />
      <div className="row searchcell">
        <Search size={18} aria-hidden />
        <input
          aria-label="搜索标签与案例"
          placeholder="按名称、编码、动作或场景搜索"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="pile topgap">
        {shown.map((x) => (
          <button
            key={x.code}
            type="button"
            className="lexrow"
            onClick={() => openSheet({ kind: 'term', code: x.code })}
          >
            <span className="num">{x.code}</span>
            <span>
              <b>{x.name}</b>　<small>{x.group}</small>
              <span className="def">{x.note}</span>
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
        ))}
        {!shown.length && <Empty>未找到相关标签。</Empty>}
      </div>
    </>
  );
}

export function TermSheet({ code }: { code: string }) {
  const found = cases.find((c) => c.code === code);
  if (found)
    return (
      <Sheet
        title={code + ' · ' + found.title}
        size="compact"
        foot={
          <Button
            icon={Plus}
            kind="primary"
            onClick={() => {
              const ability = findTag(found.codes[2]);
              openTaskEditor(-1, {
                title: found.title,
                place: found.place,
                kind: '种草',
                role: '创意类',
                codes: found.codes,
                must: ability?.[6] ?? '',
                no: ability?.[7] ?? '',
                verify: found.verify,
              });
            }}
          >
            转成新任务
          </Button>
        }
      >
        <p>
          {found.destination} · {found.place} · {found.people}
        </p>
        <Codes codes={found.codes} />
        <p>拍前核实 · {found.verify}</p>
      </Sheet>
    );
  const tag = findTag(code);
  if (!tag) return null;
  const labels = code.startsWith('S')
    ? ['结构说明', '标题', '开场', '推进', '收尾']
    : ['定义', '典型信号', '反例或核验条件'];
  const used = cases.filter((c) => c.codes.includes(code));
  return (
    <Sheet
      title={code + ' · ' + tag[3]}
      size="compact"
      foot={<CloseButton>关闭</CloseButton>}
    >
      <div className="chips">
        <Badge>{tag[1]}</Badge>
        <Badge tone="gray">{tag[2]}</Badge>
      </div>
      <small>标注对象 · {tag[4]}</small>
      {labels.map(
        (label, i) =>
          tag[5 + i] && (
            <div key={label}>
              <h3>{label}</h3>
              <p>{tag[5 + i]}</p>
            </div>
          ),
      )}
      <h3>原始案例 · {used.length}</h3>
      <div className="chips">
        {used.map((c) => (
          <Button
            key={c.code}
            kind="soft"
            onClick={() => openSheet({ kind: 'term', code: c.code })}
          >
            {c.title}
          </Button>
        ))}
        {!used.length && '原示例中没有使用该主码。'}
      </div>
    </Sheet>
  );
}
