-- Logging minutes, goals and progress (#7). Run with `supabase test db` (pgTAP).
-- Fixture: school A in Pacific/Kiritimati (UTC+14, so its "today" is usually a day ahead of UTC)
-- with an open event (classes A1, A2) and five more events at the date boundaries (A3-A7); school
-- B with one class. Teachers TA1 (A1) and TA2 (A2), admins AA (A) and AB (B). Parents: P1 (K1, K2,
-- and K5 who has left), P2 (co-parent of K1), P3 (removed from K1), P4 (one child per boundary
-- event), PB (school B).
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

-- ------------------------------------------------------------------ fixture (as postgres)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007a1', 'admin-a@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007b1', 'admin-b@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007c1', 'teacher-a1@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007c2', 'teacher-a2@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f1', 'p1@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f2', 'p2@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f3', 'p3@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f4', 'p4@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f5', 'pb@rl.test', now()),
  ('00000000-0000-0000-0000-0000000007f6', 'pending@rl.test', now());

insert into public.schools (id, name, slug, timezone) values
  ('10000000-0000-0000-0000-0000000007aa', 'Reading A', 'reading-a', 'Pacific/Kiritimati'),
  ('10000000-0000-0000-0000-0000000007bb', 'Reading B', 'reading-b', 'America/Chicago');
insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000007aa', '00000000-0000-0000-0000-0000000007a1', 'admin'),
  ('10000000-0000-0000-0000-0000000007bb', '00000000-0000-0000-0000-0000000007b1', 'admin'),
  ('10000000-0000-0000-0000-0000000007aa', '00000000-0000-0000-0000-0000000007c1', 'teacher'),
  ('10000000-0000-0000-0000-0000000007aa', '00000000-0000-0000-0000-0000000007c2', 'teacher');

-- Every date is relative to today in school A's time zone.
insert into public.events (id, school_id, name, starts_on, ends_on, roster_approved_at)
select v.id::uuid, '10000000-0000-0000-0000-0000000007aa', v.name, t.today + v.s, t.today + v.e, now()
  from (select private.school_today('10000000-0000-0000-0000-0000000007aa') as today) t,
       (values ('20000000-0000-0000-0000-0000000007a1', 'Open', -5, 5),
               ('20000000-0000-0000-0000-0000000007a2', 'Starts tomorrow', 1, 10),
               ('20000000-0000-0000-0000-0000000007a3', 'Ended yesterday', -10, -1),
               ('20000000-0000-0000-0000-0000000007a4', 'Window closed', -20, -8),
               ('20000000-0000-0000-0000-0000000007a5', 'Last day of window', -20, -7),
               ('20000000-0000-0000-0000-0000000007a6', 'One day, today', 0, 0)) as v(id, name, s, e);
insert into public.events (id, school_id, name, starts_on, ends_on, roster_approved_at) values
  ('20000000-0000-0000-0000-0000000007b1', '10000000-0000-0000-0000-0000000007bb', 'B',
   current_date - 10, current_date + 30, now());

insert into public.classes (id, event_id, name, grade) values
  ('30000000-0000-0000-0000-0000000007a1', '20000000-0000-0000-0000-0000000007a1', 'Ms. Rivera', 2),
  ('30000000-0000-0000-0000-0000000007a2', '20000000-0000-0000-0000-0000000007a1', 'Mr. Chen', 3),
  ('30000000-0000-0000-0000-0000000007a3', '20000000-0000-0000-0000-0000000007a2', 'Future', 2),
  ('30000000-0000-0000-0000-0000000007a4', '20000000-0000-0000-0000-0000000007a3', 'Ended', 2),
  ('30000000-0000-0000-0000-0000000007a5', '20000000-0000-0000-0000-0000000007a4', 'Closed', 2),
  ('30000000-0000-0000-0000-0000000007a6', '20000000-0000-0000-0000-0000000007a5', 'Last day', 2),
  ('30000000-0000-0000-0000-0000000007a7', '20000000-0000-0000-0000-0000000007a6', 'One day', 2),
  ('30000000-0000-0000-0000-0000000007b1', '20000000-0000-0000-0000-0000000007b1', 'B class', 2);
insert into public.class_teachers (class_id, user_id) values
  ('30000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000007c1'),
  ('30000000-0000-0000-0000-0000000007a2', '00000000-0000-0000-0000-0000000007c2');

insert into public.students (id, class_id, first_name, last_name, grade, goal_minutes, active) values
  ('40000000-0000-0000-0000-0000000007a1', '30000000-0000-0000-0000-0000000007a1', 'Ava', 'Ames', 2, null, true),
  ('40000000-0000-0000-0000-0000000007a2', '30000000-0000-0000-0000-0000000007a1', 'Ben', 'Ames', 2, 900, true),
  ('40000000-0000-0000-0000-0000000007a3', '30000000-0000-0000-0000-0000000007a1', 'Cal', 'Cole', 2, null, true),
  ('40000000-0000-0000-0000-0000000007a5', '30000000-0000-0000-0000-0000000007a1', 'Dee', 'Ames', 2, null, false),
  ('40000000-0000-0000-0000-0000000007a4', '30000000-0000-0000-0000-0000000007a2', 'Eve', 'Fox', 3, null, true),
  ('40000000-0000-0000-0000-0000000007a6', '30000000-0000-0000-0000-0000000007a3', 'Fay', 'Gray', 2, null, true),
  ('40000000-0000-0000-0000-0000000007a7', '30000000-0000-0000-0000-0000000007a4', 'Gus', 'Gray', 2, null, true),
  ('40000000-0000-0000-0000-0000000007a8', '30000000-0000-0000-0000-0000000007a5', 'Hal', 'Gray', 2, null, true),
  ('40000000-0000-0000-0000-0000000007a9', '30000000-0000-0000-0000-0000000007a6', 'Ida', 'Gray', 2, null, true),
  ('40000000-0000-0000-0000-0000000007b0', '30000000-0000-0000-0000-0000000007a7', 'Jo', 'Gray', 2, null, true),
  ('40000000-0000-0000-0000-0000000007b1', '30000000-0000-0000-0000-0000000007b1', 'Kit', 'Hill', 2, null, true);

insert into public.parent_links (user_id, student_id, status) values
  ('00000000-0000-0000-0000-0000000007f1', '40000000-0000-0000-0000-0000000007a1', 'active'),
  ('00000000-0000-0000-0000-0000000007f1', '40000000-0000-0000-0000-0000000007a2', 'active'),
  ('00000000-0000-0000-0000-0000000007f1', '40000000-0000-0000-0000-0000000007a5', 'active'),
  ('00000000-0000-0000-0000-0000000007f2', '40000000-0000-0000-0000-0000000007a1', 'active'),
  ('00000000-0000-0000-0000-0000000007f3', '40000000-0000-0000-0000-0000000007a1', 'removed'),
  ('00000000-0000-0000-0000-0000000007f6', '40000000-0000-0000-0000-0000000007a1', 'pending'),
  ('00000000-0000-0000-0000-0000000007f4', '40000000-0000-0000-0000-0000000007a6', 'active'),
  ('00000000-0000-0000-0000-0000000007f4', '40000000-0000-0000-0000-0000000007a7', 'active'),
  ('00000000-0000-0000-0000-0000000007f4', '40000000-0000-0000-0000-0000000007a8', 'active'),
  ('00000000-0000-0000-0000-0000000007f4', '40000000-0000-0000-0000-0000000007a9', 'active'),
  ('00000000-0000-0000-0000-0000000007f4', '40000000-0000-0000-0000-0000000007b0', 'active'),
  ('00000000-0000-0000-0000-0000000007f5', '40000000-0000-0000-0000-0000000007b1', 'active');

-- Ava: 20 today and 30 yesterday at home, plus a 15-minute class session today (65; 35 today).
-- Ben: 10 yesterday.
insert into public.reading_logs (id, student_id, read_on, minutes)
select v.id::uuid, v.student::uuid, private.school_today('10000000-0000-0000-0000-0000000007aa') + v.d, v.m
  from (values ('50000000-0000-0000-0000-0000000007a1', '40000000-0000-0000-0000-0000000007a1', 0, 20),
               ('50000000-0000-0000-0000-0000000007a2', '40000000-0000-0000-0000-0000000007a1', -1, 30),
               ('50000000-0000-0000-0000-0000000007a3', '40000000-0000-0000-0000-0000000007a2', -1, 10))
       as v(id, student, d, m);
insert into public.class_sessions (id, class_id, read_on, minutes) values
  ('60000000-0000-0000-0000-0000000007a1', '30000000-0000-0000-0000-0000000007a1',
   private.school_today('10000000-0000-0000-0000-0000000007aa'), 15);
insert into public.reading_logs (id, student_id, read_on, minutes, class_session_id) values
  ('50000000-0000-0000-0000-0000000007a4', '40000000-0000-0000-0000-0000000007a1',
   private.school_today('10000000-0000-0000-0000-0000000007aa'), 15, '60000000-0000-0000-0000-0000000007a1');

-- ------------------------------------------------------------------ grants
select is(has_function_privilege('anon', 'public.my_reading()', 'execute'), false,
  'signed-out users cannot call my_reading');
select is(has_function_privilege('anon', 'public.class_reading(uuid)', 'execute'), false,
  'signed-out users cannot call class_reading');

-- ------------------------------------------------------------------ P1: own children only
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f1"}';
select results_eq($$select student_id from public.my_reading()$$,
  $$values ('40000000-0000-0000-0000-0000000007a1'::uuid), ('40000000-0000-0000-0000-0000000007a2'::uuid)$$,
  'a parent gets their linked children, by first name, and not a child who has left');
select is((select minutes_read from public.my_reading() where first_name = 'Ava'), 65,
  'the total counts home and class session entries');
select is((select minutes_today from public.my_reading() where first_name = 'Ava'), 35,
  'today counts only today''s entries');
select is((select today from public.my_reading() where first_name = 'Ava'),
  (now() at time zone 'Pacific/Kiritimati')::date, 'today is today in the school''s time zone');
select is((select goal_minutes from public.my_reading() where first_name = 'Ava'), 600,
  'no own goal: the event default');
select is((select goal_is_default from public.my_reading() where first_name = 'Ava'), true,
  'and it says the goal is the default');
select is((select goal_minutes from public.my_reading() where first_name = 'Ben'), 900, 'an own goal');
select is((select goal_is_default from public.my_reading() where first_name = 'Ben'), false,
  'an own goal is not the default');
select is((select can_log and can_edit from public.my_reading() where first_name = 'Ava'), true,
  'an open event can be logged and edited');
select is((select edit_until from public.my_reading() where first_name = 'Ava'),
  private.school_today('10000000-0000-0000-0000-0000000007aa') + 5 + 7, 'edits close 7 days after the end');
select is((select event_name || ' ' || daily_cap_minutes from public.my_reading() where first_name = 'Ava'),
  'Open 300', 'the event name and daily cap come back');

-- ------------------------------------------------------------------ P1 logs two children at once
select throws_ok($$insert into public.reading_logs (student_id, read_on, minutes) values
    ('40000000-0000-0000-0000-0000000007a2', private.school_today('10000000-0000-0000-0000-0000000007aa'), 10),
    ('40000000-0000-0000-0000-0000000007a1', private.school_today('10000000-0000-0000-0000-0000000007aa'), 270)$$,
  null, 'That would put Ava over 300 minutes for ' ||
    to_char(private.school_today('10000000-0000-0000-0000-0000000007aa'), 'FMMonth FMDD') || '.',
  'a two-child log where one child goes over the cap names that child');
select is((select minutes_today from public.my_reading() where first_name = 'Ben'), 0,
  'and nothing was saved for the other child');
select throws_like($$insert into public.reading_logs (student_id, read_on, minutes) values
    ('40000000-0000-0000-0000-0000000007a2', private.school_today('10000000-0000-0000-0000-0000000007aa'), 200),
    ('40000000-0000-0000-0000-0000000007a2', private.school_today('10000000-0000-0000-0000-0000000007aa'), 200)$$,
  'That would put Ben over 300 minutes%', 'two rows for one child in one insert count together toward the cap');
select lives_ok($$insert into public.reading_logs (student_id, read_on, minutes) values
    ('40000000-0000-0000-0000-0000000007a2', private.school_today('10000000-0000-0000-0000-0000000007aa'), 10),
    ('40000000-0000-0000-0000-0000000007a1', private.school_today('10000000-0000-0000-0000-0000000007aa'), 10)$$,
  'a two-child log within the cap works');
select is((select sum(minutes_today)::int from public.my_reading()), 55, 'both entries were saved');
select is((select count(*)::int from public.reading_logs
            where logged_by = '00000000-0000-0000-0000-0000000007f1'), 2,
  'the new entries are marked as logged by the parent');

-- ------------------------------------------------------------------ P2: the co-parent
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f2"}';
select results_eq($$select student_id from public.my_reading()$$,
  $$values ('40000000-0000-0000-0000-0000000007a1'::uuid)$$, 'a co-parent gets the shared child only');
select is((select count(*)::int from public.reading_logs
            where student_id = '40000000-0000-0000-0000-0000000007a1'), 4,
  'a co-parent sees every entry for the shared child');
select lives_ok($$update public.reading_logs set minutes = 25 where id = '50000000-0000-0000-0000-0000000007a1'$$,
  'a co-parent can fix the other adult''s home entry');
select is((select minutes from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a1'), 25,
  'and the fix is saved');
delete from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a4';
select is((select count(*)::int from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a4'), 1,
  'a parent cannot delete a class session entry');
select lives_ok($$delete from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a2'$$,
  'a co-parent can delete the other adult''s home entry');
select is((select count(*)::int from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a2'), 0,
  'and it is gone');

-- ------------------------------------------------------------------ others get nothing of P1's
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f3"}';
select is((select count(*)::int from public.my_reading()), 0, 'a removed adult gets no rows');
select is((select count(*)::int from public.reading_logs), 0, 'a removed adult cannot read entries');
update public.reading_logs set minutes = 1 where id = '50000000-0000-0000-0000-0000000007a1';
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f6"}';
select is((select count(*)::int from public.my_reading()), 0, 'a pending link gets no rows');
select is((select count(*)::int from public.reading_logs), 0, 'a pending link cannot read entries');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f5"}';
select results_eq($$select student_id from public.my_reading()$$,
  $$values ('40000000-0000-0000-0000-0000000007b1'::uuid)$$, 'a school B parent gets only their child');
select is((select count(*)::int from public.reading_logs where school_id = '10000000-0000-0000-0000-0000000007aa'), 0,
  'a school B parent cannot read school A entries');
delete from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a1';

-- ------------------------------------------------------------------ the teacher sees totals, not entries (A45)
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007c1"}';
select is((select count(*)::int from public.my_reading()), 0, 'a teacher with no children gets no rows');
select is((select count(*)::int from public.reading_logs where class_session_id is null), 0,
  'a teacher cannot read a family''s home entries or who logged them');
select is((select count(*)::int from public.reading_logs where class_session_id is not null), 1,
  'a teacher can read their class session entries');
update public.reading_logs set minutes = 1 where id = '50000000-0000-0000-0000-0000000007a1';
select throws_ok($$insert into public.reading_logs (student_id, read_on, minutes) values
    ('40000000-0000-0000-0000-0000000007a3', private.school_today('10000000-0000-0000-0000-0000000007aa'), 10)$$,
  '42501', null, 'a teacher cannot add a home entry directly');
reset role;
select is((select minutes from public.reading_logs where id = '50000000-0000-0000-0000-0000000007a1'), 25,
  'nobody outside the family changed the entry (removed adult, school B parent, teacher)');
set local role authenticated;

-- ------------------------------------------------------------------ P4: the date boundaries
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f4"}';
select results_eq($$select first_name, can_log, can_edit from public.my_reading()$$,
  $$values ('Fay', false, true), ('Gus', false, true), ('Hal', false, false),
           ('Ida', false, true), ('Jo', true, true)$$,
  'before the start: no logging; after the end: edits until the window closes; a one-day event today: both');
select is((select count(*)::int from public.my_reading() where log_until is null), 2,
  'nothing can be logged before the start or after the window closes');
select results_eq($$select first_name, log_from - starts_on, log_until - ends_on from public.my_reading() where log_until is not null$$,
  $$values ('Gus', 0, 0), ('Ida', 0, 0), ('Jo', 0, 0)$$,
  'after the end, the event''s days stay loggable until the window closes; today is the last day');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000007a8', null, true)$$,
  'hiding a child from leaderboards is never locked by the window');
select throws_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000007a8', 500, null)$$,
  null, 'The read-a-thon is closed for changes.', 'a parent cannot change the goal after the window closes');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000007a9', 500, null)$$,
  'a parent can change the goal on the window''s last day');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000007a6', 500, null)$$,
  'a parent can change the goal before the event starts');
