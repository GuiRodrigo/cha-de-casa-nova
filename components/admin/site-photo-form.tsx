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
      {/*
        Copiar traz o ORIGINAL do outro espaço, não o recorte dele. Fotos
        antigas só têm o recorte gravado, sem original: oferecer o botão ali
        daria sempre erro. Por isso o gatilho só aparece quando o outro espaço
        tem original — e nunca cai para o recorte do outro, que enfiaria um
        3:1 de desktop como "original" de um 1:1 de celular.
      */}
      <PhotoSlotEditor
        slot={mobile}
        caption="Celular"
        url={data[mobile].url}
        sourceUrl={data[mobile].sourceUrl}
        copyFrom={data[desktop].sourceUrl ? { slot: desktop, label: "desktop" } : undefined}
      />
      <PhotoSlotEditor
        slot={desktop}
        caption="Desktop"
        url={data[desktop].url}
        sourceUrl={data[desktop].sourceUrl}
        copyFrom={data[mobile].sourceUrl ? { slot: mobile, label: "celular" } : undefined}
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
