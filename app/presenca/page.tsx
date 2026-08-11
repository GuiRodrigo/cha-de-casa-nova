import Link from "next/link";
import { AttendanceList, type Member } from "@/components/guest/attendance-list";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getSelectedGifts, requireInvite } from "@/lib/guest-data";

export default async function PresencaPage() {
  const { invite, members, isPreview } = await requireInvite();
  const list: Member[] = members.map((g) => ({
    id: g.id,
    name: g.name,
    confirmed: Boolean(g.confirmed_at),
  }));
  const giftCount = isPreview ? 0 : (await getSelectedGifts(invite.id)).length;

  return (
    <main className="shell flex flex-1 flex-col px-6 pb-7 pt-14">
      <PreviewBanner />
      <Link href="/convite" className="btn-back">← Voltar</Link>
      <h1 className="mt-5 font-display text-[29px] font-semibold leading-[1.12] text-ink">
        Quem vai
        <br />
        comparecer?
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-inkmuted">
        Este convite inclui as pessoas abaixo. Marque quem vai poder ir.
      </p>
      <AttendanceList members={list} giftCount={giftCount} />
    </main>
  );
}
