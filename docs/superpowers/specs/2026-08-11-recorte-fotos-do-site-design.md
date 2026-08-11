# Recorte e redimensionamento das fotos do site

Data: 2026-08-11

## Contexto

As fotos do site (capa da home, foto do `/convite` e favicon) são enviadas cruas e exibidas com `object-cover` em containers cujo formato muda entre celular e desktop. O admin não tem como recortar, redimensionar nem ver o resultado antes de salvar — a foto só revela seu enquadramento depois de publicada, e quase sempre aparece muito cortada.

Dois problemas somados:

1. **Nenhum controle de enquadramento.** `uploadImage` (`app/admin/actions.ts:231`) grava o arquivo byte a byte, no tamanho original. Uma foto de celular de 4000×3000 vai inteira para o Storage e é servida inteira ao convidado.
2. **Um arquivo, dois formatos.** A capa é `100vw × 45dvh`: ~1:1 no celular e até 4:1 no desktop. Nenhum recorte único atende os dois.

## Decisões

### Enquadramento: dois recortes independentes por foto

Cada foto do site vira **dois slots independentes** — celular e desktop. O admin decide se usa a mesma imagem nos dois ou imagens diferentes. Cada slot tem seu recorte próprio e sua própria cópia do original.

Descartadas:

- **Recorte único + `object-position` focal**: menos trabalho no admin, mas continua cortando de forma imprevisível no desktop.
- **Container seguindo a proporção do recorte**: nada seria cortado, mas a capa perderia a altura fixa de 45dvh e o layout da home mudaria conforme a foto.

### Biblioteca: `react-easy-crop` só para o gesto

`react-easy-crop@6.2.3` (1 dependência transitiva, tipada em TS, `peer react >=16.4`, `sideEffects: false`, ~15 KB gzip). Ativa e a mais forte em toque/mobile — o que importa porque o admin é mobile-first e o gesto é o caminho principal.

Ela **não gera a imagem recortada**: devolve apenas `croppedAreaPixels` via `onCropComplete`. O arquivo de saída é código nosso em `canvas`, em qualquer cenário. O que a biblioteca compra é exatamente a parte cara de acertar no celular: arrastar, pinça de dois dedos, roda do mouse, setas do teclado, aspecto travado e o clamp que impede sobrar borda vazia na moldura.

Descartadas: `react-image-crop` (sem zoom nativo), `react-cropper`/`cropperjs` (bem mais pesada), Pintura/Uploadcare (pagas).

### Original guardado no Storage

Além dos dois recortes, guardamos o **original de cada slot**. Isso permite reenquadrar quando quiser, sem reenviar o arquivo e sem recortar em cima de um recorte.

Quando o admin escolhe "usar a mesma foto do outro slot", o original é **copiado** no Storage (`storage.copy()`), não referenciado pela mesma URL. Cada coluna é dona exclusiva do seu arquivo, e `deleteStorageImageIfOurs` (`app/admin/actions.ts:248`) continua correto sem nenhuma guarda contra exclusão de arquivo compartilhado.

### Campo "cole uma URL de imagem" removido

Uma URL externa não passa pelo editor: o `canvas` não lê pixels de outro domínio sem CORS, então recorte e preview seriam impossíveis. Manter o campo reabriria o problema original por outra porta. As fotos do site passam a ter uma única porta de entrada: arquivo enviado e recortado.

URLs externas já gravadas continuam funcionando até serem substituídas — nenhuma coluna é apagada por esta mudança.

O campo permanece intocado no formulário de presentes (`components/admin/gift-form.tsx`), fora do escopo desta mudança.

### Layout: largura máxima da foto do `/convite` no desktop

`app/convite/page.tsx:32-33` hoje usa `md:max-w-none md:px-0` com `md:h-[320px]`: largura total da janela e altura fixa. Num monitor de 1920px isso é uma tira de 6:1, e a faixa de 2.4:1 a 6:1 não é atendível por nenhum recorte.

O wrapper passa a `md:max-w-[900px] md:px-0` (a `.shell` já centraliza com `mx-auto`) e o container interno a `md:h-auto md:aspect-[3/1] md:rounded-none`. Assim o formato é **exatamente 3:1 em toda largura de desktop**, e o recorte 3:1 aparece sem nenhum corte residual.

Mudança contida em regras `md:`; o layout de celular fica intocado, conforme a convenção do projeto.

## Modelo de dados

Colunas novas em `settings`. Nada é renomeado nem apagado: o valor atual de `hero_image_url`, `home_image_url` e `favicon_url` passa a ser a variante desktop, sem migração de dado.

| Coluna | Estado | Papel |
|---|---|---|
| `hero_image_url` | existe | recorte desktop da capa |
| `hero_image_source_url` | nova | original do recorte desktop da capa |
| `hero_image_mobile_url` | nova | recorte celular da capa |
| `hero_image_mobile_source_url` | nova | original do recorte celular da capa |
| `home_image_url` | existe | recorte desktop da foto do `/convite` |
| `home_image_source_url` | nova | original do recorte desktop |
| `home_image_mobile_url` | nova | recorte celular |
| `home_image_mobile_source_url` | nova | original do recorte celular |
| `favicon_url` | existe | recorte quadrado |
| `favicon_source_url` | nova | original do favicon |

