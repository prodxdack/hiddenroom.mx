-- Online ticket checkout: authenticated ownership, service fee storage, and portal delivery.

alter table public.store_orders
  add column if not exists service_fee numeric(10, 2) not null default 0;

alter table public.store_orders
  drop constraint if exists store_orders_service_fee_nonnegative;

alter table public.store_orders
  add constraint store_orders_service_fee_nonnegative check (service_fee >= 0);

create or replace function public.reserve_event_tickets(
  p_event_key text,
  p_ticket_type text,
  p_unit_price numeric,
  p_quantity integer,
  p_store_order_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reserved_count integer := 0;
begin
  if nullif(btrim(p_event_key), '') is null
    or nullif(btrim(p_ticket_type), '') is null
    or p_unit_price is null
    or p_unit_price < 0
    or p_quantity is null
    or p_quantity < 1
    or p_quantity > 10
    or p_store_order_id is null then
    raise exception 'Inventario de tickets invalido' using errcode = '22023';
  end if;

  if upper(btrim(p_ticket_type)) = 'COVER' then
    raise exception 'Los boletos de cover no se venden en linea' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.store_orders
    where id = p_store_order_id
      and status = 'pending'
      and ticket_event_key = upper(btrim(p_event_key))
      and ticket_type = btrim(p_ticket_type)
  ) then
    raise exception 'La orden de tickets no es valida' using errcode = '22023';
  end if;

  with candidates as (
    select id
    from public.event_tickets
    where event_key = upper(btrim(p_event_key))
      and ticket_type = btrim(p_ticket_type)
      and ticket_type <> 'COVER'
      and price = p_unit_price
      and status = 'valid'
      and sold_at is null
      and (store_order_id is null or (reserved_until is not null and reserved_until < now()))
    order by folio
    for update skip locked
    limit p_quantity
  ), reserved as (
    update public.event_tickets tickets
    set store_order_id = p_store_order_id,
        reserved_until = now() + interval '20 minutes',
        updated_at = now()
    from candidates
    where tickets.id = candidates.id
    returning tickets.id
  )
  select count(*) into reserved_count from reserved;

  if reserved_count <> p_quantity then
    raise exception 'No hay suficientes tickets disponibles' using errcode = 'P0001';
  end if;

  return reserved_count;
end;
$$;

revoke all on function public.reserve_event_tickets(text, text, numeric, integer, uuid) from public, anon, authenticated;
grant execute on function public.reserve_event_tickets(text, text, numeric, integer, uuid) to service_role;

create or replace function public.sync_ticket_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  operational_user_id text;
begin
  if new.ticket_event_key is null then
    return new;
  end if;

  select nullif(btrim(u.user_id), '')
  into operational_user_id
  from public.users u
  where u.id = new.user_id;

  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.event_tickets
    set sold_at = now(),
        customer_name = coalesce(new.customer_name, customer_name),
        customer_email = coalesce(new.customer_email, customer_email),
        user_id = coalesce(operational_user_id, user_id),
        reserved_until = null,
        updated_at = now()
    where store_order_id = new.id
      and status = 'valid';
  elsif new.status in ('cancelled', 'refunded') and old.status is distinct from new.status then
    update public.event_tickets
    set status = case when new.status = 'refunded' and sold_at is not null then 'cancelled' else status end,
        store_order_id = case when new.status = 'refunded' and sold_at is not null then store_order_id else null end,
        reserved_until = null,
        updated_at = now()
    where store_order_id = new.id;
  end if;

  return new;
end;
$$;

comment on column public.store_orders.service_fee is
  'Servicio aplicado a la orden. Para tickets en linea se calcula como 10% del subtotal.';


