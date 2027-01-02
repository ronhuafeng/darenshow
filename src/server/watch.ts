import type { Db } from './db.ts';

type Listener = (
  event: { version: number } | { people: number } | { agent: true },
) => void;
interface Watcher {
  project: number;
  organization: number;
  member: number;
  listen: Listener;
}
export type Hub = ReturnType<typeof createHub>;

/** 把项目的新版本和助手的进展告诉正开着页面的人。改动可能来自别的进程，所以查版本号。 */
export function createHub(db: Db, every = 600) {
  const watchers = new Set<Watcher>();
  const seen = new Map<number, number>();
  const seenPeople = new Map<number, number>();
  let busy = false;
  const look = async () => {
    if (busy || !watchers.size) return;
    busy = true;
    try {
      const ids = [...new Set([...watchers].map((w) => w.project))];
      const rows = await db.query<{ id: number; version: number }>(
        `select id, version from projects where id in
           (select jsonb_array_elements_text($1::text::jsonb)::integer)`,
        [JSON.stringify(ids)],
      );
      for (const { id, version } of rows) {
        if (seen.get(id) === version) continue;
        seen.set(id, version);
        for (const w of watchers) if (w.project === id) w.listen({ version });
      }
      const libraries = await db.query<{ id: number; version: number }>(
        `select id, people_version as version from organizations where id in
           (select jsonb_array_elements_text($1::text::jsonb)::integer)`,
        [
          JSON.stringify([
            ...new Set([...watchers].map((w) => w.organization)),
          ]),
        ],
      );
      for (const { id, version } of libraries) {
        if (seenPeople.get(id) === version) continue;
        seenPeople.set(id, version);
        for (const w of watchers)
          if (w.organization === id) w.listen({ people: version });
      }
    } catch {
      // 下一轮再查。
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void look(), every);
  return {
    watch: (
      project: number,
      organization: number,
      member: number,
      listen: Listener,
    ) => {
      const watcher = { project, organization, member, listen };
      watchers.add(watcher);
      seen.delete(project);
      seenPeople.delete(organization);
      return () => void watchers.delete(watcher);
    },
    tell: (project: number, member: number) => {
      for (const w of watchers)
        if (w.project === project && w.member === member)
          w.listen({ agent: true });
    },
    close: () => clearInterval(timer),
  };
}
