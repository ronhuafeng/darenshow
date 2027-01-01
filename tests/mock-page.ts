import { runInNewContext } from 'node:vm';

/** 离线页面测试用的最小 DOM。 */
export class MockElement {
  children: MockElement[] = [];
  selectedIndex = 0;
  value = '';
  textContent = '';
  checked = false;
  type = '';
  onclick = (): void => undefined;
  oninput = (): void => undefined;
  onchange = (): void => undefined;
  append(...items: MockElement[]): void {
    this.children.push(...items);
  }
  replaceChildren(): void {
    this.children = [];
  }
  setAttribute(): void {}
}

/** 载入离线页面并运行其中的脚本。run 再次调用等于刷新页面。 */
export function openPage(html: string) {
  const payload = /id="payload".*?>(.+?)<\/script>/.exec(html)?.[1] ?? '';
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
  const store = new Map<string, string>();
  const elements = new Map<string, MockElement>();
  const el = (id: string): MockElement => {
    const found = elements.get(id) ?? new MockElement();
    elements.set(id, found);
    return found;
  };
  const run = (): void => {
    elements.clear();
    el('payload').textContent = payload;
    runInNewContext(script, {
      document: { getElementById: el, createElement: () => new MockElement() },
      localStorage: {
        getItem: (k: string) => store.get(k),
        setItem: (k: string, v: string) => store.set(k, v),
      },
      window: { innerWidth: 1200 },
    });
  };
  run();
  return { el, run, data: JSON.parse(payload) as { rows: unknown[] } };
}
