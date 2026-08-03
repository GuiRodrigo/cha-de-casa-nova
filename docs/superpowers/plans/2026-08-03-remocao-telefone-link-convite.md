# Remoção do telefone + login por link de convite — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover o telefone do sistema e trocar o login do convidado por um link único por convite (`/c/<slug>`), com seleções de presente pertencendo ao convite (grupo) e presença continuando por membro.

**Architecture:** O cookie de sessão do convidado passa a guardar o UUID do convite (`guest_groups.id`); uma rota `/c/[slug]` cria a sessão e redireciona. `gift_selections.guest_id` vira `group_id`, as RPCs passam a receber `p_group_id`, e `gifts.max_per_guest` vira `max_per_group`. O admin ganha botão "Copiar link" e perde os campos de telefone. Spec: `docs/superpowers/specs/2026-08-03-remocao-telefone-link-convite-design.md`.

**Tech Stack:** Next.js 16 (App Router, Server Actions, Route Handlers), Supabase (Postgres + RPCs, acesso só server-side via `createAdminClient()`), Vitest.

## Global Constraints

- **Next.js 16 tem breaking changes** (AGENTS.md): antes de mexer em route handlers/cookies/páginas, leia o guia relevante em `node_modules/next/dist/docs/`.
- **Migrations são espelho do remoto**: aplicar via MCP `mcp__supabase__apply_migration` com `name` = filename sem extensão; o arquivo em `supabase/migrations/` deve ficar idêntico ao SQL aplicado. Se o executor não tiver acesso ao MCP, devolver o SQL para a sessão principal aplicar.
- **`lib/supabase/types.ts` é gerado** via MCP `mcp__supabase__generate_typescript_types` — nunca editar à mão.
- **Nomes de exceção das RPCs são contrato** com `setGift` em `app/actions.ts`: `gift_sold_out`, `gift_inactive`, `gift_not_found`, `max_per_group_exceeded`, `invalid_quantity`.
- **Guarda de mínimo 1 convidado por convite** em `parseConvitePayload`/`saveConvite`: não enfraquecer.
- Copy pt-BR; layout mobile é referência (mudanças de desktop só via `md:`).
- Testes: `npm test` (vitest); imports relativos dentro de `lib/__tests__/`; `server-only` já é stubado pelo alias do `vitest.config.ts`.
- **Janela vermelha esperada:** do fim da Task 2 (types regenerados sem `phone`) até o fim da Task 9, `npx tsc --noEmit` falha — é esperado. Cada task roda só suas suítes vitest; o typecheck/build completo fecha na Task 10.
- Roteamento de modelos (CLAUDE.md): cada task está tagueada `[opus]` ou `[sonnet]`; effort sempre `xhigh`.

---

### Task 1 [sonnet]: Slug puro (`lib/slug.ts`)

**Files:**
- Create: `lib/slug.ts`
- Test: `lib/__tests__/slug.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `generateSlug(random?: () => number): string` (8 chars, alfabeto sem ambíguos `i/l/o/0/1`), `isValidSlug(input: string): boolean`, `SLUG_LENGTH = 8`. Usados por `saveConvite` (Task 8) e `/c/[slug]` (Task 6).

- [ ] **Step 1: Escrever os testes que falham**

```ts
// lib/__tests__/slug.test.ts
import { describe, expect, it } from "vitest";
import { generateSlug, isValidSlug, SLUG_LENGTH } from "../slug";

describe("generateSlug", () => {
  it("gera 8 caracteres do alfabeto sem ambíguos", () => {
    const s = generateSlug();
    expect(s).toHaveLength(SLUG_LENGTH);
    expect(isValidSlug(s)).toBe(true);
    expect(s).not.toMatch(/[il o01]/);
  });
  it("é determinístico com random injetado", () => {
    expect(generateSlug(() => 0)).toBe("aaaaaaaa");
    expect(generateSlug(() => 0.999999)).toBe("99999999");
  });
});

