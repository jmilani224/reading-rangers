-- #22: limit failed class-code tries per class code too, not only per account.
-- claim_child's limit (5 failed tries per 15 minutes, A29) is per account, so someone holding a
-- code who makes new email accounts gets fresh guesses at the names in the class. Each try now
-- records the class and code it was for (nothing that was typed: the code is the class's own),
-- and a code stops after 30 failed tries in an hour from any accounts (assumption: a class of
-- about 25 families with a few typos each stays well under it).
-- Trade-off: someone holding a code can pause it for its class for an hour (two email accounts
-- are enough). Families can wait it out, or the school admin makes a new code ("Make a new code"
-- on the class page), which starts fresh; a griefer who is a parent in the class gets the new
-- code too, so the lasting answer is teacher approval (backlog #16).
-- Not covered: a removed adult linking again from a new account (A33); that waits on the custody
-- question in backlog #16.
-- Expand only: new nullable columns; claim_child keeps its signature, grants and answers.

alter table public.link_attempts
  add column class_id uuid,
  add column school_id uuid,
  add column code text,
  add constraint link_attempts_class_fk foreign key (class_id, school_id)
    references public.classes (id, school_id) on delete cascade,
  add constraint link_attempts_class_complete
    check ((class_id is null) = (school_id is null) and (class_id is null) = (code is null));
create index link_attempts_class_time on public.link_attempts (class_id, attempted_at)
  where class_id is not null;

create or replace function public.claim_child(p_code text, p_first_name text, p_last_name text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_max_failures constant integer := 5;            -- A29
  c_window constant interval := interval '15 minutes';
  c_class_max_failures constant integer := 30;     -- #22: any accounts, one class code
  c_class_window constant interval := interval '1 hour';
  c_max_adults constant integer := 4;              -- A30
  c_max_children constant integer := 8;
  c_not_found constant text :=
    'We couldn''t find that child. Check the class code and spell their name as the school has it.';
  v_uid uuid := auth.uid();
  v_class public.classes;
  v_code text;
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
    v_code := private.code_key(left(p_code, 20));
    select * into v_event from public.events where id = v_class.event_id;
    select * into v_school from public.schools where id = v_class.school_id;
  end if;

  -- A32: codes work from roster sign-off until the edit window closes.
  if v_class.id is null or v_event.roster_approved_at is null
     or private.school_today(v_school.id) > v_event.ends_on + v_event.edit_grace_days
     or v_first = '' or v_last = ''
     or length(p_first_name) > 100 or length(p_last_name) > 100 then
    insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
      values (v_uid, false, v_class.id, v_class.school_id, v_code);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;

  -- #22: the per-account limit above resets with every new email account, so a class code also
  -- stops after 30 failed tries in an hour from any accounts. Counted per code, so a school
  -- admin's new code for the class starts fresh. One claim per class at a time, so parallel
  -- accounts cannot slip past the count. Checked after the A32 window check (an expired or
  -- unsigned code still looks unknown) but before any name is compared, and not recorded as a
  -- try, so the answer never depends on the name and a paused code reopens an hour after the
  -- failures that paused it. The cleanup skips rows another claim has locked, so it never waits
  -- on them (waiting could deadlock with that claim's own per-account cleanup).
  perform pg_advisory_xact_lock(hashtextextended('claim_child_class:' || v_class.id::text, 0));
  delete from public.link_attempts where id in (
    select id from public.link_attempts
     where class_id = v_class.id and attempted_at < now() - interval '1 day'
       for update skip locked);
  if (select count(*) from public.link_attempts
       where class_id = v_class.id and code = v_code and not succeeded
         and attempted_at > now() - c_class_window) >= c_class_max_failures then
    return jsonb_build_object('ok', false, 'message',
      'This class code has had too many wrong tries. Wait an hour, or ask your child''s teacher.');
  end if;

  select array_agg(s.id) into v_matches from public.students s
   where s.class_id = v_class.id and s.active
     and private.name_key(s.first_name) = v_first and private.name_key(s.last_name) = v_last;

  if v_matches is null then
    insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
      values (v_uid, false, v_class.id, v_class.school_id, v_code);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;
  -- The branches below run only after a name matched, so each counts as a try: otherwise they
  -- would confirm a name over and over without the teacher ever seeing a link.
  if cardinality(v_matches) > 1 then
    insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
      values (v_uid, false, v_class.id, v_class.school_id, v_code);
    return jsonb_build_object('ok', false, 'message',
      'Two children in this class have that name. Ask the teacher to link you.');
  end if;

  select * into v_student from public.students where id = v_matches[1];
  select status into v_status from public.parent_links
   where user_id = v_uid and student_id = v_student.id;

  -- A33: a link staff removed stays removed; it looks like any other wrong answer.
  if v_status = 'removed' then
    insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
      values (v_uid, false, v_class.id, v_class.school_id, v_code);
    return jsonb_build_object('ok', false, 'message', c_not_found);
  end if;

  if v_status is distinct from 'active' then
    if (select count(*) from public.parent_links
         where student_id = v_student.id and status = 'active') >= c_max_adults then
      insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
        values (v_uid, false, v_class.id, v_class.school_id, v_code);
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

  insert into public.link_attempts (user_id, succeeded, class_id, school_id, code)
    values (v_uid, true, v_class.id, v_class.school_id, v_code);
  return jsonb_build_object('ok', true, 'student_id', v_student.id,
    'first_name', v_student.first_name, 'last_name', v_student.last_name,
    'class_name', v_class.name, 'school_name', v_school.name);
end $$;
