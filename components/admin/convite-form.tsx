"use client";

import { useActionState, useState } from "react";
import { deleteConvite, saveConvite, type SaveConviteState } from "@/app/admin/actions";
import { ConfirmSubmit } from "./confirm-submit";

const initial: SaveConviteState = { error: null };

type Row = { key: number; id: string | null; name: string; answered: boolean; resetAnswer: boolean };

export type ConviteFormData = {
  id: string | null;
  name: string;
  guests: { id: string; name: string; answered: boolean }[];
};

export function ConviteForm({ convite }: { convite: ConviteFormData }) {
  const [state, formAction, pending] = useActionState(saveConvite, initial);
  const [name, setName] = useState(convite.name);
  const [rows, setRows] = useState<Row[]>(
    convite.guests.length > 0
      ? convite.guests.map((g, i) => ({
          key: i, id: g.id, name: g.name, answered: g.answered, resetAnswer: false,
        }))
      : [{ key: 0, id: null, name: "", answered: false, resetAnswer: false }]
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [nextKey, setNextKey] = useState(convite.guests.length + 1);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () => {
    setRows((rs) => [...rs, { key: nextKey, id: null, name: "", answered: false, resetAnswer: false }]);
    setNextKey((k) => k + 1);
  };

  const removeRow = (row: Row) => {
    if (rows.length <= 1) return;
    if (row.id) {
      if (!window.confirm(`Remover ${row.name || "este convidado"} do convite? As escolhas de presente são do convite e continuam valendo.`)) return;
      setRemoved((r) => [...r, row.id!]);
    }
    setRows((rs) => rs.filter((r) => r.key !== row.key));
  };

  const payload = JSON.stringify(
    rows.map((r) => ({ id: r.id, name: r.name, resetAnswer: r.resetAnswer }))
  );

  const inputCls =
    "w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand";

  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
        {convite.id && <input type="hidden" name="id" value={convite.id} readOnly />}
        <input type="hidden" name="payload" value={payload} readOnly />
        <input type="hidden" name="removedIds" value={JSON.stringify(removed)} readOnly />
        <div>
          <label htmlFor="name" className="label-upper">Nome do convite</label>
          <input
            id="name" name="name" value={name} onChange={(e) => setName(e.target.value)}
            placeholder='Ex.: "Família Silva" ou "João Pedro"'
            className={`mt-2 ${inputCls}`}
          />
        </div>
        <div className="flex flex-col gap-3">
          <span className="label-upper">Convidados</span>
          {rows.map((row) => (
            <div key={row.key} className="rounded-app border border-line p-3">
              <div className="flex flex-col gap-2">
                <input
                  value={row.name} onChange={(e) => update(row.key, { name: e.target.value })}
                  placeholder="Nome e sobrenome" aria-label="Nome do convidado" className={inputCls}
                />
              </div>
              <div className="mt-2 flex items-center justify-between">
                {row.answered ? (
                  <label className="flex items-center gap-2 text-[13px] text-ink">
                    <input
                      type="checkbox" checked={row.resetAnswer}
                      onChange={(e) => update(row.key, { resetAnswer: e.target.checked })}
                      className="h-4 w-4 accent-[#5d77a4]"
                    />
                    Zerar resposta (mantém presentes)
                  </label>
                ) : <span />}
                <button
                  type="button" onClick={() => removeRow(row)} disabled={rows.length <= 1}
                  className="text-xs font-bold text-red-600 disabled:opacity-30"
                >
                  Remover
                </button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addRow} className="btn-ghost">+ Adicionar convidado</button>
        </div>
        {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar convite"}
        </button>
      </form>
      {convite.id && (
        <form action={deleteConvite} className="mt-3">
          <input type="hidden" name="id" value={convite.id} readOnly />
          <ConfirmSubmit
            message="Excluir este convite? Todos os convidados dele e suas escolhas de presente serão apagados."
            label="Excluir convite"
            className="btn-ghost text-red-600"
          />
        </form>
      )}
    </>
  );
}
