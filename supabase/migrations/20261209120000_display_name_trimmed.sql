-- #5: display names. Teachers and admins see parents' names (profiles policy in the #4 migration),
-- so the rules live in the database, not only in the page (CLAUDE.md rule 6):
-- - no leading or trailing whitespace, so never whitespace only. "Whitespace" is Postgres `\s` plus
--   the characters JavaScript's trim() also removes (no-break, figure and narrow no-break spaces,
--   byte-order mark), so whatever the page sends after trim() passes;
-- - '' means "not set yet" and is allowed only on the row the sign-up trigger creates: once set, a
--   name cannot be cleared.
-- Additive: the app before #5 never writes the column.

-- The sign-up trigger trims the name it copies from sign-up metadata (again after the 200-character
-- cut), so the new check can never block an account from being created.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, regexp_replace(
    left(regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', ''),
      '^[\s   ﻿]+|[\s   ﻿]+$', '', 'g'), 200),
    '[\s   ﻿]+$', ''));
  return new;
end $$;

update public.profiles
  set display_name = regexp_replace(display_name,
    '^[\s   ﻿]+|[\s   ﻿]+$', '', 'g')
  where display_name ~ '^[\s   ﻿]|[\s   ﻿]$';

alter table public.profiles
  add constraint profiles_display_name_trimmed
  check (display_name !~ '^[\s   ﻿]|[\s   ﻿]$');

create function private.check_display_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.display_name = '' then
    raise exception 'Enter the name your school knows you by.' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger check_display_name before update of display_name on public.profiles
  for each row execute function private.check_display_name();
