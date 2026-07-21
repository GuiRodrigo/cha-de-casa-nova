# Modo de visualização do convidado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Botão "Ver site" no admin abre o site do convidado com um convidado fictício, fluxo completo navegável, zero escrita no banco.

**Architecture:** Cookie `guest_preview` (válido só junto com `admin_session`) faz `requireGuest()` devolver um convidado fictício com `isPreview: true`; as actions do convidado simulam sucesso sem persistir; um banner server-side aparece nas 5 telas.

**Tech Stack:** Next.js 16 App Router, Server Actions, cookies httpOnly, Vitest.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-21-preview-convidado-design.md`.
- `cookies().set/.delete` SÓ em Server Actions (regra do Next 16 — o banner só lê).
- Sessão de convidado real tem prioridade sobre o preview; preview sem `admin_session` válida é inerte.
- Nenhuma escrita no banco em modo preview (guarda nas actions, server-side).
- Tokens de tema do projeto (`brand`, `ink`, `softbg`…), nunca os tokens shadcn. Mobile é o layout de referência.
- Testes usam imports relativos (sem `@/`).
- Branch: `feature/preview-convidado`.

---

### Task 1: Núcleo puro do preview (`lib/preview-core.ts`)

**Files:**
- Create: `lib/preview-core.ts`
- Test: `lib/__tests__/preview-core.test.ts`

**Interfaces:**
- Produces: `PREVIEW_GUEST_ID: string`, `makePreviewGuest(): GuestRow` (GuestRow = `Database["public"]["Tables"]["guests"]["Row"]`).

- [ ] **Step 1: Write the failing test**

```ts
// lib/__tests__/preview-core.test.ts
import { describe, expect, it } from "vitest";
import { PREVIEW_GUEST_ID, makePreviewGuest } from "../preview-core";

describe("makePreviewGuest", () => {
  it("cria convidado fictício sem respostas", () => {
    const g = makePreviewGuest();
    expect(g.id).toBe(PREVIEW_GUEST_ID);
    expect(g.name).toBe("Convidado(a)");
    expect(g.confirmed_at).toBeNull();
    expect(g.declined_at).toBeNull();
  });

  it("é determinístico", () => {
    expect(makePreviewGuest()).toEqual(makePreviewGuest());
  });
});
```

- [ ] **Step 2: Run test to verify it fails** — `npx vitest run lib/__tests__/preview-core.test.ts` → FAIL (module not found)

- [ ] **Step 3: Write minimal implementation**

```ts
// lib/preview-core.ts
import type { Database } from "./supabase/types";

type GuestRow = Database["public"]["Tables"]["guests"]["Row"];

export const PREVIEW_GUEST_ID = "00000000-0000-4000-8000-000000000001";
const PREVIEW_GROUP_ID = "00000000-0000-4000-8000-000000000002";
const PREVIEW_TS = "2026-01-01T00:00:00.000Z";

export function makePreviewGuest(): GuestRow {
  return {
    id: PREVIEW_GUEST_ID,
    group_id: PREVIEW_GROUP_ID,
    name: "Convidado(a)",
    phone: "",
    confirmed_at: null,
    declined_at: null,
    created_at: PREVIEW_TS,
    updated_at: PREVIEW_TS,
  };
}
```

- [ ] **Step 4: Run test to verify it passes** — `npx vitest run lib/__tests__/preview-core.test.ts` → PASS
- [ ] **Step 5: Commit** — `git add lib/preview-core.ts lib/__tests__/preview-core.test.ts && git commit -m "feat: núcleo puro do convidado fictício de preview"`

### Task 2: Cookie de preview + actions do admin + botão "Ver site"

**Files:**
- Create: `lib/preview.ts`
- Modify: `app/admin/actions.ts` (fim do arquivo)
- Modify: `app/admin/(painel)/layout.tsx`

**Interfaces:**
- Consumes: `isAdminSessionValid()` de `lib/admin-session.ts`; `requireAdmin()` de `lib/admin-data.ts`.
- Produces: `isPreviewActive(): Promise<boolean>`, `enablePreview()`, `disablePreview()` (só em actions); actions `startGuestPreview()`, `stopGuestPreview()`.

- [ ] **Step 1: Criar `lib/preview.ts`**

```ts
// lib/preview.ts
import "server-only";
import { cookies } from "next/headers";
import { isAdminSessionValid } from "./admin-session";

