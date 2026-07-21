# Admin Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o painel admin (`/admin/*`) conforme `docs/superpowers/specs/2026-07-21-admin-design.md`: login por senha, dashboard, CRUD de convidados/grupos e presentes/categorias com upload, configurações do evento.

**Architecture:** Mesmo app Next.js 16; sessão admin em cookie assinado próprio (reusa `session-core`); todas as leituras/mutações via `createAdminClient()` (secret key) em Server Components/Actions; telas autenticadas num route group `(painel)` com abas fixas; formulários em páginas próprias (mobile-first, coluna 480px).

**Tech Stack:** Next.js 16.2.10, Tailwind 4 (tokens existentes), bcryptjs, Supabase Storage, vitest.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-21-admin-design.md`. Textos de UI em pt-BR exatamente como nas tasks.
- **A senha do admin em texto claro NUNCA entra em arquivo nenhum** (código, plano, relatório, teste). O seed do hash é passo do CONTROLADOR, fora dos subagentes.
- Migrations: arquivo em `supabase/migrations/` idêntico ao aplicado via MCP; `name` = filename sem extensão. Dados de teste sempre limpos na mesma task.
- Tema: usar os tokens/classes existentes (`brand`, `ink`, `inkmuted`, `line`, `softbg`, `canvas`, `rounded-app`, `.btn-primary`, `.btn-ghost`, `.btn-back`, `.label-upper`). Nada de cores novas.
- Roteamento de modelo (CLAUDE.md): Tasks 1–3, 5, 6, 8, 10–12 → `[sonnet]`; Tasks 4, 7, 9, 13 → `[opus]`.
- Todas as páginas `/admin/*` exceto o login chamam `requireAdmin()` no topo.
- `<img>` comum com `eslint-disable-next-line @next/next/no-img-element` para URLs arbitrárias (padrão do projeto).
- Desvio documentado do spec: as mutações NÃO chamam `revalidatePath` — todas as páginas são dinâmicas (usam `cookies()`), então cada request já lê o banco; actions com `redirect` re-renderizam o destino no mesmo roundtrip, e as que retornam estado mostram "Salvo ✓". Não "corrigir".

---

### Task 1: Migration `updated_at` em gift_selections + tipos `[sonnet]`

**Files:**
- Create: `supabase/migrations/20260721120001_add_gift_selections_updated_at.sql`
- Modify: `lib/supabase/types.ts` (regenerado)

**Interfaces:**
- Produces: coluna `gift_selections.updated_at timestamptz not null default now()` com trigger; tipos atualizados (Task 4 usa `updated_at` na atividade).

- [ ] **Step 1: Escrever a migration**

```sql
alter table public.gift_selections add column updated_at timestamptz not null default now();

create trigger gift_selections_set_updated_at
  before update on public.gift_selections
  for each row execute function public.set_updated_at();
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721120001_add_gift_selections_updated_at"` e o SQL acima. Expected: sucesso.

- [ ] **Step 3: Verificar (com limpeza)**

`mcp__supabase__execute_sql` — criar guest+gift temporários, selecionar, atualizar quantidade e conferir que `updated_at` avançou; apagar tudo ao final:

```sql
insert into public.guests (name, phone) values ('_t_upd', '11900000001');
insert into public.gifts (name, max_per_guest) values ('_t_upd_gift', 2);
insert into public.gift_selections (gift_id, guest_id)
select g.id, gu.id from public.gifts g, public.guests gu where g.name='_t_upd_gift' and gu.name='_t_upd';
```

```sql
update public.gift_selections set quantity = 2
where guest_id = (select id from public.guests where name='_t_upd');
select (updated_at > created_at) as trigger_ok from public.gift_selections
where guest_id = (select id from public.guests where name='_t_upd');
```

Expected: `trigger_ok = true`. Limpar:

```sql
delete from public.gifts where name='_t_upd_gift';
delete from public.guests where name='_t_upd';
select count(*) from public.gift_selections;
```

Expected: `0`.

- [ ] **Step 4: Regenerar tipos e conferir**

`mcp__supabase__generate_typescript_types` → sobrescrever `lib/supabase/types.ts`. Run: `npx tsc --noEmit` — Expected: limpo.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721120001_add_gift_selections_updated_at.sql lib/supabase/types.ts
git commit -m "feat(db): add updated_at to gift_selections for activity feed"
```

---

### Task 2: Auth admin (bcryptjs + sessão + actions) + bodySizeLimit `[sonnet]`

**Files:**
- Create: `lib/admin-session.ts`, `app/admin/actions.ts`
- Modify: `next.config.ts`, `package.json` (dep `bcryptjs`)

**Interfaces:**
- Consumes: `signSession`/`verifySession` (lib/session-core.ts), `createAdminClient` (lib/supabase/admin.ts).
- Produces:
  - `createAdminSession(): Promise<void>`; `isAdminSessionValid(): Promise<boolean>`; `destroyAdminSession(): Promise<void>` (cookie `admin_session`, 7 dias, path `/`)
  - `type AdminLoginState = { error: string | null }`; `adminLogin(prev, formData): Promise<AdminLoginState>`; `adminLogout(): Promise<void>`; `type PasswordState = { error: string | null; ok: boolean }`; `changeAdminPassword(prev, formData): Promise<PasswordState>`
  - `next.config.ts` com `bodySizeLimit: "6mb"`.

- [ ] **Step 1: Instalar bcryptjs**

Run: `npm install bcryptjs` (v3+ tem tipos próprios; se `tsc` reclamar de tipos, `npm i -D @types/bcryptjs`).

- [ ] **Step 2: `lib/admin-session.ts`**

```ts
import "server-only";
import { cookies } from "next/headers";
import { signSession, verifySession } from "./session-core";

const COOKIE_NAME = "admin_session";
const MAX_AGE_S = 60 * 60 * 24 * 7;
const PAYLOAD = "admin";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não configurado");
  return s;
}

export async function createAdminSession(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, signSession(PAYLOAD, Date.now() + MAX_AGE_S * 1000, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function isAdminSessionValid(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return false;
  return verifySession(token, Date.now(), secret()) === PAYLOAD;
}

export async function destroyAdminSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
```

- [ ] **Step 3: `app/admin/actions.ts`**

```ts
"use server";

import { compare, hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { createAdminSession, destroyAdminSession, isAdminSessionValid } from "@/lib/admin-session";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminLoginState = { error: string | null };

export async function adminLogin(_prev: AdminLoginState, formData: FormData): Promise<AdminLoginState> {
  const password = String(formData.get("password") ?? "");
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("admin_password_hash").eq("id", 1).maybeSingle();
  const stored = data?.admin_password_hash;
  if (!stored) return { error: "Acesso ainda não configurado." };
  await new Promise((r) => setTimeout(r, 500));
  if (!(await compare(password, stored))) return { error: "Senha incorreta." };
  await createAdminSession();
  redirect("/admin/resumo");
}

export async function adminLogout(): Promise<void> {
  await destroyAdminSession();
  redirect("/admin");
}

export type PasswordState = { error: string | null; ok: boolean };

export async function changeAdminPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  if (!(await isAdminSessionValid())) redirect("/admin");
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (next.length < 8) return { error: "A nova senha precisa de pelo menos 8 caracteres.", ok: false };
  if (next !== confirm) return { error: "A confirmação não confere.", ok: false };
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("admin_password_hash").eq("id", 1).maybeSingle();
  const stored = data?.admin_password_hash;
  if (!stored || !(await compare(current, stored))) return { error: "Senha atual incorreta.", ok: false };
  const { error } = await supabase
    .from("settings")
    .update({ admin_password_hash: await hash(next, 10) })
    .eq("id", 1);
  if (error) return { error: "Não deu certo. Tente de novo.", ok: false };
  return { error: null, ok: true };
}
```

- [ ] **Step 4: `next.config.ts`**

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
```

- [ ] **Step 5: Verificar e commitar**

Run: `npx tsc --noEmit` e `npm run build` — Expected: limpos.

```bash
git add lib/admin-session.ts app/admin/actions.ts next.config.ts package.json package-lock.json
git commit -m "feat(admin): add auth actions, admin session and upload body limit"
```

---

### Task 3: `lib/admin-validate.ts` (validações puras, TDD) `[sonnet]`

**Files:**
- Create: `lib/admin-validate.ts`, `lib/__tests__/admin-validate.test.ts`

**Interfaces:**
- Produces (usadas nas Tasks 5–7):
  - `validateGuestInput(name: string, phoneDigits: string): string | null`
  - `validateGiftLimits(totalLimit: number, maxPerGuest: number): string | null`
  - `parsePriceToCents(input: string): number | null | "invalid"` ("" → null; "250" → 25000; "99,90" → 9990; "abc" → "invalid")
  - `validateImageMeta(type: string, size: number): string | null` (aceita image/jpeg|png|webp, ≤ 5 MB)

- [ ] **Step 1: Testes (falhando)**

`lib/__tests__/admin-validate.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  parsePriceToCents, validateGiftLimits, validateGuestInput, validateImageMeta,
} from "../admin-validate";

describe("validateGuestInput", () => {
  it("aceita nome e telefone válidos", () => {
    expect(validateGuestInput("Ana Silva", "11987654321")).toBeNull();
  });
  it("rejeita nome curto e telefone curto", () => {
    expect(validateGuestInput("A", "11987654321")).toBe("Informe o nome completo.");
    expect(validateGuestInput("Ana Silva", "119876")).toBe("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
    expect(validateGuestInput("Ana", "119876543210000")).toBe("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
  });
});

describe("validateGiftLimits", () => {
  it("aceita limites >= 1", () => {
    expect(validateGiftLimits(1, 1)).toBeNull();
    expect(validateGiftLimits(10, 3)).toBeNull();
  });
  it("rejeita zero, negativo e não-inteiro", () => {
    expect(validateGiftLimits(0, 1)).toBe("Limites precisam ser números inteiros maiores que zero.");
    expect(validateGiftLimits(3, -1)).toBe("Limites precisam ser números inteiros maiores que zero.");
    expect(validateGiftLimits(2.5, 1)).toBe("Limites precisam ser números inteiros maiores que zero.");
  });
});

describe("parsePriceToCents", () => {
  it("vazio vira null (sem preço)", () => {
    expect(parsePriceToCents("")).toBeNull();
    expect(parsePriceToCents("  ")).toBeNull();
  });
  it("reais inteiros e com centavos", () => {
    expect(parsePriceToCents("250")).toBe(25000);
    expect(parsePriceToCents("99,90")).toBe(9990);
    expect(parsePriceToCents("R$ 1.250,50")).toBe(125050);
  });
  it("inválido", () => {
    expect(parsePriceToCents("abc")).toBe("invalid");
    expect(parsePriceToCents("-10")).toBe("invalid");
  });
});

describe("validateImageMeta", () => {
  it("aceita jpeg/png/webp até 5MB", () => {
    expect(validateImageMeta("image/jpeg", 4 * 1024 * 1024)).toBeNull();
    expect(validateImageMeta("image/png", 1024)).toBeNull();
    expect(validateImageMeta("image/webp", 5 * 1024 * 1024)).toBeNull();
  });
  it("rejeita tipo e tamanho", () => {
    expect(validateImageMeta("image/gif", 1024)).toBe("Use uma imagem JPG, PNG ou WebP.");
    expect(validateImageMeta("application/pdf", 1024)).toBe("Use uma imagem JPG, PNG ou WebP.");
    expect(validateImageMeta("image/jpeg", 5 * 1024 * 1024 + 1)).toBe("A imagem pode ter no máximo 5 MB.");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test` — Expected: FAIL (módulo não existe); suítes existentes continuam passando.

- [ ] **Step 3: Implementar `lib/admin-validate.ts`**

```ts
export function validateGuestInput(name: string, phoneDigits: string): string | null {
  if (name.trim().length < 2) return "Informe o nome completo.";
  if (phoneDigits.length < 10 || phoneDigits.length > 11) {
    return "Telefone precisa ter DDD + número (10 ou 11 dígitos).";
  }
  return null;
}

export function validateGiftLimits(totalLimit: number, maxPerGuest: number): string | null {
  const ok = (n: number) => Number.isInteger(n) && n >= 1;
  if (!ok(totalLimit) || !ok(maxPerGuest)) {
    return "Limites precisam ser números inteiros maiores que zero.";
  }
  return null;
}

export function parsePriceToCents(input: string): number | null | "invalid" {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[R$\s.]/g, "").replace(",", ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return "invalid";
  return Math.round(value * 100);
}

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageMeta(type: string, size: number): string | null {
  if (!IMAGE_TYPES.has(type)) return "Use uma imagem JPG, PNG ou WebP.";
  if (size > MAX_IMAGE_BYTES) return "A imagem pode ter no máximo 5 MB.";
  return null;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test` — Expected: PASS (todas as suítes). `npx tsc --noEmit` limpo.

- [ ] **Step 5: Commit**

```bash
git add lib/admin-validate.ts lib/__tests__/admin-validate.test.ts
git commit -m "feat(admin): add pure validation helpers with tests"
```

---

### Task 4: `lib/admin-data.ts` (requireAdmin + consultas) `[opus]`

**Files:**
- Create: `lib/admin-data.ts`, `lib/__tests__/admin-activity.test.ts`

**Interfaces:**
- Consumes: `isAdminSessionValid` (Task 2), `createAdminClient`, tipos, `GuestRow` (lib/guest-data.ts).
- Produces (Tasks 9–12 consomem):
  - `requireAdmin(): Promise<void>` (redirect `/admin` sem sessão)
  - `type ActivityEvent = { at: string; text: string }`
  - `buildActivity(guests, selections): ActivityEvent[]` (pura, testável; selections já com nomes)
  - `type DashboardData = { counts: { confirmed: number; declined: number; pending: number }; byState: { confirmed: GuestRow[]; declined: GuestRow[]; pending: GuestRow[] }; gifts: AdminGiftSummary[]; activity: ActivityEvent[] }`
  - `type AdminGiftSummary = { id: string; name: string; totalLimit: number; taken: number; isActive: boolean; choosers: { name: string; quantity: number }[] }`
  - `getDashboard(): Promise<DashboardData>`
  - `getGuestsGrouped(): Promise<{ groups: { id: string | null; name: string; guests: GuestRow[] }[] }>` ("Sem grupo" com id null ao final)
  - `getGuest(id: string): Promise<GuestRow | null>`; `getGroups(): Promise<{ id: string; name: string }[]>`
  - `getGiftsAdmin(): Promise<{ sections: { title: string | null; gifts: AdminGiftRow[] }[] }>` com `type AdminGiftRow = GiftRowDb & { taken: number }` (`GiftRowDb` = Row de `gifts`)
  - `getGift(id: string): Promise<GiftRowDb | null>`; `getCategories(): Promise<CategoryRow[]>` (`CategoryRow` = Row de `gift_categories`)

- [ ] **Step 1: Teste da atividade (falhando)**

`lib/__tests__/admin-activity.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildActivity } from "../admin-data";

const guest = (over: Record<string, unknown>) => ({
  id: "g", group_id: null, name: "Ana", phone: "11900000000",
  confirmed_at: null, declined_at: null, created_at: "", updated_at: "", ...over,
});

describe("buildActivity", () => {
  it("mescla confirmações, recusas e escolhas por ordem desc", () => {
    const events = buildActivity(
      [
        guest({ name: "Ana", confirmed_at: "2026-07-20T10:00:00Z" }),
        guest({ id: "g2", name: "Bia", declined_at: "2026-07-20T12:00:00Z" }),
      ] as never,
      [{ guestName: "Ana", giftName: "Panela", quantity: 2, updatedAt: "2026-07-20T11:00:00Z" }]
    );
    expect(events.map((e) => e.text)).toEqual([
      "Bia não vai poder ir",
      "Ana escolheu Panela ×2",
      "Ana confirmou presença",
    ]);
    expect(events[0].at).toBe("2026-07-20T12:00:00Z");
  });
  it("quantidade 1 não mostra multiplicador e limita a 20 eventos", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      guestName: `G${i}`, giftName: "X", quantity: 1,
      updatedAt: `2026-07-01T00:00:${String(i).padStart(2, "0")}Z`,
    }));
    const events = buildActivity([], many);
    expect(events).toHaveLength(20);
    expect(events[0].text).toBe("G24 escolheu X");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test` — Expected: FAIL.

- [ ] **Step 3: Implementar `lib/admin-data.ts`**

```ts
import "server-only";
import { redirect } from "next/navigation";
import { isAdminSessionValid } from "./admin-session";
import type { GuestRow } from "./guest-data";
import type { Database } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";

type GiftRowDb = Database["public"]["Tables"]["gifts"]["Row"];
type CategoryRow = Database["public"]["Tables"]["gift_categories"]["Row"];
export type { GiftRowDb, CategoryRow };

export async function requireAdmin(): Promise<void> {
  if (!(await isAdminSessionValid())) redirect("/admin");
}

export type ActivityEvent = { at: string; text: string };

type SelectionActivity = { guestName: string; giftName: string; quantity: number; updatedAt: string };

export function buildActivity(guests: GuestRow[], selections: SelectionActivity[]): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  for (const g of guests) {
    if (g.confirmed_at) events.push({ at: g.confirmed_at, text: `${g.name} confirmou presença` });
    if (g.declined_at) events.push({ at: g.declined_at, text: `${g.name} não vai poder ir` });
  }
  for (const s of selections) {
    events.push({
      at: s.updatedAt,
      text: `${s.guestName} escolheu ${s.giftName}${s.quantity > 1 ? ` ×${s.quantity}` : ""}`,
    });
  }
  return events.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20);
}

export type AdminGiftSummary = {
  id: string;
  name: string;
  totalLimit: number;
  taken: number;
  isActive: boolean;
  choosers: { name: string; quantity: number }[];
};

export type DashboardData = {
  counts: { confirmed: number; declined: number; pending: number };
  byState: { confirmed: GuestRow[]; declined: GuestRow[]; pending: GuestRow[] };
  gifts: AdminGiftSummary[];
  activity: ActivityEvent[];
};

export async function getDashboard(): Promise<DashboardData> {
  const supabase = createAdminClient();
  const [guestsRes, giftsRes, selectionsRes] = await Promise.all([
    supabase.from("guests").select("*").order("name"),
    supabase.from("gifts").select("*").order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, quantity, updated_at, guests(name), gifts(name)"),
  ]);
  const guests = guestsRes.data ?? [];
  const gifts = giftsRes.data ?? [];
  const selections = selectionsRes.data ?? [];

  const confirmed = guests.filter((g) => g.confirmed_at);
  const declined = guests.filter((g) => !g.confirmed_at && g.declined_at);
  const pending = guests.filter((g) => !g.confirmed_at && !g.declined_at);

  const giftSummaries: AdminGiftSummary[] = gifts.map((g) => {
    const sel = selections.filter((s) => s.gift_id === g.id);
    return {
      id: g.id,
      name: g.name,
      totalLimit: g.total_limit,
      taken: sel.reduce((sum, s) => sum + s.quantity, 0),
      isActive: g.is_active,
      choosers: sel
        .filter((s) => s.guests)
        .map((s) => ({ name: s.guests!.name, quantity: s.quantity })),
    };
  });

  const activity = buildActivity(
    guests,
    selections
      .filter((s) => s.guests && s.gifts)
      .map((s) => ({
        guestName: s.guests!.name,
        giftName: s.gifts!.name,
        quantity: s.quantity,
        updatedAt: s.updated_at,
      }))
  );

  return {
    counts: { confirmed: confirmed.length, declined: declined.length, pending: pending.length },
    byState: { confirmed, declined, pending },
    gifts: giftSummaries,
    activity,
  };
}

export async function getGuestsGrouped(): Promise<{
  groups: { id: string | null; name: string; guests: GuestRow[] }[];
}> {
  const supabase = createAdminClient();
  const [guestsRes, groupsRes] = await Promise.all([
    supabase.from("guests").select("*").order("name"),
    supabase.from("guest_groups").select("*").order("name"),
  ]);
  const guests = guestsRes.data ?? [];
  const groups = (groupsRes.data ?? []).map((gr) => ({
    id: gr.id as string | null,
    name: gr.name,
    guests: guests.filter((g) => g.group_id === gr.id),
  }));
  const ungrouped = guests.filter((g) => !g.group_id);
  if (ungrouped.length) groups.push({ id: null, name: "Sem grupo", guests: ungrouped });
  return { groups };
}

export async function getGuest(id: string): Promise<GuestRow | null> {
  const { data } = await createAdminClient().from("guests").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function getGroups(): Promise<{ id: string; name: string }[]> {
  const { data } = await createAdminClient().from("guest_groups").select("id, name").order("name");
  return data ?? [];
}

export type AdminGiftRow = GiftRowDb & { taken: number };

export async function getGiftsAdmin(): Promise<{
  sections: { title: string | null; gifts: AdminGiftRow[] }[];
}> {
  const supabase = createAdminClient();
  const [giftsRes, categoriesRes, selectionsRes] = await Promise.all([
    supabase.from("gifts").select("*").order("sort_order").order("name"),
    supabase.from("gift_categories").select("*").order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, quantity"),
  ]);
  const selections = selectionsRes.data ?? [];
  const withTaken = (giftsRes.data ?? []).map((g) => ({
    ...g,
    taken: selections.filter((s) => s.gift_id === g.id).reduce((sum, s) => sum + s.quantity, 0),
  }));
  const cats = categoriesRes.data ?? [];
  const known = new Set(cats.map((c) => c.id));
  const sections = cats.map((c) => ({
    title: c.name,
    gifts: withTaken.filter((g) => g.category_id === c.id),
  }));
  const rest = withTaken.filter((g) => !g.category_id || !known.has(g.category_id));
  if (rest.length) sections.push({ title: cats.length ? "Sem categoria" : null, gifts: rest });
  return { sections: sections.filter((s) => s.gifts.length > 0) };
}

export async function getGift(id: string): Promise<GiftRowDb | null> {
  const { data } = await createAdminClient().from("gifts").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function getCategories(): Promise<CategoryRow[]> {
  const { data } = await createAdminClient()
    .from("gift_categories").select("*").order("sort_order").order("name");
  return data ?? [];
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test` — Expected: PASS (novas + antigas). `npx tsc --noEmit` limpo (atenção aos joins `guests(name)`/`gifts(name)` — se o tipo vier como array, PARE e reporte BLOCKED com o erro).

- [ ] **Step 5: Commit**

```bash
git add lib/admin-data.ts lib/__tests__/admin-activity.test.ts
git commit -m "feat(admin): add admin data layer with dashboard queries and activity"
```

---

### Task 5: Actions de convidados e grupos `[sonnet]`

**Files:**
- Modify: `app/admin/actions.ts` (acrescentar ao final; imports novos no topo)

**Interfaces:**
- Consumes: `requireAdmin` (Task 4), `validateGuestInput` (Task 3), `normalizePhone` (lib/format.ts).
- Produces:
  - `type SaveGuestState = { error: string | null }`
  - `saveGuest(prev, formData): Promise<SaveGuestState>` — campos do form: `id` (vazio = criar), `name`, `phone`, `groupId` ("" = sem grupo, "__new__" = usar `newGroupName`), `newGroupName`, `resetAnswer` ("on" para zerar). Sucesso → `redirect("/admin/convidados")`.
  - `deleteGuest(formData): Promise<void>` (campo `id`) → redirect à lista
  - `saveGroup(formData): Promise<void>` (campos `id` vazio = criar, `name`) → redirect à lista
  - `deleteGroup(formData): Promise<void>` (campo `id`) → redirect à lista

- [ ] **Step 1: Acrescentar ao `app/admin/actions.ts`**

Novos imports no topo (mesclar com os existentes):

```ts
import { validateGuestInput } from "@/lib/admin-validate";
import { requireAdmin } from "@/lib/admin-data";
import { normalizePhone } from "@/lib/format";
```

Ao final do arquivo:

```ts
export type SaveGuestState = { error: string | null };

export async function saveGuest(_prev: SaveGuestState, formData: FormData): Promise<SaveGuestState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const groupChoice = String(formData.get("groupId") ?? "");
  const newGroupName = String(formData.get("newGroupName") ?? "").trim();
  const resetAnswer = formData.get("resetAnswer") === "on";

  const invalid = validateGuestInput(name, phone);
  if (invalid) return { error: invalid };

  const supabase = createAdminClient();

  let groupId: string | null = groupChoice || null;
  if (groupChoice === "__new__") {
    if (!newGroupName) return { error: "Dê um nome ao novo grupo." };
    const { data, error } = await supabase
      .from("guest_groups").insert({ name: newGroupName }).select("id").single();
    if (error || !data) return { error: "Não deu certo criar o grupo." };
    groupId = data.id;
  }

  const patch: Record<string, unknown> = { name, phone, group_id: groupId };
  if (resetAnswer) {
    patch.confirmed_at = null;
    patch.declined_at = null;
  }

  const { error } = id
    ? await supabase.from("guests").update(patch).eq("id", id)
    : await supabase.from("guests").insert({ name, phone, group_id: groupId });
  if (error) return { error: "Não deu certo salvar. Tente de novo." };
  redirect("/admin/convidados");
}

export async function deleteGuest(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("guests").delete().eq("id", id);
  redirect("/admin/convidados");
}

export async function saveGroup(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    const supabase = createAdminClient();
    if (id) await supabase.from("guest_groups").update({ name }).eq("id", id);
    else await supabase.from("guest_groups").insert({ name });
  }
  redirect("/admin/convidados");
}

export async function deleteGroup(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("guest_groups").delete().eq("id", id);
  redirect("/admin/convidados");
}
```

- [ ] **Step 2: Verificar e commitar**

Run: `npx tsc --noEmit` — Expected: limpo.

```bash
git add app/admin/actions.ts
git commit -m "feat(admin): add guest and group CRUD actions"
```

---

### Task 6: Actions de presentes e categorias `[sonnet]`

**Files:**
- Modify: `app/admin/actions.ts` (acrescentar)

**Interfaces:**
- Consumes: `validateGiftLimits`/`parsePriceToCents` (Task 3), `requireAdmin`.
- Produces:
  - `type SaveGiftState = { error: string | null }`
  - `saveGift(prev, formData): Promise<SaveGiftState>` — campos: `id` (vazio = criar), `name`, `description`, `price` (reais, texto), `storeUrl`, `categoryId` ("" = sem), `totalLimit`, `maxPerGuest`, `isActive` ("on"/ausente), `imageUrl` (URL já resolvida — upload acontece na Task 7 e o form injeta a URL). Sucesso → `redirect("/admin/presentes")`.
  - `deleteGift(formData)`; `saveCategory(formData)` (`id` vazio = criar, `name`); `deleteCategory(formData)`; `moveCategory(formData)` (`id`, `direction` "up"|"down") — todas redirect `/admin/presentes`.

- [ ] **Step 1: Acrescentar ao `app/admin/actions.ts`**

Import novo (mesclar): `import { parsePriceToCents, validateGiftLimits } from "@/lib/admin-validate";`

```ts
export type SaveGiftState = { error: string | null };

export async function saveGift(_prev: SaveGiftState, formData: FormData): Promise<SaveGiftState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Dê um nome ao presente." };
  const totalLimit = Number(formData.get("totalLimit"));
  const maxPerGuest = Number(formData.get("maxPerGuest"));
  const invalid = validateGiftLimits(totalLimit, maxPerGuest);
  if (invalid) return { error: invalid };
  const price = parsePriceToCents(String(formData.get("price") ?? ""));
  if (price === "invalid") return { error: "Preço inválido. Use algo como 250 ou 99,90." };

  const description = String(formData.get("description") ?? "").trim() || null;
  const storeUrl = String(formData.get("storeUrl") ?? "").trim() || null;
  const imageUrl = String(formData.get("imageUrl") ?? "").trim() || null;
  const categoryId = String(formData.get("categoryId") ?? "") || null;
  const isActive = formData.get("isActive") === "on";

  const row = {
    name, description, store_url: storeUrl, image_url: imageUrl,
    category_id: categoryId, price_cents: price,
    total_limit: totalLimit, max_per_guest: maxPerGuest, is_active: isActive,
  };
  const supabase = createAdminClient();
  const { error } = id
    ? await supabase.from("gifts").update(row).eq("id", id)
    : await supabase.from("gifts").insert(row);
  if (error) return { error: "Não deu certo salvar. Tente de novo." };
  redirect("/admin/presentes");
}

export async function deleteGift(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("gifts").delete().eq("id", id);
  redirect("/admin/presentes");
}

export async function saveCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    const supabase = createAdminClient();
    if (id) {
      await supabase.from("gift_categories").update({ name }).eq("id", id);
    } else {
      const { data } = await supabase
        .from("gift_categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      const nextOrder = (data?.[0]?.sort_order ?? -1) + 1;
      await supabase.from("gift_categories").insert({ name, sort_order: nextOrder });
    }
  }
  redirect("/admin/presentes");
}

export async function deleteCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("gift_categories").delete().eq("id", id);
  redirect("/admin/presentes");
}

export async function moveCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const supabase = createAdminClient();
  const { data: cats } = await supabase
    .from("gift_categories").select("id, sort_order").order("sort_order").order("name");
  if (cats && id && (direction === "up" || direction === "down")) {
    const index = cats.findIndex((c) => c.id === id);
    const other = direction === "up" ? index - 1 : index + 1;
    if (index >= 0 && other >= 0 && other < cats.length) {
      const a = cats[index];
      const b = cats[other];
      await supabase.from("gift_categories").update({ sort_order: b.sort_order }).eq("id", a.id);
      await supabase.from("gift_categories").update({ sort_order: a.sort_order }).eq("id", b.id);
    }
  }
  redirect("/admin/presentes");
}
```

Nota: se dois `sort_order` empatarem (dados antigos), o swap pode não mudar a ordem visual — aceito; a criação sempre usa `max + 1`, então empates só existiriam em dados manuais.

- [ ] **Step 2: Verificar e commitar**

Run: `npx tsc --noEmit` — Expected: limpo.

```bash
git add app/admin/actions.ts
git commit -m "feat(admin): add gift and category CRUD actions"
```

---

### Task 7: Upload de imagem + actions de configurações `[opus]`

**Files:**
- Modify: `app/admin/actions.ts` (acrescentar)

**Interfaces:**
- Consumes: `validateImageMeta` (Task 3), `requireAdmin`.
- Produces:
  - `type UploadState = { error: string | null; url: string | null }`
  - `uploadImage(prev, formData): Promise<UploadState>` — campo `file`; sobe para `images/uploads/<uuid>.<ext>`; retorna URL pública.
  - `deleteStorageImageIfOurs(url: string): Promise<void>` (não exportada como action — helper interno; apaga do bucket quando a URL é do próprio projeto)
  - `saveEventSettings(prev, formData)` e `saveSiteTexts(prev, formData)` — ambos `type SettingsState = { error: string | null; ok: boolean }`; campos do evento: `eventDate`, `eventTime`, `address`, `mapsUrl`, `rsvpDeadline` (vazios viram null); textos: `coupleNames`, `welcomeText`, `message` (mesclados no `site_texts` existente).
  - `saveSitePhoto(prev, formData)` — `SettingsState`; campos `field` ("hero_image_url"|"home_image_url"), `url`, `oldUrl`; grava e apaga a antiga do bucket.

- [ ] **Step 1: Acrescentar ao `app/admin/actions.ts`**

Import novo: `import { validateImageMeta } from "@/lib/admin-validate";` (mesclar com o import da Task 6). `crypto.randomUUID()` é global no Node 18+.

```ts
export type UploadState = { error: string | null; url: string | null };

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function uploadImage(_prev: UploadState, formData: FormData): Promise<UploadState> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha um arquivo.", url: null };
  const invalid = validateImageMeta(file.type, file.size);
  if (invalid) return { error: invalid, url: null };
  const supabase = createAdminClient();
  const path = `uploads/${crypto.randomUUID()}.${EXT_BY_TYPE[file.type]}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await supabase.storage.from("images").upload(path, bytes, { contentType: file.type });
  if (error) return { error: "Falha no envio. Tente de novo.", url: null };
  const { data } = supabase.storage.from("images").getPublicUrl(path);
  return { error: null, url: data.publicUrl };
}

const BUCKET_URL_MARKER = "/storage/v1/object/public/images/";

async function deleteStorageImageIfOurs(url: string): Promise<void> {
  const index = url.indexOf(BUCKET_URL_MARKER);
  if (index === -1) return;
  const path = url.slice(index + BUCKET_URL_MARKER.length);
  if (!path) return;
  await createAdminClient().storage.from("images").remove([decodeURIComponent(path)]);
}

export type SettingsState = { error: string | null; ok: boolean };

export async function saveEventSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim() || null;
  const { error } = await createAdminClient()
    .from("settings")
    .update({
      event_date: val("eventDate"),
      event_time: val("eventTime"),
      address: val("address"),
      maps_url: val("mapsUrl"),
      rsvp_deadline: val("rsvpDeadline"),
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export async function saveSiteTexts(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("site_texts").eq("id", 1).maybeSingle();
  const current = (data?.site_texts ?? {}) as Record<string, unknown>;
  const val = (key: string) => String(formData.get(key) ?? "").trim();
  const merged = {
    ...current,
    couple_names: val("coupleNames"),
    welcome_text: val("welcomeText"),
    message: val("message"),
  };
  const { error } = await supabase.from("settings").update({ site_texts: merged }).eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export async function saveSitePhoto(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const field = String(formData.get("field") ?? "");
  const url = String(formData.get("url") ?? "").trim() || null;
  const oldUrl = String(formData.get("oldUrl") ?? "").trim();
  if (field !== "hero_image_url" && field !== "home_image_url") {
    return { error: "Campo inválido.", ok: false };
  }
  const { error } = await createAdminClient()
    .from("settings")
    .update({ [field]: url })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  if (oldUrl && oldUrl !== url) await deleteStorageImageIfOurs(oldUrl);
  return { error: null, ok: true };
}
```

- [ ] **Step 2: Verificar e commitar**

Run: `npx tsc --noEmit` e `npm run build` — Expected: limpos.

```bash
git add app/admin/actions.ts
git commit -m "feat(admin): add image upload and settings actions"
```

---

### Task 8: Login `/admin` + layout do painel com abas `[sonnet]`

**Files:**
- Create: `app/admin/page.tsx`, `components/admin/admin-login-form.tsx`, `app/admin/(painel)/layout.tsx`, `components/admin/tab-bar.tsx`

**Interfaces:**
- Consumes: `adminLogin`/`AdminLoginState`/`adminLogout` (Task 2), `isAdminSessionValid` (Task 2).
- Produces: layout `(painel)` com header + `<TabBar/>` que as Tasks 9–12 herdam (as páginas delas vivem em `app/admin/(painel)/...`).

- [ ] **Step 1: `components/admin/admin-login-form.tsx`**

```tsx
"use client";

import { useActionState } from "react";
import { adminLogin, type AdminLoginState } from "@/app/admin/actions";

const initial: AdminLoginState = { error: null };

export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(adminLogin, initial);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <label htmlFor="password" className="label-upper">Senha</label>
        <input
          id="password" name="password" type="password" autoComplete="current-password"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
```

- [ ] **Step 2: `app/admin/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { isAdminSessionValid } from "@/lib/admin-session";

export default async function AdminLoginPage() {
  if (await isAdminSessionValid()) redirect("/admin/resumo");
  return (
    <main className="flex flex-1 flex-col justify-center bg-softbg px-6">
      <div className="rounded-app border border-line bg-white p-6">
        <div className="label-upper">Chá de casa nova</div>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Administração</h1>
        <div className="mt-6">
          <AdminLoginForm />
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: `components/admin/tab-bar.tsx`**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/resumo", label: "Resumo" },
  { href: "/admin/convidados", label: "Convidados" },
  { href: "/admin/presentes", label: "Presentes" },
  { href: "/admin/evento", label: "Evento" },
];

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="sticky bottom-0 z-20 mt-auto grid grid-cols-4 border-t border-line bg-white">
      {TABS.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`py-3.5 text-center font-label text-[11px] font-bold uppercase tracking-[0.08em] ${
              active ? "text-brand" : "text-inkmuted"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
```

- [ ] **Step 4: `app/admin/(painel)/layout.tsx`**

```tsx
import { TabBar } from "@/components/admin/tab-bar";
import { adminLogout } from "@/app/admin/actions";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
        <div className="label-upper">Admin · Chá de casa nova</div>
        <form action={adminLogout}>
          <button type="submit" className="text-sm font-bold text-inkmuted">Sair</button>
        </form>
      </header>
      <div className="flex flex-1 flex-col pb-2">{children}</div>
      <TabBar />
    </div>
  );
}
```

- [ ] **Step 5: Verificar e commitar**

Run: `npm run build` — Expected: limpo, rota `/admin` presente.

```bash
git add app/admin/page.tsx components/admin/admin-login-form.tsx "app/admin/(painel)/layout.tsx" components/admin/tab-bar.tsx
git commit -m "feat(admin): add login screen and panel layout with tab bar"
```

---

### Task 9: `/admin/resumo` (dashboard) `[opus]`

**Files:**
- Create: `app/admin/(painel)/resumo/page.tsx`, `components/admin/state-lists.tsx`

**Interfaces:**
- Consumes: `requireAdmin`/`getDashboard`/`DashboardData` (Task 4), `formatPhoneMask` (lib/format.ts).

- [ ] **Step 1: `components/admin/state-lists.tsx`** (client — seções recolhíveis)

```tsx
"use client";

import { useState } from "react";

export type StateSection = {
  key: string;
  title: string;
  count: number;
  entries: { id: string; name: string; detail: string | null }[];
};

export function StateLists({ sections }: { sections: StateSection[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      {sections.map((s) => (
        <div key={s.key} className="rounded-app border border-line">
          <button
            type="button"
            onClick={() => setOpen((o) => (o === s.key ? null : s.key))}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
            aria-expanded={open === s.key}
          >
            <span className="text-sm font-bold text-ink">{s.title}</span>
            <span className="font-label text-xs font-bold text-inkmuted">{s.count}</span>
          </button>
          {open === s.key && (
            <ul className="border-t border-line px-4 py-2">
              {s.entries.length === 0 && <li className="py-1.5 text-sm text-inkmuted">Ninguém aqui ainda.</li>}
              {s.entries.map((e) => (
                <li key={e.id} className="flex justify-between py-1.5 text-sm">
                  <span className="text-ink">{e.name}</span>
                  {e.detail && <span className="text-inkmuted">{e.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: `app/admin/(painel)/resumo/page.tsx`**

```tsx
import { StateLists, type StateSection } from "@/components/admin/state-lists";
import { getDashboard, requireAdmin } from "@/lib/admin-data";

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export default async function ResumoPage() {
  await requireAdmin();
  const data = await getDashboard();

  const sections: StateSection[] = [
    {
      key: "confirmed", title: "Confirmados", count: data.counts.confirmed,
      entries: data.byState.confirmed.map((g) => ({
        id: g.id, name: g.name, detail: g.confirmed_at ? shortDate(g.confirmed_at) : null,
      })),
    },
    {
      key: "declined", title: "Recusaram", count: data.counts.declined,
      entries: data.byState.declined.map((g) => ({ id: g.id, name: g.name, detail: null })),
    },
    {
      key: "pending", title: "Sem resposta", count: data.counts.pending,
      entries: data.byState.pending.map((g) => ({ id: g.id, name: g.name, detail: null })),
    },
  ];

  const withChoices = data.gifts.filter((g) => g.choosers.length > 0);
  const withoutChoices = data.gifts.filter((g) => g.choosers.length === 0);

  return (
    <main className="flex flex-col gap-6 px-5 py-6">
      <div className="grid grid-cols-3 gap-2">
        {sections.map((s) => (
          <div key={s.key} className="rounded-app border border-line p-3 text-center">
            <div className="font-display text-2xl font-semibold text-ink">{s.count}</div>
            <div className="mt-0.5 font-label text-[10px] font-bold uppercase tracking-[0.08em] text-inkmuted">
              {s.title}
            </div>
          </div>
        ))}
      </div>

      <StateLists sections={sections} />

      <section>
        <h2 className="label-upper pb-2">Presentes escolhidos</h2>
        <div className="flex flex-col gap-2">
          {withChoices.length === 0 && (
            <p className="text-sm text-inkmuted">Nenhum presente escolhido ainda.</p>
          )}
          {withChoices.map((g) => (
            <div key={g.id} className="rounded-app border border-line p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-ink">{g.name}</span>
                <span className={`font-label text-xs font-bold ${g.taken > g.totalLimit ? "text-red-600" : "text-inkmuted"}`}>
                  {g.taken} de {g.totalLimit} vagas{g.taken > g.totalLimit ? " · acima do limite" : ""}
                </span>
              </div>
              <ul className="mt-2">
                {g.choosers.map((c, i) => (
                  <li key={i} className="py-0.5 text-sm text-inkmuted">
                    {c.name}
                    {c.quantity > 1 ? ` ×${c.quantity}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {withoutChoices.length > 0 && (
            <p className="text-[13px] text-inkmuted">
              Sem escolhas ainda: {withoutChoices.map((g) => g.name).join(", ")}
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="label-upper pb-2">Atividade recente</h2>
        {data.activity.length === 0 ? (
          <p className="text-sm text-inkmuted">Nada por aqui ainda.</p>
        ) : (
          <ul className="flex flex-col">
            {data.activity.map((e, i) => (
              <li key={i} className="flex justify-between border-b border-line py-2 text-sm last:border-0">
                <span className="text-ink">{e.text}</span>
                <span className="shrink-0 pl-3 text-inkmuted">{shortDate(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
```

- [ ] **Step 3: Verificar e commitar**

Run: `npm run build` — Expected: limpo, rota `/admin/resumo` presente.

```bash
git add "app/admin/(painel)/resumo/page.tsx" components/admin/state-lists.tsx
git commit -m "feat(admin): add dashboard with counters, gift choices and activity"
```

---

### Task 10: `/admin/convidados` (lista + formulários) `[sonnet]`

**Files:**
- Create: `app/admin/(painel)/convidados/page.tsx`, `app/admin/(painel)/convidados/novo/page.tsx`, `app/admin/(painel)/convidados/[id]/page.tsx`, `components/admin/guest-list.tsx`, `components/admin/guest-form.tsx`, `components/admin/confirm-submit.tsx`

**Interfaces:**
- Consumes: `getGuestsGrouped`/`getGuest`/`getGroups`/`requireAdmin` (Task 4), `saveGuest`/`SaveGuestState`/`deleteGuest`/`saveGroup`/`deleteGroup` (Task 5), `formatPhoneMask` (lib/format.ts).
- Produces: `ConfirmSubmit` (botão de submit com `confirm()` — reutilizado na Task 11).

- [ ] **Step 1: `components/admin/confirm-submit.tsx`**

```tsx
"use client";

export function ConfirmSubmit({ message, label, className }: { message: string; label: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className ?? "text-sm font-bold text-red-600"}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
```

- [ ] **Step 2: `components/admin/guest-list.tsx`** (client — busca por nome)

```tsx
"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteGroup, saveGroup } from "@/app/admin/actions";
import { formatPhoneMask, normalizeName } from "@/lib/format";
import { ConfirmSubmit } from "./confirm-submit";

export type GuestEntry = { id: string; name: string; phone: string; state: "confirmed" | "declined" | "pending" };
export type GroupEntry = { id: string | null; name: string; guests: GuestEntry[] };

const BADGE = {
  confirmed: { label: "Confirmado", cls: "text-brand" },
  declined: { label: "Recusou", cls: "text-red-600" },
  pending: { label: "Sem resposta", cls: "text-inkmuted" },
} as const;

export function GuestList({ groups }: { groups: GroupEntry[] }) {
  const [query, setQuery] = useState("");
  const q = normalizeName(query);
  const filtered = groups
    .map((g) => ({ ...g, guests: g.guests.filter((gu) => !q || normalizeName(gu.name).includes(q)) }))
    .filter((g) => g.guests.length > 0 || !q);

  return (
    <div className="flex flex-col gap-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar por nome…"
        aria-label="Buscar convidado"
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      {filtered.map((group) => (
        <section key={group.id ?? "none"} className="rounded-app border border-line">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="label-upper">{group.name}</span>
            {group.id && (
              <div className="flex items-center gap-3">
                <form
                  action={saveGroup}
                  onSubmit={(e) => {
                    const name = window.prompt("Novo nome do grupo:", group.name);
                    if (!name) e.preventDefault();
                    else (e.currentTarget.elements.namedItem("name") as HTMLInputElement).value = name;
                  }}
                >
                  <input type="hidden" name="id" value={group.id} />
                  <input type="hidden" name="name" defaultValue={group.name} />
                  <button type="submit" className="text-xs font-bold text-inkmuted">Renomear</button>
                </form>
                <form action={deleteGroup}>
                  <input type="hidden" name="id" value={group.id} />
                  <ConfirmSubmit
                    message="Excluir o grupo? Os convidados dele ficam sem grupo."
                    label="Excluir"
                    className="text-xs font-bold text-red-600"
                  />
                </form>
              </div>
            )}
          </div>
          <ul>
            {group.guests.map((gu) => (
              <li key={gu.id} className="border-b border-line last:border-0">
                <Link href={`/admin/convidados/${gu.id}`} className="flex items-center justify-between px-4 py-3">
                  <span>
                    <span className="block text-sm font-bold text-ink">{gu.name}</span>
                    <span className="block text-[13px] text-inkmuted">{formatPhoneMask(gu.phone)}</span>
                  </span>
                  <span className={`font-label text-[10.5px] font-bold uppercase tracking-[0.08em] ${BADGE[gu.state].cls}`}>
                    {BADGE[gu.state].label}
                  </span>
                </Link>
              </li>
            ))}
            {group.guests.length === 0 && (
              <li className="px-4 py-3 text-sm text-inkmuted">Grupo vazio.</li>
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: `components/admin/guest-form.tsx`**

```tsx
"use client";

import { useActionState, useState } from "react";
import { deleteGuest, saveGuest, type SaveGuestState } from "@/app/admin/actions";
import { formatPhoneMask } from "@/lib/format";
import { ConfirmSubmit } from "./confirm-submit";

const initial: SaveGuestState = { error: null };

export type GuestFormData = {
  id: string | null;
  name: string;
  phone: string;
  groupId: string | null;
  answered: boolean;
  duplicatePhoneOf: string | null;
};

export function GuestForm({ guest, groups }: { guest: GuestFormData; groups: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(saveGuest, initial);
  const [phone, setPhone] = useState(formatPhoneMask(guest.phone));
  const [groupChoice, setGroupChoice] = useState(guest.groupId ?? "");

  const inputCls =
    "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {guest.id && <input type="hidden" name="id" value={guest.id} />}
      <div>
        <label htmlFor="name" className="label-upper">Nome</label>
        <input id="name" name="name" defaultValue={guest.name} className={inputCls} />
      </div>
      <div>
        <label htmlFor="phone" className="label-upper">Telefone</label>
        <input
          id="phone" name="phone" inputMode="tel" value={phone}
          onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
          placeholder="(00) 00000-0000" className={inputCls}
        />
        {guest.duplicatePhoneOf && (
          <p className="mt-1 text-[12.5px] text-inkmuted">
            Este telefone também é de {guest.duplicatePhoneOf} — ok para casais, o login usa nome + telefone.
          </p>
        )}
      </div>
      <div>
        <label htmlFor="groupId" className="label-upper">Grupo</label>
        <select
          id="groupId" name="groupId" value={groupChoice}
          onChange={(e) => setGroupChoice(e.target.value)} className={inputCls}
        >
          <option value="">Sem grupo</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
          <option value="__new__">Novo grupo…</option>
        </select>
        {groupChoice === "__new__" && (
          <input
            name="newGroupName" placeholder="Nome do novo grupo"
            className={inputCls} aria-label="Nome do novo grupo"
          />
        )}
      </div>
      {guest.answered && (
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" name="resetAnswer" className="h-4 w-4 accent-[#5d77a4]" />
          Zerar resposta (volta para “Sem resposta”; mantém os presentes escolhidos)
        </label>
      )}
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Salvando…" : "Salvar"}
      </button>
    </form>
  );
}
```

O componente exportado envolve o form principal e, quando `guest.id` existe, um form separado de exclusão (forms aninhados são inválidos em HTML). Estrutura final do arquivo — o `return` do componente é:

```tsx
  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
        {/* ...todo o conteúdo acima até o botão Salvar... */}
      </form>
      {guest.id && (
        <form action={deleteGuest} className="mt-3">
          <input type="hidden" name="id" value={guest.id} />
          <ConfirmSubmit
            message="Excluir este convidado? As escolhas de presente dele também serão apagadas."
            label="Excluir convidado"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </>
  );
```

- [ ] **Step 4: Páginas**

`app/admin/(painel)/convidados/page.tsx`:

```tsx
import Link from "next/link";
import { GuestList, type GroupEntry } from "@/components/admin/guest-list";
import { getGuestsGrouped, requireAdmin } from "@/lib/admin-data";

export default async function ConvidadosPage() {
  await requireAdmin();
  const { groups } = await getGuestsGrouped();
  const entries: GroupEntry[] = groups.map((g) => ({
    id: g.id,
    name: g.name,
    guests: g.guests.map((gu) => ({
      id: gu.id,
      name: gu.name,
      phone: gu.phone,
      state: gu.confirmed_at ? "confirmed" : gu.declined_at ? "declined" : "pending",
    })),
  }));
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Convidados</h1>
        <Link href="/admin/convidados/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-inkmuted">Nenhum convidado ainda. Toque em “+ Novo” para começar a lista.</p>
      ) : (
        <GuestList groups={entries} />
      )}
    </main>
  );
}
```

`app/admin/(painel)/convidados/novo/page.tsx`:

```tsx
import Link from "next/link";
import { GuestForm } from "@/components/admin/guest-form";
import { getGroups, requireAdmin } from "@/lib/admin-data";