select is((select goal_minutes from public.my_reading() where first_name = 'Fay'), 500, 'and it is saved');

-- ------------------------------------------------------------------ class_reading
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007c1"}';
select results_eq($$select student_id, minutes_read, goal_minutes
                      from public.class_reading('30000000-0000-0000-0000-0000000007a1')$$,
  $$values ('40000000-0000-0000-0000-0000000007a1'::uuid, 50, 600),
           ('40000000-0000-0000-0000-0000000007a2'::uuid, 20, 900),
           ('40000000-0000-0000-0000-0000000007a3'::uuid, 0, 600)$$,
  'the teacher gets each active student''s total and goal, by last name');
select throws_ok($$select * from public.class_reading('30000000-0000-0000-0000-0000000007a2')$$, '42501', null,
  'a teacher cannot see another class');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007c2"}';
select throws_ok($$select * from public.class_reading('30000000-0000-0000-0000-0000000007a1')$$, '42501', null,
  'the other class''s teacher cannot see it either');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007f1"}';
select throws_ok($$select * from public.class_reading('30000000-0000-0000-0000-0000000007a1')$$, '42501', null,
  'a parent in the class cannot see the class');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007b1"}';
select throws_ok($$select * from public.class_reading('30000000-0000-0000-0000-0000000007a1')$$, '42501', null,
  'another school''s admin cannot see the class');
select throws_ok($$select * from public.class_reading('30000000-0000-0000-0000-0000000007ff')$$, '42501', null,
  'a class that does not exist gets the same error');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000007a1"}';
select is((select count(*)::int from public.class_reading('30000000-0000-0000-0000-0000000007a1')), 3,
  'the school admin can see the class');
select lives_ok($$select public.set_student_preferences('40000000-0000-0000-0000-0000000007a8', 500, null)$$,
  'the school admin can change a goal after the window closes');
reset role;

select * from finish();
rollback;
