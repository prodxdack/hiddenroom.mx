begin;
select plan(6);

select ok(not has_function_privilege('anon', 'public.admin_merge_public_user_profiles(text,text)', 'execute'), 'anon cannot invoke profile merge');
select ok(has_function_privilege('authenticated', 'public.admin_merge_public_user_profiles(text,text)', 'execute'), 'signed-in admins retain the profile merge RPC');

select ok(not has_function_privilege('anon', 'public.create_academy_module(jsonb)', 'execute'), 'anon cannot invoke Academia module creation');
select ok(has_function_privilege('authenticated', 'public.create_academy_module(jsonb)', 'execute'), 'signed-in Academia admins retain module creation');

select ok(not has_function_privilege('anon', 'public.finalize_predictor_match(uuid,integer,integer)', 'execute'), 'anon cannot invoke predictor finalization');
select ok(has_function_privilege('authenticated', 'public.finalize_predictor_match(uuid,integer,integer)', 'execute'), 'signed-in predictor admins retain match finalization');

select * from finish();
rollback;