export default async function NovoConvidadoPage() {
  await requireAdmin();
  const groups = await getGroups();
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo convidado</h1>
      <GuestForm
        guest={{ id: null, name: "", phone: "", groupId: null, answered: false, duplicatePhoneOf: null }}
        groups={groups}
      />
    </main>
  );
}
```

`app/admin/(painel)/convidados/[id]/page.tsx`:

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuestForm } from "@/components/admin/guest-form";
import { getGroups, getGuest, requireAdmin } from "@/lib/admin-data";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EditarConvidadoPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const guest = await getGuest(id);
  if (!guest) notFound();
  const groups = await getGroups();
  const { data: samePhone } = await createAdminClient()
    .from("guests").select("name").eq("phone", guest.phone).neq("id", guest.id).limit(1);
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{guest.name}</h1>
      <GuestForm
        guest={{
          id: guest.id,
          name: guest.name,
          phone: guest.phone,
          groupId: guest.group_id,
          answered: Boolean(guest.confirmed_at || guest.declined_at),
          duplicatePhoneOf: samePhone?.[0]?.name ?? null,
        }}
        groups={groups}
      />
    </main>
  );
}
```

Nota (`params` como Promise): nesta versão do Next os `params` de página são assíncronos — conferir `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md` se o build reclamar.

