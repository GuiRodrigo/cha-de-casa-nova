# Design: Desktop full-screen, Convites, Favicon e frase do login

**Data:** 2026-07-21
**Status:** Aprovado
**Depende de:** specs anteriores (banco, telas do convidado, admin) — todos implementados. Banco atualmente sem dados (migração livre).

## Mudança 1 — Desktop de verdade (convidado + admin)

Abordagem: só CSS responsivo. Celular permanece pixel-idêntico ao atual; breakpoints `md:`/`lg:` expandem.

- **Sai a moldura**: remover do `app/layout.tsx` o cartão branco `max-w-[480px]` sobre `bg-canvas` e sua sombra. `<body>` branco, ocupando a tela toda.
- **Coluna de conteúdo responsiva**: nova classe de componente `.shell` em `globals.css`:
  `@apply mx-auto w-full max-w-[30rem] md:max-w-2xl;` (480px no celular → 672px no desktop).
  As páginas do convidado e admin envolvem o conteúdo textual/forms nela. Elementos full-bleed (heros, fotos) ficam FORA da `.shell`.
- **Convidado**:
  - Login: hero ocupa a largura total da janela (mantém ~45dvh de altura); textos do hero e form dentro da `.shell`.
  - `/convite`: foto da home em full-bleed (altura `md:h-[320px]`); infos/recado na `.shell`.
  - `/presentes`: grid `grid-cols-2 md:grid-cols-3` dentro da `.shell`.
  - `/presenca` e `/confirmacao`: conteúdo na `.shell`.
  - `FixedCta` permanece sticky, com o botão limitado à `.shell` (não esticar o botão na tela toda).
- **Admin**:
  - `(painel)/layout.tsx`: header no topo ganha, em `md+`, os 4 links de navegação inline (Resumo · Convidados · Presentes · Evento, ativo em `text-brand`); a `TabBar` do rodapé recebe `md:hidden`. Um único componente client (`TabBar`) passa a renderizar os dois modos (rodapé mobile + inline no header via prop `variant`), reutilizando a lógica de `usePathname`.
  - Conteúdo das telas admin na `.shell` (max-w-2xl).
- **Sem mudanças** de tokens, cores ou tipografia.

## Mudança 2 — Convites no lugar de grupos

Conceito: o admin cadastra **convites**. Todo convidado pertence a exatamente um convite. Convite com 2+ convidados é um grupo automaticamente; com 1, é individual. Nenhuma UI de "escolher grupo" sobra.

### Banco (migration `make_invites_mandatory`)

```sql
alter table public.guests
  drop constraint guests_group_id_fkey,
  alter column group_id set not null,
  add constraint guests_group_id_fkey
    foreign key (group_id) references public.guest_groups (id) on delete cascade;
```

- `on delete set null` → `on delete cascade`: excluir um convite exclui seus convidados (e as seleções deles, pelo cascade já existente em `gift_selections`).
- Banco está vazio — sem backfill. Regenerar `types.ts` (group_id deixa de ser nullable).
- A tabela `guest_groups` continua com o mesmo nome no banco; na UI ela é sempre "convite".

### Admin `/admin/convidados` (reestruturada)

- **Lista**: busca por nome (convite ou convidado); cards de convite — título = nome do convite, dentro os convidados com telefone e badge de estado. Card inteiro leva à edição (`/admin/convidados/[id]` passa a ser o **id do convite**).
- **`/admin/convidados/novo` e `[id]`**: formulário único de convite:
  - Campo "Nome do convite" (obrigatório — ex.: "Família Silva", "João Pedro").
  - Lista dinâmica de convidados: linhas com nome + telefone (máscara), botão "+ Adicionar convidado", botão remover por linha (com confirm quando o convidado já existe no banco — avisa que apaga as escolhas dele). Mínimo 1 linha.
  - Por convidado existente que já respondeu: checkbox "Zerar resposta" (mesma semântica atual — mantém presentes).
  - Aviso de telefone duplicado (agora no form, por linha, contra o banco — cobre também a criação, resolvendo o minor pendente da fase anterior).
  - Excluir convite (form separado): confirm "Excluir este convite? Todos os convidados dele e suas escolhas de presente serão apagados."
