-- RLS isolation tests for the #4 data model. Run with `supabase test db` (pgTAP).
-- Fixture: two schools (A, B), two classes in A (A1, A2), one class in B (B1), a teacher per
-- class, an admin per school, and parents P1 (child Ada in A1), P2 (Grace in A2), PB (Katherine
-- in B1). Each block acts as one user by setting the JWT claims, then checks what they can do.
-- School A is in Pacific/Kiritimati (UTC+14), so "today" there is often a different date from
-- UTC; every A date below is relative to A's local today.
begin;
create extension if not exists pgtap with schema extensions;
select plan(85);

-- ------------------------------------------------------------------ fixture (as postgres)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin-a@test'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@test'),
  ('00000000-0000-0000-0000-0000000000c1', 'teacher-a1@test'),
  ('00000000-0000-0000-0000-0000000000c2', 'teacher-a2@test'),
  ('00000000-0000-0000-0000-0000000000c3', 'teacher-b1@test'),
  ('00000000-0000-0000-0000-0000000000d1', 'parent-1@test'),
  ('00000000-0000-0000-0000-0000000000d2', 'parent-2@test'),
  ('00000000-0000-0000-0000-0000000000d3', 'parent-b@test'),
  ('00000000-0000-0000-0000-0000000000e1', 'stranger@test');

insert into public.schools (id, name, slug, timezone) values
  ('10000000-0000-0000-0000-00000000000a', 'School A', 'school-a', 'Pacific/Kiritimati'),
  ('10000000-0000-0000-0000-00000000000b', 'School B', 'school-b', 'UTC');

insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'admin'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'teacher'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c2', 'teacher'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c3', 'teacher');

-- Event A is running (started 10 days ago in A's time zone); event B ended 30 days ago and its
-- 7-day edit window is closed.
insert into public.events (id, school_id, name, starts_on, ends_on) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'A 2027',
   (now() at time zone 'Pacific/Kiritimati')::date - 10, (now() at time zone 'Pacific/Kiritimati')::date + 10),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'B 2027',
   (now() at time zone 'UTC')::date - 60, (now() at time zone 'UTC')::date - 30);

-- school_id is left out on purpose: the database fills it from the parent row.
insert into public.classes (id, event_id, name, grade) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000a', 'A1', 1),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000a', 'A2', 2),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-00000000000b', 'B1', 1);

insert into public.class_teachers (class_id, user_id) values
  ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1'),
  ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c2'),
  ('30000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c3');

insert into public.students (id, class_id, first_name, last_name, grade) values
  ('40000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', 'Ada', 'Lovelace', 1),
  ('40000000-0000-0000-0000-0000000000a3', '30000000-0000-0000-0000-0000000000a1', 'Alan', 'Turing', 1),
  ('40000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a2', 'Grace', 'Hopper', 2),
  ('40000000-0000-0000-0000-0000000000b1', '30000000-0000-0000-0000-0000000000b1', 'Katherine', 'Johnson', 1);

insert into public.parent_links (user_id, student_id) values
  ('00000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000d2', '40000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000d3', '40000000-0000-0000-0000-0000000000b1');

-- A closed-event entry for Katherine, written as a trusted server-side caller (no JWT).
insert into public.reading_logs (id, student_id, read_on, minutes) values
  ('50000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-0000000000b1',
   (now() at time zone 'UTC')::date - 40, 25);

select is((select school_id from public.students where id = '40000000-0000-0000-0000-0000000000b1'),
  '10000000-0000-0000-0000-00000000000b'::uuid, 'school_id is filled from the parent row');
select is((select count(*)::int from public.class_codes), 3, 'every class gets a join code');
select is((select count(*)::int from public.profiles), 9, 'every account gets a profile');
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'every table in public has RLS enabled');
select is(private.school_today('10000000-0000-0000-0000-00000000000a'),
  (now() at time zone 'Pacific/Kiritimati')::date, 'today is worked out in the school''s time zone');
select throws_like($$insert into public.schools (name, slug, timezone) values ('X', 'x', 'America/Chicgo')$$,
  '%not a time zone name%', 'a misspelt time zone is refused');
select is(has_function_privilege('anon', 'public.log_class_session(uuid,date,integer,uuid[])', 'execute'),
  false, 'signed-out users cannot call log_class_session');
