"use client";

import { useState } from "react";

export type StateSection = {
  key: string;
  title: string;
  count: number;
  entries: { id: string; name: string; detail: string | null }[];
};

export function StateLists({ sections }: { sections: StateSection[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      {sections.map((s) => (
        <div key={s.key} className="rounded-app border border-line">
          <button
            type="button"
            onClick={() => setOpen((o) => (o === s.key ? null : s.key))}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
            aria-expanded={open === s.key}
          >
            <span className="text-sm font-bold text-ink">{s.title}</span>
            <span className="font-label text-xs font-bold text-inkmuted">{s.count}</span>
          </button>
          {open === s.key && (
            <ul className="border-t border-line px-4 py-2">
              {s.entries.length === 0 && <li className="py-1.5 text-sm text-inkmuted">Ninguém aqui ainda.</li>}
              {s.entries.map((e) => (
                <li key={e.id} className="flex justify-between py-1.5 text-sm">
                  <span className="text-ink">{e.name}</span>
                  {e.detail && <span className="text-inkmuted">{e.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
