# Design: Telas do convidado — Chá de Casa Nova

**Data:** 2026-07-21
**Status:** Aprovado
**Depende de:** `2026-07-21-database-schema-design.md` (banco já implementado)

## Contexto

Implementar as 5 telas do convidado a partir do esboço feito no Claude Design (projeto "Chá de Casa Nova Online", arquivo `GuestApp.dc.html`, tema B). O site roda em Next.js 16 (App Router) + Tailwind 4, deploy na Vercel, banco Supabase já pronto. 99% do uso será por celular; desktop mostra a mesma coluna estilo app, centralizada. A parte admin fica para a próxima fase.

## Decisões tomadas

1. **Recusa de presença existe como estado**: nova coluna `declined_at` em `guests`.
2. **Presentes esgotados somem da lista** (não aparecem desabilitados). Exceção: se o próprio convidado já tem o presente, o card aparece para ele poder desfazer.
3. **Quantidade**: presentes com `max_per_guest > 1` ganham stepper (− qtd +) no card; os demais usam toggle simples de 1 unidade.
4. **Mapa**: Google Maps embed real (iframe, sem API key) + botão que abre o app do Maps.
5. **Fotos** (casal e presentes): URLs — externas ou do Supabase Storage (bucket público `images`; upload será feito na fase admin). `gifts.image_url` já existe; fotos do casal ganham colunas em `settings`.
6. **Desktop**: coluna central de ~480px sobre fundo `#ececef`; celular usa a tela toda.
7. **Arquitetura A**: rotas reais + sessão em cookie assinado + Server Actions (aprovada em conversa; alternativas single-page e sem-sessão descartadas).

## Preparação do banco (1 migration + Storage)

Migration `add_guest_app_fields`:

```sql
alter table public.guests add column declined_at timestamptz;
alter table public.settings
  add column rsvp_deadline date,
  add column hero_image_url text,
  add column home_image_url text;

insert into storage.buckets (id, name, public) values ('images', 'images', true);
```

Regras:
- `confirmed_at` e `declined_at` são mutuamente exclusivos: gravar um zera o outro. A exclusividade é garantida pela aplicação (as duas colunas ficam livres para o admin corrigir manualmente se preciso).
- Bucket `images`: leitura pública; escrita só via secret key (nenhuma policy de escrita para chaves públicas).
- Após a migration, regenerar `lib/supabase/types.ts`.

## Arquitetura

### Rotas (App Router)

| Rota | Tela | Acesso |
|---|---|---|
| `/` | Login (identificação) | pública |
| `/convite` | Informações do evento | sessão |
| `/presenca` | Quem vai comparecer | sessão |
| `/presentes` | Lista de presentes | sessão |
| `/confirmacao` | Comprovante | sessão |

Páginas protegidas: Server Component lê a sessão; sem sessão → `redirect('/')`. Convidado já logado que acessa `/` → `redirect('/convite')`.

### Sessão

- Cookie httpOnly assinado (HMAC-SHA256 com `SESSION_SECRET` do ambiente), payload `{ guestId }`, validade 30 dias, `SameSite=Lax`, `Secure` em produção.
- `lib/session.ts`: `createSession(guestId)`, `getSession()`, `destroySession()`. Sem middleware — cada página protegida chama `getSession()`.

### Acesso a dados

- **Novo client server-only** `lib/supabase/admin.ts`: `createClient<Database>(url, SUPABASE_SECRET_KEY)` do `@supabase/supabase-js`, com import de `server-only` para nunca vazar ao browser. É o único client usado pelas telas do convidado (o RLS deny-all bloqueia os clients de chave pública, que ficam para uso futuro).
- Leituras em Server Components; mutações em Server Actions (`"use server"`).
- `SUPABASE_SECRET_KEY` e `SESSION_SECRET` entram no `.env.local` (e depois na Vercel). A secret key é obtida no dashboard do Supabase.

### Server Actions

| Action | Faz |
|---|---|
| `login(name, phone)` | normaliza o telefone (só dígitos), busca `guests` por telefone e compara o nome normalizado (trim, minúsculas, sem acentos, espaços colapsados); acha → cria sessão e `redirect('/convite')`; não acha → erro "Não encontramos seu convite. Confira o nome e o telefone." |
| `saveAttendance(confirmedIds)` | para cada guest do grupo do logado: se está em `confirmedIds` → `confirmed_at = now(), declined_at = null`; senão → `declined_at = now(), confirmed_at = null`. Só aceita ids do próprio grupo. |
| `setGift(giftId, quantity)` | `quantity >= 1` → RPC `select_gift`; `quantity = 0` → RPC `unselect_gift`. Mapeia exceções da RPC (ver Erros). |
| `logout()` | destrói a sessão e `redirect('/')`. |

