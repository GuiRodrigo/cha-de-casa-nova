"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteGroup, saveGroup } from "@/app/admin/actions";
import { formatPhoneMask, normalizeName } from "@/lib/format";
import { ConfirmSubmit } from "./confirm-submit";

export type GuestEntry = { id: string; name: string; phone: string; state: "confirmed" | "declined" | "pending" };
export type GroupEntry = { id: string | null; name: string; guests: GuestEntry[] };

const BADGE = {
  confirmed: { label: "Confirmado", cls: "text-brand" },
  declined: { label: "Recusou", cls: "text-red-600" },
  pending: { label: "Sem resposta", cls: "text-inkmuted" },
} as const;

export function GuestList({ groups }: { groups: GroupEntry[] }) {
  const [query, setQuery] = useState("");
  const q = normalizeName(query);
  const filtered = groups
    .map((g) => ({ ...g, guests: g.guests.filter((gu) => !q || normalizeName(gu.name).includes(q)) }))
    .filter((g) => g.guests.length > 0 || !q);

  return (
    <div className="flex flex-col gap-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar por nome…"
        aria-label="Buscar convidado"
        className="w-full rounded-app border-[1.5px] border-line bg-white px-4 py-3 text-[15px] text-ink outline-none focus:border-brand"
      />
      {filtered.map((group) => (
        <section key={group.id ?? "none"} className="rounded-app border border-line">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="label-upper">{group.name}</span>
            {group.id && (
              <div className="flex items-center gap-3">
                <form
                  action={saveGroup}
                  onSubmit={(e) => {
                    const name = window.prompt("Novo nome do grupo:", group.name);
                    if (!name) e.preventDefault();
                    else (e.currentTarget.elements.namedItem("name") as HTMLInputElement).value = name;
                  }}
                >
                  <input type="hidden" name="id" value={group.id} />
                  <input type="hidden" name="name" defaultValue={group.name} />
                  <button type="submit" className="text-xs font-bold text-inkmuted">Renomear</button>
                </form>
                <form action={deleteGroup}>
                  <input type="hidden" name="id" value={group.id} />
                  <ConfirmSubmit
                    message="Excluir o grupo? Os convidados dele ficam sem grupo."
                    label="Excluir"
                    className="text-xs font-bold text-red-600"
                  />
                </form>
              </div>
            )}
          </div>
          <ul>
            {group.guests.map((gu) => (
              <li key={gu.id} className="border-b border-line last:border-0">
                <Link href={`/admin/convidados/${gu.id}`} className="flex items-center justify-between px-4 py-3">
                  <span>
                    <span className="block text-sm font-bold text-ink">{gu.name}</span>
                    <span className="block text-[13px] text-inkmuted">{formatPhoneMask(gu.phone)}</span>
                  </span>
                  <span className={`font-label text-[10.5px] font-bold uppercase tracking-[0.08em] ${BADGE[gu.state].cls}`}>
                    {BADGE[gu.state].label}
                  </span>
                </Link>
              </li>
            ))}
            {group.guests.length === 0 && (
              <li className="px-4 py-3 text-sm text-inkmuted">Grupo vazio.</li>
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
