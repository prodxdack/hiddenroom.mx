begin;
select plan(10);

select ok(not has_function_privilege('anon', 'public.admin_merge_public_user_profiles(text,text)', 'execute'), 'anon cannot invoke profile merge');
select ok(has_function_privilege('authenticated', 'public.admin_merge_public_user_profiles(text,text)', 'execute'), 'signed-in admins retain the profile merge RPC');

select ok(not has_function_privilege('anon', 'public.create_academy_module(jsonb)', 'execute'), 'anon cannot invoke Academia module creation');
select ok(has_function_privilege('authenticated', 'public.create_academy_module(jsonb)', 'execute'), 'signed-in Academia admins retain module creation');

select ok(not has_function_privilege('anon', 'public.finalize_predictor_match(uuid,integer,integer)', 'execute'), 'anon cannot invoke predictor finalization');
select ok(has_function_privilege('authenticated', 'public.finalize_predictor_match(uuid,integer,integer)', 'execute'), 'signed-in predictor admins retain match finalization');

select ok(not has_function_privilege('anon', 'public.delete_beat_license_if_unused(uuid)', 'execute'), 'anon cannot invoke beat license deletion');
select ok(has_function_privilege('authenticated', 'public.delete_beat_license_if_unused(uuid)', 'execute'), 'signed-in admins retain beat license deletion');

select ok(not has_function_privilege('anon', 'public.can_manage_beat_product(uuid)', 'execute'), 'anon cannot call the Beat Store producer permission helper');
select ok(has_function_privilege('authenticated', 'public.can_manage_beat_product(uuid)', 'execute'), 'signed-in producers and admins retain the Beat Store permission helper');

select * from finish();
rollback;
