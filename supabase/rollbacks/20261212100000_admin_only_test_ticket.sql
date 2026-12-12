-- Rollback for 20261212100000_admin_only_test_ticket.sql.
-- Refuse to remove the type while TEST inventory still exists.

do $$
begin
  if exists (select 1 from public.event_tickets where ticket_type = 'TEST') then
    raise exception 'No se puede revertir TEST mientras existan tickets TEST.';
  end if;
end $$;

alter table public.event_tickets
  drop constraint if exists event_tickets_ticket_type_check;

alter table public.event_tickets
  add constraint event_tickets_ticket_type_check
  check (ticket_type in ('COVER', 'ESTÁNDAR', 'VIP', '2x1', '3x2', '3x1', 'ACREDITACIÓN', 'CORTESÍA'));

