import { readFileSync, writeFileSync } from 'node:fs';

/**
 * tokens/tokens.json 是颜色、字体、间距、圆角和尺寸的唯一来源。
 * `npm run design:build` 据此生成样式表；`npm run design:check` 在样式表过期时失败。
 */
interface Token {
  name: string;
  value: string;
}
interface TextStyle {
  name: string;
  fontSize: string;
  lineHeight: number;
  fontWeight: number;
}
export interface Tokens {
  color: { tokens: { name: string; value: { light: string } }[] };
  type: { families: { sans: string }; groups: { styles: TextStyle[] }[] };
  spacing: { tokens: Token[] };
  radius: { tokens: Token[] };
  size: { tokens: Token[] };
}

export const TOKENS = new URL('../tokens/tokens.json', import.meta.url);
export const STYLESHEET = new URL('../web/shared/tokens.css', import.meta.url);
const PHONE = '-phone';

/** 手机字号不单独使用，而是在窄屏替换同名的桌面字号。 */
export function stylesheet(t: Tokens): string {
  const line = ({ name, value }: Token) => `  --${name}: ${value};`;
  const text = (s: TextStyle, name = s.name): Token => ({
    name: 'text-' + name,
    value: `${s.fontWeight} ${s.fontSize}/${s.lineHeight} var(--font-sans)`,
  });
  const styles = t.type.groups.flatMap((g) => g.styles);
  const phone = styles.filter((s) => s.name.endsWith(PHONE));
  return [
    '/* 由 tokens/tokens.json 生成，运行 npm run design:build 更新。 */',
    ':root {',
    `  --font-sans: ${t.type.families.sans};`,
    ...t.color.tokens.map(({ name, value }) =>
      line({ name, value: value.light }),
    ),
    ...[t.spacing, t.radius, t.size].flatMap((f) => f.tokens.map(line)),
    ...styles.filter((s) => !phone.includes(s)).map((s) => line(text(s))),
    '}',
    '@media (max-width: 650px) {',
    '  :root {',
    ...phone.map((s) => '  ' + line(text(s, s.name.slice(0, -PHONE.length)))),
    '  }',
    '}',
    '',
  ].join('\n');
}

if (import.meta.main) {
  const next = stylesheet(JSON.parse(readFileSync(TOKENS, 'utf8')) as Tokens);
  if (!process.argv.includes('--check')) writeFileSync(STYLESHEET, next);
  else if (readFileSync(STYLESHEET, 'utf8') !== next) {
    console.error(
      'web/shared/tokens.css 已过期，请运行 npm run design:build。',
    );
    process.exitCode = 1;
  }
}
