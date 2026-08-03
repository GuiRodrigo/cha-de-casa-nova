# "Ver site" como visualizador de telas

**Data:** 2026-08-03
**Status:** aprovado

## Problema

Com o login por link (spec 2026-08-03-remocao-telefone-link-convite), o "Ver site"
do admin caiu num beco sem saída: `startGuestPreview` redireciona para `/`, que
agora é a tela "abra pelo link do convite" — sem caminho adiante. O antigo caminho
(formulário de login com ações simuladas) deixou de existir.

## Decisão (com o usuário)

O preview vira um **visualizador de todas as telas do convidado**, com os dois
modos de navegação:

1. **Atalhos no banner** (`components/guest/preview-banner.tsx`): pills roláveis
   na horizontal — Entrada (`/`), Convite (`/convite`), Presença (`/presenca`),
   Presentes (`/presentes`), Confirmação (`/confirmacao`), Link inválido
   (`/convite-nao-encontrado`) — com a tela atual destacada, além do botão
   "Voltar ao admin" existente. A navegação ativa usa `usePathname` num
   subcomponente client (`PreviewNav`); a decisão de exibir o banner continua
   server-side. `/convite-nao-encontrado` passa a renderizar o banner.
2. **Fluxo destravado na entrada** (`app/page.tsx`): com preview ativo (e sem
   sessão real), a entrada mostra o botão "Continuar como convidado →" levando a
   `/convite`. Convidados reais nunca veem o botão.

De carona: `stopGuestPreview` ganha `requireAdmin()` (consistência com a regra
"toda action admin começa com requireAdmin"; hoje é inofensivo — só apaga cookie).

## O que não muda

Motor do preview: convite fictício (`makePreviewInvite`), actions simulam sucesso,
nada é salvo, "Voltar ao admin" desliga o preview.
