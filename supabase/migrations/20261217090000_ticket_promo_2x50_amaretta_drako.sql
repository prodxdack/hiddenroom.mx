-- Seed 100 packages of 2x50 for the Posada event.
-- Each row is one physical ticket; promo_units groups two tickets into one package.
-- The migration is idempotent and unlocks the inventory with either code.
do $$
declare
  v_event_key text := 'HRCDMX18-21';
  v_promo_codes text[] := array['AMARETTA', 'DRAKO'];
  v_existing integer;
  v_missing integer;
  v_next_number integer;
  v_ticket_number integer;
  v_ticket_folio text;
begin
  select count(*)
    into v_existing
  from public.event_tickets tickets
  where tickets.event_key = v_event_key
    and tickets.ticket_name = '2x50'
    and tickets.promo_enabled = true
    and tickets.promo_units = 2
    and tickets.promo_price = 50
    and tickets.promo_codes @> v_promo_codes
    and v_promo_codes @> tickets.promo_codes;

  v_missing := greatest(0, 100 - v_existing);
  if v_missing = 0 then
    return;
  end if;

  select coalesce(max(right(folio, 4)::integer), 0) + 1
    into v_next_number
  from public.event_tickets
  where event_key = v_event_key
    and folio ~ '[0-9]{4}$';

  for v_ticket_number in 0..(v_missing - 1) loop
    v_ticket_folio := v_event_key || '-' || lpad((v_next_number + v_ticket_number)::text, 4, '0');
    insert into public.event_tickets (
      event_key, folio, qr_payload, status, price, sold_at, created_by,
      notes, ticket_type, ticket_name, user_id, store_order_id, reserved_until,
      promo_code, promo_artist, promo_enabled, promo_units, promo_price, promo_codes
    ) values (
      v_event_key,
      v_ticket_folio,
      'https://hiddenroom.mx/tickets/validate.html?folio=' || v_ticket_folio,
      'valid',
      50,
      null,
      'admin-promo-seed',
      'Promoción Posada: 2 boletos por $50',
      'ESTÁNDAR',
      '2x50',
      null,
      null,
      null,
      v_promo_codes[1],
      null,
      true,
      2,
      50,
      v_promo_codes
    );
  end loop;
end;
$$;