Todas `text null`, como as existentes. Migration `supabase/migrations/20260811110001_site_photo_variants.sql`, aplicada via MCP `apply_migration` com `name = "site_photo_variants"`, seguida de `generate_typescript_types` para `lib/supabase/types.ts`.

Colunas planas em vez de um JSONB: são poucas, são estruturadas, dispensam migrar dado existente e mantêm a tipagem gerada. `site_texts` é JSON porque é texto livre; isto não é.

**Regra de leitura, válida em toda tela:** quando a variante celular está vazia, a de desktop serve as duas telas. É o caminho de compatibilidade com os dados de hoje e torna "mesma foto nas duas telas" o comportamento padrão, sem trabalho extra.

## Formatos de saída

Cada slot tem um alvo de formato conhecido, e é ele que trava a moldura do editor.

| Recorte | Proporção | Saída | Container real |
|---|---|---|---|
| Capa · celular | 1:1 | 1200×1200 WebP | `100vw × 45dvh` → 1.0:1 a 1.2:1 |
| Capa · desktop | 3:1 | 2400×800 WebP | `100vw × 45dvh` → 1.9:1 a 4:1 |
| `/convite` · celular | 7:5 | 1120×800 WebP | shell × 250px → 1.28:1 a 1.4:1 |
| `/convite` · desktop | 3:1 | 2400×800 WebP | `min(100vw, 900px) × aspect-[3/1]` → 3:1 exato |
| Favicon | 1:1 | 256×256 PNG | — |

Qualidade WebP 0.82. Onde a proporção do container varia (capa nas duas telas, `/convite` no celular), sobra um corte residual — pequeno, e visível no preview antes de salvar. O `/convite` no desktop é exato por construção.

Favicon sai em PNG por segurança de compatibilidade; é 256×256, o peso é irrelevante.

## Arquitetura

### Unidades novas

| Arquivo | Responsabilidade | Depende de |
|---|---|---|
| `lib/image-crop.ts` | **puro.** Alvos de formato (`CROP_TARGETS`), cálculo do tamanho de saída, validação de resolução mínima | nada |
| `components/admin/photo/crop-to-blob.ts` | **browser.** Recorta, redimensiona e codifica via `canvas` | `lib/image-crop.ts` |
| `components/admin/photo/crop-dialog.tsx` | **client.** `react-easy-crop` + slider de zoom + confirmar/cancelar. Recebe `{src, target}`, devolve `Blob` | `crop-to-blob.ts` |
| `components/admin/photo/preview-frames.tsx` | Molduras de celular e desktop exibindo o resultado | — |
| `components/site-photo.tsx` | `<picture>` que escolhe a variante. Sem `"use client"` | — |

### Unidades alteradas

| Arquivo | Mudança |
|---|---|
| `components/admin/site-photo-form.tsx` | reescrito: dois slots por foto, campo de URL removido |
| `app/admin/actions.ts` | `saveSitePhoto` dá lugar a `saveSitePhotoVariant`; action nova para copiar o original entre slots |
| `app/page.tsx:33-40` | hero passa a usar `<SitePhoto>` |
| `app/convite/page.tsx:31-38` | foto passa a usar `<SitePhoto>`; largura máxima e proporção no desktop |
| `app/admin/(painel)/evento/page.tsx:36-38` | passa as variantes ao formulário |

### `lib/image-crop.ts` — a parte pura

```ts
// hero-mobile | hero-desktop | home-mobile | home-desktop | favicon
export type PhotoSlot =
  | "hero-mobile" | "hero-desktop"
  | "home-mobile" | "home-desktop"
  | "favicon";

export type PhotoTarget = {
  aspect: number;
  maxWidth: number;
  maxHeight: number;
  mime: "image/webp" | "image/png";
  quality: number;
  minSourceWidth: number;
};

export const CROP_TARGETS: Record<PhotoSlot, PhotoTarget>;

// Nunca amplia: se o recorte tem menos pixels que o alvo, a saída
// é o próprio recorte, mantendo a proporção exata do alvo.
export function computeOutputSize(
  cropWidth: number,
  cropHeight: number,
  target: PhotoTarget
): { width: number; height: number };

// null = ok; string = aviso legível ("resolução abaixo do ideal").
export function checkSourceResolution(
  cropWidth: number,
  target: PhotoTarget
): string | null;
```

Fronteira deliberada: nenhuma API de navegador entra aqui, para que a matemática do recorte seja testável em Node.

### `crop-to-blob.ts` — os dois estágios de canvas

