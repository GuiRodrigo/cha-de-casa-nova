"use client";

import Link from "next/link";
import { useState } from "react";
import { normalizeName } from "@/lib/format";
import { CopyLinkButton } from "./copy-link-button";

export type ConviteEntry = {
  id: string;
  name: string;
  slug: string;
  guests: { id: string; name: string; state: "confirmed" | "declined" | "pending" }[];
};

const BADGE = {
  confirmed: { label: "Confirmado", cls: "text-brand" },
  declined: { label: "Recusou", cls: "text-red-600" },
  pending: { label: "Sem resposta", cls: "text-inkmuted" },
} as const;

export function ConviteList({ convites }: { convites: ConviteEntry[] }) {
  const [query, setQuery] = useState("");
  const q = normalizeName(query);
  const filtered = convites.filter(
    (c) => !q || normalizeName(c.name).includes(q) || c.guests.some((g) => normalizeName(g.name).includes(q))
  );

  return (
    <div className="flex flex-col gap-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar convite ou convidado…"
        aria-label="Buscar"
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      {filtered.map((c) => (
        <Link key={c.id} href={`/admin/convidados/${c.id}`} className="block rounded-app border border-line">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="label-upper">{c.name}</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-inkmuted">
                {c.guests.length} {c.guests.length === 1 ? "convidado" : "convidados"}
              </span>
              <CopyLinkButton slug={c.slug} />
            </div>
          </div>
          <ul>
            {c.guests.map((g) => (
              <li key={g.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
                <span className="block text-sm font-bold text-ink">{g.name}</span>
                <span className={`font-label text-[10.5px] font-bold uppercase tracking-[0.08em] ${BADGE[g.state].cls}`}>
                  {BADGE[g.state].label}
                </span>
              </li>
            ))}
          </ul>
        </Link>
      ))}
      {filtered.length === 0 && <p className="text-sm text-inkmuted">Nada encontrado.</p>}
    </div>
  );
}
