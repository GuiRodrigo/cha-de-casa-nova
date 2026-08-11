# Revisão do fluxo do convidado — design

**Data:** 2026-08-11
**Estado:** aprovado no brainstorming, pendente de plano de implementação

## Problema

O lado do convidado acumulou problemas de uso que só aparecem com a lista real em produção
(66 presentes ativos, sem categoria, sem foto, sem preço, sem link — cada item é só um nome
de até 30 caracteres):

1. A `/presentes` não dá sinal de que salvou. O convidado toca, nada visível acontece, e ele
   não sabe se a escolha foi registrada. Não há botão de fechamento ("confirmar").
2. Os 66 itens vêm numa lista única. O scroll é interminável e não há busca nem filtro.
3. O item é uma linha estreita e apertada, sem peso visual.
4. Confirmar presença empurra o convidado para a lista de presentes antes da confirmação, e
   o botão final da confirmação **desloga** em vez de voltar para a home (`app/confirmacao/page.tsx:84`).
5. Não existe forma de sair de um convite para abrir outro.
6. A home (`/convite`) não menciona a lista de presentes a não ser por um botão no rodapé.
7. O mapa exibe e abre o resultado de uma busca textual pelo endereço, ignorando o link do
   Maps cadastrado no admin, exceto no botãozinho do canto (`components/guest/info-card.tsx:58`).
8. Recusar o convite apaga as seleções de presente do convite sem perguntar (`app/actions.ts:25-28`).
9. Não há como presentear com dinheiro (PIX).
10. A frase "sua presença já é o presente" aparece quando ninguém escolheu presente.

## Decisões tomadas

| Tema | Decisão |
| --- | --- |
| Rotas | Ficam como estão. `/convite` é tratada como a home do convidado (nomenclatura interna, textos e navegação), sem renomear a URL. |
| Fluxo do RSVP | `/presenca` → salvar → `/confirmacao` → botão principal volta para `/convite`. A lista de presentes sai do caminho obrigatório. |
| Salvamento de presente | Grava na hora (reserva garantida pelo RPC), com spinner de **no mínimo 1 segundo** por item, e "Concluir" leva a uma tela de resumo. |
| Layout do item | Grade de dois por linha, tile de altura fixa (88px), nome centralizado com espaço reservado para duas linhas, ação na base do tile (opção "G" do mockup). |
| Escala | Seis categorias criadas e aplicadas aos 66 itens + busca + chips de filtro por categoria + seções recolhíveis. |
| Sair do convite | Botão "Trocar" no topo da home, ao lado do nome do convite, com passo de confirmação. |
| Prévia na home | Mostra os presentes já escolhidos pelo convite; se não houver nenhum, mostra 4 disponíveis. Sempre com "Ver todos". |
| Mapa | O admin resolve o link curto, extrai as coordenadas e as guarda. O embed passa a usar o ponto exato e o quadro inteiro abre o link original. |
| PIX | Chave + botão copiar + nome do recebedor + QR Code + mensagem editável. Fixo no topo da lista e num card próprio na home. |
| Recusa com presentes | Pergunta antes de apagar: manter as escolhas ou liberá-las para outros convidados. |
| Texto removido | "— sua presença já é o presente." sai do site. |

## Arquitetura

### Banco (três migrations)

`20260811100001_gift_category_icon.sql`
: `alter table gift_categories add column icon text` — um emoji por categoria, usado como
  marca visual do cabeçalho de seção. Nulo é válido (cai num ícone padrão).

`20260811100002_settings_pix_and_maps_coords.sql`
: em `settings`: `pix_key text`, `pix_key_type text`, `pix_owner_name text`, `pix_city text`,
  `maps_lat numeric`, `maps_lng numeric`. Todos nulos por padrão — nada aparece no site
  enquanto o admin não preencher.

`20260811100003_seed_gift_categories.sql`
: cria as seis categorias com `sort_order` e ícone, e atribui `category_id` aos 66 presentes
  por nome. Idempotente (`on conflict do nothing` por nome; `update ... where category_id is null`),
  para poder ser reaplicada sem estragar classificação feita à mão depois.

