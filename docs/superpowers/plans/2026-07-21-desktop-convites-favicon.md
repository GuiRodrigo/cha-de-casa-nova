# Desktop, Convites & Favicon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o spec `docs/superpowers/specs/2026-07-21-desktop-convites-favicon-design.md`: desktop full-screen (convidado + admin), convites automáticos no lugar de grupos, favicon configurável e frase do login editável.

**Architecture:** Desktop só com CSS responsivo (classe `.shell` 480→672px, full-bleed nos heros, `md:` breakpoints); convites via migration (group_id NOT NULL + cascade) e formulário dinâmico único com action `saveConvite`; favicon/frase via settings + `generateMetadata()`.

**Tech Stack:** os mesmos do projeto. MCP do Supabase para migration/tipos.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-21-desktop-convites-favicon-design.md`. Celular deve ficar PIXEL-IDÊNTICO ao atual — mudanças visuais só em `md:+`.
- Migrations: arquivo idêntico ao aplicado; `name` = filename sem extensão; dados de teste limpos na mesma task.
- IMPORTANTE (ordem de remoção): as actions/consultas antigas de grupos (`saveGuest`, `deleteGuest`, `saveGroup`, `deleteGroup`, `getGuestsGrouped`, `getGuest`, `getGroups`) e os componentes `guest-list.tsx`/`guest-form.tsx` só são REMOVIDOS na Task 6, junto com a UI nova — nunca antes (o build quebraria).
- Roteamento de modelo (CLAUDE.md): Tasks 1–4, 7 → `[sonnet]`; Tasks 5, 6, 8 → `[opus]`.
- Ao editar arquivos existentes: Read antes; os trechos "antes" abaixo vêm do código real — se divergirem minimamente (espaços), adaptar mantendo a intenção; se divergirem estruturalmente, PARE e reporte BLOCKED.

---

### Task 1: Migration convites + favicon + tipos `[sonnet]`

**Files:**
- Create: `supabase/migrations/20260721130001_make_invites_mandatory.sql`
- Modify: `lib/supabase/types.ts` (regenerado)

**Interfaces:**
- Produces: `guests.group_id` NOT NULL com FK `on delete cascade`; `settings.favicon_url text null`; tipos atualizados (`group_id: string` não-nulo no Row).

- [ ] **Step 1: Migration**

```sql
alter table public.guests
  drop constraint guests_group_id_fkey,
  alter column group_id set not null,
  add constraint guests_group_id_fkey
    foreign key (group_id) references public.guest_groups (id) on delete cascade;

alter table public.settings add column favicon_url text;
```

- [ ] **Step 2: Aplicar via MCP**

`mcp__supabase__apply_migration` com `name: "20260721130001_make_invites_mandatory"`. Expected: sucesso (tabela vazia).

- [ ] **Step 3: Verificar (com limpeza)**

`mcp__supabase__execute_sql` — NOT NULL rejeita convidado sem convite:

```sql
insert into public.guests (name, phone) values ('_t_solto', '11900000001');
```

Expected: ERRO not-null em `group_id`. Cascade funciona:

```sql
insert into public.guest_groups (name) values ('_t_convite');
insert into public.guests (group_id, name, phone)
select id, '_t_membro', '11900000002' from public.guest_groups where name = '_t_convite';
delete from public.guest_groups where name = '_t_convite';
select count(*) from public.guests;
```

Expected: `0` (convidado sumiu junto). Conferir favicon: `select favicon_url from public.settings;` → 1 linha, `null`.

- [ ] **Step 4: Regenerar tipos**

`mcp__supabase__generate_typescript_types` → sobrescrever `lib/supabase/types.ts`. Run: `npx tsc --noEmit`.
Expected: PODE falhar onde o código trata `group_id` como nullable (`lib/guest-data.ts` tem `if (guest.group_id)`) — isso NÃO é erro de tsc (checagem de truthiness de string compila); se o tsc acusar algo, PARE e reporte BLOCKED com o erro. Se limpo, seguir.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260721130001_make_invites_mandatory.sql lib/supabase/types.ts
git commit -m "feat(db): make invites mandatory with cascade and add favicon_url"
```

---

### Task 2: Desktop do site do convidado `[sonnet]`

**Files:**
- Modify: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/convite/page.tsx`, `components/guest/info-card.tsx`, `app/presenca/page.tsx`, `app/presentes/page.tsx`, `components/guest/gift-grid.tsx`, `app/confirmacao/page.tsx`, `components/guest/fixed-cta.tsx`

**Interfaces:**
- Produces: classe `.shell` (usada também nas Tasks 3 e 6).

- [ ] **Step 1: `.shell` no `globals.css`**

Acrescentar ao final do bloco `@layer components` existente:

```css
  .shell {
    @apply mx-auto w-full max-w-[30rem] md:max-w-2xl;
  }
