-- Class codes link parents to their children (#6). Run with `supabase test db` (pgTAP).
-- Fixture: school A with a signed-off event (class A1, code ABC234; class A2, code DEF567), an
-- event in A not signed off (class A3, code GHJ789), an event in A whose window has closed (class
-- A4, code KLM234), school B (class B1, code NPQ567). Teachers TA1 (A1) and TA2 (A2), admin AA,
-- admin AB (school B), and parents P1-P8.
begin;
create extension if not exists pgtap with schema extensions;
select plan(74);

-- ------------------------------------------------------------------ fixture (as postgres)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000006a1', 'admin-a@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006b1', 'admin-b@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006c1', 'teacher-a1@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006c2', 'teacher-a2@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f1', 'p1@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f2', 'p2@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f3', 'p3@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f4', 'p4@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f5', 'p5@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f6', 'p6@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f7', 'p7@cc.test', now()),
  ('00000000-0000-0000-0000-0000000006f8', 'p8@cc.test', now());
update public.profiles set display_name = 'Parent ' || right(id::text, 2)
 where id::text like '00000000-0000-0000-0000-0000000006f%' and id <> '00000000-0000-0000-0000-0000000006f8';

insert into public.schools (id, name, slug) values
  ('10000000-0000-0000-0000-0000000006aa', 'Codes A', 'codes-a'),
  ('10000000-0000-0000-0000-0000000006bb', 'Codes B', 'codes-b');
insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000006aa', '00000000-0000-0000-0000-0000000006a1', 'admin'),
  ('10000000-0000-0000-0000-0000000006bb', '00000000-0000-0000-0000-0000000006b1', 'admin'),
  ('10000000-0000-0000-0000-0000000006aa', '00000000-0000-0000-0000-0000000006c1', 'teacher'),
  ('10000000-0000-0000-0000-0000000006aa', '00000000-0000-0000-0000-0000000006c2', 'teacher');

insert into public.events (id, school_id, name, starts_on, ends_on, roster_approved_at) values
  ('20000000-0000-0000-0000-0000000006a1', '10000000-0000-0000-0000-0000000006aa', 'Open',
   current_date - 10, current_date + 30, now()),
  ('20000000-0000-0000-0000-0000000006a2', '10000000-0000-0000-0000-0000000006aa', 'Not signed off',
   current_date - 10, current_date + 30, null),
  ('20000000-0000-0000-0000-0000000006a3', '10000000-0000-0000-0000-0000000006aa', 'Closed',
   current_date - 60, current_date - 30, now()),
  ('20000000-0000-0000-0000-0000000006b1', '10000000-0000-0000-0000-0000000006bb', 'B',
   current_date - 10, current_date + 30, now());

insert into public.classes (id, event_id, name, grade) values
  ('30000000-0000-0000-0000-0000000006a1', '20000000-0000-0000-0000-0000000006a1', 'Ms. Rivera', 2),
  ('30000000-0000-0000-0000-0000000006a2', '20000000-0000-0000-0000-0000000006a1', 'Mr. Chen', 3),
  ('30000000-0000-0000-0000-0000000006a3', '20000000-0000-0000-0000-0000000006a2', 'Unsigned', 2),
  ('30000000-0000-0000-0000-0000000006a4', '20000000-0000-0000-0000-0000000006a3', 'Closed', 2),
  ('30000000-0000-0000-0000-0000000006b1', '20000000-0000-0000-0000-0000000006b1', 'B class', 2);
update public.class_codes set code = case class_id
  when '30000000-0000-0000-0000-0000000006a1' then 'ABC234'
  when '30000000-0000-0000-0000-0000000006a2' then 'DEF567'
  when '30000000-0000-0000-0000-0000000006a3' then 'GHJ789'
  when '30000000-0000-0000-0000-0000000006a4' then 'KLM234'
  when '30000000-0000-0000-0000-0000000006b1' then 'NPQ567' end
 where class_id::text like '30000000-0000-0000-0000-0000000006%';
insert into public.class_teachers (class_id, user_id) values
  ('30000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006c1'),
  ('30000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000006c2');

insert into public.students (id, class_id, first_name, last_name, grade, active) values
  ('40000000-0000-0000-0000-0000000006a1', '30000000-0000-0000-0000-0000000006a1', 'Mary Kate', 'O''Brien', 2, true),
  ('40000000-0000-0000-0000-0000000006a2', '30000000-0000-0000-0000-0000000006a1', 'José', 'Núñez', 2, true),
  ('40000000-0000-0000-0000-0000000006a3', '30000000-0000-0000-0000-0000000006a1', 'Sam', 'Lee', 2, true),
  ('40000000-0000-0000-0000-0000000006a4', '30000000-0000-0000-0000-0000000006a1', 'Sam', 'Lee', 2, true),
  ('40000000-0000-0000-0000-0000000006a5', '30000000-0000-0000-0000-0000000006a1', 'William', 'Park', 2, true),
  ('40000000-0000-0000-0000-0000000006a6', '30000000-0000-0000-0000-0000000006a1', 'Gone', 'Away', 2, false),
  ('40000000-0000-0000-0000-0000000006a7', '30000000-0000-0000-0000-0000000006a2', 'Ava', 'Stone', 3, true),
  ('40000000-0000-0000-0000-0000000006a8', '30000000-0000-0000-0000-0000000006a3', 'Una', 'Signed', 2, true),
  ('40000000-0000-0000-0000-0000000006a9', '30000000-0000-0000-0000-0000000006a4', 'Old', 'Year', 2, true),
  ('40000000-0000-0000-0000-0000000006b1', '30000000-0000-0000-0000-0000000006b1', 'Mary Kate', 'O''Brien', 2, true);

-- ------------------------------------------------------------------ grants
select is(has_function_privilege('anon', 'public.claim_child(text,text,text)', 'execute'), false,
  'signed-out users cannot call claim_child');
select is(has_function_privilege('anon', 'public.my_children()', 'execute'), false,
  'signed-out users cannot call my_children');
select is(has_function_privilege('anon', 'public.class_parent_links(uuid)', 'execute'), false,
  'signed-out users cannot call class_parent_links');
select is(has_function_privilege('anon', 'public.remove_parent_link(uuid,uuid)', 'execute'), false,
  'signed-out users cannot call remove_parent_link');

-- ------------------------------------------------------------------ the caller's own account
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f1", "amr": [{"method": "password", "timestamp": 1}]}';
select throws_ok($$select public.claim_child('ABC234', 'Mary Kate', 'O''Brien')$$, '42501', null,
  'a password session cannot claim a child');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f8", "amr": [{"method": "otp", "timestamp": 1}]}';
select throws_ok($$select public.claim_child('ABC234', 'Mary Kate', 'O''Brien')$$, '22023',
  'Add your name first. Your child''s teacher sees it next to your child.',
  'an account with no name is asked for one first');

-- ------------------------------------------------------------------ P1: a good claim, loose matching
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f1", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child(' abc-234 ', 'mary-kate', 'obrien') ->> 'ok', 'true',
  'code and names match ignoring case, spaces, dashes and apostrophes');
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'class_name', 'Ms. Rivera',
  'claiming again is safe and names the class');
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'school_name', 'Codes A',
  'the result names the school');
