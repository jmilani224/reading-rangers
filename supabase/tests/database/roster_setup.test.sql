-- School and roster setup (#13): staff invites, roster import, staff CSV and roster sign-off.
-- Run with `supabase test db` (pgTAP).
-- Fixture: schools A and B, each with an event; a district admin (DA), school admins AA and AB, a
-- teacher in A (TA, id ...ca0), a parent in A (PA, id ...fa0), and two people not yet on staff: NEW (confirmed email)
-- and UNC (email never confirmed).
begin;
create extension if not exists pgtap with schema extensions;
select plan(97);

-- ------------------------------------------------------------------ fixture (as postgres)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000da0', 'district@admin.test', now()),
  ('00000000-0000-0000-0000-000000000aa0', 'admin-a@school.test', now()),
  ('00000000-0000-0000-0000-000000000ab0', 'admin-b@school.test', now()),
  ('00000000-0000-0000-0000-000000000ca0', 'teacher-a@school.test', now()),
  ('00000000-0000-0000-0000-000000000fa0', 'parent-a@home.test', now()),
  ('00000000-0000-0000-0000-000000000ee0', 'New.Teacher@School.test', now()),
  ('00000000-0000-0000-0000-000000000ec0', 'unconfirmed@school.test', null),
  ('00000000-0000-0000-0000-000000000e10', 'later@school.test', now());
insert into auth.users (id, email, email_confirmed_at, encrypted_password) values
  ('00000000-0000-0000-0000-000000000e20', 'squatted@school.test', now(),
   '$2a$10$abcdefghijklmnopqrstuuJ0k1Q1u7mS7QeWw1V5nZ1yHk1fJ2Gm6');

insert into public.district_admins (user_id) values ('00000000-0000-0000-0000-000000000da0');

insert into public.schools (id, name, slug) values
  ('10000000-0000-0000-0000-0000000013aa', 'Roster A', 'roster-a'),
  ('10000000-0000-0000-0000-0000000013bb', 'Roster B', 'roster-b');

insert into public.school_staff (school_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000013aa', '00000000-0000-0000-0000-000000000aa0', 'admin'),
  ('10000000-0000-0000-0000-0000000013bb', '00000000-0000-0000-0000-000000000ab0', 'admin'),
  ('10000000-0000-0000-0000-0000000013aa', '00000000-0000-0000-0000-000000000ca0', 'teacher');

insert into public.events (id, school_id, name, starts_on, ends_on) values
  ('20000000-0000-0000-0000-0000000013aa', '10000000-0000-0000-0000-0000000013aa', 'A 2027', '2027-04-01', '2027-04-30'),
  ('20000000-0000-0000-0000-0000000013ab', '10000000-0000-0000-0000-0000000013aa', 'A empty', '2027-05-01', '2027-05-30'),
  ('20000000-0000-0000-0000-0000000013bb', '10000000-0000-0000-0000-0000000013bb', 'B 2027', '2027-04-01', '2027-04-30');

insert into public.classes (id, event_id, name, grade) values
  ('30000000-0000-0000-0000-0000000013b1', '20000000-0000-0000-0000-0000000013bb', 'B1', 1);
insert into public.students (id, class_id, first_name, last_name, grade) values
  ('40000000-0000-0000-0000-0000000013b1', '30000000-0000-0000-0000-0000000013b1', 'Katherine', 'Johnson', 1);

select is(has_function_privilege('anon', 'public.invite_staff(uuid,text,text,uuid,text)', 'execute'), false,
  'signed-out users cannot call invite_staff');
select is(has_function_privilege('anon', 'public.cancel_invite(uuid)', 'execute'), false,
  'signed-out users cannot call cancel_invite');
select is(has_function_privilege('anon', 'public.claim_my_invites()', 'execute'), false,
  'signed-out users cannot call claim_my_invites');
select is(has_function_privilege('anon', 'public.approve_roster(uuid,boolean)', 'execute'), false,
  'signed-out users cannot call approve_roster');
select is(has_function_privilege('anon', 'public.import_roster(uuid,jsonb,boolean)', 'execute'), false,
  'signed-out users cannot call import_roster');
select is(has_function_privilege('anon', 'public.import_staff_invites(uuid,jsonb,boolean)', 'execute'), false,
  'signed-out users cannot call import_staff_invites');

set local role anon;
select throws_ok('select 1 from public.staff_invites', '42501', null, 'signed-out: staff_invites');
reset role;

-- ------------------------------------------------------------------ school admin A: roster import
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000aa0"}';

select throws_like($$select public.import_roster('20000000-0000-0000-0000-0000000013bb',
  '[{"row": 2, "first_name": "X", "last_name": "Y", "grade": 1, "class_name": "B1"}]', true)$$,
  '%Only the school admin%', 'an admin cannot import into another school''s event');

select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Alan", "last_name": "Turing", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 4, "first_name": "Grace", "last_name": "Hopper", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 5, "first_name": "Edsger", "last_name": "Dijkstra", "grade": 2, "class_name": "Mr. Chen",
     "teacher_email": "Chen@School.test"}
  ]$$, true) - 'not_in_file',
  $${"ok": true, "dry_run": true, "problems": [], "classes_created": ["Mr. Chen", "Ms. Rivera"],
     "students_added": 4, "students_unchanged": 0, "grade_changes": 0, "reactivated": 0,
     "invites": 1, "invite_emails": ["chen@school.test"], "teacher_emails_skipped": []}$$::jsonb,
  'a dry run reports what the import would do');
