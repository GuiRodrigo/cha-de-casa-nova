# Revisão do fluxo do convidado — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reconstruir o lado do convidado para que escolher presente seja óbvio e visivelmente salvo, a lista de 66 itens seja navegável, a home vire o centro da experiência, o mapa aponte para o lugar certo e exista presente via PIX.

**Architecture:** Quatro etapas independentes e publicáveis em sequência: (A) banco e módulos puros, (B) lista de presentes, (C) fluxo e home, (D) mapa e PIX. A lógica testável mora em módulos puros (`lib/*.ts`) cobertos por vitest; as telas são Server Components que passam dados para componentes de cliente pequenos e de responsabilidade única. Nenhum acesso a dados sai do servidor.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, Tailwind v4 com tokens próprios, Supabase (RLS deny-all + client secret server-side), vitest, `qrcode` (nova dependência, só para gerar o SVG do PIX).

**Spec:** `docs/superpowers/specs/2026-08-11-revisao-fluxo-convidado-design.md`

## Global Constraints

- Leia `AGENTS.md` antes de escrever código: esta versão do Next tem mudanças de API. Consulte `node_modules/next/dist/docs/` quando precisar confirmar comportamento.
- Todo acesso a dados passa por `createAdminClient()` (`lib/supabase/admin.ts`) em Server Component ou Server Action. **Nunca** importe esse módulo em código de cliente.
- Toda action de admin começa com `await requireAdmin()`. Toda página de convidado começa com `await requireInvite()`.
- Migrations são espelho do remoto: aplique via MCP `apply_migration` com `name` = nome do arquivo sem extensão, e o arquivo em `supabase/migrations/` deve ficar idêntico ao SQL aplicado. Depois de mudar schema, regenere `lib/supabase/types.ts` via MCP `generate_typescript_types` e commite junto. Nunca edite os tipos à mão.
- Testes ficam em `lib/__tests__/`, usam **imports relativos** (`../pix`, nunca `@/lib/pix`) e rodam com `npx vitest run <arquivo>`.
- Módulos com `import "server-only"` só podem ser importados por Server Components/Actions. Tipos compartilhados com o cliente ficam em módulos puros.
- Tema: use apenas os tokens do projeto — `brand`, `brandsoft`, `softbg`, `ink`, `inkmuted`, `line`, `canvas`, `radius-app` — e as classes `.btn-primary`, `.btn-ghost`, `.btn-back`, `.label-upper`, `.shell`. **Não** use os tokens shadcn (`primary`, `muted`) que coexistem em `app/globals.css`.
- Celular é o layout de referência e não deve regredir. Ajuste de desktop só via `md:`.
- Textos visíveis em pt-BR, com acentuação correta.
- O convidado nunca vê números de limite de presente. `computeGiftAvailability` entrega só `maxSelectable`.
- Os nomes das exceções das RPCs são contrato com o app: `gift_sold_out`, `gift_inactive`, `gift_not_found`, `max_per_group_exceeded`, `invalid_quantity`.
- Verificação padrão ao fim de cada task: `npm test`, `npx tsc --noEmit`, `npm run lint`.

---

## Estrutura de arquivos

**Etapa A — banco e módulos puros**

| Arquivo | Responsabilidade |
| --- | --- |
| `supabase/migrations/20260811100001_gift_category_icon_and_settings.sql` | coluna `icon` em `gift_categories`; colunas de PIX e coordenadas em `settings` |
| `supabase/migrations/20260811100002_seed_gift_categories.sql` | cria as seis categorias e classifica os 66 presentes |
| `lib/text.ts` | `normalizeText` — normalização sem acento, compartilhada |
| `lib/gift-types.ts` | `GiftView`, `GiftSection` (puros, importáveis pelo cliente) |
| `lib/gift-search.ts` | `filterGiftSections`, `flattenGifts` |
| `lib/pix.ts` | `buildPixPayload`, `crc16`, `sanitizePixText` |
| `lib/maps.ts` | `parseMapsCoords` |

**Etapa B — lista de presentes**

| Arquivo | Responsabilidade |
| --- | --- |
| `lib/guest-data.ts` (modificar) | seções com `id`/`icon`; `getSelectedGifts` |
| `components/guest/gifts/use-gift-selection.ts` | estado por item, chamada da action, atraso mínimo, reversão |
| `components/guest/gifts/gift-tile.tsx` | o tile e seus estados |
| `components/guest/gifts/gift-section.tsx` | cabeçalho recolhível + grade |
| `components/guest/gifts/gift-filters.tsx` | busca + chips de categoria |
| `components/guest/gifts/selection-bar.tsx` | barra fixa com total e Concluir |
| `components/guest/gifts/gift-browser.tsx` | orquestra tudo acima |
| `app/presentes/page.tsx` (reescrever) | monta a tela |
| `app/presentes/resumo/page.tsx` | tela de resumo |
| `components/guest/gift-grid.tsx` | **apagado** ao fim da etapa |

**Etapa C — fluxo e home**

| Arquivo | Responsabilidade |
| --- | --- |
| `app/actions.ts` (modificar) | `saveAttendance` com decisão sobre presentes |
| `components/guest/attendance-list.tsx` (modificar) | painel de confirmação ao recusar |
| `app/confirmacao/page.tsx` (modificar) | destino correto, presentes para quem recusou, texto removido |
| `components/guest/switch-invite.tsx` | botão Trocar com confirmação |
| `components/guest/gift-preview.tsx` | seção reduzida de presentes na home |
| `app/convite/page.tsx` (modificar) | nova ordem da home |

**Etapa D — mapa e PIX**

| Arquivo | Responsabilidade |
| --- | --- |
| `lib/maps-resolve.ts` | segue o link curto e devolve coordenadas (server-only) |
| `app/admin/actions.ts` (modificar) | resolve o mapa ao salvar; `savePixSettings`; `pix_message`; `icon` em categoria |
| `components/admin/event-settings-form.tsx` (modificar) | aviso do mapa; campo de mensagem do PIX |
| `components/admin/pix-settings-form.tsx` | formulário de PIX |
| `components/admin/category-manager.tsx` (modificar) | campo de ícone |
| `components/guest/info-card.tsx` (modificar) | embed por coordenadas, quadro clicável |
| `components/ui/copy-button.tsx` | botão copiar com confirmação |
| `components/guest/pix-card.tsx` | bloco de PIX (completo e resumido) |
| `lib/pix-qr.ts` | gera o SVG do QR (server-only) |

---

# Etapa A — banco e módulos puros

### Task 1: Migration de colunas (ícone de categoria, PIX e coordenadas)

**Files:**
- Create: `supabase/migrations/20260811100001_gift_category_icon_and_settings.sql`
- Modify: `lib/supabase/types.ts` (regenerado, nunca editado à mão)

**Interfaces:**
- Consumes: nada.
- Produces: colunas `gift_categories.icon`, `settings.pix_key`, `settings.pix_key_type`, `settings.pix_owner_name`, `settings.pix_city`, `settings.maps_lat`, `settings.maps_lng`. Todas nuláveis.

- [ ] **Step 1: Escrever o arquivo da migration**

Crie `supabase/migrations/20260811100001_gift_category_icon_and_settings.sql`:

```sql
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
```

- [ ] **Step 2: Aplicar no remoto via MCP**

Use a ferramenta MCP `apply_migration` com:
- `name`: `20260811100001_gift_category_icon_and_settings`
- `query`: o conteúdo exato do arquivo acima

- [ ] **Step 3: Conferir que aplicou**

Use MCP `execute_sql`:

```sql
select column_name, data_type, is_nullable
from information_schema.columns
where table_name = 'settings' and column_name like 'pix_%' or (table_name = 'settings' and column_name like 'maps_%')
order by column_name;
```

Esperado: seis linhas (`maps_lat`, `maps_lng`, `pix_city`, `pix_key`, `pix_key_type`, `pix_owner_name`), todas `YES` em `is_nullable`.

- [ ] **Step 4: Regenerar os tipos**

Use MCP `generate_typescript_types` e grave o resultado exatamente em `lib/supabase/types.ts`.

- [ ] **Step 5: Verificar que o projeto ainda compila**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260811100001_gift_category_icon_and_settings.sql lib/supabase/types.ts
git commit -m "feat(db): ícone de categoria, dados de PIX e coordenadas do mapa"
```

---

### Task 2: Migration de categorias e classificação dos 66 presentes

**Files:**
- Create: `supabase/migrations/20260811100002_seed_gift_categories.sql`

**Interfaces:**
- Consumes: `gift_categories.icon` da Task 1.
- Produces: seis linhas em `gift_categories` com `sort_order` 0..5, e `gifts.category_id` preenchido para os 66 itens ativos.

- [ ] **Step 1: Escrever a migration**

Crie `supabase/migrations/20260811100002_seed_gift_categories.sql`. Ela é idempotente de propósito: só cria categoria que ainda não existe pelo nome, e só classifica presente que ainda está sem categoria — reaplicar não desfaz ajuste manual feito pelo admin depois.

```sql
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
```

- [ ] **Step 2: Aplicar no remoto via MCP**

`apply_migration` com `name` = `20260811100002_seed_gift_categories` e o SQL acima.

- [ ] **Step 3: Conferir a classificação**

Use MCP `execute_sql`:

```sql
select coalesce(c.name, 'SEM CATEGORIA') as categoria, count(*) as qtd
from public.gifts g
left join public.gift_categories c on c.id = g.category_id
where g.is_active
group by 1
order by min(coalesce(c.sort_order, 99));
```

Esperado exatamente: Cozinha e preparo 24, Mesa e copa 10, Potes e organização 7, Limpeza 11, Banheiro 6, Quarto/lavanderia/casa 8. **Nenhuma linha "SEM CATEGORIA"** — se aparecer, um nome do mapa não bate com o do banco (acento ou grafia); corrija o SQL e reaplique.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260811100002_seed_gift_categories.sql
git commit -m "feat(db): seis categorias e classificação dos 66 presentes"
```

---

### Task 3: Normalização compartilhada e busca de presentes

**Files:**
- Create: `lib/text.ts`
- Create: `lib/gift-types.ts`
- Create: `lib/gift-search.ts`
- Create: `lib/__tests__/gift-search.test.ts`
- Modify: `lib/invite-search.ts` (passa a reusar `normalizeText`)
- Modify: `lib/guest-data.ts` (passa a reexportar os tipos)

**Interfaces:**
- Consumes: nada.
- Produces:
  - `normalizeText(s: string): string`
  - `type GiftView = { id, name, description, imageUrl, priceCents, storeUrl, categoryId, myQuantity, maxSelectable }`
  - `type GiftSection = { id: string | null; title: string | null; icon: string | null; gifts: GiftView[] }`
  - `filterGiftSections(sections: GiftSection[], filter: { query: string; categoryId: string | null }): GiftSection[]`
  - `flattenGifts(sections: GiftSection[]): GiftView[]`

- [ ] **Step 1: Escrever o teste que falha**

