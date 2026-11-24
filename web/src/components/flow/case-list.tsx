"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { dueLabel, stageMeta, stageOrder, type CaseStage } from "@/lib/format";

export type Row = { reference: string; student: string; advisor: string | null; program: string; pathway: string; stage: CaseStage; dueOn: string | null; days: number; href?: string; note?: string };

const closedStage = (s: CaseStage) => s === "closed";

/** A searchable list of cases, filtered by stage and advisor. */
export function CaseList({ rows, today, showAdvisor = true }: { rows: Row[]; today: string; showAdvisor?: boolean }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<CaseStage | "open" | "late">("open");
  const [advisor, setAdvisor] = useState("all");
  const [sort, setSort] = useState("recent");
  const advisors = useMemo(() => [...new Set(rows.map((r) => r.advisor).filter((a): a is string => Boolean(a)))].sort(), [rows]);
  const late = (r: Row) => !closedStage(r.stage) && ((r.dueOn && r.dueOn < today && ["portfolio", "feedback"].includes(r.stage)) || r.days >= 14);
  const shown = rows
    .filter((r) => (stage === "open" ? !closedStage(r.stage) : stage === "late" ? late(r) : r.stage === stage))
    .filter((r) => advisor === "all" || r.advisor === advisor)
    .filter((r) => { const q = query.trim().toLowerCase(); return !q || `${r.student} ${r.reference} ${r.program}`.toLowerCase().includes(q); })
    .sort((a, b) => (sort === "waiting" ? b.days - a.days : sort === "name" ? a.student.localeCompare(b.student) : sort === "stage" ? stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage) : a.days - b.days));
  const count = (s: CaseStage) => rows.filter((r) => r.stage === s).length;
  const chip = (on: boolean) => cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors", on ? "bg-label text-white" : "bg-surface shadow-1 hover:bg-fill-1");
  const select = "h-10 rounded-full bg-surface px-3.5 text-[13.5px] font-medium shadow-[inset_0_0_0_1px_var(--separator-strong)] outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)]";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Search by student or case number</span>
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-label-2" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by student or case number" className="h-10 w-full rounded-full bg-surface pl-10 pr-4 text-[14px] shadow-[inset_0_0_0_1px_var(--separator-strong)] outline-none placeholder:text-label-2 focus:shadow-[inset_0_0_0_1.5px_var(--accent)]" />
        </label>
        {showAdvisor && advisors.length > 1 ? <select aria-label="Advisor" value={advisor} onChange={(e) => setAdvisor(e.target.value)} className={select}><option value="all">Every advisor</option>{advisors.map((a) => <option key={a}>{a}</option>)}</select> : null}
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className={select}><option value="recent">Latest activity</option><option value="waiting">Waiting longest</option><option value="stage">By stage</option><option value="name">By name</option></select>
      </div>
      <div className="-mx-4 flex gap-1.5 relative overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Stage">
        <button type="button" aria-pressed={stage === "open"} onClick={() => setStage("open")} className={chip(stage === "open")}>All open <span className="tabular-nums opacity-70">{rows.filter((r) => !closedStage(r.stage)).length}</span></button>
        <button type="button" aria-pressed={stage === "late"} onClick={() => setStage("late")} className={chip(stage === "late")}>Needs a look <span className="tabular-nums opacity-70">{rows.filter(late).length}</span></button>
        {stageOrder.filter((s) => count(s)).map((s) => <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} className={chip(stage === s)}>{stageMeta[s].label} <span className="tabular-nums opacity-70">{count(s)}</span></button>)}
      </div>
      <div className="card overflow-hidden">
        {shown.length ? (
          <ul>{shown.map((r) => {
            const inner = (<>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{r.student}</span>
                <span className="block truncate text-[13px] text-label-2">{r.reference} · {r.program} · {r.pathway === "course" ? "Course-based" : "Competency-based"}{showAdvisor ? ` · ${r.advisor ?? "No advisor yet"}` : ""}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1"><Badge tone={stageMeta[r.stage].tone}>{stageMeta[r.stage].label}</Badge><span className="text-[12px] text-label-2">{r.note ?? (closedStage(r.stage) ? "" : r.dueOn && ["portfolio", "feedback"].includes(r.stage) ? dueLabel(r.dueOn, today) : r.days ? `${r.days} day${r.days === 1 ? "" : "s"} since activity` : "Active today")}</span></span>
            </>);
            const cls = "flex items-center gap-3 px-5 py-3";
            return <li key={r.reference} className="border-b border-separator last:border-b-0">{r.href ? <Link href={r.href} className={cn(cls, "transition-colors hover:bg-surface-2")}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
          })}</ul>
        ) : <p className="px-6 py-10 text-center text-[14.5px] text-label-2">No cases match.</p>}
      </div>
    </div>
  );
}
