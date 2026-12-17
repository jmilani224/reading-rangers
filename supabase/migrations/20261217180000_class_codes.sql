-- Class codes link parents to their children (#6, docs/pm/specs/class-codes.md).
-- Expand only, apart from narrowing the parent_links DELETE policy (A33), which no page uses yet.
--
-- A parent types a class code and their child's first and last name; claim_child() checks them
-- and makes an active link. Every wrong answer gets the same message (A28), failed tries are
-- limited (A29), and a link removed by staff stays removed (A33).

create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------------------------
-- parent_links: a 'removed' status, so staff removal blocks that adult from claiming again.
-- private.is_parent_of() and the other helpers count 'active' links only, so a removed link
-- gives no access.
-- ---------------------------------------------------------------------------------------------
alter table public.parent_links drop constraint parent_links_status_check;
alter table public.parent_links
  add constraint parent_links_status_check check (status in ('active', 'pending', 'removed'));

-- A parent deletes only their own link, and not one staff removed (that would undo A33). A school
-- admin may delete any link in their school, including a removed one to let that adult back.
-- Teachers remove links through remove_parent_link(), which keeps the block.
drop policy parent_links_delete on public.parent_links;
create policy parent_links_delete on public.parent_links for delete to authenticated
  using ((user_id = auth.uid() and status <> 'removed') or private.is_school_admin(school_id));

create index parent_links_user_status on public.parent_links (user_id, status);

-- ---------------------------------------------------------------------------------------------
-- link_attempts: one row per claim try, for the try limit. Holds nothing that was typed.
-- No grants: only claim_child() (security definer) reads and writes it.
-- ---------------------------------------------------------------------------------------------
create table public.link_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null
);
create index link_attempts_user_time on public.link_attempts (user_id, attempted_at);
alter table public.link_attempts enable row level security;
revoke all on public.link_attempts from anon, authenticated;
revoke all on sequence public.link_attempts_id_seq from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Matching (A27). Names match ignoring case, accents, spaces and punctuation, so
-- "mary-kate o'brien" finds "Mary Kate OBrien". Letters from any alphabet are kept.
-- ---------------------------------------------------------------------------------------------
create function private.name_key(p text) returns text
language sql stable set search_path = '' as $$
  select regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary,
                                                  coalesce(p, ''))), '[^[:alnum:]]', '', 'g')
$$;

