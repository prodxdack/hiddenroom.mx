-- Make admin ticket assignment idempotent and keep a request-level audit trail.
-- The assignment flow remains service-role-only; local Supabase must be used to test this migration.

create table if not exists public.event_ticket_assignment_requests (
  idempotency_key text primary key,
  actor_user_id text not null,
  actor_auth_user_id uuid not null,
  actor_email text not null,
  recipient_user_id text not null,
  recipient_auth_user_id uuid not null,
  recipient_email text not null,
  source_lot_key text not null,
  ticket_ids uuid[] not null,
  ticket_count integer not null,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists event_ticket_assignment_requests_actor_idx
  on public.event_ticket_assignment_requests (actor_auth_user_id, created_at desc);

alter table public.event_ticket_assignment_requests enable row level security;
revoke all on table public.event_ticket_assignment_requests from public, anon, authenticated;
grant all on table public.event_ticket_assignment_requests to service_role;

alter table public.event_ticket_transfers
  add column if not exists source_lot_key text,
  add column if not exists idempotency_key text;

create unique index if not exists event_ticket_transfers_idempotency_ticket_idx
  on public.event_ticket_transfers (idempotency_key, ticket_id)
  where idempotency_key is not null;

drop function if exists public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text);
drop function if exists public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text, text, text);

create function public.admin_assign_event_tickets(
  p_ticket_ids uuid[],
  p_actor_user_id text,
  p_actor_auth_user_id uuid,
  p_actor_email text,
  p_to_user_id text,
  p_to_auth_user_id uuid,
  p_to_email text,
  p_to_name text default null,
  p_source_lot_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_ticket public.event_tickets%rowtype;
  existing_request public.event_ticket_assignment_requests%rowtype;
  assigned_count integer := 0;
  inserted_count integer := 0;
  actor_is_admin boolean := false;
  source_parts text[];
  source_created_at timestamptz;
  source_event_key text;
  source_ticket_type text;
  source_ticket_name text;
  input_ticket_ids uuid[];
  existing_ticket_ids uuid[];
  request_result jsonb;
begin
  if p_ticket_ids is null
    or cardinality(p_ticket_ids) < 1
    or cardinality(p_ticket_ids) > 10
    or nullif(btrim(p_actor_user_id), '') is null
    or p_actor_auth_user_id is null
    or nullif(btrim(p_actor_email), '') is null
    or nullif(btrim(p_to_user_id), '') is null
    or p_to_auth_user_id is null
    or nullif(btrim(p_to_email), '') is null
    or nullif(btrim(p_source_lot_key), '') is null
    or nullif(btrim(p_idempotency_key), '') is null then
    raise exception 'Datos de asignación incompletos' using errcode = '22023';
  end if;

  if (select count(distinct value) from unnest(p_ticket_ids) as ticket_id(value)) <> cardinality(p_ticket_ids) then
    raise exception 'No puedes repetir un ticket en la misma asignación' using errcode = '22023';
  end if;

  source_parts := regexp_split_to_array(btrim(p_source_lot_key), '::');
  if cardinality(source_parts) < 4
    or nullif(source_parts[1], '') is null
    or nullif(source_parts[2], '') is null
    or nullif(source_parts[3], '') is null
    or nullif(source_parts[4], '') is null then
    raise exception 'El lote de origen no es válido' using errcode = '22023';
  end if;
  source_event_key := source_parts[1];
  source_ticket_type := source_parts[3];
  source_ticket_name := array_to_string(source_parts[4:cardinality(source_parts)], '::');
  if source_parts[2] <> 'legacy' then
    begin
      source_created_at := source_parts[2]::timestamptz;
    exception when others then
      raise exception 'La fecha del lote de origen no es válida' using errcode = '22023';
    end;
  end if;

  select exists (
    select 1
    from public.users
    where id = p_actor_auth_user_id
      and user_id = btrim(p_actor_user_id)
      and lower(',' || replace(coalesce(roles::text, ''), ' ', '') || ',') like '%,admin,%'
  ) into actor_is_admin;
  if not actor_is_admin then
    raise exception 'Sólo un administrador puede asignar tickets generados' using errcode = '42501';
  end if;

  input_ticket_ids := array(select value from unnest(p_ticket_ids) as ticket(value) order by value);
  insert into public.event_ticket_assignment_requests (
    idempotency_key,
    actor_user_id,
    actor_auth_user_id,
    actor_email,
    recipient_user_id,
    recipient_auth_user_id,
    recipient_email,
    source_lot_key,
    ticket_ids,
    ticket_count
  ) values (
    btrim(p_idempotency_key),
    btrim(p_actor_user_id),
    p_actor_auth_user_id,
    lower(btrim(p_actor_email)),
    btrim(p_to_user_id),
    p_to_auth_user_id,
    lower(btrim(p_to_email)),
    btrim(p_source_lot_key),
    p_ticket_ids,
    cardinality(p_ticket_ids)
  ) on conflict (idempotency_key) do nothing;
  get diagnostics inserted_count = row_count;

  if inserted_count = 0 then
    select * into existing_request
    from public.event_ticket_assignment_requests
    where idempotency_key = btrim(p_idempotency_key);
    existing_ticket_ids := array(select value from unnest(existing_request.ticket_ids) as ticket(value) order by value);
    if existing_request.actor_auth_user_id is distinct from p_actor_auth_user_id
      or existing_request.actor_user_id is distinct from btrim(p_actor_user_id)
      or existing_request.recipient_auth_user_id is distinct from p_to_auth_user_id
      or existing_request.recipient_user_id is distinct from btrim(p_to_user_id)
      or existing_request.recipient_email is distinct from lower(btrim(p_to_email))
      or existing_request.source_lot_key is distinct from btrim(p_source_lot_key)
      or existing_ticket_ids is distinct from input_ticket_ids then
      raise exception 'La clave de idempotencia ya corresponde a otra asignación' using errcode = '22023';
    end if;
    return coalesce(existing_request.result, '{}'::jsonb) || jsonb_build_object('idempotent', true);
  end if;

  for current_ticket in
    select *
    from public.event_tickets
    where id = any(p_ticket_ids)
    order by folio
    for update
  loop
    if current_ticket.event_key is distinct from source_event_key
      or current_ticket.ticket_type is distinct from source_ticket_type
      or (coalesce(nullif(btrim(current_ticket.ticket_name), ''), 'Ticket') is distinct from source_ticket_name)
      or (source_parts[2] <> 'legacy' and current_ticket.created_at is distinct from source_created_at) then
      raise exception 'Los tickets seleccionados no pertenecen al lote elegido' using errcode = '22023';
    end if;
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
      to_email,
      source_lot_key,
      idempotency_key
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
      lower(btrim(p_to_email)),
      btrim(p_source_lot_key),
      btrim(p_idempotency_key)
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

  request_result := jsonb_build_object(
    'ticket_count', assigned_count,
    'recipient_email', lower(btrim(p_to_email)),
    'idempotent', false
  );
  update public.event_ticket_assignment_requests
  set result = request_result,
      completed_at = now()
  where idempotency_key = btrim(p_idempotency_key);
  return request_result;
end;
$$;

revoke all on function public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_assign_event_tickets(uuid[], text, uuid, text, text, uuid, text, text, text, text) to service_role;