select is(public.claim_child('abc234', 'JOSE', 'nunez') ->> 'ok', 'true', 'accents are ignored');
reset role;
select is((select count(*)::int from public.parent_links
            where user_id = '00000000-0000-0000-0000-0000000006f1'), 2,
  'three claims of one child and one of another make two links');
select is((select school_id from public.parent_links
            where user_id = '00000000-0000-0000-0000-0000000006f1'
              and student_id = '40000000-0000-0000-0000-0000000006a1'),
  '10000000-0000-0000-0000-0000000006aa'::uuid, 'the link carries the child''s school');
select is((select status from public.parent_links
            where user_id = '00000000-0000-0000-0000-0000000006f1'
              and student_id = '40000000-0000-0000-0000-0000000006a1'), 'active', 'the link is active at once');

-- ------------------------------------------------------------------ P2: every wrong answer looks the same
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f2", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ZZZ999', 'Mary Kate', 'O''Brien') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'an unknown code gets the not-found message');
select is(public.claim_child('ABC234', 'Will', 'Park') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a nickname does not match (same message)');
select is(public.claim_child('GHJ789', 'Una', 'Signed') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a roster not signed off gets the same message');
select is(public.claim_child('ABC234', 'Gone', 'Away') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a student marked as left gets the same message');
select is(public.claim_child('KLM234', 'Old', 'Year') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'an event whose edit window closed gets the same message');
reset role;
select is((select count(*)::int from public.parent_links
            where user_id = '00000000-0000-0000-0000-0000000006f2'), 0, 'wrong answers make no links');
select is((select count(*)::int from public.link_attempts
            where user_id = '00000000-0000-0000-0000-0000000006f2' and not succeeded), 5,
  'each wrong answer is recorded as a failed try');

-- ------------------------------------------------------------------ P2: the try limit
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f2", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'William', 'Park') ->> 'message',
  'Too many tries. Wait 15 minutes, or ask your child''s teacher.',
  'after 5 failed tries even a right answer is refused');
reset role;
select is((select count(*)::int from public.parent_links
            where user_id = '00000000-0000-0000-0000-0000000006f2'), 0, 'the refused right answer made no link');
update public.link_attempts set attempted_at = now() - interval '16 minutes'
 where user_id = '00000000-0000-0000-0000-0000000006f2';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f2", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'William', 'Park') ->> 'ok', 'true',
  'once 15 minutes pass, the right answer works');
reset role;
update public.link_attempts set attempted_at = now() - interval '2 days'
 where user_id = '00000000-0000-0000-0000-0000000006f2';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f2", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'William', 'Park') ->> 'ok', 'true', 'claiming a linked child again works');
reset role;
select is((select count(*)::int from public.link_attempts
            where user_id = '00000000-0000-0000-0000-0000000006f2'), 1,
  'tries older than a day are cleared');

-- ------------------------------------------------------------------ P3: same-named children, other school
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f3", "amr": [{"method": "magiclink", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Ava', 'Stone') ->> 'ok', 'false',
  'a child in another class does not match this class''s code');