select is((select count(*)::int from public.classes where event_id = '20000000-0000-0000-0000-0000000013aa'), 0,
  'a dry run writes no classes');
select is((select count(*)::int from public.staff_invites), 0, 'a dry run writes no invites');

select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Alan", "last_name": "Turing", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 4, "first_name": "Grace", "last_name": "Hopper", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 5, "first_name": "Edsger", "last_name": "Dijkstra", "grade": 2, "class_name": "Mr. Chen",
     "teacher_email": "Chen@School.test"}
  ]$$, false) ->> 'students_added', '4', 'the import adds the students');
select results_eq($$select name, grade from public.classes
                    where event_id = '20000000-0000-0000-0000-0000000013aa' order by name$$,
  $$values ('Mr. Chen'::text, 2::smallint), ('Ms. Rivera', 0::smallint)$$,
  'classes are created with their students'' most common grade');
select is((select count(*)::int from public.students s join public.classes c on c.id = s.class_id
           where c.event_id = '20000000-0000-0000-0000-0000000013aa'), 4, 'four students are stored');
select is((select school_id from public.students where first_name = 'Ada'),
  '10000000-0000-0000-0000-0000000013aa'::uuid, 'imported students belong to the event''s school');
select is((select count(*)::int from public.class_codes c join public.classes k on k.id = c.class_id
           where k.event_id = '20000000-0000-0000-0000-0000000013aa'), 2, 'each new class gets a join code');
select results_eq($$select i.email, k.name from public.staff_invites i join public.classes k on k.id = i.class_id$$,
  $$values ('chen@school.test'::text, 'Mr. Chen'::text)$$,
  'a teacher email in the roster becomes an invite for that class, stored lower case');

select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "  ada ", "last_name": "LOVELACE", "grade": 0, "class_name": "ms.  rivera"},
    {"row": 3, "first_name": "Alan", "last_name": "Turing", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 4, "first_name": "Grace", "last_name": "Hopper", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 5, "first_name": "Edsger", "last_name": "Dijkstra", "grade": 2, "class_name": "Mr. Chen"}
  ]$$, false) - 'not_in_file',
  $${"ok": true, "dry_run": false, "problems": [], "classes_created": [], "students_added": 0,
     "students_unchanged": 4, "grade_changes": 0, "reactivated": 0, "invites": 0,
     "invite_emails": [], "teacher_emails_skipped": []}$$::jsonb,
  'importing the same roster again (different case and spacing) changes nothing');
select is((select count(*)::int from public.students s join public.classes c on c.id = s.class_id
           where c.event_id = '20000000-0000-0000-0000-0000000013aa'), 4, 'no duplicate students');

select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Alan", "last_name": "Turing", "grade": 0, "class_name": "Ms. Rivera"},
    {"row": 4, "first_name": "Edsger", "last_name": "Dijkstra", "grade": 2, "class_name": "Mr. Chen"}
  ]$$, false) -> 'not_in_file' -> 0 ->> 'first_name', 'Grace',
  'a student missing from the file is reported');
