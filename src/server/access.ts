import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { allows, type Role } from '../operations/define.ts';
import type { Query } from './db.ts';

/** 带状态码的拒绝，原因可以给人看。 */
export class Denied extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 429 | 503;
  constructor(status: Denied['status'], message: string) {
    super(message);
    this.status = status;
  }
}

const derive = promisify<string, Buffer, number, Buffer>(scrypt);
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 32);
  return salt.toString('hex') + ':' + key.toString('hex');
}
export async function samePassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [salt = '', key = ''] = stored.split(':');
  const expected = Buffer.from(key, 'hex');
  const given = await derive(password, Buffer.from(salt, 'hex'), 32);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
/** 令牌只在签发时出现一次，库里只存摘要。 */
export const newToken = (): string => randomBytes(32).toString('base64url');
export const digest = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** 一次请求代表谁。每次都重新查成员关系，停用后立刻失效。 */
export interface Actor {
  member: number;
  name: string;
  organization: number;
  role: Role;
  via: 'web' | 'agent';
  request: string;
}
interface MemberRow {
  name: string;
  role: Role;
}
export async function actorOf(
  query: Query,
  member: number,
  organization: number,
  via: Actor['via'],
  request: string,
): Promise<Actor> {
  const [row] = await query<MemberRow>(
    `select u.name, m.role from users u
     join members m on m.member = u.id
     where u.id = $1 and m.organization = $2
       and not u.disabled and not m.disabled`,
    [member, organization],
  );
  if (!row) throw new Denied(401, '请重新登录。');
  return { member, organization, via, request, ...row };
}
export function need(actor: Actor, role: Role): void {
  if (!allows(actor.role, role))
    throw new Denied(403, '你的角色不能做这件事，请找项目负责人。');
}
/** 看不到的项目和不存在的项目同样回答 404。 */
export async function reach(
  query: Query,
  actor: Actor,
  project: number,
): Promise<void> {
  const [row] = await query(
    `select 1 from projects p where p.id = $1 and p.organization = $2
       and ($3 or exists (select 1 from project_members pm
         where pm.project = p.id and pm.member = $4))`,
    [project, actor.organization, actor.role === 'admin', actor.member],
  );
  if (!row) throw new Denied(404, '没有这个项目，或你没有参与。');
}
export async function audit(
  query: Query,
  actor: Pick<Actor, 'organization' | 'member' | 'request'> & { via: string },
  action: string,
  object: string,
  outcome: string,
): Promise<void> {
  await query(
    `insert into audit (organization, member, via, action, object, outcome, request)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      actor.organization || null,
      actor.member || null,
      actor.via,
      action,
      object,
      outcome,
      actor.request,
    ],
  );
}
