-- #20: block password sign-in. The app signs in only by emailed code or link, but Supabase Auth's
-- API still accepts a password sign-up with the public key. Someone could register a teacher's or
-- parent's address with a password; if the owner then confirms that account through the "Confirm
-- signup" email, the stranger's password would work too, along with every role and child link the
-- owner later gets.
--
-- Supabase Auth calls this Custom Access Token hook (free plan) before it issues any access token,
-- on sign-in and on every refresh. It refuses a token when the sign-in method is `password` or the
-- session was ever authenticated by password (`amr`), so a password session can neither start nor
-- be refreshed. Every other token passes through unchanged.
--
-- A deny-list of one method, not an allow-list: this runs on every sign-in, so a method Supabase
-- adds later (or Google and Apple sign-in, backlog) is not locked out by surprise. The other
-- methods either prove the inbox (otp, magiclink, email/signup, recovery, email_change, invite)
-- or belong to providers that are off (docs/DEPLOY.md step 5).
--
-- Turned on in the dashboard (Authentication -> Hooks), not by this migration: docs/DEPLOY.md
-- step 5. Locally, supabase/config.jsonc turns it on.
--
-- Additive: nothing reads this function but Supabase Auth.

create function private.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if event ->> 'authentication_method' = 'password'
     or exists (select 1
                from jsonb_array_elements(
                  case when jsonb_typeof(event -> 'claims' -> 'amr') = 'array'
                       then event -> 'claims' -> 'amr' else '[]'::jsonb end) a
                where jsonb_typeof(a) = 'object' and a ->> 'method' = 'password') then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Reading Rangers does not use passwords. Sign in with the code we email you.'));
  end if;
  return event;
end $$;

comment on function private.custom_access_token_hook(jsonb) is
  'Supabase Auth Custom Access Token hook (#20): refuses tokens for password sessions.';

-- Only Supabase Auth runs it. `private` grants usage to authenticated, and new functions are
-- executable by PUBLIC, so take that away explicitly.
revoke execute on function private.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.custom_access_token_hook(jsonb) to supabase_auth_admin;