select is(has_function_privilege('anon', 'public.set_student_preferences(uuid,integer,boolean)', 'execute'),
  false, 'signed-out users cannot call set_student_preferences');
select is(has_function_privilege('anon', 'public.regenerate_class_code(uuid)', 'execute'),
  false, 'signed-out users cannot call regenerate_class_code');

-- ------------------------------------------------------------------ signed out
set local role anon;
select throws_ok('select 1 from public.schools', '42501', null, 'signed-out: schools');
select throws_ok('select 1 from public.profiles', '42501', null, 'signed-out: profiles');
select throws_ok('select 1 from public.district_admins', '42501', null, 'signed-out: district_admins');
select throws_ok('select 1 from public.school_staff', '42501', null, 'signed-out: school_staff');
select throws_ok('select 1 from public.events', '42501', null, 'signed-out: events');
select throws_ok('select 1 from public.classes', '42501', null, 'signed-out: classes');
select throws_ok('select 1 from public.class_teachers', '42501', null, 'signed-out: class_teachers');
select throws_ok('select 1 from public.class_codes', '42501', null, 'signed-out: class_codes');
select throws_ok('select 1 from public.students', '42501', null, 'signed-out: students');
select throws_ok('select 1 from public.parent_links', '42501', null, 'signed-out: parent_links');
select throws_ok('select 1 from public.class_sessions', '42501', null, 'signed-out: class_sessions');
select throws_ok('select 1 from public.reading_logs', '42501', null, 'signed-out: reading_logs');
reset role;

-- ------------------------------------------------------------------ parent 1 (child Ada in A1)
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1"}';

select results_eq('select first_name from public.students order by 1', $$values ('Ada'::text)$$,
  'a parent sees only their own child');
select is((select count(*)::int from public.class_codes), 0, 'a parent cannot read class codes');
select results_eq('select name from public.classes', $$values ('A1'::text)$$,
  'a parent sees only their child''s class');
select results_eq('select name from public.schools', $$values ('School A'::text)$$,
  'a parent sees only their child''s school');

select lives_ok($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date, 30)$$,
  'a parent logs minutes for their own child on the school''s today');
select is((select logged_by from public.reading_logs where student_id = '40000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000d1'::uuid, 'logged_by comes from the session, not the client');
select throws_ok($$insert into public.reading_logs (student_id, read_on, minutes, created_at)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date, 5, '2000-01-01')$$,
  '42501', null, 'a client cannot set created_at');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a2', (now() at time zone 'Pacific/Kiritimati')::date, 30)$$,
  '%only log minutes for your own child%', 'a parent cannot log for another family''s child');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a3', (now() at time zone 'Pacific/Kiritimati')::date, 30)$$,
  '%only log minutes for your own child%', 'a parent cannot log for a classmate');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date + 1, 30)$$,
  '%future day%', 'minutes cannot be logged for a future day in the school''s time zone');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date - 11, 30)$$,
  '%outside the read-a-thon%', 'minutes cannot be logged before the event starts');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date, 0)$$,
  'Enter at least 1 minute.', 'zero minutes gets a plain message');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date, 301)$$,
  '%can''t be more than 300%', 'one entry cannot exceed the daily cap');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date, 271)$$,
  '%over 300 minutes%', 'entries for one day cannot add up past the cap');
select lives_ok($$update public.reading_logs set minutes = 300
  where student_id = '40000000-0000-0000-0000-0000000000a1'$$,
  'an edit leaves the entry''s own old minutes out of the day''s total');
select throws_ok($$insert into public.reading_logs (student_id, read_on, minutes, class_session_id)
  values ('40000000-0000-0000-0000-0000000000a1', (now() at time zone 'Pacific/Kiritimati')::date - 1, 30, gen_random_uuid())$$,
  '42501', null, 'a direct insert cannot claim to be a class session');
select throws_ok($$update public.reading_logs set student_id = '40000000-0000-0000-0000-0000000000a2'$$,
  '42501', null, 'an entry cannot be moved to another child (no column privilege)');
select throws_ok($$insert into public.parent_links (user_id, student_id)
  values ('00000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000a3')$$,
  '42501', null, 'a parent cannot link themselves to a child directly');
