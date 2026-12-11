-- Student identity, school enrollments, class assignments and role-scoped access.
create sequence if not exists public.student_number_seq;

create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  name text not null,
  grade_level text,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  unique (school_id, name)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_number text not null unique,
  first_name text not null,
  last_name text not null,
  birth_date date,
  gender text check (gender in ('female','male','other') or gender is null),
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.classroom_teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  classroom_id uuid not null,
  teacher_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete restrict,
  unique (classroom_id, teacher_user_id)
);

create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  school_id uuid not null references public.schools(id) on delete restrict,
  classroom_id uuid,
  academic_year text not null,
  status text not null default 'active' check (status in ('active','transferred','withdrawn','completed')),
  enrolled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (classroom_id, school_id) references public.classrooms(id, school_id) on delete restrict,
  unique (student_id, school_id, academic_year)
);

create or replace function public.generate_student_number()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  year_start integer;
  year_label text;
  serial_number bigint;
begin
  if new.student_number is not null and length(trim(new.student_number)) > 0 then
    raise exception 'Le numéro d’élève est généré automatiquement et ne peut pas être choisi.';
  end if;
  year_start := case when extract(month from current_date) >= 9
    then extract(year from current_date)::integer
    else extract(year from current_date)::integer - 1 end;
  year_label := year_start::text || '-' || (year_start + 1)::text;
  serial_number := nextval('public.student_number_seq');
  new.student_number := 'EEL-' || year_label || '-' || lpad(serial_number::text, 4, '0');
  return new;
end;
$$;

drop trigger if exists students_generate_number on public.students;
create trigger students_generate_number before insert on public.students
for each row execute function public.generate_student_number();

create index if not exists student_enrollments_school_year_idx on public.student_enrollments(school_id, academic_year, status);
create index if not exists student_enrollments_student_idx on public.student_enrollments(student_id);
create index if not exists student_enrollments_classroom_idx on public.student_enrollments(classroom_id);
create index if not exists classroom_teachers_user_idx on public.classroom_teachers(teacher_user_id, classroom_id);
create index if not exists students_name_idx on public.students(last_name, first_name);

alter table public.classrooms enable row level security;
alter table public.students enable row level security;
alter table public.classroom_teachers enable row level security;
alter table public.student_enrollments enable row level security;

create policy classrooms_read_by_school_role on public.classrooms for select to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff'))
  or exists (select 1 from public.classroom_teachers ct where ct.classroom_id=classrooms.id and ct.teacher_user_id=(select auth.uid()))
);

create policy classrooms_manage_by_school_admin on public.classrooms for all to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff'))
)
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff'))
);

create policy classroom_teachers_read_self_or_admin on public.classroom_teachers for select to authenticated
using (
  teacher_user_id=(select auth.uid()) or (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classroom_teachers.school_id and p.role in ('school_founder','school_director','school_staff'))
);

create policy classroom_teachers_manage_by_school_admin on public.classroom_teachers for all to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classroom_teachers.school_id and p.role in ('school_founder','school_director','school_staff'))
)
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=classroom_teachers.school_id and p.role in ('school_founder','school_director','school_staff'))
);

create policy enrollments_read_by_school_or_assigned_teacher on public.student_enrollments for select to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff'))
  or exists (select 1 from public.classroom_teachers ct where ct.classroom_id=student_enrollments.classroom_id and ct.teacher_user_id=(select auth.uid()))
);

create policy enrollments_insert_by_school_admin on public.student_enrollments for insert to authenticated
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff'))
);

create policy enrollments_update_by_school_admin on public.student_enrollments for update to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff'))
)
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff'))
);

create policy students_read_by_enrollment_scope on public.students for select to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.student_enrollments e where e.student_id=students.id)
);

create policy students_insert_by_school_admin on public.students for insert to authenticated
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id=(select auth.uid())
    and p.school_id is not null and p.role in ('school_founder','school_director','school_staff'))
);

create policy students_update_by_school_admin on public.students for update to authenticated
using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.student_enrollments e join public.profiles p on p.school_id=e.school_id
    where e.student_id=students.id and p.user_id=(select auth.uid()) and p.role in ('school_founder','school_director','school_staff'))
)
with check (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.student_enrollments e join public.profiles p on p.school_id=e.school_id
    where e.student_id=students.id and p.user_id=(select auth.uid()) and p.role in ('school_founder','school_director','school_staff'))
);

grant select, insert, update on public.classrooms to authenticated;
grant select, insert, update on public.classroom_teachers to authenticated;
grant select, insert, update on public.student_enrollments to authenticated;
grant select, insert, update on public.students to authenticated;
grant usage, select on sequence public.student_number_seq to authenticated;
