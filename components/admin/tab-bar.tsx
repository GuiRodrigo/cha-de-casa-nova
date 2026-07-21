"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/resumo", label: "Resumo" },
  { href: "/admin/convidados", label: "Convidados" },
  { href: "/admin/presentes", label: "Presentes" },
  { href: "/admin/evento", label: "Evento" },
];

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="sticky bottom-0 z-20 mt-auto grid grid-cols-4 border-t border-line bg-white">
      {TABS.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`py-3.5 text-center font-label text-[11px] font-bold uppercase tracking-[0.08em] ${
              active ? "text-brand" : "text-inkmuted"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
