-- Web School 241: matricules provinciaux validés par GPS et abonnement avec contrôle Webmaster.
alter table public.schools add column if not exists province_code text,add column if not exists school_login_code text,add column if not exists location_status text not null default 'pending';
create unique index if not exists schools_school_login_code_uidx on public.schools(school_login_code) where school_login_code is not null;
create table if not exists private.school_province_counters(province_code text primary key check(province_code ~ '^G[1-9]$'),last_number integer not null check(last_number between 0 and 25974));
revoke all on private.school_province_counters from public,anon,authenticated;
create or replace function private.school_province_suffix(p_number integer) returns text language plpgsql immutable set search_path='' as $$
declare n integer:=p_number-1; letter_index integer; number_part integer;
begin if p_number<1 or p_number>25974 then raise exception 'La capacité des matricules provinciaux est atteinte.'; end if;
letter_index:=n/999;number_part:=(n%999)+1;return lpad(number_part::text,3,'0')||chr(65+letter_index);end $$;
create or replace function private.assign_school_code() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.created_at is null then new.created_at:=now();end if;new.school_code:=null;new.school_login_code:=null;new.province_code:=null;new.location_status:='pending';new.latitude:=null;new.longitude:=null;new.gps_captured_at:=null;return new;end $$;
revoke all on function private.assign_school_code() from public,anon,authenticated;
drop trigger if exists schools_assign_school_code on public.schools;
create trigger schools_assign_school_code before insert on public.schools for each row execute function private.assign_school_code();
create or replace function public.finalize_school_location(p_school_id uuid,p_latitude double precision,p_longitude double precision,p_province_code text,p_actor_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_role text;v_code text;v_short text;v_date date;v_number integer;
begin select role into v_role from public.profiles where user_id=p_actor_id and school_id=p_school_id;
if v_role<>'school_founder' then raise exception 'Seul le compte fondateur peut valider la localisation sur place.' using errcode='42501';end if;
if p_province_code !~ '^G[1-9]$' or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then raise exception 'Coordonnées GPS ou code provincial invalides.' using errcode='22023';end if;
perform 1 from public.schools where id=p_school_id and deleted_at is null for update;if not found then raise exception 'Établissement introuvable.';end if;
if exists(select 1 from public.schools where id=p_school_id and school_login_code is not null) then raise exception 'La localisation et le matricule de cet établissement sont déjà validés.';end if;
insert into private.school_province_counters(province_code,last_number) values(p_province_code,1) on conflict(province_code) do update set last_number=private.school_province_counters.last_number+1 returning last_number into v_number;
v_short:=p_province_code||'-'||private.school_province_suffix(v_number);select (created_at at time zone 'Africa/Libreville')::date into v_date from public.schools where id=p_school_id;
v_code:='EEL-'||to_char(v_date,'YYYYMMDD')||'-'||v_short;
update public.schools set latitude=p_latitude,longitude=p_longitude,gps_captured_at=now(),province_code=p_province_code,school_login_code=v_short,school_code=v_code,location_status='verified',updated_at=now() where id=p_school_id;
return jsonb_build_object('success',true,'school_code',v_code,'school_login_code',v_short,'province_code',p_province_code);end $$;
revoke all on function public.finalize_school_location(uuid,double precision,double precision,text,uuid) from public,anon,authenticated;
grant execute on function public.finalize_school_location(uuid,double precision,double precision,text,uuid) to service_role;
insert into private.school_province_counters(province_code,last_number) values('G1',1) on conflict(province_code) do update set last_number=greatest(private.school_province_counters.last_number,1);
update public.schools set province_code='G1',school_login_code='G1-001A',school_code='EEL-'||to_char(created_at at time zone 'Africa/Libreville','YYYYMMDD')||'-G1-001A',location_status='verified' where id='b75f9838-7954-4695-a115-d31685f234a4' and latitude is not null and longitude is not null;
create table if not exists public.school_subscriptions(id uuid primary key default gen_random_uuid(),school_id uuid not null unique references public.schools(id) on delete cascade,trial_ends_at timestamptz not null,next_due_at timestamptz not null,grace_until date not null,paid_until timestamptz,status text not null default 'trial' check(status in('trial','paid','unpaid','restricted')),last_declaration_id uuid,last_paid_at timestamptz,confirmed_by uuid references auth.users(id),confirmed_at timestamptz,updated_at timestamptz not null default now(),created_at timestamptz not null default now());
create table if not exists public.school_payment_declarations(id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete cascade,declared_by uuid not null references auth.users(id),declared_at timestamptz not null default now(),status text not null default 'pending' check(status in('pending','not_received','confirmed')),reviewed_by uuid references auth.users(id),reviewed_at timestamptz,note text);
create index if not exists school_payment_declarations_school_idx on public.school_payment_declarations(school_id,declared_at desc);
alter table public.school_subscriptions drop constraint if exists school_subscriptions_last_declaration_fkey;
alter table public.school_subscriptions add constraint school_subscriptions_last_declaration_fkey foreign key(last_declaration_id) references public.school_payment_declarations(id) on delete set null;
with due as (
 select s.id,(s.created_at at time zone 'Africa/Libreville')::date+100 as due_date
 from public.schools s where s.deleted_at is null
)
insert into public.school_subscriptions(school_id,trial_ends_at,next_due_at,grace_until,status)
select id,((due_date+1)::timestamp at time zone 'Africa/Libreville'),
 ((due_date+1)::timestamp at time zone 'Africa/Libreville'),
 case when extract(day from due_date)::integer<=10
 then (date_trunc('month',due_date::timestamp)::date+9)
 else (date_trunc('month',due_date::timestamp)+interval '1 month'+interval '9 days')::date end,
 case when now()<((due_date+1)::timestamp at time zone 'Africa/Libreville') then 'trial' else 'unpaid' end
from due on conflict(school_id) do nothing;

create or replace function private.initialize_school_subscription()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_due_date date; v_due timestamptz; v_grace date;
begin
 v_due_date:=(new.created_at at time zone 'Africa/Libreville')::date+100;
 v_due:=((v_due_date+1)::timestamp at time zone 'Africa/Libreville');
 v_grace:=case when extract(day from v_due_date)::integer<=10
   then (date_trunc('month',v_due_date::timestamp)::date+9)
   else (date_trunc('month',v_due_date::timestamp)+interval '1 month'+interval '9 days')::date end;
 insert into public.school_subscriptions(school_id,trial_ends_at,next_due_at,grace_until,status)
 values(new.id,v_due,v_due,v_grace,'trial')
 on conflict(school_id) do nothing;
 return new;
end;
$function$;
revoke all on function private.initialize_school_subscription() from public,anon,authenticated;
drop trigger if exists schools_initialize_subscription on public.schools;
create trigger schools_initialize_subscription after insert on public.schools
for each row execute function private.initialize_school_subscription();

alter table public.school_subscriptions enable row level security;alter table public.school_payment_declarations enable row level security;
drop policy if exists school_subscriptions_read_scope on public.school_subscriptions;
create policy school_subscriptions_read_scope on public.school_subscriptions for select to authenticated using((select private.is_webmaster_admin()) or exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_subscriptions.school_id));
drop policy if exists school_payment_declarations_read_scope on public.school_payment_declarations;
create policy school_payment_declarations_read_scope on public.school_payment_declarations for select to authenticated using((select private.is_webmaster_admin()) or exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=school_payment_declarations.school_id));
grant select on public.school_subscriptions,public.school_payment_declarations to authenticated;
create table if not exists private.school_subscription_reminder_log(school_id uuid not null references public.schools(id) on delete cascade,reminder_date date not null,reminder_day integer not null,created_at timestamptz not null default now(),primary key(school_id,reminder_date));
revoke all on private.school_subscription_reminder_log from public,anon,authenticated;
create or replace function private.school_subscription_write_allowed(p_school_id uuid) returns boolean language sql stable security definer set search_path='' as $$
select coalesce((select status in('trial','paid') or (status='unpaid' and (now() at time zone 'Africa/Libreville')::date<=grace_until+10) from public.school_subscriptions where school_id=p_school_id),true);$$;
revoke all on function private.school_subscription_write_allowed(uuid) from public,anon;grant execute on function private.school_subscription_write_allowed(uuid) to authenticated,service_role;
create or replace function private.enforce_school_subscription_write() returns trigger language plpgsql set search_path='' as $$
declare v_school_id uuid;begin if current_user in('postgres','service_role') or current_setting('role',true)='service_role' then if tg_op='DELETE' then return old;else return new;end if;end if;
if tg_op='DELETE' then v_school_id:=(to_jsonb(old)->>'school_id')::uuid;else v_school_id:=(to_jsonb(new)->>'school_id')::uuid;end if;
if v_school_id is not null and not private.school_subscription_write_allowed(v_school_id) then raise exception 'Abonnement non régularisé : les ajouts et modifications sont temporairement verrouillés. Consultez le rappel de paiement.' using errcode='42501';end if;
if tg_op='DELETE' then return old;else return new;end if;end $$;
do $$ declare r record;begin for r in select c.table_schema,c.table_name from information_schema.columns c where c.table_schema='public' and c.column_name='school_id' and c.table_name not in('notifications','support_requests','password_reset_audit','password_reset_codes','commercial_agent_origin_penalties','commercial_agent_school_origins','platform_capacity_snapshots','platform_payments','platform_storage_allocation_events','school_status_events','school_subscriptions','school_payment_declarations','school_subscription_reminder_log','profiles') loop
execute format('drop trigger if exists enforce_school_subscription_write on %I.%I',r.table_schema,r.table_name);
execute format('create trigger enforce_school_subscription_write before insert or update or delete on %I.%I for each row execute function private.enforce_school_subscription_write()',r.table_schema,r.table_name);end loop;end $$;
create or replace function private.enforce_profile_photo_subscription_write() returns trigger language plpgsql set search_path='' as $$
begin if(old.avatar_url is distinct from new.avatar_url or old.cover_url is distinct from new.cover_url) and old.school_id is not null and not(current_user in('postgres','service_role') or current_setting('role',true)='service_role') and not private.school_subscription_write_allowed(old.school_id) then raise exception 'Abonnement non régularisé : la modification des photos est temporairement verrouillée.' using errcode='42501';end if;return new;end $$;
drop trigger if exists enforce_profile_photo_subscription_write on public.profiles;
create trigger enforce_profile_photo_subscription_write before update on public.profiles for each row execute function private.enforce_profile_photo_subscription_write();
create or replace function private.enforce_school_storage_subscription_write() returns trigger language plpgsql set search_path='' as $$
declare v_school_id uuid;v_owner uuid;v_path text;begin if current_user in('postgres','service_role') or current_setting('role',true)='service_role' then if tg_op='DELETE' then return old;else return new;end if;end if;
if tg_op='DELETE' then v_owner:=old.owner;v_path:=old.name;else v_owner:=new.owner;v_path:=new.name;end if;
if v_owner is not null then select school_id into v_school_id from public.profiles where user_id=v_owner;end if;
if v_school_id is null then begin v_school_id:=split_part(v_path,'/',1)::uuid;exception when others then v_school_id:=null;end;end if;
if v_school_id is not null and not private.school_subscription_write_allowed(v_school_id) then raise exception 'Abonnement non régularisé : les téléversements sont temporairement verrouillés.' using errcode='42501';end if;
if tg_op='DELETE' then return old;else return new;end if;end $$;
drop trigger if exists enforce_school_storage_subscription_write on storage.objects;
create trigger enforce_school_storage_subscription_write before insert or update or delete on storage.objects for each row execute function private.enforce_school_storage_subscription_write();
create or replace function private.process_school_subscription_reminders() returns void language plpgsql security definer set search_path='' as $$
declare v_today date:=(now() at time zone 'Africa/Libreville')::date;v_day integer;begin v_day:=extract(day from v_today)::integer;
update public.school_subscriptions set status='unpaid',updated_at=now() where status='trial' and trial_ends_at<=now();
update public.school_subscriptions set status='unpaid',updated_at=now() where status='paid' and paid_until is not null and paid_until<=now();
update public.school_subscriptions set status='restricted',updated_at=now() where status='unpaid' and v_today>grace_until+10;
if v_day not in(8,10,11,12,13,14,15,16,17,18,19,20) then return;end if;
with inserted as(insert into private.school_subscription_reminder_log(school_id,reminder_date,reminder_day) select sub.school_id,v_today,v_day from public.school_subscriptions sub where sub.status in('unpaid','restricted') and sub.next_due_at<=now() on conflict do nothing returning school_id)
insert into public.notifications(user_id,school_id,notification_type,title,message,reference_id)
select distinct p.user_id,sub.school_id,'school_subscription_reminder',case when v_day=8 then 'Rappel : abonnement à régulariser' when v_day=10 then 'Échéance : abonnement Web School 241' else 'Relance : abonnement toujours impayé' end,
case when v_day=8 then 'Votre abonnement est à régulariser. Merci de prévoir le règlement auprès du Webmaster.' when v_day=10 then 'Votre abonnement arrive à échéance de grâce. Appuyez sur « Régulariser mon abonnement » pour signaler votre régularisation.' else 'Votre abonnement reste en attente de régularisation. Merci de contacter le Webmaster et de signaler votre paiement dans votre espace.' end,null
from inserted i join public.school_subscriptions sub on sub.school_id=i.school_id join public.profiles p on p.school_id=sub.school_id
where p.role in('school_founder','school_director') or exists(select 1 from public.staff_assignments sa where sa.school_id=p.school_id and sa.user_id=p.user_id and sa.is_active=true and coalesce(sa.position_title,'')~*'(trésor|tresor|comptab|secrét|secretar)');end $;
revoke all on function private.process_school_subscription_reminders() from public,anon,authenticated;
select cron.unschedule(jobid) from cron.job where jobname='ws241-school-subscription-reminders';
select cron.schedule('ws241-school-subscription-reminders','0 7 * * *','select private.process_school_subscription_reminders()');
