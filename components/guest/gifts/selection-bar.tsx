"use client";

export function SelectionBar({ count, onConclude }: { count: number; onConclude: () => void }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto -mx-5 border-t border-line bg-white px-5 py-3">
      <div className="shell flex items-center gap-3">
        <div>
          <b className="block text-[12.5px] font-extrabold text-ink">
            {count === 0
              ? "Nenhum presente escolhido"
              : `${count} presente${count > 1 ? "s" : ""} escolhido${count > 1 ? "s" : ""}`}
          </b>
          <span className="text-[11px] text-inkmuted">Salvo automaticamente</span>
        </div>
        <button
          type="button"
          onClick={onConclude}
          className="ml-auto rounded-[11px] bg-brand px-4 py-2.5 font-label text-[12px] font-extrabold text-white"
        >
          Concluir
        </button>
      </div>
    </div>
  );
}
