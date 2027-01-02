import type { Page } from '../state/studio.ts';

/** 每个页面的地址。 */
export const slugs: Record<Page, string> = {
  hub: 'tasks',
  hunt: 'discover',
  film: 'video',
  brief: 'brief',
  match: 'match',
  roster: 'roster',
  crm: 'deals',
  after: 'results',
  library: 'creators',
  people: 'people',
  ideas: 'ideas',
  memory: 'memory',
  tags: 'tags',
  connect: 'douyin',
  ledger: 'ledger',
};
export const pageAt = (hash: string): Page | undefined =>
  (Object.keys(slugs) as Page[]).find((page) => '#' + slugs[page] === hash);
