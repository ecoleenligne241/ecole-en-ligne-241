-- Web School 241: student discipline, appeals and transfers.
-- Additive migration: preserves student identities, enrollments history and Webmaster accounts.

create table if not exists public.student_disciplinary_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  enrollment_id uuid not null references public.student_enrollments(id) on delete restrict,
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year text not null,
  action_type text not null check (action_type in ('partial_exclusion','permanent_exclusion','convocation')),
  reason text not null check (length(trim(reason)) >= 5),
  starts_on date,
  ends_on date,
  meeting_at timestamptz,
  meeting_location text,
  status text not null default 'active' check (status in ('active','under_review','modified','cancelled','completed')),
  decision_note text,
  created_by uuid not null references auth.users(id) on delete restrict,
  decided_by uuid references auth.users(id) on delete restrict,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (action_type = 'partial_exclusion' and starts_on is not null and ends_on is not null and ends_on >= starts_on)
    or (action_type = 'permanent_exclusion')
    or (action_type = 'convocation' and meeting_at is not null)
  )
);

create table if not exists public.student_reenrollment_blocks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  academic_year text not null,
  school_id uuid not null references public.schools(id) on delete restrict,
  disciplinary_record_id uuid not null unique references public.student_disciplinary_records(id) on delete restrict,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (student_id, academic_year)
);

create table if not exists public.student_disciplinary_appeals (
  id uuid primary key default gen_random_uuid(),
  disciplinary_record_id uuid not null references public.student_disciplinary_records(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  school_id uuid not null references public.schools(id) on delete restrict,
  parent_user_id uuid not null references auth.users(id) on delete restrict,
  parent_message text not null check (length(trim(parent_message)) >= 5),
  parent_present boolean not null default false,
  meeting_at timestamptz,
  status text not null default 'pending' check (status in ('pending','accepted','refused','rescheduled')),
  decision_note text,
  decided_by uuid references auth.users(id) on delete restrict,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.student_transfer_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  from_school_id uuid not null references public.schools(id) on delete restrict,
  to_school_id uuid not null references public.schools(id) on delete restrict,
  from_enrollment_id uuid not null references public.student_enrollments(id) on delete restrict,
  to_enrollment_id uuid references public.student_enrollments(id) on delete restrict,
  academic_year text not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','completed','cancelled')),
  initiated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (from_school_id <> to_school_id)
);

create index if not exists student_disciplinary_school_year_idx
  on public.student_disciplinary_records(school_id, academic_year, created_at desc);
create index if not exists student_disciplinary_student_idx
  on public.student_disciplinary_records(student_id, created_at desc);
create index if not exists student_appeals_parent_idx
  on public.student_disciplinary_appeals(parent_user_id, created_at desc);
create index if not exists student_transfer_student_idx
  on public.student_transfer_records(student_id, academic_year);

alter table public.student_disciplinary_records enable row level security;
alter table public.student_reenrollment_blocks enable row level security;
alter table public.student_disciplinary_appeals enable row level security;
alter table public.student_transfer_records enable row level security;

drop policy if exists student_disciplinary_read_scope on public.student_disciplinary_records;
create policy student_disciplinary_read_scope on public.student_disciplinary_records
for select to authenticated using (
  exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.school_id = student_disciplinary_records.school_id
    and p.role in ('school_founder','school_director','school_staff'))
  or exists (select 1 from public.student_guardians g where g.student_id = student_disciplinary_records.student_id
    and g.school_id = student_disciplinary_records.school_id
    and g.parent_user_id = (select auth.uid()) and g.is_active = true)
  or (select private.is_webmaster_admin())
);

drop policy if exists student_appeals_read_scope on public.student_disciplinary_appeals;
create policy student_appeals_read_scope on public.student_disciplinary_appeals
for select to authenticated using (
  parent_user_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.school_id = student_disciplinary_appeals.school_id
    and p.role in ('school_founder','school_director'))
  or (select private.is_webmaster_admin())
);

drop policy if exists student_transfer_read_scope on public.student_transfer_records;
create policy student_transfer_read_scope on public.student_transfer_records
for select to authenticated using (
  exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.school_id in (student_transfer_records.from_school_id, student_transfer_records.to_school_id)
    and p.role in ('school_founder','school_director'))
  or (select private.is_webmaster_admin())
);

