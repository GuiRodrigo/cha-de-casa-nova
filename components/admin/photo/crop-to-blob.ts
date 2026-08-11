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
  // PNG não tem para onde cair: virar JPEG apagaria a transparência.
  if (mime === "image/png") throw new Error("Não deu para gerar a imagem.");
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

/**
 * Estágio 2, ao confirmar o recorte: gera o arquivo final do slot.
 * Não revoga `src` — o object URL é do chamador.
 */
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
