import { creator, creators } from './creators.ts';
import { backupsNeeded, candidates, evaluate, feeOf } from './eligibility.ts';
import type { Project } from './project.ts';

export interface Lineup {
  ids: number[];
  alts: (number | null)[];
  cost: number;
  value: number;
}
export interface LineupRequest {
  cap: number;
  /** 费用优先，否则分值优先。 */
  cheap?: boolean;
  /** 分值按匹配分、均播还是山东受众计算。 */
  by?: 'score' | 'views' | 'local';
  /** 保留这位主推。 */
  keep?: number | null;
  /** 不再使用这位达人。 */
  omit?: number | null;
}
/** min 是满足资格与备选要求的最低费用，没有可行组合时为 Infinity。 */
export interface LineupResult {
  best: Lineup | null;
  min: number;
}

const MAX_VISITS = 60000;

export function planLineup(
  p: Project,
  { cap, cheap = false, by = 'score', keep = null, omit = null }: LineupRequest,
): LineupResult {
  const none: LineupResult = { best: null, min: Infinity };
  const usable = (t: (typeof p.tasks)[number], id: number) =>
    id !== omit && evaluate(p, t, id).ok;
  if (p.tasks.some((t) => t.locked && t.alt !== null && !usable(t, t.alt)))
    return none;

  const order = p.tasks
    .map((t, index) => ({
      t,
      index,
      choices:
        t.locked || (keep !== null && keep === t.lead)
          ? t.lead !== null && usable(t, t.lead)
            ? [t.lead]
            : []
          : candidates(p, t)
              .filter((x) => x.ok && x.id !== omit)
              .map((x) => x.id),
    }))
    .sort((a, b) => a.choices.length - b.choices.length);
  if (
    order.length + backupsNeeded(p) > creators.length ||
    order.some((o) => !o.choices.length)
  )
    return none;

  const used = new Set(
    p.tasks.flatMap((t) => (t.locked && t.alt !== null ? [t.alt] : [])),
  );
  const worth = (t: (typeof p.tasks)[number], id: number) =>
    by === 'score' ? evaluate(p, t, id).value : creator(id)[by];
  const ids: number[] = [];
  let best: Lineup | null = null;
  let min = Infinity;
  let visits = 0;

  const finish = (cost: number, value: number) => {
    const taken = new Set(used);
    const alts = p.tasks.map((t) => (t.locked ? t.alt : null));
    for (const { t, index } of order) {
      if (t.locked) continue;
      const spare = candidates(p, t).find(
        (c) => c.ok && c.id !== omit && !taken.has(c.id),
      );
      if (!spare) continue;
      taken.add(spare.id);
      alts[index] = spare.id;
    }
    if (alts.filter((x) => x !== null).length < backupsNeeded(p)) return;
    min = Math.min(min, cost);
    if (cost > cap) return;
    const better =
      !best ||
      (cheap
        ? cost < best.cost || (cost === best.cost && value > best.value)
        : value > best.value || (value === best.value && cost < best.cost));
    if (better) best = { ids: [...ids], alts, cost, value };
  };
  const visit = (depth: number, cost: number, value: number): void => {
    if (++visits > MAX_VISITS) return;
    const slot = order[depth];
    if (!slot) return finish(cost, value);
    for (const id of slot.choices) {
      if (used.has(id)) continue;
      ids[slot.index] = id;
      used.add(id);
      visit(depth + 1, cost + feeOf(p, id), value + worth(slot.t, id));
      used.delete(id);
    }
  };
  visit(0, 0, 0);
  return { best, min };
}

export const strategies: readonly {
  name: string;
  how: string;
  request: Pick<LineupRequest, 'cheap' | 'by'>;
}[] = [
  { name: '内容优先', how: '按任务匹配分合计排序', request: {} },
  { name: '触达优先', how: '按历史均播合计排序', request: { by: 'views' } },
  {
    name: '山东客源优先',
    how: '按山东受众占比均值排序',
    request: { by: 'local' },
  },
  {
    name: '成本优先',
    how: '在可行名单中压低总费用',
    request: { cheap: true },
  },
];
export const planStrategy = (
  p: Project,
  index: number,
  cap = p.budget,
  omit: number | null = null,
): LineupResult => planLineup(p, { ...strategies[index]?.request, cap, omit });

/** 换上新组合，锁定的席位不动。 */
export function seatLineup(p: Project, lineup: Lineup): void {
  p.tasks.forEach((t, i) => {
    if (t.locked) return;
    t.lead = lineup.ids[i] ?? null;
    t.alt = lineup.alts[i] ?? null;
  });
}
