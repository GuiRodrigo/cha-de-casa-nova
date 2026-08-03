import { stopGuestPreview } from "@/app/admin/actions";
import { isPreviewActive } from "@/lib/preview";
import { getSessionInviteId } from "@/lib/session";
import { PreviewNav } from "./preview-nav";

export async function PreviewBanner() {
  // mesma condição do requireInvite: sessão de convite real tem prioridade e desliga o preview
  if ((await getSessionInviteId()) || !(await isPreviewActive())) return null;
  return (
    <div className="sticky top-0 z-30 bg-ink">
      <div className="flex items-center justify-center gap-3 px-4 pt-2">
        <span className="font-label text-[11px] font-bold uppercase tracking-[0.14em] text-white/90">
          Modo de visualização — nada será salvo
        </span>
        <form action={stopGuestPreview}>
          <button
            type="submit"
            className="whitespace-nowrap rounded-full bg-white/15 px-3 py-1 font-label text-[11px] font-bold text-white"
          >
            Voltar ao admin
          </button>
        </form>
      </div>
      <PreviewNav />
    </div>
  );
}
