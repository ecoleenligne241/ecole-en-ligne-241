-- Webmaster student directory: expose only school identity and enrolment history,
-- never grades, marks, averages, guardian contacts or private student records.
create or replace function private.webmaster_student_directory(p_academic_year text)
returns table(
  student_id uuid,
  student_number text,
  first_name text,
  last_name text,
  birth_date date,
  gender text,
  photo_url text,
  school_id uuid,
  school_name text,
  classroom_id uuid,
  class_name text,
  grade_level text,
  academic_year text,
  enrolled_at timestamptz,
  school_history jsonb
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if not private.is_webmaster_admin() then
    raise exception 'Accès réservé au Webmaster.' using errcode = '42501';
  end if;
  return query
  select
    st.id, st.student_number, st.first_name, st.last_name, st.birth_date,
    st.gender, st.photo_url, e.school_id, sch.name, e.classroom_id,
    coalesce(c.name, 'Classe non renseignée'), c.grade_level,
    e.academic_year, e.enrolled_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'school_id', he.school_id,
        'school_name', hs.name,
        'classroom_id', he.classroom_id,
        'class_name', hc.name,
        'grade_level', hc.grade_level,
        'academic_year', he.academic_year,
        'status', he.status,
        'enrolled_at', he.enrolled_at
      ) order by he.academic_year desc, he.enrolled_at desc)
      from public.student_enrollments he
      join public.schools hs on hs.id = he.school_id
      left join public.classrooms hc on hc.id = he.classroom_id
      where he.student_id = st.id
    ), '[]'::jsonb)
  from public.students st
  join public.student_enrollments e on e.student_id = st.id
  join public.schools sch on sch.id = e.school_id and sch.deleted_at is null
  left join public.classrooms c on c.id = e.classroom_id
  where e.status = 'active' and e.academic_year = p_academic_year
  order by sch.name, c.name, st.last_name, st.first_name;
end;
$$;
revoke all on function private.webmaster_student_directory(text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.webmaster_student_directory(text) to authenticated;

create or replace function public.webmaster_student_directory(p_academic_year text)
returns table(
  student_id uuid, student_number text, first_name text, last_name text,
  birth_date date, gender text, photo_url text, school_id uuid, school_name text,
  classroom_id uuid, class_name text, grade_level text, academic_year text,
  enrolled_at timestamptz, school_history jsonb
)
language sql
stable
security invoker
set search_path = pg_catalog, public, private
as $$ select * from private.webmaster_student_directory(p_academic_year); $$;
revoke all on function public.webmaster_student_directory(text) from public, anon;
grant execute on function public.webmaster_student_directory(text) to authenticated;
comment on function public.webmaster_student_directory(text) is
'Webmaster-only directory of active pupils by school/class with identity fields and enrolment history; excludes grades, marks, averages and guardian data.';
