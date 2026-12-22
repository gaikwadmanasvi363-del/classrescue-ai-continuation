-- ClassRescue AI: schema, recovery functions and seed data.
-- All tables are RLS-protected and reachable only through the server (service role).

begin;

-- ---------------------------------------------------------------- catalog
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('admin', 'coordinator', 'student')),
  full_name text,
  class_code text,
  created_at timestamptz not null default now()
);

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  honorific text not null default 'Sir'
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  room_type text not null check (room_type in ('classroom', 'laboratory'))
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

-- ---------------------------------------------------------------- disruptions and plans
create table public.disruptions (
  id uuid primary key default gen_random_uuid(),
  raw_message text not null,
  resource_type text check (resource_type in ('teacher', 'room')),
  teacher_id uuid references public.teachers(id),
  room_id uuid references public.rooms(id),
  category text,
  start_hour int,
  end_hour int,
  status text not null default 'analyzed' check (status in ('analyzed', 'no_solution', 'resolved', 'rejected', 'reverted')),
  affected_entry_ids uuid[] not null default '{}',
  analysis jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.recovery_plans (
  id uuid primary key default gen_random_uuid(),
  disruption_id uuid not null references public.disruptions(id) on delete cascade,
  rank int not null,
  label text not null,
  score numeric(6, 2) not null,
  score_breakdown jsonb not null default '[]'::jsonb,
  explanation jsonb not null default '[]'::jsonb,
  validation jsonb not null default '{}'::jsonb,
  notice_drafts jsonb not null default '[]'::jsonb,
  status text not null default 'proposed' check (status in ('proposed', 'applied', 'rejected', 'discarded', 'reverted')),
  applied_by uuid,
  applied_at timestamptz,
  reverted_at timestamptz,
  created_at timestamptz not null default now()
);
create index recovery_plans_disruption_idx on public.recovery_plans (disruption_id);

-- ---------------------------------------------------------------- timetable
create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  session_code text not null,
  class_id uuid not null references public.classes(id),
  subject text not null,
  session_type text not null check (session_type in ('lecture', 'lab')),
  teacher_id uuid not null references public.teachers(id),
  room_id uuid not null references public.rooms(id),
  start_hour int not null,
  end_hour int not null,
  status text not null default 'active' check (status in ('active', 'superseded', 'reverted')),
  origin text not null default 'original' check (origin in ('original', 'recovery')),
  parent_entry_id uuid references public.timetable_entries(id) on delete set null,
  recovery_plan_id uuid references public.recovery_plans(id) on delete set null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_hour > start_hour and start_hour >= 0 and end_hour <= 24)
);
-- Session preservation at the database level: one active row per academic session.
create unique index timetable_one_active_per_session on public.timetable_entries (session_code) where status = 'active';
create index timetable_entries_class_idx on public.timetable_entries (class_id);

create table public.recovery_changes (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.recovery_plans(id) on delete cascade,
  source_entry_id uuid not null references public.timetable_entries(id) on delete cascade,
  session_code text not null,
  original_teacher_id uuid not null references public.teachers(id),
  original_room_id uuid not null references public.rooms(id),
  original_start_hour int not null,
  original_end_hour int not null,
  new_teacher_id uuid not null references public.teachers(id),
  new_room_id uuid not null references public.rooms(id),
  new_start_hour int not null,
  new_end_hour int not null,
  change_kinds text[] not null default '{}',
  reason text not null default '',
  new_entry_id uuid references public.timetable_entries(id) on delete set null,
  created_at timestamptz not null default now()
);
create index recovery_changes_plan_idx on public.recovery_changes (plan_id);

create table public.resource_availability (
  id uuid primary key default gen_random_uuid(),
  resource_type text not null check (resource_type in ('teacher', 'room')),
  teacher_id uuid references public.teachers(id) on delete cascade,
  room_id uuid references public.rooms(id) on delete cascade,
  start_hour int not null,
  end_hour int not null,
  kind text not null check (kind in ('free', 'unavailable')),
  source text not null default 'seed' check (source in ('seed', 'disruption', 'pending')),
  disruption_id uuid references public.disruptions(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (end_hour > start_hour),
  check ((resource_type = 'teacher' and teacher_id is not null and room_id is null)
      or (resource_type = 'room' and room_id is not null and teacher_id is null))
);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.recovery_plans(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  body text not null,
  status text not null default 'published' check (status in ('published', 'withdrawn')),
  created_at timestamptz not null default now()
);
create index notices_class_idx on public.notices (class_id);

-- ---------------------------------------------------------------- security
alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.rooms enable row level security;
alter table public.classes enable row level security;
alter table public.disruptions enable row level security;
alter table public.recovery_plans enable row level security;
alter table public.timetable_entries enable row level security;
alter table public.recovery_changes enable row level security;
alter table public.resource_availability enable row level security;
alter table public.notices enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

-- Signed-in users may read only their own profile; every other read goes through the server.
grant select on public.profiles to authenticated;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);

