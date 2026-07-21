-- Função genérica para manter updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Configurações do site: linha única (id = 1)
create table public.settings (
  id smallint primary key default 1 check (id = 1),
  event_date date,
  event_time time,
  address text,
  maps_url text,
  admin_password_hash text,
  site_texts jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- A linha singleton faz parte da estrutura (campos nulos até o admin preencher)
insert into public.settings (id) values (1);
