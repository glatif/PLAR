"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Eye, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { AiSparkle, AlertFilled, CheckCircleFilled, InfoFilled } from "@/components/ui/filled-icons";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { addSuggestedComments, recordAiAction, runAi } from "@/app/workspace/ai-actions";
import { featureInfo, type FeatureKey, type Flag, type Importance, type Outputs } from "@/lib/ai/types";

export type Run = { id: string; feature: string; status: string; model: string; output: unknown; error: string | null; input_masked: string; masked_count: number; created_at: string; human_action: string | null };

const tone: Record<Importance, Tone> = { high: "danger", medium: "warning", low: "neutral" };
const label: Record<Importance, string> = { high: "Important", medium: "Check", low: "Minor" };

function Flags({ title, items }: { title: string; items: Flag[] }) {
  if (!items?.length) return null;
  const rank = { high: 0, medium: 1, low: 2 };
  return (
    <div>
      <Heading>{title}</Heading>
      <ul className="space-y-2">
        {[...items].sort((a, b) => rank[a.importance] - rank[b.importance]).map((f, i) => (
          <li key={i} className="flex flex-col gap-1 rounded-sm bg-surface px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--separator)] sm:flex-row sm:items-start sm:gap-3">
            <Badge tone={tone[f.importance]} icon={f.importance === "high" ? <AlertFilled /> : undefined} className="shrink-0 self-start">{label[f.importance]}</Badge>
            <span className="text-[14.5px] leading-[21px]"><strong>{f.item.replace(/[.:]+$/, "")}.</strong> {f.why}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
function Heading({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-label-2">{children}</p>;
}
function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <Heading>{title}</Heading>
      <ul className="space-y-1.5">{items.map((t, i) => <li key={i} className="flex gap-2.5 text-[14.5px] leading-[21px]"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-ai" />{t}</li>)}</ul>
    </div>
  );
}
function Verdict({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <Badge tone={tone} className="h-7 px-3 text-[13px] font-semibold">{children}</Badge>;
}
const Summary = ({ children }: { children: ReactNode }) => <p className="text-[15.5px] leading-[23px]">{children}</p>;

export type Names = { criteria: Record<string, string> };

function Result({ feature, output, names }: { feature: FeatureKey; output: unknown; names: Names }) {
  const c = (code: string) => names.criteria[code] ?? code;
  switch (feature) {
    case "credit_room": {
      const o = output as Outputs["credit_room"];
      return (<>
        <div className="flex flex-wrap items-center gap-2"><Verdict tone={o.verdict === "room" ? "success" : o.verdict === "no_room" ? "danger" : "warning"}>{o.verdict === "room" ? "Room found" : o.verdict === "no_room" ? "No room found" : "Unclear"}</Verdict>{typeof o.room_lower === "number" ? <span className="text-[14px] text-label-2">Open for this request: <strong className="text-label">{o.room_lower} lower-level, {o.room_upper ?? 0} upper-level</strong> credits</span> : null}</div>
        {o.room_basis ? <p className="text-[13.5px] leading-[19px] text-label-2">How it counted: {o.room_basis}</p> : null}
        <Summary>{o.summary}</Summary>
        {o.courses.length ? <div><Heading>Course by course</Heading><ul className="space-y-2">{o.courses.map((k) => <li key={k.code} className="flex flex-col gap-1 text-[14.5px] leading-[21px] sm:flex-row sm:gap-3"><span className="flex shrink-0 items-start gap-2"><strong>{k.code}</strong><Badge tone={k.fit === "fits" ? "success" : k.fit === "check" ? "warning" : "danger"}>{{ fits: "Fits", check: "Check", already_counted: "Already counted", conflict: "Conflict" }[k.fit]}</Badge></span><span>{k.reason}</span></li>)}</ul></div> : null}
        <Flags title="Missing" items={o.missing} /><Bullets title="Watch for" items={o.concerns} /><Bullets title="Worth asking" items={o.questions} />
      </>);
    }
    case "recommendation": {
      const o = output as Outputs["recommendation"];
      return (<>
        <div className="flex flex-wrap items-center gap-2"><Verdict tone={o.suggestion === "proceed" ? "success" : o.suggestion === "strengthen" ? "warning" : "danger"}>{{ proceed: "Suggests: go ahead", strengthen: "Suggests: strengthen first", not_now: "Suggests: not now" }[o.suggestion]}</Verdict><span className="text-[14px] text-label-2">{o.confidence} confidence</span></div>
        <Summary>{o.summary}</Summary><Bullets title="Strengths" items={o.strengths} /><Flags title="Gaps" items={o.gaps} />
        <div><Heading>Draft note to the student</Heading><p className="whitespace-pre-line rounded-sm bg-surface px-3.5 py-3 font-serif text-[15px] leading-[24px] shadow-[inset_0_0_0_1px_var(--separator)]">{o.draft_note}</p></div>
      </>);
    }
    case "feedback": {
      const o = output as Outputs["feedback"];
      return (<><Summary>{o.comments.length} comments suggested. Add them to the round, then keep, change or dismiss each one.</Summary><Flags title="Missing" items={o.missing} /></>);
    }
    case "checklist": {
      const o = output as Outputs["checklist"];
      return (<><Summary>{o.summary}</Summary><ul className="space-y-2">{o.items.map((i) => <li key={i.key} className="flex gap-2.5 text-[14.5px] leading-[21px]">{i.state === "ok" ? <CheckCircleFilled className="mt-0.5 size-4 shrink-0 text-success" /> : i.state === "issue" ? <AlertFilled className="mt-0.5 size-4 shrink-0 text-danger" /> : <InfoFilled className="mt-0.5 size-4 shrink-0 text-label-2" />}<span><strong>{names.criteria[`check:${i.key}`]?.split(":")[0] ?? i.key}.</strong> {i.note}</span></li>)}</ul></>);
    }
    case "approval": {
      const o = output as Outputs["approval"];
      return (<>
        {o.overview ? <div><Heading>The case in brief</Heading><div className="space-y-3 font-serif text-[15.5px] leading-[25px]">{o.overview.split(/\n\s*\n/).map((p, i) => <p key={i}>{p.trim()}</p>)}</div></div> : null}
        <Verdict tone={o.ready === "ready" ? "success" : o.ready === "check" ? "warning" : "danger"}>{{ ready: "Looks complete", check: "Check first", not_ready: "Not ready" }[o.ready]}</Verdict>
        <Summary>{o.summary}</Summary><Flags title="Relevant to the decision" items={o.flags} />
        {o.assessors.length ? <div><Heading>Assessor fit</Heading><ul className="space-y-2">{[...o.assessors].sort((a, b) => ["strong", "possible", "weak"].indexOf(a.fit) - ["strong", "possible", "weak"].indexOf(b.fit)).map((a) => <li key={a.name} className="flex flex-col gap-1 text-[14.5px] leading-[21px] sm:flex-row sm:gap-3"><span className="flex shrink-0 items-start gap-2"><strong>{a.name}</strong><Badge tone={a.fit === "strong" ? "success" : a.fit === "possible" ? "info" : "neutral"}>{a.fit}</Badge></span><span>{a.reason}</span></li>)}</ul></div> : null}
      </>);
    }
    case "evidence_map": {
      const o = output as Outputs["evidence_map"];
      return (<>
        <ul className="divide-y divide-separator">{o.criteria.map((k) => (
          <li key={k.code} className="py-3 first:pt-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-[14.5px]">{c(k.code)}</strong><Badge tone={k.coverage === "clear" ? "success" : k.coverage === "partial" ? "warning" : "danger"}>{{ clear: "Addressed", partial: "Partly", not_found: "Not found" }[k.coverage]}</Badge>{k.lean ? <span title="The AI's lean from the portfolio alone. You rate on your own." className="inline-flex items-center gap-1.5 text-[13px] text-label-2">AI leans<Badge tone="ai">{{ I: "I · not substantiated", S: "S · satisfactory", O: "O · outstanding" }[k.lean]}</Badge></span> : null}</div>
            {k.plain ? <p className="mt-1.5 text-[15px] leading-[22px]">{k.plain}</p> : null}
            {k.lean && k.lean_why ? <p className="mt-1 text-[14px] leading-[20px] text-label-2"><strong className="font-semibold text-ai">Why {k.lean}:</strong> {k.lean_why}</p> : null}
            {k.points.map((p, i) => <p key={i} className="mt-1.5 text-[14px] leading-[21px]"><span className="font-serif">“{p.quote}”</span> <span className="text-label-2">{p.where}</span></p>)}
            {k.gap ? <p className="mt-1.5 text-[14px] leading-[20px] text-warning">{k.gap}</p> : null}</li>
        ))}</ul><Bullets title="Notes" items={o.notes} />
      </>);
    }
    case "questions": {
      const o = output as Outputs["questions"];
      return <ul className="space-y-3">{o.questions.map((x, i) => <li key={i} className="text-[14.5px] leading-[21px]"><strong>{c(x.criterion_code)}</strong><br />{x.body}<br /><span className="text-label-2">{x.why}</span></li>)}</ul>;
    }
    case "rating_check": {
      const o = output as Outputs["rating_check"];
      return (<><Summary>{o.caution}</Summary><ul className="space-y-2">{o.criteria.map((k) => <li key={k.code} className="flex gap-3 text-[14.5px] leading-[21px]"><Badge tone="ai" className="shrink-0">{k.suggested}</Badge><span><strong>{c(k.code)}.</strong> {k.reason}</span></li>)}</ul></>);
    }
    case "report_draft": {
      const o = output as Outputs["report_draft"];
      return <>{(Object.entries({ Summary: o.summary, "Clear strengths": o.strengths, Progress: o.developing, "Not substantiated": o.inconclusive, "Next learning": o.courses })).map(([k, v]) => <div key={k}><Heading>{k}</Heading><p className="font-serif text-[15px] leading-[24px]">{v}</p></div>)}</>;
    }
    case "report_check": {
      const o = output as Outputs["report_check"];
      return (<><Verdict tone={o.consistent === "yes" ? "success" : o.consistent === "partly" ? "warning" : "danger"}>{{ yes: "Everything agrees", partly: "Partly agrees", no: "Doesn't agree" }[o.consistent]}</Verdict><Summary>{o.summary}</Summary><Flags title="Flags" items={o.flags} /><Bullets title="Tone" items={o.tone} /></>);
    }
    case "decision": {
      const o = output as Outputs["decision"];
      return (<><Summary>{o.summary}</Summary><div className="grid gap-5 md:grid-cols-2"><Bullets title="Supports the recommendation" items={o.supports} /><Bullets title="Points against" items={o.against} /></div><Flags title="Flags" items={o.flags} /><Bullets title="Worth asking the assessors" items={o.questions} /></>);
    }
  }
}

/** One AI feature on a case: run it, read it, see exactly what was sent, and say what you did with it. */
export function AiPanel({ feature, reference, runs, enabled, blocked, names, use, readOnly }: { feature: FeatureKey; reference: string; runs: Run[]; enabled: boolean; blocked?: string | null; names: Names; use?: "comments" | "draft"; readOnly?: boolean }) {
  if (readOnly && !runs.some((r) => r.feature === feature && r.status === "done")) return null;
  return <Inner {...{ feature, reference, runs, enabled, blocked, names, use, readOnly }} />;
}

function Inner({ feature, reference, runs, enabled, blocked, names, use, readOnly }: Parameters<typeof AiPanel>[0]) {
  const info = featureInfo[feature];
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const mine = runs.filter((r) => r.feature === feature);
  const run = mine.find((r) => r.status === "done") ?? null;

  return (
    <section aria-label={`${info.label} (AI)`} className="rounded-lg bg-ai-subtle p-4 shadow-[inset_0_0_0_1px_var(--ai-border)] sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-surface shadow-[inset_0_0_0_1px_var(--ai-border)]"><AiSparkle className="size-5" /></span>
        <div className="min-w-0 flex-1"><p className="text-[15.5px] font-semibold">{info.label}</p><p className="text-[13px] leading-[18px] text-label-2">{info.about}</p></div>
        {readOnly ? <span className="text-[13px] text-label-2">Run by the {info.who.toLowerCase()}</span> : enabled ? (
          <Button size="sm" variant="bordered" disabled={pending || Boolean(blocked)} className="h-10 px-4 text-[14px]" onClick={() => start(async () => { setError(null); const r = await runAi(feature, reference); if (!r.ok) setError(r.error); })}>
            {pending ? <RefreshCw className="size-4 animate-spin" /> : <AiSparkle className="size-4 text-ai" />}
            {pending ? "Reading… about 20 seconds" : run ? "Run again" : info.button}
          </Button>
        ) : <span className="text-[13px] text-label-2">Switched off by an admin</span>}
      </div>
      {blocked && enabled ? <p className="mt-3 text-[13.5px] text-label-2">{blocked}</p> : null}
      {error ? <p role="alert" className="mt-3 flex items-start gap-2 text-[14px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{error}</p> : null}
      {run?.output ? (
        <div className="mt-4 space-y-5 border-t border-[var(--ai-border)] pt-4">
          <Result feature={feature} output={run.output} names={names} />
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--ai-border)] pt-3">
            <span className="mr-auto text-[12.5px] leading-[17px] text-label-2">A suggestion. You decide. {run.model}{run.human_action ? ` · marked ${run.human_action}` : ""}</span>
            {readOnly ? null : use === "comments" && run.human_action === "used" ? <span className="text-[13px] text-label-2">Added to the round</span> : use === "comments" ? <Button size="sm" disabled={pending} onClick={() => start(async () => { setError(null); const r = await addSuggestedComments(run.id, reference); if (!r.ok) setError(r.error); })}>Add to the round</Button> : (<>
              <Button size="sm" variant="neutral" disabled={pending} aria-pressed={run.human_action === "used"} onClick={() => start(() => recordAiAction(run.id, "used"))}><ThumbsUp className="size-3.5" />{use === "draft" ? "Use this draft" : "Useful"}</Button>
              <Button size="sm" variant="neutral" disabled={pending} aria-pressed={run.human_action === "dismissed"} onClick={() => start(() => recordAiAction(run.id, "dismissed"))}><ThumbsDown className="size-3.5" />Not useful</Button>
            </>)}
          </div>
          <details className="text-[13px] text-label-2">
            <summary className="flex cursor-pointer items-center gap-2 py-1 font-medium"><Eye className="size-4" />See exactly what was sent ({run.masked_count} personal details masked)</summary>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-sm bg-surface p-3 font-mono text-[11.5px] leading-[17px] text-label">{run.input_masked}</pre>
          </details>
        </div>
      ) : null}
    </section>
  );
}
