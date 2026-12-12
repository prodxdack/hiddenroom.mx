-- Hidden Room: TEST tickets are reserved for administrator checkout/testing.

alter table public.event_tickets
  drop constraint if exists event_tickets_ticket_type_check;

alter table public.event_tickets
  add constraint event_tickets_ticket_type_check
  check (ticket_type in ('COVER', 'ESTÁNDAR', 'VIP', '2x1', '3x2', '3x1', 'ACREDITACIÓN', 'CORTESÍA', 'TEST'));