```

- [ ] **Step 2: `app/layout.tsx` — remover a moldura**

Substituir o `<body>` e o wrapper:

Antes:
```tsx
      <body className="min-h-dvh bg-canvas text-ink">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-white shadow-[0_0_60px_rgba(45,45,70,0.12)]">
          {children}
        </div>
      </body>
```

Depois:
```tsx
      <body className="min-h-dvh bg-white text-ink">
        <div className="flex min-h-dvh flex-col">{children}</div>
      </body>
```

- [ ] **Step 3: Login `app/page.tsx`**

O hero já fica full-bleed com a moldura removida (é filho direto do main). Envolver só o bloco do form na `.shell` — no div `className="flex flex-1 flex-col px-6 pb-8 pt-7"`, trocar para `className="shell flex flex-1 flex-col px-6 pb-8 pt-7"`.

- [ ] **Step 4: `/convite`**

- Saudação: `<div className="px-6 pt-14">` → `<div className="shell px-6 pt-14">`.
- Foto da home (full-bleed no desktop, idêntica no celular):

Antes:
```tsx
        <div className="px-5 pt-4">
          <div className="h-[250px] overflow-hidden rounded-[20px]">
```

Depois:
```tsx
        <div className="px-5 pt-4 md:px-0 md:pt-2">
          <div className="h-[250px] overflow-hidden rounded-[20px] md:h-[320px] md:rounded-none">
```

- Bloco do casal: `<div className="px-6 pt-5">` → `<div className="shell px-6 pt-5">`.
- InfoCard: no page, `<div className="mt-6">` → `<div className="shell mt-6 px-5">`; em `components/guest/info-card.tsx`, trocar `className="mx-5 divide-y divide-line rounded-app border border-line"` por `className="divide-y divide-line rounded-app border border-line"`.
- Recado: `<div className="px-8 pt-8 text-center">` → `<div className="shell px-8 pt-8 text-center">`.

- [ ] **Step 5: `/presenca`, `/presentes`, `/confirmacao`**

- `app/presenca/page.tsx`: `<main className="flex flex-1 flex-col px-6 pb-7 pt-14">` → adicionar `shell` no início da className.
- `app/presentes/page.tsx`: `<main className="flex flex-1 flex-col px-5 pt-14">` → adicionar `shell`.
- `components/guest/gift-grid.tsx`: `className="grid grid-cols-2 gap-3"` → `className="grid grid-cols-2 gap-3 md:grid-cols-3"`.
- `app/confirmacao/page.tsx`: `<main className="flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">` → adicionar `shell`.

- [ ] **Step 6: `components/guest/fixed-cta.tsx`**

```tsx
export function FixedCta({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-white via-white/95 to-transparent px-5 pb-6 pt-5">
      <div className="shell">{children}</div>
    </div>
  );
}
```

- [ ] **Step 7: Verificar e commitar**

Run: `npm run build` e `npm test` — Expected: limpos.

```bash
git add app/globals.css app/layout.tsx app/page.tsx app/convite/page.tsx components/guest/info-card.tsx app/presenca/page.tsx app/presentes/page.tsx components/guest/gift-grid.tsx app/confirmacao/page.tsx components/guest/fixed-cta.tsx
git commit -m "feat: full-screen desktop layout for guest screens"
```

---

### Task 3: Desktop do admin `[sonnet]`

**Files:**
- Modify: `components/admin/tab-bar.tsx` (substituir por completo), `app/admin/(painel)/layout.tsx` (substituir), `app/admin/page.tsx`, `app/admin/(painel)/resumo/page.tsx`, `app/admin/(painel)/presentes/page.tsx`, `app/admin/(painel)/presentes/novo/page.tsx`, `app/admin/(painel)/presentes/[id]/page.tsx`, `app/admin/(painel)/evento/page.tsx`, `app/admin/(painel)/convidados/page.tsx`, `app/admin/(painel)/convidados/novo/page.tsx`, `app/admin/(painel)/convidados/[id]/page.tsx`

**Interfaces:**
- Produces: `TabBar` com prop `variant?: "bottom" | "top"`.

- [ ] **Step 1: `components/admin/tab-bar.tsx` (completo)**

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

export function TabBar({ variant = "bottom" }: { variant?: "bottom" | "top" }) {
  const pathname = usePathname();
  const cls = (active: boolean) =>
    `font-label text-[11px] font-bold uppercase tracking-[0.08em] ${active ? "text-brand" : "text-inkmuted"}`;

  if (variant === "top") {
    return (
      <nav className="hidden items-center gap-6 md:flex">
        {TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} className={cls(pathname.startsWith(tab.href))}>
            {tab.label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav className="sticky bottom-0 z-20 mt-auto grid grid-cols-4 border-t border-line bg-white md:hidden">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`py-3.5 text-center ${cls(pathname.startsWith(tab.href))}`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
```