Crie `lib/__tests__/gift-search.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { filterGiftSections, flattenGifts } from "../gift-search";
import type { GiftSection, GiftView } from "../gift-types";

function gift(over: Partial<GiftView>): GiftView {
  return {
    id: "g1", name: "Presente", description: null, imageUrl: null,
    priceCents: null, storeUrl: null, categoryId: "c1",
    myQuantity: 0, maxSelectable: 1, ...over,
  };
}

const SECOES: GiftSection[] = [
  {
    id: "c1", title: "Cozinha e preparo", icon: "🍳",
    gifts: [
      gift({ id: "g1", name: "Tábua de corte" }),
      gift({ id: "g2", name: "Chaleira" }),
    ],
  },
  {
    id: "c2", title: "Banheiro", icon: "🛁",
    gifts: [gift({ id: "g3", name: "Saboneteira", categoryId: "c2" })],
  },
];

describe("filterGiftSections", () => {
  it("consulta vazia devolve tudo", () => {
    const r = filterGiftSections(SECOES, { query: "", categoryId: null });
    expect(r).toHaveLength(2);
    expect(flattenGifts(r)).toHaveLength(3);
  });

  it("busca ignora acento e caixa", () => {
    const r = filterGiftSections(SECOES, { query: "TABUA", categoryId: null });
    expect(flattenGifts(r).map((g) => g.id)).toEqual(["g1"]);
  });

  it("busca casa pedaço no meio do nome", () => {
    const r = filterGiftSections(SECOES, { query: "bonet", categoryId: null });
    expect(flattenGifts(r).map((g) => g.id)).toEqual(["g3"]);
  });

  it("seção que fica sem item some do resultado", () => {
    const r = filterGiftSections(SECOES, { query: "chaleira", categoryId: null });
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe("c1");
  });

  it("filtro de categoria restringe às seções daquela categoria", () => {
    const r = filterGiftSections(SECOES, { query: "", categoryId: "c2" });
    expect(r).toHaveLength(1);
    expect(r[0].title).toBe("Banheiro");
  });

  it("categoria e busca combinam", () => {
    const r = filterGiftSections(SECOES, { query: "chaleira", categoryId: "c2" });
    expect(r).toHaveLength(0);
  });

  it("busca só com espaços é tratada como vazia", () => {
    const r = filterGiftSections(SECOES, { query: "   ", categoryId: null });
    expect(flattenGifts(r)).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `npx vitest run lib/__tests__/gift-search.test.ts`
Expected: FAIL — não resolve `../gift-search`.

- [ ] **Step 3: Criar `lib/text.ts`**

```ts
const COMBINING_MARKS_REGEX = /[̀-ͯ]/g;

/** Minúsculas, sem acento e sem espaço nas pontas — base de toda busca do site. */
export function normalizeText(s: string): string {
  return s.normalize("NFD").replace(COMBINING_MARKS_REGEX, "").toLowerCase().trim();
}
```

- [ ] **Step 4: Criar `lib/gift-types.ts`**

Estes tipos saem de `lib/guest-data.ts` (que é `server-only`) para poderem ser importados por componentes de cliente.

```ts
export type GiftView = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceCents: number | null;
  storeUrl: string | null;
  categoryId: string | null;
  myQuantity: number;
  maxSelectable: number;
};

/** `id` e `title` nulos representam a seção "sem categoria". */
export type GiftSection = {
  id: string | null;
  title: string | null;
  icon: string | null;
  gifts: GiftView[];
};
```

- [ ] **Step 5: Criar `lib/gift-search.ts`**

```ts
import type { GiftSection, GiftView } from "./gift-types";
import { normalizeText } from "./text";

export type GiftFilter = { query: string; categoryId: string | null };

export function filterGiftSections(sections: GiftSection[], filter: GiftFilter): GiftSection[] {
  const q = normalizeText(filter.query);
  return sections
    .filter((s) => filter.categoryId === null || s.id === filter.categoryId)
    .map((s) => (q ? { ...s, gifts: s.gifts.filter((g) => normalizeText(g.name).includes(q)) } : s))
    .filter((s) => s.gifts.length > 0);
}

export function flattenGifts(sections: GiftSection[]): GiftView[] {
  return sections.flatMap((s) => s.gifts);
}
```

- [ ] **Step 6: Rodar o teste**

Run: `npx vitest run lib/__tests__/gift-search.test.ts`
Expected: PASS (7 testes).

- [ ] **Step 7: Fazer `lib/invite-search.ts` reusar a normalização**

Substitua o topo do arquivo (linhas 7-11) por:

```ts
import { normalizeText } from "./text";

export const MIN_QUERY_LENGTH = 3;
export const MAX_RESULTS = 8;

/** @deprecated use normalizeText — mantido porque os testes existentes importam este nome */
export const normalizeName = normalizeText;
```

Remova a constante `COMBINING_MARKS_REGEX` e a função `normalizeName` antigas. O resto do arquivo não muda.

- [ ] **Step 8: Fazer `lib/guest-data.ts` usar os tipos do módulo puro**

Em `lib/guest-data.ts`, apague as declarações locais de `GiftView` e `GiftSection` (linhas 17-29) e coloque no lugar:

```ts
import type { GiftSection, GiftView } from "./gift-types";
export type { GiftSection, GiftView } from "./gift-types";
```

Nada mais muda nesta task — `getGiftSections` ainda devolve seções sem `id`/`icon`; isso é ajustado na Task 6. Para o TypeScript aceitar agora, os dois pontos onde a função monta seções passam a incluir os campos novos:

```ts
if (cats.length === 0) return views.length ? [{ id: null, title: null, icon: null, gifts: views }] : [];
const sections: GiftSection[] = cats.map((c) => ({
  id: c.id,
  title: c.name,
  icon: null,
  gifts: views.filter((v) => v.categoryId === c.id),
}));
const known = new Set(cats.map((c) => c.id));
const rest = views.filter((v) => !v.categoryId || !known.has(v.categoryId));
if (rest.length) sections.push({ id: null, title: "Outros", icon: null, gifts: rest });
```

- [ ] **Step 9: Rodar a suíte inteira e o typecheck**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: todos os testes passam (incluindo `invite-search.test.ts`), sem erro de tipo, sem erro de lint.

- [ ] **Step 10: Commit**

```bash
git add lib/text.ts lib/gift-types.ts lib/gift-search.ts lib/__tests__/gift-search.test.ts lib/invite-search.ts lib/guest-data.ts
git commit -m "feat: busca de presentes e normalização compartilhada"
```

---

### Task 4: Payload PIX (BR Code estático)

**Files:**
- Create: `lib/pix.ts`
- Create: `lib/__tests__/pix.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `crc16(payload: string): string` — CRC-16/CCITT-FALSE em hex maiúsculo de 4 dígitos
  - `sanitizePixText(value: string, maxLength: number): string`
  - `buildPixPayload(input: { key: string; name: string; city: string }): string | null` — `null` quando falta qualquer um dos três

- [ ] **Step 1: Escrever o teste que falha**

Crie `lib/__tests__/pix.test.ts`. O caso do CRC usa o vetor de referência público do CRC-16/CCITT-FALSE (`"123456789"` → `29B1`), e o caso do payload se verifica sozinho recalculando o CRC do próprio resultado.

```ts
import { describe, expect, it } from "vitest";
import { buildPixPayload, crc16, sanitizePixText } from "../pix";

const DADOS = { key: "31999999999", name: "Guilherme Rodrigo", city: "Contagem" };

describe("crc16", () => {
  it("bate com o vetor de referência do CRC-16/CCITT-FALSE", () => {
    expect(crc16("123456789")).toBe("29B1");
  });
  it("devolve sempre quatro dígitos hexadecimais maiúsculos", () => {
    expect(crc16("a")).toMatch(/^[0-9A-F]{4}$/);
  });
});

describe("sanitizePixText", () => {
  it("remove acento e sobe para maiúsculas", () => {
    expect(sanitizePixText("São João", 25)).toBe("SAO JOAO");
  });
  it("corta no limite pedido", () => {
    expect(sanitizePixText("ABCDEFGHIJ", 4)).toBe("ABCD");
  });
  it("descarta pontuação", () => {
    expect(sanitizePixText("Maria-Luiza & Cia.", 25)).toBe("MARIALUIZA  CIA");
  });
});

describe("buildPixPayload", () => {
  it("começa com a versão e traz o GUI do PIX", () => {
    const p = buildPixPayload(DADOS)!;
    expect(p.startsWith("000201")).toBe(true);
    expect(p).toContain("br.gov.bcb.pix");
    expect(p).toContain(DADOS.key);
  });

  it("fecha com um CRC coerente com o próprio conteúdo", () => {
    const p = buildPixPayload(DADOS)!;
    expect(p.slice(-8, -4)).toBe("6304");
    expect(crc16(p.slice(0, -4))).toBe(p.slice(-4));
  });

  it("usa moeda 986 e país BR, sem campo de valor entre eles", () => {
    const p = buildPixPayload(DADOS)!;
    // O campo 54 (valor) ficaria exatamente entre 53 e 58; a concatenação
    // direta dos dois prova que ele não existe.
    expect(p).toContain("53039865802BR");
  });

  it("trunca nome em 25 e cidade em 15", () => {
    const p = buildPixPayload({
      key: "chave",
      name: "Nome Absurdamente Comprido De Recebedor",
      city: "Cidade Absurdamente Comprida",
    })!;
    expect(p).toContain("5925NOME ABSURDAMENTE COMPRID");
    expect(p).toContain("6015CIDADE ABSURDAM");
  });

  it("devolve null quando falta chave, nome ou cidade", () => {
    expect(buildPixPayload({ ...DADOS, key: "  " })).toBeNull();
    expect(buildPixPayload({ ...DADOS, name: "" })).toBeNull();
    expect(buildPixPayload({ ...DADOS, city: "" })).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `npx vitest run lib/__tests__/pix.test.ts`
Expected: FAIL — não resolve `../pix`.

- [ ] **Step 3: Implementar `lib/pix.ts`**

```ts
import { normalizeText } from "./text";

/** Campo no formato EMV: identificador + tamanho em dois dígitos + valor. */
function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE, exigido pelo BR Code no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** O BR Code aceita só letras, números e espaço, em maiúsculas e sem acento. */
export function sanitizePixText(value: string, maxLength: number): string {
  return normalizeText(value)
    .replace(/[^a-z0-9 ]/g, "")
    .toUpperCase()
    .slice(0, maxLength);
}

export type PixInput = { key: string; name: string; city: string };

/** BR Code estático, sem valor: o convidado escolhe quanto enviar. */
export function buildPixPayload({ key, name, city }: PixInput): string | null {
  const chave = key.trim();
  const recebedor = sanitizePixText(name, 25);
  const cidade = sanitizePixText(city, 15);
  if (!chave || !recebedor || !cidade) return null;

  const merchantAccount = tlv("00", "br.gov.bcb.pix") + tlv("01", chave);
  const base =
    tlv("00", "01") +
    tlv("26", merchantAccount) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("58", "BR") +
    tlv("59", recebedor) +
    tlv("60", cidade) +
    tlv("62", tlv("05", "***"));

  const semCrc = `${base}6304`;
  return semCrc + crc16(semCrc);
}
```

- [ ] **Step 4: Rodar o teste**

Run: `npx vitest run lib/__tests__/pix.test.ts`
Expected: PASS (10 testes).

- [ ] **Step 5: Verificar contra um app de banco (manual, uma vez)**

Rode `npx tsx -e "import('./lib/pix.ts').then(m => console.log(m.buildPixPayload({key:'SUA_CHAVE_REAL', name:'Nome', city:'Cidade'})))"` e cole o resultado em um gerador de QR PIX conhecido ou no "PIX copia e cola" do seu banco. Confirme que o app reconhece a chave e o recebedor **sem** pedir valor. Não prossiga se o banco recusar o código.

- [ ] **Step 6: Commit**

```bash
git add lib/pix.ts lib/__tests__/pix.test.ts
git commit -m "feat: geração do BR Code estático do PIX"
```

---

### Task 5: Extração de coordenadas de link do Google Maps

**Files:**
- Create: `lib/maps.ts`
- Create: `lib/__tests__/maps.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `type Coords = { lat: number; lng: number }` e `parseMapsCoords(input: string | null | undefined): Coords | null`

- [ ] **Step 1: Escrever o teste que falha**

