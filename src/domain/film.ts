import { creator, workOf } from './creators.ts';

export interface Cut {
  from: number;
  to: number;
  title: string;
  action: string;
  caption: string;
  mood: string;
  why: string;
  /** 能作为动作线索。 */
  evidence: boolean;
}
export interface Cue {
  start: number;
  end: number;
  text: string;
}

/** 秒 → 分:秒。 */
export const timecode = (s: number): string =>
  [Math.floor(s / 60), Math.floor(s % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
export const seconds = (code: string): number =>
  code.split(':').reduce((n, x) => n * 60 + Number(x), 0);
export const isTimecode = (v: string): boolean => /^\d{1,5}:[0-5]\d$/.test(v);

const cut = (
  from: number,
  to: number,
  title: string,
  action: string,
  caption: string,
  mood: string,
  why: string,
  evidence: boolean,
): Cut => ({ from, to, title, action, caption, mood, why, evidence });

/** 有完整分镜的两条演示样片，其余只有关键帧。 */
const storyboards: Record<number, Cut[]> = {
  0: [
    cut(
      0,
      5,
      '入场',
      '母女走进学堂',
      '今天跟谁学行礼呀？',
      '好奇',
      '人物和目的地出现，无法证明引导能力。',
      false,
    ),
    cut(
      5,
      11,
      '老师示范',
      '老师俯身向孩子行礼',
      '先看看我的手。',
      '专注',
      '示范者是老师，孩子尚未主动表达。',
      false,
    ),
    cut(
      11,
      18,
      '孩子模仿',
      '女孩跟着做出拱手动作',
      '我也会啦。',
      '自信',
      '孩子完成模仿，仍缺少身份互换。',
      false,
    ),
    cut(
      18,
      26,
      '角色互换',
      '孩子主动纠正妈妈的手势',
      '妈妈，等一下。你的手要这样放。',
      '主动',
      '妈妈停下来等孩子指出问题，孩子开始教大人。',
      true,
    ),
    cut(
      26,
      34,
      '解释依据',
      '孩子指给妈妈看两只手的位置',
      '看，这只手在外面，才和老师刚才的一样。',
      '认真',
      '孩子补充理由，形成“指出错误 → 演示 → 解释”的完整动作。',
      true,
    ),
    cut(
      34,
      40,
      '再次尝试',
      '母女重新向对方行礼',
      '妈妈学会了！',
      '开心',
      '大人按孩子的提示重新尝试，完成互动。',
      true,
    ),
  ],
  12: [
    cut(
      0,
      6,
      '相遇',
      '主持人拦下扮成书生的演员',
      '先生，可否问个路？',
      '好奇',
      '先提出常规问题，尚未出现应变。',
      false,
    ),
    cut(
      6,
      12,
      '意外反问',
      '书生摇扇，反问来意',
      '姑娘是问脚下的路，还是心里的路？',
      '意外',
      '对方改变话题，这是应变的触发点。',
      false,
    ),
    cut(
      12,
      16,
      '停顿留白',
      '主持人停顿回应，没有打断对方',
      '这个嘛……',
      '惊喜',
      '笑场本身不足以证明即兴接话。',
      false,
    ),
    cut(
      16,
      21,
      '借物追问',
      '她指向扇子，将问题抛回书生',
      '都画在您这把扇子上吗？',
      '机敏',
      '借现场物件承接反问，没有直接返回原稿。',
      true,
    ),
    cut(
      21,
      27,
      '推动对话',
      '继续顺着画中山水追问',
      '那就请先生领我去画里走一走。',
      '投入',
      '用角色口吻延续话题，向下一段游览过渡。',
      true,
    ),
    cut(
      27,
      32,
      '收束',
      '两人一起笑，结束问答',
      '好，随我来。',
      '轻松',
      '可作接话线索，仍须第二件独立作品。',
      true,
    ),
  ],
};

export const hasStoryboard = (id: number, part: number): boolean =>
  part === 0 && !!storyboards[id];

export function cutsOf(id: number, part: number): Cut[] {
  const board = part === 0 ? storyboards[id] : undefined;
  if (board) return board;
  const work = workOf(id, part);
  const [from = 0, to = 0] = work.span.split('–').map(seconds);
  const evidence = !(part && creator(id).issue === 'evidence');
  return [
    cut(
      from,
      to,
      '作品片段',
      work.title,
      '无逐字稿，请核对原作。',
      '待核对',
      work.action,
      evidence,
    ),
  ];
}

/** 解析 SRT 与 WebVTT。 */
export const parseCaptions = (raw: string): Cue[] =>
  raw
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .flatMap((unit) => {
      const lines = unit.trim().split('\n');
      const at = lines.findIndex((l) => l.includes('-->'));
      const times = lines[at]?.match(/(?:\d+:)?\d{2}:\d{2}[,.]\d{1,3}/g);
      if (!times || times.length < 2) return [];
      const [start = 0, end = 0] = times.map((s) =>
        seconds(s.replace(',', '.')),
      );
      const text = lines
        .slice(at + 1)
        .join(' ')
        .replace(/<[^>]*>/g, '');
      return text && end > start ? [{ start, end, text }] : [];
    })
    .slice(0, 2000);

const cueRules: Record<string, [RegExp, string][]> = {
  'A02-04': [
    [
      /我教|教你|不对|应该这样|看我|你看|错了|改一下|不是这样|跟我/,
      '纠正或示范',
    ],
    [/为什么|因为|所以|先要|然后再/, '说明理由'],
  ],
  'A08-03': [
    [/\d+\s*(分|秒|米|公里)|计时|耗时|排队|等了|步行/, '用时或距离'],
    [/台阶|推车|坡道|接驳|扶梯|绕路/, '转场条件'],
  ],
  'A01-01': [[/敢问|先生|姑娘|你说呢|既然|不如|要不|[?？]/, '对话或追问']],
  'A09-01': [[/第一步|第二步|接下来|再来|重做|先把/, '工序说明']],
  'A04-01': [[/记载|文献|出土|史料|展签|资料/, '史料来源']],
};
/** 字幕只提示该回看哪里，不能证明画面里的动作。 */
export const cueHint = (text: string, ability: string): string =>
  cueRules[ability]?.find(([pattern]) => pattern.test(text))?.[1] ?? '';

/** 两帧像素的平均差异，0–255。 */
export function frameDelta(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 16)
    for (let k = i; k < i + 3; k++) sum += Math.abs((a[k] ?? 0) - (b[k] ?? 0));
  return (sum * 16) / (a.length * 3);
}
