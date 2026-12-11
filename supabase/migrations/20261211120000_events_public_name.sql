alter table public.events
  add column if not exists public_name text;

comment on column public.events.public_name is 'Nombre mostrado en las páginas públicas de Eventos y Boletera.';

