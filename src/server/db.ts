import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import postgres from 'postgres';

export type Row = Record<string, unknown>;
export type Query = <T extends object = Row>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;
export interface Db {
  query: Query;
  /** 一起成功或一起回滚。 */
  tx: <T>(run: (query: Query) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
}

/** 有 DATABASE_URL 用 PostgreSQL，否则用内嵌的 PGlite，文件放在 dir。 */
export async function openDb(url?: string, dir?: string): Promise<Db> {
  if (url) {
    const sql = postgres(url, { max: 10, onnotice: () => undefined });
    return {
      query: async <T extends object>(text: string, params: unknown[] = []) =>
        [...(await sql.unsafe(text, params as never[]))] as unknown as T[],
      tx: (run) =>
        sql.begin((t) =>
          run(
            async <T extends object>(text: string, params: unknown[] = []) =>
              [...(await t.unsafe(text, params as never[]))] as unknown as T[],
          ),
        ),
      close: () => sql.end(),
    };
  }
  if (dir) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lite = await PGlite.create(dir);
  return {
    query: async <T extends object>(text: string, params?: unknown[]) =>
      (await lite.query<T>(text, params)).rows,
    tx: (run) =>
      lite.transaction((t) =>
        run(
          async <T extends object>(text: string, params?: unknown[]) =>
            (await t.query<T>(text, params)).rows,
        ),
      ),
    close: () => lite.close(),
  };
}

const MIGRATIONS = new URL('./migrations/', import.meta.url);
const sqlOf = (file: string): string[] =>
  readFileSync(new URL(file, MIGRATIONS), 'utf8')
    .replace(/^\s*--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

/** 升级到最新；给出 target 时升或降到那一版。每一版在一个事务里完成。 */
export async function migrate(db: Db, target?: number): Promise<number> {
  await db.query(
    'create table if not exists migrations (version integer primary key)',
  );
  const all = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.up.sql'))
    .map((f) => parseInt(f, 10))
    .sort((a, b) => a - b);
  const goal = target ?? all.at(-1) ?? 0;
  const done = new Set(
    (await db.query<{ version: number }>('select version from migrations')).map(
      (r) => r.version,
    ),
  );
  const apply = (version: number, way: 'up' | 'down') =>
    db.tx(async (query) => {
      const file = `${String(version).padStart(3, '0')}.${way}.sql`;
      for (const statement of sqlOf(file)) await query(statement);
      await query(
        way === 'up'
          ? 'insert into migrations values ($1)'
          : 'delete from migrations where version = $1',
        [version],
      );
    });
  for (const v of all) if (v <= goal && !done.has(v)) await apply(v, 'up');
  for (const v of all.toReversed())
    if (v > goal && done.has(v)) await apply(v, 'down');
  return goal;
}
/** jsonb 参数统一先转成文字，两种驱动的行为才一致。 */
export const json = (value: unknown): string => JSON.stringify(value);
