import { term } from '../../src/domain/catalog.ts';
import { nameOf } from '../../src/domain/creators.ts';
import { toCSV } from '../../src/domain/csv.ts';
import { evaluate, feeOf } from '../../src/domain/eligibility.ts';
import { type Cell, PRODUCT, reachRate } from '../../src/domain/format.ts';
import { type Project, stageNames } from '../../src/domain/project.ts';
import { download } from './download.ts';
import { project, say } from './studio.ts';

export const rosterRows = (p: Project): Cell[][] => [
  [
    '项目',
    '任务',
    '版本',
    '状态',
    '产品',
    '动机',
    '能力',
    '结构',
    '要求',
    '角色',
    '账号',
    '报价',
    '匹配分',
    '推荐依据',
    '核实项',
  ],
  ...p.tasks.flatMap((t) =>
    (
      [
        ['主推', t.lead],
        ['备选', t.alt],
      ] as const
    ).map(([role, id]) => {
      const verdict = id === null ? null : evaluate(p, t, id);
      return [
        p.title,
        t.title,
        t.version,
        stageNames[p.stage],
        ...t.codes.map(term),
        t.must,
        role,
        nameOf(id),
        feeOf(p, id),
        verdict ? (verdict.score ?? '待核') : '',
        verdict?.reason,
        t.verify,
      ];
    }),
  ),
];
export const resultRows = (p: Project): Cell[][] => [
  [
    '项目',
    '任务',
    '主推',
    '星图任务号',
    '星图订单号',
    '作品或报告',
    '统计截止',
    '总播放',
    '自然播放',
    '付费播放',
    '冻结粉丝量',
    '达成率',
    '动作验收',
    '复盘意见',
  ],
  ...p.tasks.flatMap((t) => {
    const r = p.results[t.uid];
    const frozen = p.frozen[t.uid];
    return r
      ? [
          [
            p.title,
            t.title,
            nameOf(t.lead),
            r.xt,
            r.order,
            r.source,
            r.date,
            r.full,
            r.org,
            r.paid,
            frozen,
            reachRate(r.org, frozen),
            r.ok,
            r.note,
          ],
        ]
      : [];
  }),
];

const fileName = (label: string) => PRODUCT + '-' + label + '-模拟数据.csv';
export const exportRoster = (): void =>
  download(fileName('内部名单'), toCSV(rosterRows(project())));
export function exportResults(): void {
  const rows = resultRows(project());
  if (rows.length === 1) return say('还没有交付记录。');
  download(fileName('复盘'), toCSV(rows));
}
