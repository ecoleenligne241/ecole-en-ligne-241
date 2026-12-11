-- Espaces de travail scolaires : comptabilité, stock, notes et appréciations.
-- Chaque ligne est isolée par school_id et protégée par RLS.
create table if not exists public.school_cash_entries (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 entry_type text not null check (entry_type in ('income','expense')), category text not null default 'Autre',
 description text not null, amount_cfa integer not null check (amount_cfa > 0), payment_method text not null default 'cash',
 reference text, occurred_at timestamptz not null default now(), created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists school_cash_entries_school_date_idx on public.school_cash_entries(school_id, occurred_at desc);
alter table public.school_cash_entries enable row level security;
drop policy if exists school_cash_entries_read on public.school_cash_entries;
create policy school_cash_entries_read on public.school_cash_entries for select to authenticated using (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_cash_entries.school_id and p.role in ('school_founder','school_director','school_staff'))
);
drop policy if exists school_cash_entries_write on public.school_cash_entries;
create policy school_cash_entries_write on public.school_cash_entries for all to authenticated using (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_cash_entries.school_id and p.role in ('school_founder','school_director','school_staff'))
) with check (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_cash_entries.school_id and p.role in ('school_founder','school_director','school_staff')) and created_by=(select auth.uid())
);
create table if not exists public.school_inventory_items (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 item_name text not null, unit text not null default 'unité', quantity_purchased numeric(12,2) not null default 0 check(quantity_purchased>=0),
 quantity_sold numeric(12,2) not null default 0 check(quantity_sold>=0), unit_price_cfa integer not null default 0 check(unit_price_cfa>=0),
 updated_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), check(quantity_sold<=quantity_purchased)
);
create index if not exists school_inventory_items_school_idx on public.school_inventory_items(school_id,item_name);
alter table public.school_inventory_items enable row level security;
drop policy if exists school_inventory_items_manage on public.school_inventory_items;
create policy school_inventory_items_manage on public.school_inventory_items for all to authenticated using (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_inventory_items.school_id and p.role in ('school_founder','school_director','school_staff'))
) with check (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_inventory_items.school_id and p.role in ('school_founder','school_director','school_staff')) and updated_by=(select auth.uid())
);
create table if not exists public.student_grades (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 student_id uuid not null references public.students(id) on delete cascade, classroom_id uuid references public.classrooms(id) on delete set null,
 teacher_user_id uuid not null default auth.uid() references auth.users(id), subject text not null, assessment text not null default 'Évaluation',
 grade numeric(6,2) not null check(grade>=0), max_grade numeric(6,2) not null default 20 check(max_grade>0 and grade<=max_grade),
 coefficient numeric(6,2) not null default 1 check(coefficient>0), grade_date date not null default current_date, comment text,
 created_at timestamptz not null default now()
);
create index if not exists student_grades_student_date_idx on public.student_grades(student_id,grade_date desc);
alter table public.student_grades enable row level security;
drop policy if exists student_grades_read_scope on public.student_grades;
create policy student_grades_read_scope on public.student_grades for select to authenticated using (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_grades.school_id and p.role in ('school_founder','school_director','school_staff'))
 or exists(select 1 from public.classroom_teachers ct where ct.classroom_id=student_grades.classroom_id and ct.teacher_user_id=(select auth.uid()))
 or exists(select 1 from public.student_guardians g where g.student_id=student_grades.student_id and g.school_id=student_grades.school_id and g.parent_user_id=(select auth.uid()) and g.is_active)
);
drop policy if exists student_grades_insert_scope on public.student_grades;
create policy student_grades_insert_scope on public.student_grades for insert to authenticated with check (
 teacher_user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_grades.school_id and p.role in ('school_founder','school_director','school_staff','teacher'))
 and (classroom_id is null or exists(select 1 from public.classroom_teachers ct where ct.classroom_id=student_grades.classroom_id and ct.teacher_user_id=(select auth.uid())) or exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_grades.school_id and p.role in ('school_founder','school_director','school_staff')))
);
create table if not exists public.student_appreciations (
 id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
 student_id uuid not null references public.students(id) on delete cascade, classroom_id uuid references public.classrooms(id) on delete set null,
 teacher_user_id uuid not null default auth.uid() references auth.users(id), appreciation_type text not null default 'pedagogique'
 check(appreciation_type in ('pedagogique','comportement','encouragement','incident')), observation text not null, context text,
 advice_to_parent text, observed_at date not null default current_date, share_with_parent boolean not null default true,
 created_at timestamptz not null default now()
);
create index if not exists student_appreciations_student_date_idx on public.student_appreciations(student_id,observed_at desc);
alter table public.student_appreciations enable row level security;
drop policy if exists student_appreciations_read_scope on public.student_appreciations;
create policy student_appreciations_read_scope on public.student_appreciations for select to authenticated using (
 exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_appreciations.school_id and p.role in ('school_founder','school_director','school_staff'))
 or exists(select 1 from public.classroom_teachers ct where ct.classroom_id=student_appreciations.classroom_id and ct.teacher_user_id=(select auth.uid()))
 or (share_with_parent and exists(select 1 from public.student_guardians g where g.student_id=student_appreciations.student_id and g.school_id=student_appreciations.school_id and g.parent_user_id=(select auth.uid()) and g.is_active))
);
drop policy if exists student_appreciations_insert_scope on public.student_appreciations;
create policy student_appreciations_insert_scope on public.student_appreciations for insert to authenticated with check (
 teacher_user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_appreciations.school_id and p.role in ('school_founder','school_director','school_staff','teacher'))
 and (classroom_id is null or exists(select 1 from public.classroom_teachers ct where ct.classroom_id=student_appreciations.classroom_id and ct.teacher_user_id=(select auth.uid())) or exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_appreciations.school_id and p.role in ('school_founder','school_director','school_staff')))
);
grant select,insert,update,delete on public.school_cash_entries,public.school_inventory_items to authenticated;
grant select,insert on public.student_grades,public.student_appreciations to authenticated;
