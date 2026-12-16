create or replace function public.ws241_create_student_enrollment(
  p_school_id uuid,
  p_classroom_id uuid,
  p_academic_year text,
  p_first_name text,
  p_last_name text,
  p_birth_date date default null,
  p_gender text default null
)
returns table(student_id uuid, student_number text, classroom_name text, enrolled_count integer, capacity integer)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_room public.classrooms%rowtype;
  v_capacity integer;
  v_count integer;
  v_student_id uuid;
  v_student_number text;
begin
  if p_school_id is null or p_classroom_id is null then
    raise exception 'Établissement ou classe manquant.';
  end if;
  select * into v_room
  from public.classrooms
  where id = p_classroom_id and school_id = p_school_id
  for update;
  if not found then
    raise exception 'Classe introuvable dans cet établissement.';
  end if;
  if coalesce(v_room.seating_configured, false) then
    v_capacity := greatest(0, coalesce(v_room.individual_seat_count, 0))
      + greatest(0, coalesce(v_room.bench_table_count, 0))
        * greatest(0, coalesce(v_room.seats_per_bench, 0));
  else
    v_capacity := greatest(0, coalesce(v_room.capacity, 0));
  end if;
  if v_capacity < 1 then
    raise exception 'La capacité de cette classe n’est pas configurée. La direction doit renseigner les places physiques avant toute inscription.';
  end if;
  select count(*)::integer into v_count
  from public.student_enrollments
  where school_id = p_school_id
    and classroom_id = p_classroom_id
    and academic_year = p_academic_year
    and status = 'active';
  if v_count >= v_capacity then
    raise exception 'Cette classe est complète (%/% places). Choisissez une autre classe.', v_count, v_capacity;
  end if;
  insert into public.students(first_name, last_name, birth_date, gender)
  values (trim(p_first_name), trim(p_last_name), p_birth_date, p_gender)
  returning id, students.student_number into v_student_id, v_student_number;
  insert into public.student_enrollments(student_id, school_id, classroom_id, academic_year, status)
  values (v_student_id, p_school_id, p_classroom_id, p_academic_year, 'active');
  return query select v_student_id, v_student_number, v_room.name, v_count + 1, v_capacity;
end;
$$;
revoke all on function public.ws241_create_student_enrollment(uuid,uuid,text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.ws241_create_student_enrollment(uuid,uuid,text,text,text,date,text) to service_role;
