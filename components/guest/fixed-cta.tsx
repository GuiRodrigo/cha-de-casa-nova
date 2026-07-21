export function FixedCta({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto bg-gradient-to-t from-white via-white/95 to-transparent px-5 pb-6 pt-5">
      <div className="shell">{children}</div>
    </div>
  );
}
