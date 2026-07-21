# Database Schema Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar toda a estrutura do banco (6 tabelas, 2 RPCs, RLS) no projeto Supabase remoto `cha-de-casa-nova`, com os arquivos de migration versionados no repositório.

**Architecture:** Cada tarefa produz um arquivo SQL em `supabase/migrations/`, aplica o mesmo SQL no projeto remoto via MCP (`mcp__supabase__apply_migration`) e verifica com consultas via `mcp__supabase__execute_sql` — incluindo testes negativos (inserts que devem falhar). Dados de teste criados durante a verificação são sempre apagados no fim da própria tarefa.

**Tech Stack:** Supabase (Postgres 15+), MCP do Supabase, git.

## Global Constraints

- Spec de referência: `docs/superpowers/specs/2026-07-21-database-schema-design.md` — nomes de tabelas/colunas devem bater exatamente com ela.
- Estrutura apenas: nenhum dado real. Dados de teste criados numa verificação DEVEM ser apagados na mesma tarefa. Exceção: a linha singleton de `settings` (id=1, campos nulos) faz parte da estrutura.
- Todo SQL aplicado remotamente DEVE existir como arquivo em `supabase/migrations/<timestamp>_<nome>.sql` e ser commitado.
- O `name` passado ao `apply_migration` DEVE ser igual ao nome do arquivo sem extensão.
- RLS: habilitado em todas as tabelas, sem nenhuma policy (deny-all para chaves públicas; o app usa a secret key).
- Projeto Supabase: ref `zjzodfjjkbirloqejycf`, URL `https://zjzodfjjkbirloqejycf.supabase.co`.

---

### Task 1: Tabela `settings` (singleton) + função de `updated_at`

**Files:**
- Create: `supabase/migrations/20260721100001_create_settings.sql`

**Interfaces:**
- Produces: tabela `public.settings` (linha única id=1); função `public.set_updated_at()` (trigger genérica reutilizada nas Tasks 2 e 3).

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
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
```

- [ ] **Step 2: Aplicar via MCP**

Chamar `mcp__supabase__apply_migration` com `name: "20260721100001_create_settings"` e `query` = conteúdo exato do arquivo do Step 1.
Expected: sucesso, sem erro.

- [ ] **Step 3: Verificar estrutura e singleton**

Chamar `mcp__supabase__execute_sql` com:

```sql
select id, event_date, admin_password_hash, site_texts from public.settings;
```

Expected: 1 linha — `id=1`, demais campos `null`, `site_texts = {}`.

- [ ] **Step 4: Teste negativo — segunda linha deve falhar**

Chamar `mcp__supabase__execute_sql` com:

```sql
insert into public.settings (id) values (2);
```

Expected: ERRO com violação do check constraint (`settings_id_check`). Nenhuma limpeza necessária (o insert falhou).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721100001_create_settings.sql
git commit -m "feat(db): add settings singleton table"
```

---

### Task 2: Tabelas `guest_groups` e `guests`

**Files:**
- Create: `supabase/migrations/20260721100002_create_guests.sql`

**Interfaces:**
- Consumes: `public.set_updated_at()` (Task 1).
- Produces: `public.guest_groups (id uuid, name text, created_at)`; `public.guests (id uuid, group_id uuid null, name text, phone text, confirmed_at timestamptz null, created_at, updated_at)`. A Task 4 referencia `guests.id`.

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
create table public.guest_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.guest_groups (id) on delete set null,
  name text not null,
  phone text not null check (phone ~ '^[0-9]+$'),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index guests_phone_idx on public.guests (phone);
create index guests_group_id_idx on public.guests (group_id);

create trigger guests_set_updated_at
  before update on public.guests
  for each row execute function public.set_updated_at();
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721100002_create_guests"` e o SQL do Step 1.
Expected: sucesso.

- [ ] **Step 3: Verificar com dados temporários (e limpar)**

`mcp__supabase__execute_sql`:

```sql
with g as (
  insert into public.guest_groups (name) values ('_teste_grupo') returning id
), gu as (
  insert into public.guests (group_id, name, phone)
  select g.id, '_teste_convidado', '11987654321' from g
  returning id, group_id, confirmed_at
)
select * from gu;
```

