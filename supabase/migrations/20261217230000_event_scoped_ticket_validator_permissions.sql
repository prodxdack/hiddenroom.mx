-- Event-scoped ticket validation.
-- A collaborator may validate only events explicitly assigned by an admin.

alter table public.event_user_permissions
  add column if not exists can_validate_tickets boolean not null default false;

comment on column public.event_user_permissions.can_validate_tickets is
  'Allows the assigned collaborator to validate ticket folios for this event only.';

create index if not exists event_user_permissions_ticket_validator_idx
  on public.event_user_permissions (event_id, user_id)
  where can_validate_tickets = true;

create or replace function public.can_validate_ticket_event(
  check_event_key text,
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and check_user_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1
        from public.event_user_permissions eup
        join public.events e on e.id = eup.event_id
        join public.users u on u.user_id = eup.user_id
        where u.id = check_user_id
          and e.event_key = trim(check_event_key)
          and eup.can_validate_tickets = true
      )
    );
$$;

revoke all on function public.can_validate_ticket_event(text, uuid) from public;
grant execute on function public.can_validate_ticket_event(text, uuid) to authenticated;

-- Compatibility summary only. It no longer reads the global
-- user_permissions tickets.validate/tickets.scan flags.
create or replace function public.can_validate_tickets(
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and check_user_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1
        from public.event_user_permissions eup
        join public.users u on u.user_id = eup.user_id
        where u.id = check_user_id
          and eup.can_validate_tickets = true
      )
    );
$$;

revoke all on function public.can_validate_tickets(uuid) from public;
grant execute on function public.can_validate_tickets(uuid) to authenticated;

-- Validators use the scoped lookup RPC. Direct table reads remain limited
-- to ticket view/edit permissions and administrators.
create or replace function public.can_view_tickets(
  check_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_admin()
    or public.has_ticket_permission('tickets.view', check_user_id)
    or public.has_ticket_permission('tickets.edit', check_user_id);
$$;

revoke all on function public.can_view_tickets(uuid) from public;
grant execute on function public.can_view_tickets(uuid) to authenticated;

drop policy if exists "event tickets authorized select" on public.event_tickets;
create policy "event tickets authorized select"
on public.event_tickets
for select
to authenticated
using (public.can_view_tickets());

create or replace function public.get_ticket_for_validation(p_folio text)
returns setof public.event_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_folio text := upper(trim(coalesce(p_folio, '')));
  ticket_event_key text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para validar tickets'
      using errcode = '42501';
  end if;

  if normalized_folio = '' then
    return;
  end if;

  select et.event_key
    into ticket_event_key
  from public.event_tickets et
  where et.folio = normalized_folio
  limit 1;

  if ticket_event_key is null then
    return;
  end if;

  if not public.can_validate_ticket_event(ticket_event_key, auth.uid()) then
    raise exception 'No tienes permiso para validar tickets de este evento'
      using errcode = '42501';
  end if;

  return query
  select et.*
  from public.event_tickets et
  where et.folio = normalized_folio
  limit 1;
end;
$$;

revoke all on function public.get_ticket_for_validation(text) from public;
grant execute on function public.get_ticket_for_validation(text) to authenticated;

create or replace function public.mark_ticket_used(ticket_folio text)
returns setof public.event_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_folio text := upper(trim(coalesce(ticket_folio, '')));
  ticket_event_key text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para validar tickets'
      using errcode = '42501';
  end if;

  select et.event_key
    into ticket_event_key
  from public.event_tickets et
  where et.folio = normalized_folio
  limit 1;

  if ticket_event_key is null
     or not public.can_validate_ticket_event(ticket_event_key, auth.uid()) then
    raise exception 'No tienes permiso para validar tickets de este evento'
      using errcode = '42501';
  end if;

  return query
  update public.event_tickets
  set
    status = 'used',
    used_at = now(),
    used_by = coalesce(auth.jwt() ->> 'email', auth.uid()::text),
    updated_at = now()
  where folio = normalized_folio
    and status = 'valid'
  returning *;
end;
$$;

revoke all on function public.mark_ticket_used(text) from public;
grant execute on function public.mark_ticket_used(text) to authenticated;

