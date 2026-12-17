import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { UsersFilled } from "@/components/ui/filled-icons";
import { AiPanel } from "@/components/flow/ai-panel";
import { CaseList } from "@/components/flow/case-list";
import { Field, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { Empty, Facts, Meter, Note, PageHeader, Panel, RowLink } from "@/components/flow/ui";
import { QuestionBoard } from "@/components/flow/views/board";
import { List } from "@/components/flow/views/advisor";
import { AwardFields } from "@/components/flow/views/assessor";
import { ChecklistRead, RatingTable, RatingsCompare, ReportText, ScaleNote, cells, concernLabel, ratingHead, type Ctx } from "@/components/flow/views/shared";
import type { Viewer } from "@/lib/auth";
import type { RoleSlug } from "@/lib/roles";
import { listCases } from "@/lib/flow/case";
import { names } from "@/lib/flow/guard";
import { creditText } from "@/lib/flow/kinds";
import { toRows } from "@/lib/flow/rows";
import { createClient } from "@/lib/supabase/server";
import { daysBetween, formatDate, plural, todayISO } from "@/lib/format";

/** Which office steps this role holds (an admin can change this in workflow settings). */
export async function holdings(role: RoleSlug): Promise<(step: string) => boolean> {
  const { data } = await (await createClient()).from("workflow_settings").select("holders").maybeSingle();
  const h = (data?.holders ?? {}) as Record<string, string[]>;
  return (step) => Boolean(h[step]?.includes(role));
}

const tileOf = (role: RoleSlug) => (role === "manager" ? "PLAR Manager" : "PLAR Director");
const NotHeld = ({ step }: { step: string }) => <Note>{step} belongs to another role right now. You can read everything here. An admin can change who holds it.</Note>;

export async function CasesPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const cases = await listCases();
  return <div className="space-y-6"><PageHeader eyebrow={`${tileOf(role)} · All cases`} title="All cases" lead={`${plural(cases.filter((c) => c.stage !== "closed").length, "open case")}, ${cases.filter((c) => c.stage === "closed").length} closed.`} /><CaseList rows={toRows(cases, `/workspace/${role}`)} today={todayISO()} /></div>;
}

export async function ApprovalsPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const [cases, holds] = [await listCases(), await holdings(role)];
  const base = `/workspace/${role}/cases`;
  const waiting = cases.filter((c) => c.stage === "approval");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Approvals`} title="Approvals" lead="Portfolios the advisors have checked. Approving says it's complete enough to assess fairly, not that it earns credit." />
      {!holds("approve") ? <NotHeld step="Approval" /> : null}
      <List title="To approve" empty="Nothing waiting.">{waiting.filter((c) => !c.approved_at).map((c) => <RowLink key={c.id} href={`${base}/${c.reference}?tab=approval`} title={c.student} detail={`${c.reference} · ${c.program} · ${c.advisor} · ${c.evidence_count} evidence`} aside={<Badge tone="warning">{c.daysInStage ? `${plural(c.daysInStage, "day")} waiting` : "Today"}</Badge>} />)}</List>
      <List title="Approved, waiting for assessors" empty="None.">{waiting.filter((c) => c.approved_at).map((c) => <RowLink key={c.id} href={`${base}/${c.reference}?tab=approval`} title={c.student} detail={`${c.reference} · approved ${formatDate(c.approved_at)}`} aside={<Badge tone="accent">Choose assessors</Badge>} />)}</List>
    </div>
  );
}

async function loadAssessors() {
  const db = await createClient();
  const [{ data: profiles }, { data: load }] = await Promise.all([
    db.from("assessor_profiles").select("*, person:profiles(full_name)"),
    db.from("case_assessors").select("assessor_id, role, case:cases!inner(stage, reference)").in("case.stage", ["assessment", "interview", "report"]),
  ]);
  return (profiles ?? []).map((p) => ({ ...p, name: p.person?.full_name ?? "Assessor", load: (load ?? []).filter((l) => l.assessor_id === p.user_id).length })).sort((a, b) => a.load / a.capacity - b.load / b.capacity);
}

export async function AssignPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const [cases, people, holds] = [await listCases(), await loadAssessors(), await holdings(role)];
  const waiting = cases.filter((c) => c.stage === "approval" && c.approved_at);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Assign assessors`} title="Assign assessors" lead="Two assessors each: a chair and a writer. Match expertise and keep the load fair." />
      {!holds("assign") ? <NotHeld step="Choosing assessors" /> : null}
      <List title="Waiting for assessors" empty="Every approved portfolio has its assessors.">{waiting.map((c) => <RowLink key={c.id} href={`/workspace/${role}/cases/${c.reference}?tab=approval`} title={c.student} detail={`${c.reference} · ${c.program} · approved ${formatDate(c.approved_at)}`} aside={<Badge tone="accent">Choose</Badge>} />)}</List>
      <Panel title="Assessors"><ul className="divide-y divide-separator">{people.map((p) => <li key={p.user_id} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[1fr_180px] sm:items-center"><div><p className="text-[15px] font-semibold">{p.name}</p><p className="text-[13.5px] leading-[19px] text-label-2">{p.expertise.join(", ")} · {p.availability}</p></div><div><p className="mb-1 text-[13px] tabular-nums text-label-2">{p.load} of {p.capacity} cases</p><Meter value={p.load} max={p.capacity} label={`${p.name}: ${p.load} of ${p.capacity}`} /></div></li>)}</ul></Panel>
    </div>
  );
}

