-- #4 Data model and RLS. Spec: docs/pm/specs/data-model.md (approved 2026-12-01).
--
-- Every school-owned row carries school_id, filled by the database from its parent row and tied
-- to it by a composite foreign key, so a row can never point at a parent in another school.
-- Rules that guard data (who can write, the event window, the daily cap) live here, once
-- (CLAUDE.md rule 6). Nothing is visible to signed-out users.

-- ---------------------------------------------------------------------------------------------
-- Schema for helpers. Not exposed through the API; policies call these functions.
-- ---------------------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  timezone text not null default 'America/Chicago',
  created_at timestamptz not null default now()
);

create function private.check_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception '"%" is not a time zone name (for example America/Chicago).', new.timezone;
  end if;
  return new;
end $$;

create trigger check_timezone before insert or update of timezone on public.schools
  for each row execute function private.check_timezone();

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 200),
  created_at timestamptz not null default now()
);

create table public.district_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.school_staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'teacher')),
  created_at timestamptz not null default now(),
  unique (school_id, user_id, role)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 200),
  starts_on date not null,
  ends_on date not null,
  default_goal_minutes integer not null default 600 check (default_goal_minutes between 1 and 100000),
  daily_cap_minutes integer not null default 300 check (daily_cap_minutes between 1 and 1440),
  edit_grace_days integer not null default 7 check (edit_grace_days between 0 and 365),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (id, school_id)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  event_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 200),
  grade smallint not null check (grade between 0 and 5),
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (event_id, school_id) references public.events (id, school_id) on delete cascade
);

create table public.class_teachers (
  class_id uuid not null,
  school_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, user_id),
  foreign key (class_id, school_id) references public.classes (id, school_id) on delete cascade
);

-- Kept apart from classes so parents can read a class without ever seeing its join code.
create table public.class_codes (
  class_id uuid primary key,
  school_id uuid not null,
  code text not null unique check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  created_at timestamptz not null default now(),
  foreign key (class_id, school_id) references public.classes (id, school_id) on delete cascade
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  first_name text not null check (length(trim(first_name)) between 1 and 100),
  last_name text not null check (length(trim(last_name)) between 1 and 100),
  grade smallint not null check (grade between 0 and 5),
  goal_minutes integer check (goal_minutes between 1 and 100000),
  hide_from_leaderboards boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (class_id, school_id) references public.classes (id, school_id) on delete cascade
);

create table public.parent_links (
  user_id uuid not null references auth.users (id) on delete cascade,
  student_id uuid not null,
  school_id uuid not null,
  status text not null default 'active' check (status in ('active', 'pending')),
  created_at timestamptz not null default now(),
  primary key (user_id, student_id),
  foreign key (student_id, school_id) references public.students (id, school_id) on delete cascade
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  read_on date not null,
  minutes integer not null check (minutes >= 1),
  logged_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (class_id, school_id) references public.classes (id, school_id) on delete cascade
);

create table public.reading_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  read_on date not null,
  minutes integer not null check (minutes >= 1),
  logged_by uuid references auth.users (id) on delete set null,
  class_session_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, school_id) references public.students (id, school_id) on delete cascade,
  foreign key (class_session_id, school_id) references public.class_sessions (id, school_id) on delete cascade
);

-- Indexes for every foreign key and every column a policy filters on.
create index on public.school_staff (user_id);
create index on public.events (school_id);
create index on public.classes (school_id);
create index on public.classes (event_id, school_id);
create index on public.class_teachers (user_id);
create index on public.class_teachers (class_id, school_id);
create index on public.class_codes (class_id, school_id);
create index on public.students (school_id);
create index on public.students (class_id, school_id);
create index on public.parent_links (student_id, school_id);
create index on public.class_sessions (class_id, school_id);
create index on public.class_sessions (logged_by);
create index on public.reading_logs (student_id, read_on);
create index on public.reading_logs (student_id, school_id);
create index on public.reading_logs (school_id);
create index on public.reading_logs (class_session_id, school_id);
create index on public.reading_logs (logged_by);

-- ---------------------------------------------------------------------------------------------
-- Helper functions. security definer so they can read the link tables without tripping RLS;
-- each checks auth.uid() itself and returns only true or false.
-- ---------------------------------------------------------------------------------------------
create function private.is_district_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.district_admins where user_id = auth.uid())
$$;

