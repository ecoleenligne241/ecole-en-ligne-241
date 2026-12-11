create or replace function private.notify_canteen_order_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student text;
  v_menu text;
  v_parent text;
  v_relationship text;
  v_status text;
begin
  select trim(concat_ws(' ', s.first_name, s.last_name))
    into v_student
  from public.students s where s.id = new.student_id;

  select m.title into v_menu
  from public.canteen_menus m
  where m.id = new.menu_id and m.school_id = new.school_id;

  if tg_op = 'INSERT'
     or (tg_op = 'UPDATE' and (
       new.menu_id is distinct from old.menu_id
       or new.service_date is distinct from old.service_date
       or (new.status is distinct from old.status and new.status = 'reserved')
     )) then
    select coalesce(
      nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''),
      nullif(p.display_name, ''),
      'Un parent'
    ), coalesce(g.relationship, 'parent')
      into v_parent, v_relationship
    from public.profiles p
    left join public.student_guardians g
      on g.parent_user_id = new.parent_user_id
     and g.student_id = new.student_id
     and g.school_id = new.school_id
     and g.is_active = true
    where p.user_id = new.parent_user_id
    limit 1;

    insert into public.notifications
      (user_id, school_id, notification_type, title, message, reference_id)
    select p.user_id, new.school_id, 'canteen_order',
      'Repas validé par un parent',
      coalesce(v_parent, 'Un parent') || ' (' || coalesce(v_relationship, 'parent') ||
      ') a validé le repas « ' || coalesce(v_menu, 'menu') || ' » pour ' ||
      coalesce(v_student, 'un élève') || ' le ' ||
      to_char(new.service_date, 'DD/MM/YYYY') || '.',
      new.id
    from public.profiles p
    where p.school_id = new.school_id
      and p.role in ('school_founder','school_director','school_staff');

  elsif tg_op = 'UPDATE' and new.status is distinct from old.status
        and new.status in ('prepared','served') then
    v_status := case when new.status = 'prepared' then 'préparé' else 'servi' end;
    insert into public.notifications
      (user_id, school_id, notification_type, title, message, reference_id)
    values
      (new.parent_user_id, new.school_id, 'canteen_order_status',
       'Mise à jour du repas',
       'Le repas « ' || coalesce(v_menu, 'menu') || ' » de ' ||
       coalesce(v_student, 'votre enfant') || ' prévu le ' ||
       to_char(new.service_date, 'DD/MM/YYYY') || ' a été marqué comme ' ||
       v_status || ' par l’établissement.',
       new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_canteen_order_status on public.canteen_orders;
create trigger trg_notify_canteen_order_status
after update of menu_id, service_date, status on public.canteen_orders
for each row execute function private.notify_canteen_order_activity();
