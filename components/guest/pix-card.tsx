import Link from "next/link";
import { CopyButton } from "@/components/ui/copy-button";
import type { SettingsRow } from "@/lib/guest-data";
import { siteText } from "@/lib/guest-data";
import { buildPixPayload } from "@/lib/pix";
import { renderPixQrSvg } from "@/lib/pix-qr";

const ROTULO_CHAVE: Record<string, string> = {
  cpf: "Chave (CPF)",
  cnpj: "Chave (CNPJ)",
  celular: "Chave (celular)",
  email: "Chave (e-mail)",
  aleatoria: "Chave aleatória",
};

const MENSAGEM_PADRAO =
  "Se preferir, você pode presentear com o valor que quiser via Pix. Qualquer quantia ajuda a montar a casa.";

export async function PixCard({
  settings,
  variant = "completo",
}: {
  settings: SettingsRow | null;
  variant?: "completo" | "resumido";
}) {
  const chave = settings?.pix_key?.trim();
  if (!settings || !chave) return null;

  const mensagem = siteText(settings, "pix_message") ?? MENSAGEM_PADRAO;
  const rotulo = ROTULO_CHAVE[settings.pix_key_type ?? ""] ?? "Chave Pix";

  if (variant === "resumido") {
    return (
      <section className="mt-6 rounded-app border-[1.5px] border-brandsoft bg-softbg/50 p-4">
        <h3 className="font-display text-[16px] font-semibold text-ink">Prefere ajudar com um valor?</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">{mensagem}</p>
        <Link href="/presentes" className="mt-2 inline-block font-label text-[11px] font-extrabold text-brand">
          Ver a chave Pix →
        </Link>
      </section>
    );
  }

  const payload = buildPixPayload({
    key: chave,
    name: settings.pix_owner_name ?? "",
    city: settings.pix_city ?? "",
  });
  // Sem nome ou cidade não há BR Code válido: o card degrada para só a chave.
  const qrSvg = payload ? await renderPixQrSvg(payload) : null;

  return (
    <section className="mt-4 rounded-app border-[1.5px] border-brandsoft bg-softbg/50 p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-[16px] font-semibold text-ink">Prefere ajudar com um valor?</h2>
        <span className="rounded-full bg-brand px-2 py-0.5 font-label text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-white">
          Pix
        </span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-inkmuted">{mensagem}</p>

      <div className="mt-3 flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-line bg-white px-3 py-2.5">
        <div className="min-w-0">
          <span className="label-upper">{rotulo}</span>
          <span className="mt-0.5 block truncate text-[13px] font-bold text-ink">{chave}</span>
        </div>
        <CopyButton
          value={chave}
          ariaLabel="Copiar a chave Pix"
          promptLabel="Copie a chave Pix:"
          className="ml-auto shrink-0 rounded-[8px] bg-brand px-3 py-2 font-label text-[10.5px] font-extrabold text-white"
        />
      </div>

      {payload && qrSvg && (
        <div className="mt-3 flex items-center gap-3">
          <div
            role="img"
            aria-label="QR Code do Pix"
            // Abaixo de ~110px cada módulo do QR fica menor que 0,4 mm em tela e
            // a câmera do celular não consegue focar. Não diminua.
            className="h-[110px] w-[110px] shrink-0 overflow-hidden rounded-[9px] border border-line bg-white p-1 [&>svg]:h-full [&>svg]:w-full md:h-[150px] md:w-[150px]"
            // SVG gerado no servidor pela biblioteca `qrcode` a partir do BR Code
            // montado com os dados do próprio admin — não há entrada de terceiros.
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div>
            <p className="text-[11.5px] leading-relaxed text-inkmuted">
              Ou escaneie o código com o app do seu banco, na opção Pix por QR Code.
            </p>
            <CopyButton
              value={payload}
              label="Copiar código Pix"
              copiedLabel="Código copiado ✓"
              // O nome acessível precisa começar pelo texto visível
              // ("Copiar código Pix") para o comando de voz funcionar.
              ariaLabel="Copiar código Pix copia e cola"
              promptLabel="Copie o código Pix:"
              className="mt-1 font-label text-[11px] font-extrabold text-brand"
            />
          </div>
        </div>
      )}

      {settings.pix_owner_name && (
        <p className="mt-2.5 text-[11px] text-inkmuted">
          Recebedor: {settings.pix_owner_name}
          {settings.pix_city ? ` · ${settings.pix_city}` : ""}
        </p>
      )}
    </section>
  );
}
