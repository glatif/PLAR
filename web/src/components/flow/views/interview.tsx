import { Badge } from "@/components/ui/badge";
import { AiSparkle, IdCardFilled } from "@/components/ui/filled-icons";
import { Field, Input, Select, StepForm, Submit } from "@/components/flow/form";
import { InterviewRecording } from "@/components/flow/interview-recording";
import { InterviewReview, type ReviewData } from "@/components/flow/interview-review";
import { createClient } from "@/lib/supabase/server";
import { Facts, Note, Panel } from "@/components/flow/ui";
import type { FullCase } from "@/lib/flow/case";
import { formatDate, formatWhen } from "@/lib/format";
import { usageCost } from "@/lib/interview-lab/usage";

// The student's AI interview, as staff see it: the advisor sets it up (or books a person instead) and reopens it;
// everyone on the case sees the attempts and the ID check result; the assessors watch the recording.

type Attempt = FullCase["attempts"][number];
type IdCheck = { passed?: boolean; enforced?: boolean; ai_passed?: boolean; skipped?: boolean; account_name?: string; request_name?: string; checks?: { id_card?: boolean; name?: boolean; same_person?: boolean }; score?: number; physical?: boolean; name_match?: boolean; document_type?: string; full_name?: string; date_of_birth?: string; id_last4?: string; reasons?: string[]; model?: string } | null;
type Line = { who: string; text: string; at?: number };
type Note_ = { q: number; status: string; note: string; at: number };
type Act = { at: number; kind: string; detail?: string };