- [ ] **Step 5: Verificar e commitar**

Run: `npm run build` — Expected: limpo, rotas `/admin/convidados`, `/admin/convidados/novo`, `/admin/convidados/[id]` presentes.

```bash
git add "app/admin/(painel)/convidados" components/admin/guest-list.tsx components/admin/guest-form.tsx components/admin/confirm-submit.tsx
git commit -m "feat(admin): add guest and group management screens"
```

---

### Task 11: `/admin/presentes` (lista + formulários + categorias) `[sonnet]`

**Files:**
- Create: `app/admin/(painel)/presentes/page.tsx`, `app/admin/(painel)/presentes/novo/page.tsx`, `app/admin/(painel)/presentes/[id]/page.tsx`, `components/admin/gift-form.tsx`, `components/admin/category-manager.tsx`

**Interfaces:**
- Consumes: `getGiftsAdmin`/`getGift`/`getCategories`/`requireAdmin` (Task 4), `saveGift`/`SaveGiftState`/`deleteGift`/`saveCategory`/`deleteCategory`/`moveCategory` (Task 6), `uploadImage`/`UploadState` (Task 7), `ConfirmSubmit` (Task 10), `formatPrice` (lib/format.ts).

- [ ] **Step 1: `components/admin/category-manager.tsx`**