- [ ] **Step 2: `app/admin/(painel)/layout.tsx` (completo)**

```tsx
import { TabBar } from "@/components/admin/tab-bar";
import { adminLogout } from "@/app/admin/actions";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="shell flex items-center justify-between px-5 py-3.5 md:max-w-2xl">
          <div className="label-upper">Admin · Chá de casa nova</div>
          <div className="flex items-center gap-6">
            <TabBar variant="top" />
            <form action={adminLogout}>
              <button type="submit" className="text-sm font-bold text-inkmuted">Sair</button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col pb-2">{children}</div>
      <TabBar />
    </div>
  );
}
```

- [ ] **Step 3: `.shell` nos mains do admin**

Em cada página listada (resumo, presentes ×3, evento, convidados ×3, e o card de login em `app/admin/page.tsx`): adicionar `shell` à className do `<main>` (ex.: `<main className="shell flex flex-col gap-6 px-5 py-6">`). No login (`app/admin/page.tsx`), trocar `<main className="flex flex-1 flex-col justify-center bg-softbg px-6">` por `<main className="flex flex-1 flex-col justify-center bg-softbg px-6"><div className="shell">` envolvendo o card, fechando `</div>` antes de `</main>` (o fundo softbg continua full-screen; o card centraliza).

Nota: as 3 páginas de convidados serão reescritas na Task 6 — ainda assim aplicar o `shell` aqui para o estado intermediário compilar coerente (a Task 6 já cria os novos arquivos com `.shell`).

- [ ] **Step 4: Verificar e commitar**

Run: `npm run build` — Expected: limpo.

```bash
git add components/admin/tab-bar.tsx "app/admin/(painel)" app/admin/page.tsx
git commit -m "feat(admin): full-screen desktop layout with top navigation"
```

---

### Task 4: `parseConvitePayload` (TDD) `[sonnet]`

**Files:**
- Modify: `lib/admin-validate.ts` (acrescentar), `lib/__tests__/admin-validate.test.ts` (acrescentar)

**Interfaces:**
- Produces: `type ConviteGuestInput = { id: string | null; name: string; phone: string; resetAnswer: boolean }`; `parseConvitePayload(payloadJson: string, removedJson: string): { ok: true; guests: ConviteGuestInput[]; removedIds: string[] } | { ok: false; error: string }`.

- [ ] **Step 1: Testes (falhando) — acrescentar ao test file**

```ts
import { parseConvitePayload } from "../admin-validate";

describe("parseConvitePayload", () => {
  const g = (over: Record<string, unknown> = {}) => ({ id: null, name: "Ana Silva", phone: "(11) 98765-4321", resetAnswer: false, ...over });

  it("payload válido normaliza telefone e preserva flags", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ id: "abc", name: "Bia Reis", resetAnswer: true })]), "[]");
    expect(r).toEqual({
      ok: true,
      guests: [
        { id: null, name: "Ana Silva", phone: "11987654321", resetAnswer: false },
        { id: "abc", name: "Bia Reis", phone: "11987654321", resetAnswer: true },
      ],
      removedIds: [],
    });
  });
  it("JSON malformado e formas erradas falham genérico", () => {
    expect(parseConvitePayload("{", "[]").ok).toBe(false);
    expect(parseConvitePayload("{}", "[]").ok).toBe(false);
    expect(parseConvitePayload("[]", "{").ok).toBe(false);
  });
  it("lista vazia exige um convidado", () => {
    const r = parseConvitePayload("[]", "[]");
    expect(r).toEqual({ ok: false, error: "O convite precisa de pelo menos um convidado." });
  });
  it("convidado inválido no meio rejeita tudo com a mensagem da validação", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ phone: "123" })]), "[]");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
  });
  it("removedIds filtra não-strings", () => {
    const r = parseConvitePayload(JSON.stringify([g()]), JSON.stringify(["x", 1, "", "y"]));
    if (r.ok) expect(r.removedIds).toEqual(["x", "y"]);
    expect(r.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npm test` → FAIL.

- [ ] **Step 3: Implementar — acrescentar a `lib/admin-validate.ts`**

No topo do arquivo, acrescentar: `import { normalizePhone } from "./format";`

