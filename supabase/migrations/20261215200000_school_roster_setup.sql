-- #13 School and roster setup. Spec: docs/pm/specs/school-roster-setup.md (approved 2026-12-15).
--
-- Adds staff invites (an email waiting to become a teacher or school admin), roster sign-off on
-- the event, and the functions the setup pages call. Every rule that guards data is checked here
-- (CLAUDE.md rule 6); the pages show these functions' messages. Expand only: nothing the deployed
-- app reads is changed or removed.

-- ---------------------------------------------------------------------------------------------
-- Staff invites
-- ---------------------------------------------------------------------------------------------
-- An invite is only a promise of a role. Nothing happens until someone signs in with that email
-- (which proves they read that inbox) and claim_my_invites() turns it into school_staff.
create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  email text not null check (length(email) <= 254 and email ~ '^[a-z0-9._%+''-]+@[a-z0-9.-]+\.[a-z]{2,}$'),
  role text not null check (role in ('admin', 'teacher')),
  class_id uuid,
  display_name text check (display_name is null or (length(display_name) between 1 and 200
                                                    and display_name !~ '^[\s   ﻿]|[\s   ﻿]$')),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '30 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (class_id is null or role = 'teacher'),
  -- A class must be in the invite's school. Deleting the class deletes its invites.
  foreign key (class_id, school_id) references public.classes (id, school_id) on delete cascade
);

-- One open invite per school, email, role and class (a teacher can be invited to two classes).
create unique index staff_invites_open on public.staff_invites (school_id, email, role, class_id)
  nulls not distinct where accepted_at is null;
create index staff_invites_email on public.staff_invites (email) where accepted_at is null;
create index staff_invites_class on public.staff_invites (class_id);
create index staff_invites_school on public.staff_invites (school_id);
create index staff_invites_invited_by on public.staff_invites (invited_by);
create index staff_invites_accepted_by on public.staff_invites (accepted_by);

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from anon, authenticated;
-- Read only. Every write goes through the functions below.
grant select on public.staff_invites to authenticated;
create policy staff_invites_select on public.staff_invites for select to authenticated
  using (private.is_school_admin(school_id));

-- ---------------------------------------------------------------------------------------------
-- Roster sign-off. Not in any column grant, so only approve_roster() changes these.
-- ---------------------------------------------------------------------------------------------
alter table public.events
  add column roster_approved_at timestamptz,
  add column roster_approved_by uuid references auth.users (id) on delete set null;
create index events_roster_approved_by on public.events (roster_approved_by);

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- Names and class names: trimmed, inner runs of spaces made single. "Space" is the same set as
-- the #5 display-name rule (Postgres \s plus no-break, figure and narrow no-break spaces and the
-- byte-order mark Excel puts in CSV files), so a tidied name always passes that rule.
create function private.tidy(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(regexp_replace(coalesce(p, ''), '[\s   ﻿]+', ' ', 'g'), '^ | $', '', 'g'), '')
$$;

-- Emails are stored lower case and trimmed; null when it is not an email address.
create function private.tidy_email(p text) returns text
language sql immutable set search_path = '' as $$
  select case when lower(btrim(coalesce(p, ''))) ~ '^[a-z0-9._%+''-]+@[a-z0-9.-]+\.[a-z]{2,}$'
                   and length(btrim(p)) <= 254
              then lower(btrim(p)) end
$$;

-- The signed-in caller's own email, only once Supabase Auth has confirmed it (a code or link
-- sign-in confirms it). Null otherwise.
create function private.my_confirmed_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;

-- Whether this session itself proved the inbox: signed in with an emailed code or link, or the
-- sign-up confirmation link. A password session never claims a role. This does not stop someone
-- who registered a teacher's address with a password from using a role the owner later claims
-- on that account (the owner confirming through the sign-up email): that stays open until
-- backlog #20 blocks password sign-in. (Supabase Auth's "Confirm email" must also stay on:
-- docs/DEPLOY.md step 5.)
create function private.signed_in_by_email() returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
                 where a ->> 'method' in ('otp', 'magiclink', 'email/signup'))
