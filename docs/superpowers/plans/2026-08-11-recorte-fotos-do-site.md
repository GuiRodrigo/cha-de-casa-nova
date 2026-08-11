# Recorte e redimensionamento das fotos do site — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao admin um editor que recorta e redimensiona cada foto do site em duas variantes (celular e desktop), com preview fiel antes de salvar.

**Architecture:** A matemática do recorte vive em módulos puros e testados (`lib/image-crop.ts`, `lib/site-photos.ts`); o `canvas` fica isolado num módulo fino de browser; `react-easy-crop` entra apenas como superfície de gesto e devolve coordenadas. Cada foto vira dois slots independentes em `settings`, cada um guardando seu recorte e o original que o gerou.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, Supabase (Storage + Postgres via `createAdminClient`), Vitest, `react-easy-crop@^6.2.3`.

**Spec:** `docs/superpowers/specs/2026-08-11-recorte-fotos-do-site-design.md`

## Global Constraints

- Todo acesso a dados passa por `createAdminClient()` em Server Component ou Server Action. Nunca importar o admin client em código de cliente.
- Toda Server Action de admin começa com `await requireAdmin()`.
- Migrations são espelho do remoto: aplicar via MCP `apply_migration` com `name` = nome do arquivo sem extensão, e commitar o `.sql` idêntico ao aplicado.
- `lib/supabase/types.ts` é gerado por MCP `generate_typescript_types`. Nunca editar à mão.
- Testes ficam em `lib/__tests__/` e usam **imports relativos** (sem `@/`). Rodar com `npm test`.
- Tokens de tema permitidos: `brand`, `brandsoft`, `softbg`, `ink`, `inkmuted`, `line`, `canvas`, `radius-app`. **Não** usar os tokens shadcn `primary`/`muted`. Classes utilitárias do projeto: `.btn-primary`, `.btn-ghost`, `.btn-back`, `.label-upper`, `.shell`.
- Celular é o layout de referência e permanece intocado. Mudança visual de desktop **só** via variante `md:`.
- Todo `<img>` cru precisa de `{/* eslint-disable-next-line @next/next/no-img-element */}` na linha anterior, como o resto do projeto — **exceto** quando o `<img>` está dentro de um `<picture>`, caso em que a regra não dispara e o disable vira comentário morto que o lint acusa.
- `npm run lint` deve sair sem erros **e sem warnings**.
- Textos de interface em pt-BR, com acentuação correta.
- `experimental.serverActions.bodySizeLimit` permanece `"6mb"`. Nenhuma tarefa altera `next.config.ts`.
- Rodar `npx tsc --noEmit` e `npm test` antes de cada commit.

---

### Task 1: Colunas das variantes em `settings`

**Files:**
- Create: `supabase/migrations/20260811110001_site_photo_variants.sql`
- Modify: `lib/supabase/types.ts` (regenerado por MCP)

**Interfaces:**
- Consumes: nada.
- Produces: colunas `hero_image_source_url`, `hero_image_mobile_url`, `hero_image_mobile_source_url`, `home_image_source_url`, `home_image_mobile_url`, `home_image_mobile_source_url`, `favicon_source_url` — todas `text null` — presentes em `Database["public"]["Tables"]["settings"]["Row"]`.

- [ ] **Step 1: Escrever a migration**

Criar `supabase/migrations/20260811110001_site_photo_variants.sql`:

```sql
-- Variantes de foto do site: cada slot guarda o recorte exibido e o original que o gerou.
-- As colunas existentes (hero_image_url, home_image_url, favicon_url) passam a ser a variante desktop.

alter table public.settings add column hero_image_source_url text;
alter table public.settings add column hero_image_mobile_url text;
alter table public.settings add column hero_image_mobile_source_url text;

alter table public.settings add column home_image_source_url text;
alter table public.settings add column home_image_mobile_url text;
alter table public.settings add column home_image_mobile_source_url text;

alter table public.settings add column favicon_source_url text;
```

- [ ] **Step 2: Aplicar no remoto via MCP**

Usar a ferramenta MCP `mcp__supabase__apply_migration` com:
- `name`: `20260811110001_site_photo_variants`
- `query`: o conteúdo exato do arquivo acima

- [ ] **Step 3: Regenerar os tipos**

Usar `mcp__supabase__generate_typescript_types` e gravar o resultado inteiro em `lib/supabase/types.ts`, substituindo o arquivo.

- [ ] **Step 4: Verificar que os tipos compilam e trazem as colunas**

Run: `npx tsc --noEmit`
Expected: sem erros.

Run: `rg -c "hero_image_mobile_source_url" lib/supabase/types.ts`
Expected: `3` (aparece em `Row`, `Insert` e `Update`).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260811110001_site_photo_variants.sql lib/supabase/types.ts
git commit -m "feat(db): colunas de variante e original das fotos do site"
```

---

### Task 2: `lib/image-crop.ts` — a matemática do recorte

**Files:**
- Create: `lib/image-crop.ts`
- Test: `lib/__tests__/image-crop.test.ts`

**Interfaces:**
- Consumes: nada. Módulo puro, sem nenhuma API de navegador.
- Produces:
  - `type PhotoSlot = "hero-mobile" | "hero-desktop" | "home-mobile" | "home-desktop" | "favicon"`
  - `type PreviewFrame = { aspect: number; caption: string }`
  - `type PhotoTarget = { aspect: number; maxWidth: number; maxHeight: number; mime: "image/webp" | "image/png"; quality: number; minSourceWidth: number; label: string; previewFrames: PreviewFrame[] }`
  - `const CROP_TARGETS: Record<PhotoSlot, PhotoTarget>`
  - `const MAX_SOURCE_EDGE: number` (= 2400)
  - `function computeOutputSize(cropWidth: number, cropHeight: number, target: PhotoTarget): { width: number; height: number }`
  - `function fitWithinMaxEdge(width: number, height: number, maxEdge?: number): { width: number; height: number }`
  - `function checkSourceResolution(cropWidth: number, target: PhotoTarget): string | null`

- [ ] **Step 1: Escrever os testes que falham**

Criar `lib/__tests__/image-crop.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  CROP_TARGETS,
  MAX_SOURCE_EDGE,
  checkSourceResolution,
  computeOutputSize,
  fitWithinMaxEdge,
  type PhotoSlot,
} from "../image-crop";

const SLOTS = Object.keys(CROP_TARGETS) as PhotoSlot[];

describe("CROP_TARGETS", () => {
  it("tem maxHeight coerente com maxWidth e aspect em todos os alvos", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(Math.round(t.maxWidth / t.aspect), slot).toBe(t.maxHeight);
    }
  });

  it("abre o preview pelo formato do próprio recorte", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(t.previewFrames.length, slot).toBeGreaterThan(0);
      expect(t.previewFrames[0].aspect, slot).toBe(t.aspect);
    }
  });

  it("nunca pede mais resolução de origem do que a largura de saída", () => {
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      expect(t.minSourceWidth, slot).toBeLessThanOrEqual(t.maxWidth);
    }
  });
});

