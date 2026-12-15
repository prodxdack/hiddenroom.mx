-- Ticket promotions are separate from the ticket type.
-- A generated row represents one physical ticket; promo_units and promo_price
-- describe how many physical tickets are sold as one checkout package.

alter table public.event_tickets
  add column if not exists promo_enabled boolean not null default false,
  add column if not exists promo_units integer not null default 1,
  add column if not exists promo_price numeric,
  add column if not exists promo_codes text[] not null default '{}'::text[];

alter table public.store_orders
  add column if not exists ticket_promo_units integer,
  add column if not exists ticket_promo_price numeric;

update public.event_tickets
set promo_enabled = true,
    promo_units = 1,
    promo_price = price,
    promo_codes = case
      when nullif(upper(btrim(promo_code)), '') is null then '{}'::text[]
      else array[upper(btrim(promo_code))]
    end
where nullif(upper(btrim(promo_code)), '') is not null
  and promo_enabled = false;

alter table public.event_tickets
  drop constraint if exists event_tickets_promo_units_check,
  drop constraint if exists event_tickets_promo_price_check;

alter table public.event_tickets
  add constraint event_tickets_promo_units_check
    check (promo_units > 0),
  add constraint event_tickets_promo_price_check
    check (not promo_enabled or (promo_price is not null and promo_price >= 0));

create index if not exists event_tickets_promo_inventory_v2_idx
  on public.event_tickets (event_key, promo_enabled, ticket_type, price, status, store_order_id);

create index if not exists event_tickets_promo_codes_gin_idx
  on public.event_tickets using gin (promo_codes);

create or replace function public.reserve_event_tickets_v2(
  p_event_key text,
  p_ticket_type text,
  p_promo_enabled boolean,
  p_promo_code text,
  p_promo_units integer,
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
  normalized_event_key text := upper(btrim(coalesce(p_event_key, '')));
  normalized_ticket_type text := btrim(coalesce(p_ticket_type, ''));
  normalized_promo_code text := nullif(upper(btrim(coalesce(p_promo_code, ''))), '');
  expected_physical_quantity integer;
begin
  if normalized_event_key = ''
    or normalized_ticket_type = ''
    or p_promo_units is null
    or p_promo_units < 1
    or p_quantity is null
    or p_quantity < 1
    or p_quantity > 10
    or p_unit_price is null
    or p_unit_price < 0
    or p_store_order_id is null then
    raise exception 'Inventario de promociones invalido' using errcode = '22023';
  end if;

  expected_physical_quantity := p_quantity * p_promo_units;

  if not exists (
    select 1
    from public.store_orders
    where id = p_store_order_id
      and status = 'pending'
      and ticket_event_key = normalized_event_key
      and ticket_type = normalized_ticket_type
      and coalesce(nullif(upper(btrim(ticket_promo_code)), ''), '') = coalesce(normalized_promo_code, '')
      and coalesce(ticket_promo_units, 1) = p_promo_units
      and coalesce(ticket_promo_price, p_unit_price) = p_unit_price
  ) then
    raise exception 'La orden de tickets no es valida' using errcode = '22023';
  end if;

  with candidates as (
    select id
    from public.event_tickets
    where event_key = normalized_event_key
      and ticket_type = normalized_ticket_type
      and price = p_unit_price
      and status = 'valid'
      and coalesce(promo_enabled, false) = coalesce(p_promo_enabled, false)
      and coalesce(promo_units, 1) = p_promo_units
      and (not coalesce(p_promo_enabled, false) or coalesce(promo_price, price) = p_unit_price)
      and (
        not coalesce(p_promo_enabled, false)
        or cardinality(coalesce(promo_codes, '{}'::text[])) = 0
        or normalized_promo_code = any(coalesce(promo_codes, '{}'::text[]))
      )
      and (store_order_id is null or reserved_until is null or reserved_until < now())
      and sold_at is null
      and (reserved_until is null or reserved_until < now() or store_order_id is null)
    order by folio
    for update skip locked
    limit expected_physical_quantity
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

  if reserved_count <> expected_physical_quantity then
    raise exception 'No hay suficientes tickets disponibles para esta promoción' using errcode = 'P0001';
  end if;

  return reserved_count;
end;
$$;

revoke all on function public.reserve_event_tickets_v2(text, text, boolean, text, integer, numeric, integer, uuid) from public, anon, authenticated;
grant execute on function public.reserve_event_tickets_v2(text, text, boolean, text, integer, numeric, integer, uuid) to service_role;

-- Seed the requested Posada promotion: one physical ticket for $50, 100 units,
-- unlocked by any of the supplied codes. The seed is idempotent by its rule.
do $$
declare
  v_promo_codes text[] := array[
    'KTHER777', 'FRESHDELAYZ', 'BROKEBOI', 'LAFAVELA', 'ZOUNDMX',
    'VLONE77', 'PLVCUATRO', 'RAMSEX', 'AKALUCIDO', 'KITYOUKNOW',
    'URIELNB', 'ZAZZA', 'OPHY', 'GERA', 'ULTRAM'
  ];
  next_number integer;
  ticket_number integer;
  ticket_folio text;
begin
  if (
    select count(*)
    from public.event_tickets tickets
    where tickets.event_key = 'HRCDMX18-21'
      and tickets.promo_enabled = true
      and tickets.promo_units = 1
      and tickets.promo_price = 50
      and tickets.promo_codes @> v_promo_codes
      and v_promo_codes @> tickets.promo_codes
  ) < 100 then
    select coalesce(max(right(folio, 4)::integer), 0) + 1
      into next_number
    from public.event_tickets
    where event_key = 'HRCDMX18-21'
      and folio ~ '[0-9]{4}$';

    for ticket_number in 0..99 loop
      ticket_folio := 'HRCDMX18-21-' || lpad((next_number + ticket_number)::text, 4, '0');
      insert into public.event_tickets (
        event_key, folio, qr_payload, status, price, sold_at, created_by,
        notes, ticket_type, user_id, store_order_id, reserved_until,
        promo_code, promo_artist, promo_enabled, promo_units, promo_price, promo_codes
      ) values (
        'HRCDMX18-21',
        ticket_folio,
        'https://hiddenroom.mx/tickets/validate.html?folio=' || ticket_folio,
        'valid',
        50,
        null,
        'admin-promo-seed',
        'Promoción Posada: 1 boleto por $50',
        'ESTÁNDAR',
        null,
        null,
        null,
        v_promo_codes[1],
        null,
        true,
        1,
        50,
        v_promo_codes
      );
    end loop;
  end if;
end;
$$;
