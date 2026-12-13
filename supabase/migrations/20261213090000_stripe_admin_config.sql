set lock_timeout = '5s';
set statement_timeout = '60s';

-- Stripe credentials are stored in Supabase Vault, never in public tables or frontend code.
create extension if not exists supabase_vault with schema vault;

create or replace function public.stripe_config_status()
returns jsonb
language sql
stable
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'publishable_key_configured', exists (select 1 from vault.secrets where name = 'stripe.publishable_key'),
    'secret_key_configured', exists (select 1 from vault.secrets where name = 'stripe.secret_key'),
    'webhook_secret_configured', exists (select 1 from vault.secrets where name = 'stripe.webhook_secret'),
    'site_url_configured', exists (select 1 from vault.secrets where name = 'stripe.site_url')
  )
  where public.is_admin();
$$;

create or replace function public.stripe_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'publishable_key', max(decrypted_secret) filter (where name = 'stripe.publishable_key'),
    'secret_key', max(decrypted_secret) filter (where name = 'stripe.secret_key'),
    'webhook_secret', max(decrypted_secret) filter (where name = 'stripe.webhook_secret'),
    'site_url', max(decrypted_secret) filter (where name = 'stripe.site_url')
  )
  from vault.decrypted_secrets
  where name in ('stripe.publishable_key', 'stripe.secret_key', 'stripe.webhook_secret', 'stripe.site_url');
$$;

create or replace function public.set_stripe_config(
  p_publishable_key text default null,
  p_secret_key text default null,
  p_webhook_secret text default null,
  p_site_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  secret_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Not authorized';
  end if;

  if nullif(btrim(coalesce(p_publishable_key, '')), '') is not null then
    select id into secret_id from vault.secrets where name = 'stripe.publishable_key' limit 1;
    if secret_id is null then
      perform vault.create_secret(btrim(p_publishable_key), 'stripe.publishable_key', 'Stripe publishable key');
    else
      perform vault.update_secret(secret_id, btrim(p_publishable_key), 'stripe.publishable_key', 'Stripe publishable key');
    end if;
  end if;

  if nullif(btrim(coalesce(p_secret_key, '')), '') is not null then
    select id into secret_id from vault.secrets where name = 'stripe.secret_key' limit 1;
    if secret_id is null then
      perform vault.create_secret(btrim(p_secret_key), 'stripe.secret_key', 'Stripe secret key');
    else
      perform vault.update_secret(secret_id, btrim(p_secret_key), 'stripe.secret_key', 'Stripe secret key');
    end if;
  end if;

  if nullif(btrim(coalesce(p_webhook_secret, '')), '') is not null then
    select id into secret_id from vault.secrets where name = 'stripe.webhook_secret' limit 1;
    if secret_id is null then
      perform vault.create_secret(btrim(p_webhook_secret), 'stripe.webhook_secret', 'Stripe webhook secret');
    else
      perform vault.update_secret(secret_id, btrim(p_webhook_secret), 'stripe.webhook_secret', 'Stripe webhook secret');
    end if;
  end if;

  if nullif(btrim(coalesce(p_site_url, '')), '') is not null then
    if btrim(p_site_url) !~ '^https://[^/]+/?$' then
      raise exception 'La URL del sitio debe usar HTTPS y no contener una ruta.' using errcode = '22023';
    end if;
    select id into secret_id from vault.secrets where name = 'stripe.site_url' limit 1;
    if secret_id is null then
      perform vault.create_secret(rtrim(btrim(p_site_url), '/'), 'stripe.site_url', 'Stripe checkout site URL');
    else
      perform vault.update_secret(secret_id, rtrim(btrim(p_site_url), '/'), 'stripe.site_url', 'Stripe checkout site URL');
    end if;
  end if;

  return public.stripe_config_status();
end;
$$;

revoke all on function public.stripe_config_status() from public, anon, authenticated, service_role;
grant execute on function public.stripe_config_status() to authenticated;
revoke all on function public.stripe_runtime_config() from public, anon, authenticated, service_role;
grant execute on function public.stripe_runtime_config() to service_role;
revoke all on function public.set_stripe_config(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.set_stripe_config(text, text, text, text) to authenticated;

revoke all on table vault.secrets from public, anon, authenticated;
revoke all on table vault.decrypted_secrets from public, anon, authenticated;
