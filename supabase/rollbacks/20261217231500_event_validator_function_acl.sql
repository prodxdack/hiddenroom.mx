-- Rollback for 20261217231500_event_validator_function_acl.sql.
-- The preceding migration's rollback restores the old validator behavior.

grant execute on function public.can_validate_ticket_event(text, uuid) to anon;
grant execute on function public.can_validate_tickets(uuid) to anon;
grant execute on function public.can_view_tickets(uuid) to anon;
grant execute on function public.get_ticket_for_validation(text) to anon;
grant execute on function public.mark_ticket_used(text) to anon;

