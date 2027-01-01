import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';

interface Ask {
  messages: { role: string; content: unknown }[];
  tools?: { function: { name: string } }[];
}
const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : JSON.stringify(content ?? '');

/**
 * 代替模型服务，让测试走真实的 pi 和 MCP，又不联网。
 * 说到「锁定」就调用锁定工具，说到「慢」就一直不答完，其余直接回话。
 */
export async function startStubModel(piDir: string) {
  const asked: Ask[] = [];
  const send = (res: ServerResponse, delta: object, finish: string | null) =>
    res.write(
      `data: ${JSON.stringify({
        id: 'stub',
        object: 'chat.completion.chunk',
        created: 0,
        model: 'stub',
        choices: [{ index: 0, delta, finish_reason: finish }],
      })}\n\n`,
    );
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d: Buffer) => (raw += d.toString()));
    req.on('end', () => {
      const ask = JSON.parse(raw) as Ask;
      asked.push(ask);
      const last = ask.messages.at(-1);
      const text = textOf(last?.content);
      if (text.includes('报错'))
        return res.writeHead(400).end('{"error":{"message":"secret-detail"}}');
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const done = (finish: string) => {
        send(res, {}, finish);
        res.end('data: [DONE]\n\n');
      };
      if (last?.role === 'tool') {
        send(res, { role: 'assistant', content: '已经看过结果。' }, null);
        return done('stop');
      }
      if (text.includes('慢'))
        return void send(res, { role: 'assistant', content: '先说一半' }, null);
      if (text.includes('锁定')) {
        const call = {
          index: 0,
          id: 'call_1',
          type: 'function',
          function: {
            name: 'mcp__darenshow__lock_task',
            arguments: '{"uid":1,"locked":true}',
          },
        };
        send(res, { role: 'assistant', tool_calls: [call] }, null);
        return done('tool_calls');
      }
      send(res, { role: 'assistant', content: '收到。' }, null);
      done('stop');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  mkdirSync(piDir, { recursive: true });
  const models = {
    providers: {
      stub: {
        baseUrl: `http://127.0.0.1:${port}/v1`,
        api: 'openai-completions',
        apiKey: 'stub',
        models: [{ id: 'stub', name: '测试模型' }],
      },
    },
  };
  writeFileSync(join(piDir, 'models.json'), JSON.stringify(models));
  writeFileSync(
    join(piDir, 'settings.json'),
    '{"defaultProvider":"stub","defaultModel":"stub"}',
  );
  return {
    asked,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
