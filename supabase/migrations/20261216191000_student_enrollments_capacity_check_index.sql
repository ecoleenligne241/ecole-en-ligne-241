create index if not exists student_enrollments_capacity_check_idx
on public.student_enrollments (school_id, classroom_id, academic_year, status);