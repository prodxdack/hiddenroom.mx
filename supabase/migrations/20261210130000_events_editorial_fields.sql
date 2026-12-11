alter table public.events
  add column if not exists event_time time without time zone,
  add column if not exists organizers text,
  add column if not exists flyer_url text,
  add column if not exists flyer_cloud_path text,
  add column if not exists flyer_name text,
  add column if not exists flyer_mime_type text,
  add column if not exists flyer_size bigint,
  add column if not exists flyer_sha256 text,
  add column if not exists flyer_uploaded_at timestamp with time zone;

alter table public.events
  drop constraint if exists events_flyer_mime_type_check;

alter table public.events
  add constraint events_flyer_mime_type_check
  check (flyer_mime_type is null or flyer_mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif'));

alter table public.events
  drop constraint if exists events_flyer_size_check;

alter table public.events
  add constraint events_flyer_size_check
  check (flyer_size is null or flyer_size between 1 and 10485760);

alter table public.events
  drop constraint if exists events_flyer_sha256_check;

alter table public.events
  add constraint events_flyer_sha256_check
  check (flyer_sha256 is null or flyer_sha256 ~ '^[0-9a-f]{64}$');

comment on column public.events.event_time is 'Local event start time when the venue schedule is confirmed.';
comment on column public.events.organizers is 'Public organizer or collective label shown on event cards.';
comment on column public.events.flyer_url is 'Public Cloud view URL for the official event flyer.';
comment on column public.events.flyer_cloud_path is 'Admin-managed Cloud path for the official event flyer.';
comment on column public.events.flyer_name is 'Original or generated Cloud filename for the flyer.';
comment on column public.events.flyer_mime_type is 'Validated image MIME type for the flyer.';
comment on column public.events.flyer_size is 'Flyer byte size, limited to 10 MiB.';
comment on column public.events.flyer_sha256 is 'SHA-256 checksum of the uploaded flyer.';
comment on column public.events.flyer_uploaded_at is 'Timestamp of the latest successful flyer association.';