select is((select active from public.students where first_name = 'Grace'), true,
  'a student missing from the file is not deleted or marked as left');
select is((select grade from public.students where first_name = 'Ada'), 1::smallint,
  'a changed grade is updated');

update public.students set active = false where first_name = 'Grace';
select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Grace", "last_name": "Hopper", "grade": 1, "class_name": "Ms. Rivera"}
  ]$$, false) ->> 'reactivated', '1', 'a student marked as left who is back in the file is reported');
select is((select active from public.students where first_name = 'Grace'), true,
  'and is active again');

select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "New", "last_name": "Kid", "grade": 3, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Bad", "last_name": "Grade", "grade": 6, "class_name": "Ms. Rivera"},
    {"row": 4, "first_name": "", "last_name": "Blank", "grade": 3, "class_name": "Ms. Rivera"},
    {"row": 5, "first_name": "No", "last_name": "Class", "grade": 3, "class_name": " "},
    {"row": 6, "first_name": "Bad", "last_name": "Email", "grade": 3, "class_name": "Ms. Rivera",
     "teacher_email": "not-an-email"},
    {"row": 7, "first_name": "Self", "last_name": "Invite", "grade": 3, "class_name": "Ms. Rivera",
     "teacher_email": "admin-a@school.test"},
    {"row": 8, "first_name": "Twin", "last_name": "Row", "grade": 3, "class_name": "Ms. Rivera"},
    {"row": 9, "first_name": "twin", "last_name": "row", "grade": 3, "class_name": "Ms. Rivera"},
    {"row": 10, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Mr. Chen"},
    "not a row"
  ]$$, false),
  $${"ok": false, "dry_run": false, "problems": [
     {"row": 3, "message": "Row 3: the grade must be K, 1, 2, 3, 4 or 5."},
     {"row": 4, "message": "Row 4 has no first name."},
     {"row": 5, "message": "Row 5 has no class or teacher."},
     {"row": 6, "message": "Row 6: the teacher email does not look like an email address."},
     {"row": 7, "message": "Row 7: that teacher email is your own. You cannot invite yourself."},
     {"row": 8, "message": "Row 8: Twin Row is listed more than once in Ms. Rivera."},
     {"row": 9, "message": "Row 9: twin row is listed more than once in Ms. Rivera."},
     {"row": 10, "message": "Row 10: Ada Lovelace is already in another class. Move them on the class page, or fix the file."},
     {"row": 11, "message": "Row 11 could not be read."}]}$$::jsonb,
  'every problem is reported by row');
select is((select count(*)::int from public.students where first_name = 'New'), 0,
  'with any problem, nothing is written');

select lives_ok($$select public.import_roster('20000000-0000-0000-0000-0000000013aa', $j$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Ada", "last_name": "Lovelace", "grade": 2, "class_name": "Mr. Chen"}
  ]$j$, true)$$, 'a second child with the same name in another class is allowed when both are listed');
select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Ms. Rivera"},
    {"row": 3, "first_name": "Ada", "last_name": "Lovelace", "grade": 2, "class_name": "Mr. Chen"}
  ]$$, true) ->> 'students_added', '1', 'and counts as one new student');

select throws_like($$select public.import_roster('20000000-0000-0000-0000-0000000013aa',
    (select jsonb_agg(jsonb_build_object('first_name', 'K' || g, 'last_name', 'L', 'grade', 1,
                                         'class_name', 'Big')) from generate_series(1, 2001) g), true)$$,
  '%at most 2,000 rows%', 'a roster over 2,000 rows is refused');
select throws_like($$select public.import_roster('20000000-0000-0000-0000-0000000013aa', '[]', true)$$,
  '%no students%', 'an empty roster is refused');
select throws_like($$select public.import_roster('20000000-0000-0000-0000-0000000013aa', '{"a": 1}', true)$$,
  '%could not be read%', 'a roster that is not a list is refused');