select throws_ok($$insert into public.school_staff (school_id, user_id, role)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', 'admin')$$,
  '42501', null, 'a parent cannot make themselves staff');
select throws_ok($$insert into public.district_admins (user_id) values ('00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'a parent cannot make themselves a district admin');
update public.students set first_name = 'X';
select is((select first_name from public.students), 'Ada', 'a parent cannot edit the roster row');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000000a1', 900, true)$$,
  'a parent sets their child''s goal and hides them from leaderboards');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000000a1', 500, null)$$,
  'a parent saves only a new goal');
select is((select hide_from_leaderboards from public.students), true,
  'saving only a goal leaves the child hidden');
select throws_like($$select public.set_student_preferences('40000000-0000-0000-0000-0000000000a2', 900, true)$$,
  '%your own child%', 'a parent cannot change another child''s settings');
reset role;

-- ------------------------------------------------------------------ parent 2: cannot see parent 1's data
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d2"}';
select is((select count(*)::int from public.reading_logs), 0, 'a parent cannot see another family''s minutes');
select is((select count(*)::int from public.profiles where id <> auth.uid()), 0,
  'a parent cannot see other adults'' profiles');
delete from public.reading_logs;
reset role;
select is((select count(*)::int from public.reading_logs where student_id = '40000000-0000-0000-0000-0000000000a1'), 1,
  'a parent cannot delete another family''s minutes');

-- ------------------------------------------------------------------ teacher A1
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1"}';
select results_eq('select first_name from public.students order by 1',
  $$values ('Ada'::text), ('Alan'::text)$$, 'a teacher sees only their own class');
select is((select count(*)::int from public.students where school_id = '10000000-0000-0000-0000-00000000000b'), 0,
  'a teacher sees nothing of another school');
select is((select count(*)::int from public.class_codes), 1, 'a teacher sees only their own class code');
select is((select count(*)::int from public.reading_logs), 0,
  'a teacher does not see a family''s home entries (#7, A45; totals come from class_reading)');
select is((select count(*)::int from public.parent_links), 1, 'a teacher sees which adults are linked in their class');
select throws_like($$select public.regenerate_class_code('30000000-0000-0000-0000-0000000000a1')$$,
  '%Only the school admin%', 'a teacher cannot change a class code');
select throws_like($$select public.log_class_session('30000000-0000-0000-0000-0000000000a2',
  (now() at time zone 'Pacific/Kiritimati')::date, 20, array['40000000-0000-0000-0000-0000000000a2']::uuid[])$$,
  '%your own class%', 'a teacher cannot log a session for another class');
select throws_like($$select public.log_class_session('30000000-0000-0000-0000-0000000000a1',
  (now() at time zone 'Pacific/Kiritimati')::date, 20,
  array['40000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a2']::uuid[])$$,
  '%roster%', 'a session with a child from another class is refused');
select throws_like($$select public.log_class_session('30000000-0000-0000-0000-0000000000a1',
  (now() at time zone 'Pacific/Kiritimati')::date, 20,
  array['40000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a3']::uuid[])$$,
  '%Ada over 300%', 'a session that would put one child over the cap is refused and names the child');
select is((select count(*)::int from public.class_sessions), 0, 'a refused session saves nothing');
select lives_ok($$select public.log_class_session('30000000-0000-0000-0000-0000000000a1',
  (now() at time zone 'Pacific/Kiritimati')::date - 1, 20,
  array['40000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a3']::uuid[])$$,
  'a teacher logs a session for their class');
select is((select count(*)::int from public.reading_logs where class_session_id is not null), 2,
  'a session adds one entry per ticked child');
select throws_ok($$insert into public.school_staff (school_id, user_id, role)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000e1', 'teacher')$$,
  '42501', null, 'a teacher cannot add staff');
reset role;

-- ------------------------------------------------------------------ parent 1 cannot remove a session entry
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d1"}';
delete from public.reading_logs where class_session_id is not null;
reset role;
select is((select count(*)::int from public.reading_logs where class_session_id is not null), 2,
  'a parent cannot delete a teacher''s session entry');

