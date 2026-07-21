"use client";

import { useActionState, useState } from "react";
import { deleteGift, saveGift, uploadImage, type SaveGiftState, type UploadState } from "@/app/admin/actions";
import { ConfirmSubmit } from "./confirm-submit";

const initialSave: SaveGiftState = { error: null };
const initialUpload: UploadState = { error: null, url: null };

export type GiftFormData = {
  id: string | null;
  name: string;
  description: string;
  priceReais: string;
  storeUrl: string;
  categoryId: string | null;
  totalLimit: number;
  maxPerGuest: number;
  isActive: boolean;
  imageUrl: string | null;
  taken: number;
};

export function GiftForm({ gift, categories }: { gift: GiftFormData; categories: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(saveGift, initialSave);
  const [upload, uploadAction, uploading] = useActionState(uploadImage, initialUpload);
  const [imageUrl, setImageUrl] = useState(gift.imageUrl ?? "");
  const [totalLimit, setTotalLimit] = useState(gift.totalLimit);
  const [lastUploadUrl, setLastUploadUrl] = useState<string | null>(null);
  if (upload.url && upload.url !== lastUploadUrl) {
    setLastUploadUrl(upload.url);
    setImageUrl(upload.url);
  }

  const inputCls =
    "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-5">
      <section>
        <span className="label-upper">Foto</span>
        {imageUrl && (
          <div className="mt-2 h-36 overflow-hidden rounded-app border border-line bg-softbg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="Prévia da foto" className="h-full w-full object-cover" />
          </div>
        )}
        <form action={uploadAction} className="mt-2 flex items-center gap-2">
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp" className="flex-1 text-sm" aria-label="Enviar foto" />
          <button type="submit" disabled={uploading} className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
            {uploading ? "Enviando…" : "Enviar"}
          </button>
        </form>
        {upload.error && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">{upload.error}</p>}
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="…ou cole uma URL de imagem"
          aria-label="URL da imagem"
          className={inputCls}
        />
      </section>

      <form action={formAction} className="flex flex-col gap-4">
        {gift.id && <input type="hidden" name="id" value={gift.id} />}
        <input type="hidden" name="imageUrl" value={imageUrl} />
        <div>
          <label htmlFor="name" className="label-upper">Nome</label>
          <input id="name" name="name" defaultValue={gift.name} className={inputCls} />
        </div>
        <div>
          <label htmlFor="description" className="label-upper">Descrição (opcional)</label>
          <input id="description" name="description" defaultValue={gift.description} className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="price" className="label-upper">Preço (R$, opcional)</label>
            <input id="price" name="price" inputMode="decimal" defaultValue={gift.priceReais} placeholder="250 ou 99,90" className={inputCls} />
          </div>
          <div>
            <label htmlFor="categoryId" className="label-upper">Categoria</label>
            <select id="categoryId" name="categoryId" defaultValue={gift.categoryId ?? ""} className={inputCls}>
              <option value="">Sem categoria</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="storeUrl" className="label-upper">Link da loja (opcional)</label>
          <input id="storeUrl" name="storeUrl" inputMode="url" defaultValue={gift.storeUrl} placeholder="https://…" className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="totalLimit" className="label-upper">Limite total</label>
            <input
              id="totalLimit" name="totalLimit" type="number" min={1} value={totalLimit}
              onChange={(e) => setTotalLimit(Number(e.target.value))} className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="maxPerGuest" className="label-upper">Máx. por convidado</label>
            <input id="maxPerGuest" name="maxPerGuest" type="number" min={1} defaultValue={gift.maxPerGuest} className={inputCls} />
          </div>
        </div>
        {gift.taken > 0 && totalLimit < gift.taken && (
          <p className="text-[12.5px] font-semibold text-red-600">
            Atenção: já foram escolhidas {gift.taken} unidades — limite abaixo disso deixa o presente “acima do limite”.
          </p>
        )}
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" name="isActive" defaultChecked={gift.isActive} className="h-4 w-4 accent-[#5d77a4]" />
          Ativo (aparece para os convidados)
        </label>
        {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar"}
        </button>
      </form>

      {gift.id && (
        <form action={deleteGift}>
          <input type="hidden" name="id" value={gift.id} />
          <ConfirmSubmit
            message="Excluir este presente? As escolhas já feitas também serão apagadas."
            label="Excluir presente"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </div>
  );
}
