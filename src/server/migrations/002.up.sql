-- 达人属于组织。撤权后连同记录一起删除。
create table people (
  id integer generated always as identity primary key,
  organization integer not null references organizations on delete cascade,
  key text not null,
  name text not null,
  demo boolean not null default false,
  grant_ref text not null default '',
  claim jsonb not null default '{}'::jsonb,
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (organization, key)
);
create index on people (organization, grant_ref) where grant_ref <> '';
-- 只追加。写错了作废，不删除。
create table facts (
  id integer generated always as identity primary key,
  person integer not null references people on delete cascade,
  project integer references projects on delete set null,
  member integer references users,
  kind text not null check (kind in ('work', 'reply', 'follow', 'outcome')),
  data jsonb not null,
  at timestamptz not null default now(),
  voided_by integer references users,
  voided_at timestamptz
);
create index on facts (person);
-- 每次导入各行的去向，不含昵称和标识。
create table people_imports (
  id integer generated always as identity primary key,
  organization integer not null references organizations on delete cascade,
  member integer references users,
  batch text not null,
  rows jsonb not null,
  at timestamptz not null default now()
);
-- 达人库每变一次加一，开着页面的人据此重新读取。
alter table organizations add column people_version integer not null default 1;