Presentes gravam na hora (cada toque chama `setGift`); "Finalizar" apenas navega para `/confirmacao`. Assim não existe carrinho local para dessincronizar dos limites.

### Disponibilidade de presentes (server-side)

Para o convidado logado, a consulta retorna presentes ativos com:
- `remaining = total_limit − soma(quantity de todas as seleções)`;
- `myQuantity` = seleção do próprio convidado (0 se nenhuma).

Card aparece se `remaining > 0` **ou** `myQuantity > 0`. O convidado nunca recebe números de limite — apenas a lista filtrada e o próprio estado. O stepper limita incremento a `min(max_per_guest, myQuantity + remaining)` sem exibir o motivo.

## Tema (tokens do esboço)

Definidos como CSS custom properties no `globals.css` (Tailwind 4 `@theme`):

| Token | Valor |
|---|---|
| `--color-primary` | `#5d77a4` |
| `--color-soft` | `#d2d5ff` |
| `--color-softbg` | `#eef1f7` |
| `--color-ink` | `#20222a` |
| `--color-muted` | `#5f636e` |
| `--color-line` | `#dde3ee` |
| `--color-canvas` | `#ececef` (fundo fora da coluna no desktop) |
| `--radius-app` | `14px` |
| Fontes | Space Grotesk 600 (títulos), Manrope (corpo), Nunito Sans (micro-labels/uppercase) — via `next/font` |

Botões: primário cheio (`--color-primary`, texto branco, radius 14, sombra suave), fantasma (borda `--color-line`), voltar (texto `--color-muted` sem borda). Sombras e espaçamentos seguem o esboço.

## Telas

### `/` — Login
- Hero: `settings.hero_image_url` cobrindo ~55% da altura, gradiente escuro na base; sobre ele: label uppercase "CHÁ DE CASA NOVA", nomes do casal (de `site_texts.couple_names`, display grande), data do evento (de `settings.event_date`, formato "17 DE SETEMBRO"). Sem foto → fundo `--color-softbg` com as mesmas informações em `--color-ink`.
- Form: campos "SEU NOME" e "TELEFONE" (`inputmode="tel"`, máscara visual `(00) 00000-0000` aplicada no cliente; só dígitos são enviados).
- Botão "Entrar" desabilitado (opacidade 0.42) até nome ≥ 2 caracteres e telefone ≥ 10 dígitos.
- Erro de login exibido abaixo do form, sem limpar os campos.

### `/convite` — Informações
- "Olá, {primeiro nome}" + foto (`home_image_url`) + nomes do casal + frase de `site_texts.welcome_text`.
- Card de infos com 3 blocos separados por linhas:
  - **Quando**: `event_date` + `event_time` formatados por extenso ("Sábado, 17 de setembro / a partir das 15h").
  - **Onde**: `settings.address` + mapa: iframe `https://www.google.com/maps?q=<endereço>&output=embed` (lazy, `loading="lazy"`) com botão flutuante "Abrir no mapa →" → `https://www.google.com/maps/search/?api=1&query=<endereço>` (abre o app no celular).
  - **Confirme até**: `rsvp_deadline` formatado.
  - Campos nulos: o bloco correspondente não renderiza.
- "Um recado nosso": `site_texts.message` em itálico display.
- Botão fixo no rodapé (gradiente branco por trás): "Confirmar presença" → `/presenca`. Se o convidado já respondeu, o rótulo vira "Rever minha resposta".

### `/presenca` — Quem vai
- "← Voltar" para `/convite`.
- Lista do grupo do logado (ele primeiro, tag "Você"; demais com tag "Convite relacionado"), cada um com toggle. Estado inicial vem do banco (`confirmed_at` preenchido → ligado).
- Hint dinâmico: "X de Y confirmados" ou, sem nenhum, "Se ninguém puder ir, toque em continuar para registrar sua resposta."
- Botão: com marcados → "Escolher presentes →" (salva via `saveAttendance` e vai a `/presentes`); sem marcados → "Não poderemos ir" (salva e vai direto a `/confirmacao`).

