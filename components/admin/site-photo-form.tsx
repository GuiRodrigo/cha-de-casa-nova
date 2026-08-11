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
