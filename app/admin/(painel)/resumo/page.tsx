import { StateLists, type StateSection } from "@/components/admin/state-lists";
import { getDashboard, requireAdmin } from "@/lib/admin-data";

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

export default async function ResumoPage() {
  await requireAdmin();
  const data = await getDashboard();

  const sections: StateSection[] = [
    {
      key: "confirmed", title: "Confirmados", count: data.counts.confirmed,
      entries: data.byState.confirmed.map((g) => ({
        id: g.id, name: g.name, detail: g.confirmed_at ? shortDate(g.confirmed_at) : null,
      })),
    },
    {
      key: "declined", title: "Recusaram", count: data.counts.declined,
      entries: data.byState.declined.map((g) => ({ id: g.id, name: g.name, detail: null })),
    },
    {
      key: "pending", title: "Sem resposta", count: data.counts.pending,
      entries: data.byState.pending.map((g) => ({ id: g.id, name: g.name, detail: null })),
    },
  ];

  const withChoices = data.gifts.filter((g) => g.choosers.length > 0);
  const withoutChoices = data.gifts.filter((g) => g.choosers.length === 0);

  return (
    <main className="shell flex flex-col gap-6 px-5 py-6">
      <div className="grid grid-cols-3 gap-2">
        {sections.map((s) => (
          <div key={s.key} className="rounded-app border border-line p-3 text-center">
            <div className="font-display text-2xl font-semibold text-ink">{s.count}</div>
            <div className="mt-0.5 font-label text-[10px] font-bold uppercase tracking-[0.08em] text-inkmuted">
              {s.title}
            </div>
          </div>
        ))}
      </div>

      <StateLists sections={sections} />

      <section>
        <h2 className="label-upper pb-2">Presentes escolhidos</h2>
        <div className="flex flex-col gap-2">
          {withChoices.length === 0 && (
            <p className="text-sm text-inkmuted">Nenhum presente escolhido ainda.</p>
          )}
          {withChoices.map((g) => (
            <div key={g.id} className="rounded-app border border-line p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-ink">{g.name}</span>
                <span className={`font-label text-xs font-bold ${g.taken > g.totalLimit ? "text-red-600" : "text-inkmuted"}`}>
                  {g.taken} de {g.totalLimit} vagas{g.taken > g.totalLimit ? " · acima do limite" : ""}
                </span>
              </div>
              <ul className="mt-2">
                {g.choosers.map((c, i) => (
                  <li key={i} className="py-0.5 text-sm text-inkmuted">
                    {c.name}
                    {c.quantity > 1 ? ` ×${c.quantity}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {withoutChoices.length > 0 && (
            <p className="text-[13px] text-inkmuted">
              Sem escolhas ainda: {withoutChoices.map((g) => g.name).join(", ")}
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="label-upper pb-2">Atividade recente</h2>
        {data.activity.length === 0 ? (
          <p className="text-sm text-inkmuted">Nada por aqui ainda.</p>
        ) : (
          <ul className="flex flex-col">
            {data.activity.map((e, i) => (
              <li key={i} className="flex justify-between border-b border-line py-2 text-sm last:border-0">
                <span className="text-ink">{e.text}</span>
                <span className="shrink-0 pl-3 text-inkmuted">{shortDate(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
