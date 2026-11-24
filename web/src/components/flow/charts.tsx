import { cn } from "@/lib/cn";

// Small HTML charts. Each bar shows its value on hover or keyboard focus, and every chart has a table.
// Two series: tangerine and blue (checked for colour-blind separation). Ordered ratings: one tangerine ramp.

const Tip = ({ children }: { children: React.ReactNode }) => (
  <span role="tooltip" className="pointer-events-none absolute hidden bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-sm bg-label px-2.5 py-1.5 text-[12.5px] leading-[17px] text-white shadow-2 group-hover:block group-focus-visible:block">{children}</span>
);

export function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-4 text-[13.5px]">
      <summary className="cursor-pointer text-label-2">Show as a table</summary>
      <div className="mt-2 relative overflow-x-auto"><table className="w-full"><thead><tr className="border-b border-separator text-left text-label-2">{head.map((h, i) => <th key={h} className={cn("py-1.5 font-medium", i > 0 && "text-right")}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-b border-separator last:border-b-0">{r.map((v, j) => <td key={j} className={cn("py-1.5", j > 0 && "text-right tabular-nums")}>{v}</td>)}</tr>)}</tbody></table></div>
    </details>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-label-2">{items.map(([l, color]) => <li key={l} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />{l}</li>)}</ul>;
}

/** One measure across categories. */
export function Bars({ rows, unit = "", head }: { rows: { label: string; value: number; note?: string }[]; unit?: string; head: [string, string] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} tabIndex={0} className="group relative grid grid-cols-[124px_1fr] items-center gap-3 rounded-sm py-0.5 outline-none hover:bg-surface-2 focus-visible:bg-surface-2 sm:grid-cols-[150px_1fr]">
            <span className="truncate text-[13.5px] text-label-2" title={r.label}>{r.label}</span>
            <span className="relative flex h-6 items-center gap-2"><span className="h-4 rounded-r-[4px] bg-accent" style={{ width: `${(r.value / max) * 86}%`, minWidth: r.value ? 3 : 0 }} /><span className="text-[13px] font-medium">{r.value}{unit}</span><Tip>{r.label}: {r.value}{unit}{r.note ? ` · ${r.note}` : ""}</Tip></span>
          </li>
        ))}
      </ul>
      <TableView head={head} rows={rows.map((r) => [r.label, r.value])} />
    </>
  );
}

const A = "#c2550a", B = "#2f7fc1";
/** Two measures over weeks, side by side on one axis. */
export function Columns({ rows, series }: { rows: { label: string; a: number; b: number }[]; series: [string, string] }) {
  const top = Math.max(2, ...rows.flatMap((r) => [r.a, r.b]));
  const max = Math.ceil(top / 2) * 2;
  const ticks = [max, max / 2, 0];
  return (
    <>
      <Legend items={[[series[0], A], [series[1], B]]} />
      <div className="grid grid-cols-[24px_1fr] gap-2">
        <div className="relative h-44">{ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2 text-[12px] tabular-nums text-label-2" style={{ top: `${(1 - t / max) * 100}%` }}>{t}</span>)}</div>
        <div className="relative h-44">
          {ticks.map((t) => <span key={t} aria-hidden className="absolute inset-x-0 h-px bg-separator" style={{ top: `${(1 - t / max) * 100}%` }} />)}
          <ol className="relative flex h-full">
            {rows.map((r) => (
              <li key={r.label} tabIndex={0} className="group relative flex flex-1 items-end justify-center gap-0.5 outline-none hover:bg-fill-1/60 focus-visible:bg-fill-1/60">
                <span className="w-full max-w-3 rounded-t-[4px]" style={{ height: `${(r.a / max) * 100}%`, background: A }} /><span className="w-full max-w-3 rounded-t-[4px]" style={{ height: `${(r.b / max) * 100}%`, background: B }} />
                <Tip>Week of {r.label}<br />{series[0]}: {r.a}<br />{series[1]}: {r.b}</Tip>
              </li>
            ))}
          </ol>
        </div>
        <span />
        <ol className="flex" aria-hidden>{rows.map((r, i) => <li key={r.label} className="relative h-4 flex-1 text-[11px] text-label-2">{i % 3 === 0 ? <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{r.label}</span> : null}</li>)}</ol>
      </div>
      <TableView head={["Week of", ...series]} rows={rows.map((r) => [r.label, r.a, r.b])} />
    </>
  );
}

const ramp: Record<string, string> = { I: "#ff9342", S: "#c2550a", O: "#6f3211" };
const rampNames: Record<string, string> = { I: "Not substantiated", S: "Satisfactory", O: "Outstanding" };
/** How ratings split, per criterion: each row is 100%. */
export function RatingSplit({ rows }: { rows: { label: string; I: number; S: number; O: number }[] }) {
  return (
    <>
      <Legend items={(["I", "S", "O"] as const).map((v) => [`${v}: ${rampNames[v]}`, ramp[v]])} />
      <ul className="space-y-1">
        {rows.map((r) => { const total = r.I + r.S + r.O; return (
          <li key={r.label} className="grid items-center gap-x-3 gap-y-1 py-1 sm:grid-cols-[210px_1fr]">
            <span className="truncate text-[13.5px] text-label-2" title={r.label}>{r.label}</span>
            <span className="flex h-4 gap-0.5">{(["I", "S", "O"] as const).map((v) => r[v] ? <span key={v} tabIndex={0} className="group relative h-full rounded-[3px] outline-none" style={{ width: `${(r[v] / Math.max(1, total)) * 100}%`, background: ramp[v] }}><Tip>{r.label} · {rampNames[v]}: {r[v]} of {total}</Tip></span> : null)}</span>
          </li>
        ); })}
      </ul>
      <TableView head={["", "I", "S", "O"]} rows={rows.map((r) => [r.label, r.I, r.S, r.O])} />
    </>
  );
}

export function Tiles({ items }: { items: { label: string; value: string; unit?: string; hint: string }[] }) {
  return <section aria-label="Headline numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">{items.map((t) => <div key={t.label} className="card p-5"><p className="text-[13px] font-medium text-label-2">{t.label}</p><p className="mt-2 text-[30px] font-semibold leading-[36px] tracking-[-0.03em]">{t.value}{t.unit ? <span className="ml-1.5 text-[16px] font-medium text-label-2">{t.unit}</span> : null}</p><p className="mt-1 text-[13px] leading-[18px] text-label-2">{t.hint}</p></div>)}</section>;
}
