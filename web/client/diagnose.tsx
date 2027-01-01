import { Bookmark, FileText, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { detectAbility, diagnoseBrief } from '../../src/domain/brief.ts';
import { presets, term } from '../../src/domain/catalog.ts';
import { Badge, Button, FileButton } from '../shared/elements.tsx';
import { readText } from '../shared/read-text.ts';
import { Sheet } from '../shared/sheet.tsx';
import { keepBrief } from '../state/collab.ts';
import { openProjectEditor } from '../state/projects.ts';
import { project, say } from '../state/studio.ts';

export function Diagnosis({ text }: { text: string }) {
  const items = diagnoseBrief(text);
  const missing = items.filter((x) => !x.found);
  const ability = detectAbility(text);
  return (
    <>
      <div className="apart">
        <h3>
          已识别 {items.length - missing.length} / {items.length} 个关键信息
        </h3>
        {ability && <Badge>{term(ability)}</Badge>}
      </div>
      <div className="chips">
        {items.map((x) => (
          <Badge key={x.label} tone={x.found ? '' : 'amber'}>
            {x.found ? '✓ ' : '待补 · '}
            {x.label}
          </Badge>
        ))}
      </div>
      {missing.length > 0 && <h3>建议向客户确认</h3>}
      {missing.map((x) => (
        <p key={x.label}>{x.question}</p>
      ))}
      {!missing.length && <p>已提及以上信息，仍须逐项核实。</p>}
      <div className="notice">
        按本地关键词诊断。
        {ability
          ? `可参考「${presets.find((x) => x.codes[2] === ability)?.title ?? term(ability)}」的动作定义。`
          : '请从内容点定义拍摄任务。'}
        原项目保持不变。
      </div>
    </>
  );
}

export function DiagnoseSheet({ text: initial }: { text: string }) {
  const [text, setText] = useState(initial || project().brief);
  const withText = (run: (text: string) => void) => () =>
    text.trim() ? run(text.trim()) : say('请先输入需求。');
  return (
    <Sheet
      title="需求诊断"
      foot={
        <>
          <Button icon={Bookmark} onClick={withText(keepBrief)}>
            存为记忆
          </Button>
          <Button
            icon={Sparkles}
            kind="primary"
            onClick={withText((v) => openProjectEditor(false, v))}
          >
            生成新项目草稿
          </Button>
        </>
      }
    >
      <div className="apart">
        <b>客户原始需求</b>
        <FileButton
          accept=".txt,.md,text/plain"
          icon={FileText}
          onFile={(f) => void readText(f, setText)}
        >
          导入简报
        </FileButton>
      </div>
      <textarea
        rows={6}
        aria-label="客户原始需求"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="pile">
        <Diagnosis text={text} />
      </div>
    </Sheet>
  );
}
