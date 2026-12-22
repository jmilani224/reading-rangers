-- Block email changes (#25): an account cannot ask to change its email or have it changed, so a
-- stranger cannot take over a teacher's address and claim that teacher's staff invites.
-- The updates below are the ones Supabase Auth makes (github.com/supabase/auth: the request in
-- internal/api/mail.go, the confirmation in internal/models/user.go ConfirmEmailChange).
-- Run with `supabase test db` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000025a1', 'stranger@home.test', now()),
  ('00000000-0000-0000-0000-0000000025a2', 'pending@home.test', now()),
  ('00000000-0000-0000-0000-0000000025a3', 'typo@school.tset', now());
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000025a4');

-- ------------------------------------------------------------------ who can run it
select ok(not has_function_privilege('authenticated', 'private.block_email_change()', 'execute'),
  'signed-in users cannot call the trigger function');
select ok(not has_function_privilege('anon', 'private.block_email_change()', 'execute'),
  'signed-out visitors cannot call the trigger function');
-- The bypass setting can be set by any role; it is safe because only Auth and admins write here.
select ok(not has_table_privilege('authenticated', 'auth.users', 'update'),
  'signed-in users cannot update accounts directly');
select ok(not has_table_privilege('anon', 'auth.users', 'update'),
  'signed-out visitors cannot update accounts directly');

-- ------------------------------------------------------------------ step 1: the request
select throws_ok($$
  update auth.users set email_change = 'teacher@school.test', email_change_token_new = 'h',
                        email_change_sent_at = now(), email_change_confirm_status = 0
   where id = '00000000-0000-0000-0000-0000000025a1' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'asking to change an email is refused');
select is((select coalesce(email_change, '') from auth.users where id = '00000000-0000-0000-0000-0000000025a1'), '',
  'no new address is stored after a refused request');

-- ------------------------------------------------------------------ step 2: the confirmation
-- A change requested before this migration: put it in place with the bypass, then confirm it as
-- Supabase Auth does.
set local reading_rangers.allow_email_change = 'on';
update auth.users set email_change = 'teacher@school.test'
 where id = '00000000-0000-0000-0000-0000000025a2';
set local reading_rangers.allow_email_change = '';
select throws_ok($$
  update auth.users set email = email_change, email_change = '', email_change_token_current = '',
                        email_change_token_new = '', email_change_confirm_status = 0
   where id = '00000000-0000-0000-0000-0000000025a2' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'confirming a change requested earlier is refused');
select is((select email from auth.users where id = '00000000-0000-0000-0000-0000000025a2'),
  'pending@home.test', 'the account keeps its own email');

-- An admin edit (Auth admin API or dashboard) writes email directly.
select throws_ok($$
  update auth.users set email = 'teacher@school.test' where id = '00000000-0000-0000-0000-0000000025a1' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'setting a new email directly is refused');
select throws_ok($$
  update auth.users set email = null where id = '00000000-0000-0000-0000-0000000025a1' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'clearing an email is refused');

-- ------------------------------------------------------------------ what still works
select lives_ok($$
  update auth.users set email_change = '', email_change_token_new = ''
   where id = '00000000-0000-0000-0000-0000000025a2' $$,
  'clearing a pending change still works (Supabase Auth drops pending tokens this way)');
select lives_ok($$
  update auth.users set email = 'stranger@home.test', raw_user_meta_data = '{"display_name":"S"}'
   where id = '00000000-0000-0000-0000-0000000025a1' $$,
  'writing the same email, and other columns, still works');
select throws_ok($$
  update auth.users set email = 'first@home.test' where id = '00000000-0000-0000-0000-0000000025a4' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'an account with no email cannot be given one');

-- The documented typo fix, by someone with database access.
set local reading_rangers.allow_email_change = 'on';
select lives_ok($$
  update auth.users set email = 'typo@school.test' where id = '00000000-0000-0000-0000-0000000025a3' $$,
  'with the bypass setting, a database admin can fix a typo');
set local reading_rangers.allow_email_change = '';
select throws_ok($$
  update auth.users set email = 'typo2@school.test' where id = '00000000-0000-0000-0000-0000000025a3' $$,
  '42501', 'Reading Rangers accounts cannot change their email address.',
  'once the setting is off again, changes are refused');

select * from finish();
rollback;
