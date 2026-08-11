"use client";

import { useState, useTransition } from "react";
import { saveAttendance, type GiftsOnDecline } from "@/app/actions";

export type Member = { id: string; name: string; confirmed: boolean };

export function AttendanceList({ members, giftCount }: { members: Member[]; giftCount: number }) {
  const [selected, setSelected] = useState<string[]>(
    members.filter((m) => m.confirmed).map((m) => m.id)
  );
  const [pending, startTransition] = useTransition();
  const [perguntando, setPerguntando] = useState(false);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const count = selected.length;
  const hint =
    count > 0
      ? `${count} de ${members.length} confirmado${count > 1 ? "s" : ""}`
      : "Se ninguém puder ir, toque no botão abaixo para registrar sua resposta.";

  const salvar = (giftsOnDecline: GiftsOnDecline) =>
    startTransition(() => saveAttendance(selected, giftsOnDecline));

  const aoEnviar = () => {
    // Recusar com presentes já escolhidos é a única situação em que algo seria apagado.
    if (count === 0 && giftCount > 0) setPerguntando(true);
    else salvar("manter");
  };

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
        {perguntando ? (
          <div className="rounded-app border-[1.5px] border-line bg-white p-4">
            <p className="text-[13.5px] font-bold text-ink">
              {giftCount === 1
                ? "Vocês escolheram 1 presente."
                : `Vocês escolheram ${giftCount} presentes.`}
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">
              Mesmo não podendo ir, vocês podem presentear. O que prefere fazer?
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={pending}
                onClick={() => salvar("manter")}
                className="btn-primary"
              >
                {pending ? "Salvando…" : "Manter os presentes"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => salvar("liberar")}
                // Única ação da tela que apaga dados do convidado: sinaliza a
                // consequência sem competir com "Manter os presentes", que
                // continua sendo a ação primária.
                className="btn-ghost border-red-600/40 text-red-600"
              >
                Liberar para outros convidados
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setPerguntando(false)}
                className="btn-back self-center"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={pending} onClick={aoEnviar} className="btn-primary">
            {pending ? "Salvando…" : count > 0 ? "Confirmar presença" : "Não poderemos ir"}
          </button>
        )}
      </div>
    </div>
  );
}