const COOKIE_NAME = "guest_preview";
const MAX_AGE_S = 60 * 60 * 2;

export async function enablePreview(): Promise<void> {
  (await cookies()).set(COOKIE_NAME, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function disablePreview(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

export async function isPreviewActive(): Promise<boolean> {
  const on = (await cookies()).get(COOKIE_NAME)?.value === "1";
  return on && (await isAdminSessionValid());
}
```

- [ ] **Step 2: Adicionar actions ao fim de `app/admin/actions.ts`**

```ts
export async function startGuestPreview(): Promise<void> {
  await requireAdmin();
  await destroySession(); // preview nunca mascarado por sessão real de convidado do admin
  await enablePreview();
  redirect("/");
}

export async function stopGuestPreview(): Promise<void> {
  await disablePreview();
  redirect("/admin/resumo");
}
```

Imports no topo: `import { disablePreview, enablePreview } from "@/lib/preview";` e `import { destroySession } from "@/lib/session";`

- [ ] **Step 3: Botão no header do painel** — em `app/admin/(painel)/layout.tsx`, dentro do `div.flex.items-center.gap-6`, antes do form de logout:

```tsx
<form action={startGuestPreview}>
  <button type="submit" className="text-sm font-bold text-brand">Ver site</button>
</form>
```

Import: `import { adminLogout, startGuestPreview } from "@/app/admin/actions";`

- [ ] **Step 4: Verificar** — `npx tsc --noEmit` → sem erros
- [ ] **Step 5: Commit** — `git add lib/preview.ts app/admin/actions.ts "app/admin/(painel)/layout.tsx" && git commit -m "feat(admin): cookie de preview e botão Ver site"`

### Task 3: `requireGuest()` com `isPreview`

**Files:**
- Modify: `lib/guest-data.ts:57-69` (função `requireGuest`)

**Interfaces:**
- Consumes: `isPreviewActive()` (Task 2), `makePreviewGuest()` (Task 1).
- Produces: `requireGuest(): Promise<{ guest: GuestRow; group: GuestRow[]; isPreview: boolean }>` — campo novo é aditivo; chamadores existentes que destructuram `{ guest, group }` seguem compilando.

- [ ] **Step 1: Alterar `requireGuest`**

```ts
export async function requireGuest(): Promise<{
  guest: GuestRow;
  group: GuestRow[];
  isPreview: boolean;
}> {
  const guestId = await getSessionGuestId();
  if (!guestId) {
    if (await isPreviewActive()) {
      const guest = makePreviewGuest();
      return { guest, group: [guest], isPreview: true };
    }
    redirect("/");
  }
  const supabase = createAdminClient();
  const { data: guest } = await supabase.from("guests").select("*").eq("id", guestId).maybeSingle();
  if (!guest) redirect("/");
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", guest.group_id).order("created_at");
  const group: GuestRow[] = members
    ? [guest, ...members.filter((m) => m.id !== guest.id)]
    : [guest];
  return { guest, group, isPreview: false };
}
```

Imports novos: `import { makePreviewGuest } from "./preview-core";` e `import { isPreviewActive } from "./preview";`

- [ ] **Step 2: Verificar** — `npx tsc --noEmit` e `npm test` → PASS
- [ ] **Step 3: Commit** — `git add lib/guest-data.ts && git commit -m "feat: requireGuest devolve convidado fictício em modo preview"`

### Task 4: Ações do convidado simuladas em preview

**Files:**
- Modify: `app/actions.ts` (`saveAttendance`, `setGift`, `logout`)

**Interfaces:**
- Consumes: `requireGuest().isPreview` (Task 3), `isPreviewActive`/`disablePreview` (Task 2), `getSessionGuestId` de `lib/session.ts`.

- [ ] **Step 1: `saveAttendance` — pular escrita em preview** (após calcular `confirmed`):

```ts
export async function saveAttendance(confirmedIds: string[]): Promise<void> {
  const { group, isPreview } = await requireGuest();
  const valid = new Set(group.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  if (isPreview) redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
  // ... restante inalterado (const now = ..., loop de update, redirect final)
```

- [ ] **Step 2: `setGift` — simular sucesso** (após validar `quantity`):

```ts
  const { guest, isPreview } = await requireGuest();
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "generic" };
  if (isPreview) return { ok: true };
```

- [ ] **Step 3: `logout` — sair do preview volta ao admin**:

```ts
export async function logout(): Promise<void> {
  const wasPreview = !(await getSessionGuestId()) && (await isPreviewActive());
  await destroySession();
  await disablePreview();
  redirect(wasPreview ? "/admin/resumo" : "/");
}
```

Imports novos: `getSessionGuestId` em `lib/session`; `import { disablePreview, isPreviewActive } from "@/lib/preview";`

- [ ] **Step 4: Verificar** — `npx tsc --noEmit` → sem erros
- [ ] **Step 5: Commit** — `git add app/actions.ts && git commit -m "feat: actions do convidado simulam sucesso em modo preview"`

### Task 5: Banner de preview nas 5 telas + confirmação em preview

**Files:**
- Create: `components/guest/preview-banner.tsx`
- Modify: `app/page.tsx`, `app/convite/page.tsx`, `app/presenca/page.tsx`, `app/presentes/page.tsx`, `app/confirmacao/page.tsx`

**Interfaces:**
- Consumes: `isPreviewActive()` (Task 2), `stopGuestPreview` (Task 2).

- [ ] **Step 1: Criar o banner (server component async, se auto-verifica)**

```tsx
// components/guest/preview-banner.tsx
import { stopGuestPreview } from "@/app/admin/actions";
import { isPreviewActive } from "@/lib/preview";
import { getSessionGuestId } from "@/lib/session";

export async function PreviewBanner() {
  // mesma condição do requireGuest: sessão de convidado real tem prioridade e desliga o preview
  if ((await getSessionGuestId()) || !(await isPreviewActive())) return null;
  return (
    <div className="sticky top-0 z-30 flex items-center justify-center gap-3 bg-ink px-4 py-2">
      <span className="font-label text-[11px] font-bold uppercase tracking-[0.14em] text-white/90">
        Modo de visualização — nada será salvo
      </span>
      <form action={stopGuestPreview}>
        <button
          type="submit"
          className="whitespace-nowrap rounded-full bg-white/15 px-3 py-1 font-label text-[11px] font-bold text-white"
        >
          Voltar ao admin
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Incluir nas 5 páginas** — envolver o retorno em fragment, banner fora do `<main>` (largura total):

```tsx
return (
  <>
    <PreviewBanner />
    <main ...>...</main>
  </>
);
```

Import em cada página: `import { PreviewBanner } from "@/components/guest/preview-banner";`

- [ ] **Step 3: `/confirmacao` em preview** — não redirecionar e exibir o convidado fictício como confirmado (só para exibição):

```ts
const { guest, group, isPreview } = await requireGuest();
const displayGroup = isPreview
  ? group.map((g) => ({ ...g, confirmed_at: g.confirmed_at ?? new Date().toISOString() }))
  : group;
const anyAnswer = displayGroup.some((g) => g.confirmed_at || g.declined_at);
if (!anyAnswer) redirect("/presenca");

const confirmed = displayGroup.filter((g) => g.confirmed_at);
```

(Demais usos de `group` na página passam a usar `displayGroup`.)

- [ ] **Step 4: Verificar** — `npx tsc --noEmit`, `npm test`, `npm run lint` → PASS
- [ ] **Step 5: Commit** — `git add components/guest/preview-banner.tsx app/page.tsx app/convite/page.tsx app/presenca/page.tsx app/presentes/page.tsx app/confirmacao/page.tsx && git commit -m "feat: banner de modo de visualização nas telas do convidado"`

### Task 6: Verificação final

- [ ] **Step 1:** `npm test` → todas as suítes PASS
- [ ] **Step 2:** `npm run build` → sucesso (inclui typecheck)
- [ ] **Step 3:** Fluxo manual com `npm run dev`: login admin → "Ver site" → `/` com banner → login? Não: navegar direto `/convite` → `/presenca` (marcar) → continuar → `/presentes` (escolher presente) → `/confirmacao` → conferir no banco que nada mudou (`guests.confirmed_at`, `gift_selections`) → "Voltar ao admin".
- [ ] **Step 4:** Commit final se houver ajustes.
