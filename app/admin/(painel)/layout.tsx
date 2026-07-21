import { TabBar } from "@/components/admin/tab-bar";
import { adminLogout, startGuestPreview } from "@/app/admin/actions";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="shell flex items-center justify-between px-5 py-3.5 md:max-w-2xl">
          <div className="label-upper">Admin · Chá de casa nova</div>
          <div className="flex items-center gap-6">
            <TabBar variant="top" />
            <form action={startGuestPreview}>
              <button type="submit" className="text-sm font-bold text-brand">Ver site</button>
            </form>
            <form action={adminLogout}>
              <button type="submit" className="text-sm font-bold text-inkmuted">Sair</button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col pb-2">{children}</div>
      <TabBar />
    </div>
  );
}
