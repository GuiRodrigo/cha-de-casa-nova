create or replace function public.select_gift(
  p_guest_id uuid,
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

  if p_quantity > v_gift.max_per_guest then
    raise exception 'max_per_guest_exceeded';
  end if;

  select coalesce(sum(quantity), 0) into v_taken
  from public.gift_selections
  where gift_id = p_gift_id and guest_id <> p_guest_id;

  if v_taken + p_quantity > v_gift.total_limit then
    raise exception 'gift_sold_out';
  end if;

  insert into public.gift_selections (gift_id, guest_id, quantity)
  values (p_gift_id, p_guest_id, p_quantity)
  on conflict (gift_id, guest_id)
  do update set quantity = excluded.quantity;
end;
$$;

create or replace function public.unselect_gift(
  p_guest_id uuid,
  p_gift_id uuid
) returns void
language sql
as $$
  delete from public.gift_selections
  where guest_id = p_guest_id and gift_id = p_gift_id;
$$;

-- Chaves públicas não podem executar as RPCs (só o servidor, via secret key)
revoke execute on function public.select_gift(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.unselect_gift(uuid, uuid) from public, anon, authenticated;