-- Re-enrolment blocks are deliberately not readable as a directory by other schools.
drop policy if exists student_reenrollment_block_admin_read on public.student_reenrollment_blocks;
create policy student_reenrollment_block_admin_read on public.student_reenrollment_blocks
for select to authenticated using (
  (select private.is_webmaster_admin())
  or exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.school_id = student_reenrollment_blocks.school_id
    and p.role in ('school_founder','school_director'))
);

revoke insert, update, delete on public.student_disciplinary_records from anon, authenticated;
revoke insert, update, delete on public.student_reenrollment_blocks from anon, authenticated;
revoke insert, update, delete on public.student_disciplinary_appeals from anon, authenticated;
revoke insert, update, delete on public.student_transfer_records from anon, authenticated;
grant select on public.student_disciplinary_records, public.student_disciplinary_appeals,
  public.student_transfer_records, public.student_reenrollment_blocks to authenticated;

create or replace function private.ws241_can_manage_student_discipline(p_school_id uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, private
as $$
  select coalesce((select private.is_webmaster_admin()), false)
    or exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
        and p.school_id = p_school_id
        and p.role in ('school_founder','school_director')
    );
$$;
revoke all on function private.ws241_can_manage_student_discipline(uuid) from public, anon;
grant execute on function private.ws241_can_manage_student_discipline(uuid) to authenticated, service_role;