```ts
export type ConviteGuestInput = { id: string | null; name: string; phone: string; resetAnswer: boolean };

const GENERIC = "Não deu certo salvar. Tente de novo.";

export function parseConvitePayload(
  payloadJson: string,
  removedJson: string
): { ok: true; guests: ConviteGuestInput[]; removedIds: string[] } | { ok: false; error: string } {
  let raw: unknown;
  let removedRaw: unknown;
  try {
    raw = JSON.parse(payloadJson);
    removedRaw = JSON.parse(removedJson);
  } catch {
    return { ok: false, error: GENERIC };
  }
  if (!Array.isArray(raw) || !Array.isArray(removedRaw)) return { ok: false, error: GENERIC };
  if (raw.length === 0) return { ok: false, error: "O convite precisa de pelo menos um convidado." };
  const guests: ConviteGuestInput[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return { ok: false, error: GENERIC };
    const o = item as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    const phone = typeof o.phone === "string" ? normalizePhone(o.phone) : "";
    const invalid = validateGuestInput(name, phone);
    if (invalid) return { ok: false, error: invalid };
    guests.push({
      id: typeof o.id === "string" && o.id ? o.id : null,
      name,
      phone,
      resetAnswer: o.resetAnswer === true,
    });
  }
  const removedIds = removedRaw.filter((x): x is string => typeof x === "string" && x.length > 0);
  return { ok: true, guests, removedIds };
}
```

- [ ] **Step 4: Rodar e ver passar** — `npm test` (todas as suítes) e `npx tsc --noEmit`.

- [ ] **Step 5: Commit**

```bash
git add lib/admin-validate.ts lib/__tests__/admin-validate.test.ts
git commit -m "feat(admin): add convite payload parser with tests"
```

---

### Task 5: Server-side de convites (actions + consultas) `[opus]`

**Files:**
- Modify: `app/admin/actions.ts` (ACRESCENTAR — não remover as actions antigas ainda), `lib/admin-data.ts` (acrescentar), `lib/guest-data.ts` (simplificar `requireGuest`)

**Interfaces:**
- Produces:
  - `type SaveConviteState = { error: string | null }`; `saveConvite(prev, formData)` — campos `id` (vazio = criar), `name`, `payload` (JSON), `removedIds` (JSON); sucesso → `redirect("/admin/convidados")`
  - `deleteConvite(formData)` — campo `id`; exclui o convite (cascade leva convidados e seleções); redirect à lista
  - `type Convite = { id: string; name: string; guests: GuestRow[] }`; `getConvites(): Promise<Convite[]>`; `getConvite(id: string): Promise<Convite | null>`; `getAllGuestPhones(): Promise<{ id: string; name: string; phone: string }[]>`

- [ ] **Step 1: `app/admin/actions.ts` — acrescentar**

Import novo (mesclar): `import { parseConvitePayload } from "@/lib/admin-validate";`

```ts
export type SaveConviteState = { error: string | null };

export async function saveConvite(_prev: SaveConviteState, formData: FormData): Promise<SaveConviteState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Dê um nome ao convite." };
  const parsed = parseConvitePayload(
    String(formData.get("payload") ?? ""),
    String(formData.get("removedIds") ?? "[]")
  );
  if (!parsed.ok) return { error: parsed.error };
  const remainingExisting = parsed.guests.filter((g) => g.id && !parsed.removedIds.includes(g.id!));
  const newOnes = parsed.guests.filter((g) => !g.id);
  if (remainingExisting.length + newOnes.length === 0) {
    return { error: "O convite precisa de pelo menos um convidado." };
  }

  const supabase = createAdminClient();
  let conviteId = id;
  if (conviteId) {
    const { error } = await supabase.from("guest_groups").update({ name }).eq("id", conviteId);
    if (error) return { error: "Não deu certo salvar. Tente de novo." };
  } else {
    const { data, error } = await supabase.from("guest_groups").insert({ name }).select("id").single();
    if (error || !data) return { error: "Não deu certo salvar. Tente de novo." };
    conviteId = data.id;
  }

  const { data: existing } = await supabase.from("guests").select("id").eq("group_id", conviteId);
  const existingIds = new Set((existing ?? []).map((g) => g.id));

  for (const rid of parsed.removedIds) {
    if (!existingIds.has(rid)) continue;
    const { error } = await supabase.from("guests").delete().eq("id", rid);
    if (error) throw new Error("Falha ao salvar convite");
  }
  for (const g of parsed.guests) {
    if (g.id && parsed.removedIds.includes(g.id)) continue;
    if (g.id) {
      if (!existingIds.has(g.id)) continue;
      const patch: Database["public"]["Tables"]["guests"]["Update"] = {
        name: g.name, phone: g.phone, group_id: conviteId,
      };
      if (g.resetAnswer) {
        patch.confirmed_at = null;
        patch.declined_at = null;
      }
      const { error } = await supabase.from("guests").update(patch).eq("id", g.id);
      if (error) throw new Error("Falha ao salvar convite");
    } else {
      const { error } = await supabase.from("guests").insert({ name: g.name, phone: g.phone, group_id: conviteId });
      if (error) throw new Error("Falha ao salvar convite");
    }
  }
  redirect("/admin/convidados");
}

export async function deleteConvite(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("guest_groups").delete().eq("id", id);
  redirect("/admin/convidados");
}
```

- [ ] **Step 2: `lib/admin-data.ts` — acrescentar**

