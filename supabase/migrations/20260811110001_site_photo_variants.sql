-- Variantes de foto do site: cada slot guarda o recorte exibido e o original que o gerou.
-- As colunas existentes (hero_image_url, home_image_url, favicon_url) passam a ser a variante desktop.

alter table public.settings add column hero_image_source_url text;
alter table public.settings add column hero_image_mobile_url text;
alter table public.settings add column hero_image_mobile_source_url text;

alter table public.settings add column home_image_source_url text;
alter table public.settings add column home_image_mobile_url text;
alter table public.settings add column home_image_mobile_source_url text;

alter table public.settings add column favicon_source_url text;
