# Busca de convite por nome + lista de presentes fora do fluxo

**Data:** 2026-08-06 · **Status:** aprovado

## Objetivo

Duas mudanças complementares no lado do convidado:

1. **Entrada universal**: além do link único `/c/<slug>`, qualquer pessoa pode entrar no site pelo domínio raiz e encontrar seu convite buscando pelo próprio nome — sem senha.
2. **Lista de presentes fora do fluxo**: `/presentes` deixa de existir só dentro do fluxo presença → presentes → confirmação. O convidado pode ver e editar suas escolhas antes ou depois de confirmar presença, quantas vezes quiser, e há um link divulgável direto para a lista.

## Decisões (com alternativas descartadas)

- **Busca pelo nome do convidado individual** (`guests.name`), não pelo nome do convite. A pessoa digita o próprio nome; nem sempre sabe como o convite foi nomeado.
- **Resultados mostram só matches do que foi digitado** (mínimo 3 letras), cada um com os demais nomes do convite como contexto para resolver homônimos. Nada de lista completa navegável — expõe menos.
- **Passo de confirmação antes de entrar**: tocar num resultado mostra "Este é o seu convite?" com todos os nomes antes de criar a sessão. Reduz entrada acidental no convite errado.
- **Busca mora na própria home `/`**, substituindo o texto "abra pelo link do WhatsApp". Um link universal só: o domínio do site.
- **Filtro em memória na Server Action** (normalização de acentos em JS), sem extensão `unaccent`/RPC/migration. Escala de chá de casa nova (dezenas a poucas centenas de convidados) não justifica busca no banco.
- **Link divulgável da lista é `/presentes` mesmo**, sem rota nova.
- **Rodapé de `/presentes` adapta ao contexto** em vez de sempre mostrar "Continuar".
- **Sem senha e sem rate limiting** — decisão consciente: qualquer visitante pode buscar nomes e entrar num convite alheio. Mesmo nível de exposição já aceito ao dispensar senha; a lista de convidados só vaza por matches parciais do que o visitante digitar.

## 1. Busca na home (`/`)

- A home mantém o hero. A seção de texto atual ("abra pelo link do WhatsApp") dá lugar a um componente client `InviteSearch`: campo "Encontre seu convite" onde a pessoa digita o próprio nome.
- Mínimo 3 caracteres (após normalização) e debounce (~300 ms) antes de consultar.
- Server Action `searchGuests(query)`:
  - Normaliza query e nomes: lowercase + remoção de acentos (NFD + strip de diacríticos).
  - Carrega os convidados (`guests`: id, name, group_id) via `createAdminClient()`, monta o mapa convite → nomes em JS e filtra por `includes` do termo normalizado.
  - Retorna até 8 resultados: `{ guestId, name, otherNames: string[] }`.
- Renderização do resultado: "Maria Silva" + linha secundária "Convite com João e Ana" (ou "Convite individual" quando `otherNames` vazio).
- Sem resultados: "Não achamos nenhum convite com esse nome" + dica de conferir a grafia ou falar com os anfitriões.
- Comportamentos preservados: `/c/<slug>` continua idêntico; quem já tem sessão válida em `/` continua redirecionado para `/convite`; preview do admin continua funcionando (a busca aparece no preview, como qualquer tela do convidado).

## 2. Confirmação e criação de sessão

- Tocar num resultado abre o passo de confirmação inline: "Este é o seu convite?" listando todos os nomes do convite, com botões "Sim, é o meu" e "Voltar".
- Ao confirmar, Server Action `enterInviteByGuest(guestId, destino?)`:
  - Revalida o `guestId` no banco (pode ter sido excluído entre busca e confirmação → erro amigável "Convite não encontrado, tente buscar de novo").
  - Cria a sessão com o `createInviteSession(group_id)` existente (cookie `invite_session`, 30 dias).
  - Redireciona para `/convite`, ou para `/presentes` quando `destino === "presentes"` (validação estrita do valor; qualquer outro valor cai em `/convite`).

## 3. Lista de presentes fora do fluxo

`/presentes` continua exigindo sessão (`requireInvite()`), mas o rodapé passa a depender de como a pessoa chegou (query param):

| Entrada | Voltar | Continuar |
|---|---|---|
| Fluxo de presença (`/presentes?fluxo=1`) | `/presenca` | Sim → `/confirmacao` (comportamento atual) |
| Link direto / atalho do convite (sem param) | `/convite` | Não — escolhas já salvam na hora |
| Atalho da confirmação (`/presentes?de=confirmacao`) | `/confirmacao` | Não |

- A navegação da tela "Quem vai comparecer?" (`AttendanceList`) passa a apontar para `/presentes?fluxo=1`.
- `GiftGrid` recebe o modo de rodapé por prop; o estado de lista vazia também adapta seu botão ("Continuar" no fluxo; "← Voltar" fora dele).
- Atalhos novos:
  - `/convite`: botão secundário "Ver lista de presentes" (`btn-ghost`) junto ao CTA fixo.
  - `/confirmacao`: link "Ver ou editar presentes" no cartão de presentes escolhidos → `/presentes?de=confirmacao`. Só aparece quando há alguém confirmado (na recusa total as seleções são apagadas e o cartão não existe).

## 4. Link divulgável e mensagem editável

- Deslogado em `/presentes`: `requireInvite()` redireciona para `/?destino=presentes` (em vez de `/`).
- A home com `?destino=presentes` mostra, acima da busca, uma frase editável — nova chave `gift_gate_message` em `settings.site_texts` (JSON, sem migration).
  - Default: "Para ver a lista de presentes, primeiro encontre o convite no seu nome aqui embaixo."
  - Campo próprio (textarea) na seção de textos das configurações do admin, salvo junto com os demais `site_texts`.
- Após confirmar o convite nesse fluxo, `enterInviteByGuest` redireciona para `/presentes` (modo "por fora": voltar → `/convite`, sem "Continuar").

## 5. Casos-limite

- Query < 3 caracteres: não consulta, não mostra resultados.
- Homônimos: contexto dos demais nomes do convite diferencia; o passo de confirmação é a segunda barreira.
- Convidado excluído entre busca e confirmação: erro amigável, volta à busca.
- `destino` inválido na URL: ignorado, comportamento padrão (`/convite`).
- Convite de uma pessoa só: linha secundária "Convite individual".
- Sessão expirada no meio da lista: próximo request cai em `requireInvite()` → `/?destino=presentes` quando vindo de `/presentes`.

## 6. Testes

- Lógica pura extraída para `lib/` e testada no Vitest (padrão do projeto, `lib/__tests__/`):
  - Normalização de acentos + filtro de matches (`searchInviteMatches(guests, query)`): acentos, caixa, mínimo de caracteres, limite de 8, montagem de `otherNames`.
  - Validação do `destino` de redirect.
- Server Components e actions seguem sem testes automatizados, como no restante do projeto.

## Fora de escopo

- Rate limiting / captcha / senha na busca.
- Mudanças de schema ou migrations (nada é necessário).
- Alterações no fluxo do admin além do novo campo de texto.
