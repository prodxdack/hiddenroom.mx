-- Local-only pgTAP coverage for anonymous acceptance and authenticated claim.
begin;

select plan(17);

insert into public.legal_documents (id, document_key, name, document_type, status)
values (
  '00000000-0000-4000-8000-000000000901',
  'test-global-terms',
  'Test global terms',
  'terms',
  'published'
)
on conflict (document_key) do update set status = 'published';

insert into public.legal_document_versions (
  id, document_id, version_label, content, content_sha256, status, effective_from
)
values (
  '00000000-0000-4000-8000-000000000902',
  '00000000-0000-4000-8000-000000000901',
  '1.0',
  'Synthetic legal fixture',
  repeat('a', 64),
  'published',
  now() - interval '1 minute'
)
on conflict (document_id, version_label) do update
set status = 'published', effective_from = now() - interval '1 minute';

insert into public.legal_document_rules (
  document_id, module_key, action_key, role_key, account_type, is_required, is_active
)
values (
  '00000000-0000-4000-8000-000000000901',
  'global',
  'site_access',
  '*',
  null,
  true,
  true
)
on conflict (document_id, module_key, action_key, role_key, account_type) do update
set is_required = true, is_active = true;

select ok(
  not has_table_privilege('anon', 'public.legal_guest_acceptances', 'INSERT'),
  'anon cannot insert guest acceptance rows directly'
);
select ok(
  not has_table_privilege('authenticated', 'public.legal_guest_acceptances', 'SELECT'),
  'authenticated cannot enumerate guest claim tokens'
);
select ok(
  has_function_privilege('anon', 'public.legal_get_guest_requirements(text,text)', 'execute'),
  'anon can read public legal requirements through the RPC'
);
select ok(
  has_function_privilege('anon', 'public.legal_record_guest_acceptance(uuid,uuid,text,text,text,text)', 'execute'),
  'anon can record a guest acceptance through the RPC'
);
select ok(
  not has_function_privilege('authenticated', 'public.legal_record_guest_acceptance(uuid,uuid,text,text,text,text)', 'execute'),
  'authenticated cannot use the guest-only acceptance RPC'
);
select ok(
  has_function_privilege('authenticated', 'public.legal_claim_guest_acceptance(text)', 'execute'),
  'authenticated can claim a guest acceptance through the RPC'
);
select ok(
  not has_function_privilege('anon', 'public.legal_claim_guest_acceptance(text)', 'execute'),
  'anon cannot claim a guest acceptance'
);

reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

select is(
  (select (count(*) > 0)::integer from public.legal_get_guest_requirements('global', 'site_access')),
  1,
  'anonymous visitors can discover the current public requirement'
);

create temporary table guest_fixture as
select *
from public.legal_record_guest_acceptance(
  '00000000-0000-4000-8000-000000000901',
  '00000000-0000-4000-8000-000000000902',
  'global',
  'site_access',
  'checkbox',
  'synthetic-test-agent'
);

reset role;
grant select on guest_fixture to authenticated;
select ok(
  (select claim_token ~ '^[0-9a-f]{64}$' from guest_fixture),
  'guest RPC returns a one-time token only to the caller'
);
select is(
  (select count(*)::integer from public.legal_guest_acceptances),
  1,
  'guest acceptance is stored server-side'
);
select is(
  (select claim_token_sha256 from public.legal_guest_acceptances limit 1),
  encode(extensions.digest((select claim_token from guest_fixture), 'sha256'), 'hex'),
  'only the token hash is persisted'
);

reset role;
insert into auth.users (id, aud, role, email, email_confirmed_at, created_at, updated_at)
values (
  '00000000-0000-4000-8000-000000000903',
  'authenticated',
  'authenticated',
  'legal-guest-test@example.invalid',
  now(),
  now(),
  now()
)
on conflict (id) do nothing;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-4000-8000-000000000903',
    'role', 'authenticated'
  )::text,
  true
);

select lives_ok(
  $$select public.legal_claim_guest_acceptance((select claim_token from guest_fixture))$$,
  'authenticated user can claim the guest acceptance'
);

reset role;
select is(
  (select count(*)::integer from public.legal_acceptances where auth_user_id = '00000000-0000-4000-8000-000000000903'),
  1,
  'claim creates an account-bound acceptance'
);
select is(
  (select source_guest_acceptance_id from public.legal_acceptances where auth_user_id = '00000000-0000-4000-8000-000000000903'),
  (select guest_acceptance_id from guest_fixture),
  'account acceptance preserves its guest source'
);
select ok(
  (select guest_accepted_at < accepted_at from public.legal_acceptances where auth_user_id = '00000000-0000-4000-8000-000000000903'),
  'original guest timestamp is preserved separately from claim time'
);
select is(
  (select count(*)::integer from public.legal_guest_acceptances where claimed_auth_user_id = '00000000-0000-4000-8000-000000000903'),
  1,
  'guest token becomes single-use after claim'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-4000-8000-000000000903',
    'role', 'authenticated'
  )::text,
  true
);
select throws_ok(
  $$select public.legal_claim_guest_acceptance((select claim_token from guest_fixture))$$,
  null,
  null,
  'a claimed token cannot be reused'
);

select * from finish();
rollback;
