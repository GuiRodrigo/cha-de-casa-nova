alter table public.guests add column declined_at timestamptz;

alter table public.settings
  add column rsvp_deadline date,
  add column hero_image_url text,
  add column home_image_url text;

insert into storage.buckets (id, name, public) values ('images', 'images', true);
