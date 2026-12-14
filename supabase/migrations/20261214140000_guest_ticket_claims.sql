begin;

-- A guest checkout keeps the order and ticket unclaimed until the buyer
-- proves control of the purchase email through Auth recovery or registration.
create or replace function public.claim_guest_ticket_orders(
  p_auth_user_id uuid,
  p_operational_user_id text,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_orders integer := 0;
  claimed_tickets integer := 0;
begin
  if p_auth_user_id is null or nullif(trim(p_operational_user_id), '') is null or nullif(trim(p_email), '') is null then
    raise exception 'Datos de reclamación incompletos';
  end if;

  with matching_orders as (
    select id
    from public.store_orders
    where user_id is null
      and status = 'paid'
      and lower(trim(customer_email)) = lower(trim(p_email))
    for update
  ), claimed as (
    update public.store_orders so
    set user_id = p_auth_user_id
    from matching_orders mo
    where so.id = mo.id
      and so.user_id is null
    returning so.id
  )
  select count(*) into claimed_orders from claimed;

  update public.event_tickets ticket
  set user_id = p_operational_user_id
  where ticket.user_id is null
    and ticket.status = 'valid'
    and ticket.store_order_id in (
      select id
      from public.store_orders
      where user_id = p_auth_user_id
        and status = 'paid'
        and lower(trim(customer_email)) = lower(trim(p_email))
    );
  get diagnostics claimed_tickets = row_count;

  return jsonb_build_object(
    'claimed_orders', claimed_orders,
    'claimed_tickets', claimed_tickets
  );
end;
$$;

revoke all on function public.claim_guest_ticket_orders(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_guest_ticket_orders(uuid, text, text) to service_role;

commit;
