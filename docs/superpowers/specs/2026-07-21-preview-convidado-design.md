# Design: Modo de visualização do convidado (preview do admin)

**Data:** 2026-07-21
**Status:** Aprovado
**Depende de:** `2026-07-21-guest-screens-design.md`, `2026-07-21-admin-design.md`

## Contexto

O admin edita textos, fotos e presentes no painel, mas não tem como conferir o resultado sem fazer login como um convidado real — e qualquer clique nesse caso gravaria dados de verdade (presença, seleção de presente). A feature adiciona um botão no painel admin que abre o site do convidado **exatamente como um convidado novo veria**, sem risco de escrita no banco.

## Decisões tomadas

1. **Abordagem escolhida: modo preview via cookie + convidado fictício** (alternativa "rota `/admin/preview` re-renderizando componentes" descartada por duplicar as páginas e divergir com o tempo; alternativa "entrar como convidado real" descartada pelo risco de gravar dados reais).
2. **Preview começa na tela de login (`/`)** para o admin conferir também o hero e o texto de boas-vindas.
3. **Ações são simuladas, não bloqueadas**: o admin percorre o fluxo inteiro (login visível → convite → presença → presentes → confirmação) e nada é persistido. Recarregar a página zera as escolhas feitas no preview.
4. **Convidado fictício**: nome `Convidado(a)`, sozinho no convite, sem resposta de presença registrada. Disponibilidade de presentes calculada de verdade (visão de um convidado novo).
5. **Sessão de convidado real tem prioridade**: se houver cookie `guest_session` válido, o preview é ignorado. O cookie de preview sozinho (sem sessão admin válida) não dá acesso a nada.

## Arquitetura

### Cookie de preview

- Nome: `guest_preview`; httpOnly, `sameSite: lax`, `secure` em produção, `path: /`, validade 2 horas.
- Valor simples (`"1"`) — a autorização real vem da **combinação** cookie de preview + `admin_session` válida, verificada server-side a cada request. Não precisa de assinatura própria.

### Detecção do preview (`lib/guest-data.ts`)

- `requireGuest()` passa a retornar `{ guest, group, isPreview }`.
- Ordem de resolução:
  1. Sessão de convidado válida → fluxo atual, `isPreview: false`.
  2. Sem sessão de convidado, mas cookie `guest_preview` presente **e** sessão admin válida (`getAdminSession()`/equivalente em `lib/admin-session.ts`) → devolve o convidado fictício com `isPreview: true`.
  3. Nada disso → `redirect("/")` (comportamento atual).
- Convidado fictício: objeto `GuestRow` em memória com UUID fixo (constante `PREVIEW_GUEST_ID`, um UUID que nunca existirá no banco), `name: "Convidado(a)"`, `group_id` fixo, `confirmed_at`/`declined_at` nulos. `group = [guest]`.
- `getGiftSections(PREVIEW_GUEST_ID)` funciona sem mudança: as seleções do fake id não existem, então `myQuantity = 0` e a disponibilidade reflete o que um convidado novo veria.

### Entrada e saída (actions do admin, `app/admin/actions.ts`)

- `startGuestPreview()`: `requireAdmin()` → destrói eventual sessão de convidado do próprio navegador (`destroySession()`, para o preview nunca ser mascarado por uma sessão real do admin-convidado) → seta cookie `guest_preview` → `redirect("/")`.
- `stopGuestPreview()`: apaga o cookie → `redirect("/admin/resumo")`. Não exige admin (só limpa cookie próprio).

### Botão no painel

- No header de `app/admin/(painel)/layout.tsx`, ao lado de "Sair": botão "Ver site" (form + server action `startGuestPreview`).

### Ações simuladas (`app/actions.ts`)

- `saveAttendance`: se `isPreview`, pula toda a escrita e faz apenas o `redirect` final (`/presentes` ou `/confirmacao`), validando os ids contra o grupo fictício como hoje.
- `setGift`: se `isPreview`, retorna `{ ok: true }` sem chamar as RPCs. O estado otimista do cliente mostra a seleção; nada persiste.
- `logout`: em preview, além de destruir a sessão de convidado (no-op), limpa o cookie de preview e volta para `/admin/resumo`.
- `login`: sem mudança — se o admin fizer login real durante o preview, a sessão de convidado criada passa a ter prioridade (decisão 5).

### Banner de preview

- Componente `PreviewBanner` (server component async em `components/guest/preview-banner.tsx`): verifica sozinho cookie de preview + sessão admin **e ausência de sessão de convidado real** (mesma condição do `requireGuest`); renderiza `null` fora do preview. Assim o banner nunca aparece quando as ações são reais.
- Faixa fina fixa no topo: "Modo de visualização — nada será salvo" + botão "Voltar ao admin" (form + `stopGuestPreview`).
- Incluído nas 5 páginas do convidado: `/` (login), `/convite`, `/presenca`, `/presentes`, `/confirmacao`.
- Na tela `/`, o banner aparece mesmo sem `requireGuest()` (a página não exige sessão) — é o que sinaliza ao admin que ele está no preview.
- Estilo dentro do tema existente (tokens `brand`/`ink`), sem quebrar o layout mobile de referência.

## Segurança

- O preview nunca concede acesso a dados além do que o admin já vê no painel (a autorização é a própria `admin_session`).
- Nenhuma escrita no banco acontece em modo preview — a guarda fica nas actions, no server.
- Convidado real logado no mesmo navegador nunca cai em preview (prioridade da sessão de convidado) e o cookie de preview sem sessão admin é inerte.

## Testes

- `lib/__tests__/`: teste puro da função de resolução do convidado fictício se ela for extraída como lógica pura; caso contrário, cobertura via revisão manual (padrão do projeto para código server-only com I/O).
- Verificação manual do fluxo: ativar preview → percorrer as 5 telas → conferir que nada foi gravado (`guests.confirmed_at`, `gift_selections`) → sair do preview.

## Fora de escopo

- Preview como um convidado real específico (impersonation).
- Preview de estados especiais (convidado que já confirmou, presente esgotado do próprio convidado).
