"use client";

import { useEffect, useRef, useState } from "react";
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aviso = area ? checkSourceResolution(area.width, target) : null;

  // Ao abrir, o foco fica no botão que sumiu ou ficou desativado e volta para o
  // <body>: as teclas nem chegariam a este subárvore e o Escape não funcionaria
  // até clicar dentro. Focar o próprio diálogo põe o onKeyDown no caminho do
  // foco — e é também o que anuncia o diálogo para o leitor de tela.
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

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
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Recortar — ${target.label}`}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-black/80 p-4 outline-none"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) onCancel();
      }}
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
            mediaProps={{ crossOrigin: "anonymous" }}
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
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="flex-1 accent-brand"
          />
        </label>

        <p className="text-sm text-inkmuted">
          Arraste a foto e use o zoom. O que estiver dentro da moldura é o que aparece no site.
        </p>
        {aviso && <p className="text-sm font-semibold text-inkmuted">{aviso}</p>}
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
