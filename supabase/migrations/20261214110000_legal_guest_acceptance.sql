-- Hidden Room / legal acceptance bridge
-- Public documents may be read without a session. A guest acceptance is kept
-- separate from the account-bound acceptance until the visitor authenticates.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  document_key text not null unique,
  name text not null,
  description text,
  document_type text not null default 'terms',
  status text not null default 'draft',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legal_documents_key_check check (document_key ~ '^[a-z0-9][a-z0-9._-]{2,119}$'),
  constraint legal_documents_type_check check (document_type in ('terms', 'contract', 'policy', 'consent', 'notice', 'other')),
  constraint legal_documents_status_check check (status in ('draft', 'published', 'archived'))
);

create table if not exists public.legal_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.legal_documents(id) on delete cascade,
  version_label text not null,
  content text,
  storage_path text,
  mime_type text,
  content_sha256 text not null,
  status text not null default 'draft',
  published_at timestamptz,
  effective_from timestamptz not null default now(),
  requires_reacceptance boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint legal_document_versions_hash_check check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint legal_document_versions_status_check check (status in ('draft', 'published', 'archived')),
  constraint legal_document_versions_source_check check (
    nullif(btrim(content), '') is not null or nullif(btrim(storage_path), '') is not null
  ),
  unique (document_id, version_label)
);

create table if not exists public.legal_document_rules (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.legal_documents(id) on delete cascade,
  module_key text not null,
  action_key text not null default '*',
  role_key text not null default '*',
  account_type text,
  is_required boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (document_id, module_key, action_key, role_key, account_type)
);

create table if not exists public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  document_id uuid not null references public.legal_documents(id) on delete restrict,
  version_id uuid not null references public.legal_document_versions(id) on delete restrict,
  module_key text not null,
  action_key text not null default '',
  method text not null default 'checkbox',
  content_sha256 text not null,
  user_agent text,
  accepted_at timestamptz not null default now(),
  source_guest_acceptance_id uuid,
  guest_accepted_at timestamptz,
  constraint legal_acceptances_method_check check (method in ('checkbox', 'button', 'signature', 'other')),
  constraint legal_acceptances_hash_check check (content_sha256 ~ '^[0-9a-f]{64}$'),
  unique (auth_user_id, version_id, module_key, action_key)
);

alter table public.legal_acceptances
  add column if not exists source_guest_acceptance_id uuid;
alter table public.legal_acceptances
  add column if not exists guest_accepted_at timestamptz;
alter table public.legal_acceptances
  alter column accepted_at set default clock_timestamp();

create table if not exists public.legal_guest_acceptances (
  id uuid primary key default gen_random_uuid(),
  claim_token_sha256 text not null unique,
  document_id uuid not null references public.legal_documents(id) on delete restrict,
  version_id uuid not null references public.legal_document_versions(id) on delete restrict,
  module_key text not null,
  action_key text not null default '',
  method text not null default 'checkbox',
  content_sha256 text not null,
  user_agent text,
  accepted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  claimed_at timestamptz,
  claimed_auth_user_id uuid references auth.users(id) on delete set null,
  constraint legal_guest_acceptances_token_hash_check check (claim_token_sha256 ~ '^[0-9a-f]{64}$'),
  constraint legal_guest_acceptances_method_check check (method in ('checkbox', 'button', 'signature', 'other')),
  constraint legal_guest_acceptances_hash_check check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint legal_guest_acceptances_claim_check check (
    (claimed_at is null and claimed_auth_user_id is null)
    or (claimed_at is not null and claimed_auth_user_id is not null)
  )
);
alter table public.legal_guest_acceptances
  alter column accepted_at set default clock_timestamp();
alter table public.legal_guest_acceptances
  alter column expires_at set default (clock_timestamp() + interval '30 days');

alter table public.legal_acceptances
  drop constraint if exists legal_acceptances_guest_source_fk;
alter table public.legal_acceptances
  add constraint legal_acceptances_guest_source_fk
  foreign key (source_guest_acceptance_id)
  references public.legal_guest_acceptances(id)
  on delete set null;

create index if not exists legal_document_versions_current_idx
  on public.legal_document_versions (document_id, status, effective_from desc);
create index if not exists legal_document_rules_lookup_idx
  on public.legal_document_rules (module_key, action_key, is_active);
create index if not exists legal_acceptances_user_idx
  on public.legal_acceptances (auth_user_id, accepted_at desc);
