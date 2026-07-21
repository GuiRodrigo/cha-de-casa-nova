# Guest Screens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar as 5 telas do convidado (login → convite → presença → presentes → comprovante) conforme o spec `docs/superpowers/specs/2026-07-21-guest-screens-design.md`.

**Architecture:** Rotas reais no App Router; sessão em cookie httpOnly assinado (HMAC); todo acesso a dados via client server-only com a secret key do Supabase (RLS deny-all); leituras em Server Components, mutações em Server Actions; presentes persistem a cada toque via RPCs.

**Tech Stack:** Next.js 16.2.10 (App Router), Tailwind 4, @supabase/supabase-js, vitest (novo), MCP do Supabase para migration/tipos.

## Global Constraints

- Spec de referência: `docs/superpowers/specs/2026-07-21-guest-screens-design.md`. Textos de UI em pt-BR exatamente como escritos nas tasks.
- AGENTS.md: este Next.js pode divergir do seu conhecimento — confira `node_modules/next/dist/docs/` na dúvida. Confirmado para este plano: `cookies()` é assíncrono; Server Actions com `"use server"`; `redirect` lança exceção de controle.
- Tokens do tema (não usar os tokens shadcn existentes, que continuam no arquivo): `--color-brand: #5d77a4`, `--color-brandsoft: #d2d5ff`, `--color-softbg: #eef1f7`, `--color-ink: #20222a`, `--color-inkmuted: #5f636e`, `--color-line: #dde3ee`, `--color-canvas: #ececef`, `--radius-app: 14px`. Fontes: Space Grotesk (display), Manrope (corpo), Nunito Sans (labels).
- Nenhum dado real criado no banco; dados de teste de verificação são apagados na mesma task.
- Migrations: arquivo em `supabase/migrations/<timestamp>_<nome>.sql` idêntico ao aplicado via MCP `apply_migration`, `name` = nome do arquivo sem extensão.
- `.env.local` NUNCA é commitado (já está no .gitignore).
- Roteamento de modelo por task (CLAUDE.md): Tasks 1–5, 7–10, 12 → `[sonnet]`; Tasks 6, 11, 13 → `[opus]`.
- Imagens externas: usar `<img>` comum (com `eslint-disable-next-line @next/next/no-img-element`), não `next/image` — evita configurar domínios para URLs arbitrárias.

---

### Task 1: Migration `add_guest_app_fields` + regenerar tipos `[sonnet]`

**Files:**
- Create: `supabase/migrations/20260721110001_add_guest_app_fields.sql`
- Modify: `lib/supabase/types.ts` (regenerado por completo)

**Interfaces:**
- Produces: colunas `guests.declined_at timestamptz null`, `settings.rsvp_deadline date null`, `settings.hero_image_url text null`, `settings.home_image_url text null`; bucket público `images`; `types.ts` atualizado (as Tasks 6–12 dependem dos novos campos tipados).

- [ ] **Step 1: Escrever o arquivo de migration**

```sql
alter table public.guests add column declined_at timestamptz;

alter table public.settings
  add column rsvp_deadline date,
  add column hero_image_url text,
  add column home_image_url text;

insert into storage.buckets (id, name, public) values ('images', 'images', true);
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721110001_add_guest_app_fields"` e o SQL do Step 1. Expected: sucesso.

- [ ] **Step 3: Verificar**

`mcp__supabase__execute_sql`:

```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name in ('guests','settings')
  and column_name in ('declined_at','rsvp_deadline','hero_image_url','home_image_url')
order by column_name;
```

Expected: 4 linhas. Depois:

```sql
select id, public from storage.buckets where id = 'images';
```

Expected: 1 linha com `public = true`.

- [ ] **Step 4: Regenerar tipos**

Chamar `mcp__supabase__generate_typescript_types` e sobrescrever `lib/supabase/types.ts` com a saída integral.
Run: `npx tsc --noEmit` — Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721110001_add_guest_app_fields.sql lib/supabase/types.ts
git commit -m "feat(db): add declined_at, event fields and images bucket"
```

---

### Task 2: Ambiente + client admin server-only `[sonnet]`

**Files:**
- Create: `lib/supabase/admin.ts`
- Modify: `.env.local` (NÃO commitar), `package.json` (dependência `server-only`)

**Interfaces:**
- Produces: `createAdminClient(): SupabaseClient<Database>` — único client usado pelas telas; env `SUPABASE_SECRET_KEY` e `SESSION_SECRET`.

- [ ] **Step 1: Conferir a secret key**

Run: `grep -c "^SUPABASE_SECRET_KEY=" /Users/mycoreimac/Studies/cha-de-casa-nova/.env.local || true`
Se `0`: **PARE e reporte NEEDS_CONTEXT** pedindo ao usuário a secret key do projeto (dashboard Supabase → Project Settings → API Keys → `sb_secret_...`). Não invente valor.

- [ ] **Step 2: Gerar SESSION_SECRET (se ausente)**

```bash
grep -q "^SESSION_SECRET=" .env.local || echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env.local
```

- [ ] **Step 3: Instalar `server-only` e criar o client**

Run: `npm install server-only`

`lib/supabase/admin.ts`:

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase URL/secret key não configurados");
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}
```

- [ ] **Step 4: Verificar acesso real**

Criar `scripts/check-admin.ts` temporário NÃO commitado:

```ts
import { createClient } from "@supabase/supabase-js";
const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);
c.from("settings").select("id").then(({ data, error }) => {
  console.log(JSON.stringify({ data, error }));
  process.exit(error ? 1 : 0);
});
```

Run: `npx tsx --env-file=.env.local scripts/check-admin.ts` (se `tsx` não estiver disponível: `npm i -D tsx`)
Expected: `{"data":[{"id":1}],"error":null}` — a secret key enxerga a linha de settings que o RLS esconde das chaves públicas.
Depois: `rm scripts/check-admin.ts` (remover o diretório se ficar vazio).

- [ ] **Step 5: Verificar tipos e commitar**

Run: `npx tsc --noEmit` — Expected: sem erros.

```bash
git add lib/supabase/admin.ts package.json package-lock.json
git commit -m "feat: add server-only Supabase admin client"
```

---

### Task 3: Vitest + `lib/format.ts` `[sonnet]`