const state: Record<string, [string, "neutral" | "info" | "warning" | "success" | "danger"]> = {
  checking: ["At the ID check", "info"], id_failed: ["ID check didn't pass", "warning"], ready: ["ID confirmed, not started", "info"],
  in_progress: ["In progress", "info"], completed: ["Taken", "success"], interrupted: ["Cut off or closed", "warning"],
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function aiAttempts(c: FullCase) {
  const i = c.interview;
  const list = i?.mode === "ai" ? c.attempts.filter((a) => a.interview_id === i.id) : [];
  return { list, taken: list.find((a) => a.status === "completed") ?? null, explained: list.findLast((a) => a.status === "id_failed" && a.explanation) ?? null };
}

/** The ID check, as staff see it: only the fields kept. */
export function IdCheckFacts({ a }: { a: Attempt }) {
  const k = a.id_check as IdCheck;
  if (!k) return <p className="text-[14px] text-label-2">No ID check yet.</p>;
  if (k.skipped) return <p className="text-[14px] leading-[20px] text-label-2"><Badge tone="warning">No photo ID check</Badge> The photo ID check was turned off by an admin when the student started{k.checks?.same_person ? "; a face photo was taken to check it's the same person throughout" : ""}. {formatWhen((k as { at?: string }).at)}</p>;
  return (
    <div className="space-y-2">
      <Facts items={[
        ["Result", k.enforced === false
          ? <span key="r" className="inline-flex flex-wrap items-center gap-2"><Badge>Not enforced</Badge>{k.ai_passed ? <Badge tone="success">AI: would pass</Badge> : <Badge tone="warning">AI: wouldn&rsquo;t pass</Badge>}<span className="text-label-2">The check was switched off, so the student wasn&rsquo;t shown this and went on.</span></span>
          : <span key="r" className="inline-flex items-center gap-2">{k.passed ? <Badge tone="success">Passed</Badge> : <Badge tone="warning">Didn&rsquo;t pass</Badge>}<span className="text-label-2">try {a.id_tries} of 3</span></span>],
        ["Same person", `${k.score ?? 0}% (passes at 30%)`],
        ["Physical card", k.physical ? "Yes" : "No: a digital or printed copy"],
        ["ID", [k.document_type, k.id_last4 ? `ending ${k.id_last4}` : ""].filter(Boolean).join(", ") || "—"],
        ["Name on the ID", `${k.full_name || "Not readable"}${!k.checks?.name ? " (name check off)" : k.full_name ? (k.name_match ? " (matches)" : " (doesn't match)") : ""}`],
        ["Legal name on the account", k.account_name || "—"],
        ...(k.request_name ? [["Name in the request", `${k.request_name} (different from the account)`] as [string, string]] : []),
        ["Date of birth", k.date_of_birth || "—"],
      ]} />
      {k.reasons?.length ? <ul className="list-disc space-y-1 pl-5 text-[14px] leading-[20px] text-label-2">{k.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul> : null}
      <p className="text-[12.5px] text-label-2">Checked by AI ({k.model}) {formatWhen((k as { at?: string }).at)}. The photos weren&rsquo;t kept.</p>
    </div>
  );
}

/** Everyone on the case: each attempt and where it got to. */
export function AttemptList({ c }: { c: FullCase }) {
  const { list } = aiAttempts(c);
  if (!list.length) return <p className="text-[14.5px] text-label-2">The student hasn&rsquo;t started yet.</p>;
  return (
    <ol className="divide-y divide-separator">
      {list.map((a, n) => (
        <li key={a.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">Attempt {n + 1}<Badge tone={state[a.status][1]}>{state[a.status][0]}</Badge><span className="text-[13px] font-normal text-label-2">{formatWhen(a.created_at)}{a.started_at ? ` · started ${formatWhen(a.started_at)}` : ""}{a.talked_seconds ? ` · ${mmss(a.talked_seconds)} talked` : ""}</span></p>
          <IdCheckFacts a={a} />
          {a.explanation ? <Note tone="warning"><strong>The student wrote:</strong> {a.explanation}</Note> : null}
          {a.started_at && a.status !== "completed" ? <div className="space-y-2"><p className="text-[14px] text-label-2">The call started but wasn&rsquo;t finished (cut off, or the page was closed). What reached the server:</p><InterviewRecording caseId={c.id} attempt={a.id} parts={0} type={a.video_type ?? "video/webm"} auto={false} /></div> : null}
        </li>
      ))}
    </ol>
  );
}

/** The advisor: set up the AI interview, or book a person by Zoom or phone. */
export function SetupInterview({ c, windowDays }: { c: FullCase; windowDays: number }) {
  const { taken, explained } = aiAttempts(c);
  const ai = c.interview?.mode === "ai" && c.interview.status === "scheduled";
  if (taken) return null;
  return (
    <>
      {ai ? (
        <Panel title={explained ? "Read the student's note, then reopen" : "Reopen or extend"} tone={explained ? "accent" : undefined}>
          <p className="mb-3 text-[14.5px] leading-[21px] text-label-2">{explained ? "The ID check didn't pass and the student asked to reschedule. If their note makes sense, give them a new window (they'll need their physical ID), or book an interview with a person below." : `Open until ${formatDate(c.interview?.window_closes_at ? new Date(Date.parse(c.interview.window_closes_at) - 60_000).toISOString() : null, { weekday: "long", month: "long", day: "numeric" })}. Give the student more days, or another try if a call was cut off.`}</p>
          <StepForm name="reopen_ai" values={{ case: c.id }} className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
            <Field label="Days from today"><Input type="number" name="days" min={1} max={30} defaultValue={windowDays} /></Field>
            <Field label="Note to the student" hint="Optional"><Input name="note" maxLength={300} placeholder="For example: bring the physical card this time" /></Field>
            <Submit>{explained ? "Reopen the interview" : "Save"}</Submit>
          </StepForm>
        </Panel>
      ) : null}
      <Panel title={c.interview?.status === "scheduled" ? "Change how the interview happens" : "Set up the interview"} tone={c.interview?.status === "scheduled" ? undefined : "accent"}>
        {!ai ? (
          <div className="mb-5 space-y-3 rounded-md bg-ai-subtle p-4">
            <p className="flex items-center gap-2 text-[15.5px] font-semibold"><AiSparkle className="size-4 text-accent-text" />With the AI interviewer (recommended)</p>
            <p className="text-[14px] leading-[20px] text-label-2">The student takes it from their portal within the days you give, after an AI check of their physical photo ID (no one needs to be there). It asks the questions the assessors locked; the assessors watch the recording.</p>
            <StepForm name="setup_ai" values={{ case: c.id }} className="grid gap-3 sm:grid-cols-[160px_160px_auto] sm:items-end">
              <Field label="Length"><Select name="minutes" defaultValue="60"><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option></Select></Field>
              <Field label="Days to take it"><Input type="number" name="days" min={1} max={30} defaultValue={windowDays} /></Field>
              <Submit confirm="Open the AI interview for the student now?">Open the AI interview</Submit>
            </StepForm>
          </div>
        ) : null}
        <details open={!ai && !!c.interview && c.interview.mode !== "ai"}>
          <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14.5px] font-medium text-accent-text">{ai ? "Book an interview with a person instead" : "Or book an interview with a person (Zoom or phone)"}</summary>
          <p className="mt-2 text-[13.5px] text-label-2">For an accommodation, a student without the right technology, or the student&rsquo;s choice. You confirm their identity on the call.</p>
          <StepForm name="book" values={{ case: c.id }} className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Date and time (Pacific)"><Input type="datetime-local" name="at" required /></Field>
            <Field label="Length"><Select name="minutes" defaultValue="90"><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">2 hours</option></Select></Field>
            <Field label="How"><Select name="mode"><option value="zoom">Zoom</option><option value="phone">Phone</option></Select></Field>
            <div className="flex items-end"><Submit variant="neutral" confirm={ai ? "Replace the AI interview with this booking?" : undefined}>{c.interview && c.interview.mode !== "ai" ? "Rebook" : "Book interview"}</Submit></div>
          </StepForm>
        </details>
      </Panel>
    </>
  );
}

/** The assessors (and the office): watch the interview, with the transcript and the interviewer's notes. */
export async function AiInterviewReview({ c }: { c: FullCase }) {
  const { taken } = aiAttempts(c);
  if (!taken) return null;
  const { data: settings } = await (await createClient()).from("ai_settings").select("interview_review").maybeSingle();
  const reviewOn = settings?.interview_review !== false;
  const lines = (taken.transcript ?? []) as Line[];
  const notes = (taken.progress ?? []) as Note_[];
  const acts = (taken.activity ?? []) as Act[];
  const n = (k: string) => acts.filter((a) => a.kind === k).length;
  const cost = usageCost(taken.usage as never);
  return (
    <Panel title="The AI interview" aside={<span className="text-[13px] text-label-2">Taken {formatWhen(taken.started_at)} · {mmss(taken.talked_seconds ?? 0)}</span>}>
      <div className="space-y-5" data-interview>
        <InterviewRecording caseId={c.id} attempt={taken.id} parts={taken.video_parts} type={taken.video_type ?? "video/webm"} />
        {reviewOn || taken.review ? <InterviewReview attempt={taken.id} status={taken.review_status} review={taken.review as ReviewData | null} error={taken.review_error} model={taken.review_model} at={taken.reviewed_at ? formatWhen(taken.reviewed_at) : null} area={c.pathway === "course" ? "learning outcome" : "competency"} /> : <p className="text-[13.5px] text-label-2">The AI review is switched off (Admin → AI settings).</p>}
        <details>
          <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14.5px] font-medium text-accent-text">Transcript ({lines.length} turns)</summary>
          <div className="mt-2 max-h-[28rem] space-y-2.5 overflow-y-auto rounded-md bg-fill-1/60 p-3">
            {lines.length ? lines.map((l, i) => <p key={i} className="text-[14.5px] leading-[21px]"><span className="mr-2 font-mono text-[12px] text-label-2">{mmss(l.at ?? 0)}</span><strong className="font-semibold">{l.who === "ai" ? "Interviewer" : "Student"}:</strong> {l.text}</p>) : <p className="text-[14px] text-label-2">Nothing was said.</p>}
          </div>
          <p className="mt-1 text-[12px] text-label-2">Automatic captions: the recording is what was said.</p>
        </details>
        {notes.length ? (
          <details>
            <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14.5px] font-medium text-accent-text">The interviewer&rsquo;s progress notes ({notes.length})</summary>
            <ul className="mt-2 space-y-1.5 text-[14px] leading-[20px]">{notes.map((x, i) => <li key={i}><span className="mr-2 font-mono text-[12px] text-label-2">{mmss(x.at)}</span>Question {x.q || "(own)"} · {x.status.replace("_", " ")}{x.note ? `: ${x.note}` : ""}</li>)}</ul>
          </details>
        ) : null}
        <p className="text-[13.5px] leading-[19px] text-label-2">Page activity: {n("key")} keys, {n("copy-paste shortcut") + n("paste") + n("copy")} copy or paste, {n("click")} clicks, {n("left the window") + n("tab hidden")} times away, {n("reminder shown")} reminders shown. For a person to judge, alongside the recording.{cost ? ` AI cost about $${cost.toFixed(2)}.` : ""}</p>
        <div className="border-t border-separator pt-4"><p className="mb-2 flex items-center gap-2 text-[14.5px] font-semibold"><IdCardFilled className="size-4 text-accent-text" />Identity</p><IdCheckFacts a={taken} /></div>
        <SamePerson a={taken} />
      </div>
    </Panel>
  );
}

