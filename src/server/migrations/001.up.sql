create table organizations (
  id integer generated always as identity primary key,
  name text not null
);
create table users (
  id integer generated always as identity primary key,
  email text not null unique,
  name text not null,
  password text not null,
  disabled boolean not null default false
);
create table members (
  organization integer not null references organizations on delete cascade,
  member integer not null references users on delete cascade,
  role text not null check (role in ('viewer', 'reviewer', 'operator', 'admin')),
  disabled boolean not null default false,
  primary key (organization, member)
);
create table sessions (
  token text primary key,
  member integer not null references users on delete cascade,
  organization integer not null references organizations on delete cascade,
  expires_at timestamptz not null
);
create table projects (
  id integer generated always as identity primary key,
  organization integer not null references organizations on delete cascade,
  client text not null default '',
  version integer not null default 1,
  doc jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on projects (organization);
-- 管理员看得到本组织全部项目，其他成员只看得到自己参与的。
create table project_members (
  project integer not null references projects on delete cascade,
  member integer not null references users on delete cascade,
  primary key (project, member)
);
-- 每次改动一行。before 是改动前的内容，只留最近几次，供撤销。
create table changes (
  project integer not null references projects on delete cascade,
  version integer not null,
  member integer references users,
  actor text not null,
  via text not null check (via in ('web', 'agent', 'worker')),
  operation text not null,
  message text not null,
  before jsonb,
  jobs integer[] not null default '{}',
  undone boolean not null default false,
  request_key text,
  at timestamptz not null default now(),
  primary key (project, version)
);
create unique index on changes (project, request_key) where request_key is not null;
-- 执行中的寻人。领取后有租约，进程中断则由别的进程接着做。
create table job_runs (
  project integer not null references projects on delete cascade,
  job integer not null,
  attempts integer not null default 0,
  worker text,
  lease_until timestamptz,
  next_at timestamptz not null default now(),
  primary key (project, job)
);
create table grants (
  organization integer not null references organizations on delete cascade,
  ref text not null,
  demo boolean not null default false,
  policy text,
  revoked_at timestamptz,
  primary key (organization, ref, demo)
);
create table intake_rows (
  project integer not null references projects on delete cascade,
  scope text not null,
  key text not null,
  position integer not null,
  grant_ref text not null default '',
  demo boolean not null,
  data jsonb not null,
  primary key (project, scope, key)
);
create index on intake_rows (grant_ref) where grant_ref <> '';
create table messages (
  id integer generated always as identity primary key,
  project integer not null references projects on delete cascade,
  member integer not null references users on delete cascade,
  role text not null check (role in ('user', 'assistant', 'error')),
  text text not null,
  at timestamptz not null default now()
);
create index on messages (project, member, id);
-- agent 想做、等人确认的事。
create table proposals (
  id integer generated always as identity primary key,
  project integer not null references projects on delete cascade,
  member integer not null references users on delete cascade,
  operation text not null,
  input jsonb not null,
  title text not null,
  lines jsonb not null,
  version integer not null,
  state text not null default 'open' check (state in ('open', 'applied', 'declined')),
  at timestamptz not null default now()
);
-- 给 MCP 客户端的令牌，只能用于一个项目。
create table tokens (
  token text primary key,
  member integer not null references users on delete cascade,
  organization integer not null references organizations on delete cascade,
  project integer not null references projects on delete cascade,
  name text not null,
  expires_at timestamptz not null
);
create table audit (
  id integer generated always as identity primary key,
  at timestamptz not null default now(),
  organization integer,
  member integer,
  via text not null,
  action text not null,
  object text not null default '',
  outcome text not null,
  request text not null default ''
);
create index on audit (organization, id);