export async function OfficeReports({ role }: { viewer: Viewer; role: RoleSlug }) {
  const db = await createClient();
  const [cases, holds, { data: reports }] = [await listCases(db), await holdings(role), await db.from("reports").select("case_id, status, logged_at, submitted_at")];
  const r = new Map((reports ?? []).map((x) => [x.case_id, x]));
  const review = cases.filter((c) => c.stage === "review");
  const row = (c: (typeof cases)[number], aside: React.ReactNode) => <RowLink key={c.id} href={`/workspace/${role}/cases/${c.reference}?tab=report`} title={c.student} detail={`${c.reference} · submitted ${formatDate(r.get(c.id)?.submitted_at)}`} aside={aside} />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Reports`} title="Reports to review" lead="Is the report complete, and does the recommended credit match the story?" />
      {!holds("review") ? <NotHeld step="Reviewing reports" /> : null}
      <List title="To review" empty="Nothing waiting.">{review.filter((c) => r.get(c.id)?.logged_at).map((c) => row(c, <Badge tone="warning">Review</Badge>))}</List>
      <List title="Waiting for the advisor to log it" empty="None.">{review.filter((c) => !r.get(c.id)?.logged_at).map((c) => row(c, <Badge>With the advisor</Badge>))}</List>
      <List title="Endorsed" empty="None yet.">{cases.filter((c) => r.get(c.id)?.status === "endorsed").slice(0, 12).map((c) => row(c, <Badge tone="success">Endorsed</Badge>))}</List>
    </div>
  );
}

export async function DecisionsPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const db = await createClient();
  const [cases, holds, { data: awards }] = [await listCases(db), await holdings(role), await db.from("case_awards").select("*")];
  const a = new Map((awards ?? []).map((x) => [x.case_id, x]));
  const waiting = cases.filter((c) => c.stage === "decision");
  const href = (ref: string) => `/workspace/${role}/cases/${ref}?tab=decision`;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Credit decisions`} title="Credit decisions" lead="The final decision on every award. It isn't shown to the student until it's released." />
      {!holds("decide") ? <NotHeld step="The final decision" /> : null}
      <List title="To decide" empty="Nothing waiting.">{waiting.filter((c) => !a.get(c.id)?.decided_at).map((c) => <RowLink key={c.id} href={href(c.reference)} title={c.student} detail={`${c.reference} · ${c.program} · recommended ${creditText(a.get(c.id)?.recommended_lower, a.get(c.id)?.recommended_upper)}`} aside={<Badge tone="warning">Decide</Badge>} />)}</List>
      <List title="Decided, to release" empty="None.">{waiting.filter((c) => a.get(c.id)?.decided_at).map((c) => <RowLink key={c.id} href={href(c.reference)} title={c.student} detail={`${c.reference} · ${creditText(a.get(c.id)?.final_lower, a.get(c.id)?.final_upper)}`} aside={<Badge tone="accent">Release</Badge>} />)}</List>
      <List title="Released" empty="None yet.">{cases.filter((c) => c.released_at).map((c) => { const x = a.get(c.id); const changed = x && (x.final_lower !== x.recommended_lower || x.final_upper !== x.recommended_upper); return <RowLink key={c.id} href={href(c.reference)} title={c.student} detail={`${c.reference} · ${creditText(x?.final_lower, x?.final_upper)} · released ${formatDate(c.released_at)}`} aside={changed ? <Badge tone="info">Changed from recommendation</Badge> : null} />; })}</List>
    </div>
  );
}

