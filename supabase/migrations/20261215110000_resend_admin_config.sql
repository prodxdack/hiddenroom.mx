set lock_timeout = '5s';
set statement_timeout = '60s';

-- Resend credentials are stored in Supabase Vault, never in public tables or frontend code.
create extension if not exists supabase_vault with schema vault;

create or replace function public.resend_config_status()
returns jsonb
language sql
stable
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'api_key_configured', exists (select 1 from vault.secrets where name = 'resend.api_key'),
    'from_configured', exists (select 1 from vault.secrets where name = 'resend.from'),
    'site_url_configured', exists (select 1 from vault.secrets where name = 'resend.site_url')
  )
  where public.is_admin();
$$;

create or replace function public.resend_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'api_key', max(decrypted_secret) filter (where name = 'resend.api_key'),
    'from', max(decrypted_secret) filter (where name = 'resend.from'),
    'site_url', max(decrypted_secret) filter (where name = 'resend.site_url')
  )
  from vault.decrypted_secrets
  where name in ('resend.api_key', 'resend.from', 'resend.site_url');
$$;

create or replace function public.set_resend_config(
  p_api_key text default null,
  p_from text default null,
  p_site_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  secret_id uuid;
  normalized_api_key text := nullif(btrim(coalesce(p_api_key, '')), '');
  normalized_from text := nullif(btrim(coalesce(p_from, '')), '');
  normalized_site_url text := nullif(rtrim(btrim(coalesce(p_site_url, '')), '/'), '');
begin
  if not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if normalized_api_key is not null then
    if normalized_api_key !~ '^re_[A-Za-z0-9_]+$' then
      raise exception 'La clave de Resend debe comenzar con re_' using errcode = '22023';
    end if;
    select id into secret_id from vault.secrets where name = 'resend.api_key' limit 1;
    if secret_id is null then
      perform vault.create_secret(normalized_api_key, 'resend.api_key', 'Resend API key');
    else
      perform vault.update_secret(secret_id, normalized_api_key, 'resend.api_key', 'Resend API key');
    end if;
  end if;

  if normalized_from is not null then
    if normalized_from ~ '[\r\n]' or normalized_from !~ '@' then
      raise exception 'El remitente debe incluir un correo válido y no contener saltos de línea' using errcode = '22023';
    end if;
    select id into secret_id from vault.secrets where name = 'resend.from' limit 1;
    if secret_id is null then
      perform vault.create_secret(normalized_from, 'resend.from', 'Resend sender');
    else
      perform vault.update_secret(secret_id, normalized_from, 'resend.from', 'Resend sender');
    end if;
  end if;

  if normalized_site_url is not null then
    if normalized_site_url !~ '^https://[^/]+$' then
      raise exception 'La URL del sitio debe usar HTTPS y no contener una ruta.' using errcode = '22023';
    end if;
    select id into secret_id from vault.secrets where name = 'resend.site_url' limit 1;
    if secret_id is null then
      perform vault.create_secret(normalized_site_url, 'resend.site_url', 'Resend ticket email site URL');
    else
      perform vault.update_secret(secret_id, normalized_site_url, 'resend.site_url', 'Resend ticket email site URL');
    end if;
  end if;

  return public.resend_config_status();
end;
$$;

revoke all on function public.resend_config_status() from public, anon, authenticated, service_role;
grant execute on function public.resend_config_status() to authenticated;
revoke all on function public.resend_runtime_config() from public, anon, authenticated, service_role;
grant execute on function public.resend_runtime_config() to service_role;
revoke all on function public.set_resend_config(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.set_resend_config(text, text, text) to authenticated;

revoke all on table vault.secrets from public, anon, authenticated;
revoke all on table vault.decrypted_secrets from public, anon, authenticated;
