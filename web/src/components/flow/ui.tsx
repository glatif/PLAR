import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { InboxFilled, InfoFilled, AlertFilled, CheckCircleFilled } from "@/components/ui/filled-icons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { stageMeta, stageOrder, type CaseStage } from "@/lib/format";

export function PageHeader({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-accent-text">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-[32px] font-semibold leading-[38px] tracking-[-0.025em] sm:text-[36px] sm:leading-[42px]">{title}</h1>
        {lead ? <p className="mt-2 max-w-2xl text-[16px] leading-[24px] text-label-2">{lead}</p> : null}
      </div>
      {children}
    </header>
  );
}

export function Panel({ title, aside, children, className, id, tone }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string; tone?: "accent" }) {
  return (
    <section id={id} className={cn("card scroll-mt-24 p-5 sm:p-6", tone === "accent" && "shadow-[inset_0_0_0_1.5px_var(--color-tangerine-200),var(--elev-1)]", className)}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">{title}</h2>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-[14px] bg-accent-soft text-accent-text">{icon ?? <InboxFilled className="size-6" />}</span>
      <p className="mt-3 text-[16px] font-semibold">{title}</p>
      {children ? <p className="mt-1 max-w-sm text-[14px] leading-[20px] text-label-2">{children}</p> : null}
    </div>
  );
}

const notes = {
  info: ["bg-accent-subtle text-accent-ink shadow-[inset_0_0_0_1px_var(--color-tangerine-200)]", <InfoFilled key="i" className="mt-0.5 size-4 shrink-0 text-accent-text" />],
  warning: ["bg-warning-subtle text-warning", <AlertFilled key="w" className="mt-0.5 size-4 shrink-0" />],
  success: ["bg-success-subtle text-success", <CheckCircleFilled key="s" className="mt-0.5 size-4 shrink-0" />],
} as const;
export function Note({ tone = "info", children }: { tone?: keyof typeof notes; children: ReactNode }) {
  return (
    <div role="note" className={cn("flex items-start gap-3 rounded-md px-4 py-3 text-[14.5px] leading-[21px]", notes[tone][0])}>
      {notes[tone][1]}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[13px] text-label-2">{k}</dt>
          <dd className="text-[15px] font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StageBadge({ stage }: { stage: CaseStage }) {
  return <Badge tone={stageMeta[stage].tone}>{stageMeta[stage].label}</Badge>;
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2 overflow-hidden rounded-full bg-fill-2">
      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Where a case is, in the thirteen stages. Scrolls sideways inside itself on a phone. */
export function StageTrack({ stage }: { stage: CaseStage }) {
  const at = stageOrder.indexOf(stage);
  return (
    <div className="-mx-1 relative overflow-x-auto px-1 pb-1">
      <ol className="flex min-w-[760px] gap-1" aria-label="Stage of this case">
        {stageOrder.map((s, i) => (
          <li key={s} aria-current={i === at ? "step" : undefined} className="flex-1">
            <span className={cn("block h-1.5 rounded-full", i < at ? "bg-accent/55" : i === at ? "bg-accent" : "bg-fill-2")} />
            <span className={cn("mt-1.5 block text-[11px] leading-[14px]", i === at ? "font-semibold text-accent-text" : "text-label-2")}>{stageMeta[s].label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RowLink({ href, title, detail, aside }: { href: string; title: ReactNode; detail?: ReactNode; aside?: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 border-b border-separator px-5 py-3.5 transition-colors last:border-b-0 hover:bg-surface-2 sm:px-6">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {detail ? <span className="block truncate text-[13px] text-label-2">{detail}</span> : null}
      </span>
      {aside}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-label-3" />
    </Link>
  );
}

export function Tabs({ tabs, active, base }: { tabs: { key: string; label: string; dot?: boolean }[]; active: string; base: string }) {
  return (
    <nav aria-label="Parts of this case" className="-mx-4 relative overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1.5">
        {tabs.map((t) => (
          <li key={t.key} className="shrink-0">
            <Link
              href={`${base}?tab=${t.key}`}
              aria-current={t.key === active ? "page" : undefined}
              className={cn("inline-flex h-9 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors", t.key === active ? "bg-label text-white" : "bg-surface text-label shadow-1 hover:bg-fill-1")}
            >
              {t.label}
              {t.dot ? <span aria-label="waiting on you" role="img" className="size-2 rounded-full bg-brand" /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Safe text: headings, lists, bold and paragraphs, with exact phrases highlighted. No HTML from the text.
// ---------------------------------------------------------------------------
type Mark = { m: string; n: number };
function inline(text: string, marks: Mark[], keyBase: string, numbered?: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  text.split(/\*\*(.+?)\*\*/g).forEach((part, i) => {
    let rest = part;
    const nodes: ReactNode[] = [];
    while (rest) {
      const hit = marks.map((k) => ({ ...k, at: rest.indexOf(k.m) })).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at)[0];
      if (!hit) { nodes.push(rest); break; }
      if (hit.at) nodes.push(rest.slice(0, hit.at));
      nodes.push(<mark key={`${keyBase}-${i}-${nodes.length}`} className="rounded-[3px] bg-tangerine-100 px-0.5 text-label">{hit.m}</mark>);
      if (numbered) nodes.push(<sup key={`${keyBase}-${i}-${nodes.length}`} aria-label={`comment ${hit.n}`} className="ml-0.5 inline-flex size-[18px] -translate-y-0.5 items-center justify-center rounded-full bg-accent font-sans text-[11px] font-semibold text-white">{hit.n}</sup>);
      rest = rest.slice(hit.at + hit.m.length);
    }
    out.push(i % 2 ? <strong key={`${keyBase}-${i}`}>{nodes}</strong> : <span key={`${keyBase}-${i}`}>{nodes}</span>);
  });
  return out;
}

/** `numbered`: each highlight gets the number of its comment (its place in `marks`, counting from 1). */
export function Prose({ text, marks = [], numbered }: { text: string; marks?: (string | null)[]; numbered?: boolean }) {
  const quotes = marks.map((m, i) => ({ m: m ?? "", n: i + 1 })).filter((k) => k.m.length > 3);
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-3 font-serif text-[16px] leading-[26px]">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        const h = lines[0].match(/^(#{1,3}) (.*)/);
        const body = h ? lines.slice(1) : lines;
        const list = body.length > 0 && body.every((l) => /^(- |\d+\. )/.test(l));
        return (
          <div key={i}>
            {h ? <p className="font-sans text-[15px] font-semibold">{h[2]}</p> : null}
            {list ? (
              <ul className="list-disc space-y-1 pl-5">{body.map((l, j) => <li key={j}>{inline(l.replace(/^(- |\d+\. )/, ""), quotes, `${i}-${j}`, numbered)}</li>)}</ul>
            ) : body.length ? (
              <p>{inline(body.join(" "), quotes, `${i}`, numbered)}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