create or replace function private.ws241_notify_student_guardians(
  p_student_id uuid, p_school_id uuid, p_type text, p_title text, p_message text, p_reference uuid
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
begin
  insert into public.notifications(user_id, school_id, notification_type, title, message, reference_id)
  select distinct g.parent_user_id, p_school_id, p_type, p_title, p_message, p_reference
  from public.student_guardians g
  where g.student_id = p_student_id and g.school_id = p_school_id
    and g.is_active = true and g.parent_user_id is not null;
end;
$$;
revoke all on function private.ws241_notify_student_guardians(uuid,uuid,text,text,text,uuid) from public, anon, authenticated;

create or replace function public.ws241_record_student_disciplinary_action(
  p_enrollment_id uuid,
  p_action_type text,
  p_reason text,
  p_starts_on date default null,
  p_ends_on date default null,
  p_meeting_at timestamptz default null,
  p_meeting_location text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_enrollment public.student_enrollments%rowtype;
  v_record_id uuid;
  v_school_name text;
begin
  select * into v_enrollment from public.student_enrollments
    where id = p_enrollment_id for update;
  if not found then raise exception 'Inscription introuvable.'; end if;
  if not private.ws241_can_manage_student_discipline(v_enrollment.school_id) then
    raise exception 'Décision réservée à la fondatrice ou au directeur autorisé.';
  end if;
  if p_action_type not in ('partial_exclusion','permanent_exclusion','convocation') then
    raise exception 'Type de décision invalide.';
  end if;
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Le motif détaillé est obligatoire.'; end if;
  if p_action_type = 'partial_exclusion' and (p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on) then
    raise exception 'La période d’exclusion partielle est invalide.';
  end if;
  if p_action_type = 'convocation' and p_meeting_at is null then
    raise exception 'La date et l’heure de convocation sont obligatoires.';
  end if;
  if v_enrollment.status not in ('active','suspended') then raise exception 'Cette inscription n’est plus active.'; end if;

  insert into public.student_disciplinary_records(
    student_id,enrollment_id,school_id,academic_year,action_type,reason,starts_on,ends_on,
    meeting_at,meeting_location,created_by
  ) values (
    v_enrollment.student_id,v_enrollment.id,v_enrollment.school_id,v_enrollment.academic_year,
    p_action_type,trim(p_reason),p_starts_on,p_ends_on,p_meeting_at,nullif(trim(p_meeting_location),''),
    auth.uid()
  ) returning id into v_record_id;

  if p_action_type = 'permanent_exclusion' then
    insert into public.student_reenrollment_blocks(student_id,academic_year,school_id,disciplinary_record_id,reason)
    values (v_enrollment.student_id,v_enrollment.academic_year,v_enrollment.school_id,v_record_id,trim(p_reason));
    update public.student_enrollments set status = 'withdrawn'
      where id = v_enrollment.id;
  end if;

  perform private.ws241_notify_student_guardians(
    v_enrollment.student_id,v_enrollment.school_id,'student_'||p_action_type,
    case p_action_type when 'partial_exclusion' then 'Exclusion temporaire' when 'permanent_exclusion' then 'Exclusion définitive' else 'Convocation de votre enfant' end,
    case p_action_type
      when 'partial_exclusion' then 'Une exclusion temporaire a été décidée du '||to_char(p_starts_on,'DD/MM/YYYY')||' au '||to_char(p_ends_on,'DD/MM/YYYY')||'. Motif : '||trim(p_reason)
      when 'permanent_exclusion' then 'Une exclusion définitive a été prononcée pour l’année scolaire '||v_enrollment.academic_year||'. Motif : '||trim(p_reason)
      else 'Vous êtes convoqué le '||to_char(p_meeting_at,'DD/MM/YYYY à HH24:MI')||coalesce(' à '||nullif(trim(p_meeting_location),''),'')||'. Motif : '||trim(p_reason)
    end,
    v_record_id
  );
  return v_record_id;
end;
$$;
revoke all on function public.ws241_record_student_disciplinary_action(uuid,text,text,date,date,timestamptz,text) from public, anon;
grant execute on function public.ws241_record_student_disciplinary_action(uuid,text,text,date,date,timestamptz,text) to authenticated;

create or replace function public.ws241_parent_request_disciplinary_review(
  p_disciplinary_record_id uuid, p_parent_message text
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_record public.student_disciplinary_records%rowtype; v_id uuid;
begin
  select * into v_record from public.student_disciplinary_records where id = p_disciplinary_record_id;
  if not found then raise exception 'Décision introuvable.'; end if;
  if not exists (select 1 from public.student_guardians g where g.student_id=v_record.student_id
    and g.school_id=v_record.school_id and g.parent_user_id=auth.uid() and g.is_active=true) then
    raise exception 'Seul le parent associé peut demander un réexamen.';
  end if;
  if length(trim(coalesce(p_parent_message,''))) < 5 then raise exception 'Expliquez votre demande.';
  end if;
  if v_record.action_type <> 'partial_exclusion' or v_record.status not in ('active','under_review') then
    raise exception 'Cette décision ne peut pas faire l’objet de cet ajournement.';
  end if;
  insert into public.student_disciplinary_appeals(
    disciplinary_record_id,student_id,school_id,parent_user_id,parent_message,parent_present,status
  ) values (v_record.id,v_record.student_id,v_record.school_id,auth.uid(),trim(p_parent_message),false,'pending')
  returning id into v_id;
  update public.student_disciplinary_records set status='under_review',updated_at=now() where id=v_record.id;
  insert into public.notifications(user_id,school_id,notification_type,title,message,reference_id)
  select p.user_id,v_record.school_id,'student_disciplinary_appeal','Demande de rencontre d’un parent',
    'Un parent demande un ajournement et souhaite être reçu en présence de l’administration.',v_id
  from public.profiles p where p.school_id=v_record.school_id and p.role in ('school_founder','school_director');
  return v_id;
end;
$$;
revoke all on function public.ws241_parent_request_disciplinary_review(uuid,text) from public, anon;
grant execute on function public.ws241_parent_request_disciplinary_review(uuid,text) to authenticated;

create or replace function public.ws241_decide_disciplinary_review(
  p_appeal_id uuid, p_decision text, p_decision_note text, p_parent_present boolean
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_appeal public.student_disciplinary_appeals%rowtype;
begin
  select * into v_appeal from public.student_disciplinary_appeals where id=p_appeal_id for update;
  if not found then raise exception 'Demande introuvable.'; end if;
  if not private.ws241_can_manage_student_discipline(v_appeal.school_id) then raise exception 'Accès refusé.'; end if;
  if p_decision not in ('accepted','refused','rescheduled') then raise exception 'Décision invalide.'; end if;
  if length(trim(coalesce(p_decision_note,''))) < 5 then raise exception 'Le compte rendu est obligatoire.'; end if;
  if p_decision='accepted' and not p_parent_present then raise exception 'Le parent doit être présent physiquement pour ajourner la sanction.'; end if;
  update public.student_disciplinary_appeals set status=p_decision,decision_note=trim(p_decision_note),
    parent_present=p_parent_present,decided_by=auth.uid(),decided_at=now() where id=p_appeal_id;
  update public.student_disciplinary_records set
    status=case when p_decision='accepted' then 'modified' when p_decision='refused' then 'active' else 'under_review' end,
    decision_note=trim(p_decision_note),decided_by=auth.uid(),decided_at=now(),updated_at=now()
    where id=v_appeal.disciplinary_record_id;
  insert into public.notifications(user_id,school_id,notification_type,title,message,reference_id)
  values(v_appeal.parent_user_id,v_appeal.school_id,'student_disciplinary_review_result',
    'Réponse à votre demande concernant votre enfant',trim(p_decision_note),p_appeal_id);
end;
$$;
revoke all on function public.ws241_decide_disciplinary_review(uuid,text,text,boolean) from public, anon;
grant execute on function public.ws241_decide_disciplinary_review(uuid,text,text,boolean) to authenticated;

create or replace function private.ws241_block_permanently_excluded_student()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_reason text;
begin
  select b.reason into v_reason from public.student_reenrollment_blocks b
  where b.student_id=new.student_id and b.academic_year=new.academic_year limit 1;
  if found then
    raise exception 'INSCRIPTION BLOQUÉE : cet enfant fait l’objet d’une exclusion définitive et ne peut être réinscrit dans aucune classe ou école du réseau pendant cette année scolaire. Motif : %',v_reason;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ws241_block_permanent_student_reenrollment on public.student_enrollments;
create trigger trg_ws241_block_permanent_student_reenrollment
before insert or update of status, student_id, academic_year on public.student_enrollments
for each row
when (new.status in ('active','suspended'))
execute function private.ws241_block_permanently_excluded_student();

-- Partial exclusion is time-bounded. This helper lets attendance/classroom workflows
-- check the restriction without changing or deleting the pupil's academic record.
create or replace function public.ws241_student_is_partially_excluded(p_student_id uuid, p_school_id uuid, p_on date default current_date)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, private
as $$
  select exists (
    select 1 from public.student_disciplinary_records r
    where r.student_id=p_student_id and r.school_id=p_school_id
      and r.action_type='partial_exclusion' and r.status in ('active','under_review')
      and p_on between r.starts_on and r.ends_on
  );
$$;
revoke all on function public.ws241_student_is_partially_excluded(uuid,uuid,date) from public, anon;
grant execute on function public.ws241_student_is_partially_excluded(uuid,uuid,date) to authenticated, service_role;


-- Attendance guard: a partially excluded pupil cannot be marked present in class
-- during the recorded exclusion window.
create or replace function private.ws241_guard_partial_exclusion_attendance()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
begin
  if new.arrival_status = 'present'
    and public.ws241_student_is_partially_excluded(new.student_id,new.school_id,new.attendance_date) then
    raise exception 'Accès en classe interdit : une exclusion partielle est en cours pour cet élève.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ws241_guard_partial_exclusion_attendance on public.attendance_records;
create trigger trg_ws241_guard_partial_exclusion_attendance
before insert or update of arrival_status, attendance_date on public.attendance_records
for each row execute function private.ws241_guard_partial_exclusion_attendance();

-- Transfers are two-step: the source school requests, the receiving school's
-- founder/director accepts and chooses the destination class.
create or replace function public.ws241_request_student_transfer(
  p_from_enrollment_id uuid, p_to_school_id uuid, p_reason text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_source public.student_enrollments%rowtype; v_id uuid; v_year text;
begin
  select * into v_source from public.student_enrollments where id=p_from_enrollment_id for update;
  if not found then raise exception 'Inscription source introuvable.'; end if;
  if not private.ws241_can_manage_student_discipline(v_source.school_id) then raise exception 'Demande réservée à la direction de l’établissement source.'; end if;
  if v_source.status not in ('active','suspended') then raise exception 'Seule une inscription active peut être transférée.'; end if;
  if p_to_school_id is null or p_to_school_id=v_source.school_id then raise exception 'Choisissez un autre établissement.'; end if;
  if not exists(select 1 from public.schools where id=p_to_school_id and status='active') then raise exception 'Établissement destinataire indisponible.'; end if;
  if exists(select 1 from public.student_reenrollment_blocks b where b.student_id=v_source.student_id and b.academic_year=v_source.academic_year) then
    raise exception 'Transfert impossible : une exclusion définitive bloque cet élève pour cette année scolaire.';
  end if;
  if exists(select 1 from public.student_enrollments e where e.student_id=v_source.student_id and e.school_id=p_to_school_id and e.academic_year=v_source.academic_year) then
    raise exception 'Cet élève possède déjà une inscription dans cet établissement pour cette année.';
  end if;
  insert into public.student_transfer_records(student_id,from_school_id,to_school_id,from_enrollment_id,academic_year,reason,initiated_by)
  values(v_source.student_id,v_source.school_id,p_to_school_id,v_source.id,v_source.academic_year,nullif(trim(p_reason),''),auth.uid())
  returning id into v_id;
  insert into public.notifications(user_id,school_id,notification_type,title,message,reference_id)
  select p.user_id,p_to_school_id,'student_transfer_request','Demande de transfert d’un élève',
    'Un établissement demande le transfert d’un élève. Consultez les demandes de transfert en attente.',v_id
  from public.profiles p where p.school_id=p_to_school_id and p.role in ('school_founder','school_director');
  return v_id;
end;
$$;
revoke all on function public.ws241_request_student_transfer(uuid,uuid,text) from public, anon;
grant execute on function public.ws241_request_student_transfer(uuid,uuid,text) to authenticated;

create or replace function public.ws241_decide_student_transfer(
  p_transfer_id uuid, p_decision text, p_target_classroom_id uuid default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_transfer public.student_transfer_records%rowtype; v_room public.classrooms%rowtype;
  v_capacity integer; v_count integer; v_new_enrollment uuid; v_source_parent record;
begin
  select * into v_transfer from public.student_transfer_records where id=p_transfer_id for update;
  if not found then raise exception 'Demande de transfert introuvable.'; end if;
  if not private.ws241_can_manage_student_discipline(v_transfer.to_school_id) then raise exception 'Décision réservée à la direction de l’établissement destinataire.'; end if;
  if v_transfer.status <> 'pending' then raise exception 'Cette demande a déjà été traitée.'; end if;
  if p_decision='refused' then
    update public.student_transfer_records set status='cancelled' where id=p_transfer_id;
    insert into public.notifications(user_id,school_id,notification_type,title,message,reference_id)
    select distinct g.parent_user_id,v_transfer.from_school_id,'student_transfer_refused','Transfert refusé',
      'La demande de transfert de votre enfant a été refusée par l’établissement destinataire.',p_transfer_id
    from public.student_guardians g where g.student_id=v_transfer.student_id and g.school_id=v_transfer.from_school_id and g.is_active=true;
    return null;
  end if;
  if p_decision <> 'accepted' or p_target_classroom_id is null then raise exception 'Choisissez une décision et une classe de destination.'; end if;
  if exists(select 1 from public.student_reenrollment_blocks b where b.student_id=v_transfer.student_id and b.academic_year=v_transfer.academic_year) then
    raise exception 'Transfert bloqué : exclusion définitive enregistrée pour cette année scolaire.';
  end if;
  select * into v_room from public.classrooms where id=p_target_classroom_id and school_id=v_transfer.to_school_id for update;
  if not found then raise exception 'Classe de destination introuvable.'; end if;
  v_capacity:=case when coalesce(v_room.seating_configured,false)
    then greatest(0,coalesce(v_room.individual_seat_count,0))+greatest(0,coalesce(v_room.bench_table_count,0))*greatest(0,coalesce(v_room.seats_per_bench,0))
    else greatest(0,coalesce(v_room.capacity,0)) end;
  if v_capacity<1 then raise exception 'La capacité de la classe destinataire doit être configurée.'; end if;
  select count(*)::integer into v_count from public.student_enrollments
    where school_id=v_transfer.to_school_id and classroom_id=p_target_classroom_id
      and academic_year=v_transfer.academic_year and status='active';
  if v_count>=v_capacity then raise exception 'La classe de destination est complète (%/%).',v_count,v_capacity; end if;
  insert into public.student_enrollments(student_id,school_id,classroom_id,academic_year,status)
  values(v_transfer.student_id,v_transfer.to_school_id,p_target_classroom_id,v_transfer.academic_year,'active')
  returning id into v_new_enrollment;
  update public.student_enrollments set status='transferred' where id=v_transfer.from_enrollment_id and status in ('active','suspended');
  update public.student_transfer_records set status='completed',to_enrollment_id=v_new_enrollment,completed_at=now() where id=p_transfer_id;
  -- Carry the linked parent relationship to the destination school without changing the parent's account.
  insert into public.student_guardians(student_id,parent_user_id,school_id,relationship,is_active,created_by)
  select g.student_id,g.parent_user_id,v_transfer.to_school_id,g.relationship,true,auth.uid()
  from public.student_guardians g
  where g.student_id=v_transfer.student_id and g.school_id=v_transfer.from_school_id and g.is_active=true
    and not exists(select 1 from public.student_guardians x where x.student_id=g.student_id and x.parent_user_id=g.parent_user_id and x.school_id=v_transfer.to_school_id);
  perform private.ws241_notify_student_guardians(v_transfer.student_id,v_transfer.to_school_id,'student_transfer_completed',
    'Transfert scolaire confirmé','Le transfert de votre enfant vers un nouvel établissement a été accepté. Nouvelle classe : '||v_room.name||'.',p_transfer_id);
  return v_new_enrollment;
end;
$$;
revoke all on function public.ws241_decide_student_transfer(uuid,text,uuid) from public, anon;
grant execute on function public.ws241_decide_student_transfer(uuid,text,uuid) to authenticated;

-- Only school leadership and the global Webmaster can inspect disciplinary history.
drop policy if exists student_disciplinary_read_scope on public.student_disciplinary_records;
create policy student_disciplinary_read_scope on public.student_disciplinary_records
for select to authenticated using (
  exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.school_id = student_disciplinary_records.school_id
    and p.role in ('school_founder','school_director'))
  or exists (select 1 from public.student_guardians g where g.student_id = student_disciplinary_records.student_id
    and g.school_id = student_disciplinary_records.school_id
    and g.parent_user_id = (select auth.uid()) and g.is_active = true)
  or (select private.is_webmaster_admin())
);

-- Exceptional reversal is reserved to the global Webmaster and is fully audited.
create or replace function public.ws241_webmaster_reverse_permanent_exclusion(
  p_disciplinary_record_id uuid, p_reason text
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare v_record public.student_disciplinary_records%rowtype;
begin
  if not coalesce((select private.is_webmaster_admin()),false) then
    raise exception 'Cette opération est réservée au Webmaster global.';
  end if;
  if length(trim(coalesce(p_reason,''))) < 10 then
    raise exception 'Une justification détaillée est obligatoire.';
  end if;
  select * into v_record from public.student_disciplinary_records
    where id=p_disciplinary_record_id for update;
  if not found or v_record.action_type <> 'permanent_exclusion' then
    raise exception 'Décision d’exclusion définitive introuvable.';
  end if;
  delete from public.student_reenrollment_blocks where disciplinary_record_id=v_record.id;
  update public.student_disciplinary_records set status='cancelled',
    decision_note='Annulation exceptionnelle par le Webmaster : '||trim(p_reason),
    decided_by=auth.uid(),decided_at=now(),updated_at=now()
    where id=v_record.id;
  update public.student_enrollments set status='active'
    where id=v_record.enrollment_id and status='withdrawn';
  perform private.ws241_notify_student_guardians(v_record.student_id,v_record.school_id,
    'student_permanent_exclusion_reversed','Réexamen de la décision d’exclusion',
    'La décision d’exclusion définitive a été annulée. Motif : '||trim(p_reason),v_record.id);
end;
$$;
revoke all on function public.ws241_webmaster_reverse_permanent_exclusion(uuid,text) from public, anon;
grant execute on function public.ws241_webmaster_reverse_permanent_exclusion(uuid,text) to authenticated;
