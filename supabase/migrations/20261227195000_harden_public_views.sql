-- Make public reporting views honor the caller's RLS policies.
-- This migration removes broad view privileges and exposes read-only access to signed-in clients.
set lock_timeout = '5s';
set statement_timeout = '60s';

alter view public.hr_event_transactions_clean set (security_invoker = true);
alter view public.membership_dashboard set (security_invoker = true);
alter view public.predictor_leaderboard set (security_invoker = true);
alter view public.users_safe set (security_invoker = true);

revoke all on table
  public.hr_event_transactions_clean,
  public.membership_dashboard,
  public.predictor_leaderboard,
  public.users_safe
from public, anon, authenticated;

grant select on table
  public.hr_event_transactions_clean,
  public.membership_dashboard,
  public.predictor_leaderboard,
  public.users_safe
to authenticated;

-- This mutator is called by trusted SECURITY DEFINER trigger wrappers, not by clients.
-- Revoke direct RPC access because its arguments can reassign contest users and tickets.
revoke all on function public.sync_ig_contest_benefits_for_user(text, text, text, text)
from public, anon, authenticated;

-- This account-existence helper has no in-repo caller and exposes email registration state.
revoke all on function public.email_is_registered(text)
from public, anon, authenticated;

-- These permission helpers accept a caller-supplied user id. RLS and signed-in
-- functions still need them, but anonymous clients must not enumerate access.
-- Keep the existing authenticated grants so signed-in RLS policies continue to work.
revoke all on function public.has_ticket_permission(text, uuid) from public, anon;
revoke all on function public.has_scrum_event_permission(text, uuid, uuid) from public, anon;
-- This lookup accepts an arbitrary user id and is only used by signed-in predictor RLS.
revoke all on function public.predictor_prediction_exists(uuid, uuid) from public, anon;
