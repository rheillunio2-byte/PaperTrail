-- PaperTrail database schema (PostgreSQL on Supabase). Run once in the Supabase SQL editor, or as a migration.
-- Security model: every table has Row Level Security enabled and every policy is scoped to auth.uid(),
-- so a signed-in user can only read or write their own rows no matter what the client sends.
-- Passwords are handled entirely by Supabase Auth (auth.users); this schema never stores them.

create extension if not exists "pgcrypto";

-- ---------- papers ----------
create table if not exists public.papers (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  origin        text not null check (origin in ('manual','openalex','crossref')),
  title         text not null check (char_length(title) between 1 and 500),
  authors       text[] not null default '{}' check (cardinality(authors) <= 100),
  year          int check (year between 1400 and 2200),
  journal       text not null default '' check (char_length(journal) <= 300),
  publisher     text not null default '' check (char_length(publisher) <= 300),
  doi           text check (doi is null or doi ~* '^10\.\d{4,9}/\S+$'),
  abstract      text not null default '' check (char_length(abstract) <= 8000),
  keywords      text[] not null default '{}' check (cardinality(keywords) <= 30),
  topic         text not null default 'Uncategorised' check (char_length(topic) <= 120),
  color         text not null default 'sage' check (color in ('sage','clay','blue','gold','lavender')),
  url           text not null default '' check (url = '' or url ~* '^https?://'),
  citations     int not null default 0 check (citations >= 0),
  citation_info jsonb,            -- {source, retrievedAt} for the external citation count
  refs          jsonb,            -- {dois[], openalexIds[], source}: provider-supplied reference list
  external_ids  jsonb not null default '{}'::jsonb,
  source        jsonb,            -- {provider, id, retrievedAt}; null for manual entries
  edited_fields text[] not null default '{}',
  notes         text not null default '' check (char_length(notes) <= 20000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 30),
  status        text not null default 'none' check (status in ('none','to-read','reading','completed','important','archived')),
  saved         boolean not null default false,
  manual_cites  uuid[] not null default '{}',   -- user-declared citations (not verified)
  extra         jsonb not null default '{}'::jsonb,   -- volume, issue, pages, openAccess, type, field, authorDetails, language, relatedIds
  workspace     jsonb not null default '{}'::jsonb,   -- reading workspace: progress, extraction template, highlights/quotes
  added_at      timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id)          -- lets join tables guarantee both sides belong to the same user
);
-- Duplicate prevention: one paper per DOI per user (DOIs are stored lower-case by the app).
create unique index if not exists papers_user_doi_uq on public.papers (user_id, lower(doi)) where doi is not null and doi <> '';
create unique index if not exists papers_user_openalex_uq on public.papers (user_id, (external_ids->>'openalex')) where external_ids->>'openalex' is not null;
create index if not exists papers_user_added_idx on public.papers (user_id, added_at desc);

-- ---------- collections ----------
create table if not exists public.collections (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  note       text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists public.paper_collections (
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  paper_id      uuid not null,
  collection_id uuid not null,
  primary key (paper_id, collection_id),
  foreign key (paper_id, user_id) references public.papers (id, user_id) on delete cascade,
  foreign key (collection_id, user_id) references public.collections (id, user_id) on delete cascade
);

-- ---------- literature review matrices ----------
create table if not exists public.matrices (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  payload    jsonb not null,           -- {name, columns[], rows[], createdAt}
  created_at timestamptz not null default now()
);

-- ---------- upgrade path for databases created by v3 (safe to re-run) ----------
alter table public.papers add column if not exists extra jsonb not null default '{}'::jsonb;
alter table public.papers add column if not exists workspace jsonb not null default '{}'::jsonb;
alter table public.papers drop constraint if exists papers_status_check;
alter table public.papers add constraint papers_status_check check (status in ('none','to-read','reading','completed','important','archived'));

-- ---------- saved research directions, activity, preferences ----------
create table if not exists public.directions (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id       text not null check (char_length(id) <= 200),
  payload  jsonb not null,
  saved_at timestamptz not null default now(),
  primary key (user_id, id)
);
create table if not exists public.activity (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  text    text not null check (char_length(text) <= 300),
  at      timestamptz not null default now()
);
create table if not exists public.preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data    jsonb not null default '{}'::jsonb
);

-- ---------- Row Level Security ----------
alter table public.papers            enable row level security;
alter table public.collections       enable row level security;
alter table public.paper_collections enable row level security;
alter table public.directions        enable row level security;
alter table public.activity          enable row level security;
alter table public.preferences       enable row level security;
alter table public.matrices          enable row level security;

do $$
declare t text;
begin
  foreach t in array array['papers','collections','paper_collections','directions','activity','preferences','matrices'] loop
    execute format('drop policy if exists "%1$s_owner_all" on public.%1$s', t);
    execute format('create policy "%1$s_owner_all" on public.%1$s for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- The anon role gets nothing: unauthenticated requests cannot touch any table.
revoke all on public.papers, public.collections, public.paper_collections, public.directions, public.activity, public.preferences, public.matrices from anon;
grant select, insert, update, delete on public.papers, public.collections, public.paper_collections, public.directions, public.activity, public.preferences, public.matrices to authenticated;

-- keep updated_at honest even if a client forgets to send it
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists papers_touch on public.papers;
create trigger papers_touch before update on public.papers for each row execute function public.touch_updated_at();
