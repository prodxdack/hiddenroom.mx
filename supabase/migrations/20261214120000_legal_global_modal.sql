-- Authenticated legal gate for the global site modal.
-- Applicability is resolved server-side from the account profile and active membership.

do $$
declare
  v_membership uuid := '00000000-0000-4000-8000-000000000a04';
  v_membership_version uuid := '00000000-0000-4000-8000-000000000a14';
begin
  insert into public.legal_documents (
    id, document_key, name, description, document_type, status
  ) values (
    v_membership,
    'hiddenroom-membership-terms',
    'Términos y condiciones de membresía de estudio',
    'Condiciones aplicables a las membresías de estudio de Hidden Room.',
    'contract',
    'published'
  )
  on conflict (document_key) do update
    set name = excluded.name,
        description = excluded.description,
        document_type = excluded.document_type,
        status = excluded.status;

  select id into v_membership
  from public.legal_documents
  where document_key = 'hiddenroom-membership-terms';

  insert into public.legal_document_versions (
    id, document_id, version_label, storage_path, mime_type,
    content_sha256, status, published_at, effective_from, requires_reacceptance
  ) values (
    v_membership_version,
    v_membership,
    '1.0',
    'https://hiddenroom.mx/docs/TyC_MEMBRESI%CC%81A_ESTUDIO.pdf',
    'application/pdf',
    '8f5372b9720e93b9d4d1b4fbe2dc8ade85595571b95b262bbd7dfcab18239ae4',
    'published',
    now(),
    now(),
    true
  )
  on conflict (document_id, version_label) do nothing;

  insert into public.legal_document_rules (
    document_id, module_key, action_key, role_key, account_type, is_required, is_active
  ) values (
    v_membership,
    'membership',
    'site_access',
    '*',
    'membership',
    true,
    true
  )
  on conflict (document_id, module_key, action_key, role_key, account_type) do update
    set is_required = excluded.is_required,
        is_active = excluded.is_active;
end;
$$;