Classificação (66 itens):

- **Cozinha e preparo** (24) 🍳 — escorredor de macarrão, amolador de facas, forma de bolo redonda,
  forma de bolo quadrada, tábua de corte, ralador, triturador de alho, abridor de lata, funil, fuê,
  coador de café, forma de gelo, tesoura de cozinha, concha, descanso de panela, espremedor,
  copo medidor, pegador de macarrão, chaleira, colher de pau, faca de pão, descascador de legumes,
  amassador de batatas, escorredor de louças.
- **Mesa e copa** (10) 🍽️ — jarra de suco, jarra de água, fruteira, saleiro, garrafa de café,
  jogo de copos, jogo de pratos, jogo de xícaras, toalha de mesa, jogo americano ou sousplat.
- **Potes e organização** (7) 🧺 — kit de potes herméticos, organizador de talheres, porta-temperos,
  porta detergente e bucha, potes multiuso, pote médio, pote grande.
- **Limpeza** (11) 🧽 — rodinho de pia, lixeira para a casa, lixeira para cozinha com pedal, balde,
  rodo, pá, vassoura, bacia, pano de chão, pano de prato, escova de limpeza.
- **Banheiro** (6) 🛁 — lixeira para banheiro, escova para vaso sanitário, toalha de mão,
  toalha de banho, saboneteira, tapete para banheiro.
- **Quarto, lavanderia e casa** (8) 🏠 — roupa de cama, cesto de roupa, pegadores de roupa,
  varal de chão, tapete para cozinha, capacho, extensão elétrica, mangueira.

Depois das migrations, regenerar `lib/supabase/types.ts` via MCP e commitar junto.

### Módulos puros novos (testáveis com vitest)

`lib/gift-search.ts`
: `filterGifts(sections, { query, categoryId })` → seções filtradas. Normalização sem acento
  reaproveitando `normalizeName` de `lib/invite-search.ts` (extraído para `lib/text.ts` e
  reexportado, para não duplicar). Busca casa qualquer parte do nome; consulta vazia devolve
  tudo. Seções que ficam sem item somem do resultado.

`lib/pix.ts`
: `buildPixPayload({ key, name, city })` → BR Code EMV estático, sem valor, com CRC16-CCITT.
  Normaliza nome (≤25 caracteres) e cidade (≤15), remove acentos, maiúsculas. `null` quando
  falta chave. Teste com payload de referência conhecido.

`lib/maps.ts`
: `parseMapsCoords(url)` → `{ lat, lng } | null`, cobrindo as formas `@-19.81,-44.01,17z`,
  `!3d-19.81!4d-44.01`, `?q=-19.81,-44.01` e `/place/.../@lat,lng`. Rejeita valores fora de
  faixa. Usada tanto na URL final do redirecionamento quanto no HTML da resposta.

`lib/maps-resolve.ts` (server-only)
: `resolveMapsUrl(url)` → segue o link curto com `redirect: "follow"` e timeout de 5s, tenta
  `parseMapsCoords` na URL final e, se falhar, no corpo da resposta. Erro de rede devolve
  `null` sem lançar.

### Server Actions

`app/actions.ts`
- `saveAttendance(confirmedIds, giftsOnDecline?)` — ganha o segundo parâmetro
  (`"manter" | "liberar"`). Só apaga as seleções quando ninguém confirmou **e** o convidado
  escolheu `"liberar"`. Redireciona sempre para `/confirmacao`.
- `setGift` — inalterado no contrato. O atraso mínimo de 1s é responsabilidade do cliente
  (não segura conexão de servidor à toa).
- `logout` — inalterado; passa a ser chamado apenas pelo botão "Trocar" da home e pelo rodapé
  do resumo, não mais pela tela de confirmação.

