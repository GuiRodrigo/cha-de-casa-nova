-- Convite identificado por link (slug); telefone sai; seleções pertencem ao convite.

-- 1. Slug do convite (backfill para linhas existentes, depois not null + unique)
alter table public.guest_groups add column slug text;

update public.guest_groups g
set slug = (
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', (floor(random() * 31) + 1)::int, 1), '')
  from generate_series(1, 8)
  where g.id = g.id
)
where slug is null;

alter table public.guest_groups alter column slug set not null;
alter table public.guest_groups add constraint guest_groups_slug_key unique (slug);

-- 2. Telefone sai (o check de dígitos cai junto)
alter table public.guests drop column phone;

-- 3. Seleções por convite (tabela sem linhas com FK antiga órfã: seleções são
--    apagadas junto com convidados por cascade; remapear não se aplica)
alter table public.gift_selections drop constraint gift_selections_guest_id_fkey;
delete from public.gift_selections;
alter table public.gift_selections rename column guest_id to group_id;
alter table public.gift_selections
  add constraint gift_selections_group_id_fkey
  foreign key (group_id) references public.guest_groups (id) on delete cascade;
alter index public.gift_selections_guest_id_idx rename to gift_selections_group_id_idx;

-- 4. Limite por convite
alter table public.gifts rename column max_per_guest to max_per_group;

-- 5. RPCs por convite (drop: create or replace não permite renomear parâmetro)
drop function public.select_gift(uuid, uuid, integer);
drop function public.unselect_gift(uuid, uuid);

create function public.select_gift(
  p_group_id uuid,
  p_gift_id uuid,
  p_quantity integer
) returns void
language plpgsql
as $$
declare
  v_gift public.gifts%rowtype;
  v_taken integer;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'invalid_quantity';
  end if;

  -- Lock na linha do presente: serializa escolhas concorrentes do mesmo item
  select * into v_gift from public.gifts where id = p_gift_id for update;

  if not found then
    raise exception 'gift_not_found';
  end if;

  if not v_gift.is_active then
    raise exception 'gift_inactive';
  end if;

  if p_quantity > v_gift.max_per_group then
    raise exception 'max_per_group_exceeded';
  end if;

  select coalesce(sum(quantity), 0) into v_taken
  from public.gift_selections
  where gift_id = p_gift_id and group_id <> p_group_id;

  if v_taken + p_quantity > v_gift.total_limit then
    raise exception 'gift_sold_out';
  end if;

  insert into public.gift_selections (gift_id, group_id, quantity)
  values (p_gift_id, p_group_id, p_quantity)
  on conflict (gift_id, group_id)
  do update set quantity = excluded.quantity;
end;
$$;

create function public.unselect_gift(
  p_group_id uuid,
  p_gift_id uuid
) returns void
language sql
as $$
  delete from public.gift_selections
  where group_id = p_group_id and gift_id = p_gift_id;
$$;

-- Mesmo hardening das migrations 100005/100007
alter function public.select_gift(uuid, uuid, integer) set search_path = '';
alter function public.unselect_gift(uuid, uuid) set search_path = '';

revoke execute on function public.select_gift(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.unselect_gift(uuid, uuid) from public, anon, authenticated;
