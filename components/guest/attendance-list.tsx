"use client";

import { useState, useTransition } from "react";
import { saveAttendance } from "@/app/actions";

export type Member = { id: string; name: string; isYou: boolean; confirmed: boolean };

export function AttendanceList({ members }: { members: Member[] }) {
  const [selected, setSelected] = useState<string[]>(
    members.filter((m) => m.confirmed).map((m) => m.id)
  );
  const [pending, startTransition] = useTransition();

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const count = selected.length;
  const hint =
    count > 0
      ? `${count} de ${members.length} confirmado${count > 1 ? "s" : ""}`
      : "Se ninguém puder ir, toque em continuar para registrar sua resposta.";

  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-5 flex flex-col gap-3">
        {members.map((m) => {
          const on = selected.includes(m.id);
          return (
            <div
              key={m.id}
              className={`flex items-center gap-3.5 rounded-app px-[18px] py-4 transition-all ${
                on ? "border-2 border-brand bg-softbg" : "border-[1.5px] border-line bg-white"
              }`}
            >
              <div className="flex-1">
                <div className="text-[15.5px] font-bold text-ink">{m.name}</div>
                <div
                  className={`mt-1 font-label text-[10.5px] font-bold uppercase tracking-[0.12em] ${
                    m.isYou ? "text-brand" : "text-inkmuted"
                  }`}
                >
                  {m.isYou ? "Você" : "Convite relacionado"}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Confirmar presença de ${m.name}`}
                onClick={() => toggle(m.id)}
                className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors ${
                  on ? "bg-brand" : "bg-brand/20"
                }`}
              >
                <span
                  className={`absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white shadow transition-transform ${
                    on ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-[12.5px] leading-relaxed text-inkmuted">{hint}</p>
      <div className="mt-auto pt-6">
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => saveAttendance(selected))}
          className="btn-primary"
        >
          {pending ? "Salvando…" : count > 0 ? "Escolher presentes →" : "Não poderemos ir"}
        </button>
      </div>
    </div>
  );
}
