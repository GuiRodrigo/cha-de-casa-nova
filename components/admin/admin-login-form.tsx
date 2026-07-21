"use client";

import { useActionState } from "react";
import { adminLogin, type AdminLoginState } from "@/app/admin/actions";

const initial: AdminLoginState = { error: null };

export function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(adminLogin, initial);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <label htmlFor="password" className="label-upper">Senha</label>
        <input
          id="password" name="password" type="password" autoComplete="current-password"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
