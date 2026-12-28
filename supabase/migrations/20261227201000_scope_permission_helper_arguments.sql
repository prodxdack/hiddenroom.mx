-- Caller-supplied identity arguments are only valid for the current user or an administrator.
-- Keep these SECURITY DEFINER helpers usable by authenticated RLS policies.
set lock_timeout = '5s';
set statement_timeout = '60s';

create or replace function public.has_ticket_permission(
  permission_name text,
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select
    coalesce(public.is_admin(), false)
    or (
      check_user_id = auth.uid()
      and exists (
        select 1
        from public.user_permissions up
        where up.user_id = check_user_id::text
          and up.permission_key = permission_name
      )
    );
$function$;

create or replace function public.has_scrum_event_permission(
  permission_name text,
  check_event_id uuid,
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select
    coalesce(public.is_admin(), false)
    or (
      check_user_id = auth.uid()
      and check_user_id is not null
      and check_event_id is not null
      and permission_name in ('scrum.view', 'scrum.edit')
      and exists (
        select 1
        from public.user_permissions up
        where up.user_id = check_user_id::text
          and (
            up.permission_key = permission_name
            or (permission_name = 'scrum.view' and up.permission_key = 'scrum.edit')
          )
      )
      and exists (
        select 1
        from public.event_user_permissions eup
        join public.users u on u.user_id = eup.user_id
        where u.id = check_user_id
          and eup.event_id = check_event_id
          and lower(coalesce(u.roles, '')) ~ '(^|,)[[:space:]]*(pr|collaborator|partner|admin)[[:space:]]*(,|$)'
          and (
            (permission_name = 'scrum.view' and (eup.can_view_scrum = true or eup.can_edit_scrum = true))
            or (permission_name = 'scrum.edit' and eup.can_edit_scrum = true)
          )
      )
    );
$function$;

create or replace function public.predictor_prediction_exists(
  p_match_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select
    (p_user_id = auth.uid() or coalesce(public.is_admin(), false))
    and exists (
      select 1
      from public.predictor_predictions p
      where p.match_id = p_match_id
        and p.user_id = p_user_id
    );
$function$;