/** Same person throughout: each camera still compared with the face photo from the start. For a person to judge. */
function SamePerson({ a }: { a: Attempt }) {
  const k = a.id_check as IdCheck;
  const list = (a.face_checks ?? []) as { at: number; score: number; note: string }[];
  if (!k?.checks?.same_person) return null;
  const low = list.filter((x) => x.score < 30);
  return (
    <div className="border-t border-separator pt-4">
      <p className="mb-2 flex flex-wrap items-center gap-2 text-[14.5px] font-semibold">Same person throughout {!list.length ? <Badge>No checks made</Badge> : low.length ? <Badge tone="warning">{low.length} to look at</Badge> : <Badge tone="success">All matched</Badge>}</p>
      {list.length ? <ul className="space-y-1 text-[14px] leading-[20px]">{list.map((x, i) => <li key={i} className={x.score < 30 ? "text-warning" : undefined}><span className="mr-2 font-mono text-[12px] text-label-2">{mmss(x.at)}</span>{x.score}% · {x.note}</li>)}</ul> : <p className="text-[14px] text-label-2">The call may have been too short, or the camera was off.</p>}
      <p className="mt-1 text-[12.5px] text-label-2">Camera stills compared by AI with the face photo from the start (deleted after the interview). Below 30% is worth a look in the recording; it never stopped the interview.</p>
    </div>
  );
}
