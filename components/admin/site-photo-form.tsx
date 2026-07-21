"use client";

import { useActionState, useState } from "react";
import { saveSitePhoto, uploadImage, type SettingsState, type UploadState } from "@/app/admin/actions";

const initialSave: SettingsState = { error: null, ok: false };
const initialUpload: UploadState = { error: null, url: null };

export function SitePhotoForm({ field, label, currentUrl }: {
  field: "hero_image_url" | "home_image_url" | "favicon_url";
  label: string;
  currentUrl: string | null;
}) {
  const [saveState, saveAction, saving] = useActionState(saveSitePhoto, initialSave);
  const [upload, uploadAction, uploading] = useActionState(uploadImage, initialUpload);
  const [url, setUrl] = useState(currentUrl ?? "");
  const [lastUploadUrl, setLastUploadUrl] = useState<string | null>(null);
  if (upload.url && upload.url !== lastUploadUrl) {
    setLastUploadUrl(upload.url);
    setUrl(upload.url);
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-5">
      <h2 className="label-upper">{label}</h2>
      {url && (
        <div className="h-32 overflow-hidden rounded-app border border-line bg-softbg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Prévia — ${label}`} className="h-full w-full object-cover" />
        </div>
      )}
      <form action={uploadAction} className="flex items-center gap-2">
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp" className="flex-1 text-sm" aria-label={`Enviar ${label}`} />
        <button type="submit" disabled={uploading} className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
          {uploading ? "Enviando…" : "Enviar"}
        </button>
      </form>
      {upload.error && <p role="alert" className="text-sm font-semibold text-red-600">{upload.error}</p>}
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="…ou cole uma URL de imagem"
        aria-label={`URL — ${label}`}
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      <form action={saveAction}>
        <input type="hidden" name="field" value={field} />
        <input type="hidden" name="url" value={url} />
        {saveState.error && <p role="alert" className="text-sm font-semibold text-red-600">{saveState.error}</p>}
        {saveState.ok && <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>}
        <button type="submit" disabled={saving} className="btn-ghost mt-2">
          {saving ? "Salvando…" : "Salvar foto"}
        </button>
      </form>
    </div>
  );
}
