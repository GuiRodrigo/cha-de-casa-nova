# Presentes sem imagem: lista como visualização padrão + cores preferidas

Data: 2026-08-06

## Contexto

A lista de presentes passou a ser composta por itens simples de casa (66 itens) sem foto, sem preço e sem link de loja. Isso tirou a razão de ser do card com área de imagem: virava uma grade de ícones repetidos ocupando o dobro da altura.

## Decisões

### Dados (aplicado direto no banco remoto, sem migration — é dado, não schema)

- 66 presentes inseridos em `gifts` com apenas `name` e `sort_order` (1–66, na ordem fornecida pelos noivos).
- Sem categorias (`category_id = null`): a tela renderiza uma seção única sem título, como `getGiftSections` já fazia.
- Defaults do banco mantidos: `total_limit = 1` (cada item pode ser escolhido por um único convite), `max_per_group = 1`, `is_active = true`. Ajustes pontuais (ex.: mais vagas para toalhas) ficam a cargo do admin.

### Renderização: o convidado escolhe, lista é o padrão

- `GiftGrid` ganhou um toggle "lista | cards" (estado client-side, sem persistência) alinhado à direita, acima da lista.
- **Lista (padrão):** uma linha por presente dentro de um container único com divisórias — nome à esquerda, botão redondo `+`/`✓` à direita; a linha inteira é o botão. Selecionado ganha fundo `softbg` suave. Descrição/preço/link de loja e o stepper de quantidade (`maxSelectable > 1`) continuam suportados caso voltem a existir, renderizados dentro da linha.
- **Cards:** a grade 2 colunas anterior, intocada, como segunda opção.
- Racional: sem imagem, a lista é ~40% mais curta, mais escaneável e não exibe placeholder repetido 66 vezes.

### Cores preferidas dos noivos

- Bloco fixo no topo de `/presentes` (abaixo do subtítulo): texto "Preferência de cores dos noivos" + 3 bolinhas — preto, cinza/inox e marrom caramelo — com leve gradiente para leitura de material.
- Hardcoded na página (não é configurável no admin): é conteúdo estático do evento, YAGNI para settings.

## Fora de escopo

- Persistir a preferência de visualização do convidado.
- Layout multi-coluna da lista no desktop (shell 672px comporta uma coluna).
- Admin para as cores preferidas.
