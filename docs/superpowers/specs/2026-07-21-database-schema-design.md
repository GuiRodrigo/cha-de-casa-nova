# Design: Estrutura do banco de dados — Chá de Casa Nova

**Data:** 2026-07-21
**Status:** Aprovado (estrutura A + A)

## Contexto

Site do chá de casa nova, usado quase sempre pelo celular. Next.js 16 (App Router) na Vercel; Supabase como backend as a service (projeto `cha-de-casa-nova`, ref `zjzodfjjkbirloqejycf`). Este documento cobre **apenas a estrutura do banco** — sem dados, sem telas.

## Requisitos que o banco precisa atender

- Convidado se identifica com **nome + telefone** (o telefone funciona como senha).
- Convidados são individuais, mas podem pertencer a um **grupo/família**; quem loga pode confirmar presença também pelos membros do próprio grupo (todos pré-cadastrados — ninguém adiciona acompanhante).
- Presentes têm **limite total** (ex.: só 3 convidados dão colher) e **limite por convidado**, ambos configuráveis por presente no admin. Os números nunca aparecem para o convidado — só "disponível/esgotado".
- Campos do presente (descrição, imagem, preço, link da loja, categoria) são **todos opcionais**, preenchidos conforme o admin quiser.
- O convidado pode **alterar tudo** depois (desconfirmar, trocar presentes); vagas canceladas voltam automaticamente.
- Comprovante é só uma **tela de resumo** — nenhuma tabela extra.
- Nada no site é estático: informações do evento e textos vêm do banco, editáveis no admin.
- Admin em URL própria com **senha única compartilhada** entre os 2 superadmins.

## Decisões de modelagem (aprovadas)

1. **Configurações:** tabela `settings` de linha única com colunas tipadas para os campos importantes (data, hora, endereço, link do Maps, hash da senha do admin) + coluna `site_texts jsonb` para textos livres do site.
2. **Limites de presente:** a regra mora no banco — função SQL (RPC) transacional com lock na linha do presente. O limite disponível é sempre **calculado** somando `gift_selections` (não há contador que possa dessincronizar).

## Tabelas

### `settings` — linha única

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `smallint` | PK, `default 1`, `check (id = 1)` — garante linha única |
| `event_date` | `date` | nullable |
| `event_time` | `time` | nullable |
| `address` | `text` | nullable — endereço completo exibido ao convidado |
| `maps_url` | `text` | nullable — link do Google Maps |
| `admin_password_hash` | `text` | nullable — hash (bcrypt) da senha compartilhada do admin; enquanto `null`, o login do admin fica bloqueado (senha inicial é definida depois, fora desta etapa) |
| `site_texts` | `jsonb` | `default '{}'` — títulos, mensagens e demais textos editáveis do site |
| `updated_at` | `timestamptz` | `default now()` |

### `guest_groups`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `uuid` | PK, `default gen_random_uuid()` |
| `name` | `text` | not null — ex.: "Família Silva" |
| `created_at` | `timestamptz` | `default now()` |

### `guests`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `uuid` | PK, `default gen_random_uuid()` |
| `group_id` | `uuid` | nullable, FK → `guest_groups` `on delete set null` |
| `name` | `text` | not null |
| `phone` | `text` | not null — somente dígitos, com DDD (ex.: `11987654321`); normalizado na gravação |
| `confirmed_at` | `timestamptz` | nullable — `null` = não confirmou; preenchido = confirmado (guarda quando) |
| `created_at` | `timestamptz` | `default now()` |
| `updated_at` | `timestamptz` | `default now()` |

Índice em `phone` (busca no login). Sem unique em nome ou telefone: o login casa o **par** nome + telefone, e um casal pode compartilhar telefone.

### `gift_categories`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `uuid` | PK, `default gen_random_uuid()` |
| `name` | `text` | not null |
| `sort_order` | `integer` | `default 0` — ordem de exibição |
| `created_at` | `timestamptz` | `default now()` |

### `gifts`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `uuid` | PK, `default gen_random_uuid()` |
| `category_id` | `uuid` | nullable, FK → `gift_categories` `on delete set null` |
| `name` | `text` | not null |
| `description` | `text` | nullable |
| `image_url` | `text` | nullable — URL (Supabase Storage ou externa) |
| `price_cents` | `integer` | nullable — preço estimado em centavos |
| `store_url` | `text` | nullable — link da loja |
| `total_limit` | `integer` | not null, `default 1`, `check (total_limit >= 1)` — quantas unidades no total podem ser dadas |
| `max_per_guest` | `integer` | not null, `default 1`, `check (max_per_guest >= 1)` — quantas unidades um mesmo convidado pode dar |
| `is_active` | `boolean` | `default true` — admin pode ocultar sem apagar |
| `sort_order` | `integer` | `default 0` |
| `created_at` | `timestamptz` | `default now()` |
| `updated_at` | `timestamptz` | `default now()` |

### `gift_selections`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | `uuid` | PK, `default gen_random_uuid()` |
| `gift_id` | `uuid` | not null, FK → `gifts` `on delete cascade` |
| `guest_id` | `uuid` | not null, FK → `guests` `on delete cascade` |
| `quantity` | `integer` | not null, `default 1`, `check (quantity >= 1)` |
| `created_at` | `timestamptz` | `default now()` |
| — | — | `unique (gift_id, guest_id)` — uma linha por convidado por presente; quantidade vai em `quantity` |

## Funções (RPC)

### `select_gift(p_guest_id uuid, p_gift_id uuid, p_quantity int)`

Numa única transação:

1. `select ... for update` na linha do presente (lock contra corrida).
2. Valida: presente ativo; `p_quantity <= max_per_guest`; soma de `quantity` das seleções existentes (excluindo a deste convidado) + `p_quantity <= total_limit`.
3. Faz upsert em `gift_selections` (insere ou atualiza a quantidade).
4. Se inválido, levanta exceção com mensagem clara (ex.: `gift_sold_out`) para o app tratar.

### `unselect_gift(p_guest_id uuid, p_gift_id uuid)`

Apaga a linha de `gift_selections` — a vaga volta automaticamente porque a disponibilidade é sempre calculada.

## Segurança e acesso

- **RLS habilitado em todas as tabelas, sem nenhuma policy** → acesso direto com a publishable key é negado para tudo.
- Todo acesso ao banco passa pelo servidor Next.js (Server Actions / Route Handlers) usando a **secret key** do Supabase (que ignora RLS). O browser nunca fala direto com o banco.
- Consequências práticas:
  - O convidado nunca recebe telefone de outros convidados nem os números de limite — o servidor devolve só o necessário (ex.: `available: boolean`).
  - A senha do admin fica como hash bcrypt em `settings`, trocável pelo próprio admin.
  - Sessões (convidado logado, admin logado) são responsabilidade do app (cookie assinado), não do banco — fora do escopo deste documento.

## Fora de escopo (próximas etapas)

- Telas e fluxos (convidado e admin).
- Sessões/cookies e middleware.
- Upload de imagens (bucket no Storage) — a coluna `image_url` já aceita qualquer URL.
- Preenchimento de dados (lista real de convidados e presentes).
