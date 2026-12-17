-- Réseau d’amitié universel : consentement explicite, indépendant des droits métier.
create table if not exists public.ws241_friendships (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted')),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 constraint ws241_friendships_no_self check (requester_id <> recipient_id),
 constraint ws241_friendships_pair_unique unique (requester_id,recipient_id)
);
create index if not exists ws241_friendships_recipient_status_idx on public.ws241_friendships(recipient_id,status,created_at desc);
create index if not exists ws241_friendships_requester_status_idx on public.ws241_friendships(requester_id,status,created_at desc);

create table if not exists public.ws241_user_presence (
 user_id uuid primary key references auth.users(id) on delete cascade,
 last_seen_at timestamptz not null default now()
);
create table if not exists public.ws241_profile_likes (
 user_id uuid not null references auth.users(id) on delete cascade,
 liked_user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,liked_user_id),
 check(user_id <> liked_user_id)
);
alter table public.ws241_friendships enable row level security;
alter table public.ws241_user_presence enable row level security;
alter table public.ws241_profile_likes enable row level security;
revoke all on public.ws241_friendships,public.ws241_user_presence,public.ws241_profile_likes from public,anon,authenticated;

create or replace function public.ws241_heartbeat()
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 insert into public.ws241_user_presence(user_id,last_seen_at) values(auth.uid(),now())
 on conflict(user_id) do update set last_seen_at=excluded.last_seen_at;
end; $$;

