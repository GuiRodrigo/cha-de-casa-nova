import { PreviewBanner } from "@/components/guest/preview-banner";

export default function ConviteNaoEncontradoPage() {
  return (
    <>
    <PreviewBanner />
    <main className="shell flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">
      <h1 className="font-display text-[28px] font-semibold leading-[1.15] text-ink">
        Convite não encontrado
      </h1>
      <p className="mt-3 max-w-[300px] text-sm leading-relaxed text-inkmuted">
        Esse link não corresponde a nenhum convite. Confira se ele foi copiado
        por inteiro ou peça o link de novo para quem te convidou.
      </p>
    </main>
    </>
  );
}
