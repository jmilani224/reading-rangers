-- #5: a display name is either unset ('') or real text with no leading or trailing whitespace
-- (so never whitespace only). Teachers and admins see parents' names (profiles policy in the #4
-- migration), so this lives in the database, not only in the page (CLAUDE.md rule 6). Additive:
-- the app before #5 never writes the column.

-- The sign-up trigger trims the name it copies from sign-up metadata, so the new check can never
-- block an account from being created.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, regexp_replace(
    left(regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', ''), '^\s+|\s+$', '', 'g'), 200),
    '\s+$', ''));
  return new;
end $$;

update public.profiles
  set display_name = regexp_replace(display_name, '^\s+|\s+$', '', 'g')
  where display_name ~ '^\s|\s$';

alter table public.profiles
  add constraint profiles_display_name_trimmed check (display_name !~ '^\s|\s$');