create index if not exists legal_guest_acceptances_expiry_idx
  on public.legal_guest_acceptances (expires_at, claimed_at);
create index if not exists legal_guest_acceptances_user_idx
  on public.legal_guest_acceptances (claimed_auth_user_id, claimed_at desc);

create or replace function public.legal_lock_acceptance_history()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  raise exception 'Legal acceptance history is immutable';
end;
$$;

drop trigger if exists legal_acceptances_immutable on public.legal_acceptances;
create trigger legal_acceptances_immutable
before update or delete on public.legal_acceptances
for each row execute function public.legal_lock_acceptance_history();

create or replace function public.legal_lock_guest_acceptance()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if old.claim_token_sha256 is distinct from new.claim_token_sha256
     or old.document_id is distinct from new.document_id
     or old.version_id is distinct from new.version_id
     or old.module_key is distinct from new.module_key
     or old.action_key is distinct from new.action_key
     or old.method is distinct from new.method
     or old.content_sha256 is distinct from new.content_sha256
     or old.user_agent is distinct from new.user_agent
     or old.accepted_at is distinct from new.accepted_at
     or old.expires_at is distinct from new.expires_at
     or old.claimed_at is not null
     or old.claimed_auth_user_id is not null
     or new.claimed_at is null
     or new.claimed_auth_user_id is distinct from auth.uid() then
    raise exception 'Guest legal acceptance history is immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists legal_guest_acceptances_immutable on public.legal_guest_acceptances;
create trigger legal_guest_acceptances_immutable
before update or delete on public.legal_guest_acceptances
for each row execute function public.legal_lock_guest_acceptance();

alter table public.legal_documents enable row level security;
alter table public.legal_document_versions enable row level security;
alter table public.legal_document_rules enable row level security;
alter table public.legal_acceptances enable row level security;
alter table public.legal_guest_acceptances enable row level security;

revoke all on table public.legal_guest_acceptances from public, anon, authenticated;
revoke all on table public.legal_acceptances from public, anon, authenticated;
revoke all on table public.legal_documents from public, anon, authenticated;
revoke all on table public.legal_document_versions from public, anon, authenticated;
revoke all on table public.legal_document_rules from public, anon, authenticated;
grant select on table public.legal_documents to anon, authenticated;
grant select on table public.legal_document_versions to anon, authenticated;
grant select on table public.legal_document_rules to anon, authenticated;
grant select on table public.legal_acceptances to authenticated;

drop policy if exists "legal documents published public read" on public.legal_documents;
create policy "legal documents published public read"
  on public.legal_documents for select
  to anon, authenticated
  using (status = 'published');

drop policy if exists "legal document versions published public read" on public.legal_document_versions;
create policy "legal document versions published public read"
  on public.legal_document_versions for select
  to anon, authenticated
  using (
    status = 'published'
    and effective_from <= now()
    and exists (
      select 1
      from public.legal_documents d
      where d.id = legal_document_versions.document_id
        and d.status = 'published'
    )
  );

drop policy if exists "legal document rules active public read" on public.legal_document_rules;
create policy "legal document rules active public read"
  on public.legal_document_rules for select
  to anon, authenticated
  using (is_active);

drop policy if exists "legal acceptances own read" on public.legal_acceptances;
create policy "legal acceptances own read"
  on public.legal_acceptances for select
  to authenticated
  using (auth_user_id = auth.uid());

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
  select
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
    r.is_required
  from public.legal_document_rules r
  join public.legal_documents d on d.id = r.document_id and d.status = 'published'
  join current_versions v on v.document_id = d.id
  where r.is_active
    and r.role_key = '*'
    and r.account_type is null
    and lower(r.module_key) = lower(btrim(coalesce(p_module_key, '')))
    and (p_action_key is null or r.action_key = '*' or lower(r.action_key) = lower(btrim(p_action_key)))
  order by d.name;
$$;

create or replace function public.legal_record_guest_acceptance(
  p_document_id uuid,
  p_version_id uuid,
  p_module_key text,
  p_action_key text default null,
  p_method text default 'checkbox',
  p_user_agent text default null
)
returns table (
  guest_acceptance_id uuid,
  claim_token text,
  expires_at timestamptz,
  document_id uuid,
  version_id uuid,
  content_sha256 text
)
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  current_version public.legal_document_versions;
  guest_id uuid;
  raw_token text;
  normalized_module text := lower(btrim(coalesce(p_module_key, '')));
  normalized_action text := lower(btrim(coalesce(p_action_key, '')));
  normalized_method text := lower(btrim(coalesce(p_method, 'checkbox')));
  expires timestamptz := now() + interval '30 days';
