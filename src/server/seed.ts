import { hashPassword } from './access.ts';
import type { Db } from './db.ts';
import { insertDemo } from './projects.ts';

/** 仅供本机开发和测试的账号，正式环境用环境变量建第一位管理员。 */
export const DEV_PASSWORD = 'darenshow-local-only';
export const devUsers = {
  admin: 'admin@example.test',
  operator: 'operator@example.test',
  reviewer: 'reviewer@example.test',
  viewer: 'viewer@example.test',
  outsider: 'outsider@example.test',
};

const user = async (
  db: Db,
  email: string,
  name: string,
  password: string,
): Promise<number> =>
  (
    await db.query<{ id: number }>(
      'insert into users (email, name, password) values ($1, $2, $3) returning id',
      [email, name, password],
    )
  )[0]?.id ?? 0;
const organization = async (db: Db, name: string): Promise<number> =>
  (
    await db.query<{ id: number }>(
      'insert into organizations (name) values ($1) returning id',
      [name],
    )
  )[0]?.id ?? 0;
const isEmpty = async (db: Db): Promise<boolean> =>
  !(await db.query('select 1 from users limit 1')).length;

/** 两个组织、两个客户、四种角色，库里已有账号时不做任何事。 */
export async function seedDev(db: Db): Promise<boolean> {
  if (!(await isEmpty(db))) return false;
  const password = await hashPassword(DEV_PASSWORD);
  const home = await organization(db, '示例文旅');
  const other = await organization(db, '另一家机构');
  const ids = {
    admin: await user(db, devUsers.admin, 'Feng', password),
    operator: await user(db, devUsers.operator, '小林', password),
    reviewer: await user(db, devUsers.reviewer, '老周', password),
    viewer: await user(db, devUsers.viewer, '阿宁', password),
  };
  const outsider = await user(db, devUsers.outsider, '外部成员', password);
  for (const [role, id] of Object.entries(ids))
    await db.query('insert into members values ($1, $2, $3)', [home, id, role]);
  await db.query('insert into members values ($1, $2, $3)', [
    other,
    outsider,
    'admin',
  ]);
  const first = await insertDemo(db.query, home, '客户甲');
  await insertDemo(db.query, home, '客户乙');
  await insertDemo(db.query, other, '客户丙');
  for (const id of [ids.operator, ids.reviewer, ids.viewer])
    await db.query('insert into project_members values ($1, $2)', [first, id]);
  return true;
}
/** 正式环境的第一位管理员。 */
export async function seedAdmin(
  db: Db,
  d: { email: string; password: string; name: string; organization: string },
): Promise<boolean> {
  if (!(await isEmpty(db))) return false;
  if (d.password.length < 10) throw new Error('管理员密码至少 10 位');
  const id = await user(
    db,
    d.email.toLowerCase(),
    d.name,
    await hashPassword(d.password),
  );
  await db.query('insert into members values ($1, $2, $3)', [
    await organization(db, d.organization),
    id,
    'admin',
  ]);
  return true;
}
