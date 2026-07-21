import { TabBar } from "@/components/admin/tab-bar";
import { adminLogout } from "@/app/admin/actions";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
        <div className="label-upper">Admin · Chá de casa nova</div>
        <form action={adminLogout}>
          <button type="submit" className="text-sm font-bold text-inkmuted">Sair</button>
        </form>
      </header>
      <div className="flex flex-1 flex-col pb-2">{children}</div>
      <TabBar />
    </div>
  );
}