-- Upper case, spaces and dashes dropped: " abc-234 " becomes "ABC234".
create function private.code_key(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
$$;

revoke all on function private.name_key(text), private.code_key(text) from public;

-- ---------------------------------------------------------------------------------------------
-- claim_child: the one way a parent link is made.
-- Returns {"ok": true, student_id, first_name, last_name, class_name, school_name} or
-- {"ok": false, "message": ...}. Failures that count toward the try limit are returned, not
-- raised, so the try is recorded (a raise would roll the record back). Problems with the caller's
-- own account (not signed in by email, no name) are raised and do not count.
-- ---------------------------------------------------------------------------------------------
create function public.claim_child(p_code text, p_first_name text, p_last_name text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_max_failures constant integer := 5;            -- A29
  c_window constant interval := interval '15 minutes';
  c_max_adults constant integer := 4;              -- A30
  c_max_children constant integer := 8;
  c_not_found constant text :=
    'We couldn''t find that child. Check the class code and spell their name as the school has it.';
  v_uid uuid := auth.uid();
  v_class public.classes;
  v_event public.events;
  v_school public.schools;
  -- Names longer than any student's (100) cannot match; cut them before the work of matching.
  v_first text := private.name_key(left(p_first_name, 101));
  v_last text := private.name_key(left(p_last_name, 101));
  v_matches uuid[];
  v_student public.students;
  v_status text;
begin
  if v_uid is null or not private.signed_in_by_email() then
    raise exception 'Sign in with the code or link we email you, then try again.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and display_name <> '') then
    raise exception 'Add your name first. Your child''s teacher sees it next to your child.'
      using errcode = '22023';
  end if;

  -- One claim at a time per adult, so parallel tries cannot slip past the count.
  perform pg_advisory_xact_lock(hashtextextended('claim_child:' || v_uid::text, 0));

  delete from public.link_attempts where user_id = v_uid and attempted_at < now() - interval '1 day';
  if (select count(*) from public.link_attempts
       where user_id = v_uid and not succeeded and attempted_at > now() - c_window) >= c_max_failures then
    return jsonb_build_object('ok', false, 'message',
      'Too many tries. Wait 15 minutes, or ask your child''s teacher.');
  end if;

  -- A30, before any lookup, so the answer never depends on whether the name is in the class.
  if (select count(*) from public.parent_links
       where user_id = v_uid and status = 'active') >= c_max_children then
    return jsonb_build_object('ok', false, 'message',
      'Your account already has 8 children linked. Unlink one first, or ask the teacher.');
  end if;

  -- The class, from the code alone; the school always comes from it (rule 4).
  select cl.* into v_class from public.class_codes cc join public.classes cl on cl.id = cc.class_id
   where cc.code = private.code_key(left(p_code, 20));
  if found then
    select * into v_event from public.events where id = v_class.event_id;
    select * into v_school from public.schools where id = v_class.school_id;
  end if;

  -- A32: codes work from roster sign-off until the edit window closes.
  if v_class.id is null or v_event.roster_approved_at is null
     or private.school_today(v_school.id) > v_event.ends_on + v_event.edit_grace_days
     or v_first = '' or v_last = ''
     or length(p_first_name) > 100 or length(p_last_name) > 100 then
    insert into public.link_attempts (user_id, succeeded) values (v_uid, false);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;

  select array_agg(s.id) into v_matches from public.students s
   where s.class_id = v_class.id and s.active
     and private.name_key(s.first_name) = v_first and private.name_key(s.last_name) = v_last;

  if v_matches is null then
    insert into public.link_attempts (user_id, succeeded) values (v_uid, false);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;
  -- The branches below run only after a name matched, so each counts as a try: otherwise they
  -- would confirm a name over and over without the teacher ever seeing a link.
  if cardinality(v_matches) > 1 then
    insert into public.link_attempts (user_id, succeeded) values (v_uid, false);
    return jsonb_build_object('ok', false, 'message',
      'Two children in this class have that name. Ask the teacher to link you.');
  end if;

  select * into v_student from public.students where id = v_matches[1];
  select status into v_status from public.parent_links
   where user_id = v_uid and student_id = v_student.id;

  -- A33: a link staff removed stays removed; it looks like any other wrong answer.
  if v_status = 'removed' then
    insert into public.link_attempts (user_id, succeeded) values (v_uid, false);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;

  if v_status is distinct from 'active' then
    if (select count(*) from public.parent_links
         where student_id = v_student.id and status = 'active') >= c_max_adults then
      insert into public.link_attempts (user_id, succeeded) values (v_uid, false);
      return jsonb_build_object('ok', false, 'message',
        'This child already has 4 adults linked. Ask the teacher.');
    end if;
  end if;

  if v_status is null then
    insert into public.parent_links (user_id, student_id, status)
      values (v_uid, v_student.id, 'active');
  elsif v_status = 'pending' then
    update public.parent_links set status = 'active'
     where user_id = v_uid and student_id = v_student.id;
  end if;

  insert into public.link_attempts (user_id, succeeded) values (v_uid, true);
  return jsonb_build_object('ok', true, 'student_id', v_student.id,
    'first_name', v_student.first_name, 'last_name', v_student.last_name,
    'class_name', v_class.name, 'school_name', v_school.name);
end $$;

-- ---------------------------------------------------------------------------------------------
-- remove_parent_link: a teacher of the child's class or a school admin removes an adult (A33).
-- ---------------------------------------------------------------------------------------------
create function public.remove_parent_link(p_student uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.students where id = p_student;
  if v_school is null
     or not (private.teaches_student(p_student) or private.is_school_admin(v_school)) then
    raise exception 'Only the child''s teacher or a school admin can remove a family link.'
      using errcode = '42501';
  end if;
  update public.parent_links set status = 'removed'
   where student_id = p_student and user_id = p_user and status <> 'removed';
  if not found then
    raise exception 'That family link was not found. Refresh the page.' using errcode = 'P0002';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------
-- my_children: the caller's linked children, with a count of the other adults (A34), never who.
-- ---------------------------------------------------------------------------------------------
create function public.my_children()
returns table (student_id uuid, first_name text, last_name text, grade smallint,
               class_name text, school_name text, other_adults integer, linked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.first_name, s.last_name, s.grade, cl.name, sc.name,
         (select count(*)::integer from public.parent_links o
           where o.student_id = s.id and o.status = 'active' and o.user_id <> pl.user_id),
         pl.created_at
    from public.parent_links pl
    join public.students s on s.id = pl.student_id
    join public.classes cl on cl.id = s.class_id
    join public.schools sc on sc.id = s.school_id
   where pl.user_id = auth.uid() and pl.status = 'active'
   order by s.first_name, s.last_name
$$;

-- ---------------------------------------------------------------------------------------------
-- class_parent_links: for the class's teacher or a school admin, each active link in the class
-- with the adult's display name (A12). Never emails.
-- ---------------------------------------------------------------------------------------------
create function public.class_parent_links(p_class uuid)
returns table (student_id uuid, user_id uuid, display_name text, linked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.classes where id = p_class;
  if v_school is null or not (private.teaches_class(p_class) or private.is_school_admin(v_school)) then
    raise exception 'Only this class''s teacher or a school admin can see its family links.'
      using errcode = '42501';
  end if;
  return query
    select pl.student_id, pl.user_id, p.display_name, pl.created_at
      from public.parent_links pl
      join public.students s on s.id = pl.student_id
      join public.profiles p on p.id = pl.user_id
     where s.class_id = p_class and pl.status = 'active'
     order by pl.created_at;
end $$;

revoke all on function public.claim_child(text, text, text), public.remove_parent_link(uuid, uuid),
  public.my_children(), public.class_parent_links(uuid) from public, anon;
grant execute on function public.claim_child(text, text, text), public.remove_parent_link(uuid, uuid),
  public.my_children(), public.class_parent_links(uuid) to authenticated;