-- ------------------------------------------------------------------ school admin A: invites
select throws_ok($$insert into public.staff_invites (school_id, email, role)
  values ('10000000-0000-0000-0000-0000000013aa', 'x@school.test', 'teacher')$$, '42501', null,
  'invites cannot be written directly');
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', ' New.Teacher@School.test ',
    'teacher', (select id from public.classes where name = 'Ms. Rivera'), 'Ms. Rivera')$$,
  'a school admin invites a teacher to a class');
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'new.teacher@school.test',
    'teacher', (select id from public.classes where name = 'Ms. Rivera'))$$,
  'inviting the same person again renews the invite');
select is((select count(*)::int from public.staff_invites where email = 'new.teacher@school.test'), 1,
  'and does not make a second one');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'boss@school.test', 'admin')$$,
  '%Only the district admin%', 'a school admin cannot invite a school admin');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013bb', 'x@school.test', 'teacher')$$,
  '%Only a school admin%', 'a school admin cannot invite teachers to another school');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'x@school.test', 'teacher',
    '30000000-0000-0000-0000-0000000013b1')$$,
  '%not in this school%', 'an invite cannot point at another school''s class');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'not an email', 'teacher')$$,
  '%does not look like an email%', 'a bad email is refused');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'Admin-A@school.test', 'teacher')$$,
  '%cannot invite yourself%', 'nobody invites themselves');
select is((select count(*)::int from public.staff_invites where school_id = '10000000-0000-0000-0000-0000000013bb'), 0,
  'school admin A sees no invites from school B');

-- staff CSV
select throws_like($$select public.import_staff_invites('20000000-0000-0000-0000-0000000013bb',
    '[{"row": 2, "email": "x@school.test"}]', true)$$,
  '%Only a school admin%', 'the staff CSV cannot target another school''s event');
select is(public.import_staff_invites('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "email": "lee@school.test", "class_name": "mr. chen", "display_name": "Mr. Lee"},
    {"row": 3, "email": "LEE@school.test", "class_name": "Mr. Chen"},
    {"row": 4, "email": "kim@school.test"}
  ]$$, true),
  $${"ok": true, "dry_run": true, "problems": [], "invites": 2,
     "emails": ["kim@school.test", "lee@school.test"]}$$::jsonb,
  'a staff CSV dry run counts invites, one per person and class');
select is((select count(*)::int from public.staff_invites where email in ('lee@school.test', 'kim@school.test')), 0,
  'a staff CSV dry run writes nothing');
select is(public.import_staff_invites('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "email": "lee@school.test", "class_name": "Nobody's Class"},
    {"row": 3, "email": "nope"},
    {"row": 4, "email": "admin-a@school.test"},
    {"row": 5, "email": "ok@school.test", "class_name": "B1"}
  ]$$, false),
  $${"ok": false, "dry_run": false, "problems": [
     {"row": 2, "message": "Row 2: there is no class called Nobody's Class. Import the roster first, or fix the name."},
     {"row": 3, "message": "Row 3: nope does not look like an email address."},
     {"row": 4, "message": "Row 4 is your own email. You cannot invite yourself."},
     {"row": 5, "message": "Row 5: there is no class called B1. Import the roster first, or fix the name."}]}$$::jsonb,
  'staff CSV problems are reported by row, and another school''s class is not found');
select is(public.import_staff_invites('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "email": "lee@school.test", "class_name": "mr. chen", "display_name": "Mr. Lee"},
    {"row": 3, "email": "kim@school.test"}
  ]$$, false) ->> 'invites', '2', 'the staff CSV makes the invites');
select results_eq($$select email, role, display_name from public.staff_invites
                    where email in ('lee@school.test', 'kim@school.test') order by email$$,
  $$values ('kim@school.test'::text, 'teacher'::text, null::text), ('lee@school.test', 'teacher', 'Mr. Lee')$$,
  'staff CSV invites are always for teachers');

select lives_ok($$select public.cancel_invite((select id from public.staff_invites where email = 'kim@school.test'))$$,
  'an admin cancels an unused invite');
select is((select count(*)::int from public.staff_invites where email = 'kim@school.test'), 0, 'the invite is gone');

-- sign-off
select throws_like($$select public.approve_roster('20000000-0000-0000-0000-0000000013ab', true)$$,
  '%Add students%', 'an empty roster cannot be signed off');
