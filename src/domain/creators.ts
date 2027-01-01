import data from './creators.json' with { type: 'json' };

/** 影响资格的已知问题：缺证据、缺授权、排他冲突。 */
export type Issue = 'evidence' | 'rights' | 'veto';

export interface Work {
  frame: number;
  title: string;
  span: string;
  action: string;
}

/** 演示达人，均为虚构。 */
export interface Creator {
  id: number;
  name: string;
  city: string;
  fans: number;
  fee: number;
  views: number;
  local: number;
  category: string;
  skills: string[];
  scores: number[];
  works: Work[];
  reason: string;
  face: number | null;
  issue: Issue | null;
}

export const creators = data as readonly Creator[];
/** 编号从这里开始的属于伙伴库，登记后才进入内部库。 */
export const PARTNERS_FROM = 12;

export const dimensions = [
  '粉丝画像',
  '真实性',
  '内容适配',
  '性价比',
  '档期配合',
  '安全性',
];
export const weights = [25, 25, 20, 15, 10, 5];
export const PASS_SCORE = 70;

export const creator = (id: number): Creator => {
  const found = creators[id];
  if (!found) throw new Error('没有这位达人：' + id);
  return found;
};
export const nameOf = (id: number | null | undefined): string =>
  (id == null ? undefined : creators[id])?.name ?? '暂缺';

export const workOf = (id: number, part: number): Work => {
  const { works } = creator(id);
  const work = works[part] ?? works[0];
  if (!work) throw new Error('这位达人没有作品：' + id);
  return work;
};

export const weighted = (scores: readonly number[]): number =>
  scores.reduce((sum, n, i) => sum + n * (weights[i] ?? 0), 0) / 100;
