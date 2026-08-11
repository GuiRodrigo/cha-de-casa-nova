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