select is(public.claim_child('ABC234', 'Sam', 'Lee') ->> 'message',
  'Two children in this class have that name. Ask the teacher to link you.',
  'two children with the same name in one class are refused');
reset role;
select is((select count(*)::int from public.link_attempts
            where user_id = '00000000-0000-0000-0000-0000000006f3' and not succeeded), 2,
  'the same-name refusal counts as a failed try');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f3", "amr": [{"method": "magiclink", "timestamp": 1}]}';
select is(public.claim_child('NPQ567', 'Mary Kate', 'O''Brien') ->> 'school_name', 'Codes B',
  'a school B code links the school B child of the same name');
reset role;
select is((select student_id from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f3'),
  '40000000-0000-0000-0000-0000000006b1'::uuid, 'and never the school A child');

-- ------------------------------------------------------------------ caps: 4 adults per child
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f4", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true', 'a second adult links');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f5", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true', 'a third adult links');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f6", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true', 'a fourth adult links');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f7", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'message',
  'This child already has 4 adults linked. Ask the teacher.', 'a fifth adult is refused');
reset role;
select is((select count(*)::int from public.link_attempts
            where user_id = '00000000-0000-0000-0000-0000000006f7' and not succeeded), 1,
  'the full-child refusal counts as a failed try');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f7", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', repeat('x', 5000), 'Park') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a name too long to be anyone''s gets the not-found message');

-- ------------------------------------------------------------------ my_children
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f1", "amr": [{"method": "otp", "timestamp": 1}]}';
select results_eq(
  $$select first_name, class_name, school_name, other_adults from public.my_children() order by first_name$$,
  $$values ('José'::text, 'Ms. Rivera'::text, 'Codes A'::text, 0), ('Mary Kate', 'Ms. Rivera', 'Codes A', 3)$$,
  'my_children lists only the caller''s children, with a count of other adults');
select is((select count(*)::int from public.parent_links), 2,
  'a parent still reads only their own link rows, not the other adults''');
select throws_ok($$select * from public.class_parent_links('30000000-0000-0000-0000-0000000006a1')$$, '42501', null,
  'a parent cannot list a class''s family links');
select throws_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006f4')$$,
  '42501', null, 'a parent cannot remove another adult');
select throws_ok($$select 1 from public.link_attempts$$, '42501', null, 'a parent cannot read link_attempts');
select throws_ok($$insert into public.parent_links (user_id, student_id) values
  ('00000000-0000-0000-0000-0000000006f1', '40000000-0000-0000-0000-0000000006a7')$$, '42501', null,
  'a parent still cannot insert a link directly');

-- ------------------------------------------------------------------ teachers
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006c1"}';
select is((select count(*)::int from public.class_parent_links('30000000-0000-0000-0000-0000000006a1')), 6,
  'the class''s teacher sees every active link in the class');
select is((select display_name from public.class_parent_links('30000000-0000-0000-0000-0000000006a1')
            where user_id = '00000000-0000-0000-0000-0000000006f1' limit 1), 'Parent f1',
  'with the adult''s name');
select throws_ok($$select * from public.class_parent_links('30000000-0000-0000-0000-0000000006a2')$$, '42501', null,
  'a teacher cannot list another class''s links');
select throws_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a7', '00000000-0000-0000-0000-0000000006f1')$$,
  '42501', null, 'a teacher cannot remove a link in another class');
select throws_ok($$select 1 from public.link_attempts$$, '42501', null, 'a teacher cannot read link_attempts');
delete from public.parent_links where student_id = '40000000-0000-0000-0000-0000000006a1'
  and user_id = '00000000-0000-0000-0000-0000000006f6';
reset role;
select is((select count(*)::int from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f6'), 1,
  'a teacher can no longer delete a link directly (it would skip the block)');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006c1"}';
select lives_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006f6')$$,
  'the teacher removes an adult from a child in their class');
