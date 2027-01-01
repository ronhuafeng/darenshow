import { join, resolve } from 'node:path';
import { createApp } from './app.ts';
import { migrate, openDb } from './db.ts';
import { seedAdmin, seedDev } from './seed.ts';
import { startWorker } from './worker.ts';

const env = process.env;
const port = Number(env.PORT ?? 8080);
const host = env.HOST ?? '127.0.0.1';
const dataDir = resolve(env.DATA_DIR ?? '.data');
const dev = env.NODE_ENV !== 'production';

const db = await openDb(env.DATABASE_URL, join(dataDir, 'pg'));
await migrate(db);
if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD)
  await seedAdmin(db, {
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME ?? '管理员',
    organization: env.ORGANIZATION ?? '我的组织',
  });
else if (dev && host === '127.0.0.1' && (await seedDev(db)))
  console.log('已建立本机开发账号，见 src/server/seed.ts');

const { app } = await createApp(db, {
  dataDir,
  piDir: env.PI_AGENT_DIR,
  provider: env.PI_PROVIDER,
  model: env.PI_MODEL,
  // agent 与服务在同一台机器上，直接走本机地址。
  origin: () => `http://127.0.0.1:${port}`,
  webDir: resolve('dist'),
  secure: env.SECURE_COOKIES === '1',
  logger: !dev,
});
const worker = startWorker(db, { onError: (e) => app.log.error(e) });
await app.listen({ port, host });
console.log(`达人绣已启动：http://${host}:${port}`);

const stop = async () => {
  await app.close();
  await worker.stop();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
