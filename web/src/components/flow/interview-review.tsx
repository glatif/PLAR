"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AiSparkle, AlertFilled } from "@/components/ui/filled-icons";
import { Signals, seek, type Signal } from "@/components/flow/integrity-meters";
import type { SignalKey } from "@/lib/interview-lab/signals";
import { cn } from "@/lib/cn";

// The AI review of a student's interview, for the assessors: what to watch in each area, delivery notes, and five
// integrity meters, each moment a button that plays the recording above from there. Notes for a person to check:
// no ratings and no credit.

type Moment = { at: string; what: string };
export type ReviewData = {
  summary: string;
  areas: { area: string; coverage: string; note: string; moments: Moment[] }[];
  delivery: string[];
  integrity_flag: string;
  signals: Partial<Record<SignalKey, Signal>>;
  watched: boolean;
  seconds?: number;
  cost?: number;
};

const coverage: Record<string, string> = { Discussed: "bg-success-subtle text-success", Briefly: "bg-warning-subtle text-warning", "Not reached": "bg-fill-1 text-label-2" };

function MomentButtons({ list }: { list: Moment[] }) {
  if (!list.length) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {list.map((m, i) => (
        <li key={i} className="flex gap-2 text-[14px] leading-[20px]">
          <button type="button" onClick={(e) => seek(e, m.at)} className="h-fit shrink-0 rounded bg-fill-2 px-1.5 font-mono text-[12.5px] hover:bg-accent-soft" title="Play the recording from here">{m.at}</button>
          <span>{m.what}</span>
        </li>
      ))}
    </ul>
  );
}

export function InterviewReview({ attempt, status, review, error, model, at, area }: { attempt: string; status: string | null; review: ReviewData | null; error: string | null; model: string | null; at: string | null; area: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const running = busy || status === "running";

  // While the review runs in the background, check back every few seconds.
  useEffect(() => {
    if (status !== "running") return;
    const t = window.setInterval(() => router.refresh(), 8000);
    return () => window.clearInterval(t);
  }, [status, router]);

  async function run() {
    setBusy(true); setFailed("");
    const r = await fetch("/api/interview/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attempt }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) setFailed(j.error ?? "The review didn't work. Try again.");
    router.refresh();
  }

  return (
    <section className="space-y-4 rounded-lg bg-ai-subtle/60 p-4 sm:p-5" aria-label="AI notes on the interview">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex items-center gap-2 text-[16px] font-semibold"><AiSparkle className="size-[18px] text-accent-text" />AI notes on the interview</h3>
        {!running ? <Button size="sm" variant="plain" onClick={run}><RotateCcw className="size-4" />{review ? "Run again" : "Run the AI review"}</Button> : null}
      </div>
      <p className="text-[13.5px] leading-[19px] text-label-2">For you to check against the recording. The AI notes what to watch and anything that may need a look; it doesn&rsquo;t rate the learning or suggest credit. That&rsquo;s yours to decide.</p>

      {running ? <p className="flex items-center gap-2 text-[14.5px]"><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />The AI is watching the recording. This takes a minute or two; the page updates by itself.</p> : null}
      {!running && (failed || (status === "error" && !review)) ? <p role="alert" className="flex items-start gap-2 text-[14.5px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{failed || `The review didn't work${error ? ` (${error.slice(0, 120)})` : ""}. Run it again.`}</p> : null}
      {!running && !review && !status ? <p className="text-[14.5px] text-label-2">No AI review yet.</p> : null}

      {review ? (
        <div className={cn("space-y-5", running && "opacity-50")}>
          <p className="text-[15px] leading-[22px]">{review.summary}</p>
          <div>
            <h4 className="text-[14px] font-semibold">What to watch, by {area}</h4>
            <ol className="mt-2 divide-y divide-separator">
              {review.areas.map((a, i) => (
                <li key={i} className="py-3 first:pt-1">
                  <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-medium">{a.area}<span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[12.5px] font-semibold", coverage[a.coverage] ?? "bg-fill-1")}>{a.coverage}</span></p>
                  {a.note ? <p className="mt-1 text-[14px] leading-[20px] text-label-2">{a.note}</p> : null}
                  <MomentButtons list={a.moments} />
                </li>
              ))}
            </ol>
          </div>
          {review.delivery.length ? <div><h4 className="text-[14px] font-semibold">Delivery</h4><ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14.5px] leading-[21px]">{review.delivery.map((d, i) => <li key={i}>{d}</li>)}</ul></div> : null}
          <Signals signals={review.signals} flag={review.integrity_flag} />
          <p className="text-[12.5px] text-label-2">{model ?? "AI"} · {review.watched ? "watched the recording" : "from the transcript and page activity only (the recording couldn't be sent)"}{at ? ` · ${at}` : ""}{review.cost ? ` · about $${review.cost.toFixed(2)}` : ""}</p>
        </div>
      ) : null}
    </section>
  );
}
