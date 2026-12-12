alter table public.store_orders
  drop constraint if exists store_orders_service_fee_nonnegative;

alter table public.store_orders
  drop column if exists service_fee;