-- New users are always students; elevated roles are granted by an administrator in the database.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id, 'student', coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- recovery functions
create or replace function public.apply_recovery_plan(p_plan_id uuid, p_actor uuid, p_unavailability jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.recovery_plans%rowtype;
  v_disruption public.disruptions%rowtype;
  v_change public.recovery_changes%rowtype;
  v_src public.timetable_entries%rowtype;
  v_new_id uuid;
  v_changes int := 0;
  v_notices int := 0;
  v_item jsonb;
begin
  select * into v_plan from public.recovery_plans where id = p_plan_id for update;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  if v_plan.status <> 'proposed' then raise exception 'PLAN_NOT_PROPOSED'; end if;
  if coalesce((v_plan.validation ->> 'valid')::boolean, false) is not true then raise exception 'PLAN_INVALID'; end if;

  select * into v_disruption from public.disruptions where id = v_plan.disruption_id for update;
  if v_disruption.status <> 'analyzed' then raise exception 'DISRUPTION_NOT_OPEN'; end if;

  for v_change in select * from public.recovery_changes where plan_id = p_plan_id loop
    select * into v_src from public.timetable_entries where id = v_change.source_entry_id for update;
    if not found or v_src.status <> 'active'
       or v_src.teacher_id <> v_change.original_teacher_id
       or v_src.room_id <> v_change.original_room_id
       or v_src.start_hour <> v_change.original_start_hour then
      raise exception 'STALE_SOURCE';
    end if;
  end loop;

  for v_change in select * from public.recovery_changes where plan_id = p_plan_id loop
    select * into v_src from public.timetable_entries where id = v_change.source_entry_id;
    update public.timetable_entries set status = 'superseded', updated_at = now() where id = v_src.id;
    insert into public.timetable_entries
      (session_code, class_id, subject, session_type, teacher_id, room_id, start_hour, end_hour,
       status, origin, parent_entry_id, recovery_plan_id, version)
    values
      (v_src.session_code, v_src.class_id, v_src.subject, v_src.session_type, v_change.new_teacher_id, v_change.new_room_id,
       v_change.new_start_hour, v_change.new_end_hour, 'active', 'recovery', v_src.id, p_plan_id, v_src.version + 1)
    returning id into v_new_id;
    update public.recovery_changes set new_entry_id = v_new_id where id = v_change.id;
    v_changes := v_changes + 1;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_unavailability, '[]'::jsonb)) loop
    insert into public.resource_availability
      (resource_type, teacher_id, room_id, start_hour, end_hour, kind, source, disruption_id)
    values
      (v_item ->> 'resource_type', nullif(v_item ->> 'teacher_id', '')::uuid, nullif(v_item ->> 'room_id', '')::uuid,
       (v_item ->> 'start_hour')::int, (v_item ->> 'end_hour')::int, 'unavailable', 'disruption', v_disruption.id);
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(v_plan.notice_drafts, '[]'::jsonb)) loop
    insert into public.notices (plan_id, class_id, body)
    values (p_plan_id, (v_item ->> 'class_id')::uuid, v_item ->> 'body');
    v_notices := v_notices + 1;
  end loop;

  update public.recovery_plans set status = 'applied', applied_at = now(), applied_by = p_actor where id = p_plan_id;
  update public.recovery_plans set status = 'discarded' where disruption_id = v_plan.disruption_id and id <> p_plan_id and status = 'proposed';
  update public.disruptions set status = 'resolved', resolved_at = now() where id = v_plan.disruption_id;

  return jsonb_build_object('planId', p_plan_id, 'disruptionId', v_plan.disruption_id, 'changes', v_changes, 'notices', v_notices);
end;
$$;