```tsx
"use client";

import { deleteCategory, moveCategory, saveCategory } from "@/app/admin/actions";
import { ConfirmSubmit } from "./confirm-submit";

export function CategoryManager({ categories }: { categories: { id: string; name: string }[] }) {
  return (
    <section className="rounded-app border border-line">
      <div className="border-b border-line px-4 py-2.5">
        <span className="label-upper">Categorias</span>
      </div>
      <ul>
        {categories.map((c, i) => (
          <li key={c.id} className="flex items-center justify-between border-b border-line px-4 py-2.5 last:border-0">
            <span className="text-sm font-bold text-ink">{c.name}</span>
            <span className="flex items-center gap-3">
              <form action={moveCategory}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="direction" value="up" />
                <button type="submit" disabled={i === 0} className="text-inkmuted disabled:opacity-30" aria-label={`Subir ${c.name}`}>↑</button>
              </form>
              <form action={moveCategory}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="direction" value="down" />
                <button type="submit" disabled={i === categories.length - 1} className="text-inkmuted disabled:opacity-30" aria-label={`Descer ${c.name}`}>↓</button>
              </form>
              <form
                action={saveCategory}
                onSubmit={(e) => {
                  const name = window.prompt("Novo nome da categoria:", c.name);
                  if (!name) e.preventDefault();
                  else (e.currentTarget.elements.namedItem("name") as HTMLInputElement).value = name;
                }}
              >
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="name" defaultValue={c.name} />
                <button type="submit" className="text-xs font-bold text-inkmuted">Renomear</button>
              </form>
              <form action={deleteCategory}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmSubmit
                  message="Excluir a categoria? Os presentes dela ficam sem categoria."
                  label="Excluir"
                  className="text-xs font-bold text-red-600"
                />
              </form>
            </span>
          </li>
        ))}
      </ul>
      <form
        action={saveCategory}
        className="flex gap-2 border-t border-line p-3"
      >
        <input
          name="name" placeholder="Nova categoria…" aria-label="Nome da nova categoria"
          className="flex-1 rounded-app border-[1.5px] border-line px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <button type="submit" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">Criar</button>
      </form>
    </section>
  );
}
```