- **Action nova `saveConvite(prev, formData)`** substitui `saveGuest`/`saveGroup`/`deleteGroup`:
  - Campos: `id` (do convite; vazio = criar), `name`, `payload` (JSON: `[{ id?: string, name: string, phone: string, resetAnswer?: boolean }]`) e `removedIds` (JSON: ids de convidados a excluir).
  - Server: valida nome do convite não-vazio e cada convidado com `validateGuestInput`; upsert do convite; upsert dos convidados (com `group_id` do convite); delete dos `removedIds` (só se pertencerem ao convite); tudo com `requireAdmin`. Falha em qualquer validação → nada é gravado (validar tudo ANTES da primeira escrita).
  - `deleteConvite(formData)` substitui `deleteGuest` no nível do convite (o delete de convidado individual acontece dentro do save, via `removedIds`).
- **`lib/admin-data.ts`**: `getGuestsGrouped` vira `getConvites()` (sem bucket "Sem grupo"); `getGuest` vira `getConvite(id)` retornando `{ id, name, guests }`; `getGroups` morre.
- **Dashboard**: sem mudança (contadores e listas continuam por convidado).

### Lado do convidado

- `requireGuest`: simplifica — `group_id` é sempre não-nulo; grupo = convidados do mesmo convite, self primeiro. Comportamento visível idêntico.

## Mudança 3 — Favicon configurável

- Migration (mesma da mudança 2): `alter table public.settings add column favicon_url text;`
- `/admin/evento`: nova seção **Favicon** usando o `SitePhotoForm` existente (`field="favicon_url"`, label "Favicon"; upload PNG/JPG/WebP ou URL; preview pequeno). `saveSitePhoto` ganha `favicon_url` no allowlist de campos.
- `app/layout.tsx`: trocar `metadata` estático por `generateMetadata()` que lê `getSettings()`; com `favicon_url` → `icons: { icon: favicon_url }`; sem → comportamento atual (o `app/favicon.ico` existente continua como padrão).

## Mudança 4 — Frase do login editável

- Chave nova `login_hint` em `site_texts`.
- `/admin/evento`, seção Textos: campo "Frase do login" (input), gravado por `saveSiteTexts` junto com os demais.
- `app/page.tsx` (login): a frase "Identifique-se para confirmar sua presença e escolher um presente." passa a vir de `siteText(settings, "login_hint")` com essa mesma string como fallback quando vazio.

## Erros e casos-limite

- `saveConvite` com payload JSON malformado → erro genérico sem gravar nada.
- Remover TODOS os convidados de um convite existente no form → bloqueado no cliente e no servidor (mínimo 1); para sumir com o convite existe o excluir.
- Convidado logado cujo convite é excluído pelo admin: sessão aponta para guest inexistente → `requireGuest` já redireciona ao login (comportamento existente).
- `saveConvite` não é transacional (múltiplos upserts sequenciais) — mesmo padrão aceito de `saveAttendance`; validação total antes da primeira escrita reduz o risco a falhas de rede no meio.
- Favicon com URL externa que não responde: o browser simplesmente não mostra ícone — sem impacto no site.
- Desktop: nenhuma página pode ter scroll horizontal em nenhuma largura (verificação da fase de testes).

## Testes

- Unit existentes continuam verdes (26); `requireGuest` simplificado não muda contrato testável; nova validação do `saveConvite` extraída em helper puro `parseConvitePayload(json, removedJson)` testado (payload válido, malformado, vazio, convidado inválido no meio, mínimo 1).
- Build + lint limpos; e2e enxuto: migration verificada (NOT NULL + cascade), ciclo criar/editar/excluir convite via SQL equivalente às actions, favicon/login_hint round-trip em settings, dados de teste limpos.

## Fora de escopo

- Qualquer outra mudança visual além das listadas; PWA/manifest; export de dados.