-- ------------------------------------------------------------------ admin A
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1"}';
select is((select count(*)::int from public.students), 3, 'a school admin sees every child in their school');
select is((select count(*)::int from public.students where school_id = '10000000-0000-0000-0000-00000000000b'), 0,
  'a school admin sees nothing from another school');
select throws_ok($$update public.class_codes set code = 'AAAAAA'$$, '42501', null,
  'nobody can choose a class code (no probing for other schools'' codes)');
select lives_ok($$select public.regenerate_class_code('30000000-0000-0000-0000-0000000000a1')$$,
  'a school admin gets a fresh class code');
select throws_ok($$insert into public.district_admins (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'a school admin cannot make themselves a district admin');
select throws_ok($$insert into public.school_staff (school_id, user_id, role)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000e1', 'admin')$$,
  '42501', null, 'a school admin cannot create another admin');
select lives_ok($$insert into public.school_staff (school_id, user_id, role)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000e1', 'teacher')$$,
  'a school admin adds a teacher');
select throws_ok($$insert into public.students (class_id, first_name, last_name, grade)
  values ('30000000-0000-0000-0000-0000000000b1', 'Eve', 'Intruder', 1)$$,
  '42501', null, 'a school admin cannot add a child to another school''s class');
-- Remove teacher C1 from staff: their class assignment stops counting at once.
delete from public.school_staff where user_id = '00000000-0000-0000-0000-0000000000c1';
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1"}';
select is((select count(*)::int from public.students) + (select count(*)::int from public.class_codes)
  + (select count(*)::int from public.reading_logs) + (select count(*)::int from public.parent_links), 0,
  'a teacher removed from staff sees nothing of their old class');
select throws_like($$select public.log_class_session('30000000-0000-0000-0000-0000000000a1',
  (now() at time zone 'Pacific/Kiritimati')::date - 2, 10, array['40000000-0000-0000-0000-0000000000a1']::uuid[])$$,
  '%your own class%', 'a teacher removed from staff cannot log sessions');
reset role;

-- ------------------------------------------------------------------ parent B: event closed
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000d3"}';
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes)
  values ('40000000-0000-0000-0000-0000000000b1', (now() at time zone 'UTC')::date - 40, 30)$$,
  '%closed for changes%', 'nothing can be logged after the edit window closes');
select throws_like($$update public.reading_logs set minutes = 5 where id = '50000000-0000-0000-0000-0000000000b1'$$,
  '%closed for changes%', 'nothing can be edited after the edit window closes');
select throws_like($$delete from public.reading_logs where id = '50000000-0000-0000-0000-0000000000b1'$$,
  '%closed for changes%', 'nothing can be deleted after the edit window closes');
reset role;

-- ------------------------------------------------------------------ trusted server-side work
select lives_ok($$delete from auth.users where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'an account that logged minutes can be deleted');
select is((select logged_by from public.reading_logs
           where student_id = '40000000-0000-0000-0000-0000000000a1' and class_session_id is null),
  null::uuid, 'its entries stay, with logged_by cleared');

set local request.jwt.claims = '';
select is(private.is_trusted_caller(), true, 'the SQL editor (no user, no API role) is trusted');

-- ------------------------------------------------------------------ an API request without a user id
set local role authenticated;
set local request.jwt.claims = '{}';
select is(private.is_trusted_caller(), false,
  'a request as authenticated is never trusted, even without a user id');
reset role;

-- ------------------------------------------------------------------ a class that lost its code
delete from public.class_codes where class_id = '30000000-0000-0000-0000-0000000000a2';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1"}';
select throws_like($$select public.regenerate_class_code('30000000-0000-0000-0000-0000000000a2')$$,
  '%no join code to replace%', 'regenerating a missing class code fails loudly');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000000a2', 700, null)$$,
  'an admin can set a child''s goal');
select results_eq($$select goal_minutes from public.students where id = '40000000-0000-0000-0000-0000000000a2'$$,
  $$values (700)$$, 'the goal is stored');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000000a2', null, null)$$,
  'an admin can clear a child''s goal back to the event default');
select results_eq($$select goal_minutes from public.students where id = '40000000-0000-0000-0000-0000000000a2'$$,
  $$values (null::int)$$, 'a cleared goal is stored as null, so the event default applies');
reset role;

select * from finish();
rollback;
