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
