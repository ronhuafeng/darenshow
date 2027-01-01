import {
  FileText,
  Plus,
  Printer,
  ScanSearch,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { extractBrief } from '../../src/domain/brief.ts';
import {
  type Codes,
  findTag,
  type Kind,
  preset,
  presets,
  type Shoot,
  tags,
  term,
} from '../../src/domain/catalog.ts';
import { nameOf } from '../../src/domain/creators.ts';
import { evaluate } from '../../src/domain/eligibility.ts';
import { ASSISTANT, PRODUCT } from '../../src/domain/format.ts';
import { stageNames } from '../../src/domain/project.ts';
import { Diagnosis } from '../client/diagnose.tsx';
import {
  Badge,
  Button,
  CloseButton,
  FileButton,
  Submit,
} from '../shared/elements.tsx';
import { Area, Field, Form, Pick, type Values } from '../shared/form.tsx';
import { readText } from '../shared/read-text.ts';
import { Sheet } from '../shared/sheet.tsx';
import {
  addCall,
  addPitch,
  declinePitch,
  openProjectEditor,
  removeTask,
  saveBrief,
  saveResult,
  saveTask,
  startProject,
} from '../state/projects.ts';
import { askEvidence, exclude, snapshot } from '../state/roster.ts';
import {
  currentTask,
  type FreeformKind,
  getState,
  project,
  say,
  switchProject,
  undo,
} from '../state/studio.ts';

export function ProjectsSheet() {
  const { projects, focus } = getState();
  return (
    <Sheet
      title="切换项目"
      size="compact"
      foot={
        <Button
          icon={Plus}
          kind="primary"
          onClick={() => openProjectEditor(false)}
        >
          新建项目
        </Button>
      }
    >
      <div className="pile">
        {projects.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className="apart projectrow"
            onClick={() => switchProject(i)}
          >
            <strong>{p.title}</strong>
            <Badge tone="gray">
              {i === focus ? '当前项目' : stageNames[p.stage]}
            </Badge>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const sampleBrief =
  '鲁源村春日亲子游，曲阜亲子家庭，预算 1.2 万元，想拍老师和孩子互动的迎宾礼和带娃路线攻略。';
const blank = {
  title: '',
  brief: '',
  people: '亲子家庭',
  city: '曲阜',
  date: '2027-03-20',
  goal: '激发周末出游兴趣',
  budget: '12000',
};
type ProjectForm = typeof blank & { templates: number[] };

/** 用识别到的内容覆盖表单；没识别到的保持不变。 */
function fillFromBrief(d: ProjectForm, brief: string): ProjectForm {
  const { presets: templates, budget, title, ...found } = extractBrief(brief);
  return {
    ...d,
    ...found,
    brief,
    templates,
    title: d.title || title,
    ...(budget ? { budget: String(budget) } : {}),
  };
}
const extractNote = (brief: string, edit: boolean): string => {
  const found = extractBrief(brief);
  return (
    (edit
      ? '保留已有任务'
      : found.presets.length
        ? '命中 ' + found.presets.length + ' 个任务模板'
        : '未匹配模板，将生成自定义草稿') +
    '。' +
    (found.budget ? '已提取预算。' : '未识别预算，保留表单值。') +
    '请确认人群和日期。'
  );
};

export function ProjectSheet({
  edit,
  brief = '',
}: {
  edit: boolean;
  brief?: string;
}) {
  const [d, setForm] = useState<ProjectForm>(() => {
    if (edit) {
      const p = project();
      return {
        title: p.title,
        brief: p.brief,
        people: p.people,
        city: p.city,
        date: p.date,
        goal: p.goal,
        budget: String(p.budget),
        templates: [],
      };
    }
    const start = { ...blank, templates: [] };
    return brief ? fillFromBrief(start, brief) : start;
  });
  const [note, setNote] = useState(
    brief
      ? extractNote(brief, edit)
      : '本地按场景关键词、目标人群和预算识别，所有结果可改。',
  );
  const [checking, setChecking] = useState(false);
  const extract = (text: string) => {
    if (!text.trim()) return say('先填入一段项目需求');
    setForm(fillFromBrief(d, text.trim()));
    setNote(extractNote(text, edit));
    setChecking(false);
  };
  const bind = (key: Exclude<keyof ProjectForm, 'templates' | 'brief'>) => ({
    name: key,
    value: d[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...d, [key]: e.target.value }),
  });
  return (
    <Sheet
      title={edit ? '编辑项目简报' : '新建项目'}
      foot={
        <>
          <CloseButton />
          <Submit form="project">{edit ? '保存简报' : '生成任务草稿'}</Submit>
        </>
      }
    >
      <Form
        id="project"
        onSubmit={() => {
          const { templates, budget, ...fields } = d;
          const next = { ...fields, budget: Number(budget) };
          if (edit) saveBrief(next);
          else startProject(next, templates);
        }}
      >
        <div className="row">
          <FileButton
            accept=".txt,.md,text/plain"
            icon={FileText}
            onFile={(f) => void readText(f, extract)}
          >
            导入 TXT / MD
          </FileButton>
          <Button
            icon={ScanSearch}
            kind="subtle"
            onClick={() => setChecking(true)}
          >
            检查缺项
          </Button>
        </div>
        <Area
          label="客户需求"
          name="brief"
          rows={4}
          placeholder="粘贴简报，例如：鲁源村春季亲子游，预算 1.2 万，拍迎宾礼和带娃路线。"
          value={d.brief}
          onChange={(e) => setForm({ ...d, brief: e.target.value })}
        />
        <div className="apart">
          <Button
            icon={FileText}
            kind="subtle"
            onClick={() => extract(sampleBrief)}
          >
            填入示例
          </Button>
          <Button icon={Sparkles} kind="tint" onClick={() => extract(d.brief)}>
            解析需求
          </Button>
        </div>
        {checking ? (
          <Diagnosis text={d.brief} />
        ) : (
          <div className="meta">{note}</div>
        )}
        <Field label="项目名" maxLength={45} {...bind('title')} />
        <div className="two">
          <Field label="目的地" {...bind('city')} />
          <Field label="目标人群" {...bind('people')} />
          <Field label="首发日期" type="date" {...bind('date')} />
          <Field
            label="达人预算（元）"
            type="number"
            min={1}
            max={99999999}
            {...bind('budget')}
          />
        </div>
        <Field label="当前阶段的单一目标" {...bind('goal')} />
        {edit ? (
          <p className="meta">
            仅改预算会重算余量。修改其他项目资料将清空本次人选和锁定，需重新确认任务及资质。
          </p>
        ) : (
          <>
            <h3>拍摄任务模板 · 可多选</h3>
            <div className="templates">
              {presets.map((x, i) => (
                <label key={x.title} className="inline">
                  <input
                    type="checkbox"
                    checked={d.templates.includes(i)}
                    onChange={(e) =>
                      setForm({
                        ...d,
                        templates: e.target.checked
                          ? [...d.templates, i].sort((a, b) => a - b)
                          : d.templates.filter((k) => k !== i),
                      })
                    }
                  />
                  {x.title}　<small>{x.kind}</small>
                </label>
              ))}
            </div>
            <small>
              无匹配模板时保留一条自定义草稿。新项目须先确认标签与三性。
            </small>
          </>
        )}
      </Form>
    </Sheet>
  );
}

const codeGroups = [
  ['P', '产品体验'],
  ['M', '用户动机'],
  ['A', '必需能力'],
  ['S', '创意结构'],
] as const;
const codeOptions = (group: string) =>
  tags
    .filter((t) => t[0]?.startsWith(group))
    .map((t) => [t[0] ?? '', t[0] + ' ' + t[3]] as const);

export function TaskSheet({
  index,
  initial,
  pitch,
}: {
  index: number;
  initial: Shoot;
  pitch: number;
}) {
  const [d, setForm] = useState(initial);
  const set = (patch: Partial<Shoot>) => setForm({ ...d, ...patch });
  const bind = (key: 'title' | 'place' | 'must' | 'no' | 'verify') => ({
    name: key,
    value: d[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set({ [key]: e.target.value }),
  });
  const pickCode = (at: number, code: string) => {
    const codes = d.codes.map((c, k) => (k === at ? code : c)) as Codes;
    const tag = findTag(code);
    // 换了能力，验收动作和反例跟着换。
    set({
      codes,
      ...(at === 2 && tag ? { must: tag[6] ?? '', no: tag[7] ?? '' } : {}),
    });
  };
  const fresh = index < 0;
  return (
    <Sheet
      title={
        !fresh ? '修改拍摄任务' : pitch >= 0 ? '采纳为拍摄任务' : '新建拍摄任务'
      }
      foot={
        <>
          {!fresh && project().tasks.length > 1 && (
            <Button
              icon={Trash2}
              kind="danger"
              onClick={() => removeTask(index)}
            >
              移除此题
            </Button>
          )}
          <CloseButton />
          <Submit form="task">保存任务</Submit>
        </>
      }
    >
      <Form
        id="task"
        onSubmit={() => {
          const { title, place, must, no, verify, kind, role, codes } = d;
          saveTask(index, pitch, {
            title,
            place,
            must,
            no,
            verify,
            kind,
            role,
            codes,
          });
        }}
      >
        {fresh && pitch < 0 && (
          <Pick
            label="载入示例"
            value={presets.findIndex((x) => x.title === d.title)}
            onChange={(e) => {
              const k = Number(e.target.value);
              if (k >= 0) setForm(preset(k));
            }}
            options={[
              [-1, '自定义任务'],
              ...presets.map((x, k) => [k, x.title] as const),
            ]}
          />
        )}
        <Field label="选题" {...bind('title')} />
        <Field label="体验与拍摄地" {...bind('place')} />
        <div className="two">
          <Pick
            label="传播类型"
            value={d.kind}
            onChange={(e) => {
              const kind = e.target.value as Kind;
              set({ kind, role: kind === '搜索' ? '攻略Vlog' : '创意类' });
            }}
            options={['种草', '搜索']}
          />
          <Pick
            label="达人职能"
            value={d.role}
            onChange={(e) => set({ role: e.target.value })}
            options={['创意类', '碎片类', '攻略Vlog', '城市KOC']}
          />
        </div>
        <h3>四库主标签</h3>
        <div className="two">
          {codeGroups.map(([group, name], k) => (
            <Pick
              key={group}
              label={name}
              value={d.codes[k]}
              onChange={(e) => pickCode(k, e.target.value)}
              options={codeOptions(group)}
            />
          ))}
        </div>
        <Area label="必拍动作与验收标准" {...bind('must')} />
        <Area label="不足以证明能力的情形" rows={2} {...bind('no')} />
        <Area label="拍摄前核实" rows={2} {...bind('verify')} />
        <small>
          按任务版本重新选人。修改后会清空本题旧席位，保留可撤销记录。
        </small>
      </Form>
    </Sheet>
  );
}

/** 只有一段文字或几个字段的表单。 */
export function FreeformSheet({
  type,
  arg,
}: {
  type: FreeformKind;
  arg: number;
}) {
  const p = project();
  const t = currentTask();
  const r = p.results[p.tasks[arg]?.uid ?? ''];
  const forms: Record<
    FreeformKind,
    {
      title: string;
      action: string;
      fields: React.ReactNode;
      save: (v: Values) => void;
    }
  > = {
    exclude: {
      title: '本题排除',
      action: '确认排除',
      fields: <Area label="具体原因 · 只影响这条任务" name="note" />,
      save: (v) => exclude(arg, v('note')),
    },
    decline: {
      title: '给创作者的建议',
      action: '记录反馈',
      fields: <Area label="退回原因 · 仅记入项目" name="note" />,
      save: (v) => declinePitch(arg, v('note')),
    },
    ask: {
      title: '补证要求',
      action: '加入清单',
      fields: (
        <Area
          label="交给运营核实的内容"
          name="note"
          defaultValue={
            type === 'ask' ? nameOf(arg) + ' · ' + evaluate(p, t, arg).why : ''
          }
        />
      ),
      save: (v) => askEvidence(arg, v('note')),
    },
    call: {
      title: '新建创意征集',
      action: '保存征集草稿',
      fields: (
        <>
          <Field
            label="征集方向"
            name="title"
            defaultValue={t.place + ' · ' + term(t.codes[1])}
          />
          <Area
            label="创作者需提交的想法和条件"
            name="text"
            rows={4}
            defaultValue={
              '围绕「' +
              t.title +
              '」提交一个拍法、两条类似原作及预计拍摄时间。' +
              t.verify
            }
          />
          <Field
            label="单条最高预算（元）"
            name="max"
            type="number"
            min={1}
            defaultValue={Math.floor(p.budget / p.tasks.length)}
          />
          <Field
            label="截止日期"
            name="due"
            type="date"
            defaultValue={p.date}
          />
        </>
      ),
      save: (v) =>
        addCall({
          title: v('title'),
          text: v('text'),
          max: v('max'),
          due: v('due'),
        }),
    },
    pitch: {
      title: '录入达人提案',
      action: '保存提案',
      fields: (
        <>
          <Field label="提交人" name="author" />
          <Field label="选题" name="title" />
          <Area label="具体拍法" name="copy" />
          <Field
            label="报价（元）"
            name="price"
            type="number"
            min={1}
            defaultValue={3500}
          />
          <Field
            label="预计拍摄"
            name="date"
            type="date"
            defaultValue={p.date}
          />
          <Pick
            label="关联内容模板"
            name="preset"
            options={presets.map((x, i) => [i, x.title])}
          />
        </>
      ),
      save: (v) =>
        addPitch({
          author: v('author'),
          title: v('title'),
          copy: v('copy'),
          price: v('price'),
          date: v('date'),
          preset: v('preset'),
        }),
    },
    snap: {
      title: '保存方案版本',
      action: '保存版本',
      fields: (
        <Field
          label="版本名称"
          name="title"
          defaultValue={'方案 ' + (p.versions.length + 1)}
        />
      ),
      save: (v) => snapshot(v('title')),
    },
    result: {
      title: '录入交付结果',
      action: '保存记录',
      fields: (
        <>
          <small>
            此处为模拟名单复盘，数据会保存在本机。仅填示例编号。真实项目请在获准系统中按客户、任务、订单和作品核验。
          </small>
          <Field
            label="作品号或报告索引"
            name="source"
            defaultValue={r?.source}
          />
          <Field
            label="星图任务号（选填）"
            name="xt"
            required={false}
            defaultValue={r?.xt}
          />
          <Field
            label="星图订单号（选填）"
            name="order"
            required={false}
            defaultValue={r?.order}
          />
          <Field
            label="统计截止日期"
            name="date"
            type="date"
            defaultValue={r?.date ?? p.date}
          />
          <small>
            照报表填写。只有总播放时，明细留空。系统不会推算未提供的分项。
          </small>
          {(
            [
              ['full', '总播放'],
              ['org', '自然播放'],
              ['paid', '付费播放'],
            ] as const
          ).map(([name, label]) => (
            <Field
              key={name}
              label={label}
              name={name}
              type="number"
              min={0}
              required={false}
              defaultValue={r?.[name]}
            />
          ))}
          <Pick
            label="关键动作验收"
            name="ok"
            defaultValue={r?.ok}
            options={['通过', '须返工']}
          />
          <Area
            label="履约情况与可复用经验"
            name="note"
            defaultValue={r?.note}
          />
        </>
      ),
      save: (v) =>
        saveResult(arg, {
          source: v('source'),
          xt: v('xt'),
          order: v('order'),
          date: v('date'),
          full: v('full'),
          org: v('org'),
          paid: v('paid'),
          ok: v('ok'),
          note: v('note'),
        }),
    },
  };
  const { title, action, fields, save } = forms[type];
  return (
    <Sheet
      title={title}
      size="compact"
      foot={
        <>
          <CloseButton />
          <Submit form="freeform">{action}</Submit>
        </>
      }
    >
      <Form id="freeform" onSubmit={save}>
        {fields}
      </Form>
    </Sheet>
  );
}

export function HistorySheet() {
  const { log } = project();
  return (
    <Sheet
      title="操作记录"
      foot={
        <Button
          icon={Undo2}
          kind="soft"
          disabled={!getState().undo.length}
          onClick={undo}
        >
          撤销上一步
        </Button>
      }
    >
      <p className="meta">
        当前项目 · 本机保存 · 最多可撤销本次会话的 24 次修改。
      </p>
      {log.map((x, i) => (
        <div key={i} className="historyitem">
          <small>
            {x.time}　{x.who.endsWith('助手') ? ASSISTANT : x.who}
          </small>
          <p>{x.what}</p>
        </div>
      ))}
      {!log.length && '暂无操作'}
    </Sheet>
  );
}

export function CallsheetSheet({ index }: { index: number }) {
  const p = project();
  const t = p.tasks[index];
  if (!t) return null;
  const structure = findTag(t.codes[3]);
  return (
    <Sheet
      title="创作简报"
      foot={
        <>
          <CloseButton>关闭</CloseButton>
          <Button icon={Printer} kind="primary" onClick={() => window.print()}>
            打印 / 存为 PDF
          </Button>
        </>
      }
    >
      <div className="paper">
        <div className="printhead">
          <small>{PRODUCT} / 模拟创作要求</small>
          <h2>{t.title}</h2>
          <p>
            {p.title} · {nameOf(t.lead)}
          </p>
        </div>
        <p>
          受众　{p.people}　/　{t.kind}　/　{t.role}
        </p>
        <h3>必拍动作</h3>
        <p>{t.must}</p>
        <h3>创作建议 · {term(t.codes[3])}</h3>
        {['开场', '推进', '收尾'].map((name, i) => (
          <p key={name}>
            {name}　{structure?.[7 + i]}
          </p>
        ))}
        <h3>验收与边界</h3>
        <p>以下内容不足以验收　{t.no}</p>
        <p>拍前核实　{t.verify}</p>
        <small>
          创作者可自主调整对白、镜头和节奏。该简报为本地演示草案，未对外发送。
        </small>
      </div>
    </Sheet>
  );
}
