import { Plus } from "lucide-react";
import { AiBadge, Badge } from "@/components/ui/badge";
import { AlertFilled, CheckCircleFilled, LockFilled, VideoFilled } from "@/components/ui/filled-icons";
import { AiPanel } from "@/components/flow/ai-panel";
import { Field, Input, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { Empty, Facts, Note, PageHeader, Panel, RowLink, StageBadge } from "@/components/flow/ui";
import { List } from "@/components/flow/views/advisor";
import { QuestionBoard, interviewScript } from "@/components/flow/views/board";
import { AiInterviewReview, AttemptList, aiAttempts } from "@/components/flow/views/interview";
import { RatingsCompare, RatingTable, ReportText, ScaleNote, cells, levelsOf, ratingHead, ratingWords, type Ctx } from "@/components/flow/views/shared";
import { addQuestion, saveFinal, saveNote, saveRating, saveSheet, updateQuestion } from "@/app/workspace/flow-actions";
import type { Outputs } from "@/lib/ai/types";
import type { Viewer } from "@/lib/auth";
import type { Criterion, FullCase } from "@/lib/flow/case";
import { criterionLabel, names } from "@/lib/flow/guard";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, formatWhen, type CaseStage } from "@/lib/format";

const base = "/workspace/assessor";

async function mine(viewer: Viewer) {
  const db = await createClient();
  const { data } = await db.from("case_assessors").select("role, case:cases(id, reference, stage, pathway, updated_at, program:programs(code), student:profiles!cases_student_id_fkey(full_name))").eq("assessor_id", viewer.id);
  return { db, cases: (data ?? []).flatMap((r) => (r.case ? [{ role: r.role, ...r.case, student: r.case.student?.full_name ?? "Student", program: r.case.program?.code ?? "" }] : [])).sort((a, b) => b.updated_at.localeCompare(a.updated_at)) };
}
const open: CaseStage[] = ["assessment", "interview", "report"];

export async function AssignmentsPage({ viewer }: { viewer: Viewer }) {
  const { cases } = await mine(viewer);
  const row = (c: (typeof cases)[number]) => <RowLink key={c.id} href={`${base}/cases/${c.reference}`} title={c.student} detail={`${c.reference} · ${c.program} · ${c.pathway === "course" ? "course-based" : "competency-based"} · you're the ${c.role}`} aside={<StageBadge stage={c.stage} />} />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assessor · Assignments" title="Your assignments" lead="Only the portfolios you're assigned to. Your ratings stay private until you and the other assessor have both submitted." />
      <List title="With you" empty="Nothing to assess right now.">{cases.filter((c) => open.includes(c.stage)).map(row)}</List>
      <List title="Finished" empty="None yet.">{cases.filter((c) => !open.includes(c.stage)).map(row)}</List>
    </div>
  );
}

export async function AssessorInterviews({ viewer }: { viewer: Viewer }) {
  const { db, cases } = await mine(viewer);
  const by = new Map(cases.map((c) => [c.id, c]));
  const { data } = await db.from("interviews").select("id, case_id, scheduled_at, duration_minutes, mode, status, window_closes_at").neq("status", "cancelled").order("scheduled_at");
  const rows = (data ?? []).filter((i) => by.has(i.case_id));
  const item = (i: (typeof rows)[number]) => <RowLink key={i.id} href={`${base}/cases/${by.get(i.case_id)!.reference}?tab=interview`} title={by.get(i.case_id)!.student} detail={i.mode === "ai" ? `AI interview, open until ${formatDateTime(i.window_closes_at)} · ${i.duration_minutes} minutes` : `${formatDateTime(i.scheduled_at)} · ${i.duration_minutes} minutes · ${i.mode === "built_in" ? "interview room" : i.mode}`} aside={<Badge tone={by.get(i.case_id)!.role === "chair" ? "accent" : "neutral"}>{by.get(i.case_id)!.role}</Badge>} />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assessor · Interviews" title="Interviews" lead="The chair leads, and the writer asks first in each area. The student's advisor confirms identity before you begin." />
      <List title="Coming up" empty="Nothing booked.">{rows.filter((i) => i.status === "scheduled").map(item)}</List>
      <List title="Completed" empty="None yet.">{rows.filter((i) => i.status === "completed").reverse().map(item)}</List>
    </div>
  );
}

