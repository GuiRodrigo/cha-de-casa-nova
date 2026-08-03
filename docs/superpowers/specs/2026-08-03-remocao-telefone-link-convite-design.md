# Remoção do telefone + login por link de convite

**Data:** 2026-08-03
**Status:** aprovado

## Contexto e decisão

O telefone era a credencial do convidado (login nome + telefone) e campo obrigatório
(`guests.phone`, NOT NULL, 10–11 dígitos). Ao cadastrar a lista real de convidados,
ficou claro que coletar telefone de ~90 pessoas é inviável e desnecessário.

**Decisões tomadas com o usuário:**

1. O telefone sai completamente do sistema (banco, validação, telas, admin).
2. O login passa a ser por **link único por convite** (ex.: `site.com/c/a8x3k2`),
   compartilhado via WhatsApp.
3. O convite passa a ser tratado como **uma unidade só**: sem identificação
   individual de quem está usando o link. Seleções de presente pertencem ao
   convite (grupo), não à pessoa. A presença continua marcada **por membro**
   (checkboxes), escolhida por quem abriu o link.

Abordagem escolhida: **refatoração limpa** — sessão, seleções e limites passam a
referenciar `guest_groups`. Rejeitada a alternativa "convidado representante"
(logar no primeiro membro do grupo) por deixar o modelo de dados enganoso.

O banco remoto contém apenas dados de teste (1 convite, 1 convidado, 0 presentes,
0 seleções) — a migração pode limpar os dados antes de alterar o schema.

## Banco (migrations novas, espelhadas no remoto via MCP)

- `guest_groups.slug text not null unique` — código curto aleatório (8 chars,
  alfabeto sem ambiguidade tipo `a-z0-9` sem `0/o/1/l`), gerado no app ao criar
  o convite.
- `guests` perde a coluna `phone` (e o check de dígitos).
- `gift_selections`: `guest_id` → `group_id` (FK `guest_groups(id)` on delete
  cascade; unique `(gift_id, group_id)`).
- RPCs `select_gift(p_group_id, p_gift_id, p_quantity)` e
  `unselect_gift(p_group_id, p_gift_id)`; lock `for update` e cálculo de
  disponibilidade inalterados na essência. Coluna `gifts.max_per_guest` →
  `max_per_group`; exceção `max_per_guest_exceeded` → `max_per_group_exceeded`
  (mapeamento em `app/actions.ts` atualizado no mesmo commit — nomes de exceção
  são contrato com o app). Revoke de execute para chaves públicas mantido.
- Regenerar `lib/supabase/types.ts` via MCP e commitar junto.

## Link e sessão

- Sessão do convidado: payload do cookie passa a ser o **UUID do convite**
  (`guest_groups.id`). Esquema HMAC de `lib/session-core.ts` inalterado.
  Cookie renomeado `guest_session` → `invite_session` (invalida cookies antigos
  que guardavam UUID de convidado).
- Nova rota `/c/[slug]`: busca convite pelo slug, cria sessão, redireciona
  `/convite`. Slug inexistente → página amigável "convite não encontrado".
- `/` perde o formulário de login: vira aviso "abra o site pelo link do seu
  convite". Removidos: action `login`, `components/guest/login-form.tsx`,
  texto `login_hint` (da tela de settings e do seed de textos).

## Telas do convidado

- `requireGuest()` → `requireInvite()`: retorna `{ invite, members, isPreview }`.
- `/convite`: saudação usa o nome do convite.
- `/presenca`: inalterada na UX — checkbox por membro; `saveAttendance` continua
  gravando `confirmed_at`/`declined_at` por convidado.
- `/presentes`: `computeGiftAvailability(gifts, selections, groupId)` — `mine`
  passa a ser a quantidade do convite; regra de esconder esgotados (exceto os
  já escolhidos pelo próprio convite) mantida; convidado continua sem ver
  números de limite.

## Admin

- Form de convite: nome do convite + lista de nomes dos convidados. Sem campo
  telefone, sem checagem de duplicidade, `getAllGuestPhones` removido.
  `parseConvitePayload`/`validateGuestInput` validam só nome (mínimo 1
  convidado preservado).
- Lista de convites: telefone sai; entra botão **"Copiar link"** por convite
  (URL completa com slug, pronta para o WhatsApp).
- Dashboard/atividade: escolhas de presente exibidas por convite.

## Preview e testes

- `makePreviewGuest` → `makePreviewInvite` em `lib/preview-core.ts`; fluxo de
  preview do admin inalterado.
- Testes atualizados: `admin-validate` (payload sem phone), `admin-activity`
  (seleções por grupo), novos casos para geração/validação de slug.
  `session-core` inalterado.

## Fora de escopo

- Migração de dados reais (não há), autenticação adicional para o convidado,
  expiração/rotação de links, telefone como campo de contato opcional.
