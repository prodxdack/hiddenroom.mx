-- Artist promo codes unlock reusable ticket batches generated from Admin.
-- Codes do not change price; they only control visibility and reservation scope.

alter table public.event_tickets
  add column if not exists promo_code text,
  add column if not exists promo_artist text;

alter table public.store_orders
  add column if not exists ticket_promo_code text,
  add column if not exists ticket_promo_artist text;

create index if not exists event_tickets_promo_inventory_idx
  on public.event_tickets (event_key, promo_code, ticket_type, price, status, store_order_id);

create or replace function public.reserve_event_tickets(
  p_event_key text,
  p_ticket_type text,
  p_unit_price numeric,
  p_quantity integer,
  p_store_order_id uuid,
  p_promo_code text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reserved_count integer := 0;
  normalized_promo_code text := nullif(upper(btrim(coalesce(p_promo_code, ''))), '');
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

  if not exists (
    select 1
    from public.store_orders
    where id = p_store_order_id
      and status = 'pending'
      and ticket_event_key = upper(btrim(p_event_key))
      and ticket_type = btrim(p_ticket_type)
      and coalesce(nullif(upper(btrim(ticket_promo_code)), ''), '') = coalesce(normalized_promo_code, '')
  ) then
    raise exception 'La orden de tickets no es valida' using errcode = '22023';
  end if;

  with candidates as (
    select id
    from public.event_tickets
    where event_key = upper(btrim(p_event_key))
      and ticket_type = btrim(p_ticket_type)
      and price = p_unit_price
      and status = 'valid'
      and store_order_id is null
      and coalesce(nullif(upper(btrim(promo_code)), ''), '') = coalesce(normalized_promo_code, '')
      and (reserved_until is null or reserved_until < now())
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

revoke all on function public.reserve_event_tickets(text, text, numeric, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_event_tickets(text, text, numeric, integer, uuid, text) to service_role;
