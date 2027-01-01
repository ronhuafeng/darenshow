import knowledge from './knowledge.json' with { type: 'json' };

/** 编码、大类、分组、名称、标注对象，其后是说明各列。 */
export type Tag = readonly (string | null)[];
export type Codes = [string, string, string, string];
export type Kind = '种草' | '搜索';

/** 一条拍摄任务要拍什么、怎样算拍到。 */
export interface Shoot {
  title: string;
  place: string;
  kind: Kind;
  role: string;
  /** 产品、动机、能力、结构。 */
  codes: Codes;
  must: string;
  no: string;
  verify: string;
}

export interface Case {
  code: string;
  destination: string;
  title: string;
  place: string;
  people: string;
  codes: Codes;
  verify: string;
}

export const tags: readonly Tag[] = knowledge.tags;
const byCode = new Map(tags.map((t) => [t[0], t]));

export const findTag = (code: string): Tag | undefined => byCode.get(code);
export const term = (code: string): string => byCode.get(code)?.[3] ?? code;

const fourCodes = (values: readonly string[]): Codes => {
  const [p = '', m = '', a = '', s = ''] = values;
  return [p, m, a, s];
};

export const cases: readonly Case[] = knowledge.cases.map((c) => ({
  code: c[0] ?? '',
  destination: c[1] ?? '',
  title: c[2] ?? '',
  place: c[3] ?? '',
  people: c[4] ?? '',
  codes: fourCodes(c.slice(5, 9)),
  verify: c[9] ?? '',
}));

const presetTitles = [
  '谁教谁行礼',
  '带娃看迎宾礼，少走回头路',
  '第三声鼓再出发',
  '自己造一张纸',
  '朋友敢不敢接戏',
  '多住一晚值在哪',
  '穹顶下的人有多小',
  '陪父母省几步',
  '孩子当观察员',
  '自驾还是坐小火车',
  '恐龙迷反考家长',
  '身高不同也能会合',
];

export const presets: readonly Shoot[] = knowledge.examples.map((r, i) => ({
  title: presetTitles[i] ?? '',
  place: cases.find((c) => r[2]?.startsWith(c.code))?.place ?? '',
  kind: r[5] === '搜索' ? '搜索' : '种草',
  role: r[6] ?? '',
  codes: fourCodes(r.slice(7, 11).map((x) => x.split(' ')[0] ?? '')),
  must:
    i === 0
      ? '孩子看完老师示范，反过来教父母行礼，并说出纠正动作的理由。'
      : i === 1
        ? '从入口走到观礼点，实测等候、休息、转场和散场用时。'
        : (r[11] ?? ''),
  no: r[12] ?? '',
  verify: r[13] ?? '',
}));

export const preset = (i: number): Shoot => {
  const found = presets[i];
  if (!found) throw new Error('没有这个任务模板：' + i);
  return found;
};
