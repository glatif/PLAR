import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { CalendarFilled, CheckCircleFilled, VideoFilled } from "@/components/ui/filled-icons";
import { AiPanel } from "@/components/flow/ai-panel";
import { CaseList } from "@/components/flow/case-list";
import { Field, Input, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { AddStudent, ReviewRequest } from "@/components/flow/new-password";
import { loadRequests } from "@/lib/flow/requests";
import { loadCatalog } from "@/lib/flow/catalog";
import { Empty, Facts, Note, PageHeader, Panel, RowLink, StageBadge } from "@/components/flow/ui";
import { ChecklistRead, CommentCard, FeedbackHistory, RatingTable, ReportText, cells, ratingHead, type Ctx } from "@/components/flow/views/shared";
import { AttemptList, SetupInterview } from "@/components/flow/views/interview";
import { daysFor } from "@/lib/flow/deadlines";
import { addComment, tickChecklist } from "@/app/workspace/flow-actions";
import type { Outputs } from "@/lib/ai/types";
import type { Viewer } from "@/lib/auth";
import { listCases } from "@/lib/flow/case";
import { names } from "@/lib/flow/guard";
import { creditText, roundLabel } from "@/lib/flow/kinds";
import { toRows } from "@/lib/flow/rows";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, formatWhen, todayISO } from "@/lib/format";

const base = "/workspace/advisor";

export async function CaseloadPage({ viewer }: { viewer: Viewer }) {
  const db = await createClient();
  const [cases, catalog, requests] = await Promise.all([listCases(db), loadCatalog(db), loadRequests(db, "new")]);
  const mine = cases.filter((c) => c.advisorId === viewer.id);
  const free = cases.filter((c) => !c.advisorId && c.stage !== "closed");
  // Oldest first: whoever asked first hears first.
  const waiting = [...requests].reverse();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Advisor · Caseload" title="Your caseload" lead="Every student you advise, from the first question to the credit being recorded."><AddStudent advisor={viewer.name} {...catalog} /></PageHeader>
      {waiting.length ? (
        <section id="requests" className="card scroll-mt-24 overflow-hidden shadow-[inset_0_0_0_1.5px_var(--color-tangerine-200),var(--elev-1)]" aria-label="New requests">
          <h2 className="flex items-center justify-between border-b border-separator px-5 py-4 text-[17px] font-semibold sm:px-6">New requests from the website<span className="text-[13px] font-normal tabular-nums text-label-2">{waiting.length}</span></h2>
          <p className="border-b border-separator bg-surface-2 px-5 py-2.5 text-[13.5px] text-label-2 sm:px-6">Students who asked through the request page. Review each one, then create their account and send the welcome email.</p>
          <ul>{waiting.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-separator px-5 py-3.5 last:border-b-0 sm:px-6">
              <span className="min-w-0 flex-1 basis-64">
                <span className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold">{r.name}</span>{r.advisorId ? null : <Badge tone="warning">No advisor for this program yet</Badge>}</span>
                <span className="block text-[13px] text-label-2">{r.programName} · {r.request} · sent {r.sentAt}</span>
              </span>
              <ReviewRequest advisor={viewer.name} request={r} {...catalog} />
            </li>
          ))}</ul>
        </section>
      ) : null}
      {free.length ? (
        <section className="card overflow-hidden" aria-label="Waiting for an advisor">
          <h2 className="border-b border-separator px-5 py-4 text-[17px] font-semibold sm:px-6">Waiting for an advisor</h2>
          <ul>{free.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 border-b border-separator px-5 py-3.5 last:border-b-0 sm:px-6">
              <span className="min-w-0 flex-1"><Link href={`${base}/cases/${c.reference}`} className="block truncate text-[15px] font-semibold hover:underline">{c.student}</Link><span className="block text-[13px] text-label-2">{c.reference} · {c.program} · asked {formatDate(c.started_on)}</span></span>
              <StepForm name="claim" values={{ case: c.id }} quiet><Submit size="sm" variant="secondary" className="h-10 px-4">Take this case</Submit></StepForm>
            </li>
          ))}</ul>
        </section>
      ) : null}
      <CaseList rows={toRows(mine, base)} today={todayISO()} showAdvisor={false} />
    </div>
  );
}

