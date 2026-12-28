set lock_timeout = '5s';
set statement_timeout = '60s';

create table if not exists public.store_brand_settings (
  id text primary key default 'default' check (id = 'default'),
  store_name text not null default 'Hidden Room' check (length(btrim(store_name)) between 1 and 100),
  catalog_title text not null default 'Selección actual' check (length(btrim(catalog_title)) between 1 and 100),
  catalog_description text not null default 'Compra productos y beats de Hidden Room. Precios en MXN; el precio final siempre se valida de forma segura antes del pago.'
    check (length(btrim(catalog_description)) between 1 and 240),
  logo_url text not null default 'https://hiddenroom.mx/assets/img/orange_logo.webp'
    check (logo_url ~ '^https://[^[:space:]]+
  accent_color text not null default '#db0100' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  support_url text not null default 'https://wa.me/525542881737'
    check (support_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^[:space:]]*)?$')
);

insert into public.store_brand_settings (id) values ('default') on conflict (id) do nothing;

alter table public.store_brand_settings enable row level security;

drop policy if exists "store brand settings public read" on public.store_brand_settings;
create policy "store brand settings public read"
  on public.store_brand_settings for select to anon, authenticated using (true);

drop policy if exists "store brand settings admin update" on public.store_brand_settings;
create policy "store brand settings admin update"
  on public.store_brand_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on table public.store_brand_settings from public, anon, authenticated;
grant select on table public.store_brand_settings to anon, authenticated;
grant update (store_name, catalog_title, catalog_description, logo_url, accent_color, support_url)
  on table public.store_brand_settings to authenticated;
),
  accent_color text not null default '#db0100' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  support_url text not null default 'https://wa.me/525542881737'
    check (support_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^[:space:]]*)?$')
);

insert into public.store_brand_settings (id) values ('default') on conflict (id) do nothing;

alter table public.store_brand_settings enable row level security;

drop policy if exists "store brand settings public read" on public.store_brand_settings;
create policy "store brand settings public read"
  on public.store_brand_settings for select to anon, authenticated using (true);

drop policy if exists "store brand settings admin update" on public.store_brand_settings;
create policy "store brand settings admin update"
  on public.store_brand_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on table public.store_brand_settings from public, anon, authenticated;
grant select on table public.store_brand_settings to anon, authenticated;
grant update (store_name, catalog_title, catalog_description, accent_color, support_url)
  on table public.store_brand_settings to authenticated;