create or replace function public.legal_get_pending_requirements()
returns table (
  document_id uuid,
  document_key text,
  name text,
  description text,
  document_type text,
  version_id uuid,
  version_label text,
  content text,
  storage_path text,
  mime_type text,
  content_sha256 text,
  module_key text,
  action_key text,
  is_required boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_roles text[] := array['client'];
  v_business_user_id text;
  v_is_producer boolean := false;
  v_has_membership boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select
    nullif(btrim(u.user_id), ''),
    coalesce(regexp_split_to_array(lower(nullif(btrim(u.roles), '')), '\s*,\s*'), array['client'])
  into v_business_user_id, v_roles
  from public.users u
  where u.id = auth.uid()
  limit 1;

  v_is_producer := 'pr' = any(v_roles) or 'producer' = any(v_roles);
  v_has_membership := v_business_user_id is not null and exists (
    select 1
    from public.memberships m
    where m.user_id = v_business_user_id
      and lower(coalesce(m.status, '')) = 'active'
      and (m.start_date is null or m.start_date <= current_date)
      and (m.end_date is null or m.end_date >= current_date)
  );

  return query
  with current_versions as (
    select distinct on (v.document_id)
      v.*
    from public.legal_document_versions v
    join public.legal_documents d on d.id = v.document_id
    where d.status = 'published'
      and v.status = 'published'
      and v.effective_from <= now()
    order by v.document_id, v.effective_from desc, v.published_at desc nulls last, v.created_at desc
  )
  select distinct on (d.id, lower(r.module_key), lower(r.action_key))
    d.id,
    d.document_key,
    d.name,
    d.description,
    d.document_type,
    v.id,
    v.version_label,
    v.content,
    v.storage_path,
    v.mime_type,
    v.content_sha256,
    lower(r.module_key),
    lower(r.action_key),
    r.is_required
  from public.legal_document_rules r
  join public.legal_documents d on d.id = r.document_id and d.status = 'published'
  join current_versions v on v.document_id = d.id
  where r.is_active
    and r.is_required
    and (r.account_type is null or (lower(r.account_type) = 'membership' and v_has_membership))
    and (
      r.role_key = '*'
      or lower(r.role_key) = any(v_roles)
      or (lower(r.role_key) = 'producer' and v_is_producer)
    )
    and not (
      lower(r.module_key) = 'beatstore'
      and lower(r.action_key) = 'publish_beat'
      and not v_is_producer
    )
    and not exists (
      select 1
      from public.legal_acceptances a
      where a.auth_user_id = auth.uid()
        and a.version_id = v.id
        and lower(a.module_key) = lower(r.module_key)
        and lower(coalesce(a.action_key, '')) = lower(coalesce(r.action_key, ''))
    )
  order by d.id, lower(r.module_key), lower(r.action_key), d.name;
end;
$$;

create or replace function public.legal_record_authenticated_acceptance(
  p_document_id uuid,
  p_version_id uuid,
  p_module_key text,
  p_action_key text default null,
  p_method text default 'checkbox',
  p_user_agent text default null
)
returns public.legal_acceptances
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  current_version public.legal_document_versions;
  accepted public.legal_acceptances;
  v_rule record;
  v_roles text[] := array['client'];
  v_business_user_id text;
  v_is_producer boolean := false;
  v_has_membership boolean := false;
  normalized_module text := lower(btrim(coalesce(p_module_key, '')));
  normalized_action text := lower(btrim(coalesce(p_action_key, '')));
  normalized_method text := lower(btrim(coalesce(p_method, 'checkbox')));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if normalized_module = '' then raise exception 'Module is required'; end if;
  if normalized_method not in ('checkbox', 'button', 'signature', 'other') then
    raise exception 'Invalid acceptance method';
  end if;

  select
    nullif(btrim(u.user_id), ''),
    coalesce(regexp_split_to_array(lower(nullif(btrim(u.roles), '')), '\s*,\s*'), array['client'])
  into v_business_user_id, v_roles
  from public.users u
  where u.id = auth.uid()
  limit 1;

  v_is_producer := 'pr' = any(v_roles) or 'producer' = any(v_roles);
  v_has_membership := v_business_user_id is not null and exists (
    select 1
    from public.memberships m
    where m.user_id = v_business_user_id
      and lower(coalesce(m.status, '')) = 'active'
      and (m.start_date is null or m.start_date <= current_date)
      and (m.end_date is null or m.end_date >= current_date)
  );

  select v.* into current_version
  from public.legal_document_versions v
  join public.legal_documents d on d.id = v.document_id and d.status = 'published'
  where v.id = p_version_id
    and v.document_id = p_document_id
    and v.status = 'published'
    and v.effective_from <= now()
  limit 1;
  if current_version.id is null then
    raise exception 'The legal version is not current';
  end if;

  select r.* into v_rule
  from public.legal_document_rules r
  where r.document_id = p_document_id
    and r.is_active
    and r.is_required
    and lower(r.module_key) = normalized_module
    and lower(r.action_key) = normalized_action
    and (r.account_type is null or (lower(r.account_type) = 'membership' and v_has_membership))
    and (
      r.role_key = '*'
      or lower(r.role_key) = any(v_roles)
      or (lower(r.role_key) = 'producer' and v_is_producer)
    )
    and not (
      lower(r.module_key) = 'beatstore'
      and lower(r.action_key) = 'publish_beat'
      and not v_is_producer
    )
  limit 1;
  if not found then
    raise exception 'The legal document is not applicable to this account';
  end if;

  insert into public.legal_acceptances (
    auth_user_id,
    document_id,
    version_id,
    module_key,
    action_key,
    method,
    content_sha256,
    user_agent,
    accepted_at
  ) values (
    auth.uid(),
    p_document_id,
    p_version_id,
    normalized_module,
    normalized_action,
    normalized_method,
    current_version.content_sha256,
    left(nullif(btrim(p_user_agent), ''), 512),
    clock_timestamp()
  )
  on conflict (auth_user_id, version_id, module_key, action_key) do nothing
  returning * into accepted;

  if accepted.id is null then
    select * into accepted
    from public.legal_acceptances
    where auth_user_id = auth.uid()
      and version_id = p_version_id
      and module_key = normalized_module
      and action_key = normalized_action;
  end if;

  return accepted;
end;
$$;

revoke all on function public.legal_get_pending_requirements() from public, anon;
grant execute on function public.legal_get_pending_requirements() to authenticated;
revoke all on function public.legal_record_authenticated_acceptance(uuid, uuid, text, text, text, text) from public, anon;
grant execute on function public.legal_record_authenticated_acceptance(uuid, uuid, text, text, text, text) to authenticated;

comment on function public.legal_get_pending_requirements() is
  'Returns current required legal documents not yet accepted by auth.uid(), including global, producer, and active-membership requirements.';
comment on function public.legal_record_authenticated_acceptance(uuid, uuid, text, text, text, text) is
  'Records an account-bound acceptance after validating the current version and server-side account applicability.';
