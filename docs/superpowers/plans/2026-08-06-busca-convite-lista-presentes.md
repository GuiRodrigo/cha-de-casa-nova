# Busca de convite por nome + lista de presentes fora do fluxo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entrada universal na home (busca do convite pelo nome do convidado, sem senha) e lista de presentes acessível fora do fluxo de confirmação, com link divulgável `/presentes` e mensagem editável na entrada.

**Architecture:** Lógica pura de busca (normalização de acentos + filtro em memória) em `lib/invite-search.ts`, testada no Vitest. Server Actions novas em `app/actions.ts` (`searchGuests`, `enterInviteByGuest`) usam `createAdminClient()` e o `createInviteSession()` existente. O rodapé de `/presentes` adapta ao contexto via query params (`?fluxo=1` no fluxo de presença; sem param = por fora). Nenhuma migration: a frase editável é a chave nova `gift_gate_message` em `settings.site_texts` (JSON).

**Tech Stack:** Next.js 16 App Router (Server Components + Server Actions), Supabase (admin client server-side), Tailwind v4 com tokens próprios, Vitest.

**Spec:** `docs/superpowers/specs/2026-08-06-busca-convite-lista-presentes-design.md`

## Global Constraints

- Todo copy em pt-BR, com acentuação correta.
- Mobile-first: celular é o layout de referência; NÃO alterar o visual mobile das telas existentes além do especificado; nada de mudanças desktop fora de `md:`.
- NENHUMA migration/mudança de schema. `site_texts` é JSON — chave nova `gift_gate_message` apenas.
- `lib/invite-search.ts` NÃO pode importar `server-only` nem o admin client: é importado por componente client e pelos testes.
- Acesso a dados só via `createAdminClient()` em Server Components/Actions (nunca em código client).
- Testes: só em `lib/__tests__/`, imports relativos (sem `@/`), rodar com `npx vitest run`.
- Next 16: `params` e `searchParams` de páginas são `Promise` — sempre `await`. Em caso de dúvida sobre APIs, consultar `node_modules/next/dist/docs/`.
- Tokens de tema do projeto (`brand`, `softbg`, `ink`, `inkmuted`, `line`, `rounded-app`) e classes `.btn-primary`, `.btn-ghost`, `.btn-back`, `.label-upper` — NÃO usar tokens shadcn (`primary`/`muted`).
- Commits frequentes na branch `feat/busca-convite-por-nome`, mensagens em pt-BR seguindo o padrão do repo (`feat:`, `fix:`, `docs:`), terminando com `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Lógica pura de busca (`lib/invite-search.ts`) — TDD

**Files:**
- Create: `lib/invite-search.ts`
- Test: `lib/__tests__/invite-search.test.ts`

**Interfaces:**
- Consumes: nada (módulo puro, zero dependências).
- Produces (usado pelas Tasks 2, 3 e 4):
  - `type GuestSlice = { id: string; name: string; group_id: string }`
  - `type InviteMatch = { guestId: string; name: string; otherNames: string[] }`
  - `const MIN_QUERY_LENGTH = 3`, `const MAX_RESULTS = 8`
  - `normalizeName(s: string): string`
  - `searchInviteMatches(guests: GuestSlice[], query: string): InviteMatch[]`
  - `formatNameList(names: string[]): string`
  - `resolveDestino(destino: unknown): "/convite" | "/presentes"`

- [ ] **Step 1: Escrever os testes que falham**

Criar `lib/__tests__/invite-search.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  MAX_RESULTS,
  MIN_QUERY_LENGTH,
  formatNameList,
  normalizeName,
  resolveDestino,
  searchInviteMatches,
} from "../invite-search";

const g = (id: string, name: string, group: string) => ({ id, name, group_id: group });

describe("normalizeName", () => {
  it("remove acentos, baixa a caixa e apara espaços", () => {
    expect(normalizeName("  João ")).toBe("joao");
    expect(normalizeName("ÉMANUELLY")).toBe("emanuelly");
    expect(normalizeName("Conceição")).toBe("conceicao");
  });
});

