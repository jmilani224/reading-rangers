-- Display names (#5): unset ('') or trimmed text, enforced by the database, and each adult can
-- change only their own. Run with `supabase test db` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'pat@test', '{}'),
  ('00000000-0000-0000-0000-0000000000f2', 'sam@test', '{"display_name": "  Sam Lee \t"}');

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

update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-0000000000f2';
reset role;
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'),
  'Sam Lee', 'an adult cannot rename someone else');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'),
  'Pat Kim', 'the valid name was saved');

select * from finish();
rollback;
