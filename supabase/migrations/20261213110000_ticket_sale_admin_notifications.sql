-- Notify administrators after a ticket order is paid or cancelled.
-- The sale itself is already recorded in store_orders, payments,
-- commerce_event_ledger, and event_tickets by the payment ledger RPC.

create or replace function public.notify_admins_of_ticket_sale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  event_name text;
  ticket_count integer;
  notification_message text;
begin
  if new.ticket_event_key is null
    or new.status not in ('paid', 'cancelled')
    or old.status is not distinct from 'paid' then
    return new;
  end if;

  select coalesce(nullif(btrim(e.public_name), ''), nullif(btrim(e.name), ''), new.ticket_event_key)
  into event_name
  from public.events e
  where e.event_key = new.ticket_event_key;

  select count(*)::integer
  into ticket_count
  from public.event_tickets t
  where t.store_order_id = new.id;

  notification_message := format(
    '%s: %s · %s × %s · $%s MXN · Cliente: %s · Proveedor: %s',
    case when new.status = 'paid' then 'Nueva venta de ticket' else 'Intento fallido de compra de ticket' end,
    coalesce(event_name, new.ticket_event_key),
    greatest(ticket_count, 1),
    coalesce(nullif(btrim(new.ticket_type), ''), 'Ticket'),
    to_char(coalesce(new.total, 0), 'FM999999990.00'),
    coalesce(nullif(btrim(new.customer_name), ''), 'Cliente'),
    coalesce(nullif(btrim(new.provider), ''), 'desconocido')
  );

  insert into public.notifications (user_id, message, type, read)
  select coalesce(nullif(btrim(u.user_id), ''), u.id::text),
         notification_message,
         case when new.status = 'paid' then 'success' else 'error' end,
         false
  from public.users u
  where exists (
    select 1
    from regexp_split_to_table(coalesce(u.roles, ''), ',') role_name
    where lower(btrim(role_name)) = 'admin'
  );

  return new;
end;
$$;

revoke all on function public.notify_admins_of_ticket_sale() from public, anon, authenticated;
grant execute on function public.notify_admins_of_ticket_sale() to service_role;

drop trigger if exists store_orders_ticket_sale_admin_notification on public.store_orders;
create trigger store_orders_ticket_sale_admin_notification
after update of status on public.store_orders
for each row
execute function public.notify_admins_of_ticket_sale();