**Files:**
- Create: `lib/format.ts`, `lib/__tests__/format.test.ts`
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`)

**Interfaces:**
- Produces: `normalizePhone(input: string): string`; `normalizeName(input: string): string`; `formatPhoneMask(input: string): string`; `formatFullDate(dateStr: string): string`; `formatDayMonth(dateStr: string): string`; `formatDateUpper(dateStr: string): string`; `formatTime(timeStr: string): string`; `formatPrice(cents: number): string`. Testes usam imports relativos (sem alias `@/`).

- [ ] **Step 1: Instalar vitest e escrever os testes (falhando)**

Run: `npm i -D vitest` e adicionar em `package.json` scripts: `"test": "vitest run"`.

`lib/__tests__/format.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  formatDateUpper, formatDayMonth, formatFullDate, formatPhoneMask,
  formatPrice, formatTime, normalizeName, normalizePhone,
} from "../format";

describe("normalizePhone", () => {
  it("mantém só dígitos", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("11987654321");
    expect(normalizePhone("+55 11 98765 4321")).toBe("5511987654321");
    expect(normalizePhone("")).toBe("");
  });
});

describe("normalizeName", () => {
  it("trim, minúsculas, sem acentos, espaços colapsados", () => {
    expect(normalizeName("  João  Câmara ")).toBe("joao camara");
    expect(normalizeName("ANA")).toBe("ana");
  });
});

describe("formatPhoneMask", () => {
  it("aplica máscara progressiva", () => {
    expect(formatPhoneMask("11")).toBe("11");
    expect(formatPhoneMask("119876")).toBe("(11) 9876");
    expect(formatPhoneMask("11987654321")).toBe("(11) 98765-4321");
    expect(formatPhoneMask("1187654321")).toBe("(11) 8765-4321");
    expect(formatPhoneMask("119876543219999")).toBe("(11) 98765-4321");
  });
});

describe("datas", () => {
  it("formata por extenso em pt-BR", () => {
    expect(formatFullDate("2026-09-17")).toBe("Quinta-feira, 17 de setembro");
    expect(formatDayMonth("2026-09-10")).toBe("10 de setembro");
    expect(formatDateUpper("2026-09-17")).toBe("17 DE SETEMBRO");
  });
});

describe("formatTime", () => {
  it("formata hora curta", () => {
    expect(formatTime("15:00:00")).toBe("15h");
    expect(formatTime("15:30:00")).toBe("15h30");
    expect(formatTime("09:00:00")).toBe("9h");
  });
});

describe("formatPrice", () => {
  it("reais sem centavos quando inteiro", () => {
    expect(formatPrice(25000)).toBe("R$ 250");
    expect(formatPrice(9990)).toBe("R$ 99,90");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL — módulo `../format` não existe.

- [ ] **Step 3: Implementar `lib/format.ts`**

```ts
export function normalizePhone(input: string): string {
  return input.replace(/\D/g, "");
}

export function normalizeName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function formatPhoneMask(input: string): string {
  const d = normalizePhone(input).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function midday(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00`);
}

export function formatFullDate(dateStr: string): string {
  const s = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
  }).format(midday(dateStr));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDayMonth(dateStr: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(midday(dateStr));
}

export function formatDateUpper(dateStr: string): string {
  return formatDayMonth(dateStr).toUpperCase();
}

export function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}

export function formatPrice(cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency", currency: "BRL",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100).replace(/\u00a0/g, " ");
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test` — Expected: todos PASS. Se `formatFullDate` divergir por ambiente ICU, ajustar a implementação (nunca o teste) — o formato alvo é exatamente "Quinta-feira, 17 de setembro".

- [ ] **Step 5: Commit**

```bash
git add lib/format.ts lib/__tests__/format.test.ts package.json package-lock.json
git commit -m "feat: add pt-BR formatting and normalization helpers with tests"
```

---

### Task 4: Sessão assinada (`session-core` + cookies) `[sonnet]`

**Files:**
- Create: `lib/session-core.ts`, `lib/session.ts`, `lib/__tests__/session-core.test.ts`

**Interfaces:**
- Produces: `signSession(guestId: string, expiresAtMs: number, secret: string): string`; `verifySession(token: string, nowMs: number, secret: string): string | null`; `createSession(guestId: string): Promise<void>`; `getSessionGuestId(): Promise<string | null>`; `destroySession(): Promise<void>`. Cookie: `guest_session`, httpOnly, SameSite=Lax, Secure em produção, 30 dias.

- [ ] **Step 1: Testes (falhando)**

`lib/__tests__/session-core.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "../session-core";

const SECRET = "test-secret";
const NOW = 1_700_000_000_000;

describe("session token", () => {
  it("assina e verifica", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t, NOW, SECRET)).toBe("guest-123");
  });
  it("rejeita token expirado", () => {
    const t = signSession("guest-123", NOW - 1, SECRET);
    expect(verifySession(t, NOW, SECRET)).toBeNull();
  });
  it("rejeita assinatura adulterada", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t.slice(0, -2) + "xx", NOW, SECRET)).toBeNull();
    expect(verifySession(t.replace("guest-123", "guest-666"), NOW, SECRET)).toBeNull();
  });
  it("rejeita segredo errado e lixo", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t, NOW, "outro")).toBeNull();
    expect(verifySession("abc", NOW, SECRET)).toBeNull();
    expect(verifySession("", NOW, SECRET)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test` — Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar**

`lib/session-core.ts` (puro, sem `server-only` — testável):

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

function hmac(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signSession(guestId: string, expiresAtMs: number, secret: string): string {
  const payload = `${guestId}.${expiresAtMs}`;
  return `${payload}.${hmac(payload, secret)}`;
}

export function verifySession(token: string, nowMs: number, secret: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [guestId, expStr, sig] = parts;
  const expected = hmac(`${guestId}.${expStr}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const exp = Number(expStr);
  if (!guestId || !Number.isFinite(exp) || exp < nowMs) return null;
  return guestId;
}
```

`lib/session.ts`:

```ts
import "server-only";
import { cookies } from "next/headers";
import { signSession, verifySession } from "./session-core";

const COOKIE_NAME = "guest_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não configurado");
  return s;
}

