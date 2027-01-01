import {
  ChartNoAxesCombined,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  ListChecks,
  Megaphone,
  Pencil,
  PencilLine,
  Plus,
  ScanFace,
  Sparkles,
  Users,
} from 'lucide-react';
import { metricCount, money, reachRate } from '../../src/domain/format.ts';
import { editable, stageNames } from '../../src/domain/project.ts';
import {
  Badge,
  Button,
  Codes,
  Empty,
  Facts,
  Heading,
  Person,
  Shot,
} from '../shared/elements.tsx';
import { exportResults } from '../state/exports.ts';
import {
  adoptPitch,
  closeProject,
  openDraftForm,
  openProjectEditor,
  openTaskEditor,
  reopenPitch,
  toggleCheck,
} from '../state/projects.ts';
import { go, openSheet, projectOf, say, useStudio } from '../state/studio.ts';

const checkNames = ['差异化', '历史延续', '品牌沉淀'];

export function Brief() {
  const p = projectOf(useStudio());
  return (
    <>
      <Heading
        title="需求诊断"
        note="从客户简报提取目标、限制条件和可验收动作。"
      >
        <Button
          icon={Sparkles}
          kind="tint"
          onClick={() => openSheet({ kind: 'diagnose', text: '' })}
        >
          诊断简报
        </Button>
        <Button icon={PencilLine} onClick={() => openProjectEditor(true)}>
          编辑简报
        </Button>
        <Button icon={ScanFace} kind="primary" onClick={() => go('match')}>
          匹配达人
        </Button>
      </Heading>
      <div className="block briefHero">
        <div className="row">
          <Badge>{p.platform}</Badge>
          <Badge tone="gray">{stageNames[p.stage]}</Badge>
        </div>
        <h2>{p.title}</h2>
        <p>{p.brief}</p>
        <Facts
          items={[
            ['主要目标', p.goal],
            ['客源人群', p.people],
            ['发布起始日', p.date],
            ['达人预算', money(p.budget)],
          ]}
        />
      </div>
      <div className="sectionHead">
        <h2>拍摄任务 · {p.tasks.length}</h2>
        <Button icon={Plus} kind="soft" onClick={() => openTaskEditor()}>
          新增任务
        </Button>
      </div>
      <div className="pile">
        {p.tasks.map((t, i) => (
          <div key={t.uid} className="block">
            <div className="apart">
              <small>
                {t.place} · 第 {i + 1} 条 · V{t.version}
              </small>
              <div className="row">
                <Badge tone={t.kind === '搜索' ? 'blue' : ''}>{t.kind}</Badge>
                <Button
                  icon={Pencil}
                  kind="text"
                  onClick={() => openTaskEditor(i)}
                >
                  编辑
                </Button>
              </div>
            </div>
            <h3>{t.title}</h3>
            <p>{t.must}</p>
            <Codes codes={t.codes} />
            <div className="divider" />
            {t.provisional && (
              <div className="warn">请编辑任务，确认四库主标签与必拍动作。</div>
            )}
            <p className="meta">拍前核实　{t.verify}</p>
            <div className="apart">
              <div className="row checks">
                {checkNames.map((name, k) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={!!t.checks[k]}
                      disabled={!editable(p)}
                      onChange={(e) => toggleCheck(i, k, e.target.checked)}
                    />
                    {name}
                  </label>
                ))}
              </div>
              <Button icon={Users} kind="text" onClick={() => go('match', i)}>
                查看人选
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function Ideas() {
  const p = projectOf(useStudio());
  const copy = (c: (typeof p.calls)[number]) => {
    const text = [
      c.title,
      c.text,
      '单条预算 ' + money(c.max),
      '截止日期 ' + c.due,
    ].join('\n');
    navigator.clipboard.writeText(text).then(
      () => say('邀约草稿已复制'),
      () => openSheet({ kind: 'copy', title: '邀约草稿', text }),
    );
  };
  const addPitch = (
    <Button icon={Plus} onClick={() => openDraftForm('pitch')}>
      录入提案
    </Button>
  );
  return (
    <>
      <Heading
        title="创意征集"
        note="让熟悉目的地的创作者提交拍法。采纳后转成待确认任务。"
      >
        {addPitch}
        <Button
          icon={Megaphone}
          kind="primary"
          onClick={() => openDraftForm('call')}
        >
          新建征集
        </Button>
      </Heading>
      {p.calls.length > 0 && (
        <div className="pile">
          {p.calls.map((c, i) => (
            <div key={i} className="block">
              <div className="apart">
                <b>{c.title}</b>
                <Badge>征集草稿</Badge>
              </div>
              <p>{c.text}</p>
              <div className="apart">
                <small>
                  单条上限 {money(c.max)} · 截至 {c.due}
                </small>
                <Button icon={Copy} kind="text" onClick={() => copy(c)}>
                  复制邀约
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="sectionHead">
        <h2>创作者提案</h2>
        <small>{p.pitches.filter((x) => !x.state).length} 份待审</small>
      </div>
      <div className="pile">
        {p.pitches.map((x, i) => (
          <article key={i} className="block pitch">
            <Shot frame={x.img} />
            <div>
              <div className="apart">
                <b>
                  {x.author} · {money(x.price)}
                </b>
                <Badge tone={x.state ? 'gray' : 'amber'}>
                  {x.state || '待审'}
                </Badge>
              </div>
              <h3>{x.title}</h3>
              <p>{x.copy}</p>
              <small>预计拍摄 {x.date}</small>
              {x.feedback && <p>反馈 · {x.feedback}</p>}
              <div className="actions">
                {x.state === '已采纳' ? (
                  <Button
                    icon={ListChecks}
                    kind="text"
                    onClick={() => go('brief')}
                  >
                    核对拍摄任务
                  </Button>
                ) : x.state ? (
                  <Button kind="text" onClick={() => reopenPitch(i)}>
                    重新评审
                  </Button>
                ) : (
                  <>
                    <Button
                      icon={Check}
                      kind="tint"
                      onClick={() => adoptPitch(i)}
                    >
                      采纳为任务
                    </Button>
                    <Button
                      kind="subtle"
                      onClick={() => openDraftForm('decline', i)}
                    >
                      退回建议
                    </Button>
                  </>
                )}
              </div>
            </div>
          </article>
        ))}
        {!p.pitches.length && (
          <Empty action={addPitch}>
            还没有创作提案。可以先写征集要求，再录入达人想法。
          </Empty>
        )}
      </div>
    </>
  );
}

export function After() {
  const p = projectOf(useStudio());
  const ready = p.stage === 'approved' || p.stage === 'done';
  const done = p.tasks.filter((t) => p.results[t.uid]).length;
  return (
    <>
      <Heading
        title="交付复盘"
        note="演示订单按同一日期核对，未提供的分项保留为空。"
      >
        <Button
          icon={FileText}
          onClick={() => openSheet({ kind: 'intakeGuide' })}
        >
          投后数据来源
        </Button>
        <Button icon={ListChecks} onClick={() => go('roster')}>
          查看名单
        </Button>
      </Heading>
      <div className="notice">
        {ready
          ? `已录入 ${done} / ${p.tasks.length} 条交付 · 粉丝量以本次名单确认时为准。`
          : '请先在提报名单中完成内部复核，确认当期人选和粉丝快照。'}
      </div>
      <div className="pile topgap">
        {p.tasks.map((t, i) => {
          const r = p.results[t.uid];
          const frozen = p.frozen[t.uid];
          return (
            <div key={t.uid} className="block">
              <div className="apart">
                <h3>{t.title}</h3>
                <Badge tone="gray">
                  {r
                    ? r.ok === '通过'
                      ? '已验收'
                      : '须返工'
                    : ready
                      ? '待录入'
                      : '待确认'}
                </Badge>
              </div>
              <p>{t.must}</p>
              {t.lead !== null && <Person id={t.lead} size={38} />}
              {r && (
                <>
                  <Facts
                    items={[
                      ['总播放', metricCount(r.full)],
                      ['自然播放', metricCount(r.org)],
                      ['付费播放', metricCount(r.paid)],
                      [
                        '冻结粉丝量',
                        frozen === undefined
                          ? '未提供'
                          : frozen / 10000 + ' 万',
                      ],
                      ['自然播放达成率', reachRate(r.org, frozen)],
                    ]}
                  />
                  <p>复盘 · {r.note}</p>
                  <small>
                    {r.source} · 截至 {r.date}
                  </small>
                </>
              )}
              <div className="actions">
                <Button
                  icon={FileText}
                  onClick={() => openSheet({ kind: 'callsheet', index: i })}
                >
                  拍摄简报
                </Button>
                {ready && (
                  <Button
                    icon={ClipboardCheck}
                    kind="primary"
                    onClick={() =>
                      openSheet({ kind: 'freeform', type: 'result', arg: i })
                    }
                  >
                    {r ? '更新验收' : '录入交付'}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {ready && (
        <div className="actions right topgap">
          <Button icon={Download} onClick={exportResults}>
            导出复盘
          </Button>
          <Button
            icon={ChartNoAxesCombined}
            kind="primary"
            disabled={p.stage === 'done'}
            onClick={closeProject}
          >
            完成复盘
          </Button>
        </div>
      )}
    </>
  );
}
