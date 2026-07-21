"use client";

import { useActionState } from "react";
import { changeAdminPassword, type PasswordState } from "@/app/admin/actions";

const initial: PasswordState = { error: null, ok: false };

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export function PasswordForm() {
  const [state, formAction, pending] = useActionState(changeAdminPassword, initial);
  return (
    <form action={formAction} className="flex flex-col gap-4 border-t border-line pt-5">
      <h2 className="label-upper">Trocar senha</h2>
      <div>
        <label htmlFor="current" className="label-upper">Senha atual</label>
        <input id="current" name="current" type="password" autoComplete="current-password" className={inputCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="next" className="label-upper">Nova senha</label>
          <input id="next" name="next" type="password" autoComplete="new-password" className={inputCls} />
        </div>
        <div>
          <label htmlFor="confirm" className="label-upper">Confirmar</label>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" className={inputCls} />
        </div>
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-semibold text-brand">Senha alterada ✓</p>}
      <button type="submit" disabled={pending} className="btn-ghost">
        {pending ? "Salvando…" : "Trocar senha"}
      </button>
    </form>
  );
}
