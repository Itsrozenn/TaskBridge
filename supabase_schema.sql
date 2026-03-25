-- ============================================================
--  TASKBRIDGE — SUPABASE SCHEMA  (v2 — fixed RLS)
--  Run this FULL file in:
--  Supabase Dashboard → SQL Editor → New query → Paste → Run
-- ============================================================


-- ── 1. EXTENSIONS ────────────────────────────────────────────
create extension if not exists "uuid-ossp";


-- ── 2. ROLE-CHECK HELPER FUNCTION ────────────────────────────
-- SECURITY DEFINER = runs as the DB owner, bypassing RLS.
-- This prevents infinite recursion in policies that check the
-- profiles table to decide whether to allow access to profiles.
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$;


-- ── 3. PROFILES ──────────────────────────────────────────────
create table if not exists public.profiles (
  id           uuid        primary key references auth.users(id) on delete cascade,
  email        text        not null,
  full_name    text        not null default '',
  initials     text        generated always as (
                   upper(left(full_name, 1)) ||
                   upper(left(split_part(full_name, ' ', 2), 1))
               ) stored,
  course       text,
  role         text        not null default 'student'
               check (role in ('student', 'admin', 'superadmin')),
  is_active    boolean     not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Trigger: auto-create profile row on new auth signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger: keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();


-- ── 4. SUBJECTS ──────────────────────────────────────────────
create table if not exists public.subjects (
  id          uuid        primary key default uuid_generate_v4(),
  user_id     uuid        references public.profiles(id) on delete cascade,
  code        text        not null,
  title       text        not null,
  color_var   text,
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now(),
  unique(code, user_id)
);


-- ── 5. TASKS ─────────────────────────────────────────────────
create table if not exists public.tasks (
  id          uuid        primary key default uuid_generate_v4(),
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  subject_id  uuid        references public.subjects(id) on delete set null,
  title       text        not null,
  notes       text,
  due_date    date,
  priority    text        not null default 'normal'
              check (priority in ('urgent', 'this_week', 'normal')),
  status      text        not null default 'todo'
              check (status in ('todo', 'in_progress', 'completed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists set_tasks_updated_at on public.tasks;
create trigger set_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();


-- ── 6. ACTIVITY LOGS ─────────────────────────────────────────
create table if not exists public.activity_logs (
  id           uuid        primary key default uuid_generate_v4(),
  actor_id     uuid        references public.profiles(id) on delete set null,
  actor_label  text,
  action       text        not null,
  description  text,
  severity     text        not null default 'info'
               check (severity in ('info', 'success', 'warning', 'error')),
  created_at   timestamptz not null default now()
);


-- ── 7. SYSTEM SETTINGS ───────────────────────────────────────
create table if not exists public.system_settings (
  id          uuid        primary key default uuid_generate_v4(),
  key         text        not null unique,
  value       text        not null default 'false',
  updated_by  uuid        references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);

drop trigger if exists set_settings_updated_at on public.system_settings;
create trigger set_settings_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();


-- ── 8. VIEW — Subject Task Stats ─────────────────────────────
create or replace view public.v_subject_task_stats as
select
  s.id                                                         as subject_id,
  s.code,
  s.title,
  count(t.id)                                                  as total_tasks,
  count(t.id) filter (where t.status = 'completed')           as completed_tasks,
  count(t.id) filter (where t.status = 'todo')                as todo_tasks,
  count(t.id) filter (where t.status = 'in_progress')         as inprogress_tasks,
  round(
    100.0 * count(t.id) filter (where t.status = 'completed')
    / nullif(count(t.id), 0)
  , 1)                                                         as completion_pct
from public.subjects s
left join public.tasks t on t.subject_id = s.id
group by s.id, s.code, s.title;


-- ── 9. ROW-LEVEL SECURITY  ───────────────────────────────────
-- Uses get_my_role() to avoid infinite recursion on profiles.

-- ── profiles ─────────────────────────────────────────────────
alter table public.profiles enable row level security;

-- Drop any existing policies first to avoid conflicts on re-run
drop policy if exists "Users can view own profile"          on public.profiles;
drop policy if exists "Users can update own profile"        on public.profiles;
drop policy if exists "Admins can view all profiles"        on public.profiles;
drop policy if exists "Admins can update all profiles"      on public.profiles;
drop policy if exists "Admins can insert profiles"          on public.profiles;

-- Every authenticated user can see their own row
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- Every authenticated user can edit their own row
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Admins can see ALL profiles (get_my_role avoids recursion)
create policy "Admins can view all profiles"
  on public.profiles for select
  using (public.get_my_role() in ('admin', 'superadmin'));

-- Admins can update ALL profiles
create policy "Admins can update all profiles"
  on public.profiles for update
  using (public.get_my_role() in ('admin', 'superadmin'));


-- ── tasks ────────────────────────────────────────────────────
alter table public.tasks enable row level security;

drop policy if exists "Users manage own tasks"      on public.tasks;
drop policy if exists "Admins can read all tasks"   on public.tasks;

create policy "Users manage own tasks"
  on public.tasks for all
  using (auth.uid() = user_id);

create policy "Admins can read all tasks"
  on public.tasks for select
  using (public.get_my_role() in ('admin', 'superadmin'));


-- ── subjects ─────────────────────────────────────────────────
alter table public.subjects enable row level security;

drop policy if exists "Users can view own subjects"   on public.subjects;
drop policy if exists "Users can manage own subjects" on public.subjects;
drop policy if exists "Admins can view all subjects"  on public.subjects;
drop policy if exists "Admins can manage subjects"    on public.subjects;

-- Students can see their own subjects or subjects with no user_id (if we keep globals)
create policy "Users can view own subjects"
  on public.subjects for select
  using (auth.uid() = user_id OR user_id is null);

create policy "Users can manage own subjects"
  on public.subjects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Admins can view all subjects"
  on public.subjects for select
  using (public.get_my_role() in ('admin', 'superadmin'));

create policy "Admins can manage subjects"
  on public.subjects for all
  using (public.get_my_role() in ('admin', 'superadmin'));


-- ── activity_logs ────────────────────────────────────────────
alter table public.activity_logs enable row level security;

drop policy if exists "Admins can read activity logs"           on public.activity_logs;
drop policy if exists "Authenticated users can insert logs"     on public.activity_logs;

create policy "Admins can read activity logs"
  on public.activity_logs for select
  using (public.get_my_role() in ('admin', 'superadmin'));

create policy "Authenticated users can insert logs"
  on public.activity_logs for insert
  with check (auth.uid() is not null);


-- ── system_settings ──────────────────────────────────────────
alter table public.system_settings enable row level security;

drop policy if exists "Admins manage settings" on public.system_settings;

create policy "Admins manage settings"
  on public.system_settings for all
  using (public.get_my_role() in ('admin', 'superadmin'));


-- ── 10. SEED DATA ────────────────────────────────────────────

insert into public.system_settings (key, value) values
  ('require_2fa_admin',  'true'),
  ('session_logging',    'true'),
  ('email_verification', 'true'),
  ('maintenance_mode',   'false')
on conflict (key) do nothing;


-- ── 11. GRANTS ───────────────────────────────────────────────
grant usage  on schema public              to anon, authenticated;
grant select on all tables in schema public to anon;
grant all    on all tables in schema public to authenticated;
grant all    on all sequences in schema public to authenticated;
grant execute on function public.get_my_role() to authenticated;
