# Design: Painel Admin — Chá de Casa Nova

**Data:** 2026-07-21
**Status:** Aprovado
**Depende de:** `2026-07-21-database-schema-design.md` e `2026-07-21-guest-screens-design.md` (ambos implementados)

## Contexto

Painel de administração dentro do mesmo app Next.js 16, em rotas `/admin/*`, para os 2 superadmins (senha única compartilhada). Mobile-first na mesma coluna de 480px das telas do convidado, com abas fixas no rodapé. O admin é um superusuário: monta e edita a lista de convidados (com telefones), grupos, presentes, categorias, textos e fotos do evento — e acompanha confirmações e escolhas.

## Decisões tomadas

1. **Arquitetura A**: admin no mesmo app, Server Actions, sessão própria em cookie assinado (mesmo `session-core` HMAC; cookie `admin_session`, 7 dias).
2. **Senha**: única, hash bcrypt em `settings.admin_password_hash`. A senha inicial foi fornecida pelo usuário em conversa e será gravada **apenas como hash** direto no banco durante a implementação — o texto claro nunca aparece em código, spec, plano ou relatório. Troca de senha pela interface (exige a senha atual).
3. **Cores configuráveis**: descartado pelo usuário. Tema permanece fixo.
4. **Fotos**: upload para o bucket `images` (público para leitura) via server action com a secret key, ou URL externa colada. Substituição apaga o arquivo antigo quando ele for do bucket (best-effort).
5. **Visões do resumo**: contadores + listas por estado, presentes com escolhas e vagas restantes (números visíveis — só no admin), atividade recente.

## Preparação do banco (1 migration)

Migration `add_gift_selections_updated_at`:

```sql
alter table public.gift_selections add column updated_at timestamptz not null default now();

create trigger gift_selections_set_updated_at
  before update on public.gift_selections
  for each row execute function public.set_updated_at();
```

Motivo: a atividade recente deve refletir trocas de quantidade, não só a primeira escolha. Depois da migration, regenerar `lib/supabase/types.ts`.

Fora da migration (passo de implementação, sem commit): gravar o hash bcrypt da senha inicial em `settings.admin_password_hash` via SQL direto.

## Autenticação

- `lib/admin-session.ts`: reusa `signSession`/`verifySession` de `lib/session-core.ts` com cookie próprio `admin_session` (payload `admin`, httpOnly, SameSite=Lax, Secure em produção, 7 dias) e helpers `createAdminSession()`, `isAdminSessionValid()`, `destroyAdminSession()`.
- `requireAdmin()` em `lib/admin-data.ts`: sem sessão → `redirect("/admin")`.
- Login (`/admin`): campo de senha único; server action compara com `bcryptjs.compare` contra `settings.admin_password_hash`. Hash nulo → mensagem "Acesso ainda não configurado." (estado não deve ocorrer em produção; o seed grava o hash). Senha errada → "Senha incorreta." com atraso de ~500ms (freio a força bruta simples). Logado acessando `/admin` → `redirect("/admin/resumo")`.
- Troca de senha (em `/admin/evento`): senha atual + nova (mínimo 8 caracteres) + confirmação; grava novo hash.
- `bcryptjs` entra como dependência (hash e compare em Node, sem binário nativo).

## Rotas e telas

Layout `/admin/*` (exceto o login): header compacto com título da tela + botão sair; abas fixas no rodapé — **Resumo · Convidados · Presentes · Evento**.

### `/admin` — Login
Campo senha + botão Entrar. Erro abaixo do campo. Visual segue o tema (fundo `softbg`, card branco).

### `/admin/resumo` — Dashboard
- **Contadores** (3 cards): Confirmados / Recusaram / Sem resposta — contagem de `guests` por estado (`confirmed_at` / `declined_at` / ambos nulos).
- **Listas por estado**: seções recolhíveis com os nomes de cada grupo de estado (confirmados mostram data da confirmação).
- **Presentes escolhidos**: cada presente com seleções mostra: nome, `X de Y vagas` (Y = `total_limit`), e quem escolheu (nome + quantidade quando > 1). Presentes sem seleção ficam numa linha compacta "Sem escolhas ainda". Presente com déficit (escolhido > limite, caso o admin tenha baixado o limite) mostra alerta "acima do limite".
- **Atividade recente**: últimos 20 eventos ordenados por timestamp desc, mesclando: confirmações (`confirmed_at`), recusas (`declined_at`) e escolhas/trocas de presente (`gift_selections.updated_at`). Formato: "Ana confirmou presença · 14:32" / "Bruno escolheu Jogo de Panelas · ontem".

### `/admin/convidados` — CRUD de convidados e grupos
- Busca por nome (filtro client-side; a lista completa vem do servidor).
- Lista agrupada por grupo (grupos primeiro, "Sem grupo" ao final). Cada convidado: nome, telefone formatado, badge de estado (Confirmado ✓ / Recusou ✗ / Sem resposta —).
- **Criar/editar convidado**: nome (obrigatório), telefone (obrigatório, máscara, salvo só dígitos, mínimo 10), grupo (select com opção "Sem grupo" e atalho "Novo grupo…"). Formulário em página própria (`/admin/convidados/novo`, `/admin/convidados/[id]`) — melhor no celular que modal.
- **Excluir convidado**: confirmação explícita ("apaga também as escolhas de presente dele"). Cascade do banco cuida das seleções.
- **Grupos**: criar (nome), renomear, excluir (convidados ficam "Sem grupo" — FK `on delete set null`).
- Admin pode zerar a resposta de um convidado (voltar para "Sem resposta") no formulário de edição. Zerar **mantém** as escolhas de presente do convidado (diferente de recusar, que as apaga) — ele volta ao estado neutro e decide de novo.

