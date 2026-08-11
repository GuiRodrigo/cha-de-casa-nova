"use client";

import { useState } from "react";
import { logout } from "@/app/actions";

export function SwitchInvite({ variant = "chip" }: { variant?: "chip" | "link" }) {
  const [confirmando, setConfirmando] = useState(false);

  if (confirmando) {
    return (
      <div className="rounded-app border-[1.5px] border-line bg-white p-3.5 text-left">
        <p className="text-[13px] font-bold text-ink">Sair deste convite?</p>
        <p className="mt-1 text-[12px] leading-relaxed text-inkmuted">
          Suas respostas e presentes ficam guardados. Você volta para a busca por nome.
        </p>
        <div className="mt-3 flex gap-2">
          <form action={logout} className="flex-1">
            <button type="submit" className="w-full rounded-app bg-brand px-3 py-2.5 font-label text-[12px] font-extrabold text-white">
              Buscar outro convite
            </button>
          </form>
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            className="rounded-app border-[1.5px] border-line px-3 py-2.5 font-label text-[12px] font-extrabold text-inkmuted"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  if (variant === "link") {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="font-label text-[11px] font-bold text-inkmuted underline underline-offset-2"
      >
        Não é você? Trocar de convite
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirmando(true)}
      className="flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-line px-3 py-1.5 font-label text-[10.5px] font-extrabold text-inkmuted"
    >
      ⇄ Trocar
    </button>
  );
}