describe("searchInviteMatches", () => {
  const guests = [
    g("g1", "João Silva", "grupo-a"),
    g("g2", "Maria Silva", "grupo-a"),
    g("g3", "Ana Souza", "grupo-a"),
    g("g4", "Joana Lima", "grupo-b"),
  ];

  it("exige o mínimo de caracteres após normalizar", () => {
    expect(MIN_QUERY_LENGTH).toBe(3);
    expect(searchInviteMatches(guests, "jo")).toEqual([]);
    expect(searchInviteMatches(guests, "  Jo ")).toEqual([]);
    expect(searchInviteMatches(guests, "")).toEqual([]);
  });

  it("casa ignorando acentos e caixa, nos dois sentidos", () => {
    expect(searchInviteMatches(guests, "joao").map((m) => m.guestId)).toEqual(["g1"]);
    expect(searchInviteMatches([g("x", "Joao Prado", "gr")], "JOÃO")).toHaveLength(1);
  });

  it("casa substring em qualquer posição do nome", () => {
    expect(searchInviteMatches(guests, "silva").map((m) => m.guestId)).toEqual(["g1", "g2"]);
  });

  it("monta otherNames com os demais do mesmo convite", () => {
    const [m] = searchInviteMatches(guests, "maria");
    expect(m.name).toBe("Maria Silva");
    expect(m.otherNames).toEqual(["João Silva", "Ana Souza"]);
  });

  it("convite individual tem otherNames vazio", () => {
    const [m] = searchInviteMatches(guests, "joana");
    expect(m.otherNames).toEqual([]);
  });

  it("limita a MAX_RESULTS resultados", () => {
    const many = Array.from({ length: 20 }, (_, i) => g(`id${i}`, `Fulano ${i}`, `gr${i}`));
    expect(searchInviteMatches(many, "fulano")).toHaveLength(MAX_RESULTS);
  });
});

