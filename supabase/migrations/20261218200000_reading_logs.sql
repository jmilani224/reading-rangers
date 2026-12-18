-- Log reading minutes, goals and progress (#7, spec docs/pm/specs/reading-logs.md).
-- Expand only: two read functions, and the edit window on goal changes. No table changes; the #4
-- trigger on reading_logs keeps every rule for writes (who, the event window, the daily cap).

-- ---------------------------------------------------------------------------------------------
-- my_reading: one row per child actively linked to the caller, with what the parent pages show.
-- can_log and can_edit are the event's date rules as of today in the school's time zone, so pages
-- never repeat them (CLAUDE.md rule 6); edit_until is the last day entries can change. The
-- trigger still checks every write.
-- ---------------------------------------------------------------------------------------------
create function public.my_reading()
returns table (student_id uuid, first_name text, last_name text, goal_minutes integer,
               goal_is_default boolean, minutes_read integer, minutes_today integer,
               event_name text, starts_on date, ends_on date, daily_cap_minutes integer,
               today date, can_log boolean, can_edit boolean, edit_until date)
language sql stable security definer set search_path = '' as $$
  with kids as (
    select s.id, s.first_name, s.last_name, s.goal_minutes as own_goal, e.name as event_name,
           e.starts_on, e.ends_on, e.daily_cap_minutes, e.default_goal_minutes, e.edit_grace_days,
           private.school_today(s.school_id) as today
      from public.parent_links pl
      join public.students s on s.id = pl.student_id
      join public.classes c on c.id = s.class_id
      join public.events e on e.id = c.event_id
     where pl.user_id = auth.uid() and pl.status = 'active' and s.active
  )
  select k.id, k.first_name, k.last_name,
         coalesce(k.own_goal, k.default_goal_minutes), k.own_goal is null,
         coalesce((select sum(r.minutes) from public.reading_logs r where r.student_id = k.id), 0)::integer,
         coalesce((select sum(r.minutes) from public.reading_logs r
                    where r.student_id = k.id and r.read_on = k.today), 0)::integer,
         k.event_name, k.starts_on, k.ends_on, k.daily_cap_minutes, k.today,
         k.today between k.starts_on and k.ends_on,
         k.today <= k.ends_on + k.edit_grace_days,
         k.ends_on + k.edit_grace_days
    from kids k
   order by k.first_name, k.last_name
$$;

-- ---------------------------------------------------------------------------------------------
-- class_reading: for the class's teacher or a school admin, each active student's total and goal.
-- Totals only, never entries or who logged them (spec A45).
-- ---------------------------------------------------------------------------------------------
create function public.class_reading(p_class uuid)
returns table (student_id uuid, minutes_read integer, goal_minutes integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.classes where id = p_class;
  if v_school is null or not (private.teaches_class(p_class) or private.is_school_admin(v_school)) then
    raise exception 'Only this class''s teacher or a school admin can see its reading.'
      using errcode = '42501';
  end if;
  return query
    select s.id,
           coalesce((select sum(r.minutes) from public.reading_logs r where r.student_id = s.id), 0)::integer,
           coalesce(s.goal_minutes, e.default_goal_minutes)
      from public.students s
      join public.classes c on c.id = s.class_id
      join public.events e on e.id = c.event_id
     where s.class_id = p_class and s.active
     order by s.last_name, s.first_name;
end $$;

-- ---------------------------------------------------------------------------------------------
-- set_student_preferences: parents may change the goal at any time until the edit window closes
-- (spec A41; admins any time). Same signature and behaviour otherwise.
-- ---------------------------------------------------------------------------------------------
create or replace function public.set_student_preferences(
  p_student uuid, p_goal_minutes integer, p_hide_from_leaderboards boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_event public.events%rowtype;
begin
  select school_id into v_school from public.students where id = p_student;
  if v_school is null or not (private.is_parent_of(p_student) or private.is_school_admin(v_school)) then
    raise exception 'You can only change settings for your own child.';
  end if;
  if not private.is_school_admin(v_school) then
    select e.* into v_event from public.events e
      join public.classes c on c.event_id = e.id
      join public.students s on s.class_id = c.id
     where s.id = p_student;
    if private.school_today(v_school) > v_event.ends_on + v_event.edit_grace_days then
      raise exception 'The read-a-thon is closed for changes.';
    end if;
  end if;
  if p_goal_minutes is not null and (p_goal_minutes < 1 or p_goal_minutes > 100000) then
    raise exception 'A goal must be between 1 and 100000 minutes.';
  end if;
  -- goal_minutes is always set: null clears the child's own goal so the event's default applies
  -- (src/domain/goals.ts effectiveGoal). The app sends the current goal when it is not changing.
  update public.students
     set goal_minutes = p_goal_minutes,
         -- null means "leave as is", so saving only a goal never un-hides a child
         hide_from_leaderboards = coalesce(p_hide_from_leaderboards, hide_from_leaderboards)
   where id = p_student;
end $$;

revoke all on function public.my_reading(), public.class_reading(uuid) from public, anon;
grant execute on function public.my_reading(), public.class_reading(uuid) to authenticated;