Expected: 1 linha com `group_id` preenchido e `confirmed_at = null`.

Depois, limpar (o guest some junto? não — `on delete set null`; apagar os dois):

```sql
delete from public.guests where name = '_teste_convidado';
delete from public.guest_groups where name = '_teste_grupo';
```

Expected: sucesso; em seguida `select count(*) from public.guests;` retorna `0`.

- [ ] **Step 4: Teste negativo — telefone com formato inválido**

`mcp__supabase__execute_sql`:

```sql
insert into public.guests (name, phone) values ('_teste', '(11) 98765-4321');
```

Expected: ERRO de check constraint (`guests_phone_check`) — telefone deve ser só dígitos.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721100002_create_guests.sql
git commit -m "feat(db): add guest_groups and guests tables"
```

---

### Task 3: Tabelas `gift_categories` e `gifts`

**Files:**
- Create: `supabase/migrations/20260721100003_create_gifts.sql`

**Interfaces:**
- Consumes: `public.set_updated_at()` (Task 1).
- Produces: `public.gift_categories (id uuid, name text, sort_order int, created_at)`; `public.gifts (id uuid, category_id uuid null, name text, description text null, image_url text null, price_cents int null, store_url text null, total_limit int, max_per_guest int, is_active bool, sort_order int, created_at, updated_at)`. As Tasks 4 e 5 referenciam `gifts.id`, `gifts.total_limit`, `gifts.max_per_guest`, `gifts.is_active`.

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
create table public.gift_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.gift_categories (id) on delete set null,
  name text not null,
  description text,
  image_url text,
  price_cents integer check (price_cents >= 0),
  store_url text,
  total_limit integer not null default 1 check (total_limit >= 1),
  max_per_guest integer not null default 1 check (max_per_guest >= 1),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gifts_category_id_idx on public.gifts (category_id);

create trigger gifts_set_updated_at
  before update on public.gifts
  for each row execute function public.set_updated_at();
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721100003_create_gifts"` e o SQL do Step 1.
Expected: sucesso.

- [ ] **Step 3: Verificar defaults com dado temporário (e limpar)**

`mcp__supabase__execute_sql`:

```sql
insert into public.gifts (name) values ('_teste_presente')
returning total_limit, max_per_guest, is_active, category_id, price_cents;
```

Expected: `total_limit=1`, `max_per_guest=1`, `is_active=true`, `category_id=null`, `price_cents=null`.

Limpar:

```sql
delete from public.gifts where name = '_teste_presente';
```

- [ ] **Step 4: Teste negativo — limite zero deve falhar**

`mcp__supabase__execute_sql`:

```sql
insert into public.gifts (name, total_limit) values ('_teste', 0);
```

Expected: ERRO de check constraint (`gifts_total_limit_check`).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721100003_create_gifts.sql
git commit -m "feat(db): add gift_categories and gifts tables"
```

---

### Task 4: Tabela `gift_selections`

**Files:**
- Create: `supabase/migrations/20260721100004_create_gift_selections.sql`

**Interfaces:**
- Consumes: `public.guests.id` (Task 2), `public.gifts.id` (Task 3).
- Produces: `public.gift_selections (id uuid, gift_id uuid, guest_id uuid, quantity int, created_at)` com `unique (gift_id, guest_id)` — a Task 5 faz upsert usando exatamente essa unique.

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
create table public.gift_selections (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gifts (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  created_at timestamptz not null default now(),
  unique (gift_id, guest_id)
);

create index gift_selections_guest_id_idx on public.gift_selections (guest_id);
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721100004_create_gift_selections"` e o SQL do Step 1.
Expected: sucesso.

- [ ] **Step 3: Verificar unique e cascade com dados temporários (e limpar)**

`mcp__supabase__execute_sql` (criar guest + gift + seleção, duplicar deve falhar):

```sql
insert into public.guests (name, phone) values ('_t_guest', '11900000000');
insert into public.gifts (name) values ('_t_gift');
insert into public.gift_selections (gift_id, guest_id)
select g.id, gu.id from public.gifts g, public.guests gu
where g.name = '_t_gift' and gu.name = '_t_guest';
```

