-- Admin-only assignment of generated, unowned tickets.
-- Purchased, reserved, used, cancelled, or already assigned tickets are excluded.

create or replace function public.admin_assign_event_tickets(
  p_ticket_ids uuid[],
  p_actor_user_id text,
  p_actor_auth_user_id uuid,
  p_actor_email text,
  p_to_user_id text,
  p_to_auth_user_id uuid,
  p_to_email text,
  p_to_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_ticket public.event_tickets%rowtype;
  assigned_count integer := 0;
  actor_is_admin boolean := false;
begin
  if p_ticket_ids is null
    or cardinality(p_ticket_ids) < 1
    or cardinality(p_ticket_ids) > 10
    or nullif(btrim(p_actor_user_id), '') is null
    or p_actor_auth_user_id is null
    or nullif(btrim(p_actor_email), '') is null
    or nullif(btrim(p_to_user_id), '') is null
    or p_to_auth_user_id is null
    or nullif(btrim(p_to_email), '') is null then
    raise exception 'Datos de asignación incompletos' using errcode = '22023';
  end if;

  if (select count(distinct value) from unnest(p_ticket_ids) as ticket_id(value)) <> cardinality(p_ticket_ids) then
    raise exception 'No puedes repetir un ticket en la misma asignación' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.users
    where id = p_actor_auth_user_id
      and lower(',' || replace(coalesce(roles::text, ''), ' ', '') || ',') like '%,admin,%'
  ) into actor_is_admin;

  if not actor_is_admin then
    raise exception 'Sólo un administrador puede asignar tickets generados' using errcode = '42501';
  end if;

  for current_ticket in
    select *
    from public.event_tickets
    where id = any(p_ticket_ids)
    order by folio
    for update
  loop
    if current_ticket.user_id is not null
      or current_ticket.status is distinct from 'valid'
      or current_ticket.used_at is not null
      or current_ticket.sold_at is not null
      or current_ticket.store_order_id is not null then
      raise exception 'Uno de los tickets ya fue comprado, asignado, reservado o usado' using errcode = '40901';
    end if;

    update public.event_tickets
    set user_id = btrim(p_to_user_id),
        customer_name = coalesce(nullif(btrim(p_to_name), ''), nullif(btrim(p_to_email), ''), customer_name),
        customer_email = lower(btrim(p_to_email)),
        updated_at = now()
    where id = current_ticket.id
      and user_id is null
      and sold_at is null
      and store_order_id is null;

    insert into public.event_ticket_transfers (
      ticket_id,
      event_key,
      folio,
      ticket_type,
      from_user_id,
      to_user_id,
      from_auth_user_id,
      to_auth_user_id,
      from_email,
      to_email
    ) values (
      current_ticket.id,
      current_ticket.event_key,
      current_ticket.folio,
      current_ticket.ticket_type,
      btrim(p_actor_user_id),
      btrim(p_to_user_id),
      p_actor_auth_user_id,
      p_to_auth_user_id,
      lower(btrim(p_actor_email)),
      lower(btrim(p_to_email))
    );

    insert into public.notifications (user_id, message, type, read)
    values (
      btrim(p_to_user_id),
      format('Recibiste el ticket %s del evento %s. Ya está disponible en tu Portal.', current_ticket.folio, current_ticket.event_key),
      'success',
      false
    );

    assigned_count := assigned_count + 1;
  end loop;

  if assigned_count <> cardinality(p_ticket_ids) then
    raise exception 'No se pudieron asignar todos los tickets' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'ticket_count', assigned_count,
    'recipient_email', lower(btrim(p_to_email))
  );
end;
$$;

revoke all on function public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text) to service_role;