export async function createSession(guestId: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, signSession(guestId, Date.now() + MAX_AGE_S * 1000, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function getSessionGuestId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token, Date.now(), secret());
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test` — Expected: PASS. Run: `npx tsc --noEmit` — Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add lib/session-core.ts lib/session.ts lib/__tests__/session-core.test.ts
git commit -m "feat: add signed guest session (HMAC cookie)"
```

---

### Task 5: Tema + layout raiz `[sonnet]`

**Files:**
- Modify: `app/globals.css` (adicionar blocos — não remover o conteúdo shadcn existente), `app/layout.tsx` (substituir por completo)

**Interfaces:**
- Produces: classes `bg-brand text-brand bg-brandsoft bg-softbg text-ink text-inkmuted border-line bg-canvas rounded-app font-display font-label` e componentes CSS `.btn-primary .btn-ghost .btn-back .label-upper`; layout com coluna central `max-w-[480px]`, fundo `--color-canvas`, fontes carregadas. Todas as telas (Tasks 8–12) dependem disso.

- [ ] **Step 1: Adicionar tokens ao `app/globals.css`**

Acrescentar ao FINAL do arquivo (sem tocar no que existe):

```css
@theme {
  --color-brand: #5d77a4;
  --color-brandsoft: #d2d5ff;
  --color-softbg: #eef1f7;
  --color-ink: #20222a;
  --color-inkmuted: #5f636e;
  --color-line: #dde3ee;
  --color-canvas: #ececef;
  --radius-app: 14px;
  --font-display: var(--font-space-grotesk);
  --font-label: var(--font-nunito-sans);
}

@layer components {
  .btn-primary {
    @apply block w-full rounded-app bg-brand px-4 py-4 text-center text-base font-extrabold text-white shadow-[0_10px_24px_rgba(93,119,164,0.28)] transition-opacity disabled:pointer-events-none disabled:opacity-40;
  }
  .btn-ghost {
    @apply block w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-center text-[15px] font-extrabold text-ink;
  }
  .btn-back {
    @apply self-start p-0 text-sm font-bold text-inkmuted;
  }
  .label-upper {
    @apply font-label text-[11px] font-bold uppercase tracking-[0.16em] text-inkmuted;
  }
}
```

- [ ] **Step 2: Substituir `app/layout.tsx`**

```tsx
import type { Metadata } from "next";
import { Manrope, Nunito_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const nunitoSans = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito-sans" });

export const metadata: Metadata = {
  title: "Chá de Casa Nova",
  description: "Confirme sua presença e escolha um presente.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={cn(
        "antialiased",
        manrope.variable,
        spaceGrotesk.variable,
        nunitoSans.variable,
        "font-sans"
      )}
    >
      <body className="min-h-dvh bg-canvas text-ink">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white shadow-[0_0_60px_rgba(45,45,70,0.12)]">
          {children}
        </div>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpo (a home atual ainda é o boilerplate — será substituída na Task 8).

- [ ] **Step 4: Commit**

```bash
git add app/globals.css app/layout.tsx
git commit -m "feat: add guest theme tokens, fonts and app column layout"
```

---

### Task 6: `lib/guest-data.ts` (dados + disponibilidade) `[opus]`

**Files:**
- Create: `lib/guest-data.ts`, `lib/__tests__/gift-availability.test.ts`

**Interfaces:**
- Consumes: `createAdminClient()` (Task 2), `getSessionGuestId()`/`destroySession()` (Task 4), tipos de `lib/supabase/types.ts`.
- Produces (usados pelas Tasks 7–12):
  - `type GuestRow`, `type SettingsRow`
  - `type GiftView = { id: string; name: string; description: string | null; imageUrl: string | null; priceCents: number | null; storeUrl: string | null; categoryId: string | null; myQuantity: number; maxSelectable: number }`
  - `type GiftSection = { title: string | null; gifts: GiftView[] }`
  - `computeGiftAvailability(gifts, selections, guestId): GiftView[]` (pura)
  - `requireGuest(): Promise<{ guest: GuestRow; group: GuestRow[] }>` (self primeiro; redirect("/") sem sessão/guest inexistente — sem mexer em cookie, pois página RSC não pode gravar cookie; o cookie órfão é sobrescrito no próximo login)
  - `getSettings(): Promise<SettingsRow | null>`; `siteText(settings, key): string | null`
  - `getGiftSections(guestId): Promise<GiftSection[]>`

- [ ] **Step 1: Teste da lógica pura (falhando)**

`lib/__tests__/gift-availability.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { computeGiftAvailability } from "../guest-data";

type GiftRow = Parameters<typeof computeGiftAvailability>[0][number];

function gift(over: Partial<GiftRow>): GiftRow {
  return {
    id: "g1", category_id: null, name: "Presente", description: null,
    image_url: null, price_cents: null, store_url: null,
    total_limit: 1, max_per_guest: 1, is_active: true, sort_order: 0,
    created_at: "", updated_at: "", ...over,
  } as GiftRow;
}

const ME = "me";

describe("computeGiftAvailability", () => {
  it("presente livre aparece com maxSelectable = min(max_per_guest, restante)", () => {
    const v = computeGiftAvailability([gift({ total_limit: 3, max_per_guest: 2 })], [], ME);
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(0);
    expect(v[0].maxSelectable).toBe(2);
  });
  it("esgotado por outros some", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2 })],
      [{ gift_id: "g1", guest_id: "a", quantity: 1 }, { gift_id: "g1", guest_id: "b", quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(0);
  });
  it("esgotado mas meu continua visível para desfazer", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2, max_per_guest: 2 })],
      [{ gift_id: "g1", guest_id: ME, quantity: 1 }, { gift_id: "g1", guest_id: "b", quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(1);
    expect(v[0].maxSelectable).toBe(1);
  });
  it("stepper limitado pelo restante global", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 3, max_per_guest: 3 })],
      [{ gift_id: "g1", guest_id: "b", quantity: 2 }],
      ME
    );
    expect(v[0].maxSelectable).toBe(1);
  });
  it("inativo some mesmo sendo meu", () => {
    const v = computeGiftAvailability(
      [gift({ is_active: false })],
      [{ gift_id: "g1", guest_id: ME, quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test` — Expected: FAIL.

- [ ] **Step 3: Implementar `lib/guest-data.ts`**

```ts
import "server-only";
import { redirect } from "next/navigation";
import type { Database } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";
import { getSessionGuestId } from "./session";

export type GuestRow = Database["public"]["Tables"]["guests"]["Row"];
export type SettingsRow = Database["public"]["Tables"]["settings"]["Row"];
type GiftRow = Database["public"]["Tables"]["gifts"]["Row"];
type SelectionSlice = Pick<
  Database["public"]["Tables"]["gift_selections"]["Row"],
  "gift_id" | "guest_id" | "quantity"
>;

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

export type GiftSection = { title: string | null; gifts: GiftView[] };

export function computeGiftAvailability(
  gifts: GiftRow[],
  selections: SelectionSlice[],
  guestId: string
): GiftView[] {
  const views: GiftView[] = [];
  for (const g of gifts) {
    if (!g.is_active) continue;
    const sel = selections.filter((s) => s.gift_id === g.id);
    const taken = sel.reduce((sum, s) => sum + s.quantity, 0);
    const mine = sel.find((s) => s.guest_id === guestId)?.quantity ?? 0;
    const remaining = g.total_limit - taken;
    if (remaining <= 0 && mine === 0) continue;
    views.push({
      id: g.id,
      name: g.name,
      description: g.description,
      imageUrl: g.image_url,
      priceCents: g.price_cents,
      storeUrl: g.store_url,
      categoryId: g.category_id,
      myQuantity: mine,
      maxSelectable: Math.min(g.max_per_guest, mine + Math.max(remaining, 0)),
    });
  }
  return views;
}

export async function requireGuest(): Promise<{ guest: GuestRow; group: GuestRow[] }> {
  const guestId = await getSessionGuestId();
  if (!guestId) redirect("/");
  const supabase = createAdminClient();
  const { data: guest } = await supabase.from("guests").select("*").eq("id", guestId).maybeSingle();
  if (!guest) redirect("/");
  let group: GuestRow[] = [guest];
  if (guest.group_id) {
    const { data: members } = await supabase
      .from("guests").select("*").eq("group_id", guest.group_id).order("created_at");
    if (members) group = [guest, ...members.filter((m) => m.id !== guest.id)];
  }
  return { guest, group };
}

export async function getSettings(): Promise<SettingsRow | null> {
  const { data } = await createAdminClient().from("settings").select("*").eq("id", 1).maybeSingle();
  return data;
}

export function siteText(settings: SettingsRow | null, key: string): string | null {
  const texts = (settings?.site_texts ?? {}) as Record<string, unknown>;
  const v = texts[key];
  return typeof v === "string" && v.trim() ? v : null;
}

export async function getGiftSections(guestId: string): Promise<GiftSection[]> {
  const supabase = createAdminClient();
  const [gifts, selections, categories] = await Promise.all([
    supabase.from("gifts").select("*").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, guest_id, quantity"),
    supabase.from("gift_categories").select("*").order("sort_order").order("name"),
  ]);
  const views = computeGiftAvailability(gifts.data ?? [], selections.data ?? [], guestId);
  const cats = categories.data ?? [];
  if (cats.length === 0) return views.length ? [{ title: null, gifts: views }] : [];
  const sections: GiftSection[] = cats.map((c) => ({
    title: c.name,
    gifts: views.filter((v) => v.categoryId === c.id),
  }));
  const rest = views.filter((v) => !v.categoryId);
  if (rest.length) sections.push({ title: "Outros", gifts: rest });
  return sections.filter((s) => s.gifts.length > 0);
}
```

Nota: o teste importa `computeGiftAvailability` de um módulo com `import "server-only"` — o vitest resolve `server-only` para um módulo vazio? NÃO: `server-only` lança em ambiente não-React-server. Solução obrigatória: criar alias no vitest. Adicionar `vitest.config.ts` na raiz:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node" },
  resolve: { alias: { "server-only": new URL("./lib/__tests__/server-only-stub.ts", import.meta.url).pathname } },
});
```

E `lib/__tests__/server-only-stub.ts`:

```ts
export {};
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test` — Expected: PASS (todos os arquivos de teste). Run: `npx tsc --noEmit` — Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add lib/guest-data.ts lib/__tests__/gift-availability.test.ts vitest.config.ts lib/__tests__/server-only-stub.ts
git commit -m "feat: add guest data layer with gift availability logic"
```

---

### Task 7: Server Actions `[sonnet]`

**Files:**
- Create: `app/actions.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 4, 6.
- Produces (usados pelas Tasks 8–12):
  - `type LoginState = { error: string | null }`
  - `login(prev: LoginState, formData: FormData): Promise<LoginState>` (redireciona em sucesso)
  - `saveAttendance(confirmedIds: string[]): Promise<void>` (redireciona para `/presentes` ou `/confirmacao`)
  - `type SetGiftResult = { ok: true } | { ok: false; error: "sold_out" | "unavailable" | "generic" }`
  - `setGift(giftId: string, quantity: number): Promise<SetGiftResult>`
  - `logout(): Promise<void>` (redireciona para `/`)

- [ ] **Step 1: Implementar `app/actions.ts`**

```ts
"use server";

import { redirect } from "next/navigation";
import { normalizeName, normalizePhone } from "@/lib/format";
import { requireGuest } from "@/lib/guest-data";
import { createSession, destroySession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export type LoginState = { error: string | null };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const name = String(formData.get("name") ?? "");
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (normalizeName(name).length < 2 || phone.length < 10) {
    return { error: "Preencha seu nome completo e o telefone com DDD." };
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("guests").select("id, name").eq("phone", phone);
  if (error) return { error: "Algo deu errado. Tente de novo em instantes." };
  const match = data?.find((g) => normalizeName(g.name) === normalizeName(name));
  if (!match) return { error: "Não encontramos seu convite. Confira o nome e o telefone." };
  await createSession(match.id);
  redirect("/convite");
}

export async function saveAttendance(confirmedIds: string[]): Promise<void> {
  const { group } = await requireGuest();
  const valid = new Set(group.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  const now = new Date().toISOString();
  const supabase = createAdminClient();
  for (const member of group) {
    const patch = confirmed.includes(member.id)
      ? { confirmed_at: now, declined_at: null }
      : { confirmed_at: null, declined_at: now };
    const { error } = await supabase.from("guests").update(patch).eq("id", member.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
}

export type SetGiftResult =
  | { ok: true }
  | { ok: false; error: "sold_out" | "unavailable" | "generic" };

export async function setGift(giftId: string, quantity: number): Promise<SetGiftResult> {
  const { guest } = await requireGuest();
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "generic" };
  const supabase = createAdminClient();
  const { error } =
    quantity === 0
      ? await supabase.rpc("unselect_gift", { p_guest_id: guest.id, p_gift_id: giftId })
      : await supabase.rpc("select_gift", { p_guest_id: guest.id, p_gift_id: giftId, p_quantity: quantity });
  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("gift_sold_out")) return { ok: false, error: "sold_out" };
    if (msg.includes("gift_inactive") || msg.includes("gift_not_found")) {
      return { ok: false, error: "unavailable" };
    }
    return { ok: false, error: "generic" };
  }
  return { ok: true };
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/");
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit` — Expected: sem erros (em particular, os nomes de RPC e argumentos batem com `types.ts`).

- [ ] **Step 3: Commit**

```bash
git add app/actions.ts
git commit -m "feat: add guest server actions (login, attendance, gifts, logout)"
```

---

### Task 8: Tela de login `/` `[sonnet]`

**Files:**
- Create: `components/guest/login-form.tsx`
- Modify: `app/page.tsx` (substituir por completo)

**Interfaces:**
- Consumes: `login`/`LoginState` (Task 7), `formatPhoneMask` (Task 3), `getSettings`/`siteText` (Task 6), `getSessionGuestId` (Task 4), `formatDateUpper` (Task 3), classes do tema (Task 5).

- [ ] **Step 1: `components/guest/login-form.tsx`**

```tsx
"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/app/actions";
import { formatPhoneMask, normalizePhone } from "@/lib/format";

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initial);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const canSubmit = name.trim().length >= 2 && normalizePhone(phone).length >= 10;

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-4">
      <div>
        <label htmlFor="name" className="label-upper">Seu nome</label>
        <input
          id="name" name="name" value={name} autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome e sobrenome"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      <div>
        <label htmlFor="phone" className="label-upper">Telefone</label>
        <input
          id="phone" name="phone" value={phone} inputMode="tel" autoComplete="tel"
          onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
          placeholder="(00) 00000-0000"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>
      )}
      <div className="mt-auto pt-6">
        <button type="submit" disabled={!canSubmit || pending} className="btn-primary">
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: `app/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/guest/login-form";
import { formatDateUpper } from "@/lib/format";
import { getSettings, siteText } from "@/lib/guest-data";
import { getSessionGuestId } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function LoginPage() {
  const guestId = await getSessionGuestId();
  if (guestId) {
    const { data } = await createAdminClient()
      .from("guests").select("id").eq("id", guestId).maybeSingle();
    if (data) redirect("/convite");
  }
  const settings = await getSettings();
  const couple = siteText(settings, "couple_names");
  const [nameA, nameB] = (couple ?? "").split("&").map((s) => s.trim());
  const hasHero = Boolean(settings?.hero_image_url);

  return (
    <main className="flex flex-1 flex-col">
      <div className="relative h-[45dvh] min-h-[300px] shrink-0 bg-softbg">
        {settings?.hero_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={settings.hero_image_url} alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        {hasHero && (
          <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-black/5 to-black/60" />
        )}
        <div className={`absolute inset-x-0 bottom-8 text-center ${hasHero ? "text-white" : "text-ink"}`}>
          <div className="font-label text-[11px] font-bold uppercase tracking-[0.32em] opacity-90">
            Chá de casa nova
          </div>
          {couple && (
            <h1 className="mt-2 font-display text-[40px] font-semibold leading-[1.05]">
              {nameB ? (
                <>
                  {nameA}
                  <br />
                  <span className="text-2xl font-normal opacity-90">&amp;</span>
                  <br />
                  {nameB}
                </>
              ) : (
                couple
              )}
            </h1>
          )}
          {settings?.event_date && (
            <div className="mt-3 font-label text-[13px] tracking-[0.14em] opacity-90">
              {formatDateUpper(settings.event_date)}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-6 pb-8 pt-7">
        <h2 className="font-display text-2xl font-semibold text-ink">Que bom te ver por aqui!</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
          Identifique-se para confirmar sua presença e escolher um presente.
        </p>
        <div className="mt-6 flex flex-1 flex-col">
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Verificar**

Run: `npm run build` — Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add app/page.tsx components/guest/login-form.tsx
git commit -m "feat: add guest login screen"
```

---

### Task 9: Tela `/convite` `[sonnet]`

**Files:**
- Create: `app/convite/page.tsx`, `components/guest/info-card.tsx`, `components/guest/fixed-cta.tsx`

**Interfaces:**
- Consumes: `requireGuest`/`getSettings`/`siteText` (Task 6), `formatFullDate`/`formatTime`/`formatDayMonth` (Task 3).
- Produces: `FixedCta` (wrapper sticky com gradiente — reutilizado na Task 11), `InfoCard` (server component).

- [ ] **Step 1: `components/guest/fixed-cta.tsx`**

```tsx
export function FixedCta({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-white via-white/95 to-transparent px-5 pb-6 pt-5">
      {children}
    </div>
  );
}
```

- [ ] **Step 2: `components/guest/info-card.tsx`**

```tsx
import { formatDayMonth, formatFullDate, formatTime } from "@/lib/format";
import type { SettingsRow } from "@/lib/guest-data";

function Row({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3.5 p-[18px]">
      <span className="mt-0.5 shrink-0 text-brand">{icon}</span>
      <div className="flex-1">
        <div className="label-upper">{title}</div>
        <div className="mt-1.5 text-[14.5px] leading-[1.45] text-ink">{children}</div>
      </div>
    </div>
  );
}

const icons = {
  calendar: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </svg>
  ),
  pin: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s6.5-5.6 6.5-10.3A6.5 6.5 0 0 0 12 4a6.5 6.5 0 0 0-6.5 6.7C5.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" />
    </svg>
  ),
  clock: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" /><path d="M12 8v4.2l2.8 1.8" />
    </svg>
  ),
};

export function InfoCard({ settings }: { settings: SettingsRow }) {
  const rows: React.ReactNode[] = [];

  if (settings.event_date) {
    rows.push(
      <Row key="when" icon={icons.calendar} title="Quando">
        {formatFullDate(settings.event_date)}
        {settings.event_time && (
          <>
            <br />a partir das {formatTime(settings.event_time)}
          </>
        )}
      </Row>
    );
  }

  if (settings.address) {
    const q = encodeURIComponent(settings.address);
    rows.push(
      <Row key="where" icon={icons.pin} title="Onde">
        {settings.address}
        <div className="relative mt-3.5 h-[150px] overflow-hidden rounded-xl border border-line bg-softbg">
          <iframe
            title="Mapa do local"
            src={`https://www.google.com/maps?q=${q}&output=embed`}
            loading="lazy"
            className="h-full w-full border-0"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <a
            href={settings.maps_url || `https://www.google.com/maps/search/?api=1&query=${q}`}
            target="_blank" rel="noreferrer"
            className="absolute bottom-2 right-2 rounded-[9px] bg-white px-3 py-1.5 text-[11px] font-bold text-brand shadow-[0_2px_8px_rgba(45,45,70,0.12)]"
          >
            Abrir no mapa →
          </a>
        </div>
      </Row>
    );
  }

  if (settings.rsvp_deadline) {
    rows.push(
      <Row key="deadline" icon={icons.clock} title="Confirme até">
        {formatDayMonth(settings.rsvp_deadline)}
      </Row>
    );
  }

  if (rows.length === 0) return null;
  return (
    <div className="mx-5 divide-y divide-line rounded-app border border-line">
      {rows}
    </div>
  );
}
```

- [ ] **Step 3: `app/convite/page.tsx`**

```tsx
import Link from "next/link";
import { FixedCta } from "@/components/guest/fixed-cta";
import { InfoCard } from "@/components/guest/info-card";
import { getSettings, requireGuest, siteText } from "@/lib/guest-data";

export default async function ConvitePage() {
  const { guest } = await requireGuest();
  const settings = await getSettings();
  const couple = siteText(settings, "couple_names");
  const welcome = siteText(settings, "welcome_text");
  const message = siteText(settings, "message");
  const answered = Boolean(guest.confirmed_at || guest.declined_at);
  const firstName = guest.name.trim().split(" ")[0];

  return (
    <main className="flex flex-1 flex-col pb-2">
      <div className="px-6 pt-14">
        <div className="text-[13px] text-inkmuted">Olá,</div>
        <h1 className="font-display text-[28px] font-semibold leading-[1.1] text-ink">{firstName}</h1>
      </div>
      {settings?.home_image_url && (
        <div className="px-5 pt-4">
          <div className="h-[250px] overflow-hidden rounded-[20px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={settings.home_image_url} alt="" className="h-full w-full object-cover" />
          </div>
        </div>
      )}
      <div className="px-6 pt-5">
        {couple && (
          <h2 className="font-display text-[26px] font-semibold leading-[1.15] text-ink">{couple}</h2>
        )}
        <p className="mt-1 text-sm text-inkmuted">
          {welcome ?? "Estão de casa nova e querem você por perto para celebrar."}
        </p>
      </div>
      {settings && (
        <div className="mt-6">
          <InfoCard settings={settings} />
        </div>
      )}
      {message && (
        <div className="px-8 pt-8 text-center">
          <div className="mx-auto h-px w-[30px] bg-line" />
          <h3 className="mt-4 font-display text-[21px] font-semibold text-ink">Um recado nosso</h3>
          <p className="mt-2.5 font-display text-lg italic leading-[1.55] text-inkmuted">
            &ldquo;{message}&rdquo;
          </p>
        </div>
      )}
      <FixedCta>
        <Link href="/presenca" className="btn-primary">
          {answered ? "Rever minha resposta" : "Confirmar presença"}
        </Link>
      </FixedCta>
    </main>
  );
}
```

- [ ] **Step 4: Verificar**

Run: `npm run build` — Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add app/convite/page.tsx components/guest/info-card.tsx components/guest/fixed-cta.tsx
git commit -m "feat: add invitation info screen with map embed"
```

---

### Task 10: Tela `/presenca` `[sonnet]`

**Files:**
- Create: `app/presenca/page.tsx`, `components/guest/attendance-list.tsx`

**Interfaces:**
- Consumes: `requireGuest` (Task 6), `saveAttendance` (Task 7).
- Produces: `type Member = { id: string; name: string; isYou: boolean; confirmed: boolean }`.

- [ ] **Step 1: `components/guest/attendance-list.tsx`**

```tsx
"use client";

import { useState, useTransition } from "react";
import { saveAttendance } from "@/app/actions";

export type Member = { id: string; name: string; isYou: boolean; confirmed: boolean };

export function AttendanceList({ members }: { members: Member[] }) {
  const [selected, setSelected] = useState<string[]>(
    members.filter((m) => m.confirmed).map((m) => m.id)
  );
  const [pending, startTransition] = useTransition();

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const count = selected.length;
  const hint =
    count > 0
      ? `${count} de ${members.length} confirmado${count > 1 ? "s" : ""}`
      : "Se ninguém puder ir, toque em continuar para registrar sua resposta.";

  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-5 flex flex-col gap-3">
        {members.map((m) => {
          const on = selected.includes(m.id);
          return (
            <div
              key={m.id}
              className={`flex items-center gap-3.5 rounded-app px-[18px] py-4 transition-all ${
                on ? "border-2 border-brand bg-softbg" : "border-[1.5px] border-line bg-white"
              }`}
            >
              <div className="flex-1">
                <div className="text-[15.5px] font-bold text-ink">{m.name}</div>
                <div
                  className={`mt-1 font-label text-[10.5px] font-bold uppercase tracking-[0.12em] ${
                    m.isYou ? "text-brand" : "text-inkmuted"
                  }`}
                >
                  {m.isYou ? "Você" : "Convite relacionado"}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Confirmar presença de ${m.name}`}
                onClick={() => toggle(m.id)}
                className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors ${
                  on ? "bg-brand" : "bg-brand/20"
                }`}
              >
                <span
                  className={`absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white shadow transition-transform ${
                    on ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-[12.5px] leading-relaxed text-inkmuted">{hint}</p>
      <div className="mt-auto pt-6">
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => saveAttendance(selected))}
          className="btn-primary"
        >
          {pending ? "Salvando…" : count > 0 ? "Escolher presentes →" : "Não poderemos ir"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: `app/presenca/page.tsx`**

```tsx
import Link from "next/link";
import { AttendanceList, type Member } from "@/components/guest/attendance-list";
import { requireGuest } from "@/lib/guest-data";

export default async function PresencaPage() {
  const { guest, group } = await requireGuest();
  const members: Member[] = group.map((g) => ({
    id: g.id,
    name: g.name,
    isYou: g.id === guest.id,
    confirmed: Boolean(g.confirmed_at),
  }));

  return (
    <main className="flex flex-1 flex-col px-6 pb-7 pt-14">
      <Link href="/convite" className="btn-back">← Voltar</Link>
      <h1 className="mt-5 font-display text-[29px] font-semibold leading-[1.12] text-ink">
        Quem vai
        <br />
        comparecer?
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-inkmuted">
        Seu convite é individual e inclui as pessoas abaixo. Marque quem vai poder ir.
      </p>
      <AttendanceList members={members} />
    </main>
  );
}
```

- [ ] **Step 3: Verificar**

Run: `npm run build` — Expected: sem erros.

Nota (desvio documentado do spec): o spec menciona forms nativos pré-hidratação; para o login isso vale (`useActionState` usa `<form action>`), mas os toggles de presença são inerentemente interativos — esta tela requer JS. Aceito por design; não "corrigir".

- [ ] **Step 4: Commit**

```bash
git add app/presenca/page.tsx components/guest/attendance-list.tsx
git commit -m "feat: add attendance screen with group toggles"
```

---

### Task 11: Tela `/presentes` `[opus]`

**Files:**
- Create: `app/presentes/page.tsx`, `components/guest/gift-grid.tsx`

**Interfaces:**
- Consumes: `requireGuest`/`getGiftSections`/`GiftSection`/`GiftView` (Task 6), `setGift`/`SetGiftResult` (Task 7), `formatPrice` (Task 3), `FixedCta` (Task 9).

- [ ] **Step 1: `components/guest/gift-grid.tsx`**

Comportamento exigido:
- Estado local `qty: Record<string, number>` inicializado de `myQuantity`; contagem do rodapé = presentes com qty > 0.
- `maxSelectable === 1`: badge circular (+ / ✓) alterna 0↔1.
- `maxSelectable > 1`: sem seleção mostra badge "+" (vai para 1); com seleção mostra stepper − qtd + no rodapé do card (− até 0 remove; + desabilitado em `maxSelectable`).
- Cada mudança: otimista + `setGift`; falha → reverte, mostra toast e `router.refresh()`; sucesso → `router.refresh()`.
- Toasts: `sold_out` → "Esse presente acabou de esgotar 😢"; `unavailable` → "Esse presente não está mais disponível"; `generic` → "Não deu certo. Tente de novo." Auto-some em 3s.
- Link "Ver na loja ↗" com `stopPropagation` para não alternar o card.

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setGift } from "@/app/actions";
import { formatPrice } from "@/lib/format";
import type { GiftSection, GiftView } from "@/lib/guest-data";
import { FixedCta } from "./fixed-cta";

const TOAST_MESSAGES = {
  sold_out: "Esse presente acabou de esgotar 😢",
  unavailable: "Esse presente não está mais disponível",
  generic: "Não deu certo. Tente de novo.",
} as const;

export function GiftGrid({ sections }: { sections: GiftSection[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const allGifts = sections.flatMap((s) => s.gifts);
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(allGifts.map((g) => [g.id, g.myQuantity]))
  );
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  const apply = (gift: GiftView, next: number) => {
    const prev = qty[gift.id] ?? 0;
    setQty((q) => ({ ...q, [gift.id]: next }));
    startTransition(async () => {
      const res = await setGift(gift.id, next);
      if (!res.ok) {
        setQty((q) => ({ ...q, [gift.id]: prev }));
        showToast(TOAST_MESSAGES[res.error]);
      }
      router.refresh();
    });
  };

  const count = Object.values(qty).filter((n) => n > 0).length;

  return (
    <div className="flex flex-1 flex-col">
      {sections.map((section) => (
        <section key={section.title ?? "all"} className="mt-5">
          {section.title && (
            <h2 className="label-upper px-1 pb-2">{section.title}</h2>
          )}
          <div className="grid grid-cols-2 gap-3">
            {section.gifts.map((g) => {
              const n = qty[g.id] ?? 0;
              const on = n > 0;
              return (
                <div
                  key={g.id}
                  className={`flex flex-col overflow-hidden rounded-[18px] bg-white transition-all ${
                    on
                      ? "border-2 border-brand shadow-[0_10px_26px_rgba(93,119,164,0.20)]"
                      : "border-[1.5px] border-line"
                  }`}
                >
                  <div className="relative h-28 bg-softbg">
                    {g.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.imageUrl} alt={g.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-brandsoft">
                        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3.5" y="8" width="17" height="12" rx="2" /><path d="M3.5 12h17M12 8v12M12 8s-1.5-4-4.2-4C5.6 4 5 5.5 5 6.3 5 7.6 6.4 8 8 8h4zm0 0s1.5-4 4.2-4c2.2 0 2.8 1.5 2.8 2.3C19 7.6 17.6 8 16 8h-4z" />
                        </svg>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={on ? `Remover ${g.name}` : `Escolher ${g.name}`}
                      onClick={() => apply(g, on ? 0 : 1)}
                      className={`absolute right-2 top-2 flex h-[30px] w-[30px] items-center justify-center rounded-full text-[15px] font-extrabold shadow-[0_2px_8px_rgba(45,45,70,0.18)] ${
                        on ? "bg-brand text-white" : "bg-white text-inkmuted"
                      }`}
                    >
                      {on ? "✓" : "+"}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
                    <div className="font-label text-[13.5px] font-extrabold leading-tight text-ink">{g.name}</div>
                    {g.description && (
                      <div className="mt-1 text-[11.5px] leading-[1.35] text-inkmuted">{g.description}</div>
                    )}
                    {g.priceCents != null && (
                      <div className="mt-1 text-[11.5px] font-bold text-inkmuted">{formatPrice(g.priceCents)}</div>
                    )}
                    {g.storeUrl && (
                      <a
                        href={g.storeUrl} target="_blank" rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 inline-block text-[11.5px] font-bold text-brand"
                      >
                        Ver na loja ↗
                      </a>
                    )}
                    {on && g.maxSelectable > 1 && (
                      <div className="mt-2.5 flex items-center justify-between rounded-full border border-line px-1 py-1">
                        <button
                          type="button" aria-label="Diminuir quantidade"
                          onClick={() => apply(g, n - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink"
                        >
                          −
                        </button>
                        <span className="text-sm font-extrabold text-ink">{n}</span>
                        <button
                          type="button" aria-label="Aumentar quantidade"
                          disabled={n >= g.maxSelectable}
                          onClick={() => apply(g, n + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {toast && (
        <div className="pointer-events-none sticky bottom-24 z-20 flex justify-center px-5">
          <div className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      <FixedCta>
        <button type="button" onClick={() => router.push("/confirmacao")} className="btn-primary">
          {count > 0 ? `Finalizar (${count})` : "Finalizar sem presente"}
        </button>
      </FixedCta>
    </div>
  );
}
```

- [ ] **Step 2: `app/presentes/page.tsx`**

```tsx
import Link from "next/link";
import { GiftGrid } from "@/components/guest/gift-grid";
import { getGiftSections, requireGuest } from "@/lib/guest-data";

export default async function PresentesPage() {
  const { guest } = await requireGuest();
  const sections = await getGiftSections(guest.id);

  return (
    <main className="flex flex-1 flex-col px-5 pt-14">
      <div className="px-1">
        <Link href="/presenca" className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Escolha quantos quiser — ou nenhum. Fique totalmente à vontade.
        </p>
      </div>
      {sections.length > 0 ? (
        <GiftGrid sections={sections} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto — sua presença já é o presente.
          </p>
          <Link href="/confirmacao" className="btn-ghost">Continuar</Link>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 3: Verificar**

Run: `npm run build` e `npm test` — Expected: sem erros, testes passando.

- [ ] **Step 4: Commit**

```bash
git add app/presentes/page.tsx components/guest/gift-grid.tsx
git commit -m "feat: add gift list screen with stepper and optimistic selection"
```

---

### Task 12: Tela `/confirmacao` `[sonnet]`

**Files:**
- Create: `app/confirmacao/page.tsx`

**Interfaces:**
- Consumes: `requireGuest`/`getSettings` (Task 6), `logout` (Task 7), `formatDayMonth` (Task 3), `createAdminClient` (Task 2).

- [ ] **Step 1: `app/confirmacao/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { formatDayMonth } from "@/lib/format";
import { getSettings, requireGuest } from "@/lib/guest-data";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function ConfirmacaoPage() {
  const { guest, group } = await requireGuest();
  const anyAnswer = group.some((g) => g.confirmed_at || g.declined_at);
  if (!anyAnswer) redirect("/presenca");

  const confirmed = group.filter((g) => g.confirmed_at);
  const anyConfirmed = confirmed.length > 0;
  const settings = await getSettings();
  const eventDay = settings?.event_date ? formatDayMonth(settings.event_date) : null;

  const { data: selections } = await createAdminClient()
    .from("gift_selections")
    .select("quantity, gifts(name)")
    .eq("guest_id", guest.id);
  const chosen = (selections ?? []).filter((s) => s.gifts);

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">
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

      {anyConfirmed && (
        <div className="mt-6 w-full rounded-app bg-softbg p-[18px] text-left">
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
          <div className="mt-2 border-t border-line py-1.5 pt-3">
            <div className="text-[13px] text-inkmuted">Presentes escolhidos</div>
            {chosen.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {chosen.map((s, i) => (
                  <span key={i} className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand">
                    {s.gifts!.name}
                    {s.quantity > 1 ? ` ×${s.quantity}` : ""}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[13px] font-bold text-ink">
                Nenhum — sua presença já é o presente.
              </div>
            )}
          </div>
        </div>
      )}

      <form action={logout} className="mt-7 w-full">
        <button type="submit" className="btn-ghost">Voltar ao início</button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Verificar**

Run: `npm run build` — Expected: sem erros. Conferir no output do build que as 5 rotas existem: `/`, `/convite`, `/presenca`, `/presentes`, `/confirmacao`.

- [ ] **Step 3: Commit**

```bash
git add app/confirmacao/page.tsx
git commit -m "feat: add confirmation receipt screen"
```

---

### Task 13: Verificação de ponta a ponta `[opus]`

**Files:**
- Nenhum novo (correções pequenas se a verificação achar problema — commitar à parte com mensagem `fix:`).

**Interfaces:**
- Consumes: tudo. Dados de teste criados via `mcp__supabase__execute_sql` e APAGADOS ao final.

- [ ] **Step 1: Testes e build**

Run: `npm test` e `npm run build` — Expected: tudo verde.

- [ ] **Step 2: Semear dados de teste**

`mcp__supabase__execute_sql` (cada statement separado):

```sql
update public.settings set
  event_date = '2026-09-17', event_time = '15:00:00',
  address = 'Rua das Acácias, 120 - Jardim Primavera',
  rsvp_deadline = '2026-09-10',
  site_texts = '{"couple_names":"Guilherme & Emanuelly","message":"Sua presença é o que mais importa."}'
where id = 1;
```

```sql
insert into public.guest_groups (name) values ('_e2e_grupo');
insert into public.guests (group_id, name, phone)
select id, '_E2E Convidado', '11912345678' from public.guest_groups where name = '_e2e_grupo';
insert into public.guests (group_id, name, phone)
select id, '_E2E Parente', '11912345678' from public.guest_groups where name = '_e2e_grupo';
insert into public.gifts (name, description, total_limit, max_per_guest) values
  ('_E2E Panela', 'Teste', 1, 1),
  ('_E2E Taças', 'Teste', 6, 3);
```

- [ ] **Step 3: Subir o dev server e verificar rotas**

Run (background): `npm run dev`
Depois (aguardar o server responder):

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/            # Expected: 200
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/convite     # Expected: 307 (redirect p/ "/" sem sessão)
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/presentes   # Expected: 307
curl -s http://localhost:3000/ | grep -o "Que bom te ver por aqui!"      # Expected: encontra o texto
curl -s http://localhost:3000/ | grep -o "17 DE SETEMBRO"                # Expected: encontra a data do seed
```

- [ ] **Step 4: Verificar as regras de negócio direto no banco**

Simular a corrida da última vaga via RPC (o app usa exatamente estas chamadas):

```sql
select public.select_gift(
  (select id from public.guests where name = '_E2E Parente'),
  (select id from public.gifts where name = '_E2E Panela'), 1);
```

Expected: sucesso. Em seguida, para o outro convidado:

```sql
select public.select_gift(
  (select id from public.guests where name = '_E2E Convidado'),
  (select id from public.gifts where name = '_E2E Panela'), 1);
```

Expected: ERRO `gift_sold_out` — na UI esse presente não apareceria para o segundo convidado (coberto pelo teste unitário de `computeGiftAvailability`).

- [ ] **Step 5: Limpar TUDO**

Parar o dev server. Depois:

```sql
delete from public.gifts where name like '_E2E%';
delete from public.guests where name like '_E2E%';
delete from public.guest_groups where name = '_e2e_grupo';
update public.settings set event_date = null, event_time = null, address = null,
  rsvp_deadline = null, site_texts = '{}' where id = 1;
```

Verificar: `select count(*) from public.guests;` → 0; `select site_texts from public.settings;` → `{}`.

- [ ] **Step 6: Relatar**

Reportar o resultado de cada verificação. O passeio visual completo (celular + desktop) fica para o usuário — recomendar `npm run dev` ao final.
