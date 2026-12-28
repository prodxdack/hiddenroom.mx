-- Keep event finance rows inside one canonical event scope.
-- RLS policies accept either event_id or event_key; mismatched pairs could
-- therefore make one row visible through two different event permissions.

do $preflight$
begin
  if exists (
    select 1
    from public.hr_transactions ht
    where ht.event_id is not null
      and ht.event_key is not null
      and not exists (
        select 1
        from public.events e
        where e.id = ht.event_id
          and e.event_key = ht.event_key
      )
  ) then
    raise exception 'Existing hr_transactions contain mismatched event identifiers; reconcile them before applying this migration.';
  end if;
end;
$preflight$;

create or replace function public.enforce_hr_transaction_event_identity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.event_id is not null
     and new.event_key is not null
     and not exists (
       select 1
       from public.events e
       where e.id = new.event_id
         and e.event_key = new.event_key
     ) then
    raise exception 'Event ID and event key must refer to the same event.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_hr_transaction_event_identity() from public;
revoke all on function public.enforce_hr_transaction_event_identity() from anon, authenticated;

drop trigger if exists enforce_hr_transaction_event_identity on public.hr_transactions;
create trigger enforce_hr_transaction_event_identity
before insert or update of event_id, event_key
on public.hr_transactions
for each row
execute function public.enforce_hr_transaction_event_identity();