select throws_like($$select public.approve_roster('20000000-0000-0000-0000-0000000013bb', true)$$,
  '%Only the school admin%', 'an admin cannot sign off another school''s roster');
select lives_ok($$select public.approve_roster('20000000-0000-0000-0000-0000000013aa', true)$$,
  'the school admin signs off the roster');
select results_eq($$select roster_approved_at is not null, roster_approved_by from public.events
                    where id = '20000000-0000-0000-0000-0000000013aa'$$,
  $$values (true, '00000000-0000-0000-0000-000000000aa0'::uuid)$$, 'sign-off records who and when');
select throws_ok($$update public.events set roster_approved_at = null where id = '20000000-0000-0000-0000-0000000013aa'$$,
  '42501', null, 'sign-off cannot be changed directly');
select lives_ok($$select public.approve_roster('20000000-0000-0000-0000-0000000013aa', false)$$,
  'the school admin reopens the roster');
select results_eq($$select roster_approved_at, roster_approved_by from public.events
                    where id = '20000000-0000-0000-0000-0000000013aa'$$,
  $$values (null::timestamptz, null::uuid)$$, 'reopening clears the sign-off');
reset role;

-- ------------------------------------------------------------------ teacher and parent
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ca0"}';
select is((select count(*)::int from public.staff_invites), 0, 'a teacher sees no invites');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'x@school.test', 'teacher')$$,
  '%Only a school admin%', 'a teacher cannot invite');
select throws_like($$select public.import_roster('20000000-0000-0000-0000-0000000013aa',
    '[{"first_name": "X", "last_name": "Y", "grade": 1, "class_name": "Ms. Rivera"}]', true)$$,
  '%Only the school admin%', 'a teacher cannot import a roster');
select throws_like($$select public.approve_roster('20000000-0000-0000-0000-0000000013aa', true)$$,
  '%Only the school admin%', 'a teacher cannot sign off the roster');
select throws_like($$select public.cancel_invite((select id from public.staff_invites limit 1))$$,
  '%not found%', 'a teacher cannot cancel an invite');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000fa0"}';
select is((select count(*)::int from public.staff_invites), 0, 'a parent sees no invites');
select throws_like($$select public.import_staff_invites('20000000-0000-0000-0000-0000000013aa',
    '[{"email": "x@school.test"}]', true)$$, '%Only a school admin%', 'a parent cannot import staff');
select is(public.claim_my_invites(), 0, 'someone with no invites claims nothing');
reset role;

-- ------------------------------------------------------------------ district admin
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000da0"}';
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'unconfirmed@school.test', 'admin')$$,
  'the district admin invites a school admin');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'y@school.test', 'admin',
    (select id from public.classes where name = 'Ms. Rivera'))$$,
  '%Only teachers are invited to a class%', 'a school admin invite has no class');
reset role;

-- An expired invite for the new teacher, to another school.
insert into public.staff_invites (school_id, email, role, expires_at) values
  ('10000000-0000-0000-0000-0000000013bb', 'new.teacher@school.test', 'teacher', now() - interval '1 day');

-- ------------------------------------------------------------------ claiming invites
-- Sessions signed in with an emailed code carry amr method "otp".
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ec0", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 0, 'an unconfirmed email claims nothing');
select is((select count(*)::int from public.school_staff
           where user_id = '00000000-0000-0000-0000-000000000ec0'), 0, 'and gets no role');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ee0", "amr": [{"method": "password", "timestamp": 1}]}';
select is(public.claim_my_invites(), 0, 'a password session claims nothing, even on a confirmed account');
select is((select count(*)::int from public.school_staff where user_id = auth.uid()), 0, 'and gets no role');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ee0", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 1, 'a confirmed email claims its open invite (any letter case)');
select results_eq($$select school_id, role from public.school_staff where user_id = auth.uid()$$,
  $$values ('10000000-0000-0000-0000-0000000013aa'::uuid, 'teacher'::text)$$,
  'the invite becomes a teacher role at the inviting school only, not the expired one');
select results_eq($$select c.name from public.class_teachers t join public.classes c on c.id = t.class_id
                    where t.user_id = auth.uid()$$,
  $$values ('Ms. Rivera'::text)$$, 'and the invite''s class');
