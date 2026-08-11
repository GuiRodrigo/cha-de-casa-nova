"use client";

import { useActionState, useState } from "react";
import { savePixSettings, type SettingsState } from "@/app/admin/actions";

const initial: SettingsState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export type PixDefaults = { pixKey: string; pixKeyType: string; pixOwnerName: string; pixCity: string };

export function PixSettingsForm({ defaults }: { defaults: PixDefaults }) {
  const [state, action, pending] = useActionState(savePixSettings, initial);
  // O tipo é obrigatório só quando há chave — do contrário o campo vazio
  // travaria justamente o salvamento que apaga o Pix do site.
  const [chave, setChave] = useState(defaults.pixKey);
  const exigeTipo = chave.trim() !== "";

  return (
    <form action={action} className="flex flex-col gap-4 border-t border-line pt-6">
      <h2 className="label-upper">Presente via Pix</h2>
      <p className="text-[12.5px] leading-relaxed text-inkmuted">
        Deixe a chave em branco para esconder o Pix do site. Com a chave preenchida, tipo, nome
        e cidade passam a ser obrigatórios — o padrão do QR Code exige os três.
      </p>
      <div>
        <label htmlFor="pixKey" className="label-upper">Chave Pix</label>
        <input
          id="pixKey"
          name="pixKey"
          value={chave}
          onChange={(e) => setChave(e.target.value)}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="pixKeyType" className="label-upper">Tipo da chave</label>
        <select
          id="pixKeyType"
          name="pixKeyType"
          defaultValue={defaults.pixKeyType}
          required={exigeTipo}
          className={inputCls}
        >
          {/* Opção vazia só como placeholder: desabilitada para não parecer escolha feita. */}
          <option value="" disabled>Escolha o tipo…</option>
          <option value="celular">Celular</option>
          <option value="cpf">CPF</option>
          <option value="cnpj">CNPJ</option>
          <option value="email">E-mail</option>
          <option value="aleatoria">Aleatória</option>
        </select>
      </div>
      <div>
        <label htmlFor="pixOwnerName" className="label-upper">Nome do recebedor</label>
        <input id="pixOwnerName" name="pixOwnerName" defaultValue={defaults.pixOwnerName} className={inputCls} />
      </div>
      <div>
        <label htmlFor="pixCity" className="label-upper">Cidade do recebedor</label>
        <input id="pixCity" name="pixCity" defaultValue={defaults.pixCity} className={inputCls} />
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-semibold text-brand">Salvo ✓</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Salvando…" : "Salvar Pix"}
      </button>
    </form>
  );
}
