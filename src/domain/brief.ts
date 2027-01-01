/** 从文字里识别需求。全部是本地关键词规则，结果都要人确认。 */

export const detectAbility = (text: string): string =>
  /npc|接戏|街访|改词|即兴/i.test(text)
    ? 'A01-01'
    : /计时|路线|推车|等候|无障碍/.test(text)
      ? 'A08-03'
      : /反过来|小老师|亲子|教爸妈|孩子.*纠正/.test(text)
        ? 'A02-04'
        : '';

export const readDay = (text: string): string => {
  const m = text.match(/(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})/);
  return m
    ? [m[1], m[2]?.padStart(2, '0'), m[3]?.padStart(2, '0')].join('-')
    : '';
};

/** 「1.2」「万」→ 12000。 */
export const readAmount = (n: string | undefined, unit?: string): number =>
  Math.round(Number(n) * (unit === '万' ? 10000 : unit ? 1000 : 1));

const templateHints = [
  /迎宾|行礼|礼仪|鲁源村/,
  /攻略|少走|路线|推车|带娃|回头路/,
  /鼓|剧场|课文/,
  /造纸|手作/,
  /八仙|接戏|NPC|互动剧/i,
  /海岛|住一晚|住宿|轮船/,
  /穹顶|建筑|佛顶/,
  /接驳|长辈|父母/,
  /动物|观察/,
  /自驾|小火车/,
  /化石|科学讲解/,
  /身高|分流|分组/,
];

export interface BriefFields {
  title: string;
  budget?: number;
  date?: string;
  city?: string;
  people?: string;
  goal?: string;
  /** 命中的任务模板序号。 */
  presets: number[];
}

export function extractBrief(text: string): BriefFields {
  const budget = text
    .replaceAll(',', '')
    .match(
      /(?:预算|费用|不超过|¥|￥)\s*(?:是|为|到|约|控制在|上限|[:：])?\s*([\d.]+)\s*(万|千|k|K)?/,
    );
  const city = text.match(
    /曲阜|济宁|南京|徐州|常州|烟台|连云港|淮安|青岛|济南/,
  );
  const people = text.match(
    /亲子家庭|亲子|情侣|银发|大学生|年轻人|毕业生|长辈|朋友结伴/,
  );
  const goal = text.match(
    /(?:目标|希望|主打|重点)[为是：:\s]*([^，。\n]{3,48})/,
  );
  const date = readDay(text);
  return {
    title: (text.split(/[，。；,\s]/)[0] ?? '').slice(0, 22),
    ...(budget && Number(budget[1])
      ? { budget: readAmount(budget[1], budget[2]) }
      : {}),
    ...(date ? { date } : {}),
    ...(city ? { city: city[0] } : {}),
    ...(people
      ? { people: people[0] === '亲子' ? '亲子家庭' : people[0] }
      : {}),
    ...(goal?.[1] ? { goal: goal[1] } : {}),
    presets: templateHints.flatMap((r, i) => (r.test(text) ? [i] : [])),
  };
}

/** 一句寻人要求里写明的城市、单价和人数。 */
export function extractHunt(text: string): {
  city?: string;
  max?: number;
  limit?: number;
} {
  const cities = text.match(
    /曲阜|济宁|济南|青岛|临沂|南京|泰安|烟台|上海|北京|深圳|广州|杭州/g,
  );
  const price = text
    .replace(/[,，](?=\d{3})/g, '')
    .match(
      /(?:单条|报价|不超|以内|上限|费用|预算|最多|限价)[^\d]{0,5}(\d+(?:\.\d+)?)\s*(万|千|k)?/i,
    );
  const count = text.match(/(\d+)\s*[位人个]/);
  return {
    ...(cities ? { city: [...new Set(cities)].join('，') } : {}),
    ...(price ? { max: readAmount(price[1], price[2]) } : {}),
    ...(count ? { limit: Number(count[1]) } : {}),
  };
}

const essentials: readonly [string, RegExp, string][] = [
  [
    '受众',
    /亲子|家庭|情侣|银发|大学生|年轻人|毕业生|长辈|朋友|小孩|老人|儿童|青年|学生|白领|宝妈/,
    '谁最有可能为这趟旅行作决定？',
  ],
  [
    '预算',
    /(预算|费用|不超|[¥￥]).{0,6}\d/,
    '单条或总预算是多少？是否含差旅和投流？',
  ],
  [
    '档期',
    /20\d\d[./年-]\d{1,2}[./月-]\d{1,2}/,
    '首发日期和最迟可拍日期是什么时候？',
  ],
  [
    '可拍动作',
    /引导|示范|纠正|教|实测|计时|接戏|采访|追问|演示|拍到|对比|讲解|接话/,
    '希望镜头拍到谁完成什么动作？',
  ],
  [
    '现场许可',
    /授权|许可|可拍摄|场地允许|禁拍|肖像/,
    '场地、人物和二次使用分别有哪些许可？',
  ],
];

export const diagnoseBrief = (
  text: string,
): { label: string; found: boolean; question: string }[] =>
  essentials.map(([label, pattern, question]) => ({
    label,
    found: pattern.test(text),
    question,
  }));
