-- Seis categorias para os presentes já cadastrados.
insert into public.gift_categories (name, icon, sort_order)
select v.name, v.icon, v.sort_order
from (values
  ('Cozinha e preparo', '🍳', 0),
  ('Mesa e copa', '🍽️', 1),
  ('Potes e organização', '🧺', 2),
  ('Limpeza', '🧽', 3),
  ('Banheiro', '🛁', 4),
  ('Quarto, lavanderia e casa', '🏠', 5)
) as v(name, icon, sort_order)
where not exists (
  select 1 from public.gift_categories c where c.name = v.name
);

-- Classificação por nome. Só toca em presente que ainda não tem categoria.
with mapa as (
  select v.gift_name, c.id as category_id
  from (values
    ('Escorredor de macarrão', 'Cozinha e preparo'),
    ('Amolador de facas', 'Cozinha e preparo'),
    ('Forma de bolo redonda', 'Cozinha e preparo'),
    ('Forma de bolo quadrada', 'Cozinha e preparo'),
    ('Tábua de corte', 'Cozinha e preparo'),
    ('Ralador', 'Cozinha e preparo'),
    ('Triturador de alho', 'Cozinha e preparo'),
    ('Abridor de lata', 'Cozinha e preparo'),
    ('Funil', 'Cozinha e preparo'),
    ('Fuê', 'Cozinha e preparo'),
    ('Coador de café', 'Cozinha e preparo'),
    ('Forma de gelo', 'Cozinha e preparo'),
    ('Tesoura de cozinha', 'Cozinha e preparo'),
    ('Concha', 'Cozinha e preparo'),
    ('Descanso de panela', 'Cozinha e preparo'),
    ('Espremedor', 'Cozinha e preparo'),
    ('Copo medidor', 'Cozinha e preparo'),
    ('Pegador de macarrão', 'Cozinha e preparo'),
    ('Chaleira', 'Cozinha e preparo'),
    ('Colher de pau', 'Cozinha e preparo'),
    ('Faca de pão', 'Cozinha e preparo'),
    ('Descascador de legumes', 'Cozinha e preparo'),
    ('Amassador de batatas', 'Cozinha e preparo'),
    ('Escorredor de louças', 'Cozinha e preparo'),
    ('Jarra de suco', 'Mesa e copa'),
    ('Jarra de água', 'Mesa e copa'),
    ('Fruteira', 'Mesa e copa'),
    ('Saleiro', 'Mesa e copa'),
    ('Garrafa de café', 'Mesa e copa'),
    ('Jogo de copos', 'Mesa e copa'),
    ('Jogo de pratos', 'Mesa e copa'),
    ('Jogo de xícaras', 'Mesa e copa'),
    ('Toalha de mesa', 'Mesa e copa'),
    ('Jogo americano ou sousplat', 'Mesa e copa'),
    ('Kit de potes herméticos', 'Potes e organização'),
    ('Organizador de talheres', 'Potes e organização'),
    ('Porta-temperos', 'Potes e organização'),
    ('Porta detergente e bucha', 'Potes e organização'),
    ('Potes multiuso', 'Potes e organização'),
    ('Pote médio', 'Potes e organização'),
    ('Pote grande', 'Potes e organização'),
    ('Rodinho de pia', 'Limpeza'),
    ('Lixeira para a casa', 'Limpeza'),
    ('Lixeira para cozinha com pedal', 'Limpeza'),
    ('Balde', 'Limpeza'),
    ('Rodo', 'Limpeza'),
    ('Pá', 'Limpeza'),
    ('Vassoura', 'Limpeza'),
    ('Bacia', 'Limpeza'),
    ('Pano de chão', 'Limpeza'),
    ('Pano de prato', 'Limpeza'),
    ('Escova de limpeza', 'Limpeza'),
    ('Lixeira para banheiro', 'Banheiro'),
    ('Escova para vaso sanitário', 'Banheiro'),
    ('Toalha de mão', 'Banheiro'),
    ('Toalha de banho', 'Banheiro'),
    ('Saboneteira', 'Banheiro'),
    ('Tapete para banheiro', 'Banheiro'),
    ('Roupa de cama', 'Quarto, lavanderia e casa'),
    ('Cesto de roupa', 'Quarto, lavanderia e casa'),
    ('Pegadores de roupa', 'Quarto, lavanderia e casa'),
    ('Varal de chão', 'Quarto, lavanderia e casa'),
    ('Tapete para cozinha', 'Quarto, lavanderia e casa'),
    ('Capacho', 'Quarto, lavanderia e casa'),
    ('Extensão elétrica', 'Quarto, lavanderia e casa'),
    ('Mangueira', 'Quarto, lavanderia e casa')
  ) as v(gift_name, category_name)
  join public.gift_categories c on c.name = v.category_name
)
update public.gifts g
set category_id = mapa.category_id
from mapa
where g.name = mapa.gift_name and g.category_id is null;
