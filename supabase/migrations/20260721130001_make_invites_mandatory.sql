alter table public.guests
  drop constraint guests_group_id_fkey,
  alter column group_id set not null,
  add constraint guests_group_id_fkey
    foreign key (group_id) references public.guest_groups (id) on delete cascade;

alter table public.settings add column favicon_url text;
