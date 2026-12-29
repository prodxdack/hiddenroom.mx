-- These permission helpers accept a user ID for RLS and internal checks.
-- Restrict ordinary callers to their own ID; admins and trusted service-role calls retain the needed scope.
create or replace function public.can_import_passline_tickets(
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    check_user_id is not null
    and (
      coalesce(check_user_id = auth.uid(), false)
      or coalesce(public.is_admin(), false)
      or coalesce(auth.role() = 'service_role', false)
    )
    and (
      coalesce(public.is_admin(), false)
      or exists (
        select 1
        from public.user_permissions up
        where up.user_id = check_user_id::text
          and up.permission_key in ('erp.finance.input', 'erp.ops.input')
      )
    );
$$;

create or replace function public.has_academia_admin_permission(
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    check_user_id is not null
    and (
      coalesce(check_user_id = auth.uid(), false)
      or coalesce(public.is_admin(), false)
      or coalesce(auth.role() = 'service_role', false)
    )
    and (
      coalesce(public.is_admin(), false)
      or exists (
        select 1
        from public.user_permissions up
        where up.user_id::text = check_user_id::text
          and up.permission_key = 'academia.admin'
      )
    );
$$;

create or replace function public.has_media_posts_permission(
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    check_user_id is not null
    and (
      coalesce(check_user_id = auth.uid(), false)
      or coalesce(public.is_admin(), false)
      or coalesce(auth.role() = 'service_role', false)
    )
    and (
      coalesce(public.is_admin(), false)
      or exists (
        select 1
        from public.user_permissions up
        where up.user_id::text = check_user_id::text
          and up.permission_key = 'media.posts'
      )
    );
$$;

revoke all on function public.can_edit_tickets(uuid) from public, anon;
revoke all on function public.can_import_passline_tickets(uuid) from public, anon;
revoke all on function public.has_academia_admin_permission(uuid) from public, anon;
revoke all on function public.has_media_posts_permission(uuid) from public;

grant execute on function public.can_edit_tickets(uuid) to authenticated;
grant execute on function public.can_import_passline_tickets(uuid) to authenticated;
grant execute on function public.has_academia_admin_permission(uuid) to authenticated;
grant execute on function public.has_media_posts_permission(uuid) to anon, authenticated;
