import { today } from '../domain/intake.ts';
import type { FactData } from '../domain/people.ts';

const later = (days: number): string =>
  new Date(Date.parse(today() + 'T00:00:00Z') + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

interface Sample {
  name: string;
  account: string;
  granted: boolean;
  until: string;
  facts: FactData[];
}
const work = (
  ability: string,
  n: string,
  saw: string,
  verdict: 'yes' | 'no' | 'unsure' = 'yes',
): FactData => ({
  kind: 'work',
  ability,
  work: 'DEMO-' + n,
  span: '00:12–00:31',
  saw,
  verdict,
});
const reply = (fee: number, freeIn: number): FactData => ({
  kind: 'reply',
  fee,
  spec: '一条短视频，含制作',
  free: later(freeIn),
  willing: '',
  clash: '',
  until: later(30),
  note: '',
});

/** 教学用的虚构达人，覆盖证据齐、缺一件、没报价、看过不合适和没授权。 */
export const samplePeople = (): Sample[] => {
  const until = later(60);
  const base = { granted: true, until };
  return [
    {
      ...base,
      name: '样例·小麦一家',
      account: '90000001',
      facts: [
        work('A02-04', 'A1', '妈妈停下来等，孩子自己说出手势哪里不对。'),
        work('A02-04', 'A2', '孩子带着爸爸重做一遍，说明了理由。'),
        reply(4800, 5),
        { kind: 'follow', owner: '小林', state: '已回复', note: '' },
      ],
    },
    {
      ...base,
      name: '样例·阿迟带娃',
      account: '90000002',
      facts: [
        work('A02-04', 'B1', '孩子主动提问，家长没有抢答。'),
        reply(3600, 3),
      ],
    },
    {
      ...base,
      name: '样例·路上有风',
      account: '90000003',
      facts: [
        work('A08-03', 'C1', '推车走完全程，逐段报时。'),
        work('A08-03', 'C2', '拍到排队和绕路，给了实测用时。'),
      ],
    },
    {
      ...base,
      name: '样例·剧场老周',
      account: '90000004',
      facts: [
        work('A01-01', 'D1', '对方临时改词，能顺着接住。'),
        reply(9800, 40),
      ],
    },
    {
      ...base,
      name: '样例·念稿小姐',
      account: '90000005',
      facts: [
        work('A02-04', 'E1', '全程照读成人写的台词。', 'no'),
        work('A02-04', 'E2', '孩子只跟读，没有自己的表达。', 'no'),
      ],
    },
    {
      name: '样例·还没授权',
      account: '90000006',
      granted: false,
      until,
      facts: [],
    },
  ];
};
