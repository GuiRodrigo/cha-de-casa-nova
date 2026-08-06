"use client";

import { useEffect, useState, useTransition } from "react";
import { enterInviteByGuest, searchGuests } from "@/app/actions";
import {
  MIN_QUERY_LENGTH,
  formatNameList,
  normalizeName,
  type InviteMatch,
} from "@/lib/invite-search";

const inputCls =
  "mt-2 w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand";

export function InviteSearch({ destino }: { destino?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; items: InviteMatch[] } | null>(null);
  const [selected, setSelected] = useState<InviteMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entering, startEntering] = useTransition();

  useEffect(() => {
    if (normalizeName(query).length < MIN_QUERY_LENGTH) {
      return;
    }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await searchGuests(query).catch(() => []);
      if (alive) setResults({ q: query, items: r });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  const effectiveResults = results?.q === query ? results.items : null;

  if (selected) {
    const names = [selected.name, ...selected.otherNames];
    return (
      <div className="mt-5 rounded-app border-[1.5px] border-line bg-white p-5">
        <div className="text-[13px] text-inkmuted">Este é o seu convite?</div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {names.map((n, i) => (
            <span
              key={i}
              className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand"
            >
              {n}
            </span>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={entering}
            onClick={() =>
              startEntering(async () => {
                const res = await enterInviteByGuest(selected.guestId, destino);
                if (res) setError(res.error);
              })
            }
            className="btn-primary"
          >
            {entering ? "Entrando…" : "Sim, é o meu"}
          </button>
          <button
            type="button"
            disabled={entering}
            onClick={() => {
              setSelected(null);
              setError(null);
            }}
            className="btn-ghost"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <label htmlFor="invite-search" className="label-upper">
        Encontre seu convite
      </label>
      <input
        id="invite-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Digite seu nome"
        autoComplete="off"
        className={inputCls}
      />
      {effectiveResults && effectiveResults.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {effectiveResults.map((r) => (
            <button
              key={r.guestId}
              type="button"
              onClick={() => setSelected(r)}
              className="rounded-app border-[1.5px] border-line bg-white px-[18px] py-3.5 text-left transition-colors hover:border-brand"
            >
              <div className="text-[15px] font-bold text-ink">{r.name}</div>
              <div className="mt-0.5 text-[12.5px] text-inkmuted">
                {r.otherNames.length > 0
                  ? `Convite com ${formatNameList(r.otherNames)}`
                  : "Convite individual"}
              </div>
            </button>
          ))}
        </div>
      )}
      {effectiveResults && effectiveResults.length === 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-inkmuted">
          Não achamos nenhum convite com esse nome. Confira a grafia ou fale com quem te convidou.
        </p>
      )}
    </div>
  );
}