`app/admin/actions.ts`
- `saveEventSettings` — quando `mapsUrl` está preenchido e mudou, chama `resolveMapsUrl` e grava
  `maps_lat`/`maps_lng`; se não resolver, grava o link mesmo assim, zera as coordenadas e devolve
  um aviso não-bloqueante ("salvamos o link, mas não localizamos o ponto — o mapa vai mostrar o endereço").
- `savePixSettings` (nova) — chave, tipo, nome do recebedor, cidade. Valida presença de nome e
  cidade quando há chave (o QR exige os dois).
- `saveSiteTexts` — passa a persistir também `pix_message`.
- `saveCategory` — passa a aceitar o campo `icon`.

### Telas

**`/convite` (home)** — `app/convite/page.tsx`
Ordem: cabeçalho com "Olá, <convite>" e botão **Trocar** → foto → nomes do casal e boas-vindas →
card de informações (data, mapa, prazo) → **seção "Seus presentes"** → **card de PIX** →
recado do casal → CTA fixo (confirmar/rever presença).
A seção de presentes mostra até 4 tiles no formato reduzido: os escolhidos pelo convite quando
existirem, senão 4 disponíveis; sempre com "Ver todos →" e um botão secundário
("Escolher mais presentes" / "Ver lista de presentes").

**`/presenca`** — inalterada, exceto o desfecho: ao tocar em "Não poderemos ir" com presentes já
escolhidos, abre um painel de confirmação com as duas opções (manter/liberar). Sem presentes
escolhidos, salva direto.

**`/presentes`** — reconstruída
Título → bloco de PIX → busca → chips de categoria → seções recolhíveis com grade de dois →
barra fixa "N presentes escolhidos · Salvo automaticamente · [Concluir]".
Os chips filtram (não são âncoras); com "Todos" ativo, todas as seções aparecem e cada uma pode
ser recolhida pelo cabeçalho. O parâmetro `?fluxo=1` deixa de existir — a lista é sempre a mesma
tela; `?de=` continua definindo para onde o "← Voltar" retorna.

**`/presentes/resumo`** (nova) — lista o que está salvo, com remover por item, "← Voltar e escolher
mais" e "Está tudo certo". O destino do "Está tudo certo" segue o `?de=` herdado da lista
(`/confirmacao` quando o convidado veio de lá, `/convite` no resto dos casos).
Sem nenhum presente, mostra um estado curto
convidando a escolher e o bloco de PIX. Rodapé com "Não é você? Trocar de convite".

**`/confirmacao`** — mantida, com três correções: o botão principal vira "Voltar para o início"
apontando para `/convite` (sem deslogar); o bloco de presentes aparece mesmo para quem recusou;
some a frase "Nenhum — sua presença já é o presente" (o vazio vira o convite "Escolher presentes →").

**Admin** — nova seção "PIX" na aba do evento (chave, tipo, recebedor, cidade, mensagem) e campo
de ícone no gerenciador de categorias.

### Componentes

`components/guest/gift-grid.tsx` hoje concentra dois layouts, toast, quantidade e navegação.
É desmontado em peças de responsabilidade única:

| Arquivo | Responsabilidade |
| --- | --- |
| `components/guest/gifts/gift-browser.tsx` | cliente; orquestra busca, filtro, seleção e toasts |
| `components/guest/gifts/use-gift-selection.ts` | estado por item, chamada de `setGift`, atraso mínimo de 1s, reversão em erro |
| `components/guest/gifts/gift-tile.tsx` | o tile (estados: disponível, salvando, escolhido, contador) |
| `components/guest/gifts/gift-section.tsx` | cabeçalho com ícone/contador e a grade, recolhível |
| `components/guest/gifts/gift-filters.tsx` | campo de busca + chips de categoria |
| `components/guest/gifts/selection-bar.tsx` | barra fixa com total e "Concluir" |
| `components/guest/gift-preview.tsx` | a seção reduzida da home |
| `components/guest/pix-card.tsx` | bloco de PIX (variantes `completo` e `resumido`) |
| `components/guest/switch-invite.tsx` | botão "Trocar" com confirmação |
| `components/admin/pix-settings-form.tsx` | formulário de PIX no admin |