- [ ] **Step 2: `components/admin/gift-form.tsx`**

Comportamento: campos controlados só onde preciso; upload de foto usa `useActionState(uploadImage)` num form PRÓPRIO (fora do form principal) e injeta a URL retornada num estado compartilhado exibido como preview + `<input type="hidden" name="imageUrl">` no form principal; campo alternativo de URL externa sobrescreve o mesmo estado.

```tsx
"use client";

import { useActionState, useEffect, useState } from "react";
import { deleteGift, saveGift, uploadImage, type SaveGiftState, type UploadState } from "@/app/admin/actions";
import { ConfirmSubmit } from "./confirm-submit";

const initialSave: SaveGiftState = { error: null };
const initialUpload: UploadState = { error: null, url: null };

export type GiftFormData = {
  id: string | null;
  name: string;
  description: string;
  priceReais: string;
  storeUrl: string;
  categoryId: string | null;
  totalLimit: number;
  maxPerGuest: number;
  isActive: boolean;
  imageUrl: string | null;
  taken: number;
};

export function GiftForm({ gift, categories }: { gift: GiftFormData; categories: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(saveGift, initialSave);
  const [upload, uploadAction, uploading] = useActionState(uploadImage, initialUpload);
  const [imageUrl, setImageUrl] = useState(gift.imageUrl ?? "");
  const [totalLimit, setTotalLimit] = useState(gift.totalLimit);

  useEffect(() => {
    if (upload.url) setImageUrl(upload.url);
  }, [upload.url]);

  const inputCls =
    "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-5">
      <section>
        <span className="label-upper">Foto</span>
        {imageUrl && (
          <div className="mt-2 h-36 overflow-hidden rounded-app border border-line bg-softbg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="Prévia da foto" className="h-full w-full object-cover" />
          </div>
        )}
        <form action={uploadAction} className="mt-2 flex items-center gap-2">
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp" className="flex-1 text-sm" aria-label="Enviar foto" />
          <button type="submit" disabled={uploading} className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
            {uploading ? "Enviando…" : "Enviar"}
          </button>
        </form>
        {upload.error && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">{upload.error}</p>}
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="…ou cole uma URL de imagem"
          aria-label="URL da imagem"
          className={inputCls}
        />
      </section>

      <form action={formAction} className="flex flex-col gap-4">
        {gift.id && <input type="hidden" name="id" value={gift.id} />}
        <input type="hidden" name="imageUrl" value={imageUrl} />
        <div>
          <label htmlFor="name" className="label-upper">Nome</label>
          <input id="name" name="name" defaultValue={gift.name} className={inputCls} />
        </div>
        <div>
          <label htmlFor="description" className="label-upper">Descrição (opcional)</label>
          <input id="description" name="description" defaultValue={gift.description} className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="price" className="label-upper">Preço (R$, opcional)</label>
            <input id="price" name="price" inputMode="decimal" defaultValue={gift.priceReais} placeholder="250 ou 99,90" className={inputCls} />
          </div>
          <div>
            <label htmlFor="categoryId" className="label-upper">Categoria</label>
            <select id="categoryId" name="categoryId" defaultValue={gift.categoryId ?? ""} className={inputCls}>
              <option value="">Sem categoria</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="storeUrl" className="label-upper">Link da loja (opcional)</label>
          <input id="storeUrl" name="storeUrl" inputMode="url" defaultValue={gift.storeUrl} placeholder="https://…" className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="totalLimit" className="label-upper">Limite total</label>
            <input
              id="totalLimit" name="totalLimit" type="number" min={1} value={totalLimit}
              onChange={(e) => setTotalLimit(Number(e.target.value))} className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="maxPerGuest" className="label-upper">Máx. por convidado</label>
            <input id="maxPerGuest" name="maxPerGuest" type="number" min={1} defaultValue={gift.maxPerGuest} className={inputCls} />
          </div>
        </div>
        {gift.taken > 0 && totalLimit < gift.taken && (
          <p className="text-[12.5px] font-semibold text-red-600">
            Atenção: já foram escolhidas {gift.taken} unidades — limite abaixo disso deixa o presente “acima do limite”.
          </p>
        )}
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" name="isActive" defaultChecked={gift.isActive} className="h-4 w-4 accent-[#5d77a4]" />
          Ativo (aparece para os convidados)
        </label>
        {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar"}
        </button>
      </form>

      {gift.id && (
        <form action={deleteGift}>
          <input type="hidden" name="id" value={gift.id} />
          <ConfirmSubmit
            message="Excluir este presente? As escolhas já feitas também serão apagadas."
            label="Excluir presente"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Páginas**

`app/admin/(painel)/presentes/page.tsx`:

```tsx
import Link from "next/link";
import { CategoryManager } from "@/components/admin/category-manager";
import { getCategories, getGiftsAdmin, requireAdmin } from "@/lib/admin-data";

