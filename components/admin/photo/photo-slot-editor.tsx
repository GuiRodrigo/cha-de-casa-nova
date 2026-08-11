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
          disabled={Boolean(busy)}
          onClick={() => fileInput.current?.click()}
          className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
        >
          {url ? "Trocar foto" : "Escolher foto"}
        </button>
        {sourceUrl && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => setEditing(sourceUrl)}
            className="rounded-app border-[1.5px] border-line px-4 py-2 text-sm font-bold text-ink disabled:opacity-40"
          >
            Reenquadrar
          </button>
        )}
        {copyFrom && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void usarMesmaFoto()}
            className="rounded-app border-[1.5px] border-line px-4 py-2 text-sm font-bold text-ink disabled:opacity-40"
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
