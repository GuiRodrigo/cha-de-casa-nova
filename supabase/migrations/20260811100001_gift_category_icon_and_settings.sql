-- Ícone da categoria (emoji, usado como marca visual do cabeçalho de seção)
alter table public.gift_categories add column icon text;

-- PIX e coordenadas do mapa no singleton de settings
alter table public.settings add column pix_key text;
alter table public.settings add column pix_key_type text;
alter table public.settings add column pix_owner_name text;
alter table public.settings add column pix_city text;
alter table public.settings add column maps_lat numeric;
alter table public.settings add column maps_lng numeric;

alter table public.settings
  add constraint settings_pix_key_type_check
  check (pix_key_type is null or pix_key_type in ('cpf', 'cnpj', 'celular', 'email', 'aleatoria'));

alter table public.settings
  add constraint settings_maps_lat_check
  check (maps_lat is null or (maps_lat >= -90 and maps_lat <= 90));

alter table public.settings
  add constraint settings_maps_lng_check
  check (maps_lng is null or (maps_lng >= -180 and maps_lng <= 180));
