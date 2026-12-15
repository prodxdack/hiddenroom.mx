-- Public ticket names are independent from the operational ticket type.
-- The type remains available for permissions and fulfillment rules, while
-- checkout and customer-facing surfaces use ticket_name.

alter table public.event_tickets
  add column if not exists ticket_name text;

alter table public.store_orders
  add column if not exists ticket_name text;

create index if not exists event_tickets_public_name_idx
  on public.event_tickets (event_key, ticket_name, status, store_order_id);

update public.event_tickets
set ticket_name = case
  when promo_enabled then 'PROMO EXCLUSIVA 😍'
  when ticket_type = 'ESTÁNDAR' and price = 70 then 'FASE 1 🪅'
  else coalesce(nullif(btrim(ticket_name), ''), ticket_type)
end
where event_key = 'HRCDMX18-21';