$$;

-- Whether the account with this email already holds the role at the school (and teaches the
-- class, when one is given). Used so imports do not re-invite people already on staff. Not
-- granted to anyone: it reads auth.users, so only the security definer functions below call it.
create function private.holds_role(p_school uuid, p_email text, p_role text, p_class uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.school_staff s on s.user_id = u.id
     where lower(u.email) = p_email and s.school_id = p_school and s.role = p_role
       and (p_class is null or exists (select 1 from public.class_teachers ct
                                       where ct.class_id = p_class and ct.user_id = u.id)))
$$;
revoke all on function private.holds_role(uuid, text, text, uuid) from public, anon, authenticated;

revoke all on function private.tidy(text), private.tidy_email(text), private.my_confirmed_email(),
  private.signed_in_by_email() from public;
grant execute on function private.tidy(text), private.tidy_email(text), private.my_confirmed_email(),
  private.signed_in_by_email() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------------------------

-- Who may give a role: only a district admin makes school admins; a school admin (or district
-- admin) makes teachers. The same rule as the school_staff policies in the #4 migration.
create function private.can_grant(p_school uuid, p_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_role
           when 'admin' then private.is_district_admin()
           when 'teacher' then private.is_school_admin(p_school)
           else false end
$$;
revoke all on function private.can_grant(uuid, text) from public;
grant execute on function private.can_grant(uuid, text) to authenticated;

-- Invite one person. Inviting the same email to the same role and class again renews it.
create function public.invite_staff(
  p_school uuid, p_email text, p_role text, p_class uuid default null, p_display_name text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := private.tidy_email(p_email);
  v_name text := private.tidy(p_display_name);
  v_id uuid;
begin
  if p_role is null or p_role not in ('admin', 'teacher') then
    raise exception 'Choose teacher or school admin.';
  end if;
  -- Permission first, so someone without it learns nothing about which schools exist.
  if not private.can_grant(p_school, p_role) then
    if p_role = 'admin' then
      raise exception 'Only the district admin can invite a school admin.';
    end if;
    raise exception 'Only a school admin can invite teachers.';
  end if;
  if p_school is null or not exists (select 1 from public.schools where id = p_school) then
    raise exception 'That school does not exist.';
  end if;
  if v_email is null then
    raise exception 'That does not look like an email address.';
  end if;
  if v_email = private.my_confirmed_email() then
    raise exception 'You cannot invite yourself.';
  end if;
  if p_class is not null then
    if p_role <> 'teacher' then
      raise exception 'Only teachers are invited to a class.';
    end if;
    if not exists (select 1 from public.classes where id = p_class and school_id = p_school) then
      raise exception 'That class is not in this school.';
    end if;
  end if;
  if v_name is not null and length(v_name) > 200 then
    raise exception 'A name can be at most 200 characters.';
  end if;
  if private.holds_role(p_school, v_email, p_role, p_class) then
    raise exception 'That person already has this role here.';
  end if;

  insert into public.staff_invites (school_id, email, role, class_id, display_name, invited_by)
    values (p_school, v_email, p_role, p_class, v_name, auth.uid())
  on conflict (school_id, email, role, class_id) where accepted_at is null
    do update set expires_at = now() + interval '30 days',
                  invited_by = excluded.invited_by,
                  display_name = coalesce(excluded.display_name, public.staff_invites.display_name)
  returning id into v_id;
  return v_id;
end $$;

-- Withdraw an invite nobody has used yet.
create function public.cancel_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.staff_invites;
begin
  select * into v from public.staff_invites where id = p_invite;
  if not found or not private.can_grant(v.school_id, v.role) then
    raise exception 'That invite was not found.';
  end if;
  if v.accepted_at is not null then
    raise exception 'That invite has already been used. Remove the person from staff instead.';
  end if;
  delete from public.staff_invites where id = p_invite;
end $$;

-- Called by the app whenever someone is signed in. Turns every open invite for the caller's
-- confirmed email into a role, but only when this session was signed in through that inbox
-- (private.signed_in_by_email), and only invites whose sender can still give that role there,
-- so invites from a removed admin die with their access. Safe to call any number of times;
-- returns how many it used.
create function public.claim_my_invites() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text := private.my_confirmed_email();
  v_count integer := 0;
  r public.staff_invites;
begin
  if v_uid is null or v_email is null or not private.signed_in_by_email() then
    return 0;
  end if;
  for r in select i.* from public.staff_invites i
           where i.email = v_email and i.accepted_at is null and i.expires_at > now()
             and (exists (select 1 from public.district_admins d where d.user_id = i.invited_by)
                  or (i.role = 'teacher'
                      and exists (select 1 from public.school_staff s
                                  where s.user_id = i.invited_by and s.school_id = i.school_id
                                    and s.role = 'admin')))
           order by i.created_at
           for update
  loop
    insert into public.school_staff (school_id, user_id, role)
      values (r.school_id, v_uid, r.role) on conflict do nothing;
    if r.class_id is not null then
      insert into public.class_teachers (class_id, user_id)
        values (r.class_id, v_uid) on conflict do nothing;
    end if;
    if r.display_name is not null then
      update public.profiles set display_name = r.display_name
        where id = v_uid and display_name = '';
    end if;
    update public.staff_invites set accepted_at = now(), accepted_by = v_uid where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Removing someone from staff, or from a class, also withdraws their open invites for it, so the
-- next claim cannot quietly give the access back.
create function private.drop_invites_on_staff_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.staff_invites i
   using auth.users u
   where u.id = old.user_id and i.email = lower(u.email) and i.accepted_at is null
     and i.school_id = old.school_id and i.role = old.role;
  -- Their class assignments go too, so a later invite starts with no classes.
  if old.role = 'teacher' then
    delete from public.class_teachers where school_id = old.school_id and user_id = old.user_id;
  end if;
  return old;
end $$;

create function private.drop_invites_on_class_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.staff_invites i
   using auth.users u
   where u.id = old.user_id and i.email = lower(u.email) and i.accepted_at is null
     and i.class_id = old.class_id;
  return old;
end $$;

create trigger drop_invites after delete on public.school_staff
  for each row execute function private.drop_invites_on_staff_removal();
create trigger drop_invites after delete on public.class_teachers
  for each row execute function private.drop_invites_on_class_removal();
revoke all on function private.drop_invites_on_staff_removal(), private.drop_invites_on_class_removal()
  from public;

-- ---------------------------------------------------------------------------------------------
-- Roster sign-off
-- ---------------------------------------------------------------------------------------------
create function public.approve_roster(p_event uuid, p_approved boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.events where id = p_event;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Only the school admin can sign off the roster.';
  end if;
  if p_approved is null then
    raise exception 'Choose approve or reopen.';
  end if;
  if p_approved and not exists (
      select 1 from public.students s join public.classes c on c.id = s.class_id
      where c.event_id = p_event and s.active) then
    raise exception 'Add students before signing off the roster.';
  end if;
  update public.events
     set roster_approved_at = case when p_approved then now() end,
         roster_approved_by = case when p_approved then auth.uid() end
   where id = p_event;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Roster import
-- ---------------------------------------------------------------------------------------------
-- The page parses the file and sends only these fields per row (src/domain/roster.ts):
--   {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 0..5,
--    "class_name": "Ms. Rivera", "teacher_email": "optional"}
-- "row" is the line in the file, so messages point at it. Without one, a row is numbered by its
-- place in the list plus one (line 1 being the header).
-- Every rule is checked again here. With any problem nothing is written. A dry run reports what
-- would happen and writes nothing, so the preview the admin sees is this function's own verdict.
-- Re-importing adds and updates but never deletes: active students missing from the file are
-- listed in not_in_file for the admin to decide about.
create function public.import_roster(p_event uuid, p_rows jsonb, p_dry_run boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_me text := private.my_confirmed_email();
  v_problems jsonb;
  v_result jsonb;
  v_n integer;
begin
  select school_id into v_school from public.events where id = p_event for update;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Only the school admin can import a roster.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'The roster could not be read. Please choose the file again.';
  end if;
  v_n := jsonb_array_length(p_rows);
  if v_n = 0 then
    raise exception 'The file has no students in it.';
  end if;
  if v_n > 2000 then
    raise exception 'A roster can have at most 2,000 rows. This one has %.', v_n;
  end if;

  drop table if exists pg_temp.roster_in;
  create temp table roster_in on commit drop as
  select coalesce(case when r ->> 'row' ~ '^[0-9]{1,6}$' then (r ->> 'row')::int end, o::int + 1) as row_no,
         jsonb_typeof(r) = 'object' as is_object,
         private.tidy(r ->> 'first_name') as first_name,
         private.tidy(r ->> 'last_name') as last_name,
         case when r ->> 'grade' ~ '^[0-5]$' then (r ->> 'grade')::smallint end as grade,
         private.tidy(r ->> 'class_name') as class_name,
         private.tidy(r ->> 'teacher_email') as teacher_email_raw,
         private.tidy_email(r ->> 'teacher_email') as teacher_email
    from jsonb_array_elements(p_rows) with ordinality as t(r, o);

  -- Existing classes and students of this event, by lower-cased name.
  drop table if exists pg_temp.roster_classes;
  create temp table roster_classes on commit drop as
  select id, name, lower(private.tidy(name)) as key from public.classes where event_id = p_event;

  drop table if exists pg_temp.roster_students;
  create temp table roster_students on commit drop as
  select s.id, s.first_name, s.last_name, s.grade, s.active, c.name as class_name,
         lower(private.tidy(c.name)) as class_key, lower(private.tidy(s.first_name)) as f,
         lower(private.tidy(s.last_name)) as l
    from public.students s join public.classes c on c.id = s.class_id
   where c.event_id = p_event;

  -- Problems, one message per row (the first that applies).
  select jsonb_agg(jsonb_build_object('row', row_no, 'message', message) order by row_no)
    into v_problems
    from (
      select i.row_no,
             case
               when not i.is_object then 'Row ' || i.row_no || ' could not be read.'
               when i.first_name is null then 'Row ' || i.row_no || ' has no first name.'
               when i.last_name is null then 'Row ' || i.row_no || ' has no last name.'
               when length(i.first_name) > 100 or length(i.last_name) > 100
                 then 'Row ' || i.row_no || ': a name can be at most 100 characters.'
               when i.grade is null then 'Row ' || i.row_no || ': the grade must be K, 1, 2, 3, 4 or 5.'
               when i.class_name is null then 'Row ' || i.row_no || ' has no class or teacher.'
               when length(i.class_name) > 200
                 then 'Row ' || i.row_no || ': a class name can be at most 200 characters.'
               when i.teacher_email_raw is not null and i.teacher_email is null
                 then 'Row ' || i.row_no || ': the teacher email does not look like an email address.'
               when i.teacher_email is not null and i.teacher_email = v_me
                 then 'Row ' || i.row_no || ': that teacher email is your own. You cannot invite yourself.'
               when (select count(*) from pg_temp.roster_classes rc where rc.key = lower(i.class_name)) > 1
                 then 'Row ' || i.row_no || ': more than one class is called ' || i.class_name
                      || '. Rename one of them first.'
               when exists (select 1 from pg_temp.roster_in j
                            where j.row_no <> i.row_no and lower(j.class_name) = lower(i.class_name)
                              and lower(j.first_name) = lower(i.first_name)
                              and lower(j.last_name) = lower(i.last_name))
                 then 'Row ' || i.row_no || ': ' || i.first_name || ' ' || i.last_name
                      || ' is listed more than once in ' || i.class_name || '.'
               -- Already in a different class of this event, and not also listed there in this
               -- file: most likely a move, which is done on the student so minutes stay with them.
               when not exists (select 1 from pg_temp.roster_students s
                                where s.class_key = lower(i.class_name)
                                  and s.f = lower(i.first_name) and s.l = lower(i.last_name))
                and exists (select 1 from pg_temp.roster_students s
                            where s.f = lower(i.first_name) and s.l = lower(i.last_name)
                              and not exists (select 1 from pg_temp.roster_in j
                                              where lower(j.class_name) = s.class_key
                                                and lower(j.first_name) = s.f
                                                and lower(j.last_name) = s.l))
                 then 'Row ' || i.row_no || ': ' || i.first_name || ' ' || i.last_name
                      || ' is already in another class. Move them on the class page, or fix the file.'
             end as message
        from pg_temp.roster_in i
    ) p
   where message is not null;

  if v_problems is not null then
    return jsonb_build_object('ok', false, 'dry_run', p_dry_run, 'problems', v_problems);
  end if;

  -- Teacher emails make invites only for classes this import creates. A class that already
  -- exists gets its teachers on the staff page, so re-importing an old file can never quietly
  -- re-invite a teacher the admin has since removed.
  drop table if exists pg_temp.roster_invites;
  create temp table roster_invites on commit drop as
  select distinct lower(i.class_name) as key, i.teacher_email as email
    from pg_temp.roster_in i
   where i.teacher_email is not null
     and not exists (select 1 from pg_temp.roster_classes rc where rc.key = lower(i.class_name));

  -- New classes: first spelling seen; grade is the most common grade, ties to the lower grade.
  drop table if exists pg_temp.roster_new_classes;
  create temp table roster_new_classes on commit drop as
  select k.key,
         (select i.class_name from pg_temp.roster_in i where lower(i.class_name) = k.key
           order by i.row_no limit 1) as name,
         (select i.grade from pg_temp.roster_in i where lower(i.class_name) = k.key
           group by i.grade order by count(*) desc, i.grade limit 1) as grade
    from (select distinct lower(class_name) as key from pg_temp.roster_in) k
   where not exists (select 1 from pg_temp.roster_classes rc where rc.key = k.key);

  v_result := jsonb_build_object(
    'ok', true,
    'dry_run', p_dry_run,
    'problems', '[]'::jsonb,
    'classes_created', coalesce((select jsonb_agg(name order by name) from pg_temp.roster_new_classes), '[]'),
    'students_added', (select count(*) from pg_temp.roster_in i
                       where not exists (select 1 from pg_temp.roster_students s
                                         where s.class_key = lower(i.class_name)
                                           and s.f = lower(i.first_name) and s.l = lower(i.last_name))),
    'students_unchanged', (select count(*) from pg_temp.roster_in i join pg_temp.roster_students s
                             on s.class_key = lower(i.class_name) and s.f = lower(i.first_name)
                            and s.l = lower(i.last_name)
                           where s.active and s.grade = i.grade),
    'grade_changes', (select count(*) from pg_temp.roster_in i join pg_temp.roster_students s
                        on s.class_key = lower(i.class_name) and s.f = lower(i.first_name)
                       and s.l = lower(i.last_name)
                      where s.grade <> i.grade),
    'reactivated', (select count(*) from pg_temp.roster_in i join pg_temp.roster_students s
                      on s.class_key = lower(i.class_name) and s.f = lower(i.first_name)
                     and s.l = lower(i.last_name)
                    where not s.active),
    'not_in_file', coalesce((select jsonb_agg(jsonb_build_object('student_id', s.id,
                                'first_name', s.first_name, 'last_name', s.last_name,
                                'class_name', s.class_name) order by s.class_name, s.last_name, s.first_name)
                             from pg_temp.roster_students s
                             where s.active and not exists (
                               select 1 from pg_temp.roster_in i
                               where lower(i.class_name) = s.class_key
                                 and lower(i.first_name) = s.f and lower(i.last_name) = s.l)), '[]'),
    'invites', (select count(*) from pg_temp.roster_invites),
    'invite_emails', coalesce((select jsonb_agg(distinct email) from pg_temp.roster_invites), '[]'),
    -- Teacher emails for classes that already exist: not invited; add them on the staff page.
    'teacher_emails_skipped', coalesce((
      select jsonb_agg(distinct jsonb_build_object('class_name', rc.name, 'email', i.teacher_email))
        from pg_temp.roster_in i join pg_temp.roster_classes rc on rc.key = lower(i.class_name)
       where i.teacher_email is not null), '[]'));

  if p_dry_run is distinct from false then
    return v_result;
  end if;

  insert into public.classes (event_id, name, grade)
    select p_event, name, grade from pg_temp.roster_new_classes;
  drop table if exists pg_temp.roster_classes_now;
  create temp table roster_classes_now on commit drop as
  select id, lower(private.tidy(name)) as key from public.classes where event_id = p_event;

  insert into public.students (class_id, first_name, last_name, grade)
    select c.id, i.first_name, i.last_name, i.grade
      from pg_temp.roster_in i join pg_temp.roster_classes_now c on c.key = lower(i.class_name)
     where not exists (select 1 from pg_temp.roster_students s
                       where s.class_key = lower(i.class_name)
                         and s.f = lower(i.first_name) and s.l = lower(i.last_name));

  update public.students st
     set grade = i.grade, active = true
    from pg_temp.roster_in i join pg_temp.roster_students s
      on s.class_key = lower(i.class_name) and s.f = lower(i.first_name) and s.l = lower(i.last_name)
   where st.id = s.id and (s.grade <> i.grade or not s.active);

  insert into public.staff_invites (school_id, email, role, class_id, invited_by)
    select v_school, ri.email, 'teacher', c.id, auth.uid()
      from pg_temp.roster_invites ri join pg_temp.roster_classes_now c on c.key = ri.key
  on conflict (school_id, email, role, class_id) where accepted_at is null do nothing;

  return v_result;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Staff CSV: many teacher invites at once (A20). Classes are looked up in the given event.
-- "invites" counts the invites made or renewed and "emails" lists them, so the preview shows
-- exactly who would be invited (and an old file's leavers stand out).
--   {"row": 2, "email": "...", "class_name": "optional", "display_name": "optional"}
-- ---------------------------------------------------------------------------------------------
create function public.import_staff_invites(p_event uuid, p_rows jsonb, p_dry_run boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_me text := private.my_confirmed_email();
  v_problems jsonb;
  v_n integer;
  v_count integer;
  v_emails jsonb;
begin
  select school_id into v_school from public.events where id = p_event;
  if v_school is null or not private.is_school_admin(v_school) then
    raise exception 'Only a school admin can invite teachers.';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'The staff list could not be read. Please choose the file again.';
  end if;
  v_n := jsonb_array_length(p_rows);
  if v_n = 0 then
    raise exception 'The file has no one in it.';
  end if;
  if v_n > 500 then
    raise exception 'A staff list can have at most 500 rows. This one has %.', v_n;
  end if;

  drop table if exists pg_temp.staff_in;
  create temp table staff_in on commit drop as
  select coalesce(case when r ->> 'row' ~ '^[0-9]{1,6}$' then (r ->> 'row')::int end, o::int + 1) as row_no,
         jsonb_typeof(r) = 'object' as is_object,
         private.tidy(r ->> 'email') as email_raw,
         private.tidy_email(r ->> 'email') as email,
         private.tidy(r ->> 'class_name') as class_name,
         private.tidy(r ->> 'display_name') as display_name,
         (select array_agg(c.id) from public.classes c
           where c.event_id = p_event
             and lower(private.tidy(c.name)) = lower(private.tidy(r ->> 'class_name'))) as class_ids
    from jsonb_array_elements(p_rows) with ordinality as t(r, o);

  select jsonb_agg(jsonb_build_object('row', row_no, 'message', message) order by row_no)
    into v_problems
    from (
      select row_no,
             case
               when not is_object then 'Row ' || row_no || ' could not be read.'
               when email_raw is null then 'Row ' || row_no || ' has no email.'
               when email is null then 'Row ' || row_no || ': ' || email_raw || ' does not look like an email address.'
               when email = v_me then 'Row ' || row_no || ' is your own email. You cannot invite yourself.'
               when display_name is not null and length(display_name) > 200
                 then 'Row ' || row_no || ': a name can be at most 200 characters.'
               when class_name is not null and class_ids is null
                 then 'Row ' || row_no || ': there is no class called ' || class_name
                      || '. Import the roster first, or fix the name.'
               when cardinality(class_ids) > 1
                 then 'Row ' || row_no || ': more than one class is called ' || class_name
                      || '. Rename one of them first.'
             end as message
        from pg_temp.staff_in
    ) p
   where message is not null;

  if v_problems is not null then
    return jsonb_build_object('ok', false, 'dry_run', p_dry_run, 'problems', v_problems);
  end if;

  -- One invite per person and class (the first row's name wins), skipping anyone who already
  -- teaches that class (or is already a teacher here, for a row without a class).
  drop table if exists pg_temp.staff_new;
  create temp table staff_new on commit drop as
  select * from (
    select distinct on (email, class_ids[1]) email, class_ids[1] as class_id, display_name
      from pg_temp.staff_in
     order by email, class_ids[1], row_no) d
   where not private.holds_role(v_school, d.email, 'teacher', d.class_id);
  select count(*) into v_count from pg_temp.staff_new;
  select coalesce(jsonb_agg(distinct email), '[]') into v_emails from pg_temp.staff_new;

  if p_dry_run is distinct from false then
    return jsonb_build_object('ok', true, 'dry_run', true, 'problems', '[]'::jsonb, 'invites', v_count,
                              'emails', v_emails);
  end if;

  insert into public.staff_invites (school_id, email, role, class_id, display_name, invited_by)
    select v_school, email, 'teacher', class_id, display_name, auth.uid() from pg_temp.staff_new
  on conflict (school_id, email, role, class_id) where accepted_at is null
    do update set expires_at = now() + interval '30 days',
                  invited_by = excluded.invited_by,
                  display_name = coalesce(excluded.display_name, public.staff_invites.display_name);

  return jsonb_build_object('ok', true, 'dry_run', false, 'problems', '[]'::jsonb, 'invites', v_count,
                            'emails', v_emails);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Who can call what. Each function checks the caller itself; signed-out users get none.
-- ---------------------------------------------------------------------------------------------
revoke all on function public.invite_staff(uuid, text, text, uuid, text) from public, anon;
revoke all on function public.cancel_invite(uuid) from public, anon;
revoke all on function public.claim_my_invites() from public, anon;
revoke all on function public.approve_roster(uuid, boolean) from public, anon;
revoke all on function public.import_roster(uuid, jsonb, boolean) from public, anon;
revoke all on function public.import_staff_invites(uuid, jsonb, boolean) from public, anon;
grant execute on function public.invite_staff(uuid, text, text, uuid, text) to authenticated;
grant execute on function public.cancel_invite(uuid) to authenticated;
grant execute on function public.claim_my_invites() to authenticated;
grant execute on function public.approve_roster(uuid, boolean) to authenticated;
grant execute on function public.import_roster(uuid, jsonb, boolean) to authenticated;
grant execute on function public.import_staff_invites(uuid, jsonb, boolean) to authenticated;
