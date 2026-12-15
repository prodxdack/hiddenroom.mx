-- Preserve the promotion code actually used for a paid ticket purchase.
-- event_tickets.promo_code/promo_codes describe inventory access; this field
-- describes the code applied by the buyer at checkout.

alter table public.event_tickets
  add column if not exists purchase_promo_code text;

create index if not exists event_tickets_purchase_promo_code_idx
  on public.event_tickets (event_key, purchase_promo_code, sold_at);

update public.event_tickets tickets
set purchase_promo_code = nullif(upper(btrim(orders.ticket_promo_code)), '')
from public.store_orders orders
where tickets.store_order_id = orders.id
  and tickets.sold_at is not null
  and nullif(upper(btrim(orders.ticket_promo_code)), '') is not null
  and tickets.purchase_promo_code is null;

create or replace function public.sync_ticket_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  operational_user_id text;
  applied_promo_code text := nullif(upper(btrim(coalesce(new.ticket_promo_code, ''))), '');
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
        purchase_promo_code = coalesce(applied_promo_code, purchase_promo_code),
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

comment on column public.event_tickets.purchase_promo_code is
  'Código promocional aplicado por el comprador en el checkout; distinto de los códigos que desbloquean el inventario.';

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
  applied_promo_code text := nullif(upper(btrim(coalesce(new.ticket_promo_code, ''))), '');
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
    '%s: %s · %s × %s · $%s MXN · Cliente: %s · Proveedor: %s%s',
    case when new.status = 'paid' then 'Nueva venta de ticket' else 'Intento fallido de compra de ticket' end,
    coalesce(event_name, new.ticket_event_key),
    greatest(ticket_count, 1),
    coalesce(nullif(btrim(new.ticket_type), ''), 'Ticket'),
    to_char(coalesce(new.total, 0), 'FM999999990.00'),
    coalesce(nullif(btrim(new.customer_name), ''), 'Cliente'),
    coalesce(nullif(btrim(new.provider), ''), 'desconocido'),
    case when applied_promo_code is null then '' else format(' · Promo: %s', applied_promo_code) end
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
