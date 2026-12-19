-- Per-class try limit (#22): a class code stops after 30 failed tries in an hour from any
-- accounts, so new email accounts do not get fresh guesses at a class's names. Run with
-- `supabase test db` (pgTAP).
-- Fixture: one school with a signed-off event, class C1 (code ABC234, student Mary Kate O'Brien)
-- and class C2 (code DEF567, student Ava Stone); admin AA; parents P1-P9, all named.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- ------------------------------------------------------------------ fixture (as postgres)
insert into auth.users (id, email, email_confirmed_at)
select ('00000000-0000-0000-0000-0000000022f' || n)::uuid, 'p' || n || '@limit.test', now()
  from generate_series(1, 9) n;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000022a1', 'admin@limit.test', now());
update public.profiles set display_name = 'Parent ' || right(id::text, 1)
 where id::text like '00000000-0000-0000-0000-0000000022f%';

insert into public.schools (id, name, slug) values
  ('10000000-0000-0000-0000-0000000022aa', 'Limit School', 'limit-school');
insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000022aa', '00000000-0000-0000-0000-0000000022a1', 'admin');
insert into public.events (id, school_id, name, starts_on, ends_on, roster_approved_at) values
  ('20000000-0000-0000-0000-0000000022a1', '10000000-0000-0000-0000-0000000022aa', 'Open',
   current_date - 10, current_date + 30, now());
insert into public.classes (id, event_id, name, grade) values
  ('30000000-0000-0000-0000-0000000022c1', '20000000-0000-0000-0000-0000000022a1', 'C1', 2),
  ('30000000-0000-0000-0000-0000000022c2', '20000000-0000-0000-0000-0000000022a1', 'C2', 3);
update public.class_codes set code = case class_id
  when '30000000-0000-0000-0000-0000000022c1' then 'ABC234'
  when '30000000-0000-0000-0000-0000000022c2' then 'DEF567' end
 where class_id::text like '30000000-0000-0000-0000-0000000022c%';
insert into public.students (id, class_id, first_name, last_name, grade, active) values
  ('40000000-0000-0000-0000-0000000022c1', '30000000-0000-0000-0000-0000000022c1', 'Mary Kate', 'O''Brien', 2, true),
  ('40000000-0000-0000-0000-0000000022c2', '30000000-0000-0000-0000-0000000022c2', 'Ava', 'Stone', 3, true);

create function pg_temp.as_parent(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000022f' || n, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1)))::text, true)
$$;
grant execute on function pg_temp.as_parent(int) to authenticated;
create function pg_temp.class_failures() returns int language sql as $$
  select count(*)::int from public.link_attempts
   where class_id = '30000000-0000-0000-0000-0000000022c1' and not succeeded
$$;

-- ------------------------------------------------------------------ grants (unchanged by #22)
select is(has_function_privilege('anon', 'public.claim_child(text,text,text)', 'execute'), false,
  'signed-out users still cannot call claim_child');
select is(has_function_privilege('authenticated', 'public.claim_child(text,text,text)', 'execute'), true,
  'signed-in users can call claim_child');
select is(has_table_privilege('authenticated', 'public.link_attempts', 'select,insert,update,delete'), false,
  'signed-in users have no rights on link_attempts, which now holds class codes');

-- ------------------------------------------------------------------ what a try records
set local role authenticated;
select pg_temp.as_parent(1);
select is(public.claim_child('abc-234', 'Mary', 'Obrien') ->> 'ok', 'false', 'a wrong name fails');
select is(public.claim_child('ZZZ999', 'Mary Kate', 'O''Brien') ->> 'ok', 'false', 'an unknown code fails');
reset role;
select results_eq(
  $$select class_id, school_id, code from public.link_attempts
     where user_id = '00000000-0000-0000-0000-0000000022f1' order by id$$,
  $$values ('30000000-0000-0000-0000-0000000022c1'::uuid, '10000000-0000-0000-0000-0000000022aa'::uuid, 'ABC234'::text),
           (null, null, null)$$,
  'a try records the class, school and code it matched, and nothing for an unknown code');
select throws_ok($$insert into public.link_attempts (user_id, succeeded, class_id, school_id)
                   values ('00000000-0000-0000-0000-0000000022f1', false,
                           '30000000-0000-0000-0000-0000000022c1', '10000000-0000-0000-0000-0000000022aa')$$,
  '23514', null, 'a try cannot name a class without its code');

-- ------------------------------------------------------------------ 30 failures pause the code
-- 28 more failures on ABC234 in the last hour, spread over accounts P2-P8 (4 each, under each
-- account's own limit of 5).
insert into public.link_attempts (user_id, succeeded, class_id, school_id, code, attempted_at)
select ('00000000-0000-0000-0000-0000000022f' || (2 + n % 7))::uuid, false,
       '30000000-0000-0000-0000-0000000022c1', '10000000-0000-0000-0000-0000000022aa', 'ABC234',
       now() - interval '30 minutes'
  from generate_series(0, 27) n;
select is(pg_temp.class_failures(), 29, '29 failed tries on the code so far');

set local role authenticated;
select pg_temp.as_parent(9);
select is(public.claim_child('ABC234', 'Mary', 'Obrien') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'the 30th failure is answered as usual');
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'message',
  'This class code has had too many wrong tries. Wait an hour, or ask your child''s teacher.',
  'after 30 failures from any accounts, even a right answer from a fresh account is refused');
select is(public.claim_child('ABC234', 'Nobody', 'Here') ->> 'message',
  'This class code has had too many wrong tries. Wait an hour, or ask your child''s teacher.',
  'a wrong answer gets the same paused message, so it says nothing about the name');
select is(public.claim_child('DEF567', 'Ava', 'Stone') ->> 'ok', 'true', 'another class''s code still works');
reset role;
select is(pg_temp.class_failures(), 30, 'refusals while paused are not recorded as tries');
select is((select count(*)::int from public.parent_links
            where student_id = '40000000-0000-0000-0000-0000000022c1'), 0,
  'the paused code made no link');

update public.events set roster_approved_at = null where id = '20000000-0000-0000-0000-0000000022a1';
set local role authenticated;
select pg_temp.as_parent(9);
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a paused code whose roster is not signed off still looks unknown');
reset role;
update public.events set roster_approved_at = now() where id = '20000000-0000-0000-0000-0000000022a1';

-- ------------------------------------------------------------------ the pause ends
update public.link_attempts set attempted_at = now() - interval '61 minutes'
 where class_id = '30000000-0000-0000-0000-0000000022c1';
set local role authenticated;
select pg_temp.as_parent(9);
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true',
  'once the failures are an hour old, the code works again');
reset role;

-- A new code starts fresh: pause ABC234 again, then the admin makes a new code.
update public.link_attempts set attempted_at = now() - interval '5 minutes'
 where class_id = '30000000-0000-0000-0000-0000000022c1';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000022a1", "role": "authenticated", "amr": [{"method": "otp", "timestamp": 1}]}';
create temp table new_code as select public.regenerate_class_code('30000000-0000-0000-0000-0000000022c1') as code;
select pg_temp.as_parent(8);
select is(public.claim_child((select code from new_code), 'Mary Kate', 'O''Brien') ->> 'ok', 'true',
  'a school admin''s new code is not paused by the old code''s failures');
reset role;

-- ------------------------------------------------------------------ old tries are cleared
update public.link_attempts set attempted_at = now() - interval '2 days'
 where class_id = '30000000-0000-0000-0000-0000000022c1' and user_id <> '00000000-0000-0000-0000-0000000022f1';
set local role authenticated;
select pg_temp.as_parent(1);
select is(public.claim_child('DEF567', 'Ava', 'Stone') ->> 'ok', 'true', 'a claim on another class works');
select is(public.claim_child((select code from new_code), 'Mary Kate', 'O''Brien') ->> 'ok', 'true',
  'a claim on C1 works');
reset role;
select is((select count(*)::int from public.link_attempts
            where class_id = '30000000-0000-0000-0000-0000000022c1'
              and attempted_at < now() - interval '1 day'), 0,
  'a claim on a class clears that class''s tries older than a day, whoever made them');

select * from finish();
rollback;