Crie `lib/__tests__/maps.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseMapsCoords } from "../maps";

describe("parseMapsCoords", () => {
  it("lê o formato @lat,lng,zoom da URL longa", () => {
    const r = parseMapsCoords(
      "https://www.google.com/maps/search/Rua+F+263/@-19.812598,-44.018295,14z?hl=pt-BR"
    );
    expect(r).toEqual({ lat: -19.812598, lng: -44.018295 });
  });

  it("prefere !3d!4d ao @, por ser o ponto e não o centro do mapa", () => {
    const r = parseMapsCoords(
      "https://www.google.com/maps/place/Casa/@-19.80,-44.00,17z/data=!3m1!4b1!4m5!3d-19.812598!4d-44.018295"
    );
    expect(r).toEqual({ lat: -19.812598, lng: -44.018295 });
  });

  it("lê coordenada passada em q=", () => {
    expect(parseMapsCoords("https://maps.google.com/?q=-19.8126,-44.0183")).toEqual({
      lat: -19.8126,
      lng: -44.0183,
    });
  });

  it("acha coordenada dentro de um trecho de HTML", () => {
    const html = `<meta content="https://maps.google.com/maps/api/staticmap?center=-19.8126,-44.0183&zoom=17">`;
    expect(parseMapsCoords(html)).toEqual({ lat: -19.8126, lng: -44.0183 });
  });

  it("devolve null para link curto ainda não resolvido", () => {
    expect(parseMapsCoords("https://maps.app.goo.gl/WozL9TmCr4ptXAxR7")).toBeNull();
  });

  it("devolve null para entrada vazia ou ausente", () => {
    expect(parseMapsCoords("")).toBeNull();
    expect(parseMapsCoords(null)).toBeNull();
    expect(parseMapsCoords(undefined)).toBeNull();
  });

  it("rejeita coordenada fora de faixa", () => {
    expect(parseMapsCoords("https://x/@-91.0,-44.0,15z")).toBeNull();
    expect(parseMapsCoords("https://x/?q=10.0,181.5")).toBeNull();
  });

  it("rejeita a ilha nula (0,0), que na prática significa falha de leitura", () => {
    expect(parseMapsCoords("https://x/@0,0,15z")).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `npx vitest run lib/__tests__/maps.test.ts`
Expected: FAIL — não resolve `../maps`.

- [ ] **Step 3: Implementar `lib/maps.ts`**

```ts
export type Coords = { lat: number; lng: number };

const NUM = String.raw`(-?\d+(?:\.\d+)?)`;
// !3d!4d é o ponto exato do lugar; @ é o centro do mapa; q=/ll=/center= aparecem em links montados à mão.
const PADROES = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`[?&](?:q|query|ll|center)=${NUM},${NUM}`),
];

export function parseMapsCoords(input: string | null | undefined): Coords | null {
  if (!input) return null;
  for (const padrao of PADROES) {
    const m = input.match(padrao);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    const valido =
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      !(lat === 0 && lng === 0);
    if (valido) return { lat, lng };
  }
  return null;
}
```

- [ ] **Step 4: Rodar o teste**

Run: `npx vitest run lib/__tests__/maps.test.ts`
Expected: PASS (8 testes).

- [ ] **Step 5: Rodar a suíte inteira**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: tudo verde.

- [ ] **Step 6: Commit**

```bash
git add lib/maps.ts lib/__tests__/maps.test.ts
git commit -m "feat: leitura de coordenadas de links do Google Maps"
```

---

# Etapa B — lista de presentes

### Task 6: Dados das seções com ícone e presentes escolhidos

**Files:**
- Modify: `lib/guest-data.ts`
- Modify: `lib/__tests__/gift-availability.test.ts`

**Interfaces:**
- Consumes: `GiftSection`/`GiftView` da Task 3; coluna `icon` da Task 1.
- Produces:
  - `getGiftSections(groupId: string): Promise<GiftSection[]>` — agora com `id` e `icon` preenchidos
  - `getSelectedGifts(groupId: string): Promise<{ id: string; name: string; quantity: number }[]>`
  - `getGiftPreview(groupId: string): Promise<{ chosen: GiftView[]; sample: GiftView[]; total: number }>`

- [ ] **Step 1: Ajustar `getGiftSections` para trazer o ícone**

Em `lib/guest-data.ts`, na consulta de categorias e na montagem das seções:

```ts
const sections: GiftSection[] = cats.map((c) => ({
  id: c.id,
  title: c.name,
  icon: c.icon,
  gifts: views.filter((v) => v.categoryId === c.id),
}));
```

A consulta já usa `select("*")`, então `icon` vem junto — não é preciso mudá-la.

- [ ] **Step 2: Acrescentar as duas funções novas no fim do arquivo**

```ts
export async function getSelectedGifts(
  groupId: string
): Promise<{ id: string; name: string; quantity: number }[]> {
  const { data } = await createAdminClient()
    .from("gift_selections")
    .select("quantity, gifts(id, name)")
    .eq("group_id", groupId);
  return (data ?? [])
    .filter((s) => s.gifts)
    .map((s) => ({ id: s.gifts!.id, name: s.gifts!.name, quantity: s.quantity }));
}

const PREVIEW_SIZE = 4;

/** Home: mostra o que o convite escolheu; se não escolheu nada, uma amostra do que existe. */
export async function getGiftPreview(
  groupId: string
): Promise<{ chosen: GiftView[]; sample: GiftView[]; total: number }> {
  const sections = await getGiftSections(groupId);
  const all = sections.flatMap((s) => s.gifts);
  const chosen = all.filter((g) => g.myQuantity > 0).slice(0, PREVIEW_SIZE);
  const sample = chosen.length > 0 ? [] : all.slice(0, PREVIEW_SIZE);
  return { chosen, sample, total: all.length };
}
```

- [ ] **Step 3: Acrescentar um caso ao teste de disponibilidade**

Em `lib/__tests__/gift-availability.test.ts`, dentro do `describe` existente:

```ts
it("presente sem categoria conhecida continua visível", () => {
  const v = computeGiftAvailability(
    [gift({ category_id: "categoria-que-sumiu" })],
    [],
    MY_INVITE
  );
  expect(v).toHaveLength(1);
  expect(v[0].categoryId).toBe("categoria-que-sumiu");
});
```

- [ ] **Step 4: Rodar testes e typecheck**

Run: `npm test && npx tsc --noEmit`
Expected: PASS. Se `s.gifts!.id` acusar erro de tipo (o supabase-js pode inferir a relação como array), troque o `.map` por:

```ts
.map((s) => {
  const g = Array.isArray(s.gifts) ? s.gifts[0] : s.gifts;
  return { id: g!.id, name: g!.name, quantity: s.quantity };
});
```

- [ ] **Step 5: Commit**

```bash
git add lib/guest-data.ts lib/__tests__/gift-availability.test.ts
git commit -m "feat: seções com ícone, presentes escolhidos e prévia da home"
```

---

### Task 7: Estado de seleção com feedback mínimo de 1 segundo

**Files:**
- Create: `components/guest/gifts/use-gift-selection.ts`

**Interfaces:**
- Consumes: `setGift` de `app/actions.ts`; `GiftView` de `lib/gift-types.ts`.
- Produces: `useGiftSelection({ sections, isPreview })` devolvendo `{ quantities, isSaving, toast, apply, selectedCount }` onde `apply(gift: GiftView, next: number): void` e `isSaving(giftId: string): boolean`.

- [ ] **Step 1: Escrever o hook**

Crie `components/guest/gifts/use-gift-selection.ts`:

```ts
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { setGift } from "@/app/actions";
import type { GiftSection, GiftView } from "@/lib/gift-types";

/** O salvamento real é rápido demais para ser percebido; sem isso o convidado
 *  não tem certeza de que a escolha foi registrada. */
const MIN_FEEDBACK_MS = 1000;

const TOAST_MESSAGES = {
  sold_out: "Esse presente acabou de esgotar 😢",
  unavailable: "Esse presente não está mais disponível",
  generic: "Não deu certo. Tente de novo.",
} as const;

function quantitiesOf(sections: GiftSection[]): Record<string, number> {
  return Object.fromEntries(sections.flatMap((s) => s.gifts).map((g) => [g.id, g.myQuantity]));
}

export function useGiftSelection({
  sections,
  isPreview,
}: {
  sections: GiftSection[];
  isPreview: boolean;
}) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>(() => quantitiesOf(sections));
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const busyRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quando o servidor devolve dados novos e nada está em voo, o servidor manda.
  const serverSignature = JSON.stringify(quantitiesOf(sections));
  useEffect(() => {
    if (inFlightRef.current > 0) return;
    setQuantities(JSON.parse(serverSignature) as Record<string, number>);
  }, [serverSignature]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const apply = useCallback(
    (gift: GiftView, next: number) => {
      if (busyRef.current.has(gift.id)) return;
      busyRef.current.add(gift.id);
      inFlightRef.current += 1;
      setSavingIds((ids) => [...ids, gift.id]);

      const anterior = quantities[gift.id] ?? 0;
      setQuantities((q) => ({ ...q, [gift.id]: next }));

      const encerrar = () => {
        busyRef.current.delete(gift.id);
        inFlightRef.current -= 1;
        setSavingIds((ids) => ids.filter((id) => id !== gift.id));
        // Um único refresh, quando a última operação termina: evita que o
        // retorno de um item sobrescreva o estado otimista de outro.
        if (inFlightRef.current === 0 && !isPreview) router.refresh();
      };

      void (async () => {
        const espera = new Promise((r) => setTimeout(r, MIN_FEEDBACK_MS));
        try {
          const [res] = await Promise.all([setGift(gift.id, next), espera]);
          if (!res.ok) {
            setQuantities((q) => ({ ...q, [gift.id]: anterior }));
            showToast(TOAST_MESSAGES[res.error]);
          }
        } catch {
          await espera;
          setQuantities((q) => ({ ...q, [gift.id]: anterior }));
          showToast(TOAST_MESSAGES.generic);
        } finally {
          encerrar();
        }
      })();
    },
    [isPreview, quantities, router, showToast]
  );

  const isSaving = useCallback((giftId: string) => savingIds.includes(giftId), [savingIds]);
  const selectedCount = Object.values(quantities).filter((n) => n > 0).length;

  return { quantities, isSaving, toast, apply, selectedCount };
}
```

- [ ] **Step 2: Conferir tipagem**

Run: `npx tsc --noEmit`
Expected: sem erros. (O hook ainda não é usado por ninguém — isso é esperado.)

- [ ] **Step 3: Commit**

```bash
git add components/guest/gifts/use-gift-selection.ts
git commit -m "feat: hook de seleção de presente com feedback mínimo perceptível"
```

---

### Task 8: Tile, seção, filtros e barra de seleção

**Files:**
- Create: `components/guest/gifts/gift-tile.tsx`
- Create: `components/guest/gifts/gift-section.tsx`
- Create: `components/guest/gifts/gift-filters.tsx`
- Create: `components/guest/gifts/selection-bar.tsx`

**Interfaces:**
- Consumes: `GiftView`, `GiftSection`.
- Produces:
  - `<GiftTile gift saving quantity onToggle onChangeQuantity />`
  - `<GiftSectionBlock section quantities isSaving onToggle onChangeQuantity />`
  - `<GiftFilters query onQueryChange categories activeCategoryId onCategoryChange />` com `categories: { id: string; title: string; icon: string | null }[]`
  - `<SelectionBar count onConclude />`

- [ ] **Step 1: Criar o tile**

Crie `components/guest/gifts/gift-tile.tsx`. Altura fixa de 88px e borda sempre de 2px (só a cor muda), para o tile não pular ao ser escolhido.

```tsx
"use client";

import type { GiftView } from "@/lib/gift-types";

function Spinner() {
  return (
    <span
      aria-hidden
      className="h-[15px] w-[15px] animate-spin rounded-full border-2 border-brandsoft border-t-brand"
    />
  );
}

