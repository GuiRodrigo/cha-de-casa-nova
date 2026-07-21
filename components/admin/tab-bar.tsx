"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/resumo", label: "Resumo" },
  { href: "/admin/convidados", label: "Convidados" },
  { href: "/admin/presentes", label: "Presentes" },
  { href: "/admin/evento", label: "Evento" },
];

export function TabBar({ variant = "bottom" }: { variant?: "bottom" | "top" }) {
  const pathname = usePathname();
  const cls = (active: boolean) =>
    `font-label text-[11px] font-bold uppercase tracking-[0.08em] ${active ? "text-brand" : "text-inkmuted"}`;

  if (variant === "top") {
    return (
      <nav className="hidden items-center gap-6 md:flex">
        {TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} className={cls(pathname.startsWith(tab.href))}>
            {tab.label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav className="sticky bottom-0 z-20 mt-auto grid grid-cols-4 border-t border-line bg-white md:hidden">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`py-3.5 text-center ${cls(pathname.startsWith(tab.href))}`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
