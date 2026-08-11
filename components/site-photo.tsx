import { pickPhotoSources } from "@/lib/site-photos";

/**
 * Troca a imagem em 768px — o mesmo ponto do `md:` do Tailwind, para que a
 * troca de foto e a de layout aconteçam juntas.
 *
 * O <picture> usa `display: contents` para sumir do layout: assim a className
 * recebida vale para o <img> contra o container real, e o componente pode
 * substituir um <img> existente sem mexer no CSS ao redor.
 */
export function SitePhoto({
  mobileUrl,
  desktopUrl,
  className,
}: {
  mobileUrl: string | null;
  desktopUrl: string | null;
  className?: string;
}) {
  const { mobile, desktop } = pickPhotoSources(mobileUrl, desktopUrl);
  if (!mobile || !desktop) return null;
  return (
    <picture className="contents">
      <source media="(min-width: 768px)" srcSet={desktop} />
      {/* Sem eslint-disable aqui de propósito: a regra @next/next/no-img-element
          não dispara para <img> dentro de <picture>, e o disable viraria um
          comentário morto que o próprio lint acusa. */}
      <img src={mobile} alt="" className={className} />
    </picture>
  );
}