export async function BookingsPage({ viewer }: { viewer: Viewer }) {
  const db = await createClient();
  const cases = (await listCases(db)).filter((c) => c.advisorId === viewer.id);
  const { data } = await db.from("interviews").select("id, case_id, scheduled_at, duration_minutes, mode, status, identity_status, window_closes_at").neq("status", "cancelled").order("scheduled_at");
  const by = new Map(cases.map((c) => [c.id, c]));
  const rows = (data ?? []).filter((i) => by.has(i.case_id));
  const toBook = cases.filter((c) => c.stage === "interview" && !rows.some((i) => i.case_id === c.id && i.status === "scheduled"));
  const upcoming = rows.filter((i) => i.status === "scheduled");
  const past = rows.filter((i) => i.status === "completed").reverse();
  const link = (id: string) => `${base}/cases/${by.get(id)!.reference}?tab=interview`;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Advisor · Interview bookings" title="Interview bookings" lead="Book the student, both assessors and yourself. You join first to confirm the student's identity." />
      <List title="To book" empty="Nobody is waiting for a booking.">{toBook.map((c) => <RowLink key={c.id} href={`${base}/cases/${c.reference}?tab=interview`} title={c.student} detail={`${c.reference} · both assessors are ready`} aside={<Badge tone="warning">Book</Badge>} />)}</List>
      <List title="Coming up" empty="No interviews booked.">{upcoming.map((i) => <RowLink key={i.id} href={link(i.case_id)} title={by.get(i.case_id)!.student} detail={i.mode === "ai" ? `AI interview, open until ${formatDateTime(i.window_closes_at)} · ${i.duration_minutes} minutes` : `${formatDateTime(i.scheduled_at)} · ${i.duration_minutes} minutes · ${i.mode === "built_in" ? "interview room" : i.mode}`} aside={i.identity_status === "confirmed" ? <Badge tone="success">Identity confirmed</Badge> : i.mode === "ai" ? <Badge>AI checks identity</Badge> : <Badge>Identity to confirm</Badge>} />)}</List>
      <List title="Completed" empty="None yet.">{past.map((i) => <RowLink key={i.id} href={link(i.case_id)} title={by.get(i.case_id)!.student} detail={formatDateTime(i.scheduled_at)} aside={<StageBadge stage={by.get(i.case_id)!.stage} />} />)}</List>
    </div>
  );
}
export function List({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return <section className="card overflow-hidden" aria-label={title}><h2 className="flex items-center justify-between border-b border-separator px-5 py-4 text-[17px] font-semibold sm:px-6">{title}<span className="text-[13px] font-normal tabular-nums text-label-2">{children.length}</span></h2>{children.length ? children : <p className="px-6 py-6 text-[14.5px] text-label-2">{empty}</p>}</section>;
}

export async function LibraryPage() {
  const { data } = await (await createClient()).from("standard_comments").select("*").order("section").order("uses", { ascending: false });
  const sections = [...new Set((data ?? []).map((d) => d.section))];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Advisor · Comment library" title="Comment library" lead="Standard comments to insert while you give feedback. Change the words to fit the student." />
      <Note>Sample wording, until the department&rsquo;s own comments are added.</Note>
      {sections.map((s) => <Panel key={s} title={s}><ul className="divide-y divide-separator">{(data ?? []).filter((d) => d.section === s).map((d) => <li key={d.id} className="flex justify-between gap-4 py-3 text-[15px] leading-[22px] first:pt-0 last:pb-0"><span>{d.body}</span><span className="shrink-0 text-[13px] tabular-nums text-label-2">Used {d.uses}</span></li>)}</ul></Panel>)}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Case tabs
// ---------------------------------------------------------------------------
export function OnboardingPanel({ c }: Ctx) {
  return (
    <Panel title="Onboarding" tone="accent">
      <StepForm name="onboarding" values={{ case: c.id }} className="space-y-3">
        <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" name="fee" value="true" defaultChecked={Boolean(c.fee_paid_at)} className="size-5 accent-[#c2550a]" />The PLAR fee has been received{c.fee_paid_at ? <span className="text-label-2">{formatDate(c.fee_paid_at)}</span> : null}</label>
        <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" name="registered" value="true" defaultChecked={Boolean(c.registered_at)} className="size-5 accent-[#c2550a]" />Records has registered the student{c.registered_at ? <span className="text-label-2">{formatDate(c.registered_at)}</span> : null}</label>
        <p className="flex min-h-11 items-center gap-3 text-[15px]">{c.statement_signed_at ? <CheckCircleFilled className="size-5 text-success" /> : <span className="size-5 rounded-full shadow-[inset_0_0_0_1.5px_var(--border-strong)]" />}The student {c.statement_signed_at ? `signed the Statement of Authenticity ${formatDate(c.statement_signed_at)}` : "hasn't signed the Statement of Authenticity yet"}</p>
        <Submit>Save</Submit>
      </StepForm>
    </Panel>
  );
}

export async function FeedbackTab({ c, role, ai, base }: Ctx) {
  const round = c.rounds.find((r) => r.status === "requested");
  const advisor = role === "advisor";
  const { data: library } = advisor && round ? await (await createClient()).from("standard_comments").select("id, section, body").order("section") : { data: null };
  const comments = round ? c.comments.filter((x) => x.round_id === round.id) : [];
  const suggested = comments.filter((x) => x.state === "suggested");
  const kept = comments.filter((x) => x.state === "kept");
  const dismissed = comments.filter((x) => x.state === "dismissed");
  return (
    <div className="space-y-6">
      {round && advisor ? (
        <>
          <Note>
            <strong>{roundLabel[round.kind]}.</strong> {round.kind === "detailed" ? "Read everything and comment widely: learning over experience, and what's missing." : round.kind === "second" ? "Shorter: what's still unresolved from the first round." : "Only what must change before it can be assessed. Nothing to change? Finish the checklist and send it for approval."}
            {round.student_note ? <><br />The student&rsquo;s note: &ldquo;{round.student_note}&rdquo;</> : null}
          </Note>
          <AiPanel feature="feedback" reference={c.reference} runs={c.runs.filter((r) => r.created_at >= round.requested_at)} enabled={ai("feedback")} names={names(c)} use="comments" />
          {suggested.length ? <Panel title={`AI suggestions to decide on (${suggested.length})`} aside={<StepForm name="keep_suggestions" values={{ case: c.id, round: round.id }} quiet><Submit size="sm" variant="secondary">Keep all {suggested.length}</Submit></StepForm>}><p className="-mt-2 mb-4 text-[14px] text-label-2">Keep, change or dismiss each one. The student only ever sees what you keep.</p><div className="grid gap-3">{suggested.map((x) => <CommentCard key={x.id} c={c} comment={x} mode="advisor" />)}</div></Panel> : null}
          <Panel title={`Your comments (${kept.length})`}>
            <div className="grid gap-3">{kept.map((x) => <CommentCard key={x.id} c={c} comment={x} mode="advisor" />)}</div>
            {!kept.length ? <p className="text-[14.5px] text-label-2">None yet.</p> : null}
            <details className="mt-4 border-t border-separator pt-4" open={!comments.length}><summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Add a comment</summary><AddComment c={c} round={round.id} library={library ?? []} /></details>
            {dismissed.length ? <details className="mt-2"><summary className="cursor-pointer py-1 text-[13.5px] text-label-2">{dismissed.length} dismissed</summary><div className="mt-2 grid gap-3">{dismissed.map((x) => <CommentCard key={x.id} c={c} comment={x} mode="advisor" />)}</div></details> : null}
          </Panel>
          <Panel title={round.kind === "final" ? "Ask for changes" : "Release the feedback"} tone={round.kind === "final" ? undefined : "accent"}>
            <StepForm key={round.summary} name="release_feedback" values={{ case: c.id, round: round.id }}>
              <Field label="Summary for the student"><Textarea name="summary" rows={5} defaultValue={round.summary} required /></Field>
              <p className="my-3 text-[14px] text-label-2">Releases {kept.length} {kept.length === 1 ? "comment" : "comments"} and this summary. The student&rsquo;s sections open for changes again.</p>
              {suggested.length ? (
                <div className="mb-3"><Note tone="warning"><strong>{suggested.length} AI {suggested.length === 1 ? "suggestion isn't" : "suggestions aren't"} kept yet.</strong> The student only sees what you keep, so releasing now drops {suggested.length === 1 ? "it" : "them"}. Keep or dismiss each one above, or keep them all.</Note></div>
              ) : null}
              <div className="flex flex-wrap gap-2"><Submit variant={round.kind === "final" ? "secondary" : "primary"} confirm={suggested.length ? `${suggested.length} AI ${suggested.length === 1 ? "suggestion isn't" : "suggestions aren't"} kept, so the student won't see ${suggested.length === 1 ? "it" : "them"}: they'll get ${kept.length} ${kept.length === 1 ? "comment" : "comments"} and the summary. Release anyway?` : kept.length ? `Release this feedback to the student: ${kept.length} ${kept.length === 1 ? "comment" : "comments"} and the summary?` : "There are no comments, only the summary. Release it to the student?"}>{round.kind === "final" ? "Send back for changes" : "Release feedback"}</Submit><Submit name="step" value="save_summary" variant="neutral">Save draft</Submit></div>
            </StepForm>
          </Panel>
        </>
      ) : round ? <Note>{roundLabel[round.kind]}, with the advisor since {formatWhen(round.requested_at)}. {kept.length} comments kept so far.</Note> : null}
      <FeedbackHistory c={c} base={base} />
      {!c.rounds.length ? <Panel><Empty title="No feedback rounds yet">A round opens when the student sends the portfolio.</Empty></Panel> : null}
    </div>
  );
}

export function AddComment({ c, round, library, docId }: { c: Ctx["c"]; round: string; library: { id: string; section: string; body: string }[]; docId?: string }) {
  return (
    <StepForm action={addComment} values={{ case: c.id, round }} clear className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="On"><Select name="doc" defaultValue={docId ?? ""}><option value="">The whole portfolio</option>{c.documents.map((d) => <option key={d.id} value={d.id}>{d.evidence_no ? `${d.evidence_no}. ` : ""}{d.title}</option>)}</Select></Field>
        <Field label="Kind"><Select name="kind"><option value="develop">Say more</option><option value="missing">Missing</option><option value="encourage">Keep doing this</option></Select></Field>
      </div>
      <Field label="Passage (optional)" hint="Paste the exact words, and they're highlighted in the portfolio."><Input name="quote" /></Field>
      <Field label="Comment"><Textarea name="body" rows={3} required /></Field>
      {library.length ? <details><summary className="cursor-pointer text-[13.5px] font-medium text-accent-text">From the comment library</summary><ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-[14px]">{library.map((l) => <li key={l.id} className="rounded-sm bg-surface-2 px-3 py-2"><span className="text-label-2">{l.section}: </span><span className="select-all">{l.body}</span></li>)}</ul></details> : null}
      <Submit variant="secondary">Add comment</Submit>
    </StepForm>
  );
}

export function ChecklistTab({ c, role, ai }: Ctx) {
  const round = c.rounds.find((r) => r.status === "requested" && r.kind === "final");
  const acting = role === "advisor" && ["portfolio", "feedback"].includes(c.stage) && c.checklist.length > 0;
  if (!acting) return c.checklist.length ? <ChecklistRead c={c} /> : <Panel><Empty title="Not open yet">The checklist opens with the portfolio.</Empty></Panel>;
  const run = c.runs.find((r) => r.feature === "checklist" && r.status === "done");
  const found = new Map(((run?.output as Outputs["checklist"] | undefined)?.items ?? []).map((i) => [i.key, i]));
  const open = c.checklist.filter((i) => i.state === "open").length;
  return (
    <div className="space-y-6">
      {!round ? <Note>You can start early. It&rsquo;s sent for approval once the student submits the final portfolio.</Note> : null}
      <AiPanel feature="checklist" reference={c.reference} runs={c.runs} enabled={ai("checklist")} names={names(c)} />
      <Panel title="Final checklist" aside={<span className="text-[13px] tabular-nums text-label-2">{c.checklist.length - open} of {c.checklist.length} done</span>}>
        <ul className="divide-y divide-separator">
          {c.checklist.map((i) => {
            const hint = found.get(i.key);
            return (
              <li key={i.key} className="py-4 first:pt-0 last:pb-0">
                <p className="text-[15px] font-medium leading-[21px]">{i.label}</p>
                {hint ? <p className="mt-1 flex items-start gap-2 text-[13.5px] leading-[19px] text-label-2"><Badge tone={hint.state === "ok" ? "success" : hint.state === "issue" ? "danger" : "neutral"}>AI: {hint.state}</Badge>{hint.note}</p> : null}
                <StepForm key={i.checked_at ?? "new"} action={tickChecklist} values={{ case: c.id, key: i.key }} autosave className="mt-2 flex flex-wrap items-center gap-2">
                  {([["ok", "OK"], ["issue", "Issue"]] as const).map(([v, l]) => <label key={v} className="inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--separator-strong)] has-[:checked]:bg-accent has-[:checked]:text-on-accent has-[:checked]:shadow-none"><input type="radio" name="state" value={v} defaultChecked={i.state === v} className="sr-only" required />{l}</label>)}
                  <Input name="note" defaultValue={i.note ?? ""} placeholder="Note" aria-label="Note" className="h-9 min-w-40 flex-1 text-[14px]" />
                </StepForm>
              </li>
            );
          })}
        </ul>
      </Panel>
      {round ? (
        <Panel title="Send for approval" tone="accent">
          <StepForm name="send_for_approval" values={{ case: c.id }} className="space-y-3"><Field label="Note for the approver (optional)"><Textarea name="note" rows={3} /></Field><div className="flex flex-wrap items-center gap-3"><Submit disabled={open > 0}>Send for approval</Submit>{open ? <span className="text-[13.5px] text-label-2">{open} checklist items left</span> : null}<Link href={`?tab=feedback`} className="text-[14px] font-medium text-accent-text hover:underline">Or send back for changes</Link></div></StepForm>
        </Panel>
      ) : null}
    </div>
  );
}

export async function AdvisorInterviewTab({ c }: Ctx) {
  const i = c.interview;
  if (["intake", "readiness", "onboarding", "portfolio", "feedback", "approval", "assessment"].includes(c.stage)) return <Panel><Empty title="Not yet" icon={<VideoFilled className="size-6" />}>You set up the interview once both assessors have locked the questions. {c.stage === "assessment" ? "They're preparing now." : ""}</Empty></Panel>;
  const ai = i?.mode === "ai";
  const { data: w } = await (await createClient()).from("workflow_settings").select("deadlines").maybeSingle();
  return (
    <div className="space-y-6">
      {i ? <Panel title={i.status === "completed" ? "Interview completed" : ai ? "AI interview" : "Interview booked"} aside={<Badge tone={i.status === "completed" ? "success" : "info"} icon={<CalendarFilled />}>{i.status === "scheduled" ? (ai ? "open" : "booked") : i.status}</Badge>}>
        <Facts items={ai ? [["Window", `${formatDateTime(i.scheduled_at)} to the end of ${formatDate(i.window_closes_at ? new Date(Date.parse(i.window_closes_at) - 60_000).toISOString() : null, { weekday: "short", month: "short", day: "numeric" })}, Pacific`], ["Length", `${i.duration_minutes} minutes`], ["How", "The student takes it on their portal, with the AI interviewer"], ["Identity", i.identity_status === "confirmed" ? `Confirmed: ${i.identity_method ?? ""}` : i.identity_status === "unable" ? "The AI check didn't pass" : "Checked by AI when the student starts"]]
          : [["When", `${formatDateTime(i.scheduled_at)} Pacific`], ["Length", `${i.duration_minutes} minutes`], ["How", i.mode === "built_in" ? "Built-in interview room" : i.mode === "zoom" ? "Zoom" : "Phone"], ["Who", [c.student?.full_name, ...c.assessors.map((a) => a.name), c.advisor?.full_name].filter(Boolean).join(", ")], ["Identity", i.identity_status === "confirmed" ? `Confirmed: ${i.identity_method ?? ""}` : i.identity_status === "unable" ? "Could not be confirmed" : "Not confirmed yet"]]} />
        {ai ? <div className="mt-5 border-t border-separator pt-4"><AttemptList c={c} /></div> : null}
      </Panel> : null}
      {c.stage === "interview" ? (
        <>
          {i && !ai && i.identity_status !== "confirmed" ? (
            <Panel title="Confirm the student's identity" tone="accent">
              <p className="mb-4 text-[14.5px] leading-[21px] text-label-2">Join first and check the photo ID against the person on the call. A person decides for interviews with a person.</p>
              <StepForm name="identity" values={{ case: c.id }} className="space-y-3"><Field label="How you confirmed it"><Select name="method"><option>Photo ID on the call</option><option>Identity check reviewed</option><option>Photo ID and identity check</option></Select></Field><div className="flex flex-wrap gap-2"><Submit name="decision" value="confirmed">Identity confirmed</Submit><Submit name="decision" value="unable" variant="neutral">Couldn&rsquo;t confirm</Submit></div></StepForm>
            </Panel>
          ) : null}
          <SetupInterview c={c} windowDays={daysFor(w?.deadlines, "window")} />
        </>
      ) : null}
    </div>
  );
}

export function AdvisorResultTab({ c }: Ctx) {
  const r = c.report;
  if (!r || !["submitted", "endorsed"].includes(r.status)) return <Panel><Empty title="No report yet">You see the report once the chair has submitted it.</Empty></Panel>;
  const request = `To: Records\nStudent: ${c.student?.full_name}${c.t_id ? `, ${c.t_id}` : ""}\nProgram: ${c.program?.name}\nCase: ${c.reference}\n\nPlease enter PLAR credit: ${c.award?.final_courses?.length ? `${c.award.final_courses.join(", ")} (${creditText(c.award.final_lower, c.award.final_upper)})` : creditText(c.award?.final_lower, c.award?.final_upper)}.\nDecision date: ${formatDate(c.award?.decided_at, { day: "numeric", month: "long", year: "numeric" })}.`;
  return (
    <div className="space-y-6">
      {c.stage === "review" && !r.logged_at ? <Panel title="Log the report" tone="accent"><p className="mb-3 text-[14.5px] text-label-2">Check it opened and every section is there. Then it goes for review.</p><StepForm name="log_report" values={{ case: c.id }}><Submit>Log the report</Submit></StepForm></Panel> : null}
      {c.stage === "credit" ? (
        <Panel title="Credit entry" tone="accent">
          <pre className="whitespace-pre-wrap rounded-sm bg-surface-2 p-4 font-sans text-[14.5px] leading-[22px]">{request}</pre>
          <StepForm name="credit_step" values={{ case: c.id, step_name: c.credit_requested_at ? "recorded" : "requested" }} className="mt-4"><Submit>{c.credit_requested_at ? "Records has entered the credit" : "I've sent this to Records"}</Submit></StepForm>
          {c.credit_requested_at ? <p className="mt-2 text-[13.5px] text-label-2">Sent {formatDate(c.credit_requested_at)}</p> : null}
        </Panel>
      ) : null}
      {c.award?.decided_at ? <Panel title="Final result"><p className="font-serif text-[22px] font-semibold">{creditText(c.award.final_lower, c.award.final_upper)}</p>{c.award.final_courses?.length ? <p className="text-[15px] text-label-2">{c.award.final_courses.join(", ")}</p> : null}<p className="mt-2 text-[14.5px] text-label-2">Released to the student {formatDate(c.released_at)}</p></Panel> : <Note>The recommended credit and the decision stay with the office until the result is released.</Note>}
      <Panel title="Assessment report"><ReportText sections={(r.sections ?? {}) as Record<string, string>} /></Panel>
      {c.finals.length ? <Panel title="Final ratings"><RatingTable course={c.pathway === "course"} head={ratingHead(c)} rows={c.criteria.map((k) => ({ code: k.code, title: k.title, cells: cells(c, k.id, c.finals.find((f) => f.criterion_id === k.id)) }))} /></Panel> : null}
    </div>
  );
}

export function ExtensionPanel({ c }: Ctx) {
  const e = c.extensions.find((x) => x.status === "requested");
  if (!e) return null;
  return <Panel title="Extension request" tone="accent"><p className="text-[15px]"><strong>{e.weeks} weeks.</strong> {e.reason}</p><StepForm name="decide_extension" values={{ extension: e.id }} className="mt-4 flex flex-wrap gap-2"><Submit name="decision" value="approve">Approve</Submit><Submit name="decision" value="decline" variant="neutral">Decline</Submit></StepForm></Panel>;
}