describe("isValidSlug", () => {
  it("aceita só o alfabeto na largura exata", () => {
    expect(isValidSlug("abcd2345")).toBe(true);
    expect(isValidSlug("abcd234")).toBe(false);
    expect(isValidSlug("abcd23450")).toBe(false);
    expect(isValidSlug("ABCD2345")).toBe(false);
    expect(isValidSlug("abcd234l")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run lib/__tests__/slug.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar**

```ts
// lib/slug.ts
const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const SLUG_LENGTH = 8;

export function generateSlug(random: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < SLUG_LENGTH; i++) {
    out += SLUG_ALPHABET[Math.floor(random() * SLUG_ALPHABET.length)];
  }
  return out;
}

export function isValidSlug(input: string): boolean {
  if (input.length !== SLUG_LENGTH) return false;
  for (const ch of input) {
    if (!SLUG_ALPHABET.includes(ch)) return false;
  }
  return true;
}
```

- [ ] **Step 4: Rodar e ver passar** — `npx vitest run lib/__tests__/slug.test.ts` → PASS.
- [ ] **Step 5: Commit** — `git add lib/slug.ts lib/__tests__/slug.test.ts && git commit -m "feat: gerador puro de slug de convite"`

---

### Task 2 [opus]: Migration do banco + regenerar types

**Files:**
- Create: `supabase/migrations/20260803100001_invite_links_remove_phone.sql`
- Overwrite (gerado): `lib/supabase/types.ts`

**Interfaces:**
- Consumes: nada.
- Produces: schema novo — `guest_groups.slug` (not null unique), `guests` sem `phone`, `gift_selections.group_id` (FK `guest_groups`, unique `(gift_id, group_id)`), `gifts.max_per_group`, RPCs `select_gift(p_group_id uuid, p_gift_id uuid, p_quantity integer)` e `unselect_gift(p_group_id uuid, p_gift_id uuid)`, exceção `max_per_group_exceeded`. Types regenerados (todas as tasks seguintes dependem disso).

- [ ] **Step 1: Limpar dados de teste** (só há 1 convite/1 convidado de teste; confirmado com o usuário no design). Via MCP `mcp__supabase__execute_sql`:

```sql
delete from public.gift_selections;
delete from public.guests;
delete from public.guest_groups;
```

- [ ] **Step 2: Aplicar a migration** via MCP `mcp__supabase__apply_migration` com `name: "20260803100001_invite_links_remove_phone"` e exatamente este SQL:

```sql
-- Convite identificado por link (slug); telefone sai; seleções pertencem ao convite.

-- 1. Slug do convite (tabelas estão vazias — sem backfill)
alter table public.guest_groups add column slug text not null unique;

-- 2. Telefone sai (o check de dígitos cai junto)
alter table public.guests drop column phone;

-- 3. Seleções por convite
alter table public.gift_selections drop constraint gift_selections_guest_id_fkey;
alter table public.gift_selections rename column guest_id to group_id;
alter table public.gift_selections
  add constraint gift_selections_group_id_fkey
  foreign key (group_id) references public.guest_groups (id) on delete cascade;
alter index public.gift_selections_guest_id_idx rename to gift_selections_group_id_idx;

-- 4. Limite por convite
alter table public.gifts rename column max_per_guest to max_per_group;

-- 5. RPCs por convite (drop: create or replace não permite renomear parâmetro)
drop function public.select_gift(uuid, uuid, integer);
drop function public.unselect_gift(uuid, uuid);

create function public.select_gift(
  p_group_id uuid,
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

  if p_quantity > v_gift.max_per_group then
    raise exception 'max_per_group_exceeded';
  end if;

  select coalesce(sum(quantity), 0) into v_taken
  from public.gift_selections
  where gift_id = p_gift_id and group_id <> p_group_id;

  if v_taken + p_quantity > v_gift.total_limit then
    raise exception 'gift_sold_out';
  end if;

  insert into public.gift_selections (gift_id, group_id, quantity)
  values (p_gift_id, p_group_id, p_quantity)
  on conflict (gift_id, group_id)
  do update set quantity = excluded.quantity;
end;
$$;

create function public.unselect_gift(
  p_group_id uuid,
  p_gift_id uuid
) returns void
language sql
as $$
  delete from public.gift_selections
  where group_id = p_group_id and gift_id = p_gift_id;
$$;

-- Mesmo hardening das migrations 100005/100007
alter function public.select_gift(uuid, uuid, integer) set search_path = '';
alter function public.unselect_gift(uuid, uuid) set search_path = '';

revoke execute on function public.select_gift(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.unselect_gift(uuid, uuid) from public, anon, authenticated;
```

Nota: o `unique (gift_id, guest_id)` original acompanha o rename da coluna — o `on conflict (gift_id, group_id)` funciona sem recriá-lo. O trigger de `updated_at` (migration 120001) não é afetado.

- [ ] **Step 3: Espelhar o SQL** — gravar o mesmo conteúdo em `supabase/migrations/20260803100001_invite_links_remove_phone.sql`.

- [ ] **Step 4: Verificar o remoto** — via `mcp__supabase__execute_sql`:

```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name in ('guests', 'gift_selections', 'gifts', 'guest_groups')
order by table_name, column_name;
```

Esperado: `guest_groups` tem `slug`; `guests` sem `phone`; `gift_selections` tem `group_id`; `gifts` tem `max_per_group`.

- [ ] **Step 5: Regenerar types** — via MCP `mcp__supabase__generate_typescript_types`, sobrescrever `lib/supabase/types.ts` com o resultado.

- [ ] **Step 6: Commit** — `git add supabase/migrations/20260803100001_invite_links_remove_phone.sql lib/supabase/types.ts && git commit -m "feat: schema por convite — slug, sem telefone, seleções e RPCs por grupo"`

---

### Task 3 [sonnet]: Sessão por convite (`lib/session.ts`)

**Files:**
- Modify: `lib/session.ts`

**Interfaces:**
- Consumes: `signSession`/`verifySession` de `lib/session-core.ts` (inalterados).
- Produces: `createInviteSession(inviteId: string): Promise<void>`, `getSessionInviteId(): Promise<string | null>`, `destroySession(): Promise<void>`. Cookie `invite_session` (30 dias). Usados pelas Tasks 4, 5 e 6.

- [ ] **Step 1: Reescrever o arquivo** (payload agora é o UUID do convite; cookie renomeado invalida sessões antigas que guardavam UUID de convidado):

```ts
import "server-only";
import { cookies } from "next/headers";
import { signSession, verifySession } from "./session-core";

const COOKIE_NAME = "invite_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não configurado");
  return s;
}

export async function createInviteSession(inviteId: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, signSession(inviteId, Date.now() + MAX_AGE_S * 1000, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function getSessionInviteId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token, Date.now(), secret());
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
```

- [ ] **Step 2: Testes do core continuam verdes** — `npx vitest run lib/__tests__/session-core.test.ts` → PASS.
- [ ] **Step 3: Commit** — `git add lib/session.ts && git commit -m "feat: sessão do convidado passa a guardar o convite"`

---

### Task 4 [opus]: Dados do convidado por convite (`lib/guest-data.ts`, `lib/preview-core.ts`)

**Files:**
- Modify: `lib/guest-data.ts`, `lib/preview-core.ts`
- Test: `lib/__tests__/gift-availability.test.ts`, `lib/__tests__/preview-core.test.ts`

**Interfaces:**
- Consumes: `getSessionInviteId` (Task 3); types da Task 2.
- Produces:
  - `computeGiftAvailability(gifts: GiftRow[], selections: {gift_id, group_id, quantity}[], groupId: string): GiftView[]` (assinatura de `GiftView` inalterada).
  - `requireInvite(): Promise<{ invite: { id: string; name: string }; members: GuestRow[]; isPreview: boolean }>` — substitui `requireGuest`.
  - `getGiftSections(groupId: string): Promise<GiftSection[]>`.
  - `makePreviewInvite(): { invite: { id: string; name: string }; members: GuestRow[] }` — substitui `makePreviewGuest`; `PREVIEW_GUEST_ID` mantido exportado.
  - `getSettings`/`siteText` inalterados.

- [ ] **Step 1: Atualizar os testes primeiro** (TDD sobre a lógica pura):

Em `lib/__tests__/gift-availability.test.ts`, trocar o fixture e as seleções para o modelo por grupo — arquivo completo:

```ts
import { describe, expect, it } from "vitest";
import { computeGiftAvailability } from "../guest-data";

type GiftRow = Parameters<typeof computeGiftAvailability>[0][number];

function gift(over: Partial<GiftRow>): GiftRow {
  return {
    id: "g1", category_id: null, name: "Presente", description: null,
    image_url: null, price_cents: null, store_url: null,
    total_limit: 1, max_per_group: 1, is_active: true, sort_order: 0,
    created_at: "", updated_at: "", ...over,
  } as GiftRow;
}

const MY_INVITE = "meu-convite";

describe("computeGiftAvailability", () => {
  it("presente livre aparece com maxSelectable = min(max_per_group, restante)", () => {
    const v = computeGiftAvailability([gift({ total_limit: 3, max_per_group: 2 })], [], MY_INVITE);
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(0);
    expect(v[0].maxSelectable).toBe(2);
  });
  it("esgotado por outros convites some", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2 })],
      [{ gift_id: "g1", group_id: "a", quantity: 1 }, { gift_id: "g1", group_id: "b", quantity: 1 }],
      MY_INVITE
    );
    expect(v).toHaveLength(0);
  });
  it("esgotado mas meu continua visível para desfazer", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2, max_per_group: 2 })],
      [{ gift_id: "g1", group_id: MY_INVITE, quantity: 1 }, { gift_id: "g1", group_id: "b", quantity: 1 }],
      MY_INVITE
    );
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(1);
    expect(v[0].maxSelectable).toBe(1);
  });
  it("stepper limitado pelo restante global", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 3, max_per_group: 3 })],
      [{ gift_id: "g1", group_id: "b", quantity: 2 }],
      MY_INVITE
    );
    expect(v[0].maxSelectable).toBe(1);
  });
  it("inativo some mesmo sendo meu", () => {
    const v = computeGiftAvailability(
      [gift({ is_active: false })],
      [{ gift_id: "g1", group_id: MY_INVITE, quantity: 1 }],
      MY_INVITE
    );
    expect(v).toHaveLength(0);
  });
});
```

Em `lib/__tests__/preview-core.test.ts` — arquivo completo:

```ts
import { describe, expect, it } from "vitest";
import { PREVIEW_GUEST_ID, makePreviewInvite } from "../preview-core";

describe("makePreviewInvite", () => {
  it("cria convite fictício com um membro sem respostas", () => {
    const p = makePreviewInvite();
    expect(p.members).toHaveLength(1);
    expect(p.members[0].id).toBe(PREVIEW_GUEST_ID);
    expect(p.members[0].group_id).toBe(p.invite.id);
    expect(p.invite.name).toBe("Convidado(a)");
    expect(p.members[0].confirmed_at).toBeNull();
    expect(p.members[0].declined_at).toBeNull();
  });

  it("é determinístico", () => {
    expect(makePreviewInvite()).toEqual(makePreviewInvite());
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run lib/__tests__/gift-availability.test.ts lib/__tests__/preview-core.test.ts` → FAIL.

- [ ] **Step 3: Implementar `lib/preview-core.ts`** — arquivo completo:

```ts
import type { Database } from "./supabase/types";

type GuestRow = Database["public"]["Tables"]["guests"]["Row"];

export const PREVIEW_GUEST_ID = "00000000-0000-4000-8000-000000000001";
const PREVIEW_GROUP_ID = "00000000-0000-4000-8000-000000000002";
const PREVIEW_TS = "2026-01-01T00:00:00.000Z";

export function makePreviewInvite(): { invite: { id: string; name: string }; members: GuestRow[] } {
  return {
    invite: { id: PREVIEW_GROUP_ID, name: "Convidado(a)" },
    members: [{
      id: PREVIEW_GUEST_ID,
      group_id: PREVIEW_GROUP_ID,
      name: "Convidado(a)",
      confirmed_at: null,
      declined_at: null,
      created_at: PREVIEW_TS,
      updated_at: PREVIEW_TS,
    }],
  };
}
```

- [ ] **Step 4: Implementar `lib/guest-data.ts`** — mudanças pontuais:
  - `SelectionSlice`: `Pick<..., "gift_id" | "group_id" | "quantity">`.
  - `computeGiftAvailability(gifts, selections, groupId)`: `const mine = sel.find((s) => s.group_id === groupId)?.quantity ?? 0;` e `maxSelectable: Math.min(g.max_per_group, mine + Math.max(remaining, 0))`.
  - Substituir `requireGuest` por:

```ts
export async function requireInvite(): Promise<{
  invite: { id: string; name: string };
  members: GuestRow[];
  isPreview: boolean;
}> {
  const inviteId = await getSessionInviteId();
  if (!inviteId) {
    if (await isPreviewActive()) {
      const preview = makePreviewInvite();
      return { ...preview, isPreview: true };
    }
    redirect("/");
  }
  const supabase = createAdminClient();
  const { data: group } = await supabase
    .from("guest_groups").select("id, name").eq("id", inviteId).maybeSingle();
  if (!group) redirect("/");
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", group.id).order("created_at");
  return { invite: { id: group.id, name: group.name }, members: members ?? [], isPreview: false };
}
```

  - `getGiftSections(groupId: string)`: select de seleções vira `select("gift_id, group_id, quantity")`; chamada `computeGiftAvailability(..., groupId)`.
  - Imports: `getSessionInviteId` (Task 3), `makePreviewInvite`.

- [ ] **Step 5: Rodar e ver passar** — `npx vitest run lib/__tests__/gift-availability.test.ts lib/__tests__/preview-core.test.ts` → PASS.
- [ ] **Step 6: Commit** — `git add lib/guest-data.ts lib/preview-core.ts lib/__tests__/gift-availability.test.ts lib/__tests__/preview-core.test.ts && git commit -m "feat: disponibilidade de presentes e sessão de dados por convite"`

---

### Task 5 [opus]: Actions do convidado (`app/actions.ts`)

**Files:**
- Modify: `app/actions.ts`

**Interfaces:**
- Consumes: `requireInvite` (Task 4), `getSessionInviteId`/`destroySession` (Task 3), RPCs com `p_group_id` (Task 2).
- Produces: `saveAttendance(confirmedIds: string[])`, `setGift(giftId, quantity): Promise<SetGiftResult>`, `logout()` — mesmas assinaturas públicas de hoje. `login` e `LoginState` deixam de existir.

- [ ] **Step 1: Remover `login` e `LoginState`** (o form que os usava é removido na Task 6; a janela vermelha de typecheck é esperada).

- [ ] **Step 2: Adaptar as actions restantes:**
  - `saveAttendance`: `const { invite, members, isPreview } = await requireInvite();` — `valid` vem de `members.map((g) => g.id)`; laço `for (const member of members)`; resto igual (confirmar grava `confirmed_at`, desmarcar grava `declined_at` e apaga seleções do convidado — as seleções agora são do grupo, então o delete por `guest_id` sai; ver nota abaixo).
  - **Nota de comportamento (decisão do design):** seleções pertencem ao convite. O bloco que apagava `gift_selections` por convidado recusado muda: apagar as seleções do convite **somente quando nenhum membro ficou confirmado** (recusa total):

```ts
export async function saveAttendance(confirmedIds: string[]): Promise<void> {
  const { invite, members, isPreview } = await requireInvite();
  const valid = new Set(members.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  if (isPreview) redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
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
  if (confirmed.length === 0) {
    const { error } = await supabase.from("gift_selections").delete().eq("group_id", invite.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
}
```

  - `setGift`: `const { invite, isPreview } = await requireInvite();` e RPCs `{ p_group_id: invite.id, ... }`. Mapeamento de erros inalterado (`max_per_group_exceeded` continua caindo em `generic`, como `max_per_guest_exceeded` hoje).
  - `logout`: trocar `getSessionGuestId` por `getSessionInviteId`; resto igual.

- [ ] **Step 3: Verificação pontual** — `grep -n "requireGuest\|p_guest_id\|getSessionGuestId\|login" app/actions.ts` → nenhuma ocorrência (exceto `logout`).
- [ ] **Step 4: Commit** — `git add app/actions.ts && git commit -m "feat: actions do convidado operam por convite"`

---

### Task 6 [sonnet]: Rota `/c/[slug]` + página inicial sem login

**Files:**
- Create: `app/c/[slug]/route.ts`, `app/convite-nao-encontrado/page.tsx`
- Modify: `app/page.tsx`
- Delete: `components/guest/login-form.tsx`

**Interfaces:**
- Consumes: `isValidSlug` (Task 1), `createInviteSession`/`getSessionInviteId` (Task 3), `createAdminClient`.
- Produces: rota GET `/c/<slug>` (única porta de entrada do convidado); página `/convite-nao-encontrado`.

- [ ] **Step 1: Ler os docs do Next 16** sobre route handlers e cookies em `node_modules/next/dist/docs/` (AGENTS.md exige — a API pode divergir do conhecimento de treino).

- [ ] **Step 2: Criar `app/c/[slug]/route.ts`** (cookies só podem ser gravados em Server Action ou Route Handler — por isso não é uma page):

```ts
import { redirect } from "next/navigation";
import { isValidSlug } from "@/lib/slug";
import { createInviteSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (isValidSlug(slug)) {
    const { data } = await createAdminClient()
      .from("guest_groups").select("id").eq("slug", slug).maybeSingle();
    if (data) {
      await createInviteSession(data.id);
      redirect("/convite");
    }
  }
  redirect("/convite-nao-encontrado");
}
```

(Se o doc do Next 16 divergir — ex.: shape de `params` ou forma de setar cookie em handler — seguir o doc e manter o comportamento: sessão criada + redirect.)

- [ ] **Step 3: Criar `app/convite-nao-encontrado/page.tsx`:**

```tsx
export default function ConviteNaoEncontradoPage() {
  return (
    <main className="shell flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">
      <h1 className="font-display text-[28px] font-semibold leading-[1.15] text-ink">
        Convite não encontrado
      </h1>
      <p className="mt-3 max-w-[300px] text-sm leading-relaxed text-inkmuted">
        Esse link não corresponde a nenhum convite. Confira se ele foi copiado
        por inteiro ou peça o link de novo para quem te convidou.
      </p>
    </main>
  );
}
```

- [ ] **Step 4: Reescrever `app/page.tsx`** — manter o hero (foto, nomes do casal, data) e a checagem de sessão; remover `LoginForm` e o `login_hint`; o rodapé vira orientação:
  - Trocar `getSessionGuestId` por `getSessionInviteId` e a checagem `.from("guests")` por `.from("guest_groups").select("id").eq("id", inviteId)`.
  - Substituir o bloco `<h2>Que bom te ver por aqui!</h2>…<LoginForm />` por:

```tsx
<div className="shell flex flex-1 flex-col px-6 pb-8 pt-7">
  <h2 className="font-display text-2xl font-semibold text-ink">Que bom te ver por aqui!</h2>
  <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
    Para confirmar sua presença e escolher um presente, abra o site pelo link
    do seu convite — aquele que você recebeu no WhatsApp.
  </p>
  <p className="mt-3 text-sm leading-relaxed text-inkmuted">
    Não achou o link? É só pedir de novo para quem te convidou.
  </p>
</div>
```

  - Remover imports não usados (`LoginForm`).

- [ ] **Step 5: Apagar `components/guest/login-form.tsx`** — `git rm components/guest/login-form.tsx`.
- [ ] **Step 6: Verificação pontual** — `grep -rn "login-form\|LoginForm\|login_hint" app components lib` → só a ocorrência de `login_hint` no admin (sai na Task 8/9).
- [ ] **Step 7: Commit** — `git add -A app/c app/convite-nao-encontrado app/page.tsx && git commit -m "feat: entrada por link de convite e página inicial sem login"`

---

### Task 7 [sonnet]: Telas do convidado por convite

**Files:**
- Modify: `app/convite/page.tsx`, `app/presenca/page.tsx`, `app/presentes/page.tsx`, `app/confirmacao/page.tsx`, `components/guest/attendance-list.tsx`

**Interfaces:**
- Consumes: `requireInvite` (Task 4).
- Produces: `Member = { id: string; name: string; confirmed: boolean }` (sem `isYou`) em `attendance-list.tsx`.

- [ ] **Step 1: `app/convite/page.tsx`** — `const { invite, members } = await requireInvite();`; saudação usa o nome do convite; `answered` olha todos os membros:

```tsx
const answered = members.some((g) => g.confirmed_at || g.declined_at);
```

```tsx
<div className="text-[13px] text-inkmuted">Olá,</div>
<h1 className="font-display text-[28px] font-semibold leading-[1.1] text-ink">{invite.name}</h1>
```

- [ ] **Step 2: `app/presenca/page.tsx`** — `const { members } = await requireInvite();`; mapear sem `isYou`; ajustar o texto de apoio:

```tsx
const list: Member[] = members.map((g) => ({
  id: g.id,
  name: g.name,
  confirmed: Boolean(g.confirmed_at),
}));
```

Texto de apoio: `Este convite inclui as pessoas abaixo. Marque quem vai poder ir.`

- [ ] **Step 3: `components/guest/attendance-list.tsx`** — `export type Member = { id: string; name: string; confirmed: boolean };` e remover o sub-label "Você"/"Convite relacionado" (o `<div>` com `m.isYou`) — a linha fica só com o nome + switch.

- [ ] **Step 4: `app/presentes/page.tsx`** — `const { invite } = await requireInvite();` e `getGiftSections(invite.id)`.

- [ ] **Step 5: `app/confirmacao/page.tsx`** — `const { invite, members, isPreview } = await requireInvite();`; `displayGroup` parte de `members`; seleções: `.eq("group_id", invite.id)` no lugar de `.eq("guest_id", guest.id)`.

- [ ] **Step 6: Verificação pontual** — `grep -rn "requireGuest\|isYou" app components` → nenhuma ocorrência.
- [ ] **Step 7: Commit** — `git add app/convite app/presenca app/presentes app/confirmacao components/guest/attendance-list.tsx && git commit -m "feat: telas do convidado operam por convite"`

---

### Task 8 [opus]: Admin — validação, actions e dados

**Files:**
- Modify: `lib/admin-validate.ts`, `app/admin/actions.ts`, `lib/admin-data.ts`
- Test: `lib/__tests__/admin-validate.test.ts`, `lib/__tests__/admin-activity.test.ts`

**Interfaces:**
- Consumes: `generateSlug` (Task 1), schema da Task 2.
- Produces:
  - `ConviteGuestInput = { id: string | null; name: string; resetAnswer: boolean }`; `parseConvitePayload` sem phone; `validateGuestName(name: string): string | null` substitui `validateGuestInput`.
  - `Convite = { id: string; name: string; slug: string; guests: GuestRow[] }` em `admin-data`; `getAllGuestPhones` removido.
  - `SelectionActivity = { groupName: string; giftName: string; quantity: number; updatedAt: string }` em `buildActivity`; `AdminGiftSummary.choosers` = nomes de convites.
  - `saveGift` grava `max_per_group` a partir do campo de form `maxPerGroup` (UI na Task 9).
  - `saveSiteTexts` deixa de gravar `login_hint`.

- [ ] **Step 1: Atualizar os testes primeiro.**

`lib/__tests__/admin-validate.test.ts` — substituir os describes de `validateGuestInput` e `parseConvitePayload` (demais describes intocados):

```ts
import {
  parsePriceToCents, validateGiftLimits, validateGuestName, validateImageMeta,
} from "../admin-validate";
import { parseConvitePayload } from "../admin-validate";

describe("validateGuestName", () => {
  it("aceita nome válido", () => {
    expect(validateGuestName("Ana Silva")).toBeNull();
    expect(validateGuestName("Jô")).toBeNull();
  });
  it("rejeita nome curto", () => {
    expect(validateGuestName("A")).toBe("Informe o nome completo.");
    expect(validateGuestName("  ")).toBe("Informe o nome completo.");
  });
});

describe("parseConvitePayload", () => {
  const g = (over: Record<string, unknown> = {}) => ({ id: null, name: "Ana Silva", resetAnswer: false, ...over });

  it("payload válido preserva flags", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ id: "abc", name: "Bia Reis", resetAnswer: true })]), "[]");
    expect(r).toEqual({
      ok: true,
      guests: [
        { id: null, name: "Ana Silva", resetAnswer: false },
        { id: "abc", name: "Bia Reis", resetAnswer: true },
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
  it("convidado inválido no meio rejeita tudo", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ name: "X" })]), "[]");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("Informe o nome completo.");
  });
  it("removedIds filtra não-strings", () => {
    const r = parseConvitePayload(JSON.stringify([g()]), JSON.stringify(["x", 1, "", "y"]));
    if (r.ok) expect(r.removedIds).toEqual(["x", "y"]);
    expect(r.ok).toBe(true);
  });
});
```

`lib/__tests__/admin-activity.test.ts` — fixture sem `phone`, seleção com `groupName`:

```ts
const guest = (over: Record<string, unknown>) => ({
  id: "g", group_id: "grp", name: "Ana",
  confirmed_at: null, declined_at: null, created_at: "", updated_at: "", ...over,
});
```

e no primeiro teste: `[{ groupName: "Ana e Beto", giftName: "Panela", quantity: 2, updatedAt: "2026-07-20T11:00:00Z" }]` com expectativa `"Ana e Beto escolheu Panela ×2"`. No segundo: `guestName` → `groupName`.

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run lib/__tests__/admin-validate.test.ts lib/__tests__/admin-activity.test.ts` → FAIL.

- [ ] **Step 3: `lib/admin-validate.ts`:**
  - Remover `import { normalizePhone }`.
  - `validateGuestInput` vira `validateGuestName(name: string)` (só a regra dos 2+ caracteres, mesma mensagem).
  - `ConviteGuestInput = { id: string | null; name: string; resetAnswer: boolean }`; no parser, remover a leitura de `phone` e validar com `validateGuestName(name)`. Guarda de lista vazia intocada.

- [ ] **Step 4: `app/admin/actions.ts` (`saveConvite`):**
  - Import `generateSlug` de `@/lib/slug`.
  - Insert de convite novo com slug e retry para colisão (unique violation `23505`):

```ts
let conviteId = id;
let existingIds = new Set<string>();
if (conviteId) {
  // ... (bloco existente de update inalterado)
} else {
  if (willInsert === 0) {
    return { error: "O convite precisa de pelo menos um convidado." };
  }
  let created: { id: string } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    const { data, error } = await supabase
      .from("guest_groups").insert({ name, slug: generateSlug() }).select("id").single();
    if (error && error.code === "23505") continue;
    if (error || !data) return { error: "Não deu certo salvar. Tente de novo." };
    created = data;
  }
  if (!created) return { error: "Não deu certo salvar. Tente de novo." };
  conviteId = created.id;
}
```

  - Inserts/updates de `guests` sem `phone`: `insert({ name: g.name, group_id: conviteId })` e patch `{ name: g.name, group_id: conviteId }`.
  - `saveGift`: ler `maxPerGroup` do form (`Number(formData.get("maxPerGroup"))`) e gravar `max_per_group` (variável local pode se chamar `maxPerGroup`); mensagem de `validateGiftLimits` inalterada.
  - `saveSiteTexts`: remover `login_hint: val("loginHint")` do objeto `merged` (chave antiga simplesmente deixa de ser gravada; sobra inofensiva no JSON de quem já tem).

- [ ] **Step 5: `lib/admin-data.ts`:**
  - Remover `getAllGuestPhones`.
  - `SelectionActivity`: `guestName` → `groupName`; texto `` `${s.groupName} escolheu ${s.giftName}...` ``.
  - `getDashboard`: select de seleções vira `select("gift_id, quantity, updated_at, guest_groups(name), gifts(name)")`; `choosers` e `activity` usam `s.guest_groups!.name`.
  - `Convite = { id: string; name: string; slug: string; guests: GuestRow[] }`; `getConvites`/`getConvite` incluem `slug: gr.slug` / `slug: group.slug`.

- [ ] **Step 6: Rodar e ver passar** — `npx vitest run lib/__tests__/admin-validate.test.ts lib/__tests__/admin-activity.test.ts` → PASS.
- [ ] **Step 7: Commit** — `git add lib/admin-validate.ts lib/admin-data.ts app/admin/actions.ts lib/__tests__/admin-validate.test.ts lib/__tests__/admin-activity.test.ts && git commit -m "feat(admin): convites com slug e sem telefone"`

---

### Task 9 [sonnet]: Admin — UI (form, lista, copiar link, settings)

**Files:**
- Modify: `components/admin/convite-form.tsx`, `components/admin/convite-list.tsx`, `app/admin/(painel)/convidados/page.tsx`, `app/admin/(painel)/convidados/novo/page.tsx`, `app/admin/(painel)/convidados/[id]/page.tsx`, `components/admin/gift-form.tsx`, `app/admin/(painel)/presentes/[id]/page.tsx`, `components/admin/event-settings-form.tsx`, `app/admin/(painel)/evento/page.tsx`
- Create: `components/admin/copy-link-button.tsx`

**Interfaces:**
- Consumes: `Convite` com `slug`, `parseConvitePayload` sem phone (Task 8).
- Produces: `ConviteFormData = { id: string | null; name: string; guests: { id: string; name: string; answered: boolean }[] }` (sem `allPhones`); `ConviteEntry` com `slug`; `<CopyLinkButton slug={...} />`.

- [ ] **Step 1: `components/admin/copy-link-button.tsx`** (client; monta a URL no clique com `window.location.origin` — não precisa de env):

```tsx
"use client";

import { useState } from "react";

export function CopyLinkButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/c/${slug}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard indisponível (http antigo) — sem feedback
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-app border border-line px-3 py-1.5 font-label text-[10.5px] font-bold uppercase tracking-[0.08em] text-brand"
    >
      {copied ? "Copiado!" : "Copiar link"}
    </button>
  );
}
```

(`preventDefault`/`stopPropagation` porque o botão vive dentro do `<Link>` do card na lista.)

- [ ] **Step 2: `components/admin/convite-form.tsx`:**
  - Remover: prop `allPhones`, `duplicateOf`, imports `formatPhoneMask`/`normalizePhone`, o `<input>` de telefone e o aviso de duplicado.
  - `Row = { key, id, name, answered, resetAnswer }`; payload `JSON.stringify(rows.map((r) => ({ id: r.id, name: r.name, resetAnswer: r.resetAnswer })))`.
  - `ConviteFormData.guests` sem `phone`.

- [ ] **Step 3: `components/admin/convite-list.tsx`:**
  - `ConviteEntry = { id: string; name: string; slug: string; guests: { id; name; state }[] }` (sem phone).
  - Remover a linha `{formatPhoneMask(g.phone)}` e o import.
  - No header do card (ao lado do contador), renderizar `<CopyLinkButton slug={c.slug} />`.

- [ ] **Step 4: Páginas de convidados:**
  - `page.tsx`: `entries` com `slug: c.slug` e guests sem `phone`.
  - `novo/page.tsx` e `[id]/page.tsx`: remover `getAllGuestPhones`/prop `allPhones`; `[id]` mapeia guests sem `phone`. Na página `[id]`, mostrar o link abaixo do título: `<CopyLinkButton slug={convite.slug} />` (exige `slug` vindo de `getConvite`).

- [ ] **Step 5: Presentes:** `components/admin/gift-form.tsx` — campo `maxPerGuest` vira `maxPerGroup` (id/name/label): label `Máx. por convite`; `app/admin/(painel)/presentes/[id]/page.tsx` — `maxPerGroup: gift.max_per_group`; tipo do form `maxPerGroup: number`.

- [ ] **Step 6: Settings:** `components/admin/event-settings-form.tsx` — remover o campo "Frase do login" (`loginHint`) do form e do tipo; `app/admin/(painel)/evento/page.tsx` — remover `loginHint: siteText(settings, "login_hint") ?? ""`.

- [ ] **Step 7: Verificação de sobras** — `grep -rn "phone\|allPhones\|loginHint\|login_hint\|maxPerGuest\|max_per_guest" app components lib --include="*.ts" --include="*.tsx" | grep -v __tests__` → nenhuma ocorrência (exceto `lib/format.ts`, que sai na Task 10).
- [ ] **Step 8: Typecheck volta ao verde** — `npx tsc --noEmit` → sem erros.
- [ ] **Step 9: Commit** — `git add -A components/admin app/admin && git commit -m "feat(admin): UI de convites sem telefone, com copiar link"`

---

### Task 10 [sonnet]: Limpeza final, docs e verificação completa

**Files:**
- Modify: `lib/format.ts`, `lib/__tests__/format.test.ts`, `CLAUDE.md`

**Interfaces:**
- Consumes: tudo anterior.
- Produces: branch verde (test + lint + build).

- [ ] **Step 1: `lib/format.ts`** — remover `normalizePhone` e `formatPhoneMask` (confirmar antes que ninguém mais importa: `grep -rn "normalizePhone\|formatPhoneMask" app components lib --include="*.ts" --include="*.tsx"` → só `lib/format.ts` e o teste). `normalizeName` fica (usado na busca da lista de convites).

- [ ] **Step 2: `lib/__tests__/format.test.ts`** — remover os describes `normalizePhone` e `formatPhoneMask` e os imports correspondentes.

- [ ] **Step 3: Atualizar `CLAUDE.md`** (seção Arquitetura) — reescrever os trechos que descrevem o modelo antigo:
  - "identifica-se com nome + telefone (o telefone é a senha)" → "entra pelo link único do convite (`/c/<slug>`)".
  - Bloco "Sessões próprias": payload do cookie `invite_session` = UUID do convite (30 dias); `requireGuest()` → `requireInvite()`.
  - Bloco "Convites": convidados não têm mais telefone; convite tem `slug` para o link; form envia `payload` de nomes.
  - Bloco "Limites de presente": exceções agora incluem `max_per_group_exceeded`; seleções por convite (`gift_selections.group_id`); `max_per_group`.
  - Bloco "Actions": remover menção ao login por nome+telefone; mencionar entrada por `/c/[slug]`.

- [ ] **Step 4: Verificação completa:**
  - `npm test` → todas as suítes PASS.
  - `npm run lint` → sem erros.
  - `npm run build` → sucesso (inclui typecheck).
- [ ] **Step 5: Commit** — `git add lib/format.ts lib/__tests__/format.test.ts CLAUDE.md && git commit -m "chore: remove utilitários de telefone e atualiza docs"`

---

## Self-review (executado na escrita do plano)

- **Cobertura do spec:** slug/links (Tasks 1, 2, 6, 8, 9), remoção do phone em banco/validação/UI (2, 8, 9, 10), sessão por convite (3), seleções e RPCs por grupo (2, 4, 5), telas do convidado (6, 7), preview (4), copiar link (9), CLAUDE.md (10). Página `/` sem form (6). ✓
- **Decisão nova explicitada:** seleções do convite só são apagadas em recusa total (Task 5) — antes eram por convidado recusado; com seleções por grupo, apagar por membro recusado não faz mais sentido.
- **Consistência de nomes:** `createInviteSession`/`getSessionInviteId` (3→5,6), `requireInvite` (4→5,7), `makePreviewInvite` (4), `max_per_group`/`maxPerGroup` (2→8,9), `validateGuestName` (8), `Convite.slug` (8→9), `groupName` em `SelectionActivity` (8). ✓
