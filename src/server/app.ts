import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import cookie from '@fastify/cookie';
import files from '@fastify/static';
import Fastify, { type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Refused, roles } from '../operations/define.ts';
import {
  type Actor,
  actorOf,
  audit,
  Denied,
  digest,
  hashPassword,
  need,
  newToken,
  reach,
  samePassword,
} from './access.ts';
import { type AgentOptions, createAgent } from './agent.ts';
import type { Db } from './db.ts';
import { changeIntake, intakeView } from './intake.ts';
import { handleMcp, issueToken } from './mcp.ts';
import { changePeople, peopleView } from './people.ts';
import {
  createProject,
  listProjects,
  load,
  NewProject,
  operate,
  undo,
  undoable,
} from './projects.ts';
import { createHub } from './watch.ts';

const COOKIE = 'darenshow';
const SESSION_HOURS = 12;
/** 同一账号短时间内密码错这么多次就先停一停。 */
const MAX_TRIES = 8;
const TRY_WINDOW = 15 * 60_000;

const Id = z.coerce.number().int().positive();
const Login = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().min(1).max(200),
});
const Member = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z.string().trim().min(1).max(60),
  password: z.string().min(10).max(200).optional(),
  role: z.enum(roles),
  disabled: z.boolean().default(false),
  projects: z.array(z.number().int()).max(1000).default([]),
});

export interface AppOptions extends AgentOptions {
  /** 网页构建产物所在目录。 */
  webDir?: string;
  /** 只在 HTTPS 下发送登录 cookie。 */
  secure?: boolean;
  logger?: boolean;
}

