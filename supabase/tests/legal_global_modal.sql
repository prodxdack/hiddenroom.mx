-- Local-only pgTAP coverage for authenticated global legal requirements.
begin;

select plan(13);

insert into auth.users (id, aud, role, email, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000904', 'authenticated', 'authenticated', 'legal-modal-client@example.invalid', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000905', 'authenticated', 'authenticated', 'legal-modal-producer@example.invalid', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000906', 'authenticated', 'authenticated', 'legal-modal-member@example.invalid', now(), now(), now())
on conflict (id) do nothing;

insert into public.users (id, user_id, roles, email)
values
  ('00000000-0000-4000-8000-000000000905', 'synthetic-producer', 'pr', 'legal-modal-producer@example.invalid'),
  ('00000000-0000-4000-8000-000000000906', 'synthetic-member', 'client', 'legal-modal-member@example.invalid')
on conflict (id) do update
set user_id = excluded.user_id,
    roles = excluded.roles;

insert into public.memberships (id, user_id, status, start_date, end_date)
values ('00000000-0000-4000-8000-000000000907', 'synthetic-member', 'active', current_date - 1, current_date + 30)
on conflict (id) do update
set status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date;

select ok(has_function_privilege('authenticated', 'public.legal_get_pending_requirements()', 'execute'), 'authenticated can query account legal requirements');
select ok(not has_function_privilege('anon', 'public.legal_get_pending_requirements()', 'execute'), 'anon cannot query account legal requirements');
select ok(has_function_privilege('authenticated', 'public.legal_record_authenticated_acceptance(uuid,uuid,text,text,text,text)', 'execute'), 'authenticated can record an account acceptance through the RPC');
select ok(not has_function_privilege('anon', 'public.legal_record_authenticated_acceptance(uuid,uuid,text,text,text,text)', 'execute'), 'anon cannot record an account acceptance');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000904', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.legal_get_pending_requirements() where document_key = 'hiddenroom-terms'), 1, 'a client sees the pending global terms');
select is((select count(*)::integer from public.legal_get_pending_requirements() where module_key = 'beatstore'), 0, 'a client does not see producer-only Beat Store terms');
select is((select count(*)::integer from public.legal_get_pending_requirements() where module_key = 'membership'), 0, 'a non-member does not see membership terms');
select lives_ok($$select public.legal_record_authenticated_acceptance(
  (select document_id from public.legal_get_pending_requirements() where document_key = 'hiddenroom-terms' limit 1),
  (select version_id from public.legal_get_pending_requirements() where document_key = 'hiddenroom-terms' limit 1),
  'global', 'site_access', 'checkbox', 'synthetic-client')$$, 'the authenticated RPC records a server-validated acceptance');
select is((select count(*)::integer from public.legal_get_pending_requirements() where document_key = 'hiddenroom-terms'), 0, 'accepted global terms no longer appear as pending');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000905', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.legal_get_pending_requirements() where module_key = 'beatstore'), 1, 'a producer sees the pending Beat Store terms');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000000906', 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.legal_get_pending_requirements() where module_key = 'membership'), 1, 'an active member sees the pending membership terms');

reset role;
select is((select count(*)::integer from public.legal_acceptances where auth_user_id = '00000000-0000-4000-8000-000000000904'), 1, 'the acceptance is linked to the authenticated account');
select ok((select content_sha256 ~ '^[0-9a-f]{64}$' from public.legal_acceptances where auth_user_id = '00000000-0000-4000-8000-000000000904'), 'the acceptance stores the current document hash');

select * from finish();
rollback;