export async function ConcernsPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const { data } = await (await createClient()).from("concerns").select("*, person:profiles!concerns_raised_by_fkey(full_name), case:cases(reference, student:profiles!cases_student_id_fkey(full_name))").order("created_at", { ascending: false });
  const item = (k: NonNullable<typeof data>[number]) => (
    <Panel key={k.id} title={concernLabel[k.kind]} aside={<Badge tone={k.status === "resolved" ? "success" : k.status === "in_review" ? "info" : "warning"}>{k.status === "in_review" ? "In review" : k.status === "resolved" ? "Resolved" : "Open"}</Badge>}>
      <p className="text-[13.5px] text-label-2"><Link href={`/workspace/${role}/cases/${k.case?.reference}`} className="font-medium text-accent-text hover:underline">{k.case?.student?.full_name} · {k.case?.reference}</Link> · raised by {k.person?.full_name ?? "someone"}, {formatDate(k.created_at)}</p>
      <p className="mt-2 text-[15.5px] leading-[23px]">{k.detail}</p>
      {k.resolution ? <p className="mt-3 rounded-sm bg-surface-2 px-3.5 py-2.5 text-[14.5px] leading-[21px]"><strong>Resolution:</strong> {k.resolution}</p> : null}
      {role === "director" && k.status !== "resolved" ? <StepForm name="update_concern" values={{ concern: k.id }} className="mt-4 space-y-3 border-t border-separator pt-4"><Field label="How it's being resolved"><Textarea name="resolution" rows={2} defaultValue={k.resolution ?? ""} /></Field><div className="flex flex-wrap gap-2"><Submit name="decision" value="resolved">Resolve</Submit>{k.status === "open" ? <Submit name="decision" value="in_review" variant="neutral">I&rsquo;m looking at it</Submit> : null}</div></StepForm> : null}
    </Panel>
  );
  const open = (data ?? []).filter((k) => k.status !== "resolved");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Concerns and appeals`} title="Concerns and appeals" lead="Integrity, wellbeing, access and disagreements raised on cases, and students' appeals." />
      {open.length ? open.map(item) : <div className="card"><Empty title="Nothing open" /></div>}
      {(data ?? []).some((k) => k.status === "resolved") ? <><h2 className="pt-2 text-[18px] font-semibold">Resolved</h2>{(data ?? []).filter((k) => k.status === "resolved").map(item)}</> : null}
    </div>
  );
}

export async function WorkloadPage({ role }: { viewer: Viewer; role: RoleSlug }) {
  const [cases, people] = [await listCases(), await loadAssessors()];
  const open = cases.filter((c) => c.stage !== "closed");
  const today = todayISO();
  const advisors = [...new Set(open.map((c) => c.advisor).filter((a): a is string => Boolean(a)))].map((name) => {
    const own = open.filter((c) => c.advisor === name);
    const acts = own.filter((c) => ["intake", "feedback", "onboarding", "interview", "credit"].includes(c.stage));
    return { name, total: own.length, feedback: own.filter((c) => c.stage === "feedback").length, acts: acts.length, late: own.filter((c) => c.due_on && c.due_on < today && ["portfolio", "feedback"].includes(c.stage)).length, quiet: own.filter((c) => c.daysInStage >= 14).length };
  }).sort((a, b) => b.total - a.total);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${tileOf(role)} · Team workload`} title="Team workload" lead="Who has what, and where work is waiting." />
      <Panel title="Advisors">
        <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6"><table className="w-full min-w-[560px] text-[14.5px]"><thead><tr className="border-b border-separator text-left text-[13px] text-label-2"><th className="py-2 font-medium">Advisor</th>{["Open cases", "Waiting on them", "To read", "Past due", "Quiet 14+ days"].map((h) => <th key={h} className="px-2 text-right font-medium">{h}</th>)}</tr></thead><tbody>{advisors.map((a) => <tr key={a.name} className="border-b border-separator last:border-b-0"><td className="py-3 font-medium">{a.name}</td><td className="px-2 text-right tabular-nums">{a.total}</td><td className="px-2 text-right tabular-nums">{a.acts}</td><td className="px-2 text-right tabular-nums">{a.feedback}</td><td className="px-2 text-right tabular-nums">{a.late ? <Badge tone="danger">{a.late}</Badge> : 0}</td><td className="px-2 text-right tabular-nums">{a.quiet ? <Badge tone="warning">{a.quiet}</Badge> : 0}</td></tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Assessors"><ul className="grid gap-5 sm:grid-cols-2">{people.map((p) => <li key={p.user_id}><div className="mb-1 flex justify-between gap-3 text-[14.5px]"><span className="font-medium">{p.name}</span><span className="tabular-nums text-label-2">{p.load} of {p.capacity}</span></div><Meter value={p.load} max={p.capacity} label={`${p.name}: ${p.load} of ${p.capacity}`} /><p className="mt-1 text-[13px] text-label-2">{p.expertise.join(", ")}</p></li>)}</ul></Panel>
      <List title="Quiet the longest" empty="Nothing has gone quiet.">{[...open].sort((a, b) => b.daysInStage - a.daysInStage).slice(0, 6).filter((c) => c.daysInStage >= 7).map((c) => <RowLink key={c.id} href={`/workspace/${role}/cases/${c.reference}`} title={c.student} detail={`${c.reference} · ${c.advisor ?? "No advisor"} · last activity ${formatDate(c.updated_at)} (${daysBetween(c.updated_at.slice(0, 10), today)} days ago)`} />)}</List>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Case tabs