describe("computeOutputSize", () => {
  it("limita a saída ao alvo quando o recorte é maior", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(computeOutputSize(6000, 2000, t)).toEqual({ width: 2400, height: 800 });
  });

  it("não amplia recorte menor que o alvo", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(computeOutputSize(1200, 400, t)).toEqual({ width: 1200, height: 400 });
  });

  it("usa a dimensão mais apertada quando o recorte vem fora de proporção", () => {
    const t = CROP_TARGETS["hero-desktop"];
    // altura 300 comporta no máximo 900 de largura em 3:1
    expect(computeOutputSize(1500, 300, t)).toEqual({ width: 900, height: 300 });
  });

  it("deriva a altura da largura pelo alvo, arredondando para o inteiro mais próximo", () => {
    // Invariante universal: vale em qualquer tamanho, inclusive nos minúsculos,
    // onde o inteiro simplesmente não consegue representar a proporção exata.
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      for (const [w, h] of [[137, 91], [999, 333], [4001, 3000], [12, 9]]) {
        const out = computeOutputSize(w, h, t);
        expect(Math.abs(out.height - out.width / t.aspect), `${slot} ${w}x${h}`).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it("fica a menos de 1% da proporção do alvo em tamanhos reais de foto", () => {
    // Só aqui a proporção visível importa: recorte de verdade tem centenas de pixels.
    for (const slot of SLOTS) {
      const t = CROP_TARGETS[slot];
      for (const [w, h] of [[1200, 900], [999, 333], [4001, 3000]]) {
        const out = computeOutputSize(w, h, t);
        const erroRelativo = Math.abs(out.width / out.height - t.aspect) / t.aspect;
        expect(erroRelativo, `${slot} ${w}x${h}`).toBeLessThan(0.01);
      }
    }
  });

  it("devolve inteiros positivos, sem meio pixel", () => {
    const out = computeOutputSize(1119, 799, CROP_TARGETS["home-mobile"]);
    expect(Number.isInteger(out.width)).toBe(true);
    expect(Number.isInteger(out.height)).toBe(true);
    expect(out.width).toBeGreaterThan(0);
    expect(out.height).toBeGreaterThan(0);
  });

  it("nunca colapsa para zero com recorte minúsculo", () => {
    expect(computeOutputSize(0.4, 0.4, CROP_TARGETS["hero-desktop"])).toEqual({ width: 1, height: 1 });
  });
});

describe("fitWithinMaxEdge", () => {
  it("deixa intacta a imagem que já cabe", () => {
    expect(fitWithinMaxEdge(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });

  it("reduz pelo maior lado, preservando a proporção", () => {
    expect(fitWithinMaxEdge(4000, 3000)).toEqual({ width: 2400, height: 1800 });
  });

  it("reduz pelo lado maior mesmo em retrato", () => {
    expect(fitWithinMaxEdge(3000, 4000)).toEqual({ width: 1800, height: 2400 });
  });

  it("respeita um limite passado explicitamente", () => {
    expect(fitWithinMaxEdge(1000, 500, 250)).toEqual({ width: 250, height: 125 });
  });

  it("usa MAX_SOURCE_EDGE por padrão", () => {
    expect(fitWithinMaxEdge(MAX_SOURCE_EDGE * 2, MAX_SOURCE_EDGE * 2).width).toBe(MAX_SOURCE_EDGE);
  });
});

describe("checkSourceResolution", () => {
  it("silencia quando o recorte tem resolução suficiente", () => {
    const t = CROP_TARGETS["hero-desktop"];
    expect(checkSourceResolution(t.minSourceWidth, t)).toBeNull();
    expect(checkSourceResolution(t.minSourceWidth + 1, t)).toBeNull();
  });

  it("avisa quando o recorte fica abaixo do mínimo", () => {
    const t = CROP_TARGETS["hero-desktop"];
    const aviso = checkSourceResolution(t.minSourceWidth - 1, t);
    expect(aviso).toMatch(/resolução/i);
  });
});
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run lib/__tests__/image-crop.test.ts`
Expected: FAIL — `Failed to resolve import "../image-crop"`.

- [ ] **Step 3: Implementar o módulo**

Criar `lib/image-crop.ts`:

```ts
export type PhotoSlot =
  | "hero-mobile"
  | "hero-desktop"
  | "home-mobile"
  | "home-desktop"
  | "favicon";

/** Moldura mostrada no preview. A primeira é sempre o formato do próprio recorte. */
export type PreviewFrame = { aspect: number; caption: string };

export type PhotoTarget = {
  aspect: number;
  maxWidth: number;
  maxHeight: number;
  mime: "image/webp" | "image/png";
  quality: number;
  /** Abaixo disso a saída sai borrada; vira aviso, não bloqueio. */
  minSourceWidth: number;
  label: string;
  previewFrames: PreviewFrame[];
};

/** Maior lado do "original" guardado no Storage. Cabe todos os recortes com folga. */
export const MAX_SOURCE_EDGE = 2400;

export const CROP_TARGETS: Record<PhotoSlot, PhotoTarget> = {
  "hero-mobile": {
    aspect: 1,
    maxWidth: 1200,
    maxHeight: 1200,
    mime: "image/webp",
    quality: 0.82,
    minSourceWidth: 900,
    label: "Capa · celular",
    previewFrames: [
      { aspect: 1, caption: "Seu recorte" },
      { aspect: 1.2, caption: "Celular mais baixo" },
    ],
  },
  "hero-desktop": {
    aspect: 3,
    maxWidth: 2400,
    maxHeight: 800,
    mime: "image/webp",
    quality: 0.82,
    minSourceWidth: 1600,
    label: "Capa · desktop",
    previewFrames: [
      { aspect: 3, caption: "Seu recorte" },
      { aspect: 3.9, caption: "Monitor largo" },
      { aspect: 1.9, caption: "Janela estreita" },
    ],
  },
  "home-mobile": {
    aspect: 1.4,
    maxWidth: 1120,
    maxHeight: 800,
    mime: "image/webp",
    quality: 0.82,
    minSourceWidth: 800,
    label: "Foto da home · celular",
    previewFrames: [
      { aspect: 1.4, caption: "Seu recorte" },
      { aspect: 1.28, caption: "Celular estreito" },
    ],
  },
  "home-desktop": {
    aspect: 3,
    maxWidth: 2400,
    maxHeight: 800,
    mime: "image/webp",
    quality: 0.82,
    minSourceWidth: 1600,
    label: "Foto da home · desktop",
    previewFrames: [{ aspect: 3, caption: "Qualquer monitor" }],
  },
  favicon: {
    aspect: 1,
    maxWidth: 256,
    maxHeight: 256,
    mime: "image/png",
    quality: 1,
    minSourceWidth: 128,
    label: "Favicon",
    previewFrames: [{ aspect: 1, caption: "Seu recorte" }],
  },
};

/**
 * Tamanho final do recorte. Nunca amplia: uma foto pequena sai pequena,
 * só com a proporção do alvo garantida.
 */
export function computeOutputSize(
  cropWidth: number,
  cropHeight: number,
  target: PhotoTarget
): { width: number; height: number } {
  const fitted = Math.min(cropWidth, cropHeight * target.aspect);
  const width = Math.max(1, Math.min(Math.round(fitted), target.maxWidth));
  const height = Math.max(1, Math.round(width / target.aspect));
  return { width, height };
}

/** Reduz a imagem para caber num quadrado de `maxEdge`, preservando a proporção. */
export function fitWithinMaxEdge(
  width: number,
  height: number,
  maxEdge: number = MAX_SOURCE_EDGE
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function checkSourceResolution(cropWidth: number, target: PhotoTarget): string | null {
  if (cropWidth >= target.minSourceWidth) return null;
  return "Essa foto tem resolução abaixo do ideal para este espaço — dá para salvar, mas pode ficar borrada.";
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx vitest run lib/__tests__/image-crop.test.ts`
Expected: PASS, 17 testes.

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add lib/image-crop.ts lib/__tests__/image-crop.test.ts
git commit -m "feat(fotos): alvos de recorte e cálculo puro de redimensionamento"
```

---

### Task 3: `lib/site-photos.ts` — slots, colunas e escolha de variante

**Files:**
- Create: `lib/site-photos.ts`
- Test: `lib/__tests__/site-photos.test.ts`

**Interfaces:**
- Consumes: `PhotoSlot` de `lib/image-crop.ts`; `Database` de `lib/supabase/types.ts`.
- Produces:
  - `type SettingsRow = Database["public"]["Tables"]["settings"]["Row"]`
  - `type SlotColumns = { url: keyof SettingsRow; source: keyof SettingsRow }`
  - `const SLOT_COLUMNS: Record<PhotoSlot, SlotColumns>`
  - `function isPhotoSlot(value: string): value is PhotoSlot`
  - `function pickPhotoSources(mobile: string | null, desktop: string | null): { mobile: string | null; desktop: string | null }`
  - `const PHOTO_GROUPS: { title: string; mobile: PhotoSlot; desktop: PhotoSlot }[]`

- [ ] **Step 1: Escrever os testes que falham**

Criar `lib/__tests__/site-photos.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { CROP_TARGETS, type PhotoSlot } from "../image-crop";
import { PHOTO_GROUPS, SLOT_COLUMNS, isPhotoSlot, pickPhotoSources } from "../site-photos";

const SLOTS = Object.keys(CROP_TARGETS) as PhotoSlot[];

describe("SLOT_COLUMNS", () => {
  it("mapeia todo slot declarado em CROP_TARGETS", () => {
    for (const slot of SLOTS) expect(SLOT_COLUMNS[slot], slot).toBeDefined();
  });

  it("dá a cada coluna um dono único — nenhum arquivo é compartilhado entre slots", () => {
    const todas = SLOTS.flatMap((s) => [SLOT_COLUMNS[s].url, SLOT_COLUMNS[s].source]);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it("preserva as colunas legadas como a variante desktop", () => {
    expect(SLOT_COLUMNS["hero-desktop"].url).toBe("hero_image_url");
    expect(SLOT_COLUMNS["home-desktop"].url).toBe("home_image_url");
    expect(SLOT_COLUMNS.favicon.url).toBe("favicon_url");
  });
});

describe("isPhotoSlot", () => {
  it("aceita os slots reais", () => {
    for (const slot of SLOTS) expect(isPhotoSlot(slot), slot).toBe(true);
  });

  it("recusa qualquer outra coisa", () => {
    for (const lixo of ["", "hero", "hero_image_url", "__proto__", "toString"]) {
      expect(isPhotoSlot(lixo), lixo).toBe(false);
    }
  });
});

describe("pickPhotoSources", () => {
  it("usa cada variante na sua tela quando as duas existem", () => {
    expect(pickPhotoSources("m.webp", "d.webp")).toEqual({ mobile: "m.webp", desktop: "d.webp" });
  });

  it("cai na de desktop quando não há versão de celular", () => {
    expect(pickPhotoSources(null, "d.webp")).toEqual({ mobile: "d.webp", desktop: "d.webp" });
  });

  it("cai na de celular quando não há versão de desktop", () => {
    expect(pickPhotoSources("m.webp", null)).toEqual({ mobile: "m.webp", desktop: "m.webp" });
  });

  it("devolve vazio quando não há foto nenhuma", () => {
    expect(pickPhotoSources(null, null)).toEqual({ mobile: null, desktop: null });
  });
});

describe("PHOTO_GROUPS", () => {
  it("agrupa capa e home, cada um com seus dois slots", () => {
    expect(PHOTO_GROUPS).toHaveLength(2);
    expect(PHOTO_GROUPS.map((g) => g.mobile)).toEqual(["hero-mobile", "home-mobile"]);
    expect(PHOTO_GROUPS.map((g) => g.desktop)).toEqual(["hero-desktop", "home-desktop"]);
  });
});
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `npx vitest run lib/__tests__/site-photos.test.ts`
Expected: FAIL — `Failed to resolve import "../site-photos"`.

- [ ] **Step 3: Implementar o módulo**

Criar `lib/site-photos.ts`:

```ts
import type { PhotoSlot } from "./image-crop";
import type { Database } from "./supabase/types";

export type SettingsRow = Database["public"]["Tables"]["settings"]["Row"];

/**
 * Cada slot é dono exclusivo de duas colunas: o recorte exibido e o original
 * que o gerou. Nenhuma coluna é compartilhada — é isso que permite apagar o
 * arquivo antigo do Storage sem risco de derrubar a foto de outro slot.
 */
export type SlotColumns = { url: keyof SettingsRow; source: keyof SettingsRow };

export const SLOT_COLUMNS: Record<PhotoSlot, SlotColumns> = {
  "hero-mobile": { url: "hero_image_mobile_url", source: "hero_image_mobile_source_url" },
  "hero-desktop": { url: "hero_image_url", source: "hero_image_source_url" },
  "home-mobile": { url: "home_image_mobile_url", source: "home_image_mobile_source_url" },
  "home-desktop": { url: "home_image_url", source: "home_image_source_url" },
  favicon: { url: "favicon_url", source: "favicon_source_url" },
};

export function isPhotoSlot(value: string): value is PhotoSlot {
  return Object.prototype.hasOwnProperty.call(SLOT_COLUMNS, value);
}

/**
 * Enquanto uma das variantes estiver vazia, a outra serve as duas telas.
 * É o que mantém as fotos já cadastradas funcionando sem migração de dado.
 */
export function pickPhotoSources(
  mobile: string | null,
  desktop: string | null
): { mobile: string | null; desktop: string | null } {
  return { mobile: mobile ?? desktop, desktop: desktop ?? mobile };
}

export const PHOTO_GROUPS: { title: string; mobile: PhotoSlot; desktop: PhotoSlot }[] = [
  { title: "Foto da capa", mobile: "hero-mobile", desktop: "hero-desktop" },
  { title: "Foto da home", mobile: "home-mobile", desktop: "home-desktop" },
];
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx vitest run lib/__tests__/site-photos.test.ts`
Expected: PASS, 10 testes.

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add lib/site-photos.ts lib/__tests__/site-photos.test.ts
git commit -m "feat(fotos): mapa de slots para colunas e escolha de variante"
```

---

### Task 4: O site lê as duas variantes

**Files:**
- Create: `components/site-photo.tsx`
- Modify: `app/page.tsx:28`, `app/page.tsx:33-40`
- Modify: `app/convite/page.tsx:31-38`

**Interfaces:**
- Consumes: `pickPhotoSources` de `lib/site-photos.ts`.
- Produces: `function SitePhoto(props: { mobileUrl: string | null; desktopUrl: string | null; className?: string }): JSX.Element | null`.

- [ ] **Step 1: Criar o componente**

Criar `components/site-photo.tsx`:

```tsx
import { pickPhotoSources } from "@/lib/site-photos";

/**
 * Troca a imagem em 768px — o mesmo ponto do `md:` do Tailwind, para que a
 * troca de foto e a de layout aconteçam juntas.
 *
 * O <picture> usa `display: contents` para sumir do layout: assim a className
 * recebida vale para o <img> contra o container real, e o componente pode
 * substituir um <img> existente sem mexer no CSS ao redor.
 */
export function SitePhoto({
  mobileUrl,
  desktopUrl,
  className,
}: {
  mobileUrl: string | null;
  desktopUrl: string | null;
  className?: string;
}) {
  const { mobile, desktop } = pickPhotoSources(mobileUrl, desktopUrl);
  if (!mobile || !desktop) return null;
  return (
    <picture className="contents">
      <source media="(min-width: 768px)" srcSet={desktop} />
      {/* Sem eslint-disable aqui de propósito: a regra @next/next/no-img-element
          não dispara para <img> dentro de <picture>, e o disable viraria um
          comentário morto que o próprio lint acusa. */}
      <img src={mobile} alt="" className={className} />
    </picture>
  );
}
```

- [ ] **Step 2: Usar na capa da home**

Em `app/page.tsx`, adicionar o import junto aos outros:

```tsx
import { SitePhoto } from "@/components/site-photo";
```

Trocar a linha 28:

```tsx
const hasHero = Boolean(settings?.hero_image_url || settings?.hero_image_mobile_url);
```

Trocar o bloco das linhas 33-40 (o `{settings?.hero_image_url && (<img ... />)}` inteiro) por:

```tsx
        <SitePhoto
          mobileUrl={settings?.hero_image_mobile_url ?? null}
          desktopUrl={settings?.hero_image_url ?? null}
          className="absolute inset-0 h-full w-full object-cover"
        />
```

O `{hasHero && (<div ... gradient />)}` logo abaixo continua igual.

- [ ] **Step 3: Usar na foto do `/convite`, com a largura limitada no desktop**

Em `app/convite/page.tsx`, adicionar o import:

```tsx
import { SitePhoto } from "@/components/site-photo";
```

Trocar o bloco das linhas 31-38 inteiro por:

```tsx
      {(settings?.home_image_url || settings?.home_image_mobile_url) && (
        <div className="shell px-5 pt-4 md:max-w-[900px] md:px-0 md:pt-2">
          <div className="h-[250px] overflow-hidden rounded-[20px] md:h-auto md:aspect-[3/1] md:rounded-none">
            <SitePhoto
              mobileUrl={settings?.home_image_mobile_url ?? null}
              desktopUrl={settings?.home_image_url ?? null}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      )}
```

`md:max-w-[900px]` sobrepõe o `md:max-w-2xl` de `.shell` porque `.shell` está em `@layer components` e utilitários vencem componentes. `md:h-auto md:aspect-[3/1]` troca a altura fixa de 320px por proporção exata, casando com o recorte 3:1. O celular fica idêntico: `h-[250px]`, `rounded-[20px]`, `px-5`.

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit`
Expected: sem erros.

Run: `npm run lint`
Expected: sem erros.

Run: `npm test`
Expected: todas as suítes passam.

Verificação visual: `npm run dev`, abrir `/` e `/convite` com a foto já cadastrada. A capa e a foto da home devem aparecer exatamente como antes no celular (as variantes de celular ainda estão vazias, então o fallback usa a de desktop). No desktop, a foto do `/convite` passa a ter no máximo 900px de largura e proporção 3:1.

- [ ] **Step 5: Commit**

```bash
git add components/site-photo.tsx app/page.tsx app/convite/page.tsx
git commit -m "feat(fotos): site escolhe a variante por breakpoint e limita a foto da home no desktop"
```

---

### Task 5: O editor de recorte

**Files:**
- Modify: `package.json` (dependência `react-easy-crop`)
- Create: `components/admin/photo/crop-to-blob.ts`
- Create: `components/admin/photo/crop-dialog.tsx`

**Interfaces:**
- Consumes: `CROP_TARGETS`, `MAX_SOURCE_EDGE`, `computeOutputSize`, `fitWithinMaxEdge`, `checkSourceResolution`, `PhotoSlot` de `lib/image-crop.ts`.
- Produces:
  - `type CropArea = { x: number; y: number; width: number; height: number }`
  - `function prepareSource(file: File): Promise<Blob>` — estágio 1, reduz para `MAX_SOURCE_EDGE`
  - `function cropToBlob(src: string, area: CropArea, slot: PhotoSlot): Promise<Blob>` — estágio 2
  - `function blobToFile(blob: Blob, base: string): File`
  - `function CropDialog(props: { src: string; slot: PhotoSlot; onCancel: () => void; onConfirm: (blob: Blob) => void }): JSX.Element`

- [ ] **Step 1: Instalar a biblioteca**

Run: `npm install react-easy-crop@^6.2.3`
Expected: instala com 1 dependência transitiva (`normalize-wheel`).

- [ ] **Step 2: Escrever o módulo de canvas**

Criar `components/admin/photo/crop-to-blob.ts`:

```ts
import {
  CROP_TARGETS,
  MAX_SOURCE_EDGE,
  computeOutputSize,
  fitWithinMaxEdge,
  type PhotoSlot,
} from "@/lib/image-crop";

/** Retângulo em pixels da imagem de origem, como o react-easy-crop devolve. */
export type CropArea = { x: number; y: number; width: number; height: number };

const EXT_BY_TYPE: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // O Storage do Supabase serve CORS; sem isto o canvas ficaria "tainted"
    // e toBlob lançaria SecurityError ao reenquadrar uma foto já salva.
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não deu para ler essa imagem."));
    img.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

/** Safari antigo ignora image/webp e devolve PNG; nesse caso cai para JPEG. */
async function encode(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  const first = await toBlob(canvas, mime, quality);
  if (first && first.type === mime) return first;
  if (mime === "image/png") {
    if (first) return first;
    throw new Error("Não deu para gerar a imagem.");
  }
  const jpeg = await toBlob(canvas, "image/jpeg", quality);
  if (jpeg) return jpeg;
  throw new Error("Não deu para gerar a imagem.");
}

function draw(
  img: HTMLImageElement,
  source: { x: number; y: number; width: number; height: number },
  out: { width: number; height: number }
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não deu para gerar a imagem.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    img,
    source.x, source.y, source.width, source.height,
    0, 0, out.width, out.height
  );
  return canvas;
}

/**
 * Estágio 1, antes de subir: reduz a foto escolhida para no máximo
 * MAX_SOURCE_EDGE no maior lado. É esta versão que vira o "original" guardado —
 * resolução de sobra para todos os recortes, sem trafegar arquivo gigante.
 */
export async function prepareSource(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const out = fitWithinMaxEdge(img.naturalWidth, img.naturalHeight, MAX_SOURCE_EDGE);
    const canvas = draw(
      img,
      { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight },
      out
    );
    return await encode(canvas, "image/webp", 0.9);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Estágio 2, ao confirmar o recorte: gera o arquivo final do slot. */
export async function cropToBlob(src: string, area: CropArea, slot: PhotoSlot): Promise<Blob> {
  const target = CROP_TARGETS[slot];
  const img = await loadImage(src);
  const out = computeOutputSize(area.width, area.height, target);
  const canvas = draw(img, area, out);
  return encode(canvas, target.mime, target.quality);
}

/** O upload passa por Server Action, que exige um File com nome e tipo. */
export function blobToFile(blob: Blob, base: string): File {
  const ext = EXT_BY_TYPE[blob.type] ?? "webp";
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}
```

- [ ] **Step 3: Escrever o diálogo**

Criar `components/admin/photo/crop-dialog.tsx`:

```tsx
"use client";

import { useState } from "react";
import Cropper from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import { CROP_TARGETS, checkSourceResolution, type PhotoSlot } from "@/lib/image-crop";
import { cropToBlob, type CropArea } from "./crop-to-blob";

export function CropDialog({
  src,
  slot,
  onCancel,
  onConfirm,
}: {
  src: string;
  slot: PhotoSlot;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
}) {
  const target = CROP_TARGETS[slot];
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aviso = area ? checkSourceResolution(area.width, target) : null;

  async function confirmar() {
    if (!area) return;
    setBusy(true);
    setError(null);
    let blob: Blob;
    try {
      blob = await cropToBlob(src, area, slot);
    } catch {
      setError("Não deu para gerar a imagem. Tente outra foto.");
      return;
    } finally {
      // Sempre libera o botão: se o pai não desmontar o diálogo na hora,
      // deixá-lo em "Gerando…" travaria também o Cancelar. Em React 19,
      // atualizar estado depois de desmontar é no-op.
      setBusy(false);
    }
    // Fora do try de propósito: um erro do pai não é falha de geração da
    // imagem, e diagnosticá-lo assim descartaria um recorte que deu certo.
    onConfirm(blob);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Recortar — ${target.label}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-4"
    >
      <div className="shell flex flex-1 flex-col gap-3 overflow-y-auto rounded-app bg-canvas p-4">
        <h2 className="label-upper">Recortar — {target.label}</h2>

        <div className="relative h-[280px] overflow-hidden rounded-app bg-softbg">
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            aspect={target.aspect}
            minZoom={1}
            maxZoom={4}
            zoomWithScroll
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_area, areaPixels) => setArea(areaPixels)}
          />
        </div>

        <label className="flex items-center gap-3 text-sm text-inkmuted">
          Zoom
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="flex-1 accent-brand"
          />
        </label>

        <p className="text-sm text-inkmuted">
          Arraste a foto e use o zoom. O que estiver dentro da moldura é o que aparece no site.
        </p>
        {aviso && <p role="status" className="text-sm font-semibold text-inkmuted">{aviso}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}

        <div className="mt-auto flex gap-2 pt-2">
          <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost">
            Cancelar
          </button>
          <button type="button" onClick={confirmar} disabled={busy || !area} className="btn-primary">
            {busy ? "Gerando…" : "Usar este recorte"}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit`
Expected: sem erros.

Run: `npm run lint`
Expected: sem erros.

Run: `npm run build`
Expected: build conclui. Confirma que `react-easy-crop` e o import de CSS funcionam no App Router.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json components/admin/photo/crop-to-blob.ts components/admin/photo/crop-dialog.tsx
git commit -m "feat(admin): editor de recorte com react-easy-crop e export por canvas"
```

---

### Task 6: Actions de gravação e cópia do original

**Files:**
- Modify: `app/admin/actions.ts:246-257` (extrair `storagePathFromUrl`)
- Modify: `app/admin/actions.ts:327-349` (substituir `saveSitePhoto`)
- Test: `lib/__tests__/storage-path.test.ts`
- Create: `lib/storage-path.ts`

**Interfaces:**
- Consumes: `SLOT_COLUMNS`, `isPhotoSlot` de `lib/site-photos.ts`; `requireAdmin`, `createAdminClient`, `deleteStorageImageIfOurs` já existentes em `app/admin/actions.ts`.
- Produces:
  - `lib/storage-path.ts`: `const BUCKET_URL_MARKER: string`, `function storagePathFromUrl(url: string): string | null`
  - `app/admin/actions.ts`: `async function saveSitePhotoVariant(prev: SettingsState, formData: FormData): Promise<SettingsState>` — campos do FormData: `slot`, `url`, e opcionalmente `sourceUrl`
  - `app/admin/actions.ts`: `async function copySitePhotoSource(prev: UploadState, formData: FormData): Promise<UploadState>` — campo do FormData: `from`
  - `saveSitePhoto` continua existindo e intocada nesta tarefa; a Task 7 a apaga ao reescrever o formulário que a consome. É o que mantém a árvore compilando em todo commit.

- [ ] **Step 1: Escrever o teste que falha**

Criar `lib/__tests__/storage-path.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { BUCKET_URL_MARKER, storagePathFromUrl } from "../storage-path";

const base = `https://abc.supabase.co${BUCKET_URL_MARKER}`;

describe("storagePathFromUrl", () => {
  it("extrai o caminho de uma URL do nosso bucket", () => {
    expect(storagePathFromUrl(`${base}uploads/abc-123.webp`)).toBe("uploads/abc-123.webp");
  });

  it("decodifica caracteres escapados", () => {
    expect(storagePathFromUrl(`${base}uploads/foto%20nova.png`)).toBe("uploads/foto nova.png");
  });

  it("ignora URL de outro domínio", () => {
    expect(storagePathFromUrl("https://exemplo.com/foto.jpg")).toBeNull();
  });

  it("ignora URL do bucket sem caminho", () => {
    expect(storagePathFromUrl(base)).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run lib/__tests__/storage-path.test.ts`
Expected: FAIL — `Failed to resolve import "../storage-path"`.

- [ ] **Step 3: Extrair o módulo puro**

Criar `lib/storage-path.ts`:

```ts
export const BUCKET_URL_MARKER = "/storage/v1/object/public/images/";

/** Caminho dentro do bucket `images`, ou null se a URL não for nossa. */
export function storagePathFromUrl(url: string): string | null {
  const index = url.indexOf(BUCKET_URL_MARKER);
  if (index === -1) return null;
  const path = url.slice(index + BUCKET_URL_MARKER.length);
  if (!path) return null;
  return decodeURIComponent(path);
}
```

Em `app/admin/actions.ts`, remover a constante `BUCKET_URL_MARKER` (linha 246) e reescrever `deleteStorageImageIfOurs` (linhas 248-257) usando o módulo novo:

```ts
async function deleteStorageImageIfOurs(url: string): Promise<void> {
  const path = storagePathFromUrl(url);
  if (!path) return;
  try {
    await createAdminClient().storage.from("images").remove([path]);
  } catch {
    // best-effort deletion must never fail the save
  }
}
```

Adicionar aos imports do topo do arquivo:

```ts
import { SLOT_COLUMNS, isPhotoSlot } from "@/lib/site-photos";
import { storagePathFromUrl } from "@/lib/storage-path";
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run lib/__tests__/storage-path.test.ts`
Expected: PASS, 4 testes.

- [ ] **Step 5: Acrescentar `saveSitePhotoVariant` e `copySitePhotoSource`**

Em `app/admin/actions.ts`, **deixar a função `saveSitePhoto` existente intacta** e acrescentar logo depois dela:

```ts
/**
 * Grava as duas colunas do slot num único update — é isso que garante que
 * nenhum slot fica com recorte novo apontando para o original antigo.
 * `sourceUrl` ausente significa "só o recorte mudou" (caminho do Reenquadrar).
 */
export async function saveSitePhotoVariant(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const slot = String(formData.get("slot") ?? "");
  if (!isPhotoSlot(slot)) return { error: "Campo inválido.", ok: false };
  const cols = SLOT_COLUMNS[slot];

  const url = String(formData.get("url") ?? "").trim() || null;
  const rawSource = formData.get("sourceUrl");
  const sourceUrl = rawSource === null ? undefined : String(rawSource).trim() || null;

  const supabase = createAdminClient();
  const { data: cur } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
  const previousUrl = (cur?.[cols.url] as string | null) ?? null;
  const previousSource = (cur?.[cols.source] as string | null) ?? null;

  const patch: Record<string, string | null> = { [cols.url]: url };
  if (sourceUrl !== undefined) patch[cols.source] = sourceUrl;

  const { error } = await supabase
    .from("settings")
    .update(patch as Database["public"]["Tables"]["settings"]["Update"])
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };

  // A limpeza compara cada coluna com o valor novo das DUAS colunas do slot.
  // Sem isso, um slot que tenha url e source apontando para o mesmo objeto
  // (chamada legal, nada rejeita) perderia o original na gravação seguinte.
  const nextSource = sourceUrl === undefined ? previousSource : sourceUrl;
  if (previousUrl && previousUrl !== url && previousUrl !== nextSource) {
    await deleteStorageImageIfOurs(previousUrl);
  }
  if (sourceUrl !== undefined && previousSource && previousSource !== sourceUrl && previousSource !== url) {
    await deleteStorageImageIfOurs(previousSource);
  }
  return { error: null, ok: true };
}

/**
 * Copia o original de outro slot para uso neste. Cópia de arquivo, não de URL:
 * cada coluna precisa ser dona exclusiva do seu objeto no Storage para que a
 * limpeza do arquivo antigo nunca derrube a foto do slot vizinho.
 */
export async function copySitePhotoSource(
  _prev: UploadState,
  formData: FormData
): Promise<UploadState> {
  await requireAdmin();
  const from = String(formData.get("from") ?? "");
  if (!isPhotoSlot(from)) return { error: "Campo inválido.", url: null };

  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
  const source = (data?.[SLOT_COLUMNS[from].source] as string | null) ?? null;
  if (!source) return { error: "O outro espaço ainda não tem foto para copiar.", url: null };

  const fromPath = storagePathFromUrl(source);
  if (!fromPath) return { error: "Essa foto não pode ser copiada.", url: null };

  // Derivar do último segmento: `split(".").pop()` num caminho sem ponto
  // devolve o caminho inteiro, e o destino viraria uma subpasta acidental.
  const name = fromPath.split("/").pop() ?? "";
  const ext = name.includes(".") ? name.split(".").pop()! : "webp";
  const toPath = `uploads/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("images").copy(fromPath, toPath);
  if (error) return { error: "Não deu para copiar a foto. Tente de novo.", url: null };

  const { data: pub } = supabase.storage.from("images").getPublicUrl(toPath);
  return { error: null, url: pub.publicUrl };
}
```

`uploadImage` continua como está e é reusada para subir tanto o original quanto o recorte: os blobs saem como `image/webp`, `image/png` ou `image/jpeg`, todos já aceitos por `validateImageMeta` e presentes em `EXT_BY_TYPE`.

- [ ] **Step 6: Verificar**

Run: `npx tsc --noEmit`
Expected: sem erros. `saveSitePhoto` segue no arquivo e o formulário antigo continua compilando; as funções novas ainda não têm consumidor, o que é esperado até a Task 7.

Run: `npm run lint`
Expected: sem erros.

Run: `npm test`
Expected: todas as suítes passam.

- [ ] **Step 7: Commit**

```bash
git add lib/storage-path.ts lib/__tests__/storage-path.test.ts app/admin/actions.ts
git commit -m "feat(admin): grava variantes de foto por slot e copia o original entre slots"
```

---

### Task 7: O formulário de fotos do admin

**Files:**
- Create: `components/admin/photo/preview-frames.tsx`
- Create: `components/admin/photo/photo-slot-editor.tsx`
- Modify: `components/admin/site-photo-form.tsx` (reescrito por inteiro)
- Modify: `app/admin/(painel)/evento/page.tsx:36-38`
- Modify: `app/admin/actions.ts` (apagar `saveSitePhoto`, agora sem consumidor)

**Interfaces:**
- Consumes: `CropDialog` e `prepareSource`/`blobToFile` da Task 5; `saveSitePhotoVariant`, `copySitePhotoSource`, `uploadImage` da Task 6; `CROP_TARGETS`, `PhotoSlot` da Task 2; `PHOTO_GROUPS`, `SLOT_COLUMNS` da Task 3.
- Produces:
  - `function PreviewFrames(props: { url: string; slot: PhotoSlot }): JSX.Element`
  - `function PhotoSlotEditor(props: { slot: PhotoSlot; caption: string; url: string | null; sourceUrl: string | null; copyFrom?: { slot: PhotoSlot; label: string } }): JSX.Element`
  - `type SlotData = { url: string | null; sourceUrl: string | null }`
  - `function SitePhotoGroup(props: { title: string; mobile: PhotoSlot; desktop: PhotoSlot; data: Record<string, SlotData> }): JSX.Element`
  - `function SiteFaviconForm(props: { data: SlotData }): JSX.Element`
  - `SitePhotoForm` deixa de existir.

- [ ] **Step 1: Molduras de preview**

Criar `components/admin/photo/preview-frames.tsx`:

```tsx
import { CROP_TARGETS, type PhotoSlot } from "@/lib/image-crop";

/**
 * Mostra o recorte salvo nas proporções reais em que ele vai aparecer.
 * A primeira moldura é o recorte exato; as demais são as variações de tela
 * onde o `object-cover` ainda corta um resto — é o que torna o corte residual
 * visível antes de publicar.
 */
export function PreviewFrames({ url, slot }: { url: string; slot: PhotoSlot }) {
  const frames = CROP_TARGETS[slot].previewFrames;
  return (
    <div className="flex flex-wrap gap-3">
      {frames.map((frame) => (
        <div key={frame.caption} className="min-w-[120px] flex-1">
          <div
            className="overflow-hidden rounded-app border border-line bg-softbg"
            style={{ aspectRatio: String(frame.aspect) }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Prévia — ${frame.caption}`} className="h-full w-full object-cover" />
          </div>
          <p className="mt-1 text-[11px] text-inkmuted">{frame.caption}</p>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: O editor de um slot**

Criar `components/admin/photo/photo-slot-editor.tsx`:

```tsx
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { copySitePhotoSource, saveSitePhotoVariant, uploadImage } from "@/app/admin/actions";
import { CROP_TARGETS, type PhotoSlot } from "@/lib/image-crop";
import { validateImageMeta } from "@/lib/admin-validate";
import { CropDialog } from "./crop-dialog";
import { blobToFile, prepareSource } from "./crop-to-blob";
import { PreviewFrames } from "./preview-frames";

async function upload(blob: Blob, base: string): Promise<string> {
  const fd = new FormData();
  fd.set("file", blobToFile(blob, base));
  const res = await uploadImage({ error: null, url: null }, fd);
  if (!res.url) throw new Error(res.error ?? "Falha no envio.");
  return res.url;
}

export function PhotoSlotEditor({
  slot,
  caption,
  url,
  sourceUrl,
  copyFrom,
}: {
  slot: PhotoSlot;
  caption: string;
  url: string | null;
  sourceUrl: string | null;
  copyFrom?: { slot: PhotoSlot; label: string };
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  // URL do original recém-copiado, quando o caminho foi "usar a mesma foto".
  const copiedSource = useRef<string | null>(null);
  // Original ainda não salvo, aguardando o recorte ser confirmado.
  const [pendingSource, setPendingSource] = useState<Blob | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  /** Fecha o editor liberando o object URL, quando o que estava aberto era um. */
  function fecharEditor() {
    setEditing((atual) => {
      if (atual?.startsWith("blob:")) URL.revokeObjectURL(atual);
      return null;
    });
  }

  function fail(message: string) {
    setError(message);
    setBusy(null);
    setPendingSource(null);
    copiedSource.current = null;
    fecharEditor();
  }

  async function escolherArquivo(file: File) {
    setError(null);
    setOk(false);
    const invalid = validateImageMeta(file.type, file.size);
    if (invalid) return fail(invalid);
    setBusy("Preparando a foto…");
    try {
      const source = await prepareSource(file);
      setPendingSource(source);
      setEditing(URL.createObjectURL(source));
      setBusy(null);
    } catch {
      fail("Não deu para ler essa foto. Tente outra.");
    }
  }

  async function usarMesmaFoto() {
    if (!copyFrom) return;
    setError(null);
    setOk(false);
    setBusy("Copiando a foto…");
    const fd = new FormData();
    fd.set("from", copyFrom.slot);
    const res = await copySitePhotoSource({ error: null, url: null }, fd);
    if (!res.url) return fail(res.error ?? "Não deu para copiar a foto.");
    // A cópia já é o original deste slot: falta só recortá-la no formato daqui.
    setPendingSource(null);
    copiedSource.current = res.url;
    setEditing(res.url);
    setBusy(null);
  }

  async function confirmarRecorte(blob: Blob) {
    fecharEditor();
    setBusy("Salvando…");
    try {
      const cropUrl = await upload(blob, `${slot}-crop`);
      let newSource: string | null = copiedSource.current;
      if (pendingSource) newSource = await upload(pendingSource, `${slot}-source`);

      const fd = new FormData();
      fd.set("slot", slot);
      fd.set("url", cropUrl);
      // Sem origem nova, a coluna de original é preservada (Reenquadrar).
      if (newSource) fd.set("sourceUrl", newSource);
      const res = await saveSitePhotoVariant({ error: null, ok: false }, fd);
      if (res.error) return fail(res.error);

      setPendingSource(null);
      copiedSource.current = null;
      setBusy(null);
      setOk(true);
      router.refresh();
    } catch {
      fail("Não deu para salvar a foto. Tente de novo.");
    }
  }

  function cancelar() {
    fecharEditor();
    setPendingSource(null);
    copiedSource.current = null;
    setBusy(null);
  }

  return (
    <div className="flex flex-col gap-2 rounded-app border border-line p-3">
      <span className="label-upper">{caption}</span>

      {url ? (
        <PreviewFrames url={url} slot={slot} />
      ) : (
        <p className="text-sm text-inkmuted">Nenhuma foto ainda.</p>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label={`Escolher foto — ${CROP_TARGETS[slot].label}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void escolherArquivo(file);
        }}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy) || Boolean(editing)}
          onClick={() => fileInput.current?.click()}
          className="rounded-app bg-brand px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
        >
          {url ? "Trocar foto" : "Escolher foto"}
        </button>
        {sourceUrl && (
          <button
            type="button"
            disabled={Boolean(busy) || Boolean(editing)}
            onClick={() => {
              // Reenquadrar também é início de interação: sem limpar, um erro
              // anterior fica na tela junto do "Salvo ✓" da gravação seguinte.
              setError(null);
              setOk(false);
              setEditing(sourceUrl);
            }}
            className="rounded-app border-[1.5px] border-line px-4 py-3 text-sm font-bold text-ink disabled:opacity-40"
          >
            Reenquadrar
          </button>
        )}
        {copyFrom && (
          <button
            type="button"
            disabled={Boolean(busy) || Boolean(editing)}
            onClick={() => void usarMesmaFoto()}
            className="rounded-app border-[1.5px] border-line px-4 py-3 text-sm font-bold text-ink disabled:opacity-40"
          >
            Usar a mesma foto do {copyFrom.label}
          </button>
        )}
      </div>

      {busy && <p role="status" className="text-sm text-inkmuted">{busy}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      {ok && <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>}

      {editing && (
        <CropDialog
          src={editing}
          slot={slot}
          onCancel={cancelar}
          onConfirm={(blob) => void confirmarRecorte(blob)}
        />
      )}
    </div>
  );
}
```

Duas sutilezas do componente, que o revisor deve conferir:

- `copiedSource` é `useRef` e não `useState` de propósito: ele é lido dentro de `confirmarRecorte`, que roda logo após o clique que o definiu, e um `useState` ainda estaria com o valor antigo nessa leitura.
- `fecharEditor` revoga o object URL antes de limpar o estado. Sem isso, cada foto escolhida deixaria um blob preso na memória da aba até o recarregamento.

- [ ] **Step 3: Reescrever o agrupador**

Substituir `components/admin/site-photo-form.tsx` inteiro por:

```tsx
import type { PhotoSlot } from "@/lib/image-crop";
import { PhotoSlotEditor } from "./photo/photo-slot-editor";

export type SlotData = { url: string | null; sourceUrl: string | null };

/** Foto do site com duas variantes: uma para celular, outra para desktop. */
export function SitePhotoGroup({
  title,
  mobile,
  desktop,
  data,
}: {
  title: string;
  mobile: PhotoSlot;
  desktop: PhotoSlot;
  data: Record<string, SlotData>;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-5">
      <h2 className="label-upper">{title}</h2>
      <PhotoSlotEditor
        slot={mobile}
        caption="Celular"
        url={data[mobile].url}
        sourceUrl={data[mobile].sourceUrl}
        copyFrom={{ slot: desktop, label: "desktop" }}
      />
      <PhotoSlotEditor
        slot={desktop}
        caption="Desktop"
        url={data[desktop].url}
        sourceUrl={data[desktop].sourceUrl}
        copyFrom={{ slot: mobile, label: "celular" }}
      />
    </div>
  );
}

/** Favicon tem uma variante só, quadrada. */
export function SiteFaviconForm({ data }: { data: SlotData }) {
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-5">
      <h2 className="label-upper">Favicon</h2>
      <PhotoSlotEditor slot="favicon" caption="Ícone quadrado" url={data.url} sourceUrl={data.sourceUrl} />
    </div>
  );
}
```

- [ ] **Step 4: Ligar na página do evento**

Em `app/admin/(painel)/evento/page.tsx`, trocar o import de `SitePhotoForm` por:

```tsx
import { SiteFaviconForm, SitePhotoGroup } from "@/components/admin/site-photo-form";
import { PHOTO_GROUPS, SLOT_COLUMNS } from "@/lib/site-photos";
```

Substituir as três linhas `<SitePhotoForm ... />` (linhas 36-38) por:

```tsx
      {PHOTO_GROUPS.map((group) => (
        <SitePhotoGroup
          key={group.title}
          title={group.title}
          mobile={group.mobile}
          desktop={group.desktop}
          data={{
            [group.mobile]: {
              url: settings?.[SLOT_COLUMNS[group.mobile].url] ?? null,
              sourceUrl: settings?.[SLOT_COLUMNS[group.mobile].source] ?? null,
            },
            [group.desktop]: {
              url: settings?.[SLOT_COLUMNS[group.desktop].url] ?? null,
              sourceUrl: settings?.[SLOT_COLUMNS[group.desktop].source] ?? null,
            },
          }}
        />
      ))}
      <SiteFaviconForm
        data={{
          url: settings?.favicon_url ?? null,
          sourceUrl: settings?.favicon_source_url ?? null,
        }}
      />
```

Se o TypeScript reclamar do acesso indexado a `settings`, envolva cada leitura com `as string | null`:

```tsx
url: (settings?.[SLOT_COLUMNS[group.mobile].url] as string | null) ?? null,
```

- [ ] **Step 5: Apagar a action antiga**

Com o formulário reescrito, `saveSitePhoto` não tem mais consumidor. Apagar a função inteira de `app/admin/actions.ts` (ela começa em `export async function saveSitePhoto(`).

Run: `rg -n "saveSitePhoto\b" app components`
Expected: nenhuma linha. Apenas `saveSitePhotoVariant` deve aparecer, com `rg -n "saveSitePhotoVariant" app components`.

- [ ] **Step 6: Verificar**

Run: `npx tsc --noEmit`
Expected: sem erros. Se ainda houver referência a `saveSitePhoto` ou `SitePhotoForm`, corrigir.

Run: `npm run lint`
Expected: sem erros.

Run: `npm test`
Expected: todas as suítes passam.

Run: `npm run build`
Expected: build conclui.

Verificação manual em `npm run dev`, entrando em `/admin` → aba do evento:

1. Em **Foto da capa → Celular**, clicar em "Escolher foto" e escolher uma foto grande de celular. O editor abre travado em 1:1. Arrastar e dar zoom; confirmar. A prévia aparece nas duas molduras (1:1 e 1.2:1) e some a mensagem "Nenhuma foto ainda".
2. Abrir `/` num viewport estreito: a capa mostra o recorte novo. Alargar além de 768px: volta a mostrar a variante de desktop.
3. Em **Foto da capa → Desktop**, clicar em "Usar a mesma foto do celular". O editor abre com a mesma imagem, agora travado em 3:1. Confirmar e conferir `/` no desktop.
4. Clicar em "Reenquadrar" num slot já salvo: o editor abre sobre o original guardado, sem pedir arquivo. Confirmar muda só o recorte.
5. Cancelar o editor: nada muda na prévia nem no site.
6. Escolher um arquivo acima de 5 MB: aparece "A imagem pode ter no máximo 5 MB." e nada sobe.
7. Conferir que o campo "…ou cole uma URL de imagem" não existe mais nas fotos do site (ele continua em `/admin` → presentes, intocado).

- [ ] **Step 7: Commit**

```bash
git add components/admin/photo/preview-frames.tsx components/admin/photo/photo-slot-editor.tsx components/admin/site-photo-form.tsx "app/admin/(painel)/evento/page.tsx" app/admin/actions.ts
git commit -m "feat(admin): dois slots de foto por tela com recorte, preview e reenquadramento"
```

---

### Task 8: Atualizar o CLAUDE.md

**Files:**
- Modify: `CLAUDE.md` (seção "Arquitetura — o que não é óbvio lendo um arquivo só")

**Interfaces:**
- Consumes: tudo que as tarefas anteriores produziram.
- Produces: nada de código.

- [ ] **Step 1: Acrescentar o parágrafo**

Em `CLAUDE.md`, logo após o parágrafo que começa com **"PIX e mapa vivem em `settings`."**, inserir:

```markdown
**Fotos do site têm duas variantes por tela.** A capa e a foto da home são pares de *slots* (celular e desktop); o favicon é um slot único, quadrado. Todos declarados em `lib/image-crop.ts` (`CROP_TARGETS`: proporção, tamanho de saída, formato e molduras de preview) e mapeados para colunas de `settings` em `lib/site-photos.ts` (`SLOT_COLUMNS`). Cada slot é dono exclusivo de duas colunas — o recorte exibido e o original que o gerou — e por isso `deleteStorageImageIfOurs` pode apagar o arquivo antigo sem risco; "usar a mesma foto do outro slot" faz `storage.copy()` de verdade, nunca compartilha URL. O admin recorta no cliente (`components/admin/photo/`: `react-easy-crop` só para o gesto, `crop-to-blob.ts` gera o arquivo em dois estágios — reduz o original para 2400px ao escolher, recorta e codifica no formato do slot ao confirmar — WebP, menos o favicon, que sai em PNG), então nada grande trafega e o `bodySizeLimit` de 6mb sobra. O site lê pelo `<SitePhoto>` (`components/site-photo.tsx`), um `<picture>` que troca em 768px — o mesmo ponto do `md:`; enquanto uma variante estiver vazia, a outra serve as duas telas (`pickPhotoSources`). As fotos do site não aceitam URL colada: sem CORS não há recorte nem preview.
```

- [ ] **Step 2: Verificar**

Run: `rg -c "SLOT_COLUMNS" CLAUDE.md`
Expected: `1`

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: registra o modelo de variantes e recorte das fotos do site"
```

---

## Cobertura do spec

| Requisito do spec | Tarefa |
|---|---|
| 7 colunas novas em `settings`, sem renomear nada | 1 |
| `CROP_TARGETS`, `computeOutputSize`, `checkSourceResolution`, `PhotoSlot` | 2 |
| Nunca ampliar; proporção exata; inteiros | 2 |
| Redução do original para 2400px (`fitWithinMaxEdge` + `prepareSource`) | 2, 5 |
| `SLOT_COLUMNS` com dono exclusivo por coluna | 3 |
| Fallback entre variantes (`pickPhotoSources`) | 3 |
| `<picture>` com `media: 768px` | 4 |
| Foto do `/convite` limitada a 900px e travada em 3:1 no desktop | 4 |
| `react-easy-crop` só para o gesto; aspecto travado; zoom | 5 |
| Canvas em dois estágios; `crossOrigin`; fallback JPEG | 5 |
| `saveSitePhotoVariant` gravando as duas colunas num update | 6 |
| `copySitePhotoSource` com `storage.copy()` | 6 |
| Limpeza do arquivo antigo do Storage | 6 |
| Preview em molduras nas proporções reais | 7 |
| Trocar foto / Reenquadrar / Usar a mesma foto | 7 |
| Campo "cole uma URL" removido das fotos do site | 7 |
| Formulário de presentes intocado | 7 (verificação manual, item 7) |
| Aviso de resolução abaixo do ideal | 2, 5 |
| Limite de 5 MB preservado | 7 (`validateImageMeta` no editor) |
| HEIC recusado com mensagem clara | 7 (`validateImageMeta`, mesma chamada) |
| Cancelar não muda nada | 7 (verificação manual, item 5) |
| Testes de `image-crop`, `site-photos`, `storage-path` | 2, 3, 6 |
