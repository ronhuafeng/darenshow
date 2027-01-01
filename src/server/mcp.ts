import type { IncomingMessage, ServerResponse } from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { type Actor, actorOf, Denied, digest, newToken } from './access.ts';
import type { Db } from './db.ts';
import { callTool, listTools, toolError } from './tools.ts';

interface TokenRow {
  member: number;
  organization: number;
  project: number;
}
/** 令牌只能用于一个项目，权限不超过签发它的人。 */
export async function issueToken(
  db: Db,
  actor: Actor,
  project: number,
  name: string,
  minutes: number,
): Promise<string> {
  const token = newToken();
  await db.query(
    `insert into tokens (token, member, organization, project, name, expires_at)
     values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))`,
    [digest(token), actor.member, actor.organization, project, name, minutes],
  );
  return token;
}
export const dropToken = async (db: Db, token: string): Promise<void> => {
  await db.query('delete from tokens where token = $1', [digest(token)]);
};

/** 一次 MCP 请求：验证令牌，再用签发人的身份列出或调用工具。 */
export async function handleMcp(
  db: Db,
  raw: IncomingMessage,
  res: ServerResponse,
  body: unknown,
  request: string,
): Promise<void> {
  const token = /^Bearer (.+)$/.exec(raw.headers.authorization ?? '')?.[1];
  const [row] = await db.query<TokenRow>(
    'select member, organization, project from tokens where token = $1 and expires_at > now()',
    [digest(token ?? '')],
  );
  if (!row) throw new Denied(401, '令牌无效或已过期。');
  const actor = await actorOf(
    db.query,
    row.member,
    row.organization,
    'agent',
    request,
  );
  const server = new Server(
    { name: 'darenshow', version: '1.0.0' },
    {
      capabilities: { tools: {} },
      instructions:
        '达人绣的项目工具。先用 get_project 了解情况。改动先交给用户确认，除非工具说明会直接生效。',
    },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: (await listTools(db, actor, row.project)).map(
      ({ readOnly, inputSchema, ...t }) => ({
        ...t,
        inputSchema: { type: 'object' as const, ...inputSchema },
        annotations: {
          title: t.title,
          readOnlyHint: readOnly,
          destructiveHint: false,
          openWorldHint: false,
        },
      }),
    ),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const result = await callTool(
        db,
        actor,
        row.project,
        params.name,
        params.arguments ?? {},
      );
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: toolError(e) }],
      };
    }
  });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(raw, res, body);
}