```ts
export type Convite = { id: string; name: string; guests: GuestRow[] };

export async function getConvites(): Promise<Convite[]> {
  const supabase = createAdminClient();
  const [groupsRes, guestsRes] = await Promise.all([
    supabase.from("guest_groups").select("*").order("name"),
    supabase.from("guests").select("*").order("name"),
  ]);
  const guests = guestsRes.data ?? [];
  return (groupsRes.data ?? []).map((gr) => ({
    id: gr.id,
    name: gr.name,
    guests: guests.filter((g) => g.group_id === gr.id),
  }));
}

export async function getConvite(id: string): Promise<Convite | null> {
  const supabase = createAdminClient();
  const { data: group } = await supabase.from("guest_groups").select("*").eq("id", id).maybeSingle();
  if (!group) return null;
  const { data: guests } = await supabase.from("guests").select("*").eq("group_id", id).order("created_at");
  return { id: group.id, name: group.name, guests: guests ?? [] };
}

export async function getAllGuestPhones(): Promise<{ id: string; name: string; phone: string }[]> {
  const { data } = await createAdminClient().from("guests").select("id, name, phone");
  return data ?? [];
}
```

- [ ] **Step 3: `lib/guest-data.ts` — simplificar `requireGuest`**

Substituir o trecho do grupo:

Antes:
```ts
  let group: GuestRow[] = [guest];
  if (guest.group_id) {
    const { data: members } = await supabase
      .from("guests").select("*").eq("group_id", guest.group_id).order("created_at");
    if (members) group = [guest, ...members.filter((m) => m.id !== guest.id)];
  }
  return { guest, group };
```

Depois:
```ts
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", guest.group_id).order("created_at");
  const group: GuestRow[] = members
    ? [guest, ...members.filter((m) => m.id !== guest.id)]
    : [guest];
  return { guest, group };
```

- [ ] **Step 4: Verificar e commitar**

Run: `npx tsc --noEmit` e `npm test` — Expected: limpos (as actions antigas seguem existindo e compilando).

```bash
git add app/admin/actions.ts lib/admin-data.ts lib/guest-data.ts
git commit -m "feat(admin): add convite actions and queries"
```

---

### Task 6: UI de convites (substitui grupos) `[opus]`

**Files:**
- Create: `components/admin/convite-list.tsx`, `components/admin/convite-form.tsx`
- Modify (substituir por completo): `app/admin/(painel)/convidados/page.tsx`, `app/admin/(painel)/convidados/novo/page.tsx`, `app/admin/(painel)/convidados/[id]/page.tsx`
- Delete: `components/admin/guest-list.tsx`, `components/admin/guest-form.tsx`
- Modify: `app/admin/actions.ts` (REMOVER `saveGuest`, `SaveGuestState`, `deleteGuest`, `saveGroup`, `deleteGroup` e imports órfãos), `lib/admin-data.ts` (REMOVER `getGuestsGrouped`, `getGuest`, `getGroups`)

**Interfaces:**
- Consumes: `saveConvite`/`SaveConviteState`/`deleteConvite` (Task 5), `getConvites`/`getConvite`/`getAllGuestPhones` (Task 5), `parseConvitePayload` shape (Task 4), `ConfirmSubmit`, `formatPhoneMask`/`normalizePhone`/`normalizeName` (lib/format.ts).

- [ ] **Step 1: `components/admin/convite-list.tsx`**

```tsx
"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPhoneMask, normalizeName } from "@/lib/format";

export type ConviteEntry = {
  id: string;
  name: string;
  guests: { id: string; name: string; phone: string; state: "confirmed" | "declined" | "pending" }[];
};

const BADGE = {
  confirmed: { label: "Confirmado", cls: "text-brand" },
  declined: { label: "Recusou", cls: "text-red-600" },
  pending: { label: "Sem resposta", cls: "text-inkmuted" },
} as const;

export function ConviteList({ convites }: { convites: ConviteEntry[] }) {
  const [query, setQuery] = useState("");
  const q = normalizeName(query);
  const filtered = convites.filter(
    (c) => !q || normalizeName(c.name).includes(q) || c.guests.some((g) => normalizeName(g.name).includes(q))
  );

  return (
    <div className="flex flex-col gap-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar convite ou convidado…"
        aria-label="Buscar"
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      {filtered.map((c) => (
        <Link key={c.id} href={`/admin/convidados/${c.id}`} className="block rounded-app border border-line">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="label-upper">{c.name}</span>
            <span className="text-xs text-inkmuted">
              {c.guests.length} {c.guests.length === 1 ? "convidado" : "convidados"}
            </span>
          </div>
          <ul>
            {c.guests.map((g) => (
              <li key={g.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
                <span>
                  <span className="block text-sm font-bold text-ink">{g.name}</span>
                  <span className="block text-[13px] text-inkmuted">{formatPhoneMask(g.phone)}</span>
                </span>
                <span className={`font-label text-[10.5px] font-bold uppercase tracking-[0.08em] ${BADGE[g.state].cls}`}>
                  {BADGE[g.state].label}
                </span>
              </li>
            ))}
          </ul>
        </Link>
      ))}
      {filtered.length === 0 && <p className="text-sm text-inkmuted">Nada encontrado.</p>}
    </div>
  );
}
```