O tile recebe apenas dados e callbacks — nenhuma chamada de action dentro dele.

### Estado e concorrência na seleção

- Cada item tem seu próprio estado (`ocioso | salvando`). Itens diferentes podem estar salvando
  ao mesmo tempo; o **mesmo** item ignora toques enquanto está salvando.
- O atraso mínimo é `await Promise.all([setGift(...), sleep(1000)])` — o spinner some quando o
  servidor responde *e* o segundo já passou.
- `router.refresh()` roda uma vez só, quando o contador de operações em voo zera. Evita que um
  refresh disparado por um item sobrescreva o estado otimista de outro ainda em voo.
- Em erro, o item volta ao valor anterior e sobe um toast. Mensagens de hoje continuam valendo
  (`gift_sold_out`, `gift_inactive`, `gift_not_found` e o genérico).

### Modo de visualização do admin

No preview (`isPreview`), `setGift` não grava — o `router.refresh()` reverte a marcação e a tela
parece quebrada, que foi o que motivou a queixa original. Correção: no preview o cliente não chama
`router.refresh()` e mantém o estado local, então o admin consegue ver como a interação se comporta.
A barra fixa continua exibindo o total simulado.

## Tratamento de erro

| Situação | Comportamento |
| --- | --- |
| Presente esgotou entre a exibição e o toque | Toast "Esse presente acabou de esgotar", item volta ao estado anterior |
| Falha de rede ao salvar presente | Toast genérico, item revertido, nada perdido — o banco continua sendo a fonte da verdade |
| Link do Maps não resolve | Admin salva o link e avisa; o site cai no embed por endereço (comportamento de hoje) e o quadro continua abrindo o link cadastrado |
| PIX incompleto (sem nome ou cidade) | Admin recusa salvar com mensagem explicando que o QR exige os dois; se só a chave existir no banco (dado antigo), o site mostra chave e botão copiar sem QR |
| `navigator.clipboard` indisponível | Botão copiar cai em seleção do texto e a chave fica visível para cópia manual |
| Convite recusado e depois reconfirmado | Presenças e presentes são independentes; reconfirmar não recria seleções apagadas |

## Testes

Suítes novas em `lib/__tests__/`, seguindo o padrão do repositório (imports relativos):

- `pix.test.ts` — payload EMV com CRC conhecido, truncamento de nome/cidade, remoção de acento, chave ausente.
- `maps.test.ts` — as quatro formas de URL, coordenada fora de faixa, URL sem coordenada.
- `gift-search.test.ts` — busca sem acento, parcial, filtro por categoria, seção que esvazia, consulta vazia.
- `gift-availability.test.ts` — já existe; ganha caso do item que o próprio convite escolheu e está esgotado para os demais.

Verificação manual antes de publicar: `npm test`, `npx tsc --noEmit`, `npm run lint`, e um passe
pelo fluxo real (link `/c/<slug>`) confirmando salvamento, resumo, recusa com presentes e o mapa.

## Fora de escopo

- Fotos de presente (o cadastro suporta; nenhum item tem).
- Reordenar presentes dentro da categoria pelo admin (a ordem atual vem de `sort_order`).
- PIX com valor definido pelo casal ou conferência de pagamento — a chave é estática e sem valor.
- Qualquer mudança nas telas de admin além de PIX e ícone de categoria.
- Renomear rotas ou arquivos de `/convite`.

## Riscos aceitos

- A resolução do link do Maps depende de o Google manter as coordenadas na URL final ou no HTML.
  Se mudar, o site degrada para o comportamento de hoje, sem quebrar.
- O atraso mínimo de 1 segundo é deliberado: torna o salvamento perceptível, ao custo de deixar a
  interação mais lenta do que o servidor precisa.
- A classificação dos 66 presentes é um julgamento (pano de prato ficou em Limpeza, escorredor de
  louças em Cozinha); o admin pode reclassificar item a item depois.