Expected: sucesso. Em seguida, repetir só o terceiro insert:

```sql
insert into public.gift_selections (gift_id, guest_id)
select g.id, gu.id from public.gifts g, public.guests gu
where g.name = '_t_gift' and gu.name = '_t_guest';
```

Expected: ERRO de unique constraint (`gift_selections_gift_id_guest_id_key`).

Verificar cascade e limpar tudo:

```sql
delete from public.gifts where name = '_t_gift';
delete from public.guests where name = '_t_guest';
select count(*) from public.gift_selections;
```

Expected: `count = 0` (a seleção sumiu via `on delete cascade` do gift).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260721100004_create_gift_selections.sql
git commit -m "feat(db): add gift_selections table"
```

---

### Task 5: RPCs `select_gift` e `unselect_gift`

**Files:**
- Create: `supabase/migrations/20260721100005_create_gift_rpcs.sql`

**Interfaces:**
- Consumes: `public.gifts` (Task 3), `public.gift_selections` (Task 4).
- Produces: `public.select_gift(p_guest_id uuid, p_gift_id uuid, p_quantity integer) returns void` — exceções: `invalid_quantity`, `gift_not_found`, `gift_inactive`, `max_per_guest_exceeded`, `gift_sold_out`; `public.unselect_gift(p_guest_id uuid, p_gift_id uuid) returns void`. O app (etapa futura) chamará via `supabase.rpc('select_gift', ...)` com a secret key.

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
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
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721100005_create_gift_rpcs"` e o SQL do Step 1.
Expected: sucesso.

- [ ] **Step 3: Verificar o fluxo completo com dados temporários**

`mcp__supabase__execute_sql` — montar cenário: presente com `total_limit=2`, `max_per_guest=1`, dois convidados:

```sql
insert into public.guests (name, phone) values ('_t_g1', '11900000001'), ('_t_g2', '11900000002');
insert into public.gifts (name, total_limit, max_per_guest) values ('_t_gift', 2, 1);
```

Convidado 1 escolhe (deve funcionar) e a seleção deve existir:

```sql
select public.select_gift(
  (select id from public.guests where name = '_t_g1'),
  (select id from public.gifts where name = '_t_gift'),
  1
);
select quantity from public.gift_selections
where guest_id = (select id from public.guests where name = '_t_g1');
```

Expected: 1 linha, `quantity = 1`.

- [ ] **Step 4: Testes negativos das regras**

Quantidade acima do `max_per_guest`:

```sql
select public.select_gift(
  (select id from public.guests where name = '_t_g2'),
  (select id from public.gifts where name = '_t_gift'),
  2
);
```

Expected: ERRO `max_per_guest_exceeded`.

Esgotar o limite total (g2 pega a última vaga; depois reduzir o limite e tentar de novo):

```sql
select public.select_gift(
  (select id from public.guests where name = '_t_g2'),
  (select id from public.gifts where name = '_t_gift'),
  1
);
update public.gifts set total_limit = 1 where name = '_t_gift';
select public.select_gift(
  (select id from public.guests where name = '_t_g2'),
  (select id from public.gifts where name = '_t_gift'),
  1
);
```

Expected: primeiro `select_gift` OK; após reduzir o limite, o `select_gift` de g2 falha com `gift_sold_out` (g1 ocupa a única vaga; a re-escolha de g2 não cabe mais). Obs.: re-escolher com quantidade igual à atual quando ainda cabe é OK (upsert idempotente).

`unselect_gift` libera a vaga:

```sql
select public.unselect_gift(
  (select id from public.guests where name = '_t_g1'),
  (select id from public.gifts where name = '_t_gift')
);
select public.select_gift(
  (select id from public.guests where name = '_t_g2'),
  (select id from public.gifts where name = '_t_gift'),
  1
);
select count(*) from public.gift_selections;
```

Expected: os dois comandos passam; `count = 1` (só g2).

- [ ] **Step 5: Limpar dados de teste**

```sql
delete from public.gifts where name = '_t_gift';
delete from public.guests where name in ('_t_g1', '_t_g2');
select (select count(*) from public.gift_selections)
     + (select count(*) from public.gifts)
     + (select count(*) from public.guests) as total;
```