begin
  if auth.uid() is not null then
    raise exception 'Guest acceptance requires an anonymous session';
  end if;
  if normalized_module = '' then raise exception 'Module is required'; end if;
  if normalized_method not in ('checkbox', 'button', 'signature', 'other') then
    raise exception 'Invalid acceptance method';
  end if;

  select v.* into current_version
  from public.legal_document_versions v
  join public.legal_documents d on d.id = v.document_id and d.status = 'published'
  where v.id = p_version_id
    and v.document_id = p_document_id
    and v.status = 'published'
    and v.effective_from <= now()
  order by v.effective_from desc, v.published_at desc nulls last
  limit 1;

  if current_version.id is null then
    raise exception 'The legal version is not current';
  end if;
  if not exists (
    select 1
    from public.legal_document_rules r
    where r.document_id = p_document_id
      and r.is_active
      and r.is_required
      and r.role_key = '*'
      and r.account_type is null
      and lower(r.module_key) = normalized_module
      and (r.action_key = '*' or lower(r.action_key) = normalized_action)
  ) then
    raise exception 'The legal document is not applicable to this guest flow';
  end if;

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.legal_guest_acceptances (
    claim_token_sha256,
    document_id,
    version_id,
    module_key,
    action_key,
    method,
    content_sha256,
    user_agent,
    expires_at
  ) values (
    encode(extensions.digest(raw_token, 'sha256'), 'hex'),
    p_document_id,
    p_version_id,
    normalized_module,
    normalized_action,
    normalized_method,
    current_version.content_sha256,
    left(nullif(btrim(p_user_agent), ''), 512),
    expires
  ) returning id into guest_id;

  return query select guest_id, raw_token, expires, p_document_id, p_version_id, current_version.content_sha256;
end;
$$;

create or replace function public.legal_claim_guest_acceptance(p_claim_token text)
returns public.legal_acceptances
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  guest public.legal_guest_acceptances;
  acceptance public.legal_acceptances;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_claim_token is null or btrim(p_claim_token) !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid claim token';
  end if;

  select * into guest
  from public.legal_guest_acceptances
  where claim_token_sha256 = encode(extensions.digest(btrim(p_claim_token), 'sha256'), 'hex')
    and claimed_at is null
    and expires_at > now()
  for update;

  if guest.id is null then
    raise exception 'Guest acceptance is missing, expired, or already claimed';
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
    accepted_at,
    source_guest_acceptance_id,
    guest_accepted_at
  ) values (
    auth.uid(),
    guest.document_id,
    guest.version_id,
    guest.module_key,
    guest.action_key,
    guest.method,
    guest.content_sha256,
    guest.user_agent,
    clock_timestamp(),
    guest.id,
    guest.accepted_at
  )
  on conflict (auth_user_id, version_id, module_key, action_key) do nothing
  returning * into acceptance;

  if acceptance.id is null then
    select * into acceptance
    from public.legal_acceptances
    where auth_user_id = auth.uid()
      and version_id = guest.version_id
      and module_key = guest.module_key
      and action_key = guest.action_key;
  end if;

  update public.legal_guest_acceptances
  set claimed_at = clock_timestamp(), claimed_auth_user_id = auth.uid()
  where id = guest.id and claimed_at is null;

  return acceptance;
end;
$$;

revoke all on function public.legal_get_guest_requirements(text, text) from public, authenticated;
grant execute on function public.legal_get_guest_requirements(text, text) to anon;
grant execute on function public.legal_get_guest_requirements(text, text) to authenticated;

revoke all on function public.legal_record_guest_acceptance(uuid, uuid, text, text, text, text) from public, authenticated;
grant execute on function public.legal_record_guest_acceptance(uuid, uuid, text, text, text, text) to anon;

revoke all on function public.legal_claim_guest_acceptance(text) from public, anon;
grant execute on function public.legal_claim_guest_acceptance(text) to authenticated;

comment on table public.legal_guest_acceptances is
  'Anonymous legal acceptances. The raw claim token is returned once and only its SHA-256 hash is stored.';
comment on function public.legal_record_guest_acceptance(uuid, uuid, text, text, text, text) is
  'Records a public acceptance for a current required document and returns a one-time claim token.';
comment on function public.legal_claim_guest_acceptance(text) is
  'Claims one unexpired guest acceptance for auth.uid() and preserves the original evidence timestamp.';
