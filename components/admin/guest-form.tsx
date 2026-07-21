"use client";

import { useActionState, useState } from "react";
import { deleteGuest, saveGuest, type SaveGuestState } from "@/app/admin/actions";
import { formatPhoneMask } from "@/lib/format";
import { ConfirmSubmit } from "./confirm-submit";

const initial: SaveGuestState = { error: null };

export type GuestFormData = {
  id: string | null;
  name: string;
  phone: string;
  groupId: string | null;
  answered: boolean;
  duplicatePhoneOf: string | null;
};

export function GuestForm({ guest, groups }: { guest: GuestFormData; groups: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(saveGuest, initial);
  const [phone, setPhone] = useState(formatPhoneMask(guest.phone));
  const [groupChoice, setGroupChoice] = useState(guest.groupId ?? "");

  const inputCls =
    "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
        {guest.id && <input type="hidden" name="id" value={guest.id} />}
        <div>
          <label htmlFor="name" className="label-upper">Nome</label>
          <input id="name" name="name" defaultValue={guest.name} className={inputCls} />
        </div>
        <div>
          <label htmlFor="phone" className="label-upper">Telefone</label>
          <input
            id="phone" name="phone" inputMode="tel" value={phone}
            onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
            placeholder="(00) 00000-0000" className={inputCls}
          />
          {guest.duplicatePhoneOf && (
            <p className="mt-1 text-[12.5px] text-inkmuted">
              Este telefone também é de {guest.duplicatePhoneOf} — ok para casais, o login usa nome + telefone.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="groupId" className="label-upper">Grupo</label>
          <select
            id="groupId" name="groupId" value={groupChoice}
            onChange={(e) => setGroupChoice(e.target.value)} className={inputCls}
          >
            <option value="">Sem grupo</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
            <option value="__new__">Novo grupo…</option>
          </select>
          {groupChoice === "__new__" && (
            <input
              name="newGroupName" placeholder="Nome do novo grupo"
              className={inputCls} aria-label="Nome do novo grupo"
            />
          )}
        </div>
        {guest.answered && (
          <label className="flex items-center gap-2.5 text-sm text-ink">
            <input type="checkbox" name="resetAnswer" className="h-4 w-4 accent-[#5d77a4]" />
            Zerar resposta (volta para “Sem resposta”; mantém os presentes escolhidos)
          </label>
        )}
        {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar"}
        </button>
      </form>
      {guest.id && (
        <form action={deleteGuest} className="mt-3">
          <input type="hidden" name="id" value={guest.id} />
          <ConfirmSubmit
            message="Excluir este convidado? As escolhas de presente dele também serão apagadas."
            label="Excluir convidado"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </>
  );
}
