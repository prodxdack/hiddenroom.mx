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
