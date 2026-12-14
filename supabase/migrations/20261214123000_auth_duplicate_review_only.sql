-- Hidden Room / MysAuth
-- New Auth users must never be merged automatically with a historical profile.
-- Possible email/WhatsApp matches are reviewed by an administrator instead.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  incoming_whatsapp text;
begin
  incoming_whatsapp := public.normalize_phone_digits(
    coalesce(new.phone, new.raw_user_meta_data->>'whatsapp', '')
  );

  insert into public.users (
    id,
    display_name,
    email,
    whatsapp,
    username,
    user_id,
    roles,
    has_auth,
    temp_password
  )
  values (
    new.id,
    nullif(coalesce(new.raw_user_meta_data->>'display_name', ''), ''),
    new.email,
    incoming_whatsapp,
    null,
    public.generate_public_user_id(),
    coalesce(nullif(new.raw_user_meta_data->>'roles', ''), 'client'),
    true,
    null
  )
  on conflict (id) do update
  set
    display_name = coalesce(public.users.display_name, excluded.display_name),
    email = excluded.email,
    whatsapp = coalesce(public.users.whatsapp, excluded.whatsapp),
    roles = coalesce(public.users.roles, excluded.roles),
    user_id = coalesce(nullif(public.users.user_id, ''), excluded.user_id),
    has_auth = true;

  return new;
end;
$$;