// ---------------------------------------------------------------------------
export async function ApprovalTab({ c, role, ai }: Ctx) {
  const [holds, people] = [await holdings(role), await loadAssessors()];
  const at = c.stage === "approval";
  if (["intake", "readiness", "onboarding", "portfolio", "feedback"].includes(c.stage)) return <Panel><Empty title="Not sent for approval yet">It comes here once the student submits the final portfolio and the advisor finishes the checklist.</Empty></Panel>;
  const eligible = people.filter((p) => p.user_id !== c.advisor_id);
  const note = c.events.find((e) => e.title === "Advisor's note for approval");
  return (
    <div className="space-y-6">
      {note?.detail ? <Note><strong>Advisor&rsquo;s note.</strong> {note.detail}</Note> : null}
      <AiPanel feature="approval" reference={c.reference} runs={c.runs} enabled={ai("approval")} names={names(c)} readOnly={!at} />
      {at && !c.approved_at ? (holds("approve") ? <Panel title="Approve for assessment?" tone="accent"><StepForm name="approve" values={{ case: c.id }} className="space-y-3"><Field label="Note" hint="Needed if you return it."><Textarea name="note" rows={3} /></Field><div className="flex flex-wrap gap-2"><Submit name="decision" value="approve">Approve</Submit><Submit name="decision" value="return" variant="neutral">Return to the advisor</Submit></div></StepForm></Panel> : <NotHeld step="Approval" />) : null}
      {at && c.approved_at ? (holds("assign") ? (
        <Panel title="Choose the two assessors" tone="accent">
          <StepForm name="assign" values={{ case: c.id }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">{(["chair", "writer"] as const).map((r) => <Field key={r} label={r === "chair" ? "Chair" : "Writer"}><Select name={r} required defaultValue=""><option value="" disabled>Choose</option>{eligible.map((p) => <option key={p.user_id} value={p.user_id}>{p.name} · {p.load} of {p.capacity}</option>)}</Select></Field>)}</div>
            <ul className="space-y-1.5 text-[14px] leading-[20px]">{eligible.map((p) => <li key={p.user_id}><strong>{p.name}</strong> <span className="text-label-2">{p.expertise.join(", ")} · {p.availability}</span></li>)}</ul>
            <Field label="Why these two (optional)"><Textarea name="note" rows={2} /></Field><Submit>Assign assessors</Submit>
          </StepForm>
        </Panel>
      ) : <NotHeld step="Choosing assessors" />) : null}
      {c.assessors.length ? (
        <Panel title="Assessors" aside={<UsersFilled className="size-5 text-label-3" />}>
          <Facts items={c.assessors.map((a): [string, string] => [a.role === "chair" ? "Chair" : "Writer", a.name])} />
          {c.stage === "assessment" && holds("assign") ? (
            <details className="mt-4 border-t border-separator pt-4">
              <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Change the assessors</summary>
              <StepForm name="reassign" values={{ case: c.id }} className="mt-3 space-y-4">
                <p className="text-[14px] leading-[20px] text-label-2">Swap the chair and writer, or replace one or both. Someone you replace loses their ratings and notes on this case; anyone new gets a task to rate the portfolio. You can change them until both are ready for the interview.</p>
                <div className="grid gap-4 sm:grid-cols-2">{(["chair", "writer"] as const).map((r) => <Field key={r} label={r === "chair" ? "Chair" : "Writer"}><Select name={r} required defaultValue={c.assessors.find((a) => a.role === r)?.id ?? ""}><option value="" disabled>Choose</option>{eligible.map((p) => <option key={p.user_id} value={p.user_id}>{p.name} · {p.load} of {p.capacity}</option>)}</Select></Field>)}</div>
                <Field label="Why they're changing" hint="Kept on the case record."><Textarea name="note" rows={2} required /></Field>
                <Submit variant="neutral" confirm="Change the assessors? Anyone replaced loses their ratings and notes on this case.">Change the assessors</Submit>
              </StepForm>
            </details>
          ) : null}
        </Panel>
      ) : null}
      <ChecklistRead c={c} />
    </div>
  );
}

export async function OfficeQuestionsTab(ctx: Ctx) {
  const { c, role } = ctx;
  const both = c.assessors.length === 2 && c.assessors.every((a) => c.sheets.some((s) => s.assessor_id === a.id && s.submitted_at));
  if (!both) return <Panel><Empty title="Not open yet">The question board opens once both assessors have submitted their ratings. {c.stage === "assessment" ? `${c.ratedCount ?? 0} of 2 have.` : ""}</Empty></Panel>;
  const holds = await holdings(role);
  return <QuestionBoard {...ctx} mode="office" canSettle={holds("settle")} />;
}

export function OfficeRatingsTab({ c }: Ctx) {
  if (!c.ratings.length) return <Panel><Empty title="Still private">{c.stage === "assessment" ? `${c.ratedCount ?? 0} of 2 assessors have submitted. ` : ""}Ratings open once both assessors have submitted.</Empty></Panel>;
  return (
    <div className="space-y-6">
      <Panel title="Ratings, before and after the interview"><RatingsCompare c={c} finals={c.finals.length > 0} /></Panel>
      {c.interviewQuestions.some((q) => q.chosen) ? <Panel title="Questions asked"><ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-[22px]">{c.interviewQuestions.filter((q) => q.chosen).map((q) => <li key={q.id}>{q.body}</li>)}</ul></Panel> : null}
      {c.notes.some((n) => n.body) ? <Panel title="Interview notes"><ul className="space-y-3">{c.notes.filter((n) => n.body).map((n) => <li key={`${n.assessor_id}${n.criterion_id}`} className="text-[14.5px] leading-[21px]"><strong>{c.assessors.find((a) => a.id === n.assessor_id)?.name}</strong> on {c.criteria.find((k) => k.id === n.criterion_id)?.title}: {n.body}</li>)}</ul></Panel> : null}
    </div>
  );
}

export async function OfficeReportTab({ c, role, ai }: Ctx) {
  const holds = await holdings(role);
  const r = c.report;
  if (!r) return <Panel><Empty title="No report yet">You see the report once the chair has submitted it.</Empty></Panel>;
  return (
    <div className="space-y-6">
      <AiPanel feature="report_check" reference={c.reference} runs={c.runs} enabled={ai("report_check")} names={names(c)} />
      {c.award?.recommended_at ? <Panel title="Recommended credit"><p className="font-serif text-[22px] font-semibold">{creditText(c.award.recommended_lower, c.award.recommended_upper)}</p>{c.award.recommended_courses.length ? <p className="text-[15px]">{c.award.recommended_courses.join(", ")}</p> : null}<p className="mb-3 mt-2 text-[15px] leading-[22px] text-label-2">{c.award.recommended_reason}</p><ScaleNote c={c} /></Panel> : null}
      <Panel title="Assessment report"><ReportText sections={(r.sections ?? {}) as Record<string, string>} />{r.chair_note ? <p className="mt-4 text-[14px] text-label-2"><strong>Chair&rsquo;s note:</strong> {r.chair_note}</p> : null}</Panel>
      <Panel title="Final ratings"><RatingTable course={c.pathway === "course"} head={ratingHead(c)} rows={c.criteria.map((k) => { const f = c.finals.find((x) => x.criterion_id === k.id); return { code: k.code, title: k.title, cells: cells(c, k.id, f), note: f?.reason }; })} /></Panel>
      {c.stage === "review" ? (r.logged_at ? (holds("review") ? <Panel title="Your review" tone="accent"><StepForm name="review_report" values={{ case: c.id }} className="space-y-3"><Field label="Note" hint="Needed if you send it back."><Textarea name="note" rows={3} /></Field><div className="flex flex-wrap gap-2"><Submit name="decision" value="endorse">Endorse</Submit><Submit name="decision" value="return" variant="neutral">Send back to the assessors</Submit></div></StepForm></Panel> : <NotHeld step="Reviewing reports" />) : <Note>Waiting for the advisor to log the report.</Note>) : null}
    </div>
  );
}

export async function DecisionTab({ c, role, ai }: Ctx) {
  const holds = await holdings(role);
  const a = c.award;
  if (!a?.recommended_at || !["decision", "credit", "closed"].includes(c.stage)) return <Panel><Empty title="Not ready for a decision">It comes here once the report is endorsed.</Empty></Panel>;
  const concerns = c.concerns.filter((k) => k.status !== "resolved");
  return (
    <div className="space-y-6">
      {concerns.map((k) => <Note key={k.id} tone="warning"><strong>{concernLabel[k.kind]}, {k.status === "open" ? "open" : "in review"}.</strong> {k.detail}</Note>)}
      <AiPanel feature="decision" reference={c.reference} runs={c.runs} enabled={ai("decision")} names={names(c)} />
      <Panel title="Recommended by the assessors"><p className="font-serif text-[22px] font-semibold">{creditText(a.recommended_lower, a.recommended_upper)}</p>{a.recommended_courses.length ? <p className="text-[15px]">{a.recommended_courses.join(", ")}</p> : null}<p className="mb-3 mt-2 text-[15px] leading-[22px] text-label-2">{a.recommended_reason}</p><ScaleNote c={c} /></Panel>
      {!a.decided_at ? (holds("decide") ? (
        <Panel title="Final decision" tone="accent"><StepForm name="decide" values={{ case: c.id }} className="space-y-4"><AwardFields c={c} lower={a.recommended_lower} upper={a.recommended_upper} courses={a.recommended_courses} /><Field label="Reasons" hint="Kept on the case. Say why if it differs from the recommendation."><Textarea name="reason" rows={3} required /></Field><Submit confirm="Record this as the final decision?">Record the decision</Submit></StepForm></Panel>
      ) : <NotHeld step="The final decision" />) : (
        <Panel title="Final decision" tone={c.stage === "decision" ? "accent" : undefined}>
          <p className="font-serif text-[22px] font-semibold">{creditText(a.final_lower, a.final_upper)}</p>{a.final_courses.length ? <p className="text-[15px]">{a.final_courses.join(", ")}</p> : null}<p className="mt-2 text-[15px] leading-[22px] text-label-2">{a.final_reason}</p>
          {c.stage === "decision" ? (holds("release") ? <StepForm name="release" values={{ case: c.id }} className="mt-4 border-t border-separator pt-4"><p className="mb-3 text-[14.5px] text-label-2">The student sees the report, the ratings and the credit straight away.</p><Submit confirm="Release the result to the student?">Release the result</Submit></StepForm> : <div className="mt-4"><NotHeld step="Releasing results" /></div>) : <p className="mt-3 text-[14px] text-label-2">Released {formatDate(c.released_at)}</p>}
        </Panel>
      )}
    </div>
  );
}
