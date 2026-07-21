"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/app/actions";
import { formatPhoneMask, normalizePhone } from "@/lib/format";

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initial);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const canSubmit = name.trim().length >= 2 && normalizePhone(phone).length >= 10;

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-4">
      <div>
        <label htmlFor="name" className="label-upper">Seu nome</label>
        <input
          id="name" name="name" value={name} autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome e sobrenome"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      <div>
        <label htmlFor="phone" className="label-upper">Telefone</label>
        <input
          id="phone" name="phone" value={phone} inputMode="tel" autoComplete="tel"
          onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
          placeholder="(00) 00000-0000"
          className="mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-4 text-[15px] text-ink outline-none focus:border-brand"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-red-600">{state.error}</p>
      )}
      <div className="mt-auto pt-6">
        <button type="submit" disabled={!canSubmit || pending} className="btn-primary">
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </div>
    </form>
  );
}