- [ ] **Step 2: `components/admin/convite-form.tsx`**

Comportamento: linhas dinâmicas; remover linha existente pede `confirm()` ("Remover {nome} do convite? As escolhas de presente dele serão apagadas ao salvar.") e move o id para `removed`; mínimo 1 linha ativa (botão remover desabilitado quando só resta uma); aviso de telefone duplicado por linha (contra `allPhones`, ignorando o próprio id e as outras linhas não contam); submit envia `payload`/`removedIds` como hidden JSON.

```tsx
"use client";

import { useActionState, useState } from "react";
import { deleteConvite, saveConvite, type SaveConviteState } from "@/app/admin/actions";
import { formatPhoneMask, normalizePhone } from "@/lib/format";
import { ConfirmSubmit } from "./confirm-submit";

const initial: SaveConviteState = { error: null };

type Row = { key: number; id: string | null; name: string; phone: string; answered: boolean; resetAnswer: boolean };

export type ConviteFormData = {
  id: string | null;
  name: string;
  guests: { id: string; name: string; phone: string; answered: boolean }[];
};

export function ConviteForm({ convite, allPhones }: {
  convite: ConviteFormData;
  allPhones: { id: string; name: string; phone: string }[];
}) {
  const [state, formAction, pending] = useActionState(saveConvite, initial);
  const [name, setName] = useState(convite.name);
  const [rows, setRows] = useState<Row[]>(
    convite.guests.length > 0
      ? convite.guests.map((g, i) => ({
          key: i, id: g.id, name: g.name, phone: formatPhoneMask(g.phone), answered: g.answered, resetAnswer: false,
        }))
      : [{ key: 0, id: null, name: "", phone: "", answered: false, resetAnswer: false }]
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [nextKey, setNextKey] = useState(convite.guests.length + 1);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () => {
    setRows((rs) => [...rs, { key: nextKey, id: null, name: "", phone: "", answered: false, resetAnswer: false }]);
    setNextKey((k) => k + 1);
  };

  const removeRow = (row: Row) => {
    if (rows.length <= 1) return;
    if (row.id) {
      if (!window.confirm(`Remover ${row.name || "este convidado"} do convite? As escolhas de presente dele serão apagadas ao salvar.`)) return;
      setRemoved((r) => [...r, row.id!]);
    }
    setRows((rs) => rs.filter((r) => r.key !== row.key));
  };

  const duplicateOf = (row: Row): string | null => {
    const digits = normalizePhone(row.phone);
    if (digits.length < 10) return null;
    const other = allPhones.find((p) => p.phone === digits && p.id !== row.id);
    return other ? other.name : null;
  };

  const payload = JSON.stringify(
    rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone, resetAnswer: r.resetAnswer }))
  );

  const inputCls =
    "w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
        {convite.id && <input type="hidden" name="id" value={convite.id} readOnly />}
        <input type="hidden" name="payload" value={payload} readOnly />
        <input type="hidden" name="removedIds" value={JSON.stringify(removed)} readOnly />
        <div>
          <label htmlFor="name" className="label-upper">Nome do convite</label>
          <input
            id="name" name="name" value={name} onChange={(e) => setName(e.target.value)}
            placeholder='Ex.: "Família Silva" ou "João Pedro"'
            className={`mt-2 ${inputCls}`}
          />
        </div>
        <div className="flex flex-col gap-3">
          <span className="label-upper">Convidados</span>
          {rows.map((row) => {
            const dup = duplicateOf(row);
            return (
              <div key={row.key} className="rounded-app border border-line p-3">
                <div className="flex flex-col gap-2">
                  <input
                    value={row.name} onChange={(e) => update(row.key, { name: e.target.value })}
                    placeholder="Nome e sobrenome" aria-label="Nome do convidado" className={inputCls}
                  />
                  <input
                    value={row.phone} inputMode="tel"
                    onChange={(e) => update(row.key, { phone: formatPhoneMask(e.target.value) })}
                    placeholder="(00) 00000-0000" aria-label="Telefone do convidado" className={inputCls}
                  />
                </div>
                {dup && (
                  <p className="mt-1.5 text-[12.5px] text-inkmuted">
                    Este telefone também é de {dup} — ok para casais, o login usa nome + telefone.
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between">
                  {row.answered ? (
                    <label className="flex items-center gap-2 text-[13px] text-ink">
                      <input
                        type="checkbox" checked={row.resetAnswer}
                        onChange={(e) => update(row.key, { resetAnswer: e.target.checked })}
                        className="h-4 w-4 accent-[#5d77a4]"
                      />
                      Zerar resposta (mantém presentes)
                    </label>
                  ) : <span />}
                  <button
                    type="button" onClick={() => removeRow(row)} disabled={rows.length <= 1}
                    className="text-xs font-bold text-red-600 disabled:opacity-30"
                  >
                    Remover
                  </button>
                </div>
              </div>
            );
          })}
          <button type="button" onClick={addRow} className="btn-ghost">+ Adicionar convidado</button>
        </div>
        {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar convite"}
        </button>
      </form>
      {convite.id && (
        <form action={deleteConvite} className="mt-3">
          <input type="hidden" name="id" value={convite.id} readOnly />
          <ConfirmSubmit
            message="Excluir este convite? Todos os convidados dele e suas escolhas de presente serão apagados."
            label="Excluir convite"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </>
  );
}
```

