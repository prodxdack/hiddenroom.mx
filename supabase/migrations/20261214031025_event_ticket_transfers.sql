-- Allow current holders to transfer eligible event tickets to another account.
-- COVER and TEST tickets remain excluded; the folio and QR never change.

create table if not exists public.event_ticket_transfers (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.event_tickets(id) on delete cascade,
  event_key text not null,
  folio text not null,
  ticket_type text not null,
  from_user_id text not null,
  to_user_id text not null,
  from_auth_user_id uuid not null,
  to_auth_user_id uuid not null,
  from_email text not null,
  to_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists event_ticket_transfers_ticket_idx
  on public.event_ticket_transfers (ticket_id, created_at desc);

create index if not exists event_ticket_transfers_recipient_idx
  on public.event_ticket_transfers (to_user_id, created_at desc);

alter table public.event_ticket_transfers enable row level security;

revoke all on table public.event_ticket_transfers from public, anon, authenticated;
grant all on table public.event_ticket_transfers to service_role;

create or replace function public.transfer_event_tickets(
  p_ticket_ids uuid[],
  p_from_user_id text,
  p_to_user_id text,
  p_from_auth_user_id uuid,
  p_to_auth_user_id uuid,
  p_from_email text,
  p_to_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_ticket public.event_tickets%rowtype;
  transferred_count integer := 0;
begin
  if p_ticket_ids is null
    or cardinality(p_ticket_ids) < 1
    or cardinality(p_ticket_ids) > 10
    or nullif(btrim(p_from_user_id), '') is null
    or nullif(btrim(p_to_user_id), '') is null
    or p_from_auth_user_id is null
    or p_to_auth_user_id is null
    or nullif(btrim(p_from_email), '') is null
    or nullif(btrim(p_to_email), '') is null then
    raise exception 'Datos de transferencia incompletos' using errcode = '22023';
  end if;

  if (select count(distinct value) from unnest(p_ticket_ids) as ticket_id(value)) <> cardinality(p_ticket_ids) then
    raise exception 'No puedes repetir un ticket en la misma transferencia' using errcode = '22023';
  end if;

  if p_from_user_id = p_to_user_id or p_from_auth_user_id = p_to_auth_user_id then
    raise exception 'No puedes transferirte el ticket a ti mismo' using errcode = '22023';
  end if;

  for current_ticket in
    select *
    from public.event_tickets
    where id = any(p_ticket_ids)
    order by folio
    for update
  loop
    if current_ticket.user_id is distinct from btrim(p_from_user_id)
      or current_ticket.status is distinct from 'valid'
      or current_ticket.used_at is not null
      or current_ticket.sold_at is null then
      raise exception 'Uno de los tickets ya no pertenece a tu cuenta o no está disponible' using errcode = '42501';
    end if;

    if upper(btrim(coalesce(current_ticket.ticket_type, ''))) in ('COVER', 'TEST') then
      raise exception 'Los boletos de cover y test no se pueden transferir' using errcode = '42501';
    end if;

    update public.event_tickets
    set user_id = btrim(p_to_user_id),
        updated_at = now()
    where id = current_ticket.id
      and user_id = btrim(p_from_user_id);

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
      btrim(p_from_user_id),
      btrim(p_to_user_id),
      p_from_auth_user_id,
      p_to_auth_user_id,
      lower(btrim(p_from_email)),
      lower(btrim(p_to_email))
    );

    insert into public.notifications (user_id, message, type, read)
    values (
      btrim(p_to_user_id),
      format('Recibiste el ticket %s del evento %s. Ya está disponible en tu Portal.', current_ticket.folio, current_ticket.event_key),
      'success',
      false
    );

    transferred_count := transferred_count + 1;
  end loop;

  if transferred_count <> cardinality(p_ticket_ids) then
    raise exception 'No se pudieron transferir todos los tickets' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'ticket_count', transferred_count,
    'recipient_email', lower(btrim(p_to_email))
  );
end;
$$;

revoke all on function public.transfer_event_tickets(uuid[], text, text, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.transfer_event_tickets(uuid[], text, text, uuid, uuid, text, text) to service_role;