select throws_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006f6')$$,
  'P0002', null, 'removing it twice says it was not found');
select is((select count(*)::int from public.class_parent_links('30000000-0000-0000-0000-0000000006a1')
            where user_id = '00000000-0000-0000-0000-0000000006f6'), 0, 'a removed link is no longer listed');

-- ------------------------------------------------------------------ a removed adult stays removed
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f6", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'message',
  'We couldn''t find that child. Check the class code and spell their name as the school has it.',
  'a removed adult cannot claim the child again, and is told nothing more');
select is((select count(*)::int from public.students where id = '40000000-0000-0000-0000-0000000006a1'), 0,
  'a removed adult cannot see the child');
select is((select count(*)::int from public.my_children()), 0, 'and my_children no longer lists them');
delete from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f6';
reset role;
select is((select status from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f6'), 'removed',
  'a removed adult cannot delete the removed link to clear the block');

-- With one adult removed the child has 3, so the waiting fifth adult can now link.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f7", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true',
  'a removed link does not count toward the 4-adult cap');

-- ------------------------------------------------------------------ a parent unlinks their own child
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f5", "amr": [{"method": "otp", "timestamp": 1}]}';
delete from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f5';
select is((select count(*)::int from public.my_children()), 0, 'a parent can unlink their own child');
select is(public.claim_child('ABC234', 'Mary Kate', 'O''Brien') ->> 'ok', 'true',
  'and link again later (only staff removal blocks)');

-- ------------------------------------------------------------------ admins
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006b1"}';
select throws_ok($$select * from public.class_parent_links('30000000-0000-0000-0000-0000000006a1')$$, '42501', null,
  'another school''s admin cannot list the class''s links');
select throws_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006f1')$$,
  '42501', null, 'another school''s admin cannot remove a link');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006a1"}';
select is((select count(*)::int from public.class_parent_links('30000000-0000-0000-0000-0000000006a2')), 0,
  'the school admin can list any class in their school');
select lives_ok($$select public.remove_parent_link('40000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006f7')$$,
  'the school admin removes an adult');
delete from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f6';
reset role;
select is((select count(*)::int from public.parent_links where user_id = '00000000-0000-0000-0000-0000000006f6'), 0,
  'the school admin can delete a removed link to let that adult back');

-- ------------------------------------------------------------------ cap: 8 children per adult
insert into public.students (id, class_id, first_name, last_name, grade)
select ('40000000-0000-0000-0000-0000000007' || lpad(n::text, 2, '0'))::uuid,
       '30000000-0000-0000-0000-0000000006a2', 'Kid', 'Number' || n, 3
  from generate_series(1, 9) n;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000006f3", "amr": [{"method": "otp", "timestamp": 1}]}';
select is((select count(*)::int from generate_series(1, 7) n
            where (public.claim_child('DEF567', 'Kid', 'Number' || n) ->> 'ok') = 'true'), 7,
  'an adult with 1 child links 7 more');
select is(public.claim_child('DEF567', 'Kid', 'Number8') ->> 'message',
  'Your account already has 8 children linked. Unlink one first, or ask the teacher.',
  'a ninth child is refused');
select is(public.claim_child('DEF567', 'Nobody', 'Here') ->> 'message',
  'Your account already has 8 children linked. Unlink one first, or ask the teacher.',
  'at 8 children the answer is the same for a name that is not in the class');

-- ------------------------------------------------------------------ signed out
reset role;
set local role anon;
select throws_ok($$select 1 from public.link_attempts$$, '42501', null, 'signed-out: link_attempts');
reset role;
select is(has_sequence_privilege('authenticated', 'public.link_attempts_id_seq', 'usage'), false,
  'signed-in users have no rights on the link_attempts sequence');
set local role anon;
select throws_ok($$select public.claim_child('ABC234', 'Mary Kate', 'O''Brien')$$, '42501', null,
  'signed-out: claim_child');
reset role;

-- ------------------------------------------------------------------ the database's own checks
select throws_ok($$update public.parent_links set status = 'unknown'
  where user_id = '00000000-0000-0000-0000-0000000006f1'$$, '23514', null, 'status is one of three values');
select is(private.code_key(' ab c-2 34 '), 'ABC234', 'code_key drops spaces and dashes and upper-cases');
select is(private.name_key('  Zoë-Ann  O’Neil '), 'zoeannoneil', 'name_key ignores accents, case, spaces and punctuation');
select is(private.name_key('李 小龙'), '李小龙', 'name_key keeps letters from other alphabets');
select is(private.name_key('--'), '', 'a name of punctuation only is empty, which never matches');

select * from finish();
rollback;
