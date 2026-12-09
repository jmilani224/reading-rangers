-- Display names (#5): unset ('') only until first set, then trimmed text, enforced by the database;
-- each adult can change only their own. Run with `supabase test db` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'pat@test', '{}'),
  ('00000000-0000-0000-0000-0000000000f2', 'sam@test', '{"display_name": "  Sam Lee \t"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'admin@test', '{"display_name": "Ada Admin"}');

insert into public.schools (id, name, slug) values
  ('10000000-0000-0000-0000-0000000000f0', 'Profile School', 'profile-school');
insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000f0', '00000000-0000-0000-0000-0000000000f3', 'admin'),
  ('10000000-0000-0000-0000-0000000000f0', '00000000-0000-0000-0000-0000000000f2', 'teacher');

select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'),
  '', 'a new account starts with no name');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'),
  'Sam Lee', 'a name from sign-up metadata is trimmed, so sign-up never trips the check');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000f1", "role": "authenticated"}';

select lives_ok($$update public.profiles set display_name = 'Pat Kim' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  'an adult can set their own name');
select throws_ok($$update public.profiles set display_name = '   ' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'a whitespace-only name is refused');
select throws_ok($$update public.profiles set display_name = ' Pat' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'leading whitespace is refused');
select throws_ok($$update public.profiles set display_name = E'Pat\n' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'a trailing newline is refused');
select throws_ok($$update public.profiles set display_name = E'Pat ' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'a trailing no-break space is refused');
select throws_ok($$update public.profiles set display_name = '' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', 'Enter the name your school knows you by.', 'a name cannot be cleared');

update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000f2';

-- A school admin can read a teacher's name at their school, but still cannot change it.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000f3", "role": "authenticated"}';
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'),
  1, 'a school admin can read a teacher''s name');
select is_empty($$update public.profiles set display_name = 'X' where id = '00000000-0000-0000-0000-0000000000f2' returning 1$$,
  'a school admin cannot rename a teacher');

reset role;
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'),
  'Sam Lee', 'nobody but the owner can rename an account');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'),
  'Pat Kim', 'the valid name was saved');

select * from finish();
rollback;
