-- Keep one anonymous requirement per current legal document/version.
-- Historical seed rules can contain duplicate equivalent global rows.

create or replace function public.legal_get_guest_requirements(
  p_module_key text,
  p_action_key text default null
)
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
  is_required boolean
)
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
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
  select distinct on (d.id, v.id)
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
    bool_or(r.is_required) over (partition by d.id, v.id)
  from public.legal_document_rules r
  join public.legal_documents d on d.id = r.document_id and d.status = 'published'
  join current_versions v on v.document_id = d.id
  where r.is_active
    and r.role_key = '*'
    and r.account_type is null
    and lower(r.module_key) = lower(btrim(coalesce(p_module_key, '')))
    and (p_action_key is null or r.action_key = '*' or lower(r.action_key) = lower(btrim(p_action_key)))
  order by d.id, v.id, r.is_required desc, r.action_key;
$$;

comment on function public.legal_get_guest_requirements(text, text) is
  'Returns one current anonymous legal requirement per document/version, deduplicating equivalent historical rules.';