const reportState: Record<string, [string, "neutral" | "accent" | "warning" | "success"]> = { drafting: ["Drafting", "neutral"], chair_review: ["With the chair", "accent"], returned: ["Changes asked for", "warning"], submitted: ["Submitted", "success"], endorsed: ["Endorsed", "success"] };
export async function AssessorReports({ viewer }: { viewer: Viewer }) {
  const { db, cases } = await mine(viewer);
  const { data } = await db.from("reports").select("case_id, status, updated_at").order("updated_at", { ascending: false });
  const by = new Map(cases.map((c) => [c.id, c]));
  const rows = (data ?? []).filter((r) => by.has(r.case_id));
  const item = (r: (typeof rows)[number]) => { const c = by.get(r.case_id)!; return <RowLink key={r.case_id} href={`${base}/cases/${c.reference}?tab=report`} title={c.student} detail={`${c.reference} · you're the ${c.role}`} aside={<Badge tone={reportState[r.status][1]}>{reportState[r.status][0]}</Badge>} />; };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assessor · Reports" title="Reports" lead="The writer drafts and the chair reviews. The report is due within a week of the interview." />
      <List title="In progress" empty="No reports to write.">{rows.filter((r) => !["submitted", "endorsed"].includes(r.status)).map(item)}</List>
      <List title="Submitted" empty="None yet.">{rows.filter((r) => ["submitted", "endorsed"].includes(r.status)).map(item)}</List>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Case tabs
// ---------------------------------------------------------------------------
function Levels({ c, k, value, name }: { c: FullCase; k: Criterion; value?: { value_lower: string | null; value_upper: string | null }; name?: string }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {levelsOf(c, k.id).map((l) => {
        const current = l === "lower" ? value?.value_lower : value?.value_upper;
        return (
          <div key={l} role="radiogroup" aria-label={`${k.title}, ${l} level`} className="flex items-center gap-1.5">
            {c.pathway === "competency" ? <span className="w-12 text-[13px] capitalize text-label-2">{l}</span> : null}
            {(["I", "S", "O"] as const).map((v) => <label key={v} title={ratingWords[v]} className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-[14.5px] font-semibold shadow-[inset_0_0_0_1px_var(--separator-strong)] hover:bg-fill-1 has-[:checked]:bg-accent has-[:checked]:text-on-accent has-[:checked]:shadow-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"><input type="radio" name={l} value={v} defaultChecked={current === v} className="sr-only" aria-label={ratingWords[v]} />{v}</label>)}
          </div>
        );
      })}
      {name}
    </div>
  );
}

export function WorksheetTab({ c, viewer, ai }: Ctx) {
  const sheet = c.sheets.find((x) => x.assessor_id === viewer.id);
  const mineOf = (id: string) => c.ratings.find((r) => r.criterion_id === id && r.assessor_id === viewer.id);
  const done = c.criteria.filter((k) => { const r = mineOf(k.id); return r?.value_lower || r?.value_upper; }).length;
  const locked = Boolean(sheet?.submitted_at) || c.stage !== "assessment";
  const map = c.runs.find((r) => r.feature === "evidence_map" && r.status === "done")?.output as Outputs["evidence_map"] | undefined;
  const check = c.runs.find((r) => r.feature === "rating_check" && r.status === "done")?.output as Outputs["rating_check"] | undefined;
  return (
    <div className="space-y-6">
      <Note>{locked ? "Your ratings are submitted, so they can't change. The final ratings are agreed after the interview." : <>Rate on your own. <strong>O</strong>: outstanding. <strong>S</strong>: satisfactory. <strong>I</strong>: not substantiated yet. Nobody sees this until you and the other assessor have both submitted.</>}</Note>
      <AiPanel feature="evidence_map" reference={c.reference} runs={c.runs} enabled={ai("evidence_map")} names={names(c)} />
      <Panel title="Rubric worksheet" aside={<span className="text-[13px] tabular-nums text-label-2">{done} of {c.criteria.length} rated</span>}>
        <ol className="divide-y divide-separator">
          {c.criteria.map((k) => {
            const r = mineOf(k.id);
            const hit = map?.criteria.find((x) => x.code === k.code);
            const sug = check?.criteria.find((x) => x.code === k.code);
            return (
              <li key={k.id} className="py-5 first:pt-0 last:pb-0">
                <p className="text-[15.5px] font-semibold">{criterionLabel(c, k.id)}</p>
                <p className="mt-1 text-[13.5px] leading-[19px] text-label-2">{[k.lower_text, k.upper_text].filter(Boolean).join(" ")}</p>
                {hit ? <p className="mt-1.5 flex items-start gap-2 text-[13px] leading-[18px] text-label-2"><Badge tone="ai">Map</Badge>{hit.coverage === "clear" ? "Addressed" : hit.coverage === "partial" ? "Partly addressed" : "Not found"}{hit.gap ? `. ${hit.gap}` : ""}</p> : null}
                {locked ? <p className="mt-3 flex items-center gap-2 text-[14.5px]">{cells(c, k.id, r).map((v, i) => <strong key={i}>{v ?? "—"}</strong>)}<span className="text-label-2">{r?.note}</span>{sug ? <Badge tone="ai" className="ml-auto">AI: {sug.suggested}</Badge> : null}</p> : (
                  <StepForm action={saveRating} values={{ case: c.id, criterion: k.id }} autosave className="mt-3 space-y-2">
                    <Levels c={c} k={k} value={r} />
                    <Textarea name="note" rows={2} defaultValue={r?.note ?? ""} placeholder="What you saw, and where" aria-label={`Note on ${k.title}`} className="text-[14.5px]" />
                  </StepForm>
                )}
              </li>
            );
          })}
        </ol>
      </Panel>
      {!locked ? (
        <Panel title="Submit your ratings" tone="accent">
          <StepForm action={saveSheet} values={{ case: c.id }} autosave className="grid gap-4 sm:grid-cols-2">
            <Field label="Overall note" className="sm:col-span-2"><Textarea name="note" rows={3} defaultValue={sheet?.overall_note ?? ""} /></Field>
            <Field label="First estimate, lower credits"><Input type="number" name="lower" min={0} max={60} defaultValue={sheet?.estimate_lower ?? 0} /></Field>
            <Field label="First estimate, upper credits"><Input type="number" name="upper" min={0} max={60} defaultValue={sheet?.estimate_upper ?? 0} /></Field>
          </StepForm>
          <StepForm name="submit_ratings" values={{ case: c.id }} className="mt-4 flex flex-wrap items-center gap-3 border-t border-separator pt-4"><Submit disabled={done < c.criteria.length} confirm="Submit your ratings? You can't change them afterwards.">Submit my ratings</Submit>{done < c.criteria.length ? <span className="text-[13.5px] text-label-2">{c.criteria.length - done} left</span> : null}</StepForm>
        </Panel>
      ) : sheet?.submitted_at ? <AiPanel feature="rating_check" reference={c.reference} runs={c.runs} enabled={ai("rating_check")} names={names(c)} /> : null}
    </div>
  );
}

function Questions({ c, viewer, edit }: { c: FullCase; viewer: Viewer; edit: boolean }) {
  const run = c.runs.find((r) => r.feature === "questions" && r.status === "done");
  const suggestions = ((run?.output as Outputs["questions"] | undefined)?.questions ?? []).filter((q) => !c.interviewQuestions.some((x) => x.body === q.body));
  const who = (id: string | null) => c.assessors.find((a) => a.id === id)?.name ?? "";
  return (
    <>
      {suggestions.length && edit ? <Panel title="AI suggestions"><ul className="space-y-3">{suggestions.map((q, i) => { const k = c.criteria.find((x) => x.code === q.criterion_code); return <li key={i} className="flex items-start gap-3 rounded-md bg-ai-subtle p-3.5"><div className="min-w-0 flex-1"><p className="text-[15px] leading-[21px]">{q.body}</p><p className="mt-1 text-[13px] text-label-2">{k ? criterionLabel(c, k.id) : ""} · {q.why}</p></div><StepForm action={addQuestion} values={{ case: c.id, criterion: k?.id, body: q.body, source: "ai" }} quiet><Submit size="sm" variant="bordered" className="h-9"><Plus className="size-4" />Add</Submit></StepForm></li>; })}</ul></Panel> : null}
      <Panel title="Your draft questions" aside={<span className="text-[13px] text-label-2">Only you see these until you&rsquo;ve both submitted</span>}>
        <ul className="divide-y divide-separator">
          {c.interviewQuestions.map((q) => (
            <li key={q.id} className="flex items-start gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1"><p className="text-[15px] leading-[21px]">{q.body}</p><p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-label-2">{criterionLabel(c, q.criterion_id)} · {who(q.author_id)}{q.source === "ai" ? <AiBadge>From AI</AiBadge> : null}</p></div>
              {edit && q.author_id === viewer.id ? <StepForm action={updateQuestion} values={{ question: q.id, action: "delete" }} quiet><Submit size="sm" variant="plain">Remove</Submit></StepForm> : null}
            </li>
          ))}
        </ul>
        {!c.interviewQuestions.length ? <p className="text-[14.5px] text-label-2">None yet.</p> : null}
        {edit ? <StepForm action={addQuestion} values={{ case: c.id }} clear quiet className="mt-4 grid gap-3 border-t border-separator pt-4 sm:grid-cols-[220px_1fr_auto] sm:items-end"><Field label="About"><Select name="criterion"><option value="">General</option>{c.criteria.map((k) => <option key={k.id} value={k.id}>{criterionLabel(c, k.id)}</option>)}</Select></Field><Field label="Question"><Input name="body" required /></Field><Submit variant="neutral">Add</Submit></StepForm> : null}
      </Panel>
    </>
  );
}

export function PrepareTab(ctx: Ctx) {
  const { c, viewer, ai } = ctx;
  const both = c.assessors.length === 2 && c.assessors.every((a) => c.sheets.some((s) => s.assessor_id === a.id && s.submitted_at));
  if (!both) return (
    <div className="space-y-6">
      <Panel><Empty title="The question board opens when you've both submitted" icon={<LockFilled className="size-6" />}>{c.ratedCount === 1 ? "One of you has submitted." : "Neither of you has submitted yet."} Until then you can&rsquo;t see each other&rsquo;s ratings, but you can draft questions here.</Empty></Panel>
      <AiPanel feature="questions" reference={c.reference} runs={c.runs} enabled={ai("questions")} names={names(c)} />
      <Questions c={c} viewer={viewer} edit={c.stage === "assessment"} />
    </div>
  );
  return <QuestionBoard {...ctx} mode="assessor" />;
}

export function AssessorInterviewTab({ c, viewer }: Ctx) {
  if (c.stage === "assessment") return <Panel><Empty title="Not yet" icon={<VideoFilled className="size-6" />}>The advisor books the interview once you&rsquo;re both ready.</Empty></Panel>;
  const i = c.interview;
  const edit = ["interview", "report"].includes(c.stage);
  const script = interviewScript(c);
  const ai = i?.mode === "ai";
  const { taken } = aiAttempts(c);
  return (
    <div className="space-y-6">
      <Panel title={i ? (i.status === "completed" ? "Interview completed" : ai ? (taken ? "AI interview taken: watch it below" : "AI interview: waiting for the student") : "Interview booked") : "Not set up yet"} aside={i ? <Badge tone={i.identity_status === "confirmed" ? "success" : "warning"}>{i.identity_status === "confirmed" ? "Identity confirmed" : "Identity not confirmed"}</Badge> : null}>
        {i ? <Facts items={ai ? [["Window", `Open to the end of ${formatDate(i.window_closes_at ? new Date(Date.parse(i.window_closes_at) - 60_000).toISOString() : null, { weekday: "short", month: "short", day: "numeric" })}, Pacific`], ["Length", `${i.duration_minutes} minutes`], ["How", "The student takes it with the AI interviewer, asking the questions you locked"], ["Identity", i.identity_method ?? "Checked by AI when the student starts"]]
          : [["When", `${formatDateTime(i.scheduled_at)} Pacific`], ["Length", `${i.duration_minutes} minutes`], ["How", i.mode === "built_in" ? "Built-in interview room" : i.mode === "zoom" ? "Zoom" : "Phone"], ["Chair", c.assessors.find((a) => a.role === "chair")?.name ?? "—"]]} /> : <p className="text-[14.5px] text-label-2">The advisor sets it up.</p>}
        {ai && !taken ? <div className="mt-5 border-t border-separator pt-4"><AttemptList c={c} /></div> : null}
      </Panel>
      {ai ? <AiInterviewReview c={c} /> : null}
      <Panel title="Questions and your notes" aside={<span className="text-[13px] text-label-2">Notes are yours until the interview is completed</span>}>
        {script.icebreaker || script.general.length ? <div className="mb-4 rounded-md bg-fill-1 p-3.5 text-[15px] leading-[21px]">{script.icebreaker ? <p><strong>Ice-breaker:</strong> {script.icebreaker.body}</p> : null}{script.general.length ? <><p className="mt-1 font-semibold">General</p><ul className="list-disc space-y-1 pl-5">{script.general.map((q) => <li key={q.id}>{q.body}</li>)}</ul></> : null}</div> : null}
        <ol className="divide-y divide-separator">
          {script.competencies.map(({ k, questions: qs }) => {
            const note = c.notes.find((n) => n.criterion_id === k.id && n.assessor_id === viewer.id);
            const other = c.notes.filter((n) => n.criterion_id === k.id && n.assessor_id !== viewer.id && n.body);
            return (
              <li key={k.id} className="py-4 first:pt-0 last:pb-0">
                <p className="text-[15px] font-semibold">{criterionLabel(c, k.id)}</p>
                {qs.length ? <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px] leading-[21px]">{qs.map((q) => <li key={q.id}><span className="text-label-2">{q.slot === "writer" ? "Writer: " : "Chair: "}</span>{q.body}</li>)}</ul> : null}
                {edit ? <StepForm action={saveNote} values={{ case: c.id, criterion: k.id }} autosave className="mt-2"><Textarea name="body" rows={2} defaultValue={note?.body ?? ""} placeholder="Notes" aria-label={`Notes on ${k.title}`} className="text-[14.5px]" /></StepForm> : note?.body ? <p className="mt-2 text-[14.5px] leading-[21px]"><strong>You:</strong> {note.body}</p> : null}
                {other.map((n) => <p key={n.assessor_id} className="mt-2 text-[14px] leading-[20px] text-label-2"><strong>{c.assessors.find((a) => a.id === n.assessor_id)?.name}:</strong> {n.body}</p>)}
              </li>
            );
          })}
        </ol>
      </Panel>
      {c.stage === "interview" && i ? <Panel title="After the interview" tone="accent"><StepForm name="complete_interview" values={{ case: c.id }}>{ai && !taken ? <p className="mb-3 flex items-center gap-2 text-[14.5px] text-warning"><AlertFilled className="size-4" />The student hasn&rsquo;t taken it yet.</p> : i.identity_status !== "confirmed" ? <p className="mb-3 flex items-center gap-2 text-[14.5px] text-warning"><AlertFilled className="size-4" />The advisor confirms identity first.</p> : null}{ai && taken ? <p className="mb-3 text-[14.5px] text-label-2">Once you&rsquo;ve both watched it and made your notes.</p> : null}<Submit disabled={i.identity_status !== "confirmed" || (ai && !taken)} confirm="Mark the interview completed?">Interview completed</Submit></StepForm></Panel> : null}
    </div>
  );
}

export function ConsensusTab({ c }: Ctx) {
  if (["assessment", "interview"].includes(c.stage)) return <Panel><Empty title="After the interview">You agree the final ratings and the credit to recommend together.</Empty></Panel>;
  const edit = c.stage === "report" && c.report?.status !== "chair_review";
  const done = c.criteria.filter((k) => { const f = c.finals.find((x) => x.criterion_id === k.id); return f?.value_lower || f?.value_upper; }).length;
  return (
    <div className="space-y-6">
      <Panel title="Before and after"><RatingsCompare c={c} finals /></Panel>
      {edit ? (
        <Panel title="Agree the final ratings" aside={<span className="text-[13px] tabular-nums text-label-2">{done} of {c.criteria.length}</span>}>
          <ol className="divide-y divide-separator">{c.criteria.map((k) => { const f = c.finals.find((x) => x.criterion_id === k.id); return <li key={k.id} className="py-4 first:pt-0 last:pb-0"><p className="text-[15px] font-semibold">{criterionLabel(c, k.id)}</p><StepForm action={saveFinal} values={{ case: c.id, criterion: k.id }} autosave className="mt-2 space-y-2"><Levels c={c} k={k} value={f} /><Input name="reason" defaultValue={f?.reason ?? ""} placeholder="Reason, if it changed" aria-label={`Reason for ${k.title}`} className="h-10 text-[14.5px]" /></StepForm></li>; })}</ol>
        </Panel>
      ) : null}
      <Panel title="Recommended credit" tone={edit ? "accent" : undefined}>
        <ScaleNote c={c} />
        {edit ? (
          <StepForm key={c.award?.recommended_at ?? "new"} name="set_award" values={{ case: c.id }} className="mt-5 space-y-4">
            <AwardFields c={c} lower={c.award?.recommended_at ? c.award.recommended_lower : null} upper={c.award?.recommended_at ? c.award.recommended_upper : null} courses={c.award?.recommended_courses ?? []} />
            <Field label="Reasons" hint="Say why if it's outside the scale, or not every course is recommended."><Textarea name="reason" rows={3} defaultValue={c.award?.recommended_reason ?? ""} required /></Field>
            <div className="flex flex-wrap items-center gap-3">
              <Submit>{c.award?.recommended_at ? "Save changes" : "Save recommendation"}</Submit>
              {c.award?.recommended_at ? <span className="inline-flex items-center gap-1.5 text-[14px] text-success"><CheckCircleFilled className="size-4" />Saved {formatWhen(c.award.recommended_at)}{c.report?.status === "drafting" || c.report?.status === "returned" ? " · Next: the writer drafts the report on the Report tab" : ""}</span> : null}
            </div>
          </StepForm>
        ) : c.award?.recommended_at ? <div className="mt-4"><Facts items={[["Recommended", `${c.award.recommended_lower ?? 0} lower, ${c.award.recommended_upper ?? 0} upper${c.award.recommended_courses.length ? ` (${c.award.recommended_courses.join(", ")})` : ""}`], ["Reasons", c.award.recommended_reason || "—"]]} /></div> : null}
      </Panel>
    </div>
  );
}

export function AwardFields({ c, lower, upper, courses }: { c: FullCase; lower?: number | null; upper?: number | null; courses: string[] }) {
  return (
    <>
      {c.pathway === "course" ? <fieldset><legend className="mb-1.5 text-[14px] font-[550]">Courses</legend>{c.courses.map((k) => <label key={k.id} className="flex min-h-10 items-center gap-3 text-[15px]"><input type="checkbox" name="courses" value={k.code} defaultChecked={courses.includes(k.code)} className="size-5 accent-[#c2550a]" />{k.code} {k.title} <span className="text-label-2">{k.credits} credits, {k.level}</span></label>)}</fieldset> : null}
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Lower-level credits" hint={`Room for ${c.room_lower ?? 0}`}><Input type="number" name="lower" min={0} max={c.room_lower ?? 0} defaultValue={lower ?? 0} /></Field><Field label="Upper-level credits" hint={`Room for ${c.room_upper ?? 0}`}><Input type="number" name="upper" min={0} max={c.room_upper ?? 0} defaultValue={upper ?? 0} /></Field></div>
    </>
  );
}

const heads: [string, string, number][] = [["summary", "Summary", 6], ["strengths", "Clear strengths", 7], ["developing", "Progress", 5], ["inconclusive", "Not substantiated", 3], ["courses", "Next learning", 2]];
export function ReportTab({ c, viewer, ai }: Ctx) {
  const r = c.report;
  if (!r) return <Panel><Empty title="After the interview">The writer drafts the report once the final ratings are agreed.</Empty></Panel>;
  const me = c.assessors.find((a) => a.id === viewer.id)?.role;
  const edit = c.stage === "report" && (me === "writer" ? ["drafting", "returned"].includes(r.status) : r.status === "chair_review");
  const run = c.runs.find((x) => x.feature === "report_draft" && x.status === "done");
  const draft = run?.human_action === "used" ? (run.output as Record<string, string>) : null;
  const saved = (r.sections ?? {}) as Record<string, string>;
  return (
    <div className="space-y-6">
      {r.status === "returned" && (r.chair_note || r.office_note) ? <Note tone="warning"><strong>Changes asked for.</strong> {c.decisions.some((d) => d.kind === "report_review" && d.decision === "returned") && r.office_note ? r.office_note : (r.chair_note ?? r.office_note)}</Note> : null}
      {c.stage === "report" && me === "writer" && r.status !== "chair_review" ? <AiPanel feature="report_draft" reference={c.reference} runs={c.runs} enabled={ai("report_draft")} names={names(c)} use="draft" blocked={c.finals.length < c.criteria.length ? "Agree the final ratings first." : null} /> : null}
      <Panel title="Assessment report" aside={<Badge tone={reportState[r.status][1]}>{reportState[r.status][0]}</Badge>}>
        {edit ? (
          <StepForm key={draft ? run!.id : "own"} name={me === "writer" ? "send_to_chair" : "chair"} values={{ case: c.id }} className="space-y-4">
            <p className="text-[14px] text-label-2">The student reads this. Positive, objective and specific, and the story agrees with the ratings.{draft ? " The AI draft is filled in below: change it, then send it." : ""}</p>
            {heads.map(([k, label, rows]) => <Field key={k} label={label}><Textarea name={k} rows={rows} defaultValue={(draft && run!.acted_at && run!.acted_at > r.updated_at ? draft[k] : saved[k]) || draft?.[k] || ""} className="font-serif text-[16px] leading-[25px]" /></Field>)}
            {me === "writer" ? <div className="flex flex-wrap gap-2"><Submit>Send to the chair</Submit><Submit name="step" value="save_report" variant="neutral">Save draft</Submit></div> : (
              <>
                <Field label="Note" hint="Needed if you ask for changes."><Textarea name="note" rows={2} /></Field>
                <div className="flex flex-wrap gap-2"><Submit name="decision" value="submit" confirm="Submit the report? It goes to the advisor and the office.">Submit the report</Submit><Submit name="decision" value="return" variant="neutral">Ask for changes</Submit><Submit name="step" value="save_report" variant="plain">Save my edits</Submit></div>
              </>
            )}
          </StepForm>
        ) : Object.values(saved).some(Boolean) ? <ReportText sections={saved} /> : <p className="text-[14.5px] text-label-2">The writer hasn&rsquo;t started yet.</p>}
      </Panel>
      {c.finals.length ? <Panel title="Final ratings"><RatingTable course={c.pathway === "course"} head={ratingHead(c)} rows={c.criteria.map((k) => ({ code: k.code, title: k.title, cells: cells(c, k.id, c.finals.find((f) => f.criterion_id === k.id)) }))} /></Panel> : null}
    </div>
  );
}
