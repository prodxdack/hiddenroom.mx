-- Harden legacy SECURITY DEFINER helpers against caller-controlled schema resolution.
-- Rollback, only if required: ALTER FUNCTION ... RESET search_path for each function below.
do $$
begin
  if pg_catalog.to_regprocedure('public.my_user_id()') is not null then
    execute 'alter function public.my_user_id() set search_path = pg_catalog, public, auth, pg_temp';
  end if;
  if pg_catalog.to_regprocedure('public.prune_server_metrics()') is not null then
    execute 'alter function public.prune_server_metrics() set search_path = pg_catalog, public, pg_temp';
  end if;
  if pg_catalog.to_regprocedure('public.sync_public_user_email_from_auth()') is not null then
    execute 'alter function public.sync_public_user_email_from_auth() set search_path = pg_catalog, public, auth, pg_temp';
  end if;
end;
$$;
