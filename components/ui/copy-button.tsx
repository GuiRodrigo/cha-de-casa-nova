"use client";

import { useState } from "react";

export function CopyButton({
  value,
  label = "Copiar",
  copiedLabel = "Copiado ✓",
  promptLabel = "Copie:",
  ariaLabel,
  className = "",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  promptLabel?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [copiado, setCopiado] = useState(false);
  // Quem usa leitor de tela precisa saber o que está copiando e que copiou.
  const nomeAcessivel = ariaLabel && (copiado ? copiedLabel : ariaLabel);

  return (
    <button
      type="button"
      aria-label={nomeAcessivel || undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        } catch {
          // Sem clipboard (contexto inseguro ou permissão negada): o valor
          // continua visível na tela para cópia manual.
          window.prompt(promptLabel, value);
        }
      }}
      className={className}
    >
      {copiado ? copiedLabel : label}
    </button>
  );
}
