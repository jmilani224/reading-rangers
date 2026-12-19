-- Block password sign-in (#20): the Custom Access Token hook refuses tokens for password sessions
-- and passes every other token through unchanged; only Supabase Auth can run it.
-- Run with `supabase test db` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table refused as select jsonb_build_object('error', jsonb_build_object(
  'http_code', 403,
  'message', 'Reading Rangers does not use passwords. Sign in with the code we email you.')) as v;

-- An event shaped like Supabase Auth's: the method used now, and the session's amr history.
create function pg_temp.ev(p_method text, p_amr jsonb) returns jsonb language sql as $$
  select jsonb_build_object(
    'user_id', '00000000-0000-0000-0000-0000000000b1',
    'authentication_method', p_method,
    'claims', jsonb_build_object(
      'sub', '00000000-0000-0000-0000-0000000000b1', 'role', 'authenticated', 'aal', 'aal1',
      'email', 'parent@home.test', 'phone', '', 'is_anonymous', false,
      'session_id', '4b938a09-5372-4177-a314-cfa292099ea2',
      'app_metadata', '{}'::jsonb, 'user_metadata', '{}'::jsonb, 'amr', p_amr))
$$;
grant execute on function pg_temp.ev(text, jsonb) to supabase_auth_admin;

-- pgTAP lives where Supabase Auth's role has no access, so run the hook as that role, keep the
-- results, and check them afterwards as postgres.
create temp table results (n int primary key, got jsonb);
grant insert on results to supabase_auth_admin;

-- ------------------------------------------------------------------ who can run it
select ok(has_function_privilege('supabase_auth_admin', 'private.custom_access_token_hook(jsonb)', 'execute'),
  'Supabase Auth can run the hook');
select ok(not has_function_privilege('authenticated', 'private.custom_access_token_hook(jsonb)', 'execute'),
  'signed-in users cannot run the hook');
select ok(not has_function_privilege('anon', 'private.custom_access_token_hook(jsonb)', 'execute'),
  'signed-out visitors cannot run the hook');

set local role supabase_auth_admin;
insert into results values (1, private.custom_access_token_hook(pg_temp.ev('password', '[{"method":"password","timestamp":1}]')));
insert into results values (2, private.custom_access_token_hook(pg_temp.ev('token_refresh', '[{"method":"password","timestamp":1}]')));
insert into results values (3, private.custom_access_token_hook(pg_temp.ev('password', '[]')));
insert into results values (4, private.custom_access_token_hook(pg_temp.ev('token_refresh',
    '[{"method":"otp","timestamp":2},{"method":"password","timestamp":1}]')));
insert into results values (5, private.custom_access_token_hook(pg_temp.ev('otp', '[{"method":"otp","timestamp":1}]')));
insert into results values (6, private.custom_access_token_hook(pg_temp.ev('magiclink', '[{"method":"magiclink","timestamp":1}]')));
insert into results values (7, private.custom_access_token_hook(pg_temp.ev('email/signup', '[{"method":"email/signup","timestamp":1}]')));
insert into results values (8, private.custom_access_token_hook(pg_temp.ev('token_refresh', '[{"method":"otp","timestamp":1}]')));
insert into results values (9, private.custom_access_token_hook(pg_temp.ev('otp', null)));
insert into results values (10, private.custom_access_token_hook(pg_temp.ev('otp', '"password"')));
insert into results values (11, private.custom_access_token_hook(pg_temp.ev('otp', '["password", 7]')));
reset role;

-- ------------------------------------------------------------------ refused
select is((select got from results where n = 1), (select v from refused),
  'a password sign-in gets no token');
select is((select got from results where n = 2), (select v from refused),
  'a password session cannot be refreshed');
select is((select got from results where n = 3), (select v from refused),
  'a password sign-in is refused even with no amr');
select is((select got from results where n = 4), (select v from refused),
  'a session that used a password at any point is refused');

-- ------------------------------------------------------------------ passed through unchanged
select is((select got from results where n = 5), pg_temp.ev('otp', '[{"method":"otp","timestamp":1}]'),
  'an emailed code signs in');
select is((select got from results where n = 6), pg_temp.ev('magiclink', '[{"method":"magiclink","timestamp":1}]'),
  'an emailed link signs in');
select is((select got from results where n = 7), pg_temp.ev('email/signup', '[{"method":"email/signup","timestamp":1}]'),
  'the sign-up confirmation link signs in');
select is((select got from results where n = 8), pg_temp.ev('token_refresh', '[{"method":"otp","timestamp":1}]'),
  'a code session refreshes');
select is((select got from results where n = 9), pg_temp.ev('otp', null),
  'a token with no amr passes through');
select is((select got from results where n = 10), pg_temp.ev('otp', '"password"'),
  'an amr that is not a list does not break the hook');
select is((select got from results where n = 11), pg_temp.ev('otp', '["password", 7]'),
  'amr entries that are not objects do not break the hook');

select * from finish();
rollback;