export async function createApp(db: Db, options: AppOptions) {
  const app = Fastify({
    logger: options.logger
      ? { redact: ['req.headers.cookie', 'req.headers.authorization'] }
      : false,
    genReqId: () => randomUUID(),
    bodyLimit: 2_000_000,
    // 实时连接不会自己结束，停服务时直接断开。
    forceCloseConnections: true,
  });
  const hub = createHub(db);
  const agent = createAgent(db, hub, options);
  await app.register(cookie);

  app.setErrorHandler((e, req, reply) => {
    const [status, message] =
      e instanceof Denied
        ? [e.status, e.message]
        : e instanceof Refused
          ? [422, e.message]
          : e instanceof z.ZodError
            ? [400, '提交的内容有误：' + (e.issues[0]?.message ?? '')]
            : e instanceof Error &&
                'statusCode' in e &&
                typeof e.statusCode === 'number' &&
                e.statusCode < 500
              ? [e.statusCode, '请求格式有误。']
              : [500, '服务出了问题，内容没有改动。请稍后再试。'];
    if (status === 500) req.log.error(e);
    return reply
      .code(status)
      .send({ error: { code: status, message, request: req.id } });
  });
  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
    reply.header('x-content-type-options', 'nosniff');
    if (req.url.startsWith('/v1/')) reply.header('cache-control', 'no-store');
  });
  // 改动只接受本站页面发来的 JSON。
  app.addHook('onRequest', (req, _, done) => {
    const site = req.headers['sec-fetch-site'];
    const elsewhere = site !== undefined && site !== 'same-origin';
    if (req.method !== 'GET' && req.url.startsWith('/v1/') && elsewhere)
      done(new Denied(403, '请从达人绣页面操作。'));
    else done();
  });

  const signedIn = async (req: FastifyRequest): Promise<Actor> => {
    const token = req.cookies[COOKIE];
    const [row] = token
      ? await db.query<{ member: number; organization: number }>(
          'select member, organization from sessions where token = $1 and expires_at > now()',
          [digest(token)],
        )
      : [];
    if (!row) throw new Denied(401, '请先登录。');
    return actorOf(db.query, row.member, row.organization, 'web', req.id);
  };
  const inProject = async (
    req: FastifyRequest,
  ): Promise<{ actor: Actor; id: number }> => {
    const actor = await signedIn(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    try {
      await reach(db.query, actor, id);
    } catch (e) {
      await audit(db.query, actor, req.method, 'project:' + id, 'denied');
      throw e;
    }
    return { actor, id };
  };
  const describe = async (actor: Actor) => {
    const organizations = await db.query<{ id: number; name: string }>(
      `select o.id, o.name from organizations o join members m on m.organization = o.id
       where m.member = $1 and not m.disabled order by o.id`,
      [actor.member],
    );
    return {
      user: { id: actor.member, name: actor.name },
      organization: organizations.find((o) => o.id === actor.organization),
      organizations,
      role: actor.role,
    };
  };

  app.get('/health/live', () => ({ ok: true }));
  app.get('/health/ready', async (_, reply) => {
    try {
      const [row] = await db.query<{ version: number }>(
        'select max(version) as version from migrations',
      );
      return {
        database: 'ok',
        schema: row?.version,
        model: await agent.model(),
      };
    } catch {
      return reply.code(503).send({ database: 'unavailable' });
    }
  });

  // 登录
  const tries = new Map<string, { n: number; until: number }>();
  app.post('/v1/session', async (req, reply) => {
    const { email, password } = Login.parse(req.body);
    const now = Date.now();
    const key = email + '|' + req.ip;
    const before = tries.get(key);
    const fresh =
      before && before.until > now ? before : { n: 0, until: now + TRY_WINDOW };
    if (fresh.n >= MAX_TRIES)
      throw new Denied(429, '尝试太多次了，请 15 分钟后再试。');
    const [user] = await db.query<{
      id: number;
      password: string;
      organization: number | null;
    }>(
      `select u.id, u.password, (select min(m.organization) from members m
         where m.member = u.id and not m.disabled) as organization
       from users u where u.email = $1 and not u.disabled`,
      [email],
    );
    // 没有这个账号时也做一次同样的计算，不让人从快慢判断账号是否存在。
    const ok = await samePassword(
      password,
      user?.password ?? '00000000000000000000000000000000:' + '0'.repeat(64),
    );
    if (!user || !ok || user.organization === null) {
      if (tries.size > 10_000) tries.clear();
      tries.set(key, { ...fresh, n: fresh.n + 1 });
      await audit(
        db.query,
        { organization: 0, member: user?.id ?? 0, via: 'web', request: req.id },
        'login',
        '',
        'denied',
      );
      throw new Denied(401, '邮箱或密码不对。');
    }
    tries.delete(key);
    const token = newToken();
    await db.query('delete from sessions where expires_at < now()');
    await db.query(
      `insert into sessions values ($1, $2, $3, now() + make_interval(hours => ${SESSION_HOURS}))`,
      [digest(token), user.id, user.organization],
    );
    const actor = await actorOf(
      db.query,
      user.id,
      user.organization,
      'web',
      req.id,
    );
    await audit(db.query, actor, 'login', '', 'done');
    reply.setCookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: options.secure ?? false,
      path: '/',
      maxAge: SESSION_HOURS * 3600,
    });
    return describe(actor);
  });
  app.get('/v1/session', async (req) => describe(await signedIn(req)));
  app.delete('/v1/session', async (req, reply) => {
    await db.query('delete from sessions where token = $1', [
      digest(req.cookies[COOKIE] ?? ''),
    ]);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });
  app.post('/v1/session/organization', async (req) => {
    const actor = await signedIn(req);
    const { organization } = z.object({ organization: Id }).parse(req.body);
    const next = await actorOf(
      db.query,
      actor.member,
      organization,
      'web',
      req.id,
    ).catch(() => {
      throw new Denied(404, '没有这个组织，或你不在其中。');
    });
    await db.query('update sessions set organization = $2 where token = $1', [
      digest(req.cookies[COOKIE] ?? ''),
      organization,
    ]);
    return describe(next);
  });

  // 成员与审计
  app.get('/v1/members', async (req) => {
    const actor = await signedIn(req);
    need(actor, 'admin');
    return db.query(
      `select u.id, u.email, u.name, m.role, m.disabled,
         coalesce((select jsonb_agg(pm.project) from project_members pm
           join projects p on p.id = pm.project
           where pm.member = u.id and p.organization = $1), '[]'::jsonb) as projects
       from members m join users u on u.id = m.member
       where m.organization = $1 order by u.id`,
      [actor.organization],
    );
  });
  app.post('/v1/members', async (req) => {
    const actor = await signedIn(req);
    need(actor, 'admin');
    const d = Member.parse(req.body);
    const password = d.password && (await hashPassword(d.password));
    return db.tx(async (query) => {
      const [found] = await query<{ id: number }>(
        'select id from users where email = $1',
        [d.email],
      );
      if (found?.id === actor.member && (d.disabled || d.role !== 'admin'))
        throw new Denied(400, '不能停用自己或降低自己的角色。');
      if (!found && !password)
        throw new Denied(400, '新成员需要初始密码，至少 10 位。');
      // 已有账号可能也属于别的组织，这里不改它的姓名和密码。
      const id =
        found?.id ??
        (
          await query<{ id: number }>(
            'insert into users (email, name, password) values ($1, $2, $3) returning id',
            [d.email, d.name, password],
          )
        )[0]?.id;
      await query(
        `insert into members values ($1, $2, $3, $4)
         on conflict (organization, member) do update set role = $3, disabled = $4`,
        [actor.organization, id, d.role, d.disabled],
      );
      await query(
        `delete from project_members pm using projects p
         where p.id = pm.project and p.organization = $1 and pm.member = $2`,
        [actor.organization, id],
      );
      await query(
        `insert into project_members select p.id, $2 from projects p
         where p.organization = $1 and p.id in
           (select jsonb_array_elements_text($3::text::jsonb)::integer)`,
        [actor.organization, id, JSON.stringify(d.projects)],
      );
      await audit(query, actor, 'save_member', 'member:' + id, 'done');
      return { id };
    });
  });
  app.get('/v1/audit', async (req) => {
    const actor = await signedIn(req);
    need(actor, 'admin');
    return db.query(
      `select a.id, a.at, u.name as member, a.via, a.action, a.object, a.outcome, a.request
       from audit a left join users u on u.id = a.member
       where a.organization = $1 order by a.id desc limit 200`,
      [actor.organization],
    );
  });

  // 达人库
  app.get('/v1/people', async (req) => peopleView(db, await signedIn(req)));
  app.post('/v1/people/:action', async (req) => {
    const actor = await signedIn(req);
    const { action } = z.object({ action: z.string() }).parse(req.params);
    return changePeople(db, actor, action, req.body);
  });

  // 项目
  app.get('/v1/projects', async (req) =>
    listProjects(db.query, await signedIn(req)),
  );
  app.post('/v1/projects', async (req, reply) => {
    const actor = await signedIn(req);
    const id = await createProject(db, actor, NewProject.parse(req.body));
    return reply.code(201).send({ id });
  });
  app.get('/v1/projects/:id', async (req) => {
    const { actor, id } = await inProject(req);
    return {
      ...(await load(db.query, id)),
      undoable: await undoable(db.query, id, actor.member),
    };
  });
  const Operate = z.object({
    input: z.unknown(),
    version: z.number().int().optional(),
  });
  app.post('/v1/projects/:id/operations/:name', async (req) => {
    const { actor, id } = await inProject(req);
    const { name } = z.object({ name: z.string() }).parse(req.params);
    const { input, version } = Operate.parse(req.body);
    const key = req.headers['idempotency-key'];
    return operate(db, actor, id, name, input, {
      version,
      key: typeof key === 'string' ? key.slice(0, 80) : undefined,
    });
  });
  app.post('/v1/projects/:id/undo', async (req) => {
    const { actor, id } = await inProject(req);
    return undo(db, actor, id);
  });
  app.get('/v1/projects/:id/intake', async (req) => {
    const { actor, id } = await inProject(req);
    return intakeView(db, actor, id);
  });
  app.post('/v1/projects/:id/intake/:action', async (req) => {
    const { actor, id } = await inProject(req);
    const { action } = z.object({ action: z.string() }).parse(req.params);
    return { message: await changeIntake(db, actor, id, action, req.body) };
  });
  app.get('/v1/projects/:id/events', async (req, reply) => {
    const { actor, id } = await inProject(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    });
    const send = (data: unknown) =>
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    const stop = hub.watch(id, actor.organization, actor.member, send);
    send({ agent: true });
    // 定时确认仍有权限，被移出项目后断开。
    const check = setInterval(() => {
      res.write(': keep\n\n');
      actorOf(db.query, actor.member, actor.organization, 'web', req.id)
        .then((now) => reach(db.query, now, id))
        .catch(() => res.end());
    }, 15_000);
    res.on('close', () => {
      clearInterval(check);
      stop();
    });
  });

  // 助手
  app.get('/v1/projects/:id/agent', async (req) => {
    const { actor, id } = await inProject(req);
    return {
      model: await agent.model(),
      ...agent.status(id, actor.member),
      messages: (
        await db.query(
          `select id, role, text from messages where project = $1 and member = $2
           order by id desc limit 60`,
          [id, actor.member],
        )
      ).reverse(),
      proposals: await db.query(
        `select id, title, lines, version from proposals
         where project = $1 and member = $2 and state = 'open' order by id`,
        [id, actor.member],
      ),
    };
  });
  app.post('/v1/projects/:id/agent', async (req, reply) => {
    const { actor, id } = await inProject(req);
    const { text, looking } = z
      .object({
        text: z.string().trim().min(1).max(4000),
        looking: z.string().max(300).default(''),
      })
      .parse(req.body);
    await agent.ask(actor, id, text, looking);
    return reply.code(202).send({ ok: true });
  });
  app.delete('/v1/projects/:id/agent', async (req) => {
    const { actor, id } = await inProject(req);
    await agent.stop(id, actor.member);
    return { ok: true };
  });
  app.post('/v1/proposals/:id', async (req) => {
    const actor = await signedIn(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    const { apply } = z.object({ apply: z.boolean() }).parse(req.body);
    // 先占住这条提议，重复点击只会执行一次。
    const [row] = await db.query<{
      project: number;
      operation: string;
      input: unknown;
      version: number;
    }>(
      `update proposals set state = $3 where id = $1 and member = $2 and state = 'open'
       returning project, operation, input, version`,
      [id, actor.member, apply ? 'applied' : 'declined'],
    );
    if (!row) throw new Denied(404, '这条提议已经处理过了。');
    await audit(
      db.query,
      actor,
      row.operation,
      'proposal:' + id,
      apply ? 'approved' : 'declined',
    );
    if (!apply) return { message: '已放弃，内容没有改动。' };
    try {
      return await operate(
        db,
        { ...actor, via: 'agent' },
        row.project,
        row.operation,
        row.input,
        { version: row.version },
      );
    } catch (e) {
      await db.query("update proposals set state = 'declined' where id = $1", [
        id,
      ]);
      // 内容变了或条件不再满足：提议作废，由用户重新提出。
      if (e instanceof Denied && e.status === 409)
        throw new Denied(
          409,
          '提议之后内容有变化，没有执行。请让助手重新看一遍。',
        );
      throw e;
    }
  });
  app.post('/v1/projects/:id/tokens', async (req) => {
    const { actor, id } = await inProject(req);
    need(actor, 'operator');
    const { name } = z
      .object({ name: z.string().trim().min(1).max(60) })
      .parse(req.body);
    const token = await issueToken(db, actor, id, name, 8 * 60);
    await audit(db.query, actor, 'issue_token', 'project:' + id, 'done');
    return { token, url: options.origin() + '/mcp', hours: 8 };
  });
  app.post('/mcp', async (req, reply) => {
    // 先验证再接管连接，令牌无效时仍按统一格式回答。
    reply.hijack();
    try {
      await handleMcp(db, req.raw, reply.raw, req.body, req.id);
    } catch (e) {
      if (reply.raw.headersSent) return;
      const status = e instanceof Denied ? e.status : 500;
      if (status === 500) req.log.error(e);
      reply.raw.writeHead(status, { 'content-type': 'application/json' }).end(
        JSON.stringify({
          error: e instanceof Denied ? e.message : 'internal error',
        }),
      );
    }
  });
  app.get('/mcp', (_, reply) => reply.code(405).send());

  // 网页。标明服务端模式，页面就不会退回演示数据。
  const webDir = options.webDir;
  if (webDir && existsSync(join(webDir, 'index.html'))) {
    const html = readFileSync(join(webDir, 'index.html'), 'utf8').replace(
      '<head>',
      '<head><meta name="darenshow-mode" content="server">',
    );
    await app.register(files, { root: webDir, index: false });
    app.get('/', (_, reply) =>
      reply
        .type('text/html')
        .header('cache-control', 'no-cache')
        .header(
          'content-security-policy',
          "default-src 'self'; img-src 'self' data: blob:; media-src blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        )
        .send(html),
    );
  }
  app.addHook('onClose', () => hub.close());
  return { app, agent };
}