create or replace function public.reject_disruption(p_disruption_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_disruption public.disruptions%rowtype;
begin
  select * into v_disruption from public.disruptions where id = p_disruption_id for update;
  if not found or v_disruption.status not in ('analyzed', 'no_solution') then raise exception 'DISRUPTION_NOT_OPEN'; end if;
  update public.recovery_plans set status = 'rejected' where disruption_id = p_disruption_id and status = 'proposed';
  update public.disruptions set status = 'rejected', resolved_at = now() where id = p_disruption_id;
  return jsonb_build_object('disruptionId', p_disruption_id);
end;
$$;

create or replace function public.undo_latest_plan()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.recovery_plans%rowtype;
begin
  select * into v_plan from public.recovery_plans where status = 'applied' order by applied_at desc limit 1 for update;
  if not found then raise exception 'NOTHING_TO_UNDO'; end if;

  if exists (
    select 1 from public.recovery_changes c
    join public.timetable_entries e on e.id = c.new_entry_id
    where c.plan_id = v_plan.id and e.status <> 'active'
  ) then raise exception 'UNDO_BLOCKED'; end if;

  update public.timetable_entries set status = 'reverted', updated_at = now()
   where id in (select new_entry_id from public.recovery_changes where plan_id = v_plan.id and new_entry_id is not null);
  update public.timetable_entries set status = 'active', updated_at = now()
   where id in (select source_entry_id from public.recovery_changes where plan_id = v_plan.id);

  delete from public.resource_availability where disruption_id = v_plan.disruption_id and source = 'disruption';
  update public.notices set status = 'withdrawn' where plan_id = v_plan.id;
  update public.recovery_plans set status = 'reverted', reverted_at = now() where id = v_plan.id;
  update public.disruptions set status = 'reverted' where id = v_plan.disruption_id;

  return jsonb_build_object('planId', v_plan.id, 'disruptionId', v_plan.disruption_id);
end;
$$;

create or replace function public.reset_demo()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notices where true;
  delete from public.recovery_changes where true;
  delete from public.timetable_entries where origin = 'recovery';
  delete from public.recovery_plans where true;
  delete from public.disruptions where true;
  delete from public.resource_availability where source <> 'seed';
  update public.timetable_entries set status = 'active', version = 1, updated_at = now() where origin = 'original';
end;
$$;

revoke execute on function public.apply_recovery_plan(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.reject_disruption(uuid) from public, anon, authenticated;
revoke execute on function public.undo_latest_plan() from public, anon, authenticated;
revoke execute on function public.reset_demo() from public, anon, authenticated;
grant execute on function public.apply_recovery_plan(uuid, uuid, jsonb) to service_role;
grant execute on function public.reject_disruption(uuid) to service_role;
grant execute on function public.undo_latest_plan() to service_role;
grant execute on function public.reset_demo() to service_role;

-- ---------------------------------------------------------------- seed data
insert into public.teachers (code, name, honorific) values
  ('PATIL', 'Patil', 'Sir'),
  ('DESHMUKH', 'Deshmukh', 'Madam'),
  ('KULKARNI', 'Kulkarni', 'Sir'),
  ('JOSHI', 'Joshi', 'Madam'),
  ('SHAIKH', 'Shaikh', 'Sir'),
  ('NAIK', 'Naik', 'Madam');

insert into public.rooms (code, name, room_type) values
  ('301', 'Room 301', 'classroom'),
  ('302', 'Room 302', 'classroom'),
  ('303', 'Room 303', 'classroom'),
  ('LAB1', 'Lab 1', 'laboratory'),
  ('LAB2', 'Lab 2', 'laboratory');

insert into public.classes (code, name) values
  ('SY-A', 'Second Year Computer Science - A'),
  ('SY-B', 'Second Year Computer Science - B');

-- Declared free windows (teachers can only substitute inside these).
insert into public.resource_availability (resource_type, teacher_id, start_hour, end_hour, kind, source)
select 'teacher', t.id, w.s, w.e, 'free', 'seed'
from public.teachers t
join (values ('PATIL', 9, 17), ('DESHMUKH', 10, 17), ('KULKARNI', 9, 15), ('JOSHI', 9, 17), ('SHAIKH', 11, 17), ('NAIK', 9, 17)) as w(code, s, e)
  on w.code = t.code;

insert into public.resource_availability (resource_type, room_id, start_hour, end_hour, kind, source)
select 'room', id, 9, 17, 'free', 'seed' from public.rooms;

-- Academic timetable (9-17, lunch 13-14).
insert into public.timetable_entries (session_code, class_id, subject, session_type, teacher_id, room_id, start_hour, end_hour)
select s.code, c.id, s.subject, s.type, t.id, r.id, s.sh, s.eh
from (values
  ('SYA-MATH',     'SY-A', 'Mathematics',            'lecture', 'KULKARNI', '301',  9, 10),
  ('SYA-OS',       'SY-A', 'Operating Systems',      'lecture', 'JOSHI',    '301', 10, 11),
  ('SYA-DBMS',     'SY-A', 'DBMS',                   'lecture', 'PATIL',    '303', 11, 12),
  ('SYA-CN',       'SY-A', 'Computer Networks',      'lecture', 'DESHMUKH', '301', 12, 13),
  ('SYA-DBMS-LAB', 'SY-A', 'DBMS Lab',               'lab',     'PATIL',    'LAB2', 14, 16),
  ('SYA-SE',       'SY-A', 'Software Engineering',   'lecture', 'SHAIKH',   '303', 16, 17),
  ('SYB-OS',       'SY-B', 'Operating Systems',      'lecture', 'JOSHI',    '302',  9, 10),
  ('SYB-CN',       'SY-B', 'Computer Networks',      'lecture', 'DESHMUKH', '302', 10, 11),
  ('SYB-SE',       'SY-B', 'Software Engineering',   'lecture', 'SHAIKH',   '302', 11, 12),
  ('SYB-MATH',     'SY-B', 'Mathematics',            'lecture', 'KULKARNI', '302', 12, 13),
  ('SYB-CN-LAB',   'SY-B', 'Computer Networks Lab',  'lab',     'NAIK',     'LAB1', 15, 17)
) as s(code, cls, subject, type, teacher, room, sh, eh)
join public.classes c on c.code = s.cls
join public.teachers t on t.code = s.teacher
join public.rooms r on r.code = s.room;

commit;
