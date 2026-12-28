-- Store brand settings access contract. Synthetic identities only.
begin;
select plan(14);

select has_table('public', 'store_brand_settings', 'brand settings table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.store_brand_settings'::regclass), 'brand settings RLS is enabled');
select ok(has_table_privilege('anon', 'public.store_brand_settings', 'SELECT'), 'anon can read public brand settings');
select ok(not has_table_privilege('anon', 'public.store_brand_settings', 'UPDATE'), 'anon cannot update brand settings');
select ok(has_column_privilege('authenticated', 'public.store_brand_settings', 'store_name', 'UPDATE'), 'authenticated can reach the admin-guarded update policy');
select ok(not has_column_privilege('authenticated', 'public.users', 'roles', 'UPDATE'), 'authenticated cannot change the role source used by the admin guard');
select is((select store_name from public.store_brand_settings where id = 'default'), 'Hidden Room', 'Hidden Room brand is the safe default');
select ok((select support_url ~ '^https://' from public.store_brand_settings where id = 'default'), 'default support URL uses HTTPS');
select ok((select logo_url ~ '^https://' from public.store_brand_settings where id = 'default'), 'default logo URL uses HTTPS');

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-8000-00000000c001', 'authenticated', 'authenticated', 'brand-admin@example.test', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-00000000c002', 'authenticated', 'authenticated', 'brand-client@example.test', '{}'::jsonb, '{}'::jsonb, now(), now());
insert into public.users (id, display_name, email, username, roles, has_auth)
values
  ('00000000-0000-4000-8000-00000000c001', 'Synthetic brand admin', 'brand-admin@example.test', 'brand-admin', 'admin', true),
  ('00000000-0000-4000-8000-00000000c002', 'Synthetic brand client', 'brand-client@example.test', 'brand-client', 'client', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c002', true);
update public.store_brand_settings set store_name = 'Client must not edit' where id = 'default';
select is((select store_name from public.store_brand_settings where id = 'default'), 'Hidden Room', 'non-admin cannot update brand settings');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000c001', true);
select lives_ok(
  $fixture$update public.store_brand_settings set store_name = 'Synthetic Shop', logo_url = 'https://example.test/logo.webp' where id = 'default'$fixture$,
  'admin can update brand settings'
);
select is((select store_name from public.store_brand_settings where id = 'default'), 'Synthetic Shop', 'admin update is persisted');
select is((select logo_url from public.store_brand_settings where id = 'default'), 'https://example.test/logo.webp', 'admin can update the business logo');

reset role;
set local role anon;
select throws_ok(
  $$update public.store_brand_settings set store_name = 'Anonymous Shop' where id = 'default'$$,
  '42501',
  null,
  'anon cannot update brand settings'
);
reset role;

select * from finish();
rollback;
