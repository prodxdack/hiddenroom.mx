-- Admin RPCs are only called from signed-in admin flows.
revoke execute on function public.admin_merge_public_user_profiles(text, text) from public, anon;
grant execute on function public.admin_merge_public_user_profiles(text, text) to authenticated;

revoke execute on function public.create_academy_module(jsonb) from public, anon;
grant execute on function public.create_academy_module(jsonb) to authenticated;

revoke execute on function public.finalize_predictor_match(uuid, integer, integer) from public, anon;
grant execute on function public.finalize_predictor_match(uuid, integer, integer) to authenticated;

revoke execute on function public.delete_beat_license_if_unused(uuid) from public, anon;
grant execute on function public.delete_beat_license_if_unused(uuid) to authenticated;

revoke execute on function public.can_manage_beat_product(uuid) from public, anon;
grant execute on function public.can_manage_beat_product(uuid) to authenticated;