describe("formatNameList", () => {
  it("junta nomes com vírgula e 'e' final", () => {
    expect(formatNameList(["Ana"])).toBe("Ana");
    expect(formatNameList(["Ana", "Bia"])).toBe("Ana e Bia");
    expect(formatNameList(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
  });
});

describe("resolveDestino", () => {
  it("só aceita 'presentes'; o resto cai no convite", () => {
    expect(resolveDestino("presentes")).toBe("/presentes");
    expect(resolveDestino("admin")).toBe("/convite");
    expect(resolveDestino(undefined)).toBe("/convite");
    expect(resolveDestino(["presentes"])).toBe("/convite");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run lib/__tests__/invite-search.test.ts`
Expected: FAIL — módulo `../invite-search` não existe.

- [ ] **Step 3: Implementar `lib/invite-search.ts`**

```ts
export type GuestSlice = { id: string; name: string; group_id: string };
export type InviteMatch = { guestId: string; name: string; otherNames: string[] };

export const MIN_QUERY_LENGTH = 3;
export const MAX_RESULTS = 8;

export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function searchInviteMatches(guests: GuestSlice[], query: string): InviteMatch[] {
  const q = normalizeName(query);
  if (q.length < MIN_QUERY_LENGTH) return [];
  const byGroup = new Map<string, GuestSlice[]>();
  for (const guest of guests) {
    const list = byGroup.get(guest.group_id) ?? [];
    list.push(guest);
    byGroup.set(guest.group_id, list);
  }
  const matches: InviteMatch[] = [];
  for (const guest of guests) {
    if (!normalizeName(guest.name).includes(q)) continue;
    const otherNames = (byGroup.get(guest.group_id) ?? [])
      .filter((m) => m.id !== guest.id)
      .map((m) => m.name);
    matches.push({ guestId: guest.id, name: guest.name, otherNames });
    if (matches.length >= MAX_RESULTS) break;
  }
  return matches;
}

export function formatNameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export function resolveDestino(destino: unknown): "/convite" | "/presentes" {
  return destino === "presentes" ? "/presentes" : "/convite";
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run lib/__tests__/invite-search.test.ts`
Expected: PASS (todas as suítes).

- [ ] **Step 5: Rodar a suíte inteira e commitar**

Run: `npm test` — Expected: tudo verde.

```bash
git add lib/invite-search.ts lib/__tests__/invite-search.test.ts
git commit -m "feat: lógica pura de busca de convite por nome

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Server Actions do convidado (`searchGuests`, `enterInviteByGuest`, fluxo com `?fluxo=1`)

**Files:**
- Modify: `app/actions.ts`

**Interfaces:**
- Consumes (Task 1): `searchInviteMatches`, `resolveDestino`, `type InviteMatch` de `@/lib/invite-search`; `createInviteSession(inviteId: string)` de `@/lib/session` (já existe).
- Produces (usado pela Task 3):
  - `searchGuests(query: string): Promise<InviteMatch[]>`
  - `enterInviteByGuest(guestId: string, destino?: string): Promise<{ error: string } | undefined>` — retorna objeto só em erro; no sucesso faz `redirect()` (lança, nunca retorna).

- [ ] **Step 1: Adicionar as actions novas**

Em `app/actions.ts`, adicionar aos imports existentes:

```ts
import { createInviteSession } from "@/lib/session";
import { resolveDestino, searchInviteMatches, type InviteMatch } from "@/lib/invite-search";
```

(`destroySession, getSessionInviteId` já são importados de `@/lib/session` — unificar no mesmo import.)

Adicionar ao final do arquivo:

```ts
export async function searchGuests(query: string): Promise<InviteMatch[]> {
  const { data } = await createAdminClient().from("guests").select("id, name, group_id");
  return searchInviteMatches(data ?? [], query);
}

export async function enterInviteByGuest(
  guestId: string,
  destino?: string
): Promise<{ error: string } | undefined> {
  const { data } = await createAdminClient()
    .from("guests")
    .select("group_id")
    .eq("id", guestId)
    .maybeSingle();
  if (!data) return { error: "Não encontramos mais esse convite. Tente buscar de novo." };
  await createInviteSession(data.group_id);
  redirect(resolveDestino(destino));
}
```

Nota: `guestId` malformado (não-UUID) faz a query retornar erro e `data` fica `null` — cai no retorno de erro amigável, sem crash.

- [ ] **Step 2: Fluxo de presença passa a apontar para `/presentes?fluxo=1`**

Em `saveAttendance` (mesmo arquivo), trocar as DUAS ocorrências de redirect:

```ts
if (isPreview) redirect(confirmed.length > 0 ? "/presentes?fluxo=1" : "/confirmacao");
```

e

```ts
redirect(confirmed.length > 0 ? "/presentes?fluxo=1" : "/confirmacao");
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add app/actions.ts
git commit -m "feat: actions de busca de convite e entrada por convidado

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Componente `InviteSearch` + home com busca e mensagem editável

**Files:**
- Create: `components/guest/invite-search.tsx`
- Modify: `app/page.tsx`

**Interfaces:**
- Consumes: `searchGuests`, `enterInviteByGuest` (Task 2); `MIN_QUERY_LENGTH`, `normalizeName`, `formatNameList`, `resolveDestino`, `type InviteMatch` (Task 1); `siteText` de `@/lib/guest-data` (já existe).
- Produces: `<InviteSearch destino={string | undefined} />`.

- [ ] **Step 1: Criar `components/guest/invite-search.tsx`**

```tsx
"use client";

import { useEffect, useState, useTransition } from "react";
import { enterInviteByGuest, searchGuests } from "@/app/actions";
import {
  MIN_QUERY_LENGTH,
  formatNameList,
  normalizeName,
  type InviteMatch,
} from "@/lib/invite-search";

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export function InviteSearch({ destino }: { destino?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<InviteMatch[] | null>(null);
  const [selected, setSelected] = useState<InviteMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entering, startEntering] = useTransition();

  useEffect(() => {
    if (normalizeName(query).length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await searchGuests(query).catch(() => []);
      if (alive) setResults(r);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  if (selected) {
    const names = [selected.name, ...selected.otherNames];
    return (
      <div className="mt-5 rounded-app border-[1.5px] border-line bg-white p-5">
        <div className="text-[13px] text-inkmuted">Este é o seu convite?</div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {names.map((n, i) => (
            <span
              key={i}
              className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand"
            >
              {n}
            </span>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={entering}
            onClick={() =>
              startEntering(async () => {
                const res = await enterInviteByGuest(selected.guestId, destino);
                if (res) setError(res.error);
              })
            }
            className="btn-primary"
          >
            {entering ? "Entrando…" : "Sim, é o meu"}
          </button>
          <button
            type="button"
            disabled={entering}
            onClick={() => {
              setSelected(null);
              setError(null);
            }}
            className="btn-ghost"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <label htmlFor="invite-search" className="label-upper">
        Encontre seu convite
      </label>
      <input
        id="invite-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Digite seu nome"
        autoComplete="off"
        className={inputCls}
      />
      {results && results.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {results.map((r) => (
            <button
              key={r.guestId}
              type="button"
              onClick={() => setSelected(r)}
              className="rounded-app border-[1.5px] border-line bg-white px-[18px] py-3.5 text-left transition-colors hover:border-brand"
            >
              <div className="text-[15px] font-bold text-ink">{r.name}</div>
              <div className="mt-0.5 text-[12.5px] text-inkmuted">
                {r.otherNames.length > 0
                  ? `Convite com ${formatNameList(r.otherNames)}`
                  : "Convite individual"}
              </div>
            </button>
          ))}
        </div>
      )}
      {results && results.length === 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-inkmuted">
          Não achamos nenhum convite com esse nome. Confira a grafia ou fale com quem te convidou.
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Reescrever a seção inferior de `app/page.tsx`**

Mudanças (o hero permanece intocado):

1. Assinatura e destino:

```tsx
import { InviteSearch } from "@/components/guest/invite-search";
import { resolveDestino } from "@/lib/invite-search";

export default async function EntradaPage({
  searchParams,
}: {
  searchParams: Promise<{ destino?: string }>;
}) {
  const { destino } = await searchParams;
  const inviteId = await getSessionInviteId();
  if (inviteId) {
    const { data } = await createAdminClient()
      .from("guest_groups").select("id").eq("id", inviteId).maybeSingle();
    if (data) redirect(resolveDestino(destino));
  }
```

(Quem já tem sessão e clica no link da lista vai direto para `/presentes`.)

2. A `div` final (`shell ... pb-8 pt-7`) passa a ser:

```tsx
      <div className="shell flex flex-1 flex-col px-6 pb-8 pt-7">
        <h2 className="font-display text-2xl font-semibold text-ink">Que bom te ver por aqui!</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
          {destino === "presentes"
            ? (siteText(settings, "gift_gate_message") ??
              "Para ver a lista de presentes, primeiro encontre o convite no seu nome aqui embaixo.")
            : "Busque seu nome para abrir seu convite — ou entre pelo link que você recebeu no WhatsApp."}
        </p>
        <InviteSearch destino={destino} />
        {isPreview && (
          <div className="mt-auto pt-6">
            <Link href="/convite" className="btn-primary">
              Continuar como convidado →
            </Link>
          </div>
        )}
      </div>
```

Os dois parágrafos antigos ("abra o site pelo link do seu convite" / "Não achou o link?") saem.

- [ ] **Step 3: Verificar no dev server**

Run: `npm run dev` e conferir em `http://localhost:3000`:
- `/` mostra a busca; digitar < 3 letras não consulta; nome existente lista resultados com contexto; confirmar entra em `/convite`.
- `/?destino=presentes` mostra a frase default da lista de presentes; confirmar convite cai em `/presentes`.
- Nome inexistente mostra o estado vazio.

- [ ] **Step 4: Typecheck + lint + commit**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

```bash
git add components/guest/invite-search.tsx app/page.tsx
git commit -m "feat: busca de convite por nome na home com passo de confirmação

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: `/presentes` com rodapé contextual e redirect de deslogado

**Files:**
- Modify: `lib/guest-data.ts` (assinatura de `requireInvite`)
- Modify: `app/presentes/page.tsx`
- Modify: `components/guest/gift-grid.tsx`

**Interfaces:**
- Consumes: nada novo além do existente.
- Produces:
  - `requireInvite(loginDestino?: "presentes")` — mesma resposta; deslogado redireciona para `/?destino=presentes` quando `loginDestino === "presentes"`, senão `/` (comportamento atual). Demais chamadores (`app/actions.ts`, `app/presenca/page.tsx`, `app/convite/page.tsx`, `app/confirmacao/page.tsx`) NÃO mudam — o parâmetro é opcional.
  - `GiftGrid({ sections, showContinue }: { sections: GiftSection[]; showContinue: boolean })`.

- [ ] **Step 1: `requireInvite` com destino de login**

Em `lib/guest-data.ts`, trocar a assinatura e os dois `redirect("/")`:

```ts
export async function requireInvite(loginDestino?: "presentes"): Promise<{
  invite: { id: string; name: string };
  members: GuestRow[];
  isPreview: boolean;
}> {
  const entry = loginDestino === "presentes" ? "/?destino=presentes" : "/";
  const inviteId = await getSessionInviteId();
  if (!inviteId) {
    if (await isPreviewActive()) {
      const preview = makePreviewInvite();
      return { ...preview, isPreview: true };
    }
    redirect(entry);
  }
  const supabase = createAdminClient();
  const { data: group } = await supabase
    .from("guest_groups").select("id, name").eq("id", inviteId).maybeSingle();
  if (!group) redirect(entry);
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", group.id).order("created_at");
  return { invite: { id: group.id, name: group.name }, members: members ?? [], isPreview: false };
}
```

- [ ] **Step 2: `GiftGrid` com `showContinue`**

Em `components/guest/gift-grid.tsx`:

```tsx
export function GiftGrid({
  sections,
  showContinue,
}: {
  sections: GiftSection[];
  showContinue: boolean;
}) {
```

E no final, o bloco `<FixedCta>` vira:

```tsx
      {showContinue ? (
        <FixedCta>
          <button type="button" onClick={() => router.push("/confirmacao")} className="btn-primary">
            {count > 0 ? `Finalizar (${count})` : "Finalizar sem presente"}
          </button>
        </FixedCta>
      ) : (
        <div className="pb-8" />
      )}
```

- [ ] **Step 3: Página `/presentes` contextual**

`app/presentes/page.tsx` completo:

```tsx
import Link from "next/link";
import { GiftGrid } from "@/components/guest/gift-grid";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getGiftSections, requireInvite } from "@/lib/guest-data";

export default async function PresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ fluxo?: string; de?: string }>;
}) {
  const { invite } = await requireInvite("presentes");
  const sp = await searchParams;
  const inFlow = sp.fluxo === "1";
  const backHref = inFlow ? "/presenca" : sp.de === "confirmacao" ? "/confirmacao" : "/convite";
  const sections = await getGiftSections(invite.id);

  return (
    <main className="shell flex flex-1 flex-col px-5 pt-14">
      <PreviewBanner />
      <div className="px-1">
        <Link href={backHref} className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Escolha quantos quiser — ou nenhum. Fique totalmente à vontade.
        </p>
      </div>
      {sections.length > 0 ? (
        <GiftGrid sections={sections} showContinue={inFlow} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto — sua presença já é o presente.
          </p>
          <Link href={inFlow ? "/confirmacao" : backHref} className="btn-ghost">
            {inFlow ? "Continuar" : "← Voltar"}
          </Link>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Verificar no dev server**

- Deslogado, abrir `/presentes` → home com a frase da lista (`/?destino=presentes`).
- Logado via fluxo (confirmar presença) → `/presentes?fluxo=1` com "Voltar → /presenca" e botão "Finalizar".
- Logado, abrir `/presentes` direto → "Voltar → /convite", sem botão fixo; escolher/desmarcar presente salva na hora (toast de erro continua funcionando).
- `/presentes?de=confirmacao` → "Voltar → /confirmacao".

- [ ] **Step 5: Typecheck, testes e commit**

Run: `npx tsc --noEmit && npm test`
Expected: sem erros; suíte verde.

```bash
git add lib/guest-data.ts app/presentes/page.tsx components/guest/gift-grid.tsx
git commit -m "feat: lista de presentes acessível fora do fluxo com rodapé contextual

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Atalhos em `/convite` e `/confirmacao`

**Files:**
- Modify: `app/convite/page.tsx`
- Modify: `app/confirmacao/page.tsx`

**Interfaces:**
- Consumes: rotas da Task 4 (`/presentes` sem param = modo "por fora"; `/presentes?de=confirmacao`).
- Produces: nada consumido por outras tasks.

- [ ] **Step 1: Botão secundário em `/convite`**

Em `app/convite/page.tsx`, o bloco `<FixedCta>` vira:

```tsx
      <FixedCta>
        <div className="flex flex-col gap-2.5">
          <Link href="/presenca" className="btn-primary">
            {answered ? "Rever minha resposta" : "Confirmar presença"}
          </Link>
          <Link href="/presentes" className="btn-ghost">Ver lista de presentes</Link>
        </div>
      </FixedCta>
```

- [ ] **Step 2: Link de edição em `/confirmacao`**

Em `app/confirmacao/page.tsx`:

1. Adicionar `import Link from "next/link";` no topo.
2. Na seção "Presentes escolhidos" do cartão (dentro da `div` com `border-t border-line`), adicionar após o bloco `{chosen.length > 0 ? (...) : (...)}`:

```tsx
            <Link
              href="/presentes?de=confirmacao"
              className="mt-2.5 inline-block text-[13px] font-bold text-brand"
            >
              Ver ou editar presentes →
            </Link>
```

(O cartão inteiro já só aparece quando `anyConfirmed` — nenhum gate extra é preciso.)

- [ ] **Step 3: Verificar no dev server**

- `/convite` mostra os dois botões empilhados; "Ver lista de presentes" abre a lista em modo "por fora" (voltar → `/convite`).
- `/confirmacao` (com presença confirmada) mostra "Ver ou editar presentes →"; abre a lista com voltar → `/confirmacao`; editar escolhas e voltar reflete os chips atualizados.
- Recusa total (ninguém confirmado): cartão não aparece, sem link.

- [ ] **Step 4: Typecheck, lint e commit**

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

```bash
git add app/convite/page.tsx app/confirmacao/page.tsx
git commit -m "feat: atalhos para a lista de presentes no convite e na confirmação

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Campo editável `gift_gate_message` no admin

**Files:**
- Modify: `app/admin/actions.ts` (função `saveSiteTexts`)
- Modify: `app/admin/(painel)/evento/page.tsx`
- Modify: `components/admin/event-settings-form.tsx`

**Interfaces:**
- Consumes: `siteText(settings, "gift_gate_message")` (helper existente em `lib/guest-data.ts`; a Task 3 já lê essa chave na home).
- Produces: chave `gift_gate_message` persistida em `settings.site_texts` via form do admin.

- [ ] **Step 1: Persistir a chave em `saveSiteTexts`**

Em `app/admin/actions.ts`, no objeto `merged` de `saveSiteTexts`, adicionar a linha:

```ts
  const merged = {
    ...current,
    couple_names: val("coupleNames"),
    welcome_text: val("welcomeText"),
    message: val("message"),
    gift_gate_message: val("giftGateMessage"),
  };
```

- [ ] **Step 2: Default na página do admin**

Em `app/admin/(painel)/evento/page.tsx`, adicionar ao objeto `defaults` passado ao form:

```ts
          giftGateMessage: siteText(settings, "gift_gate_message") ?? "",
```

- [ ] **Step 3: Campo no form**

Em `components/admin/event-settings-form.tsx`:

1. Estender o tipo:

```ts
export type EventDefaults = {
  eventDate: string; eventTime: string; address: string; mapsUrl: string; rsvpDeadline: string;
  coupleNames: string; welcomeText: string; message: string; giftGateMessage: string;
};
```

2. No form de textos, após o campo "Recado do casal", adicionar:

```tsx
        <div>
          <label htmlFor="giftGateMessage" className="label-upper">Mensagem do link da lista de presentes</label>
          <textarea
            id="giftGateMessage"
            name="giftGateMessage"
            defaultValue={defaults.giftGateMessage}
            rows={2}
            placeholder="Para ver a lista de presentes, primeiro encontre o convite no seu nome aqui embaixo."
            className={inputCls}
          />
        </div>
```

(Campo vazio ⇒ `siteText` retorna `null` ⇒ a home usa o texto default — mesmo padrão dos outros textos.)

- [ ] **Step 4: Verificar no dev server**

- `/admin` → Evento → salvar uma mensagem custom; abrir `/?destino=presentes` numa janela anônima e ver a mensagem custom.
- Apagar o campo e salvar; ver o default de volta.

- [ ] **Step 5: Typecheck e commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add app/admin/actions.ts "app/admin/(painel)/evento/page.tsx" components/admin/event-settings-form.tsx
git commit -m "feat(admin): mensagem editável do link da lista de presentes

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: Verificação final

**Files:** nenhum novo — só verificação.

- [ ] **Step 1: Suíte completa**

Run: `npm test`
Expected: todas as suítes verdes (incluindo `invite-search.test.ts`).

- [ ] **Step 2: Lint e build**

Run: `npm run lint && npm run build`
Expected: lint limpo; build de produção sem erros (o build inclui typecheck).

- [ ] **Step 3: Passada manual de ponta a ponta**

Com `npm run dev`:

1. Janela anônima → `/` → buscar nome → confirmar → `/convite` → "Ver lista de presentes" → escolher presente → voltar → "Confirmar presença" → fluxo completo até `/confirmacao` → "Ver ou editar presentes" → editar → voltar.
2. Janela anônima → `/presentes` → home com mensagem → buscar → confirmar → cai na lista.
3. Link único `/c/<slug>` de um convite real continua entrando direto.
4. Preview do admin ("Ver site") continua funcionando nas telas do convidado.

- [ ] **Step 4: Commit final (se houver ajustes)**

```bash
git add -A
git commit -m "fix: ajustes finais da busca de convite e lista fora do fluxo

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```
