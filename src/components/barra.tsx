export function Barra({ pct, alta = 8 }: { pct: number; alta?: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-[5px] border border-borda bg-cinza" style={{ height: alta }}>
      <div className="bg-verde" style={{ height: alta, width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}