select is((select display_name from public.profiles where id = auth.uid()), 'Ms. Rivera',
  'the invite''s name fills an empty profile name');
select is(public.claim_my_invites(), 0, 'claiming again does nothing');
select results_eq($$select first_name from public.students order by 1$$,
  $$values ('Ada'::text), ('Alan'), ('Grace')$$, 'the new teacher sees their class''s students');
reset role;

-- ------------------------------------------------------------------ removed staff stay removed
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000aa0"}';
select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Ms. Rivera",
     "teacher_email": "someone.else@school.test"}
  ]$$, true) -> 'teacher_emails_skipped',
  $$[{"class_name": "Ms. Rivera", "email": "someone.else@school.test"}]$$::jsonb,
  'a roster import invites teachers only to classes it creates, and lists the emails it skipped');
select throws_like($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'teacher-a@school.test', 'teacher')$$,
  '%already has this role%', 'inviting someone already on staff is refused');
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'new.teacher@school.test',
    'teacher', (select id from public.classes where name = 'Mr. Chen'))$$,
  'a teacher can be invited to a second class');
select lives_ok($$delete from public.school_staff where user_id = '00000000-0000-0000-0000-000000000ee0'$$,
  'the admin removes the teacher from staff');
select is((select count(*)::int from public.staff_invites
           where email = 'new.teacher@school.test' and accepted_at is null), 0,
  'removing someone from staff withdraws their open invites');
select is((select count(*)::int from public.class_teachers
           where user_id = '00000000-0000-0000-0000-000000000ee0'), 0,
  'and their class assignments');
select is(public.import_roster('20000000-0000-0000-0000-0000000013aa', $$[
    {"row": 2, "first_name": "Ada", "last_name": "Lovelace", "grade": 1, "class_name": "Ms. Rivera",
     "teacher_email": "new.teacher@school.test"}
  ]$$, false) ->> 'invites', '0', 're-importing an old file does not re-invite a removed teacher');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ee0", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 0, 'the removed teacher''s next sign-in claims nothing');
select is((select count(*)::int from public.students), 0, 'and they see no children');

-- Re-invited later to the school with no class, they do not get their old class back.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000aa0"}';
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'new.teacher@school.test', 'teacher')$$,
  'the admin deliberately re-invites the removed teacher, with no class');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000ee0", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 1, 'they accept it');
select is((select count(*)::int from public.students), 0, 'and still see none of their old class''s children');

-- Supabase Auth stores a random password hash even on accounts made by emailed code, so a
-- stored hash must not stop a claim.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000aa0"}';
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'squatted@school.test', 'teacher')$$,
  'an admin invites an address whose account has a stored password hash');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000e20", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 1, 'signed in by code, that account claims its invite');

-- An invite outlives nothing its sender lost: AA invites, then loses admin.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000aa0"}';
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'later@school.test', 'teacher',
    null, E'Ms. Later\uFEFF')$$, 'an admin invites someone, with a byte-order mark in the name');
select is((select display_name from public.staff_invites where email = 'later@school.test'), 'Ms. Later',
  'names are tidied of the same spaces the profile name rule rejects');
reset role;
delete from public.school_staff where user_id = '00000000-0000-0000-0000-000000000aa0';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000e10", "amr": [{"method": "otp", "timestamp": 1}]}';
select is(public.claim_my_invites(), 0, 'an invite from someone who is no longer an admin cannot be claimed');
reset role;

-- ------------------------------------------------------------------ deleting classes and events
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000da0"}';
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'lee@school.test', 'teacher',
    (select id from public.classes where name = 'Ms. Rivera'))$$, 'one teacher invited to two classes');
select lives_ok($$select public.invite_staff('10000000-0000-0000-0000-0000000013aa', 'lee@school.test', 'teacher')$$,
  'and to the school with no class');
select lives_ok($$delete from public.events where id = '20000000-0000-0000-0000-0000000013aa'$$,
  'deleting an event with invites to its classes works');
select is((select count(*)::int from public.staff_invites where email = 'lee@school.test'), 1,
  'the class invites go with the classes; the school-wide one stays');
reset role;

select * from finish();
rollback;