create function private.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_district_admin()
      or exists (select 1 from public.school_staff
                 where school_id = p_school and user_id = auth.uid() and role = 'admin')
$$;

-- A class assignment counts only while the teacher is still on the school's staff, so removing
-- someone from staff ends their access at once.
create function private.teaches_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_teachers ct
                 join public.school_staff ss
                   on ss.school_id = ct.school_id and ss.user_id = ct.user_id and ss.role = 'teacher'
                 where ct.class_id = p_class and ct.user_id = auth.uid())
$$;

create function private.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students s
                 where s.id = p_student and private.teaches_class(s.class_id))
$$;

create function private.is_parent_of(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parent_links
                 where student_id = p_student and user_id = auth.uid() and status = 'active')
$$;

create function private.is_parent_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parent_links pl
                 join public.students s on s.id = pl.student_id
                 where s.class_id = p_class and pl.user_id = auth.uid() and pl.status = 'active')
$$;

-- Staff of the school, or a parent with an active link to a child there.
create function private.is_school_member(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_school_admin(p_school)
      or exists (select 1 from public.school_staff where school_id = p_school and user_id = auth.uid())
      or exists (select 1 from public.parent_links
                 where school_id = p_school and user_id = auth.uid() and status = 'active')
$$;

-- Whose profile (display name) the caller may read: admins see staff and parents in their
-- school; teachers see parents linked to children in their class.
create function private.can_see_profile(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.school_staff ss
      where ss.user_id = p_user and private.is_school_admin(ss.school_id))
    or exists (
      select 1 from public.parent_links pl
      where pl.user_id = p_user
        and (private.is_school_admin(pl.school_id) or private.teaches_student(pl.student_id)))
$$;

-- Today in the school's time zone.
create function private.school_today(p_school uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone s.timezone)::date from public.schools s where s.id = p_school
$$;

-- A trusted server-side caller: the SQL editor, a migration, or an edge function using the
-- service role. Decided by the database role in force as well as by the missing user id, so a
-- request that reaches the database as anon or authenticated is never trusted, even without a
-- user id. (SET ROLE is not changed by security definer, so this reads the caller's role.)
create function private.is_trusted_caller() returns boolean
language sql stable set search_path = '' as $$
  select auth.uid() is null
     and coalesce(nullif(current_setting('role', true), ''), 'none') not in ('anon', 'authenticated')
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------------------------
-- school_id comes from the parent row, never from the client (rule 4).
-- ---------------------------------------------------------------------------------------------
create function private.set_school_from_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select school_id into new.school_id from public.events where id = new.event_id;
  return new;
end $$;

create function private.set_school_from_class() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select school_id into new.school_id from public.classes where id = new.class_id;
  return new;
end $$;

create function private.set_school_from_student() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select school_id into new.school_id from public.students where id = new.student_id;
  return new;
end $$;

create trigger set_school before insert or update of event_id, school_id on public.classes
  for each row execute function private.set_school_from_event();
create trigger set_school before insert or update of class_id, school_id on public.class_teachers
  for each row execute function private.set_school_from_class();
create trigger set_school before insert or update of class_id, school_id on public.class_codes
  for each row execute function private.set_school_from_class();
create trigger set_school before insert or update of class_id, school_id on public.students
  for each row execute function private.set_school_from_class();
create trigger set_school before insert or update of class_id, school_id on public.class_sessions
  for each row execute function private.set_school_from_class();
create trigger set_school before insert or update of student_id, school_id on public.parent_links
  for each row execute function private.set_school_from_student();
-- reading_logs sets school_id in its own check trigger below.

-- A profile row for every new account.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'display_name', 200), ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Six characters from 32 that cannot be mistaken for each other (no I, O, 0, 1).
create function private.new_class_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := uuid_send(gen_random_uuid());
  result text := '';
begin
  for i in 0..5 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

-- Every class gets a code when it is created; retry on the rare collision.
create function private.create_class_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  for attempt in 1..10 loop
    begin
      insert into public.class_codes (class_id, code) values (new.id, private.new_class_code());
      return new;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  raise exception 'Could not create a unique class code. Please try again.';
end $$;

create trigger create_code after insert on public.classes
  for each row execute function private.create_class_code();

-- ---------------------------------------------------------------------------------------------
-- Reading log checks: the event window, the edit window and the daily cap.
-- ---------------------------------------------------------------------------------------------
--
-- Trusted server-side callers (private.is_trusted_caller: the SQL editor, the service role, an
-- edge function) have no user id and do not act as anon or authenticated. Trusted callers skip the who-may-write and edit-window checks (for corrections and data deletion) but
-- every entry still has to be a valid day within the cap.
create function private.check_reading_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_trusted boolean := private.is_trusted_caller();
  v_student public.students%rowtype;
  v_event public.events%rowtype;
  v_today date;
  v_day_total integer;
begin
  if new.minutes is null or new.minutes < 1 then
    raise exception 'Enter at least 1 minute.';
  end if;
  if new.read_on is null then
    raise exception 'Pick the day the reading happened.';
  end if;
  if tg_op = 'UPDATE' and new.student_id <> old.student_id then
    raise exception 'An entry cannot be moved to another child. Delete it and add a new one.';
  end if;
  if tg_op = 'UPDATE' and new.class_session_id is distinct from old.class_session_id then
    raise exception 'An entry cannot be moved in or out of a class session.';
  end if;

  -- Who may write is checked first, so the messages below never reveal anything about a child
  -- the caller is not linked to. (RLS checks the row again after this trigger.)
  select * into v_student from public.students where id = new.student_id;
  if not found or not (v_trusted or private.is_parent_of(new.student_id)
                       or private.teaches_student(new.student_id)
                       or private.is_school_admin(v_student.school_id)) then
    raise exception 'You can only log minutes for your own child or class.';
  end if;
  if not v_student.active then
    raise exception '% is no longer on the roster.', v_student.first_name;
  end if;

  select e.* into v_event from public.events e
    join public.classes c on c.event_id = e.id
    where c.id = v_student.class_id;
  v_today := private.school_today(v_student.school_id);

  new.school_id := v_student.school_id;
  if tg_op = 'INSERT' then
    new.logged_by := auth.uid();
  else
    new.logged_by := old.logged_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();

  if new.read_on > v_today then
    raise exception 'You can''t log minutes for a future day.';
  end if;
  if new.read_on < v_event.starts_on or new.read_on > v_event.ends_on then
    raise exception 'That day is outside the read-a-thon (% to %).',
      to_char(v_event.starts_on, 'FMMonth FMDD'), to_char(v_event.ends_on, 'FMMonth FMDD');
  end if;
  if v_today > v_event.ends_on + v_event.edit_grace_days
     and not (v_trusted or private.is_school_admin(v_student.school_id)) then
    raise exception 'The read-a-thon is closed for changes.';
  end if;
  if new.minutes > v_event.daily_cap_minutes then
    raise exception 'One entry can''t be more than % minutes.', v_event.daily_cap_minutes;
  end if;

  -- One writer at a time per child and day, so two entries cannot both slip under the cap. This
  -- relies on READ COMMITTED (the API default): the sum below sees rows committed while waiting.
  perform pg_advisory_xact_lock(4242, hashtext(new.student_id::text || new.read_on::text));
  select coalesce(sum(minutes), 0) into v_day_total from public.reading_logs
    where student_id = new.student_id and read_on = new.read_on
      and (tg_op = 'INSERT' or id <> old.id);
  if v_day_total + new.minutes > v_event.daily_cap_minutes then
    raise exception 'That would put % over % minutes for %.',
      v_student.first_name, v_event.daily_cap_minutes, to_char(new.read_on, 'FMMonth FMDD');
  end if;

  return new;
end $$;

-- Only on the columns people edit, so a cascade (an account deleted, setting logged_by to null)
-- does not run the checks.
create trigger check_log before insert or update of student_id, read_on, minutes, class_session_id
  on public.reading_logs for each row execute function private.check_reading_log();

-- Deleting an entry or a class session follows the same edit window.
create function private.check_edit_window() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event public.events%rowtype;
begin
  -- Trusted server-side callers and admins may always delete; that is how
  -- child data is removed after the event (spec A13). If the event row is already gone (a
  -- cascade from deleting it, which only an admin can do), there is no window to check.
  if private.is_trusted_caller() or private.is_school_admin(old.school_id) then
    return old;
  end if;
  if tg_table_name = 'reading_logs' then
    select e.* into v_event from public.events e
      join public.classes c on c.event_id = e.id
      join public.students s on s.class_id = c.id
      where s.id = old.student_id;
  else
    select e.* into v_event from public.events e
      join public.classes c on c.event_id = e.id
      where c.id = old.class_id;
  end if;
  if found and private.school_today(old.school_id) > v_event.ends_on + v_event.edit_grace_days then
    raise exception 'The read-a-thon is closed for changes.';
  end if;
  return old;
end $$;

create trigger check_edit_window before delete on public.reading_logs
  for each row execute function private.check_edit_window();
create trigger check_edit_window before delete on public.class_sessions
  for each row execute function private.check_edit_window();

-- ---------------------------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------------------------
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.district_admins enable row level security;
alter table public.school_staff enable row level security;
alter table public.events enable row level security;
alter table public.classes enable row level security;
alter table public.class_teachers enable row level security;
alter table public.class_codes enable row level security;
alter table public.students enable row level security;
alter table public.parent_links enable row level security;
alter table public.class_sessions enable row level security;
alter table public.reading_logs enable row level security;

-- Signed-out visitors get nothing. Signed-in users get only what the policies allow, and only
-- the commands each table needs.
revoke all on public.schools, public.profiles, public.district_admins, public.school_staff,
  public.events, public.classes, public.class_teachers, public.class_codes, public.students,
  public.parent_links, public.class_sessions, public.reading_logs from anon, authenticated;

-- Writes name their columns, so a client can never set id, school_id, created_at or logged_by.
grant select, delete on public.schools to authenticated;
grant insert (name, slug, timezone), update (name, slug, timezone) on public.schools to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.district_admins to authenticated;
grant select, delete on public.school_staff to authenticated;
grant insert (school_id, user_id, role) on public.school_staff to authenticated;
grant select, delete on public.events to authenticated;
grant insert (school_id, name, starts_on, ends_on, default_goal_minutes, daily_cap_minutes, edit_grace_days)
  on public.events to authenticated;
grant update (name, starts_on, ends_on, default_goal_minutes, daily_cap_minutes, edit_grace_days)
  on public.events to authenticated;
grant select, delete on public.classes to authenticated;
grant insert (event_id, name, grade), update (event_id, name, grade) on public.classes to authenticated;
grant select, delete on public.class_teachers to authenticated;
grant insert (class_id, user_id) on public.class_teachers to authenticated;
grant select on public.class_codes to authenticated;
grant select, delete on public.students to authenticated;
grant insert (class_id, first_name, last_name, grade, goal_minutes, hide_from_leaderboards, active),
  update (class_id, first_name, last_name, grade, goal_minutes, hide_from_leaderboards, active)
  on public.students to authenticated;
grant select, update (status), delete on public.parent_links to authenticated;
grant select, delete on public.class_sessions to authenticated;
grant select, insert (student_id, read_on, minutes), update (read_on, minutes), delete
  on public.reading_logs to authenticated;

-- schools
create policy schools_select on public.schools for select to authenticated
  using (private.is_school_member(id));
create policy schools_insert on public.schools for insert to authenticated
  with check (private.is_district_admin());
create policy schools_update on public.schools for update to authenticated
  using (private.is_district_admin()) with check (private.is_district_admin());
create policy schools_delete on public.schools for delete to authenticated
  using (private.is_district_admin());

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or private.can_see_profile(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- district_admins: readable by the admin themselves; written only outside the API.
create policy district_admins_select on public.district_admins for select to authenticated
  using (user_id = auth.uid());

-- school_staff: school admins add and remove teachers; only a district admin adds or removes
-- school admins. Nobody adds themselves.
create policy school_staff_select on public.school_staff for select to authenticated
  using (user_id = auth.uid() or private.is_school_admin(school_id));
create policy school_staff_insert on public.school_staff for insert to authenticated
  with check (
    user_id <> auth.uid()
    and (private.is_district_admin() or (role = 'teacher' and private.is_school_admin(school_id))));
create policy school_staff_delete on public.school_staff for delete to authenticated
  using (private.is_district_admin() or (role = 'teacher' and private.is_school_admin(school_id)));

-- events
create policy events_select on public.events for select to authenticated
  using (private.is_school_member(school_id));
create policy events_insert on public.events for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy events_update on public.events for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy events_delete on public.events for delete to authenticated
  using (private.is_school_admin(school_id));

-- classes
create policy classes_select on public.classes for select to authenticated
  using (private.is_school_admin(school_id) or private.teaches_class(id) or private.is_parent_in_class(id));
create policy classes_insert on public.classes for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy classes_update on public.classes for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy classes_delete on public.classes for delete to authenticated
  using (private.is_school_admin(school_id));

-- class_teachers: only someone already on the school's staff as a teacher can be assigned.
create policy class_teachers_select on public.class_teachers for select to authenticated
  using (user_id = auth.uid() or private.is_school_admin(school_id));
create policy class_teachers_insert on public.class_teachers for insert to authenticated
  with check (
    private.is_school_admin(school_id)
    and exists (select 1 from public.school_staff ss
                where ss.school_id = class_teachers.school_id
                  and ss.user_id = class_teachers.user_id and ss.role = 'teacher'));
create policy class_teachers_delete on public.class_teachers for delete to authenticated
  using (private.is_school_admin(school_id));

-- class_codes: staff only, never parents. Codes are only ever generated by the database
-- (regenerate_class_code), so nobody can probe for another school's code by choosing one.
create policy class_codes_select on public.class_codes for select to authenticated
  using (private.is_school_admin(school_id) or private.teaches_class(class_id));

-- students
create policy students_select on public.students for select to authenticated
  using (private.is_school_admin(school_id) or private.teaches_class(class_id) or private.is_parent_of(id));
create policy students_insert on public.students for insert to authenticated
  with check (private.is_school_admin(school_id));
create policy students_update on public.students for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy students_delete on public.students for delete to authenticated
  using (private.is_school_admin(school_id));

-- parent_links: created only by #6's claim function. Status changes by admins only.
create policy parent_links_select on public.parent_links for select to authenticated
  using (user_id = auth.uid() or private.is_school_admin(school_id) or private.teaches_student(student_id));
create policy parent_links_update on public.parent_links for update to authenticated
  using (private.is_school_admin(school_id)) with check (private.is_school_admin(school_id));
create policy parent_links_delete on public.parent_links for delete to authenticated
  using (user_id = auth.uid() or private.is_school_admin(school_id) or private.teaches_student(student_id));

-- class_sessions: created only by log_class_session(); deleting one removes its entries.
create policy class_sessions_select on public.class_sessions for select to authenticated
  using (private.is_school_admin(school_id) or private.teaches_class(class_id));
create policy class_sessions_delete on public.class_sessions for delete to authenticated
  using (private.is_school_admin(school_id) or private.teaches_class(class_id));

-- reading_logs. A direct write can never carry a class_session_id: only log_class_session()
-- creates session entries, so a home entry cannot pose as a teacher session.
create policy reading_logs_select on public.reading_logs for select to authenticated
  using (private.is_school_admin(school_id) or private.teaches_student(student_id) or private.is_parent_of(student_id));
create policy reading_logs_insert on public.reading_logs for insert to authenticated
  with check (
    class_session_id is null
    and (private.is_parent_of(student_id) or private.teaches_student(student_id)
         or private.is_school_admin(school_id)));
create policy reading_logs_update on public.reading_logs for update to authenticated
  using (
    class_session_id is null
    and (private.is_parent_of(student_id) or private.teaches_student(student_id) or private.is_school_admin(school_id)))
  with check (
    class_session_id is null
    and (private.is_parent_of(student_id) or private.teaches_student(student_id) or private.is_school_admin(school_id)));
-- Parents delete their own home entries; a teacher-session entry is removed by its teacher or an
-- admin, so a session's entries always match what the teacher logged.
create policy reading_logs_delete on public.reading_logs for delete to authenticated
  using ((class_session_id is null and private.is_parent_of(student_id))
         or private.teaches_student(student_id) or private.is_school_admin(school_id));

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls (exposed as RPC). Each checks the caller itself.
-- ---------------------------------------------------------------------------------------------

-- Parents set their own child's goal and leaderboard visibility; nothing else on the row.
create function public.set_student_preferences(
  p_student uuid, p_goal_minutes integer, p_hide_from_leaderboards boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.students where id = p_student;
  if v_school is null or not (private.is_parent_of(p_student) or private.is_school_admin(v_school)) then
    raise exception 'You can only change settings for your own child.';
  end if;
  if p_goal_minutes is not null and (p_goal_minutes < 1 or p_goal_minutes > 100000) then
    raise exception 'A goal must be between 1 and 100000 minutes.';
  end if;
  -- goal_minutes is always set: null clears the child's own goal so the event's default applies
  -- (src/domain/goals.ts effectiveGoal). The app sends the current goal when it is not changing.
  update public.students
     set goal_minutes = p_goal_minutes,
         -- null means "leave as is", so saving only a goal never un-hides a child
         hide_from_leaderboards = coalesce(p_hide_from_leaderboards, hide_from_leaderboards)
   where id = p_student;
end $$;

-- A teacher logs one session for the ticked children in their class. All or nothing: if any
-- child would go over the daily cap, nothing is saved and the message names those children.
create function public.log_class_session(
  p_class uuid, p_read_on date, p_minutes integer, p_student_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_cap integer;
  v_ids uuid[];
  v_over text;
  v_session uuid;
begin
  select c.school_id, e.daily_cap_minutes into v_school, v_cap
    from public.classes c join public.events e on e.id = c.event_id
    where c.id = p_class;
  if v_school is null or not (private.teaches_class(p_class) or private.is_school_admin(v_school)) then
    raise exception 'You can only log sessions for your own class.';
  end if;

  select coalesce(array_agg(distinct id), '{}') into v_ids from unnest(p_student_ids) as t(id);
  if cardinality(v_ids) = 0 then
    raise exception 'Pick at least one child.';
  end if;
  if exists (select 1 from unnest(v_ids) as t(id)
             where not exists (select 1 from public.students s
                               where s.id = t.id and s.class_id = p_class and s.active)) then
    raise exception 'Every child must be on this class''s roster.';
  end if;
  if p_read_on is null then
    raise exception 'Pick the day the session happened.';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > v_cap then
    raise exception 'A session must be between 1 and % minutes.', v_cap;
  end if;

  -- Lock each child's day before checking, in a fixed order so two sessions cannot deadlock.
  perform pg_advisory_xact_lock(4242, hashtext(t.id::text || p_read_on::text))
    from unnest(v_ids) as t(id) order by t.id;
  select string_agg(s.first_name, ', ' order by s.first_name) into v_over
    from public.students s
    where s.id = any (v_ids)
      and coalesce((select sum(minutes) from public.reading_logs r
                    where r.student_id = s.id and r.read_on = p_read_on), 0) + p_minutes > v_cap;
  if v_over is not null then
    raise exception 'This session would put % over % minutes for %. Untick them and try again.',
      v_over, v_cap, to_char(p_read_on, 'FMMonth FMDD');
  end if;

  insert into public.class_sessions (class_id, read_on, minutes, logged_by)
    values (p_class, p_read_on, p_minutes, auth.uid())
    returning id into v_session;
  insert into public.reading_logs (student_id, read_on, minutes, class_session_id)
    select t.id, p_read_on, p_minutes, v_session from unnest(v_ids) as t(id);
  return v_session;
end $$;

-- An admin gets a fresh code for a class (for example after one was shared too widely).
create function public.regenerate_class_code(p_class uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_code text;
begin
  select school_id into v_school from public.classes where id = p_class;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Only the school admin can change a class code.';
  end if;
  for attempt in 1..10 loop
    begin
      v_code := private.new_class_code();
      update public.class_codes set code = v_code where class_id = p_class;
      if not found then
        raise exception 'This class has no join code to replace. Please contact support.';
      end if;
      return v_code;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  raise exception 'Could not create a unique class code. Please try again.';
end $$;

revoke all on function public.regenerate_class_code(uuid) from public, anon;
grant execute on function public.regenerate_class_code(uuid) to authenticated;
revoke all on function public.set_student_preferences(uuid, integer, boolean) from public, anon;
revoke all on function public.log_class_session(uuid, date, integer, uuid[]) from public, anon;
grant execute on function public.set_student_preferences(uuid, integer, boolean) to authenticated;
grant execute on function public.log_class_session(uuid, date, integer, uuid[]) to authenticated;
