-- The RPC is admin-gated internally and only called by the authenticated ticket admin UI.
-- Remove any direct anon grant left by project default privileges; retain the signed-in path.
revoke execute on function public.delete_ticket_batch(text, integer, integer) from public, anon;
grant execute on function public.delete_ticket_batch(text, integer, integer) to authenticated;