### `/admin/presentes` — CRUD de presentes e categorias
- Lista por categoria (ordem `sort_order`), cada presente: miniatura, nome, `X de Y` escolhidos, badge Inativo quando `is_active = false`.
- **Criar/editar presente** (`/admin/presentes/novo`, `/admin/presentes/[id]`): nome (obrigatório); descrição, preço (em reais no form, salvo em centavos), link da loja, categoria — opcionais; `total_limit` e `max_per_guest` (mínimo 1; aviso visual se `total_limit` ficar abaixo do já escolhido — salvar é permitido, o lado do convidado aguenta); ativo (toggle); **foto**: upload de arquivo OU campo de URL externa (o que for preenchido por último vale).
- **Excluir presente**: confirmação ("apaga também as escolhas já feitas"). Cascade cuida.
- **Categorias**: criar, renomear, reordenar (setas ↑↓ trocam `sort_order`), excluir (presentes ficam sem categoria → aparecem em "Outros" no site).

### `/admin/evento` — Configurações do evento
- **Evento**: data, hora, endereço, link do Maps (opcional — se vazio o site gera o link de busca), prazo de confirmação.
- **Textos**: nomes do casal, boas-vindas, recado — gravados em `settings.site_texts` (chaves `couple_names`, `welcome_text`, `message`).
- **Fotos**: foto do login (`hero_image_url`) e foto da home (`home_image_url`) — upload ou URL, com preview.
- **Senha**: seção de troca de senha.
- Botão salvar por seção (evento/textos salvam juntos; fotos salvam ao enviar; senha separada).

## Server Actions (todas exigem `requireAdmin`, exceto `adminLogin`)

| Action | Faz |
|---|---|
| `adminLogin(prev, formData)` | compara senha via bcrypt; cria sessão; `redirect("/admin/resumo")` |
| `adminLogout()` | destrói sessão; `redirect("/admin")` |
| `changeAdminPassword(current, next)` | valida atual, mínimo 8 chars, grava novo hash |
| `saveGuest(input)` | cria/atualiza convidado (normaliza telefone; valida ≥10 dígitos); aceita `groupId` ou `newGroupName`; pode zerar resposta (`confirmed_at`/`declined_at` → null) |
| `deleteGuest(id)` | exclui convidado |
| `saveGroup(id \| null, name)` / `deleteGroup(id)` | CRUD de grupos |
| `saveGift(input)` | cria/atualiza presente (valida limites ≥ 1, preço ≥ 0) |
| `deleteGift(id)` | exclui presente |
| `saveCategory(id \| null, name)` / `deleteCategory(id)` / `moveCategory(id, direction)` | CRUD e ordenação de categorias |
| `uploadImage(formData)` | valida (jpeg/png/webp, ≤ 5 MB), envia ao bucket `images` como `uploads/<uuid>.<ext>`, retorna URL pública. Requer `serverActions.bodySizeLimit: "6mb"` no `next.config.ts` (padrão é 1 MB) |
| `saveEventSettings(input)` / `saveSiteTexts(input)` / `saveSitePhoto(field, url, oldUrl)` | gravam em `settings`; `saveSitePhoto` apaga o arquivo antigo do bucket quando `oldUrl` é do próprio bucket |

Todas as mutações chamam `revalidatePath` das rotas afetadas (admin e telas do convidado são dinâmicas — a mudança aparece no próximo request de qualquer forma).

## Consultas (em `lib/admin-data.ts`)

- `getDashboard()`: guests com estados, gifts com seleções (join nomes), atividade mesclada — uma função que devolve a estrutura pronta para a tela.
- `getGuestsGrouped()`, `getGuest(id)`, `getGroups()`.
- `getGiftsAdmin()` (com contagem de escolhas), `getGift(id)`, `getCategories()`.
- Reusa `getSettings()` existente.

## Erros e casos-limite

- Sessão admin expirada no meio de um form: action redireciona para `/admin`; dados do form se perdem (aceito — sessões duram 7 dias).
- Upload inválido (tipo/tamanho): erro no form sem perder os outros campos.
- Excluir grupo/categoria: nunca bloqueia — FKs `set null` garantem consistência; a UI explica o efeito.
- Dois admins editando ao mesmo tempo: último a salvar vence (aceito para 2 usuários).
- Telefone duplicado entre convidados: permitido (casal compartilha telefone — o login do convidado resolve pelo par nome+telefone); a UI mostra aviso suave quando o telefone já existe em outro convidado.
- `moveCategory` em extremo (primeira ↑ / última ↓): no-op silencioso.

## Testes

- Unit (vitest): validações puras de `saveGuest`/`saveGift` extraídas em helpers testáveis (`lib/admin-validate.ts`): telefone, limites, preço, extensão/tamanho de imagem (a validação de tipo/size é pura sobre metadados).
- Fluxo verificado de ponta a ponta com dados de teste (criados e limpos): login errado/certo, CRUD completo de convidado+grupo e presente+categoria, upload simulado, troca de senha (e restauração do hash original ao final).
- `npm test`, `npm run build` e `tsc --noEmit` limpos.
- Conformidade Next.js 16: conferir `node_modules/next/dist/docs/` para Server Actions com upload (FormData/bodySizeLimit) antes de implementar.

## Fora de escopo

- Cores configuráveis (descartado pelo usuário).
- Múltiplas contas de admin, auditoria por usuário, permissões.
- Exportação (CSV/planilha), envio de convites por WhatsApp/e-mail.
- Edição das seleções de presente dos convidados pelo admin (pode zerar a resposta do convidado; as seleções o próprio convidado gerencia — exceto exclusões em cascata).