**Estágio 1 — ao escolher o arquivo, antes de subir.** O cliente reduz a foto para no máximo **2400px no maior lado** (WebP q0.9). É *essa* versão que vira o "original" guardado. Um 4000×3000 de 4 MB vira ~400 KB, com resolução de sobra para todos os recortes (o maior é 2400×800).

Isso mantém `experimental.serverActions.bodySizeLimit: "6mb"` (`next.config.ts`) intocado, evita trafegar arquivo gigante e não muda o limite de 5 MB de `validateImageMeta` (`lib/admin-validate.ts:26`), que continua sendo aplicado ao arquivo escolhido.

**Estágio 2 — ao confirmar o recorte.** `new Image()` com `crossOrigin="anonymous"` (o Storage do Supabase serve CORS), `drawImage` com `imageSmoothingQuality: "high"`, `toBlob(mime, quality)`. Se o navegador devolver um blob cujo `type` não é o pedido — Safari antigo sem WebP —, refaz em `image/jpeg`.

### Fluxo do admin

```
FOTO DA CAPA
├─ Celular   [prévia 1:1]   Reenquadrar · Trocar foto
└─ Desktop   [prévia 3:1]   Reenquadrar · Trocar foto · Usar a mesma foto do celular
```

- **Trocar foto** → seletor de arquivo → estágio 1 → editor no formato do slot → estágio 2 → sobem original e recorte → **uma** chamada de `saveSitePhotoVariant`.
- **Reenquadrar** → editor abre sobre o `*_source_url` já guardado; sobe só o recorte novo.
- **Usar a mesma foto do outro slot** → `storage.copy()` do original do outro slot para este, depois abre o editor no formato deste.

O favicon tem um slot só, quadrado, com "Reenquadrar" e "Trocar foto".

`saveSitePhoto` (`app/admin/actions.ts:329`) dá lugar a `saveSitePhotoVariant(slot, { url, sourceUrl })`, que grava as **duas colunas do slot num único `update`**. É isso que sustenta a garantia de "nenhuma coluna gravada pela metade": os dois uploads acontecem antes, e só um sucesso duplo dispara a escrita. `sourceUrl` omitido significa "só o recorte mudou" (caminho do Reenquadrar) e preserva a coluna de origem.

O `slot` é validado contra uma whitelist, como o `field` de hoje, e cada slot mapeia para seu par de colunas. `deleteStorageImageIfOurs` roda sobre os valores antigos das duas colunas, como já faz.

### Como o site lê

```tsx
<picture>
  {desktop && <source media="(min-width: 768px)" srcSet={desktop} />}
  <img src={mobile ?? desktop} alt="" className="h-full w-full object-cover" />
</picture>
```

768px é exatamente o `md:` do Tailwind, então a troca de imagem e a troca de layout acontecem no mesmo ponto. Com só uma variante preenchida, ela serve as duas telas em ambos os sentidos: sem `desktop`, nenhum `<source>` é emitido e o `img` usa `mobile`; sem `mobile`, o `img` usa `desktop`.

## Erros e casos-limite

| Situação | Comportamento |
|---|---|
| HEIC/HEIF do iPhone | `canvas` não decodifica. O iOS converte para JPEG no seletor na maioria dos casos; se vier HEIC, `validateImageMeta` recusa com mensagem clara |
| Foto de resolução menor que o alvo | não amplia; avisa "resolução abaixo do ideal" e permite salvar |
| Cancelar o editor | nada sobe, nada muda |
| Falha no upload do original ou do recorte | estado atual preservado, erro visível; nenhuma coluna é gravada pela metade |
| Navegador sem WebP no `toBlob` | fallback automático para JPEG, detectado pelo `blob.type` |
| Arquivo acima de 5 MB | recusado antes de qualquer processamento, como hoje |

## Testes

`lib/__tests__/image-crop.test.ts`, sobre a parte pura:

- `computeOutputSize` nunca amplia recorte menor que o alvo.
- `computeOutputSize` devolve a proporção exata do alvo em toda entrada.
- Arredondamento produz inteiros, sem meio pixel.
- `checkSourceResolution` avisa abaixo de `minSourceWidth` e silencia acima.
- Todo alvo de `CROP_TARGETS` tem `aspect` coerente com `maxWidth / maxHeight`.

O código de `canvas` não é coberto por teste unitário — é por isso que ele é fino e que a matemática mora fora dele.

## Fora de escopo

- **Foto do presente.** Ela não é exibida ao convidado por decisão de 2026-08-06 (`2026-08-06-presentes-sem-imagem-lista-design.md`): a lista de 66 itens simples ficou melhor sem foto. O campo permanece para um eventual retorno, e seu formulário não muda aqui.
- **`next/image`.** O recorte no cliente já entrega arquivo pequeno e no tamanho certo; trocar a arquitetura de imagem agora seria custo sem ganho proporcional.
- **Guardar os parâmetros do recorte** para reabrir o editor na mesma posição. O editor abre centrado e ajustado ao original.
- **Rotação e endireitar.**
- **Alterar o layout de celular** da capa ou da foto do `/convite` para eliminar o corte residual.
