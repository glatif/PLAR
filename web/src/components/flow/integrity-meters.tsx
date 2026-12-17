"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";
import { SIGNALS, type SignalKey } from "@/lib/interview-lab/signals";
import { cn } from "@/lib/cn";

// The integrity meters, shared by the interview lab and the assessors' review of a student's AI interview: five
// half-moon meters (0 nothing seen, 5 clear signs), each with its reason and the moments behind it, which play the
// recording beside them. Always for a person to check, never a finding.

const tone: Record<string, string> = { "None seen": "bg-success-subtle text-success", "Worth a look": "bg-warning-subtle text-warning", "Strong signs": "bg-danger-subtle text-danger" };
const Pill = ({ v }: { v: string }) => <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12.5px] font-semibold", tone[v] ?? "bg-fill-1 text-label")}>{v}</span>;

/** A half-moon meter, 0 to 5: green when nothing's seen, through amber, to red. */
export function Meter({ score, observed, label }: { score: number; observed: boolean; label: string }) {
  const s = Math.max(0, Math.min(5, Math.round(score)));
  const tone = !observed ? "text-label-3" : s <= 1 ? "text-success" : s === 2 ? "text-warning" : s === 3 ? "text-tangerine-600" : "text-danger";
  const arc = "M 12 60 A 48 48 0 0 1 108 60";
  const len = Math.PI * 48;
  // The needle: from the left end (0) round to the right end (5).
  const a = Math.PI * (1 - (observed ? s : 0) / 5), nx = 60 + 36 * Math.cos(a), ny = 60 - 36 * Math.sin(a);
  return (
    <svg viewBox="0 0 120 72" className="w-[132px] max-w-full" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={observed ? s : undefined} aria-valuetext={observed ? `${s} out of 5` : "Can't tell"}>
      <path d={arc} fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" className="text-fill-2" />
      {observed && s > 0 ? <path d={arc} fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" strokeDasharray={`${(len * s) / 5} ${len}`} className={cn(tone, "transition-[stroke-dasharray] duration-700")} /> : null}
      {observed ? <line x1={60} y1={60} x2={nx} y2={ny} stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="text-label" /> : null}
      <circle cx={60} cy={60} r={4} fill="currentColor" className={observed ? "text-label" : "text-label-3"} />
      <text x={12} y={71} fontSize={8} textAnchor="middle" fill="currentColor" className="text-label-2">0</text>
      <text x={108} y={71} fontSize={8} textAnchor="middle" fill="currentColor" className="text-label-2">5</text>
    </svg>
  );
}

/** Jumps the recording next to this feedback to a time like "1:23". */
export function seek(e: React.MouseEvent, at: string) {
  const [m, sec] = at.split(":").map(Number);
  const v = (e.currentTarget.closest("[data-interview]") ?? document).querySelector("video[controls]") as HTMLVideoElement | null;
  if (!v || !Number.isFinite(m)) return;
  v.currentTime = m * 60 + (sec || 0);
  v.scrollIntoView({ behavior: "smooth", block: "center" });
  void v.play().catch(() => {});
}

export type Signal = { score: number; observed: boolean; reason: string; moments: { at: string; what: string }[] };

/** The five integrity aspects, each a meter with its reason, and the moments behind it in a drop-down. */
export function Signals({ signals, flag }: { signals?: Partial<Record<SignalKey, Signal>>; flag?: string }) {
  return (
    <div className="space-y-3 border-t border-separator pt-4" aria-label="Integrity signals" role="group">
      <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold"><ShieldCheck className="size-4 text-accent-text" />Integrity signals {flag ? <Pill v={flag} /> : null}<span className="font-normal text-label-2">0 nothing seen · 5 clear signs · for a person to check, never a finding</span></h3>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SIGNALS.map((k) => {
          const g = signals?.[k.key];
          if (!g) return null;
          return (
            <li key={k.key} className="flex min-w-0 flex-col rounded-lg bg-fill-1 p-3.5">
              <div className="flex items-center gap-3">
                <Meter score={g.score} observed={g.observed} label={k.label} />
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold leading-[20px]">{k.label}</p>
                  <p className="font-mono text-[22px] font-semibold leading-[28px]">{g.observed ? <>{Math.round(g.score)}<span className="text-[14px] text-label-2">/5</span></> : <span className="text-[15px] font-sans font-medium text-label-2">Can&rsquo;t tell</span>}</p>
                </div>
              </div>
              <p className="mt-2 text-[14px] leading-[20px] text-label-2">{g.reason}</p>
              {g.moments.length ? (
                <details className="group mt-2">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[13.5px] font-medium text-accent-text"><ChevronDown className="size-4 transition-transform group-open:rotate-180" />Why, and when ({g.moments.length})</summary>
                  <ul className="mt-2 space-y-1.5">
                    {g.moments.map((m, i) => (
                      <li key={i} className="flex gap-2 text-[14px] leading-[20px]">
                        <button type="button" onClick={(e) => seek(e, m.at)} className="h-fit shrink-0 rounded bg-fill-2 px-1.5 font-mono text-[12.5px] hover:bg-accent-soft" title="Play the recording from here">{m.at}</button>
                        <span>{m.what}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : <p className="mt-2 text-[13px] text-label-3">No moments to show.</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