- [ ] **Step 3: Páginas (substituir por completo)**

`app/admin/(painel)/convidados/page.tsx`:

```tsx
import Link from "next/link";
import { ConviteList, type ConviteEntry } from "@/components/admin/convite-list";
import { getConvites, requireAdmin } from "@/lib/admin-data";

export default async function ConvidadosPage() {
  await requireAdmin();
  const convites = await getConvites();
  const entries: ConviteEntry[] = convites.map((c) => ({
    id: c.id,
    name: c.name,
    guests: c.guests.map((g) => ({
      id: g.id,
      name: g.name,
      phone: g.phone,
      state: g.confirmed_at ? "confirmed" : g.declined_at ? "declined" : "pending",
    })),
  }));
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Convites</h1>
        <Link href="/admin/convidados/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo convite
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-inkmuted">Nenhum convite ainda. Toque em “+ Novo convite” para montar a lista.</p>
      ) : (
        <ConviteList convites={entries} />
      )}
    </main>
  );
}
```

`app/admin/(painel)/convidados/novo/page.tsx`:

```tsx
import Link from "next/link";
import { ConviteForm } from "@/components/admin/convite-form";
import { getAllGuestPhones, requireAdmin } from "@/lib/admin-data";

export default async function NovoConvitePage() {
  await requireAdmin();
  const allPhones = await getAllGuestPhones();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo convite</h1>
      <ConviteForm convite={{ id: null, name: "", guests: [] }} allPhones={allPhones} />
    </main>
  );
}
```

`app/admin/(painel)/convidados/[id]/page.tsx`:

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConviteForm } from "@/components/admin/convite-form";
import { getAllGuestPhones, getConvite, requireAdmin } from "@/lib/admin-data";

export default async function EditarConvitePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const convite = await getConvite(id);
  if (!convite) notFound();
  const allPhones = await getAllGuestPhones();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{convite.name}</h1>
      <ConviteForm
        convite={{
          id: convite.id,
          name: convite.name,
          guests: convite.guests.map((g) => ({
            id: g.id, name: g.name, phone: g.phone,
            answered: Boolean(g.confirmed_at || g.declined_at),
          })),
        }}
        allPhones={allPhones}
      />
    </main>
  );
}
```

- [ ] **Step 4: Remover o legado**

- Delete `components/admin/guest-list.tsx` e `components/admin/guest-form.tsx`.
- Em `app/admin/actions.ts`: remover `saveGuest`, `SaveGuestState`, `deleteGuest`, `saveGroup`, `deleteGroup` e imports que ficarem órfãos (`validateGuestInput`, `normalizePhone` — conferir se mais nada os usa no arquivo).
- Em `lib/admin-data.ts`: remover `getGuestsGrouped`, `getGuest`, `getGroups`.

- [ ] **Step 5: Verificar e commitar**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` — Expected: todos limpos (nenhuma referência órfã).

```bash
git add -A components/admin "app/admin/(painel)/convidados" app/admin/actions.ts lib/admin-data.ts
git commit -m "feat(admin): replace groups with invite-centric management"
```

---

### Task 7: Favicon + frase do login `[sonnet]`

**Files:**
- Modify: `app/admin/actions.ts` (allowlist + login_hint), `components/admin/site-photo-form.tsx` (tipo do field), `components/admin/event-settings-form.tsx` (campo novo), `app/admin/(painel)/evento/page.tsx` (seção + default), `app/layout.tsx` (generateMetadata), `app/page.tsx` (frase do banco)

- [ ] **Step 1: `app/admin/actions.ts`**

- Em `saveSitePhoto`, trocar a checagem de field:

Antes:
```ts
  if (field !== "hero_image_url" && field !== "home_image_url") {
```

Depois:
```ts
  if (field !== "hero_image_url" && field !== "home_image_url" && field !== "favicon_url") {
```

