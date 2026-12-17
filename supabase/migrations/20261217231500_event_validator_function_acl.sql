-- Remove legacy direct anon EXECUTE grants from the event-scoped validator API.

revoke all on function public.can_validate_ticket_event(text, uuid) from anon, public;
grant execute on function public.can_validate_ticket_event(text, uuid) to authenticated;

revoke all on function public.can_validate_tickets(uuid) from anon, public;
grant execute on function public.can_validate_tickets(uuid) to authenticated;

revoke all on function public.can_view_tickets(uuid) from anon, public;
grant execute on function public.can_view_tickets(uuid) to authenticated;

revoke all on function public.get_ticket_for_validation(text) from anon, public;
grant execute on function public.get_ticket_for_validation(text) to authenticated;

revoke all on function public.mark_ticket_used(text) from anon, public;
grant execute on function public.mark_ticket_used(text) to authenticated;

