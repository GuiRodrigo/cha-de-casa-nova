"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SCREENS = [
  { href: "/", label: "Entrada" },
  { href: "/convite", label: "Convite" },
  { href: "/presenca", label: "Presença" },
  { href: "/presentes", label: "Presentes" },
  { href: "/confirmacao", label: "Confirmação" },
  { href: "/convite-nao-encontrado", label: "Link inválido" },
];

export function PreviewNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Telas do site" className="flex gap-1.5 overflow-x-auto px-4 pb-2 pt-1.5">
      {SCREENS.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          className={`whitespace-nowrap rounded-full px-3 py-1 font-label text-[11px] font-bold transition-colors ${
            pathname === s.href ? "bg-white text-ink" : "bg-white/15 text-white"
          }`}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
