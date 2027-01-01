import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStubModel } from '../stub-model.ts';

// 每次用空数据目录和测试模型，不碰本机的数据和 pi 登录。
const dir = mkdtempSync(join(tmpdir(), 'darenshow-web-'));
const piDir = join(dir, 'pi');
await startStubModel(piDir);
Object.assign(process.env, { DATA_DIR: dir, PI_AGENT_DIR: piDir });
await import('../../src/server/main.ts');
