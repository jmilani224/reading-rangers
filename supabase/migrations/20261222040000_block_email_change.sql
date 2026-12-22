-- #25: block email changes on accounts. Staff invites are claimed by confirmed email
-- (public.claim_my_invites), so an account's email must belong to the person who signed up with it.
-- Supabase Auth's API lets any signed-in account ask to change its email (PUT /user with the
-- public key), even though the app never offers it. A stranger could sign in to their own account,
-- ask to change its email to a teacher's address that has no account yet, and, if the teacher
-- clicks the confirm email, hold that confirmed address with a code session that claims the
-- teacher's invites.
--
-- This trigger refuses both steps of an email change, as Supabase Auth writes them
-- (github.com/supabase/auth, internal/api/user.go and mail.go, internal/models/user.go):
--   1. the request, which stores the new address in `email_change`, and
--   2. the confirmation (or an admin edit through the Auth API or dashboard), which writes `email`.
-- Refusing step 2 as well means a change requested before this migration can never complete.
-- Supabase Auth answers the request with an error, and the account keeps its email.
--
-- Also refused: an account with no email getting one (sign-up writes the email on insert, so
-- nothing legitimate does this; it would matter if anonymous sign-in were turned on), and Auth's
-- soft delete (`should_soft_delete`), which rewrites the email; the dashboard deletes for real.
-- Not refused: clearing `email_change` (Supabase Auth does that when it drops pending tokens), and
-- updates that leave the email as it is.
--
-- To fix a typo in someone's address, follow docs/DEPLOY.md step 5: it sets
-- `reading_rangers.allow_email_change = 'on'` for one transaction, and also unconfirms the
-- address, clears pending codes and signs the person out, so they must prove the new inbox.
-- Any role can set that setting, so it is safe only while nobody untrusted can update auth.users:
-- signed-in users and visitors have no rights on it (tested), the browser's API (PostgREST) sets
-- only request.* settings, and no function of ours writes auth.users or calls set_config. A future
-- security definer function or Auth hook that does either must not be callable from the browser.
--
-- Revisit when Google or Apple sign-in arrives (backlog, After launch): unlinking an identity can
-- make Supabase Auth switch the account's email to another identity's, which this refuses.
--
-- Additive: a new function and trigger; nothing the deployed code reads changes.

create function private.block_email_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('reading_rangers.allow_email_change', true), '') = 'on' then
    return new;
  end if;
  if coalesce(new.email_change, '') <> '' and new.email_change is distinct from old.email_change then
    raise exception 'Reading Rangers accounts cannot change their email address.'
      using errcode = 'insufficient_privilege',
            hint = 'Sign in with the new address instead; it becomes its own account.';
  end if;
  if new.email is distinct from old.email then
    raise exception 'Reading Rangers accounts cannot change their email address.'
      using errcode = 'insufficient_privilege',
            hint = 'Sign in with the new address instead; it becomes its own account.';
  end if;
  return new;
end $$;

comment on function private.block_email_change() is
  'Trigger on auth.users (#25): refuses email change requests and email changes.';

-- Only the trigger runs it; new functions are executable by PUBLIC, so take that away.
revoke execute on function private.block_email_change() from public, anon, authenticated;

create trigger block_email_change before update of email, email_change on auth.users
  for each row execute function private.block_email_change();