### `/presentes` — Lista de presentes
- "← Voltar" para `/presenca`.
- Grid de 2 colunas. Card: foto (`image_url`; placeholder `--color-softbg` com ícone de presente quando nula), badge circular no canto (+ / ✓), nome, descrição, preço estimado se houver (`price_cents` formatado "R$ 250"), link "Ver na loja ↗" se `store_url` (abre em nova aba, não dispara o toggle).
- Se houver categorias cadastradas, a lista se agrupa por categoria (título pequeno uppercase entre blocos, ordenado por `sort_order`); sem categorias, grid único.
- `max_per_guest > 1`: no lugar do badge, stepper compacto (− qtd +) que aparece após a primeira seleção.
- Cada toque persiste na hora (`setGift`); o card selecionado ganha borda `--color-primary`.
- Botão fixo: "Finalizar (N)" ou "Finalizar sem presente" → `/confirmacao`.

### `/confirmacao` — Comprovante
- Círculo com check, título e mensagem conforme o caso:
  - alguém confirmado → "Presença confirmada" + "Tudo certo, já anotamos aqui. Nos vemos no dia {data}."
  - ninguém → "Resposta enviada" + "Obrigado por avisar que não vão poder ir — vamos sentir a falta de vocês."
- Resumo (só quando há confirmados): chips com nomes confirmados; chips dos presentes escolhidos (com quantidade quando > 1, ex.: "Taças ×2") ou "Nenhum — sua presença já é o presente."
- Botão fantasma "Voltar ao início" → `logout()`.
- Acessada sem nenhuma resposta registrada (ninguém confirmado nem recusado) → `redirect('/presenca')`.

## Estrutura de arquivos

```
app/
  page.tsx                 # login (Server Component + LoginForm client)
  convite/page.tsx
  presenca/page.tsx
  presentes/page.tsx
  confirmacao/page.tsx
  layout.tsx               # fontes, coluna central, fundo
  globals.css              # tokens do tema
  actions.ts               # server actions (login, saveAttendance, setGift, logout)
components/guest/
  login-form.tsx           # client: máscara, validação, estado de erro
  attendance-list.tsx      # client: toggles
  gift-grid.tsx            # client: cards, badge/stepper, chamadas setGift
  fixed-cta.tsx            # botão fixo com gradiente
  info-card.tsx            # blocos Quando/Onde/Confirme até (server)
lib/
  session.ts               # cookie assinado
  supabase/admin.ts        # client secret server-only
  guest-data.ts            # consultas: convidado+grupo, presentes com disponibilidade, settings
  format.ts                # datas por extenso pt-BR, telefone, preço
```

## Erros e casos-limite

- **RPC `gift_sold_out`** (corrida pela última vaga): toast "Esse presente acabou de esgotar 😢", card some via `router.refresh()`. Demais exceções (`gift_inactive`, `gift_not_found`): mesmo tratamento genérico "Esse presente não está mais disponível". `max_per_guest_exceeded`/`invalid_quantity` não devem ocorrer pela UI; se ocorrerem, toast genérico de erro.
- **Sessão de convidado apagado pelo admin**: `getSession()` valida que o guest ainda existe; senão destrói o cookie e manda para `/`.
- **Login com telefone compartilhado** (casal com o mesmo número): o par nome+telefone resolve; nomes são comparados normalizados.
- **`settings` sem dados** (campos nulos): cada bloco/elemento se omite; o site nunca quebra por campo vazio.
- **JS desabilitado/lento**: forms usam `<form action={serverAction}>` nativo — login e presença funcionam mesmo antes da hidratação.
- Toggle de presente com rede lenta: estado otimista com rollback + toast em falha.

## Testes

- Unit (vitest): normalização de telefone e nome (`format.ts`), lógica de disponibilidade/stepper (função pura em `guest-data.ts`), assinatura/validação do cookie (`session.ts`).
- Fluxo completo verificado manualmente com dados de teste no banco (criados e removidos na verificação), incluindo: login errado, confirmação em grupo, recusa, corrida de esgotamento simulada (duas sessões), revisita com resposta existente.
- `npm run build` + `tsc --noEmit` limpos.
- Conformidade com o Next.js 16 local: consultar `node_modules/next/dist/docs/` antes de implementar (AGENTS.md) — especialmente Server Actions, `cookies()` e `next/font`.

## Fora de escopo

- Painel admin (próxima fase) — inclui upload de imagens para o bucket e edição de todos os textos.
- Notificações (WhatsApp/e-mail), analytics, PWA/offline.
- Múltiplos eventos ou temas alternativos (tema A do esboço descartado).