(Se a anotação de tipo do patch restringir o field, ampliar o union de acordo.)

- Em `saveSiteTexts`, acrescentar ao objeto `merged`: `login_hint: val("loginHint"),`

- [ ] **Step 2: `components/admin/site-photo-form.tsx`**

Ampliar o tipo da prop: `field: "hero_image_url" | "home_image_url" | "favicon_url";`

- [ ] **Step 3: `components/admin/event-settings-form.tsx`**

- Em `EventDefaults`, acrescentar `loginHint: string;`
- No form de textos, depois do campo `message`, acrescentar:

```tsx
        <div>
          <label htmlFor="loginHint" className="label-upper">Frase do login</label>
          <input id="loginHint" name="loginHint" defaultValue={defaults.loginHint} placeholder="Identifique-se para confirmar sua presença e escolher um presente." className={inputCls} />
        </div>
```

- [ ] **Step 4: `app/admin/(painel)/evento/page.tsx`**

- No objeto `defaults`, acrescentar `loginHint: siteText(settings, "login_hint") ?? "",`
- Depois do `SitePhotoForm` da home, acrescentar:

```tsx
      <SitePhotoForm field="favicon_url" label="Favicon" currentUrl={settings?.favicon_url ?? null} />
```

- [ ] **Step 5: `app/layout.tsx` — metadata dinâmico**

Substituir o `export const metadata ...` por:

```tsx
import { getSettings } from "@/lib/guest-data";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    title: "Chá de Casa Nova",
    description: "Confirme sua presença e escolha um presente.",
    ...(settings?.favicon_url ? { icons: { icon: settings.favicon_url } } : {}),
  };
}
```

(mantendo o `import type { Metadata }` existente).

- [ ] **Step 6: `app/page.tsx` — frase do banco**

Antes:
```tsx
        <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
          Identifique-se para confirmar sua presença e escolher um presente.
        </p>
```

Depois:
```tsx
        <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
          {siteText(settings, "login_hint") ?? "Identifique-se para confirmar sua presença e escolher um presente."}
        </p>
```

(`siteText` já é importado nesse arquivo.)

- [ ] **Step 7: Verificar e commitar**

Run: `npm run build` e `npm test` — Expected: limpos.

```bash
git add app/admin/actions.ts components/admin/site-photo-form.tsx components/admin/event-settings-form.tsx "app/admin/(painel)/evento/page.tsx" app/layout.tsx app/page.tsx
git commit -m "feat: configurable favicon and editable login hint"
```

---

### Task 8: Verificação de ponta a ponta `[opus]`

**Files:** nenhum novo (fixes à parte como `fix:`).

- [ ] **Step 1: Suites e build** — `npm test`, `npm run lint`, `npm run build` limpos.

- [ ] **Step 2: Ciclo de convite no banco (equivalente às actions, com limpeza)**

`mcp__supabase__execute_sql` (statements separados, prefixo `_e2e_`):

```sql
insert into public.guest_groups (name) values ('_e2e_convite');
insert into public.guests (group_id, name, phone)
select id, '_e2e_a', '11911111111' from public.guest_groups where name='_e2e_convite';
insert into public.guests (group_id, name, phone)
select id, '_e2e_b', '11911111111' from public.guest_groups where name='_e2e_convite';
select count(*) from public.guests;
```

Expected: `2` (telefone duplicado permitido). Cascade do convite:

```sql
delete from public.guest_groups where name='_e2e_convite';
select count(*) from public.guests;
```

Expected: `0`.

- [ ] **Step 3: Favicon + frase round-trip**

```sql
update public.settings set favicon_url = 'https://example.com/icon.png',
  site_texts = site_texts || '{"login_hint":"_e2e frase"}' where id = 1;
```

Subir `npm run dev` (background; conferir que a porta 3000 está livre antes) e:

```bash
curl -s http://localhost:3000/ | grep -c "_e2e frase"           # Expected: >= 1
curl -s http://localhost:3000/ | grep -c "example.com/icon.png" # Expected: >= 1 (link de icon no head)
```

Reverter e conferir fallback:

```sql
update public.settings set favicon_url = null,
  site_texts = site_texts - 'login_hint' where id = 1;
```

```bash
curl -s http://localhost:3000/ | grep -c "Identifique-se para confirmar" # Expected: >= 1
```

- [ ] **Step 4: Rotas e desktop markers**

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/                   # 200
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/admin              # 200
curl -s http://localhost:3000/ | grep -c "shell"                                 # Expected: >= 1 (classe presente)
```

- [ ] **Step 5: Limpeza final**

Parar o dev server. `select site_texts, favicon_url from public.settings;` → `{}` (ou sem login_hint) e `null`; counts de guests/groups = 0.

- [ ] **Step 6: Relatar** — resultado por verificação; passeio visual (desktop largo + celular + montar um convite real no admin) fica para o usuário.