create or replace function public.ws241_send_friend_request(p_target uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_me uuid:=auth.uid(); v_pair public.ws241_friendships%rowtype;
begin
 if v_me is null then raise exception 'Connexion requise.'; end if;
 if p_target is null or p_target=v_me then raise exception 'Cette demande ne peut pas être envoyée.'; end if;
 if not exists(select 1 from public.profiles where user_id=p_target) then raise exception 'Profil introuvable.'; end if;
 select * into v_pair from public.ws241_friendships
 where (requester_id=v_me and recipient_id=p_target) or (requester_id=p_target and recipient_id=v_me)
 for update;
 if found and v_pair.status='accepted' then raise exception 'Vous êtes déjà amis.'; end if;
 if found and v_pair.status='pending' then
  if v_pair.recipient_id=v_me then raise exception 'Cette personne vous a déjà envoyé une demande : consultez les demandes reçues.'; end if;
  raise exception 'Une demande est déjà en attente.';
 end if;
 delete from public.ws241_friendships where (requester_id=v_me and recipient_id=p_target) or (requester_id=p_target and recipient_id=v_me);
 insert into public.ws241_friendships(requester_id,recipient_id) values(v_me,p_target);
end; $$;

create or replace function public.ws241_respond_friend_request(p_requester uuid,p_accept boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 if p_accept then
  update public.ws241_friendships set status='accepted',responded_at=now()
   where requester_id=p_requester and recipient_id=auth.uid() and status='pending';
  if not found then raise exception 'Cette demande n’est plus disponible.'; end if;
 else
  delete from public.ws241_friendships where requester_id=p_requester and recipient_id=auth.uid() and status='pending';
  if not found then raise exception 'Cette demande n’est plus disponible.'; end if;
 end if;
end; $$;

create or replace function public.ws241_cancel_friend_request(p_recipient uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 delete from public.ws241_friendships where requester_id=auth.uid() and recipient_id=p_recipient and status='pending';
 if not found then raise exception 'Cette demande ne peut plus être annulée.'; end if;
end; $$;

create or replace function public.ws241_remove_friend(p_target uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 delete from public.ws241_friendships
 where status='accepted' and ((requester_id=auth.uid() and recipient_id=p_target) or (requester_id=p_target and recipient_id=auth.uid()));
 if not found then raise exception 'Cette personne ne figure plus dans vos amis.'; end if;
end; $$;

create or replace function public.ws241_list_friend_requests()
returns table(requester_id uuid,display_name text,first_name text,last_name text,role text,school_name text,position_title text,avatar_url text)
language sql stable security definer set search_path=''
as $$
 select p.user_id,p.display_name,p.first_name,p.last_name,p.role,s.name,
  coalesce(sa.position_title,case p.role when 'school_founder' then 'Fondateur / Fondatrice' when 'school_director' then 'Direction' else p.role end),p.avatar_url
 from public.ws241_friendships f join public.profiles p on p.user_id=f.requester_id
 left join public.schools s on s.id=p.school_id
 left join lateral(select string_agg(distinct a.position_title,', ' order by a.position_title) position_title from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p.school_id and a.is_active and a.ended_at is null) sa on true
 where f.recipient_id=auth.uid() and f.status='pending' order by f.created_at desc;
$$;

create or replace function public.ws241_list_sent_friend_requests()
returns table(recipient_id uuid,display_name text,first_name text,last_name text,role text,school_name text,position_title text,avatar_url text)
language sql stable security definer set search_path=''
as $$
 select p.user_id,p.display_name,p.first_name,p.last_name,p.role,s.name,
  coalesce(sa.position_title,case p.role when 'school_founder' then 'Fondateur / Fondatrice' when 'school_director' then 'Direction' else p.role end),p.avatar_url
 from public.ws241_friendships f join public.profiles p on p.user_id=f.recipient_id
 left join public.schools s on s.id=p.school_id
 left join lateral(select string_agg(distinct a.position_title,', ' order by a.position_title) position_title from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p.school_id and a.is_active and a.ended_at is null) sa on true
 where f.requester_id=auth.uid() and f.status='pending' order by f.created_at desc;
$$;

create or replace function public.ws241_list_friends()
returns table(user_id uuid,display_name text,first_name text,last_name text,role text,school_name text,position_title text,avatar_url text)
language sql stable security definer set search_path=''
as $$
 select p.user_id,p.display_name,p.first_name,p.last_name,p.role,s.name,
  coalesce(sa.position_title,case p.role when 'school_founder' then 'Fondateur / Fondatrice' when 'school_director' then 'Direction' else p.role end),p.avatar_url
 from public.ws241_friendships f
 join public.profiles p on p.user_id=case when f.requester_id=auth.uid() then f.recipient_id else f.requester_id end
 left join public.schools s on s.id=p.school_id
 left join lateral(select string_agg(distinct a.position_title,', ' order by a.position_title) position_title from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p.school_id and a.is_active and a.ended_at is null) sa on true
 where f.status='accepted' and (f.requester_id=auth.uid() or f.recipient_id=auth.uid())
 order by p.display_name nulls last,p.last_name,p.first_name;
$$;

create or replace function public.ws241_search_people(p_query text)
returns table(user_id uuid,display_name text,first_name text,last_name text,role text,school_name text,position_title text,avatar_url text,friendship_status text,requested_by_me boolean,liked_by_me boolean,profile_likes bigint)
language sql stable security definer set search_path=''
as $$
 select p.user_id,p.display_name,p.first_name,p.last_name,p.role,s.name,
  coalesce(sa.position_title,case p.role when 'school_founder' then 'Fondateur / Fondatrice' when 'school_director' then 'Direction' else p.role end),p.avatar_url,
  f.status,coalesce(f.requester_id=auth.uid(),false),
  exists(select 1 from public.ws241_profile_likes l where l.user_id=auth.uid() and l.liked_user_id=p.user_id),
  (select count(*) from public.ws241_profile_likes l where l.liked_user_id=p.user_id)
 from public.profiles p left join public.schools s on s.id=p.school_id
 left join lateral(select string_agg(distinct a.position_title,', ' order by a.position_title) position_title from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p.school_id and a.is_active and a.ended_at is null) sa on true
 left join lateral(select ff.status,ff.requester_id from public.ws241_friendships ff where (ff.requester_id=auth.uid() and ff.recipient_id=p.user_id) or (ff.requester_id=p.user_id and ff.recipient_id=auth.uid()) limit 1) f on true
 where auth.uid() is not null and p.user_id<>auth.uid()
 and length(trim(coalesce(p_query,'')))>=2
 and (coalesce(p.display_name,'')||' '||coalesce(p.first_name,'')||' '||coalesce(p.last_name,'')) ilike '%'||trim(p_query)||'%'
 order by p.display_name nulls last,p.last_name,p.first_name limit 40;
$$;

create or replace function public.ws241_online_contacts()
returns table(user_id uuid,display_name text,role text,school_name text,position_title text)
language sql stable security definer set search_path=''
as $$
 select p.user_id,p.display_name,p.role,s.name,
  coalesce(sa.position_title,p.role)
 from public.ws241_friendships f
 join public.profiles p on p.user_id=case when f.requester_id=auth.uid() then f.recipient_id else f.requester_id end
 join public.ws241_user_presence pr on pr.user_id=p.user_id and pr.last_seen_at>now()-interval '2 minutes'
 left join public.schools s on s.id=p.school_id
 left join lateral(select string_agg(distinct a.position_title,', ' order by a.position_title) position_title from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p.school_id and a.is_active and a.ended_at is null) sa on true
 where f.status='accepted' and (f.requester_id=auth.uid() or f.recipient_id=auth.uid())
 order by pr.last_seen_at desc;
$$;

create or replace function public.ws241_toggle_profile_like(p_target uuid,p_like boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null or p_target is null or p_target=auth.uid() then raise exception 'Action non autorisée.'; end if;
 if not exists(select 1 from public.profiles where user_id=p_target) then raise exception 'Profil introuvable.'; end if;
 if p_like then insert into public.ws241_profile_likes(user_id,liked_user_id) values(auth.uid(),p_target) on conflict do nothing;
 else delete from public.ws241_profile_likes where user_id=auth.uid() and liked_user_id=p_target; end if;
end; $$;

revoke all on function public.ws241_heartbeat() from public,anon;
revoke all on function public.ws241_send_friend_request(uuid) from public,anon;
revoke all on function public.ws241_respond_friend_request(uuid,boolean) from public,anon;
revoke all on function public.ws241_cancel_friend_request(uuid) from public,anon;
revoke all on function public.ws241_remove_friend(uuid) from public,anon;
revoke all on function public.ws241_list_friend_requests() from public,anon;
revoke all on function public.ws241_list_sent_friend_requests() from public,anon;
revoke all on function public.ws241_list_friends() from public,anon;
revoke all on function public.ws241_search_people(text) from public,anon;
revoke all on function public.ws241_online_contacts() from public,anon;
revoke all on function public.ws241_toggle_profile_like(uuid,boolean) from public,anon;
grant execute on function public.ws241_heartbeat() to authenticated;
grant execute on function public.ws241_send_friend_request(uuid) to authenticated;
grant execute on function public.ws241_respond_friend_request(uuid,boolean) to authenticated;
grant execute on function public.ws241_cancel_friend_request(uuid) to authenticated;
grant execute on function public.ws241_remove_friend(uuid) to authenticated;
grant execute on function public.ws241_list_friend_requests() to authenticated;
grant execute on function public.ws241_list_sent_friend_requests() to authenticated;
grant execute on function public.ws241_list_friends() to authenticated;
grant execute on function public.ws241_search_people(text) to authenticated;
grant execute on function public.ws241_online_contacts() to authenticated;
grant execute on function public.ws241_toggle_profile_like(uuid,boolean) to authenticated;
