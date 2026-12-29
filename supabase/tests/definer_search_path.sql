begin;
select plan(6);

select ok(
  exists (select 1 from pg_proc where oid = 'public.my_user_id()'::regprocedure and prosecdef),
  'my_user_id remains SECURITY DEFINER'
);
select ok(
  exists (select 1 from pg_proc where oid = 'public.my_user_id()'::regprocedure and proconfig @> array['search_path=pg_catalog, public, auth, pg_temp']),
  'my_user_id has a fixed search_path'
);

select ok(
  exists (select 1 from pg_proc where oid = 'public.prune_server_metrics()'::regprocedure and prosecdef),
  'prune_server_metrics remains SECURITY DEFINER'
);
select ok(
  exists (select 1 from pg_proc where oid = 'public.prune_server_metrics()'::regprocedure and proconfig @> array['search_path=pg_catalog, public, pg_temp']),
  'prune_server_metrics has a fixed search_path'
);

select ok(
  exists (select 1 from pg_proc where oid = 'public.sync_public_user_email_from_auth()'::regprocedure and prosecdef),
  'sync_public_user_email_from_auth remains SECURITY DEFINER'
);
select ok(
  exists (select 1 from pg_proc where oid = 'public.sync_public_user_email_from_auth()'::regprocedure and proconfig @> array['search_path=pg_catalog, public, auth, pg_temp']),
  'sync_public_user_email_from_auth has a fixed search_path'
);

select * from finish();
rollback;