Expected: `total = 0`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260721100005_create_gift_rpcs.sql
git commit -m "feat(db): add select_gift/unselect_gift RPCs with limit enforcement"
```

---

### Task 6: Habilitar RLS em todas as tabelas

**Files:**
- Create: `supabase/migrations/20260721100006_enable_rls.sql`

**Interfaces:**
- Consumes: as 6 tabelas (Tasks 1–4).
- Produces: RLS ativo, zero policies — deny-all para `anon`/`authenticated`; o servidor Next.js usa a secret key (service role), que ignora RLS.

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
alter table public.settings enable row level security;
alter table public.guest_groups enable row level security;
alter table public.guests enable row level security;
alter table public.gift_categories enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_selections enable row level security;
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721100006_enable_rls"` e o SQL do Step 1.
Expected: sucesso.

- [ ] **Step 3: Verificar RLS ativo no catálogo**

`mcp__supabase__execute_sql`:

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;
```

Expected: 6 linhas, todas com `rowsecurity = true`.

- [ ] **Step 4: Verificar deny-all com a chave pública (fora do banco)**

```bash
curl -s -w "\nHTTP: %{http_code}" "https://zjzodfjjkbirloqejycf.supabase.co/rest/v1/settings?select=*" \
  -H "apikey: sb_publishable_C_ZEBRgv71ydx31rKZ4i_w_4eI6ELWG"
```

Expected: `[]` com `HTTP: 200` (RLS oculta todas as linhas — inclusive o singleton de settings com o hash da senha).

```bash
curl -s -w "\nHTTP: %{http_code}" "https://zjzodfjjkbirloqejycf.supabase.co/rest/v1/rpc/select_gift" \
  -X POST -H "Content-Type: application/json" \
  -H "apikey: sb_publishable_C_ZEBRgv71ydx31rKZ4i_w_4eI6ELWG" \
  -d '{"p_guest_id":"00000000-0000-0000-0000-000000000000","p_gift_id":"00000000-0000-0000-0000-000000000000","p_quantity":1}'
```

Expected: HTTP 401 ou 404 com erro de permissão (`permission denied for function select_gift`) — a RPC não é executável pela chave pública.

- [ ] **Step 5: Rodar os advisors de segurança do Supabase**

Chamar `mcp__supabase__get_advisors` com `type: "security"`.
Expected: nenhum alerta de "RLS disabled". Alertas sobre "RLS enabled with no policies" são esperados e aceitos por design (documentado no spec).

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260721100006_enable_rls.sql
git commit -m "feat(db): enable RLS on all tables (deny-all, server-only access)"
```

---

### Task 7: Gerar tipos TypeScript e tipar os clients

**Files:**
- Create: `lib/supabase/types.ts`
- Modify: `lib/supabase/client.ts`
- Modify: `lib/supabase/server.ts`

**Interfaces:**
- Consumes: schema completo (Tasks 1–6).
- Produces: tipo `Database` exportado de `lib/supabase/types.ts`; ambos os `createClient` passam a retornar clients tipados (`createBrowserClient<Database>` / `createServerClient<Database>`).

- [ ] **Step 1: Gerar os tipos**

Chamar `mcp__supabase__generate_typescript_types` e salvar a saída integral em `lib/supabase/types.ts`.
Expected: o arquivo contém `export type Database` com as 6 tabelas em `public.Tables` e as 2 funções em `public.Functions`.

- [ ] **Step 2: Tipar o client do browser**

Em `lib/supabase/client.ts`, alterar:

```ts
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}
```

- [ ] **Step 3: Tipar o client do servidor**

Em `lib/supabase/server.ts`, alterar apenas o import e a chamada (o bloco `cookies` permanece igual):

```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./types";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Chamado a partir de um Server Component — os cookies só podem
            // ser gravados em Server Actions ou Route Handlers.
          }
        },
      },
    }
  );
}
```

- [ ] **Step 4: Verificar compilação**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add lib/supabase/types.ts lib/supabase/client.ts lib/supabase/server.ts
git commit -m "feat(db): add generated Database types and type the Supabase clients"
```
