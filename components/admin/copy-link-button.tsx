"use client";

import { useState } from "react";

export function CopyLinkButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/c/${slug}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard indisponível (http antigo) — sem feedback
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-app border border-line px-3 py-1.5 font-label text-[10.5px] font-bold uppercase tracking-[0.08em] text-brand"
    >
      {copied ? "Copiado!" : "Copiar link"}
    </button>
  );
}