export function GiftTile({
  gift,
  quantity,
  saving,
  onToggle,
  onChangeQuantity,
}: {
  gift: GiftView;
  quantity: number;
  saving: boolean;
  onToggle: () => void;
  onChangeQuantity: (next: number) => void;
}) {
  const escolhido = quantity > 0;
  const comContador = escolhido && gift.maxSelectable > 1;

  return (
    <div
      className={`flex h-[88px] flex-col justify-between rounded-[14px] border-2 p-2 transition-colors ${
        escolhido ? "border-brand bg-softbg/60" : "border-line bg-white"
      }`}
    >
      <span
        className={`flex flex-1 items-center text-[13px] leading-[1.22] ${
          escolhido ? "font-extrabold text-brand" : "font-semibold text-ink"
        }`}
      >
        <span className="line-clamp-2">{gift.name}</span>
      </span>

      {comContador ? (
        <span className="flex h-[30px] items-center justify-between rounded-[9px] border-[1.5px] border-brand px-[3px]">
          <button
            type="button"
            aria-label={`Diminuir quantidade de ${gift.name}`}
            disabled={saving}
            onClick={() => onChangeQuantity(quantity - 1)}
            className="flex h-6 w-[26px] items-center justify-center rounded-[7px] bg-softbg text-[15px] font-extrabold text-ink disabled:opacity-40"
          >
            −
          </button>
          <b className="text-[13px] font-extrabold text-brand">{saving ? <Spinner /> : quantity}</b>
          <button
            type="button"
            aria-label={`Aumentar quantidade de ${gift.name}`}
            disabled={saving || quantity >= gift.maxSelectable}
            onClick={() => onChangeQuantity(quantity + 1)}
            className="flex h-6 w-[26px] items-center justify-center rounded-[7px] bg-softbg text-[15px] font-extrabold text-ink disabled:opacity-40"
          >
            +
          </button>
        </span>
      ) : (
        <button
          type="button"
          aria-label={escolhido ? `Remover ${gift.name}` : `Escolher ${gift.name}`}
          aria-busy={saving}
          disabled={saving}
          onClick={onToggle}
          className={`flex h-[30px] items-center justify-center gap-1.5 rounded-[9px] font-label text-[11px] font-extrabold transition-colors ${
            escolhido
              ? "bg-brand text-white"
              : "border-[1.5px] border-line bg-white text-brand"
          }`}
        >
          {saving ? <Spinner /> : escolhido ? "✓ Escolhido" : "Escolher"}
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Criar a seção recolhível**

Crie `components/guest/gifts/gift-section.tsx`:

```tsx
"use client";

import { useState } from "react";
import type { GiftSection, GiftView } from "@/lib/gift-types";
import { GiftTile } from "./gift-tile";

export function GiftSectionBlock({
  section,
  quantities,
  isSaving,
  onToggle,
  onChangeQuantity,
}: {
  section: GiftSection;
  quantities: Record<string, number>;
  isSaving: (giftId: string) => boolean;
  onToggle: (gift: GiftView) => void;
  onChangeQuantity: (gift: GiftView, next: number) => void;
}) {
  const [aberta, setAberta] = useState(true);
  const escolhidos = section.gifts.filter((g) => (quantities[g.id] ?? 0) > 0).length;

  return (
    <section className="mt-4">
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        className="flex w-full items-center gap-2.5 px-1 pb-2.5"
      >
        <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[9px] bg-softbg text-[14px]">
          {section.icon ?? "🎁"}
        </span>
        <span className="label-upper !text-ink">{section.title ?? "Presentes"}</span>
        <span className="ml-auto rounded-full bg-softbg px-2 py-0.5 font-label text-[10px] font-extrabold text-brand">
          {escolhidos > 0 ? `${escolhidos}/${section.gifts.length}` : section.gifts.length}
        </span>
        <span aria-hidden className="text-inkmuted">{aberta ? "▾" : "▸"}</span>
      </button>
      {aberta && (
        <div className="grid grid-cols-2 gap-2">
          {section.gifts.map((g) => (
            <GiftTile
              key={g.id}
              gift={g}
              quantity={quantities[g.id] ?? 0}
              saving={isSaving(g.id)}
              onToggle={() => onToggle(g)}
              onChangeQuantity={(next) => onChangeQuantity(g, next)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 3: Criar busca e chips**

Crie `components/guest/gifts/gift-filters.tsx`:

```tsx
"use client";

export type CategoryChip = { id: string; title: string; icon: string | null };

export function GiftFilters({
  query,
  onQueryChange,
  categories,
  activeCategoryId,
  onCategoryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  categories: CategoryChip[];
  activeCategoryId: string | null;
  onCategoryChange: (id: string | null) => void;
}) {
  return (
    <div className="mt-4">
      <div className="flex items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-white px-3 py-2.5 focus-within:border-brand">
        <span aria-hidden className="text-inkmuted">🔍</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar presente"
          aria-label="Buscar presente pelo nome"
          className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-inkmuted/70"
        />
      </div>
      {categories.length > 0 && (
        <div className="-mx-5 mt-2.5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ id: "", title: "Todos", icon: null }, ...categories].map((c) => {
            const id = c.id === "" ? null : c.id;
            const ativo = activeCategoryId === id;
            return (
              <button
                key={c.id || "todos"}
                type="button"
                aria-pressed={ativo}
                onClick={() => onCategoryChange(id)}
                className={`shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-3 py-1.5 font-label text-[11px] font-extrabold transition-colors ${
                  ativo ? "border-brand bg-brand text-white" : "border-line bg-white text-inkmuted"
                }`}
              >
                {c.icon ? `${c.icon} ` : ""}
                {c.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Criar a barra fixa**

Crie `components/guest/gifts/selection-bar.tsx`:

```tsx
"use client";

export function SelectionBar({ count, onConclude }: { count: number; onConclude: () => void }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto -mx-5 border-t border-line bg-white px-5 py-3">
      <div className="shell flex items-center gap-3">
        <div>
          <b className="block text-[12.5px] font-extrabold text-ink">
            {count === 0
              ? "Nenhum presente escolhido"
              : `${count} presente${count > 1 ? "s" : ""} escolhido${count > 1 ? "s" : ""}`}
          </b>
          <span className="text-[11px] text-inkmuted">Salvo automaticamente</span>
        </div>
        <button
          type="button"
          onClick={onConclude}
          className="ml-auto rounded-[11px] bg-brand px-4 py-2.5 font-label text-[12px] font-extrabold text-white"
        >
          Concluir
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Conferir tipagem e lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add components/guest/gifts/
git commit -m "feat: componentes da nova lista de presentes"
```

---

### Task 9: Navegador de presentes e reescrita da tela

**Files:**
- Create: `components/guest/gifts/gift-browser.tsx`
- Modify: `app/presentes/page.tsx` (reescrever)
- Delete: `components/guest/gift-grid.tsx`

**Interfaces:**
- Consumes: hook da Task 7, componentes da Task 8, `filterGiftSections` da Task 3, `getGiftSections` da Task 6.
- Produces: `<GiftBrowser sections isPreview concludeHref />`.

- [ ] **Step 1: Criar o navegador**

Crie `components/guest/gifts/gift-browser.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { filterGiftSections } from "@/lib/gift-search";
import type { GiftSection } from "@/lib/gift-types";
import { GiftFilters, type CategoryChip } from "./gift-filters";
import { GiftSectionBlock } from "./gift-section";
import { SelectionBar } from "./selection-bar";
import { useGiftSelection } from "./use-gift-selection";

export function GiftBrowser({
  sections,
  isPreview,
  concludeHref,
}: {
  sections: GiftSection[];
  isPreview: boolean;
  concludeHref: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const { quantities, isSaving, toast, apply, selectedCount } = useGiftSelection({
    sections,
    isPreview,
  });

  const categories: CategoryChip[] = useMemo(
    () =>
      sections
        .filter((s): s is GiftSection & { id: string } => Boolean(s.id))
        .map((s) => ({ id: s.id, title: s.title ?? "Presentes", icon: s.icon })),
    [sections]
  );

  const visiveis = useMemo(
    () => filterGiftSections(sections, { query, categoryId }),
    [sections, query, categoryId]
  );

  return (
    <div className="flex flex-1 flex-col">
      <GiftFilters
        query={query}
        onQueryChange={setQuery}
        categories={categories}
        activeCategoryId={categoryId}
        onCategoryChange={setCategoryId}
      />

      {visiveis.length === 0 ? (
        <p className="mt-10 px-1 text-center text-sm text-inkmuted">
          Nenhum presente encontrado com esse nome.
        </p>
      ) : (
        visiveis.map((section) => (
          <GiftSectionBlock
            key={section.id ?? "sem-categoria"}
            section={section}
            quantities={quantities}
            isSaving={isSaving}
            onToggle={(g) => apply(g, (quantities[g.id] ?? 0) > 0 ? 0 : 1)}
            onChangeQuantity={(g, next) => apply(g, next)}
          />
        ))
      )}

      {toast && (
        <div className="pointer-events-none sticky bottom-24 z-20 flex justify-center px-5">
          <div className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      <div className="pb-4" />
      <SelectionBar count={selectedCount} onConclude={() => router.push(concludeHref)} />
    </div>
  );
}
```

- [ ] **Step 2: Reescrever a tela**

Substitua todo o conteúdo de `app/presentes/page.tsx`. O parâmetro `fluxo` deixa de existir; `de` continua definindo o retorno.

```tsx
import Link from "next/link";
import { GiftBrowser } from "@/components/guest/gifts/gift-browser";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getGiftSections, requireInvite } from "@/lib/guest-data";

export default async function PresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { invite, isPreview } = await requireInvite("presentes");
  const sp = await searchParams;
  const daConfirmacao = sp.de === "confirmacao";
  const backHref = daConfirmacao ? "/confirmacao" : "/convite";
  const concludeHref = daConfirmacao ? "/presentes/resumo?de=confirmacao" : "/presentes/resumo";
  const sections = await getGiftSections(invite.id);

  return (
    <main className="shell flex flex-1 flex-col px-5 pt-14">
      <PreviewBanner />
      <div className="px-1">
        <Link href={backHref} className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Toque para escolher. Dá para mudar de ideia quando quiser.
        </p>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-app border-[1.5px] border-line bg-white px-4 py-3">
          <span className="text-[12.5px] font-bold leading-snug text-inkmuted">
            Preferência de cores dos noivos
          </span>
          <span className="flex shrink-0 items-center gap-2" role="img" aria-label="Preto, cinza inox e marrom">
            <span title="Preto" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #3b3735, #181513)" }} />
            <span title="Cinza inox" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #c9cbcd, #8d9094)" }} />
            <span title="Marrom" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #a8743c, #7a4a20)" }} />
          </span>
        </div>
      </div>
      {sections.length > 0 ? (
        <GiftBrowser sections={sections} isPreview={isPreview} concludeHref={concludeHref} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto.
          </p>
          <Link href={backHref} className="btn-ghost">← Voltar</Link>
        </div>
      )}
    </main>
  );
}
```

> O bloco de PIX entra aqui na Task 14, logo abaixo do parágrafo de instrução.

- [ ] **Step 3: Apagar o componente antigo e conferir que ninguém o usa**

```bash
git rm components/guest/gift-grid.tsx
grep -rn "gift-grid\|GiftGrid\|fluxo=1\|fluxo:" app components lib
```

Expected: nenhum resultado. Se `fluxo=1` aparecer em `app/actions.ts` (o redirect de `saveAttendance`), deixe como está — a Task 11 corrige.

- [ ] **Step 4: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: tudo verde.

- [ ] **Step 5: Conferir na tela**

Rode `npm run dev`, abra um link real `/c/<slug>` (pegue um em `/admin/convidados`) e vá para `/presentes`. Confirme, nesta ordem:
1. Ao tocar em "Escolher", o botão vira spinner por cerca de 1 segundo e depois "✓ Escolhido".
2. Recarregar a página mantém o item escolhido.
3. Digitar "chal" na busca deixa só a chaleira.
4. O chip "Banheiro" mostra só aquela seção.
5. Recolher uma seção esconde os tiles e mantém o contador.
6. A barra de baixo acompanha o total e "Concluir" navega (a tela de destino ainda não existe — erro 404 aqui é esperado até a Task 10).

- [ ] **Step 6: Commit**

```bash
git add -A app/presentes components/guest
git commit -m "feat: lista de presentes em grade com busca, categorias e feedback de salvamento"
```

---

### Task 10: Tela de resumo dos presentes

**Files:**
- Create: `app/presentes/resumo/page.tsx`
- Create: `components/guest/gifts/remove-gift-button.tsx`

**Interfaces:**
- Consumes: `getSelectedGifts` da Task 6; `setGift` de `app/actions.ts`.
- Produces: rota `/presentes/resumo` (aceita `?de=confirmacao`).

- [ ] **Step 1: Criar o botão de remover**

Crie `components/guest/gifts/remove-gift-button.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setGift } from "@/app/actions";

export function RemoveGiftButton({ giftId, giftName }: { giftId: string; giftName: string }) {
  const router = useRouter();
  const [removendo, setRemovendo] = useState(false);

  return (
    <button
      type="button"
      disabled={removendo}
      aria-label={`Remover ${giftName} da sua lista`}
      onClick={() => {
        setRemovendo(true);
        void (async () => {
          await Promise.all([setGift(giftId, 0), new Promise((r) => setTimeout(r, 1000))]);
          router.refresh();
          setRemovendo(false);
        })();
      }}
      className="ml-auto font-label text-[10.5px] font-extrabold text-red-700 disabled:opacity-40"
    >
      {removendo ? "Removendo…" : "Remover"}
    </button>
  );
}
```

- [ ] **Step 2: Criar a tela**

Crie `app/presentes/resumo/page.tsx`:

```tsx
import Link from "next/link";
import { RemoveGiftButton } from "@/components/guest/gifts/remove-gift-button";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getSelectedGifts, requireInvite } from "@/lib/guest-data";

export default async function ResumoPresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { invite, isPreview } = await requireInvite("presentes");
  const sp = await searchParams;
  const daConfirmacao = sp.de === "confirmacao";
  const voltarHref = daConfirmacao ? "/presentes?de=confirmacao" : "/presentes";
  const prontoHref = daConfirmacao ? "/confirmacao" : "/convite";
  const escolhidos = isPreview ? [] : await getSelectedGifts(invite.id);

  return (
    <>
      <PreviewBanner />
      <main className="shell flex flex-1 flex-col px-6 pb-8 pt-12">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-brandsoft bg-softbg text-2xl">
            🎁
          </div>
          <h1 className="mt-4 font-display text-[26px] font-semibold leading-tight text-ink">
            Seus presentes
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-inkmuted">
            {escolhidos.length > 0
              ? "Tudo já está salvo. Confira e, se quiser, tire algum da lista."
              : "Você ainda não escolheu nenhum presente."}
          </p>
        </div>

        {escolhidos.length > 0 && (
          <ul className="mt-5 overflow-hidden rounded-app border-[1.5px] border-line">
            {escolhidos.map((g) => (
              <li key={g.id} className="flex items-center gap-2.5 border-t border-line px-3.5 py-3 first:border-t-0">
                <span className="text-[13px] font-bold text-ink">{g.name}</span>
                {g.quantity > 1 && (
                  <span className="rounded-full bg-softbg px-2 py-0.5 font-label text-[10px] font-extrabold text-brand">
                    {g.quantity} un
                  </span>
                )}
                <RemoveGiftButton giftId={g.id} giftName={g.name} />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Link href={voltarHref} className="btn-ghost">
            {escolhidos.length > 0 ? "← Voltar e escolher mais" : "← Ver a lista de presentes"}
          </Link>
          <Link href={prontoHref} className="btn-primary">Está tudo certo</Link>
        </div>
      </main>
    </>
  );
}
```

> O rodapé "Não é você? Trocar de convite" entra aqui na Task 13, junto com o componente `SwitchInvite`.

- [ ] **Step 3: Verificar**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 4: Conferir na tela**

Com `npm run dev`: escolha dois presentes, toque em "Concluir", confirme que os dois aparecem, remova um (deve mostrar "Removendo…" por ~1s e sumir da lista), e toque em "Está tudo certo" — deve ir para `/convite`.

- [ ] **Step 5: Commit**

```bash
git add app/presentes/resumo components/guest/gifts/remove-gift-button.tsx
git commit -m "feat: tela de resumo dos presentes escolhidos"
```

---

# Etapa C — fluxo e home

### Task 11: Recusa não apaga presentes sem perguntar

**Files:**
- Modify: `app/actions.ts:10-30`
- Modify: `components/guest/attendance-list.tsx`
- Modify: `app/presenca/page.tsx`

**Interfaces:**
- Consumes: `getSelectedGifts` da Task 6.
- Produces: `saveAttendance(confirmedIds: string[], giftsOnDecline?: "manter" | "liberar"): Promise<void>` — sempre redireciona para `/confirmacao`.

- [ ] **Step 1: Atualizar a action**

Em `app/actions.ts`, substitua `saveAttendance` inteira por:

```ts
export type GiftsOnDecline = "manter" | "liberar";

export async function saveAttendance(
  confirmedIds: string[],
  giftsOnDecline: GiftsOnDecline = "manter"
): Promise<void> {
  const { invite, members, isPreview } = await requireInvite();
  const valid = new Set(members.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  if (isPreview) redirect("/confirmacao");
  const now = new Date().toISOString();
  const supabase = createAdminClient();
  for (const member of members) {
    const isConfirmed = confirmed.includes(member.id);
    const patch = isConfirmed
      ? { confirmed_at: now, declined_at: null }
      : { confirmed_at: null, declined_at: now };
    const { error } = await supabase.from("guests").update(patch).eq("id", member.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  // Recusa total só libera os presentes quando o convidado pediu para liberar.
  if (confirmed.length === 0 && giftsOnDecline === "liberar") {
    const { error } = await supabase.from("gift_selections").delete().eq("group_id", invite.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  redirect("/confirmacao");
}
```

- [ ] **Step 2: Passar a contagem de presentes para a lista de presença**

Em `app/presenca/page.tsx`, troque a função inteira por:

```tsx
import Link from "next/link";
import { AttendanceList, type Member } from "@/components/guest/attendance-list";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getSelectedGifts, requireInvite } from "@/lib/guest-data";

export default async function PresencaPage() {
  const { invite, members, isPreview } = await requireInvite();
  const list: Member[] = members.map((g) => ({
    id: g.id,
    name: g.name,
    confirmed: Boolean(g.confirmed_at),
  }));
  const giftCount = isPreview ? 0 : (await getSelectedGifts(invite.id)).length;

  return (
    <main className="shell flex flex-1 flex-col px-6 pb-7 pt-14">
      <PreviewBanner />
      <Link href="/convite" className="btn-back">← Voltar</Link>
      <h1 className="mt-5 font-display text-[29px] font-semibold leading-[1.12] text-ink">
        Quem vai
        <br />
        comparecer?
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-inkmuted">
        Este convite inclui as pessoas abaixo. Marque quem vai poder ir.
      </p>
      <AttendanceList members={list} giftCount={giftCount} />
    </main>
  );
}
```

- [ ] **Step 3: Acrescentar o painel de confirmação na lista**

Em `components/guest/attendance-list.tsx`, troque a assinatura e o bloco do botão. O componente ganha a prop `giftCount` e um estado `perguntando`:

```tsx
export function AttendanceList({ members, giftCount }: { members: Member[]; giftCount: number }) {
  const [selected, setSelected] = useState<string[]>(
    members.filter((m) => m.confirmed).map((m) => m.id)
  );
  const [pending, startTransition] = useTransition();
  const [perguntando, setPerguntando] = useState(false);
```

Logo antes do `return`, acrescente:

```tsx
  const salvar = (giftsOnDecline: "manter" | "liberar") =>
    startTransition(() => saveAttendance(selected, giftsOnDecline));

  const aoEnviar = () => {
    // Recusar com presentes já escolhidos é a única situação em que algo seria apagado.
    if (count === 0 && giftCount > 0) setPerguntando(true);
    else salvar("manter");
  };
```

Substitua o `<div className="mt-auto pt-6">` e o botão dentro dele por:

```tsx
      <div className="mt-auto pt-6">
        {perguntando ? (
          <div className="rounded-app border-[1.5px] border-line bg-white p-4">
            <p className="text-[13.5px] font-bold text-ink">
              {giftCount === 1
                ? "Vocês escolheram 1 presente."
                : `Vocês escolheram ${giftCount} presentes.`}
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">
              Mesmo não podendo ir, vocês podem presentear. O que prefere fazer?
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={pending}
                onClick={() => salvar("manter")}
                className="btn-primary"
              >
                {pending ? "Salvando…" : "Manter os presentes"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => salvar("liberar")}
                className="btn-ghost"
              >
                Liberar para outros convidados
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setPerguntando(false)}
                className="btn-back self-center"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={pending} onClick={aoEnviar} className="btn-primary">
            {pending ? "Salvando…" : count > 0 ? "Confirmar presença" : "Não poderemos ir"}
          </button>
        )}
      </div>
```

Note que o rótulo de confirmação mudou de "Escolher presentes →" para "Confirmar presença": a lista de presentes saiu do caminho obrigatório.

Ajuste também o texto de apoio, que ainda fala em "continuar" (linha 21 do arquivo):

```tsx
  const hint =
    count > 0
      ? `${count} de ${members.length} confirmado${count > 1 ? "s" : ""}`
      : "Se ninguém puder ir, toque no botão abaixo para registrar sua resposta.";
```

- [ ] **Step 4: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: tudo verde.

- [ ] **Step 5: Conferir os três caminhos na tela**

1. Confirmar com alguém marcado → vai direto para `/confirmacao`, sem passar pela lista.
2. Recusar **sem** presentes escolhidos → salva direto, sem perguntar.
3. Recusar **com** presentes escolhidos → aparece o painel; "Manter os presentes" preserva as seleções (confira em `/presentes/resumo`); "Liberar" as remove.

- [ ] **Step 6: Commit**

```bash
git add app/actions.ts app/presenca/page.tsx components/guest/attendance-list.tsx
git commit -m "feat: recusar convite pergunta antes de liberar os presentes"
```

---

### Task 12: Tela de confirmação corrigida

**Files:**
- Modify: `app/confirmacao/page.tsx`

**Interfaces:**
- Consumes: `getSelectedGifts` da Task 6.
- Produces: nada novo — a tela deixa de deslogar e passa a mostrar presentes para quem recusou.

- [ ] **Step 1: Reescrever a tela**

Substitua o conteúdo inteiro de `app/confirmacao/page.tsx`:

```tsx
import { redirect } from "next/navigation";
import Link from "next/link";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { formatDayMonth } from "@/lib/format";
import { getSelectedGifts, getSettings, requireInvite } from "@/lib/guest-data";

export default async function ConfirmacaoPage() {
  const { invite, members, isPreview } = await requireInvite();
  const displayGroup = isPreview
    ? members.map((g) => ({ ...g, confirmed_at: g.confirmed_at ?? new Date().toISOString() }))
    : members;
  const anyAnswer = displayGroup.some((g) => g.confirmed_at || g.declined_at);
  if (!anyAnswer) redirect("/presenca");

  const confirmed = displayGroup.filter((g) => g.confirmed_at);
  const anyConfirmed = confirmed.length > 0;
  const settings = await getSettings();
  const eventDay = settings?.event_date ? formatDayMonth(settings.event_date) : null;
  const chosen = isPreview ? [] : await getSelectedGifts(invite.id);

  return (
    <>
      <PreviewBanner />
      <main className="shell flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">
        <div className="flex h-[84px] w-[84px] items-center justify-center rounded-full border-[1.5px] border-brandsoft bg-softbg text-brand">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </div>
        <h1 className="mt-6 font-display text-[30px] font-semibold leading-[1.1] text-ink">
          {anyConfirmed ? "Presença confirmada" : "Resposta enviada"}
        </h1>
        <p className="mt-2.5 max-w-[280px] text-sm leading-[1.55] text-inkmuted">
          {anyConfirmed
            ? `Tudo certo, já anotamos aqui.${eventDay ? ` Nos vemos no dia ${eventDay}.` : ""}`
            : "Obrigado por avisar que não vão poder ir — vamos sentir a falta de vocês."}
        </p>

        <div className="mt-6 w-full rounded-app bg-softbg p-[18px] text-left">
          {anyConfirmed && (
            <div className="py-1.5">
              <div className="text-[13px] text-inkmuted">Presença confirmada de</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {confirmed.map((g) => (
                  <span key={g.id} className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand">
                    {g.name}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className={anyConfirmed ? "mt-2 border-t border-line py-1.5 pt-3" : "py-1.5"}>
            <div className="text-[13px] text-inkmuted">Presentes escolhidos</div>
            {chosen.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {chosen.map((s) => (
                  <span key={s.id} className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand">
                    {s.name}
                    {s.quantity > 1 ? ` ×${s.quantity}` : ""}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[13px] text-inkmuted">Nenhum por enquanto.</div>
            )}
            <Link
              href="/presentes?de=confirmacao"
              className="mt-2.5 inline-block text-[13px] font-bold text-brand"
            >
              {chosen.length > 0 ? "Ver ou editar presentes →" : "Escolher presentes →"}
            </Link>
          </div>
        </div>

        <div className="mt-7 w-full">
          <Link href="/convite" className="btn-primary">Voltar para o início</Link>
        </div>
      </main>
    </>
  );
}
```

Três mudanças de comportamento: o bloco de presentes aparece também para quem recusou (antes estava dentro de `anyConfirmed`); a frase "Nenhum — sua presença já é o presente" foi trocada por "Nenhum por enquanto."; e o botão final agora é um `Link` para `/convite`, sem chamar `logout`.

- [ ] **Step 2: Conferir que `logout` não ficou órfão**

```bash
grep -rn "logout" app components
```

Expected: `logout` continua definido em `app/actions.ts` e será usado pelo `SwitchInvite` da Task 13. Se nesta etapa ele ficar sem uso, tudo bem — não remova.

- [ ] **Step 3: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: tudo verde.

- [ ] **Step 4: Conferir na tela**

Confirme presença, veja a tela, toque em "Voltar para o início": deve abrir `/convite` **com a sessão ainda ativa** (o nome do convite continua no topo). Depois recuse com um presente escolhido e confirme que o presente aparece na confirmação.

- [ ] **Step 5: Commit**

```bash
git add app/confirmacao/page.tsx
git commit -m "fix: confirmação volta para a home sem deslogar e mostra presentes de quem recusou"
```

---

### Task 13: Home como centro — trocar convite e prévia de presentes

**Files:**
- Create: `components/guest/switch-invite.tsx`
- Create: `components/guest/gift-preview.tsx`
- Modify: `app/convite/page.tsx`
- Modify: `app/presentes/resumo/page.tsx` (rodapé de trocar convite)

**Interfaces:**
- Consumes: `logout` de `app/actions.ts`; `getGiftPreview` da Task 6.
- Produces: `<SwitchInvite variant="chip" | "link" />` e `<GiftPreview chosen sample total />`.

- [ ] **Step 1: Criar o botão de trocar convite**

Crie `components/guest/switch-invite.tsx`. O passo de confirmação existe porque um toque acidental derrubaria a sessão.

```tsx
"use client";

import { useState } from "react";
import { logout } from "@/app/actions";

export function SwitchInvite({ variant = "chip" }: { variant?: "chip" | "link" }) {
  const [confirmando, setConfirmando] = useState(false);

  if (confirmando) {
    return (
      <div className="rounded-app border-[1.5px] border-line bg-white p-3.5 text-left">
        <p className="text-[13px] font-bold text-ink">Sair deste convite?</p>
        <p className="mt-1 text-[12px] leading-relaxed text-inkmuted">
          Suas respostas e presentes ficam guardados. Você volta para a busca por nome.
        </p>
        <div className="mt-3 flex gap-2">
          <form action={logout} className="flex-1">
            <button type="submit" className="w-full rounded-app bg-brand px-3 py-2.5 font-label text-[12px] font-extrabold text-white">
              Buscar outro convite
            </button>
          </form>
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            className="rounded-app border-[1.5px] border-line px-3 py-2.5 font-label text-[12px] font-extrabold text-inkmuted"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  if (variant === "link") {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="font-label text-[11px] font-bold text-inkmuted underline underline-offset-2"
      >
        Não é você? Trocar de convite
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirmando(true)}
      className="flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-line px-3 py-1.5 font-label text-[10.5px] font-extrabold text-inkmuted"
    >
      ⇄ Trocar
    </button>
  );
}
```

- [ ] **Step 2: Criar a prévia de presentes**

Crie `components/guest/gift-preview.tsx`. É Server Component: os tiles aqui são estáticos e só levam para a lista.

```tsx
import Link from "next/link";
import type { GiftView } from "@/lib/gift-types";

function MiniTile({ gift, escolhido }: { gift: GiftView; escolhido: boolean }) {
  return (
    <div
      className={`flex h-16 flex-col justify-between rounded-[12px] border-2 p-2 ${
        escolhido ? "border-brand bg-softbg/60" : "border-line bg-white"
      }`}
    >
      <span
        className={`flex flex-1 items-center text-[11.5px] leading-[1.2] ${
          escolhido ? "font-extrabold text-brand" : "font-semibold text-ink"
        }`}
      >
        <span className="line-clamp-2">{gift.name}</span>
      </span>
      {escolhido && (
        <span className="font-label text-[9.5px] font-extrabold text-brand">
          {gift.myQuantity > 1 ? `✓ ${gift.myQuantity} unidades` : "✓ Escolhido"}
        </span>
      )}
    </div>
  );
}

export function GiftPreview({
  chosen,
  sample,
  total,
}: {
  chosen: GiftView[];
  sample: GiftView[];
  total: number;
}) {
  if (total === 0) return null;
  const mostrando = chosen.length > 0 ? chosen : sample;
  const temEscolha = chosen.length > 0;

  return (
    <section className="mt-6">
      <div className="flex items-baseline gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">
          {temEscolha ? "Seus presentes" : "Lista de presentes"}
        </h3>
        <Link href="/presentes" className="ml-auto font-label text-[11px] font-extrabold text-brand">
          Ver todos →
        </Link>
      </div>
      {!temEscolha && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">
          São {total} sugestões para a casa nova. Escolha quantas quiser — ou nenhuma.
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {mostrando.map((g) => (
          <MiniTile key={g.id} gift={g} escolhido={temEscolha} />
        ))}
      </div>
      <Link href="/presentes" className="btn-ghost mt-2.5">
        {temEscolha ? "Escolher mais presentes" : "Ver lista de presentes"}
      </Link>
    </section>
  );
}
```

- [ ] **Step 3: Remontar a home**

Em `app/convite/page.tsx`: acrescente os imports, busque a prévia e mude o cabeçalho e o corpo.

Imports novos no topo:

```tsx
import { GiftPreview } from "@/components/guest/gift-preview";
import { SwitchInvite } from "@/components/guest/switch-invite";
import { getGiftPreview, getSettings, requireInvite, siteText } from "@/lib/guest-data";
```

Depois de `const settings = await getSettings();`:

```tsx
  const giftPreview = await getGiftPreview(invite.id);
```

Troque o bloco do cabeçalho (linhas 18-21) por:

```tsx
      <div className="shell flex items-start gap-3 px-6 pt-14">
        <div className="min-w-0">
          <div className="text-[13px] text-inkmuted">Olá,</div>
          <h1 className="font-display text-[28px] font-semibold leading-[1.1] text-ink">{invite.name}</h1>
        </div>
        <div className="ml-auto pt-1">
          <SwitchInvite />
        </div>
      </div>
```

Depois do bloco do `InfoCard` e **antes** do bloco do `message`, insira:

```tsx
      <div className="shell px-6">
        <GiftPreview {...giftPreview} />
      </div>
```

No `FixedCta`, deixe só o botão de presença — o de presentes agora vive na seção nova:

```tsx
      <FixedCta>
        <Link href="/presenca" className="btn-primary">
          {answered ? "Rever minha resposta" : "Confirmar presença"}
        </Link>
      </FixedCta>
```

> O card de PIX entra logo abaixo do `GiftPreview` na Task 15.

- [ ] **Step 4: Acrescentar o rodapé no resumo dos presentes**

Em `app/presentes/resumo/page.tsx`, importe `SwitchInvite` e insira logo depois do bloco dos dois botões, antes de fechar o `<main>`:

```tsx
        <div className="mt-auto pt-8 text-center">
          <SwitchInvite variant="link" />
        </div>
```

- [ ] **Step 5: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: tudo verde.

- [ ] **Step 6: Conferir na tela**

1. Com um convite sem presentes escolhidos, a home mostra 4 sugestões e "Ver todos →".
2. Escolha dois presentes e volte: a seção passa a mostrar os dois com "✓ Escolhido".
3. Toque em "Trocar" no topo: aparece a confirmação; "Cancelar" fecha; "Buscar outro convite" leva para `/` com a busca por nome.
4. No celular (ou DevTools em 390px), confirme que o botão "Trocar" não empurra o nome do convite para fora nem quebra o layout com nome longo.
5. Em `/presentes/resumo`, o rodapé "Não é você? Trocar de convite" abre a mesma confirmação.

- [ ] **Step 7: Commit**

```bash
git add app/convite/page.tsx app/presentes/resumo/page.tsx components/guest/switch-invite.tsx components/guest/gift-preview.tsx
git commit -m "feat: home com prévia de presentes e troca de convite"
```

---

# Etapa D — mapa e PIX

### Task 14: Mapa no ponto certo

**Files:**
- Create: `lib/maps-resolve.ts`
- Modify: `app/admin/actions.ts` (`saveEventSettings`)
- Modify: `components/admin/event-settings-form.tsx`
- Modify: `components/guest/info-card.tsx`

**Interfaces:**
- Consumes: `parseMapsCoords` da Task 5; colunas `maps_lat`/`maps_lng` da Task 1.
- Produces: `resolveMapsCoords(url: string): Promise<Coords | null>`; `SettingsState` ganha o campo opcional `warning`.

- [ ] **Step 1: Criar o resolvedor**

Crie `lib/maps-resolve.ts`:

```ts
import "server-only";
import { parseMapsCoords, type Coords } from "./maps";

const TIMEOUT_MS = 5000;

/** Link curto (maps.app.goo.gl) não carrega coordenada: é preciso seguir o
 *  redirecionamento e ler a URL final — ou, em último caso, o próprio HTML. */
export async function resolveMapsCoords(url: string): Promise<Coords | null> {
  const direto = parseMapsCoords(url);
  if (direto) return direto;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (compatible; ChaDeCasaNova/1.0)" },
    });
    const daUrlFinal = parseMapsCoords(res.url);
    if (daUrlFinal) return daUrlFinal;
    return parseMapsCoords(await res.text());
  } catch {
    // Rede fora, timeout ou resposta estranha: o site cai no embed por endereço.
    return null;
  }
}
```

- [ ] **Step 2: Resolver ao salvar no admin**

Em `app/admin/actions.ts`, acrescente o import:

```ts
import { resolveMapsCoords } from "@/lib/maps-resolve";
```

Amplie o tipo de estado (logo acima de `saveEventSettings`):

```ts
export type SettingsState = { error: string | null; ok: boolean; warning?: string };
```

E substitua `saveEventSettings` por:

```ts
export async function saveEventSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim() || null;
  const mapsUrl = val("mapsUrl");
  const coords = mapsUrl ? await resolveMapsCoords(mapsUrl) : null;
  const { error } = await createAdminClient()
    .from("settings")
    .update({
      event_date: val("eventDate"),
      event_time: val("eventTime"),
      address: val("address"),
      maps_url: mapsUrl,
      maps_lat: coords?.lat ?? null,
      maps_lng: coords?.lng ?? null,
      rsvp_deadline: val("rsvpDeadline"),
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  if (mapsUrl && !coords) {
    return {
      error: null,
      ok: true,
      warning: "Salvamos o link, mas não localizamos o ponto no mapa. O site vai mostrar o endereço.",
    };
  }
  return { error: null, ok: true };
}
```

- [ ] **Step 3: Mostrar o aviso no formulário**

Em `components/admin/event-settings-form.tsx`, troque o componente `Feedback` por:

```tsx
function Feedback({ state }: { state: SettingsState }) {
  if (state.error) return <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>;
  if (state.warning) return <p role="status" className="text-sm font-semibold text-amber-700">{state.warning}</p>;
  if (state.ok) return <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>;
  return null;
}
```

- [ ] **Step 4: Usar as coordenadas no site**

Em `components/guest/info-card.tsx`, dentro do `if (settings.address)`, substitua o bloco do mapa:

```tsx
  if (settings.address) {
    const q = encodeURIComponent(settings.address);
    const temCoords = settings.maps_lat != null && settings.maps_lng != null;
    // Com coordenada o embed mostra o ponto exato; sem ela, cai na busca pelo endereço.
    const embedSrc = temCoords
      ? `https://www.google.com/maps?q=${settings.maps_lat},${settings.maps_lng}&z=17&output=embed`
      : `https://www.google.com/maps?q=${q}&output=embed`;
    const abrirHref =
      settings.maps_url ||
      (temCoords
        ? `https://www.google.com/maps/search/?api=1&query=${settings.maps_lat},${settings.maps_lng}`
        : `https://www.google.com/maps/search/?api=1&query=${q}`);
    rows.push(
      <Row key="where" icon={icons.pin} title="Onde">
        {settings.address}
        <div className="relative mt-3.5 h-[150px] overflow-hidden rounded-xl border border-line bg-softbg">
          <iframe
            title="Mapa do local"
            src={embedSrc}
            loading="lazy"
            className="pointer-events-none h-full w-full border-0"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <a
            href={abrirHref}
            target="_blank"
            rel="noreferrer"
            aria-label="Abrir o local no Google Maps"
            className="absolute inset-0 flex items-end justify-end p-2"
          >
            <span className="rounded-[9px] bg-white px-3 py-1.5 text-[11px] font-bold text-brand shadow-[0_2px_8px_rgba(45,45,70,0.12)]">
              Abrir no mapa →
            </span>
          </a>
        </div>
      </Row>
    );
  }
```

O `pointer-events-none` no iframe é o que faz o quadro inteiro abrir o link cadastrado em vez do mapa navegável interno.

- [ ] **Step 4b: Preencher as coordenadas do evento atual**

As colunas nascem vazias e só são preenchidas ao salvar. Abra `/admin/evento`, confirme que o campo "Link do Maps" tem o link curto e toque em "Salvar evento". Depois verifique com MCP `execute_sql`:

```sql
select maps_url, maps_lat, maps_lng from public.settings where id = 1;
```

Esperado: `maps_lat` ≈ -19.81 e `maps_lng` ≈ -44.01. Se vierem nulas, o aviso âmbar deve ter aparecido no admin — nesse caso cole a URL longa do Maps (a que tem `@lat,lng`) no campo e salve de novo.

- [ ] **Step 5: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: tudo verde.

- [ ] **Step 6: Conferir na tela**

Na home, o mapa deve mostrar o ponto do endereço (não uma região). Tocar em qualquer lugar do quadro deve abrir **o link cadastrado no admin** — o mesmo `maps.app.goo.gl/...`, não uma busca por texto.

- [ ] **Step 7: Commit**

```bash
git add lib/maps-resolve.ts app/admin/actions.ts components/admin/event-settings-form.tsx components/guest/info-card.tsx
git commit -m "fix: mapa usa as coordenadas do link cadastrado e abre esse link"
```

---

### Task 15: PIX — admin, QR Code e blocos no site

**Files:**
- Create: `components/ui/copy-button.tsx`
- Create: `lib/pix-qr.ts`
- Create: `components/guest/pix-card.tsx`
- Create: `components/admin/pix-settings-form.tsx`
- Modify: `app/admin/actions.ts` (`savePixSettings`, `pix_message` em `saveSiteTexts`)
- Modify: `app/admin/(painel)/evento/page.tsx`
- Modify: `components/admin/event-settings-form.tsx` (campo da mensagem)
- Modify: `app/presentes/page.tsx` e `app/convite/page.tsx` (inserção dos blocos)
- Modify: `package.json` (dependência `qrcode`)

**Interfaces:**
- Consumes: `buildPixPayload` da Task 4; colunas de PIX da Task 1.
- Produces:
  - `savePixSettings(prev: SettingsState, formData: FormData): Promise<SettingsState>`
  - `renderPixQrSvg(payload: string): Promise<string | null>`
  - `<PixCard settings variant="completo" | "resumido" />`
  - `<CopyButton value label copiedLabel className />`

- [ ] **Step 1: Instalar a dependência do QR**

```bash
npm install qrcode
npm install -D @types/qrcode
```

- [ ] **Step 2: Criar o gerador de SVG**

Crie `lib/pix-qr.ts`:

```ts
import "server-only";
import QRCode from "qrcode";

/** SVG embutido: nada de imagem externa, o convidado pode estar sem rede boa. */
export async function renderPixQrSvg(payload: string): Promise<string | null> {
  try {
    return await QRCode.toString(payload, {
      type: "svg",
      margin: 1,
      width: 200,
      errorCorrectionLevel: "M",
      color: { dark: "#20222a", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}
```

- [ ] **Step 3: Criar o botão de copiar**

Crie `components/ui/copy-button.tsx`:

```tsx
"use client";

import { useState } from "react";

export function CopyButton({
  value,
  label = "Copiar",
  copiedLabel = "Copiado ✓",
  className = "",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}) {
  const [copiado, setCopiado] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        } catch {
          // Sem clipboard (contexto inseguro ou permissão negada): a chave
          // continua visível na tela para cópia manual.
          window.prompt("Copie a chave:", value);
        }
      }}
      className={className}
    >
      {copiado ? copiedLabel : label}
    </button>
  );
}
```

- [ ] **Step 4: Criar o bloco de PIX**

Crie `components/guest/pix-card.tsx`:

```tsx
import Link from "next/link";
import { CopyButton } from "@/components/ui/copy-button";
import type { SettingsRow } from "@/lib/guest-data";
import { siteText } from "@/lib/guest-data";
import { buildPixPayload } from "@/lib/pix";
import { renderPixQrSvg } from "@/lib/pix-qr";

const ROTULO_CHAVE: Record<string, string> = {
  cpf: "Chave (CPF)",
  cnpj: "Chave (CNPJ)",
  celular: "Chave (celular)",
  email: "Chave (e-mail)",
  aleatoria: "Chave aleatória",
};

const MENSAGEM_PADRAO =
  "Se preferir, você pode presentear com o valor que quiser via Pix. Qualquer quantia ajuda a montar a casa.";

export async function PixCard({
  settings,
  variant = "completo",
}: {
  settings: SettingsRow | null;
  variant?: "completo" | "resumido";
}) {
  const chave = settings?.pix_key?.trim();
  if (!settings || !chave) return null;

  const mensagem = siteText(settings, "pix_message") ?? MENSAGEM_PADRAO;
  const rotulo = ROTULO_CHAVE[settings.pix_key_type ?? ""] ?? "Chave Pix";

  if (variant === "resumido") {
    return (
      <section className="mt-6 rounded-app border-[1.5px] border-brandsoft bg-softbg/50 p-4">
        <h3 className="font-display text-[16px] font-semibold text-ink">Prefere ajudar com um valor?</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">{mensagem}</p>
        <Link href="/presentes" className="mt-2 inline-block font-label text-[11px] font-extrabold text-brand">
          Ver a chave Pix →
        </Link>
      </section>
    );
  }

  const payload = buildPixPayload({
    key: chave,
    name: settings.pix_owner_name ?? "",
    city: settings.pix_city ?? "",
  });
  const qrSvg = payload ? await renderPixQrSvg(payload) : null;

  return (
    <section className="mt-4 rounded-app border-[1.5px] border-brandsoft bg-softbg/50 p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-[16px] font-semibold text-ink">Prefere ajudar com um valor?</h2>
        <span className="rounded-full bg-brand px-2 py-0.5 font-label text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-white">
          Pix
        </span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-inkmuted">{mensagem}</p>

      <div className="mt-3 flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-line bg-white px-3 py-2.5">
        <div className="min-w-0">
          <span className="label-upper">{rotulo}</span>
          <span className="mt-0.5 block truncate text-[13px] font-bold text-ink">{chave}</span>
        </div>
        <CopyButton
          value={chave}
          className="ml-auto shrink-0 rounded-[8px] bg-brand px-3 py-2 font-label text-[10.5px] font-extrabold text-white"
        />
      </div>

      {qrSvg && (
        <div className="mt-3 flex items-center gap-3">
          <div
            className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-[9px] border border-line bg-white p-1 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div>
            <p className="text-[11.5px] leading-relaxed text-inkmuted">
              Ou escaneie o código com o app do seu banco, na opção Pix por QR Code.
            </p>
            <CopyButton
              value={payload!}
              label="Copiar código Pix"
              copiedLabel="Código copiado ✓"
              className="mt-1 font-label text-[11px] font-extrabold text-brand"
            />
          </div>
        </div>
      )}

      {settings.pix_owner_name && (
        <p className="mt-2.5 text-[11px] text-inkmuted">
          Recebedor: {settings.pix_owner_name}
          {settings.pix_city ? ` · ${settings.pix_city}` : ""}
        </p>
      )}
    </section>
  );
}
```

O QR só aparece quando nome e cidade existem — `buildPixPayload` devolve `null` sem eles, e a chave com botão copiar continua funcionando sozinha.

- [ ] **Step 5: Criar a action de PIX**

Em `app/admin/actions.ts`, acrescente ao fim:

```ts
const TIPOS_DE_CHAVE = ["cpf", "cnpj", "celular", "email", "aleatoria"];

export async function savePixSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim();
  const pixKey = val("pixKey");
  const pixKeyType = val("pixKeyType");
  const ownerName = val("pixOwnerName");
  const city = val("pixCity");

  if (pixKey && (!ownerName || !city)) {
    return {
      error: "Para gerar o QR Code, preencha também o nome do recebedor e a cidade.",
      ok: false,
    };
  }
  if (pixKeyType && !TIPOS_DE_CHAVE.includes(pixKeyType)) {
    return { error: "Tipo de chave inválido.", ok: false };
  }

  const { error } = await createAdminClient()
    .from("settings")
    .update({
      pix_key: pixKey || null,
      pix_key_type: pixKey ? pixKeyType || null : null,
      pix_owner_name: pixKey ? ownerName : null,
      pix_city: pixKey ? city : null,
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}
```

E em `saveSiteTexts`, acrescente a chave nova ao objeto `merged`:

```ts
    pix_message: val("pixMessage"),
```

- [ ] **Step 6: Criar o formulário de PIX no admin**

Crie `components/admin/pix-settings-form.tsx`:

```tsx
"use client";

import { useActionState } from "react";
import { savePixSettings, type SettingsState } from "@/app/admin/actions";

const initial: SettingsState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export type PixDefaults = { pixKey: string; pixKeyType: string; pixOwnerName: string; pixCity: string };

export function PixSettingsForm({ defaults }: { defaults: PixDefaults }) {
  const [state, action, pending] = useActionState(savePixSettings, initial);

  return (
    <form action={action} className="flex flex-col gap-4 border-t border-line pt-6">
      <h2 className="label-upper">Presente via Pix</h2>
      <p className="text-[12.5px] leading-relaxed text-inkmuted">
        Deixe a chave em branco para esconder o Pix do site. Nome e cidade são exigidos pelo
        padrão do QR Code.
      </p>
      <div>
        <label htmlFor="pixKey" className="label-upper">Chave Pix</label>
        <input id="pixKey" name="pixKey" defaultValue={defaults.pixKey} className={inputCls} />
      </div>
      <div>
        <label htmlFor="pixKeyType" className="label-upper">Tipo da chave</label>
        <select id="pixKeyType" name="pixKeyType" defaultValue={defaults.pixKeyType} className={inputCls}>
          <option value="">Não informar</option>
          <option value="celular">Celular</option>
          <option value="cpf">CPF</option>
          <option value="cnpj">CNPJ</option>
          <option value="email">E-mail</option>
          <option value="aleatoria">Aleatória</option>
        </select>
      </div>
      <div>
        <label htmlFor="pixOwnerName" className="label-upper">Nome do recebedor</label>
        <input id="pixOwnerName" name="pixOwnerName" defaultValue={defaults.pixOwnerName} className={inputCls} />
      </div>
      <div>
        <label htmlFor="pixCity" className="label-upper">Cidade do recebedor</label>
        <input id="pixCity" name="pixCity" defaultValue={defaults.pixCity} className={inputCls} />
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Salvando…" : "Salvar Pix"}
      </button>
    </form>
  );
}
```

- [ ] **Step 7: Ligar o formulário e a mensagem na página do admin**

Em `components/admin/event-settings-form.tsx`, acrescente `pixMessage: string` ao tipo `EventDefaults` e, no formulário de textos (logo depois do campo `giftGateMessage`), o campo:

```tsx
        <div>
          <label htmlFor="pixMessage" className="label-upper">Mensagem do Pix</label>
          <textarea
            id="pixMessage"
            name="pixMessage"
            defaultValue={defaults.pixMessage}
            rows={2}
            placeholder="Se preferir, você pode presentear com o valor que quiser via Pix."
            className={inputCls}
          />
        </div>
```

Em `app/admin/(painel)/evento/page.tsx`, acrescente `pixMessage: siteText(settings, "pix_message") ?? ""` ao objeto `defaults`, importe `PixSettingsForm` e monte-o logo depois de `<EventSettingsForm ... />`:

```tsx
      <PixSettingsForm
        defaults={{
          pixKey: settings?.pix_key ?? "",
          pixKeyType: settings?.pix_key_type ?? "",
          pixOwnerName: settings?.pix_owner_name ?? "",
          pixCity: settings?.pix_city ?? "",
        }}
      />
```

- [ ] **Step 8: Inserir os blocos no site**

Em `app/presentes/page.tsx`: importe `PixCard` e `getSettings`, busque `const settings = await getSettings();` e insira, logo depois do parágrafo "Toque para escolher…" e antes do card de cores:

```tsx
        <PixCard settings={settings} />
```

Em `app/convite/page.tsx`: importe `PixCard` e insira logo depois do bloco do `GiftPreview`:

```tsx
      <div className="shell px-6">
        <PixCard settings={settings} variant="resumido" />
      </div>
```

Em `app/presentes/resumo/page.tsx`: importe `PixCard` e `getSettings`, busque `const settings = await getSettings();` e insira o bloco completo logo antes dos dois botões, **só quando não houver presente escolhido** — quem já escolheu não precisa da oferta de novo:

```tsx
        {escolhidos.length === 0 && <PixCard settings={settings} />}
```

- [ ] **Step 9: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: tudo verde. Se o build reclamar do pacote `qrcode` no bundle do servidor, acrescente em `next.config.ts`:

```ts
  serverExternalPackages: ["qrcode"],
```

- [ ] **Step 10: Conferir ponta a ponta**

1. Em `/admin/evento`, tente salvar só a chave sem nome/cidade: deve recusar com a mensagem explicativa.
2. Preencha chave, tipo, nome e cidade e salve.
3. Em `/presentes`, o bloco aparece no topo com chave, botão copiar, QR e recebedor.
4. Escaneie o QR com o app do seu banco: deve abrir o Pix com o recebedor certo e **sem valor preenchido**.
5. "Copiar código Pix" copia o BR Code; cole no "Pix copia e cola" do banco e confirme que é aceito.
6. Na home, o card resumido aparece e leva para a lista.
7. Em `/presentes/resumo` sem nenhum presente escolhido, o bloco completo aparece.
8. Apague a chave no admin e confirme que todos os blocos somem do site.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "feat: presente via Pix com chave, QR Code e mensagem editável"
```

---

### Task 16: Ícone editável de categoria

**Files:**
- Modify: `app/admin/actions.ts` (`saveCategory`)
- Modify: `components/admin/category-manager.tsx`
- Modify: `app/admin/(painel)/presentes/page.tsx` (passar o ícone)

**Interfaces:**
- Consumes: coluna `icon` da Task 1.
- Produces: `saveCategory` passa a persistir `icon`; `CategoryManager` recebe `categories: { id: string; name: string; icon: string | null }[]`.

- [ ] **Step 1: Persistir o ícone na action**

Em `app/admin/actions.ts`, dentro de `saveCategory`, troque o corpo do `if (name)`:

```ts
  if (name) {
    const icon = String(formData.get("icon") ?? "").trim().slice(0, 4) || null;
    const supabase = createAdminClient();
    if (id) {
      await supabase.from("gift_categories").update({ name, icon }).eq("id", id);
    } else {
      const { data } = await supabase
        .from("gift_categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      const nextOrder = (data?.[0]?.sort_order ?? -1) + 1;
      await supabase.from("gift_categories").insert({ name, icon, sort_order: nextOrder });
    }
  }
```

- [ ] **Step 2: Mostrar e editar o ícone no gerenciador**

Em `components/admin/category-manager.tsx`:

1. Troque a assinatura para `{ categories }: { categories: { id: string; name: string; icon: string | null }[] }`.
2. No `<li>`, troque o `<span>` do nome por:

```tsx
            <span className="flex items-center gap-2">
              <span aria-hidden className="text-base">{c.icon ?? "🎁"}</span>
              <span className="text-sm font-bold text-ink">{c.name}</span>
            </span>
```

3. No formulário de renomear, acrescente o campo escondido e amplie o `onSubmit`:

```tsx
              <form
                action={saveCategory}
                onSubmit={(e) => {
                  const form = e.currentTarget;
                  const name = window.prompt("Novo nome da categoria:", c.name);
                  if (!name) { e.preventDefault(); return; }
                  const icon = window.prompt("Emoji da categoria (deixe vazio para nenhum):", c.icon ?? "");
                  (form.elements.namedItem("name") as HTMLInputElement).value = name;
                  (form.elements.namedItem("icon") as HTMLInputElement).value = icon ?? "";
                }}
              >
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="name" defaultValue={c.name} />
                <input type="hidden" name="icon" defaultValue={c.icon ?? ""} />
                <button type="submit" className="text-xs font-bold text-inkmuted">Renomear</button>
              </form>
```

4. No formulário de criar, acrescente antes do input de nome:

```tsx
        <input
          name="icon" placeholder="🎁" aria-label="Emoji da categoria" maxLength={4}
          className="w-14 rounded-app border-[1.5px] border-line px-2 py-2 text-center text-sm outline-none focus:border-brand"
        />
```

- [ ] **Step 3: Passar o ícone na página**

Em `app/admin/(painel)/presentes/page.tsx`, garanta que a consulta de categorias traz `icon` (se usar `select("id, name")`, troque para `select("id, name, icon")`). Rode `grep -n "gift_categories" app/admin/\(painel\)/presentes/page.tsx` para localizar.

- [ ] **Step 4: Verificar**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: tudo verde.

- [ ] **Step 5: Conferir na tela**

Em `/admin/presentes`, os seis ícones vindos da migration aparecem ao lado dos nomes. Renomeie uma categoria trocando o emoji e confirme que o cabeçalho de seção em `/presentes` mudou.

- [ ] **Step 6: Commit**

```bash
git add app/admin components/admin/category-manager.tsx
git commit -m "feat(admin): ícone editável por categoria"
```

---

### Task 17: Modo de visualização do admin com seleção simulada

**Files:**
- Modify: `components/guest/gifts/use-gift-selection.ts`

**Interfaces:**
- Consumes: hook da Task 7.
- Produces: nenhuma mudança de assinatura.

- [ ] **Step 1: Não descartar o estado local no preview**

O hook já evita o `router.refresh()` no preview. Falta impedir que o efeito de sincronização com o servidor desfaça a marcação simulada. Em `components/guest/gifts/use-gift-selection.ts`, troque o efeito de sincronização por:

```ts
  // No preview o servidor sempre devolve zero (nada é gravado): sincronizar
  // apagaria a marcação e faria a tela parecer quebrada para quem está avaliando.
  const serverSignature = JSON.stringify(quantitiesOf(sections));
  useEffect(() => {
    if (isPreview || inFlightRef.current > 0) return;
    setQuantities(JSON.parse(serverSignature) as Record<string, number>);
  }, [isPreview, serverSignature]);
```

- [ ] **Step 2: Verificar**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 3: Conferir na tela**

Entre no admin, use "Ver site", vá para a lista de presentes e escolha alguns itens: eles devem ficar marcados, com o spinner de 1 segundo, e o contador da barra deve subir. A faixa "Modo de visualização — nada será salvo" continua no topo.

- [ ] **Step 4: Commit**

```bash
git add components/guest/gifts/use-gift-selection.ts
git commit -m "fix: modo de visualização mantém a seleção simulada de presentes"
```

---

### Task 18: Fechamento — verificação completa e documentação

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: tudo.
- Produces: documentação atualizada.

- [ ] **Step 1: Rodar a verificação inteira**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
```

Expected: tudo verde, sem aviso novo no build.

- [ ] **Step 2: Passe manual pelo fluxo completo**

Com `npm run dev` e um link real `/c/<slug>`:

1. Home mostra nome do convite, botão Trocar, mapa no ponto certo, prévia de presentes e card de Pix.
2. "Confirmar presença" → marca alguém → salva → confirmação → "Voltar para o início" volta à home logada.
3. "Ver todos" → lista → busca, chips, seções recolhíveis, spinner de 1s, contador na barra.
4. "Concluir" → resumo → remover um item → "Está tudo certo" → home.
5. Recusar com presentes → painel de escolha → "Manter" preserva.
6. "Trocar" → confirmação → busca por nome → entrar em outro convite.
7. Tudo isso em 390px de largura, sem rolagem horizontal.

- [ ] **Step 3: Atualizar o CLAUDE.md**

Na seção de arquitetura, ajuste os pontos que mudaram:

- Em "Actions em dois arquivos": `saveAttendance` agora recebe `giftsOnDecline` e só apaga seleções quando o convidado pede para liberar; o fluxo termina sempre em `/confirmacao`.
- Acrescente um parágrafo curto: "**Presentes: dados puros, tela burra.** `lib/gift-types.ts` guarda `GiftView`/`GiftSection` (importáveis pelo cliente), `lib/gift-search.ts` filtra por nome e categoria, e `components/guest/gifts/` tem um componente por responsabilidade — o estado de seleção mora só em `use-gift-selection.ts`, que garante 1 segundo de feedback visível e um único `router.refresh()` ao fim das operações."
- Acrescente: "**PIX e mapa vivem em `settings`.** `pix_key`/`pix_key_type`/`pix_owner_name`/`pix_city` alimentam `lib/pix.ts` (BR Code estático, sem valor) e `maps_lat`/`maps_lng` são resolvidas por `lib/maps-resolve.ts` ao salvar o link no admin — o convidado nunca dispara essa resolução."

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: atualiza arquitetura após a revisão do fluxo do convidado"
```

---

## Ordem de publicação sugerida

Cada etapa pode ir para produção sozinha:

1. **Etapa A** (Tasks 1-5) — só banco e módulos puros; nada muda no site.
2. **Etapa B** (Tasks 6-10) — a lista nova. É a mudança mais visível; publique e observe.
3. **Etapa C** (Tasks 11-13) — fluxo e home.
4. **Etapa D** (Tasks 14-18) — mapa, PIX e acabamento.
