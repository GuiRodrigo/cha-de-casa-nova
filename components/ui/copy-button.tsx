"use client";

import { useState } from "react";

export function CopyButton({
  value,
  label = "Copiar",
  copiedLabel = "Copiado ✓",
  className = "",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}) {
  const [copiado, setCopiado] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        } catch {
          // Sem clipboard (contexto inseguro ou permissão negada): a chave
          // continua visível na tela para cópia manual.
          window.prompt("Copie a chave:", value);
        }
      }}
      className={className}
    >
      {copiado ? copiedLabel : label}
    </button>
  );
}
