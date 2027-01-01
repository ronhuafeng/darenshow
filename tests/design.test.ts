import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { stylesheet, type Tokens, TOKENS } from '../scripts/design-tokens.ts';

const tokens = JSON.parse(readFileSync(TOKENS, 'utf8')) as Tokens;
const files = globSync('web/**/*.css').filter((f) => !f.endsWith('tokens.css'));
const declared = new Set(
  [...stylesheet(tokens).matchAll(/(--[\w-]+):/g)].map((m) => m[1]),
);

/** 去掉注释，返回每条声明。 */
const declarations = (css: string): [string, string][] =>
  [
    ...css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g),
  ].map((m) => [m[1] ?? '', m[2] ?? '']);

/** 样式里违反 token 规则的声明。 */
function breaches(css: string): string[] {
  return declarations(css)
    .filter(([name, value]) => {
      if (/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\(/i.test(value)) return true;
      if (/^(color|background|background-color)$/.test(name))
        return /\b(white|black|red|green|blue|gr[ae]y)\b/i.test(value);
      if (name === 'font')
        return !/^(inherit|var\(--text-[\w-]+\))$/.test(value);
      if (name === 'font-size') return true;
      if (name === 'border-radius')
        return !/^(0|inherit|var\(--radius-\w+\)( 0)*)$/.test(value);
      return [...value.matchAll(/var\((--[\w-]+)/g)].some(
        ([, v]) => !declared.has(v) && v !== '--face',
      );
    })
    .map(([name, value]) => `${name}: ${value}`);
}

test('样式只用 token：没有裸颜色、字号、圆角和不存在的变量', () => {
  assert(files.length > 0);
  for (const file of files)
    assert.deepEqual(breaches(readFileSync(file, 'utf8')), [], file);
});
test('检查确实能拦住违规写法', () => {
  for (const bad of [
    'color: #1f3f77;',
    'color: rgb(1, 2, 3);',
    'background: white;',
    'font-size: 15px;',
    'font: 600 15px/1.2 sans-serif;',
    'border-radius: 9px;',
    'color: var(--green);',
  ])
    assert.equal(breaches(`a { ${bad} }`).length, 1, bad);
  assert.deepEqual(
    breaches('a { color: var(--ink); font: var(--text-body); }'),
    [],
  );
});

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
test('文字对比度至少 4.5，边框和焦点环至少 3', () => {
  const colour = (name: string) => {
    const found = tokens.color.tokens.find((t) => t.name === name);
    assert(found, name);
    return luminance(found.value.light);
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [colour(a), colour(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const text: [string, string[]][] = [
    ['ink', ['paper', 'side', 'indigo-tint', 'decide-tint']],
    ['ink-muted', ['paper', 'side']],
    ['indigo', ['paper', 'side', 'indigo-tint']],
    ['on-indigo', ['indigo', 'indigo-hover']],
    ['decide', ['paper', 'side', 'decide-tint']],
  ];
  for (const [ink, grounds] of text)
    for (const ground of grounds)
      assert(ratio(ink, ground) >= 4.5, `${ink} / ${ground}`);
  for (const [mark, ground] of [
    ['line-strong', 'paper'],
    ['focus', 'paper'],
    ['focus', 'side'],
  ] as const)
    assert(ratio(mark, ground) >= 3, `${mark} / ${ground}`);
});