export default async function PresentesPage() {
  await requireAdmin();
  const [{ sections }, categories] = await Promise.all([getGiftsAdmin(), getCategories()]);
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Presentes</h1>
        <Link href="/admin/presentes/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo
        </Link>
      </div>
      {sections.length === 0 && (
        <p className="text-sm text-inkmuted">Nenhum presente ainda. Toque em “+ Novo” para começar a lista.</p>
      )}
      {sections.map((section) => (
        <section key={section.title ?? "all"}>
          {section.title && <h2 className="label-upper pb-2">{section.title}</h2>}
          <ul className="flex flex-col gap-2">
            {section.gifts.map((g) => (
              <li key={g.id}>
                <Link href={`/admin/presentes/${g.id}`} className="flex items-center gap-3 rounded-app border border-line p-3">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-softbg">
                    {g.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.image_url} alt="" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold text-ink">{g.name}</span>
                    <span className={`block text-[12.5px] ${g.taken > g.total_limit ? "text-red-600" : "text-inkmuted"}`}>
                      {g.taken} de {g.total_limit} escolhidos
                    </span>
                  </span>
                  {!g.is_active && (
                    <span className="font-label text-[10px] font-bold uppercase tracking-[0.08em] text-inkmuted">Inativo</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <CategoryManager categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
    </main>
  );
}
```

`app/admin/(painel)/presentes/novo/page.tsx`:

```tsx
import Link from "next/link";
import { GiftForm } from "@/components/admin/gift-form";
import { getCategories, requireAdmin } from "@/lib/admin-data";

export default async function NovoPresentePage() {
  await requireAdmin();
  const categories = await getCategories();
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/presentes" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo presente</h1>
      <GiftForm
        gift={{
          id: null, name: "", description: "", priceReais: "", storeUrl: "",
          categoryId: null, totalLimit: 1, maxPerGuest: 1, isActive: true, imageUrl: null, taken: 0,
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </main>
  );
}
```

`app/admin/(painel)/presentes/[id]/page.tsx`:

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { GiftForm } from "@/components/admin/gift-form";
import { getCategories, getGift, requireAdmin } from "@/lib/admin-data";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EditarPresentePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const gift = await getGift(id);
  if (!gift) notFound();
  const categories = await getCategories();
  const { data: selections } = await createAdminClient()
    .from("gift_selections").select("quantity").eq("gift_id", gift.id);
  const taken = (selections ?? []).reduce((sum, s) => sum + s.quantity, 0);
  return (
    <main className="flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/presentes" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{gift.name}</h1>
      <GiftForm
        gift={{
          id: gift.id,
          name: gift.name,
          description: gift.description ?? "",
          priceReais: gift.price_cents != null ? String(gift.price_cents / 100).replace(".", ",") : "",
          storeUrl: gift.store_url ?? "",
          categoryId: gift.category_id,
          totalLimit: gift.total_limit,
          maxPerGuest: gift.max_per_guest,
          isActive: gift.is_active,
          imageUrl: gift.image_url,
          taken,
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </main>
  );
}
```

- [ ] **Step 4: Verificar e commitar**

Run: `npm run build` — Expected: limpo, rotas `/admin/presentes`, `/admin/presentes/novo`, `/admin/presentes/[id]` presentes. `npm test` continua verde.

```bash
git add "app/admin/(painel)/presentes" components/admin/gift-form.tsx components/admin/category-manager.tsx
git commit -m "feat(admin): add gift and category management screens with upload"
```

---

### Task 12: `/admin/evento` (configurações) `[sonnet]`

**Files:**
- Create: `app/admin/(painel)/evento/page.tsx`, `components/admin/event-settings-form.tsx`, `components/admin/site-photo-form.tsx`, `components/admin/password-form.tsx`

**Interfaces:**
- Consumes: `getSettings`/`siteText` (lib/guest-data.ts), `requireAdmin` (Task 4), `saveEventSettings`/`saveSiteTexts`/`saveSitePhoto`/`uploadImage`/`SettingsState`/`UploadState` (Task 7), `changeAdminPassword`/`PasswordState` (Task 2).

- [ ] **Step 1: `components/admin/event-settings-form.tsx`** (evento + textos, dois forms com useActionState)

```tsx
"use client";

import { useActionState } from "react";
import { saveEventSettings, saveSiteTexts, type SettingsState } from "@/app/admin/actions";

const initial: SettingsState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

function Feedback({ state }: { state: SettingsState }) {
  if (state.error) return <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>;
  return null;
}

export type EventDefaults = {
  eventDate: string; eventTime: string; address: string; mapsUrl: string; rsvpDeadline: string;
  coupleNames: string; welcomeText: string; message: string;
};

export function EventSettingsForm({ defaults }: { defaults: EventDefaults }) {
  const [eventState, eventAction, eventPending] = useActionState(saveEventSettings, initial);
  const [textState, textAction, textPending] = useActionState(saveSiteTexts, initial);

  return (
    <div className="flex flex-col gap-6">
      <form action={eventAction} className="flex flex-col gap-4">
        <h2 className="label-upper">Evento</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="eventDate" className="label-upper">Data</label>
            <input id="eventDate" name="eventDate" type="date" defaultValue={defaults.eventDate} className={inputCls} />
          </div>
          <div>
            <label htmlFor="eventTime" className="label-upper">Hora</label>
            <input id="eventTime" name="eventTime" type="time" defaultValue={defaults.eventTime} className={inputCls} />
          </div>
        </div>
        <div>
          <label htmlFor="address" className="label-upper">Endereço</label>
          <input id="address" name="address" defaultValue={defaults.address} className={inputCls} />
        </div>
        <div>
          <label htmlFor="mapsUrl" className="label-upper">Link do Maps (opcional)</label>
          <input id="mapsUrl" name="mapsUrl" inputMode="url" defaultValue={defaults.mapsUrl} placeholder="https://maps.app.goo.gl/…" className={inputCls} />
        </div>
        <div>
          <label htmlFor="rsvpDeadline" className="label-upper">Confirmar até</label>
          <input id="rsvpDeadline" name="rsvpDeadline" type="date" defaultValue={defaults.rsvpDeadline} className={inputCls} />
        </div>
        <Feedback state={eventState} />
        <button type="submit" disabled={eventPending} className="btn-primary">
          {eventPending ? "Salvando…" : "Salvar evento"}
        </button>
      </form>

      <form action={textAction} className="flex flex-col gap-4 border-t border-line pt-6">
        <h2 className="label-upper">Textos do site</h2>
        <div>
          <label htmlFor="coupleNames" className="label-upper">Nomes do casal</label>
          <input id="coupleNames" name="coupleNames" defaultValue={defaults.coupleNames} placeholder="Guilherme & Emanuelly" className={inputCls} />
        </div>
        <div>
          <label htmlFor="welcomeText" className="label-upper">Boas-vindas</label>
          <input id="welcomeText" name="welcomeText" defaultValue={defaults.welcomeText} className={inputCls} />
        </div>
        <div>
          <label htmlFor="message" className="label-upper">Recado do casal</label>
          <textarea id="message" name="message" defaultValue={defaults.message} rows={3} className={inputCls} />
        </div>
        <Feedback state={textState} />
        <button type="submit" disabled={textPending} className="btn-primary">
          {textPending ? "Salvando…" : "Salvar textos"}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: `components/admin/site-photo-form.tsx`**

```tsx
"use client";

import { useActionState, useEffect, useState } from "react";
import { saveSitePhoto, uploadImage, type SettingsState, type UploadState } from "@/app/admin/actions";

const initialSave: SettingsState = { error: null, ok: false };
const initialUpload: UploadState = { error: null, url: null };

export function SitePhotoForm({ field, label, currentUrl }: {
  field: "hero_image_url" | "home_image_url";
  label: string;
  currentUrl: string | null;
}) {
  const [saveState, saveAction, saving] = useActionState(saveSitePhoto, initialSave);
  const [upload, uploadAction, uploading] = useActionState(uploadImage, initialUpload);
  const [url, setUrl] = useState(currentUrl ?? "");

  useEffect(() => {
    if (upload.url) setUrl(upload.url);
  }, [upload.url]);

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-5">
      <h2 className="label-upper">{label}</h2>
      {url && (
        <div className="h-32 overflow-hidden rounded-app border border-line bg-softbg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Prévia — ${label}`} className="h-full w-full object-cover" />
        </div>
      )}
      <form action={uploadAction} className="flex items-center gap-2">
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp" className="flex-1 text-sm" aria-label={`Enviar ${label}`} />
        <button type="submit" disabled={uploading} className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
          {uploading ? "Enviando…" : "Enviar"}
        </button>
      </form>
      {upload.error && <p role="alert" className="text-sm font-semibold text-red-600">{upload.error}</p>}
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="…ou cole uma URL de imagem"
        aria-label={`URL — ${label}`}
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      <form action={saveAction}>
        <input type="hidden" name="field" value={field} />
        <input type="hidden" name="url" value={url} />
        <input type="hidden" name="oldUrl" value={currentUrl ?? ""} />
        {saveState.error && <p role="alert" className="text-sm font-semibold text-red-600">{saveState.error}</p>}
        {saveState.ok && <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>}
        <button type="submit" disabled={saving} className="btn-ghost mt-2">
          {saving ? "Salvando…" : "Salvar foto"}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 3: `components/admin/password-form.tsx`**

```tsx
"use client";

import { useActionState } from "react";
import { changeAdminPassword, type PasswordState } from "@/app/admin/actions";

const initial: PasswordState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export function PasswordForm() {
  const [state, formAction, pending] = useActionState(changeAdminPassword, initial);
  return (
    <form action={formAction} className="flex flex-col gap-4 border-t border-line pt-5">
      <h2 className="label-upper">Trocar senha</h2>
      <div>
        <label htmlFor="current" className="label-upper">Senha atual</label>
        <input id="current" name="current" type="password" autoComplete="current-password" className={inputCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="next" className="label-upper">Nova senha</label>
          <input id="next" name="next" type="password" autoComplete="new-password" className={inputCls} />
        </div>
        <div>
          <label htmlFor="confirm" className="label-upper">Confirmar</label>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" className={inputCls} />
        </div>
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-semibold text-brand">Senha alterada ✓</p>}
      <button type="submit" disabled={pending} className="btn-ghost">
        {pending ? "Salvando…" : "Trocar senha"}
      </button>
    </form>
  );
}
```

- [ ] **Step 4: `app/admin/(painel)/evento/page.tsx`**

```tsx
import { EventSettingsForm } from "@/components/admin/event-settings-form";
import { PasswordForm } from "@/components/admin/password-form";
import { SitePhotoForm } from "@/components/admin/site-photo-form";
import { requireAdmin } from "@/lib/admin-data";
import { getSettings, siteText } from "@/lib/guest-data";

export default async function EventoPage() {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <main className="flex flex-col gap-6 px-5 py-6">
      <h1 className="font-display text-xl font-semibold text-ink">Evento e site</h1>
      <EventSettingsForm
        defaults={{
          eventDate: settings?.event_date ?? "",
          eventTime: settings?.event_time?.slice(0, 5) ?? "",
          address: settings?.address ?? "",
          mapsUrl: settings?.maps_url ?? "",
          rsvpDeadline: settings?.rsvp_deadline ?? "",
          coupleNames: siteText(settings, "couple_names") ?? "",
          welcomeText: siteText(settings, "welcome_text") ?? "",
          message: siteText(settings, "message") ?? "",
        }}
      />
      <SitePhotoForm field="hero_image_url" label="Foto do login" currentUrl={settings?.hero_image_url ?? null} />
      <SitePhotoForm field="home_image_url" label="Foto da home" currentUrl={settings?.home_image_url ?? null} />
      <PasswordForm />
    </main>
  );
}
```

- [ ] **Step 5: Verificar e commitar**

Run: `npm run build` — Expected: limpo, rota `/admin/evento` presente.

```bash
git add "app/admin/(painel)/evento" components/admin/event-settings-form.tsx components/admin/site-photo-form.tsx components/admin/password-form.tsx
git commit -m "feat(admin): add event settings screen with photos and password change"
```

---

### Task 13: Verificação de ponta a ponta do admin `[opus]`

**Files:**
- Nenhum novo (correções pequenas commitadas à parte como `fix:`).

**Pré-requisito (CONTROLADOR, não o subagente):** o hash bcrypt da senha inicial já deve estar gravado em `settings.admin_password_hash` (o controlador faz isso fora do plano, sem materializar a senha em arquivo).

- [ ] **Step 1: Testes e build**

Run: `npm test` (todas as suítes) e `npm run build`. Expected: verdes.

- [ ] **Step 2: Conferir o hash do admin**

`mcp__supabase__execute_sql`: `select admin_password_hash is not null as has_hash, length(admin_password_hash) as len from public.settings;`
Expected: `has_hash = true`, `len ≈ 60` (formato bcrypt `$2…`). Se `false`: PARE e reporte BLOCKED (o controlador precisa semear o hash).

- [ ] **Step 3: Rotas protegidas (dev server + curl)**

Run (background): `npm run dev`. Depois:

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin            # Expected: 200
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin/resumo     # Expected: 307 (sem sessão)
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin/convidados # Expected: 307
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin/presentes  # Expected: 307
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin/evento     # Expected: 307
curl -s http://localhost:3000/admin | grep -o "Administração"                 # Expected: encontra
```

- [ ] **Step 4: CRUD e fluxos direto no banco (validando o que as actions fazem)**

Simular via `mcp__supabase__execute_sql` o ciclo que as actions executam, verificando triggers/cascades no caminho (cada statement separado; prefixo `_adm_` nos dados):

```sql
insert into public.guest_groups (name) values ('_adm_grupo');
insert into public.guests (group_id, name, phone)
select id, '_adm_convidado', '11955554444' from public.guest_groups where name = '_adm_grupo';
insert into public.gift_categories (name, sort_order) values ('_adm_cat', 999);
insert into public.gifts (name, category_id, total_limit, max_per_guest)
select '_adm_gift', id, 2, 2 from public.gift_categories where name = '_adm_cat';
```

Escolha + troca de quantidade (atividade deve refletir `updated_at`):

```sql
select public.select_gift(
  (select id from public.guests where name='_adm_convidado'),
  (select id from public.gifts where name='_adm_gift'), 1);
select public.select_gift(
  (select id from public.guests where name='_adm_convidado'),
  (select id from public.gifts where name='_adm_gift'), 2);
select quantity, (updated_at > created_at) as activity_ok from public.gift_selections;
```

Expected: `quantity = 2`, `activity_ok = true`.

Excluir categoria (presente fica sem categoria) e excluir convidado (seleções somem):

```sql
delete from public.gift_categories where name='_adm_cat';
select category_id from public.gifts where name='_adm_gift';
```

Expected: `category_id = null`.

```sql
delete from public.guests where name='_adm_convidado';
select count(*) from public.gift_selections;
```

Expected: `0`.

- [ ] **Step 5: Limpar TUDO**

```sql
delete from public.gifts where name='_adm_gift';
delete from public.guest_groups where name='_adm_grupo';
select (select count(*) from public.guests)
     + (select count(*) from public.gifts)
     + (select count(*) from public.gift_categories)
     + (select count(*) from public.guest_groups) as total;
```

Expected: `total = 0`. Parar o dev server.

- [ ] **Step 6: Relatar**

Reportar cada verificação. O passeio visual (login com a senha real, upload de foto de verdade pelo formulário, navegação nas abas) fica para o usuário — recomendar `npm run dev`.
