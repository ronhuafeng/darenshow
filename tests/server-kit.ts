import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import type { Project } from '../src/domain/project.ts';
import type { Role } from '../src/operations/define.ts';
import type { InputOf, OperationName } from '../src/operations/index.ts';
import { createApp } from '../src/server/app.ts';
import { type Db, migrate, openDb } from '../src/server/db.ts';
import { DEV_PASSWORD, devUsers, seedDev } from '../src/server/seed.ts';
import { startWorker } from '../src/server/worker.ts';
import { startStubModel } from './stub-model.ts';

/** 设置 TEST_DATABASE_URL 时在真实 PostgreSQL 上跑同样的测试，每次用一个新库。 */
export async function testDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openDb();
  const name = 'darenshow_' + Math.random().toString(36).slice(2, 10);
  const admin = postgres(url, { max: 1 });
  await admin.unsafe(`create database ${name}`);
  const target = new URL(url);
  target.pathname = '/' + name;
  const db = await openDb(target.href);
  return {
    ...db,
    close: async () => {
      await db.close();
      await admin.unsafe(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

interface Saved {
  project: Project;
  version: number;
  message: string;
  undoable: boolean;
  error?: { message: string };
}
/** 一套完整的服务：两个组织、三个项目、五个账号。后台任务由测试一步步推进。 */
export async function startKit() {
  const db = await testDb();
  await migrate(db);
  await seedDev(db);
  let port = 0;
  const dataDir = mkdtempSync(join(tmpdir(), 'darenshow-'));
  const piDir = join(dataDir, 'pi');
  const model = await startStubModel(piDir);
  const { app, agent } = await createApp(db, {
    dataDir,
    // 测试不读本机的 pi 登录，也不联网。
    piDir,
    provider: 'stub',
    model: 'stub',
    origin: () => `http://127.0.0.1:${port}`,
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  port = typeof address === 'object' && address ? address.port : 0;
  const worker = startWorker(db, { auto: false, delay: 0 });

  const signIn = async (who: keyof typeof devUsers) => {
    const login = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { email: devUsers[who], password: DEV_PASSWORD },
    });
    const [cookie] = login.cookies;
    const call = async <T = Saved>(
      method: 'GET' | 'POST' | 'DELETE',
      url: string,
      payload?: object,
      headers: Record<string, string> = {},
    ): Promise<{ status: number; body: T }> => {
      const res = await app.inject({
        method,
        url,
        headers,
        cookies: { [cookie?.name ?? '']: cookie?.value ?? '' },
        ...(payload ? { payload } : {}),
      });
      return { status: res.statusCode, body: res.json() };
    };
    const act = <N extends OperationName>(
      project: number,
      name: N,
      input: InputOf<N>,
      extra: { version?: number; key?: string } = {},
    ) =>
      call(
        'POST',
        `/v1/projects/${project}/operations/${name}`,
        { input, version: extra.version },
        extra.key ? { 'idempotency-key': extra.key } : {},
      );
    return { call, act };
  };
  return {
    db,
    model,
    app,
    agent,
    worker,
    signIn,
    origin: () => `http://127.0.0.1:${port}`,
    drain: async () => {
      while (await worker.once());
    },
    close: async () => {
      await app.close();
      model.close();
      await worker.stop();
      await db.close();
    },
  };
}
export type Kit = Awaited<ReturnType<typeof startKit>>;
export type { Role };
