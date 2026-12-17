import Link from "next/link";
import { Check, FileText } from "lucide-react";
import { AiBadge, Badge, type Tone } from "@/components/ui/badge";
import { CheckCircleFilled, FolderFilled, MessageFilled } from "@/components/ui/filled-icons";
import { Choices, Field, Input, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { Empty, Facts, Panel, Prose } from "@/components/flow/ui";
import { AiPanel } from "@/components/flow/ai-panel";
import { UploadButton } from "@/components/flow/upload";
import { DocFrame, FileView } from "@/components/flow/file-viewer";
import { canView } from "@/lib/flow/files";
import { sendMessage, updateComment } from "@/app/workspace/flow-actions";
import type { Viewer } from "@/lib/auth";
import type { RoleSlug } from "@/lib/roles";
import type { FeatureKey } from "@/lib/ai/types";
import { criterionLabel, names } from "@/lib/flow/guard";
import { scaleRange, type FullCase } from "@/lib/flow/case";
import { answered, creditText, displayOrder, kindLabel, recommendationLabel, requestText, roomInPlan, roundLabel, words } from "@/lib/flow/kinds";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatWhen, initials, plural, timeAgo } from "@/lib/format";

export type Ctx = { c: FullCase; viewer: Viewer; role: RoleSlug; base: string; ai: (f: FeatureKey) => boolean };

// ---------------------------------------------------------------------------
// Comments, messages, results, concerns
// ---------------------------------------------------------------------------
const commentMeta: Record<string, [Tone, string]> = { encourage: ["success", "Keep doing this"], develop: ["info", "Say more"], missing: ["warning", "Missing"] };

/** `bare`: the file is named above the card already (the student's Feedback page), so no file name and no "Mark as done". */
export function CommentCard({ c, comment, mode, link, bare, n }: { c: FullCase; comment: FullCase["comments"][number]; mode: "student" | "advisor" | "read"; link?: boolean; bare?: boolean; n?: number }) {
  const [tone, label] = commentMeta[comment.kind] ?? commentMeta.develop;
  const doc = c.documents.find((d) => d.id === comment.document_id);
  const suggested = comment.state === "suggested";
  return (
    <article className={cn("rounded-md p-4", suggested ? "bg-ai-subtle shadow-[inset_0_0_0_1px_var(--ai-border)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--separator)]", comment.state === "dismissed" && "opacity-55")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {n ? <span aria-label={`Comment ${n}`} className="inline-flex size-[22px] items-center justify-center rounded-full bg-accent text-[12px] font-semibold text-white">{n}</span> : null}
        <Badge tone={tone}>{label}</Badge>
        {comment.source === "ai" && mode !== "student" ? <AiBadge>{suggested ? "AI suggestion" : "From AI, kept"}</AiBadge> : null}
        {comment.state === "dismissed" ? <Badge>Dismissed</Badge> : null}
        {bare && doc ? null : <span className="text-[13px] text-label-2">{doc && link ? <Link className="hover:underline" href={`/workspace/student/portfolio/${doc.id}`}>{doc.title}</Link> : (doc?.title ?? criterionLabel(c, comment.criterion_id))}</span>}
      </div>
      {comment.quote ? <blockquote className="mb-2 border-l-2 border-tangerine-300 pl-3 font-serif text-[15px] leading-[23px] text-label-2">{comment.quote}</blockquote> : null}
      {mode === "advisor" ? (
        <StepForm key={comment.state} action={updateComment} values={{ comment: comment.id }} quiet className="space-y-2">
          <Textarea name="body" rows={2} defaultValue={comment.body} aria-label="Comment" className="text-[14.5px]" />
          <div className="flex flex-wrap gap-2">
            <Submit size="sm" name="action" value="keep" variant={suggested ? "primary" : "neutral"}>{suggested ? "Keep" : "Save"}</Submit>
            {comment.state !== "dismissed" ? <Submit size="sm" name="action" value="dismiss" variant="neutral">Dismiss</Submit> : null}
            <Submit size="sm" name="action" value="delete" variant="plain">Delete</Submit>
          </div>
        </StepForm>
      ) : (
        <p className="text-[15px] leading-[22px]">{comment.body}</p>
      )}
      {mode === "student" && bare ? null : mode === "student" ? (
        <StepForm name="mark_comment" values={{ comment: comment.id, done: String(!comment.resolved) }} quiet className="mt-3">
          <Submit size="sm" variant={comment.resolved ? "plain" : "neutral"}>{comment.resolved ? <><CheckCircleFilled className="size-4 text-success" />Done · undo</> : <><Check className="size-3.5" />Mark as done</>}</Submit>
        </StepForm>
      ) : comment.resolved ? <p className="mt-2 flex items-center gap-1.5 text-[13px] text-success"><CheckCircleFilled className="size-4" />The student marked this done</p> : null}
    </article>
  );
}

export function Messages({ c, viewerId }: { c: FullCase; viewerId: string }) {
  const who = (id: string | null) => (id === c.student?.id ? c.student?.full_name : id === c.advisor?.id ? c.advisor?.full_name : null) ?? "PLAR";
  return (
    <section className="card overflow-hidden" aria-label="Messages">
      {c.messages.length ? (
        <ol className="space-y-4 p-5 sm:p-6">
          {c.messages.map((m) => {
            const mine = m.sender_id === viewerId;
            return (
              <li key={m.id} className={cn("flex gap-3", mine && "flex-row-reverse")}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-fill-1 text-[11px] font-semibold text-label-2">{initials(who(m.sender_id))}</span>
                <div className={cn("max-w-[80%] rounded-[16px] px-4 py-2.5", mine ? "bg-accent-soft" : "bg-surface-2")}><p className="whitespace-pre-line text-[15px] leading-[22px]">{m.body}</p><p className="mt-1 text-[12px] text-label-2">{who(m.sender_id)} · {timeAgo(m.created_at)}</p></div>
              </li>
            );
          })}
        </ol>
      ) : <Empty title="No messages yet" icon={<MessageFilled className="size-6" />} />}
      <StepForm action={sendMessage} values={{ case: c.id }} clear quiet className="border-t border-separator bg-surface-2 p-4">
        <div className="flex items-end gap-2"><Textarea name="body" rows={2} aria-label="Message" placeholder="Write a message" /><Submit>Send</Submit></div>
      </StepForm>
    </section>
  );
}

const concernLabel: Record<string, string> = { integrity: "Authenticity or integrity", wellbeing: "The student's wellbeing", access: "Access or accommodation", disagreement: "Assessors disagree", appeal: "Appeal" };
export { concernLabel };
export function ConcernForm({ c, kinds, label }: { c: FullCase; kinds: string[]; label: string }) {
  return (
    <StepForm name="concern" values={{ case: c.id, ...(kinds.length === 1 ? { kind: kinds[0] } : {}) }} clear className="space-y-3">
      {kinds.length > 1 ? <Field label="About"><Select name="kind">{kinds.map((k) => <option key={k} value={k}>{concernLabel[k]}</option>)}</Select></Field> : null}
      <Field label={kinds[0] === "appeal" ? "Why do you disagree?" : "What happened?"}><Textarea name="detail" rows={3} required /></Field>
      <Submit variant="neutral">{label}</Submit>
    </StepForm>
  );
}

const reportHeads: [string, string][] = [["summary", "Summary"], ["strengths", "Clear strengths"], ["developing", "Progress"], ["inconclusive", "Not substantiated"], ["courses", "Next learning"]];
export function ReportText({ sections }: { sections: Record<string, string> }) {
  return <div className="space-y-5">{reportHeads.filter(([k]) => sections[k]).map(([k, h]) => <div key={k}><h3 className="mb-1 text-[15px] font-semibold">{h}</h3><Prose text={sections[k]} /></div>)}</div>;
}
export const ratingWords: Record<string, string> = { I: "Not substantiated", S: "Satisfactory", O: "Outstanding" };
export const RatingBadge = ({ v }: { v: string | null | undefined }) => (v ? <Badge tone={v === "O" ? "success" : v === "S" ? "info" : "neutral"} className="min-w-8 justify-center">{v}<span className="sr-only"> {ratingWords[v]}</span></Badge> : <span className="text-label-3">—</span>);

export function RatingTable({ rows, course, head }: { rows: { code: string; title: string; cells: (string | null | undefined)[]; note?: string | null }[]; course: boolean; head: string[] }) {
  return (
    <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6">
      <table className="w-full min-w-[280px] text-[14.5px]">
        <thead><tr className="border-b border-separator text-left text-[13px] text-label-2"><th className="py-2 pr-3 font-medium">{course ? "Learning outcome" : "Competency"}</th>{head.map((h) => <th key={h} className="w-20 px-2 py-2 text-center font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.code} className="border-b border-separator last:border-b-0"><td className="py-2.5 pr-3">{course ? <span className="mr-2 font-mono text-[12.5px] text-label-2">{r.code}</span> : null}{r.title}{r.note ? <span className="block text-[13px] leading-[18px] text-label-2">{r.note}</span> : null}</td>{r.cells.map((v, i) => <td key={i} className="px-2 text-center"><RatingBadge v={v} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function ResultSummary({ sections, ratings, course }: { sections: Record<string, string>; ratings: { code: string; title: string; lower: string | null; upper: string | null }[]; course: boolean }) {
  const single = ratings.every((r) => !r.lower || !r.upper);
  return (
    <>
      <Panel title="Assessment report"><ReportText sections={sections} /></Panel>
      <Panel title="Ratings">
        <RatingTable course={course} head={single ? ["Rating"] : ["Lower", "Upper"]} rows={[...ratings].sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true })).map((r) => ({ ...r, cells: single ? [r.lower ?? r.upper] : [r.lower, r.upper] }))} />
        <p className="mt-3 text-[13px] text-label-2">O: outstanding. S: satisfactory. I: not substantiated by the portfolio and interview.</p>
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------------------
// Tabs of a case shared by the staff roles
// ---------------------------------------------------------------------------
export function Activity({ c }: { c: FullCase }) {
  return (
    <Panel title="Activity">
      <ActivityItems events={c.events.slice(0, 10)} />
      {c.events.length > 10 ? <details className="mt-3"><summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Show {c.events.length - 10} more</summary><div className="mt-2"><ActivityItems events={c.events.slice(10)} /></div></details> : null}
    </Panel>
  );
}
function ActivityItems({ events }: { events: FullCase["events"] }) {
  return (
      <ol className="space-y-3">
        {events.map((e) => (
          <li key={e.id} className="flex gap-3">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-fill-1 text-[10.5px] font-semibold text-label-2">{e.actor ? initials(e.actor) : "PL"}</span>
            <div className="min-w-0"><p className="text-[14px] leading-[20px]"><span className="font-medium">{e.title}</span>{e.detail ? <span className="text-label-2"> · {e.detail}</span> : null}</p><p className="text-[12.5px] text-label-2">{e.actor ?? "PLAR"} · {formatWhen(e.occurred_at)}{e.audience !== "everyone" ? " · staff only" : ""}</p></div>
          </li>
        ))}
      </ol>
  );
}

export function CaseFacts({ c }: { c: FullCase }) {
  return (
    <Panel title="At a glance">
      <Facts
        items={[
          ["Student", c.student?.full_name ?? "—"], ["Student number", c.t_id ?? "Not recorded"],
          ["Program", c.program?.name ?? "—"], ["Pathway", c.pathway === "course" ? "Course-based" : "Competency-based"],
          ["Asking for", requestText(c)], ["Room recorded", c.room_lower === null ? "Not checked yet" : creditText(c.room_lower, c.room_upper)],
          ["Advisor", c.advisor?.full_name ?? "None yet"], ["Assessors", c.assessors.length ? c.assessors.map((a) => `${a.name} (${a.role})`).join(", ") : "Not chosen"],
          ["Started", formatDate(c.started_on)], ["Portfolio due", c.due_on ? formatDate(c.due_on) : "—"],
          ["Portfolio", `${c.sections_done} of ${c.sections_total} parts · ${c.evidence_count} evidence`], ["Interview", c.interview ? formatDateTime(c.interview.scheduled_at) : "—"],
        ]}
      />
    </Panel>
  );
}

const planTone: Record<string, [Tone, string]> = { completed: ["neutral", "Completed"], transfer: ["neutral", "Transfer credit"], in_progress: ["warning", "In progress"], remaining: ["info", "Remaining"] };
export function PlanTab({ c, role, ai }: Ctx) {
  const run = c.runs.find((r) => r.feature === "credit_room" && r.status === "done");
  const used = run?.human_action === "used" ? (run.output as { summary?: string } | null) : null;
  const decision = c.decisions.find((d) => d.kind === "credit_room");
  const planned = roomInPlan(c);
  // With no Program Plan table, the AI's count from the Degree Works audit fills the numbers in, for the advisor to check.
  const counted = run?.output as { room_lower?: number; room_upper?: number } | null;
  const fromAudit = !c.plan.length && typeof counted?.room_lower === "number";
  const room = fromAudit ? { lower: counted!.room_lower!, upper: counted!.room_upper ?? 0 } : planned;
  const acting = role === "advisor" && c.stage === "intake" && c.advisor_id;
  const advising = role === "advisor" && c.stage !== "closed" && c.advisor_id;
  return (
    <div className="space-y-6">
      <Panel title="Degree Works audit" tone={acting && !c.degree_works_path ? "accent" : undefined} aside={c.degree_works_at ? <span className="text-[13px] text-label-2">Added {formatDate(c.degree_works_at)}</span> : undefined}>
        {c.degree_works_path ? (
          <div className="space-y-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]"><FileText aria-hidden className="size-5 text-label-3" /><a href={`/api/degree-works?case=${c.id}`} target="_blank" rel="noreferrer" className="font-medium text-accent-text hover:underline">{c.degree_works_name}</a><span className="text-[13px] text-label-2">{(c.degree_works_text ?? "").split(/\s+/).length} words read · the AI check reads this, with names and numbers masked</span></p>
            <details><summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">See the text read from it</summary><pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-sm bg-surface-2 p-3 font-mono text-[12.5px] leading-[18px]">{c.degree_works_text}</pre></details>
            {advising ? <UploadButton endpoint="/api/degree-works" accept=".pdf,.docx,.txt" fields={{ case: c.id }} label="Replace with a newer audit" variant="neutral" /> : null}
          </div>
        ) : advising ? (
          <div className="space-y-3">
            <p className="text-[14.5px] leading-[21px] text-label-2">The student&rsquo;s degree audit from Degree Works: what&rsquo;s done, in progress and still needed. Save it from Degree Works as a PDF and upload it here. <strong className="text-label">Check with AI</strong> then reads it to see whether there&rsquo;s room for this request.</p>
            <UploadButton endpoint="/api/degree-works" accept=".pdf,.docx,.txt" fields={{ case: c.id }} label="Upload Degree Works" variant="primary" />
          </div>
        ) : <p className="text-[14.5px] text-label-2">No Degree Works audit on file.</p>}
      </Panel>
      {acting || run ? <AiPanel feature="credit_room" reference={c.reference} runs={c.runs} enabled={ai("credit_room")} names={names(c)} use="draft" readOnly={!acting} blocked={acting ? null : "The room is already recorded."} /> : null}
      {acting ? (
        <Panel title="Is there room for PLAR credit?" tone="accent">
          <p className="-mt-1 mb-4 text-[14.5px] text-label-2">
            {fromAudit ? <>Counted by AI from the Degree Works audit (check it against the audit): </> : c.plan.length ? <>Counted from the Program Plan: </> : <>No Program Plan or count yet. Upload the Degree Works audit and run <strong className="text-label">Check with AI</strong>, or type the numbers yourself: </>}
            <strong className="text-label">{room.lower} lower-level and {room.upper} upper-level</strong> credits still open for what the student asks for ({c.requested_lower} lower, {c.requested_upper} upper).
          </p>
          <StepForm key={run?.id ?? "none"} name="credit_room" values={{ case: c.id }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Lower-level credits with room"><Input type="number" name="lower" min={0} max={60} defaultValue={room.lower} /></Field><Field label="Upper-level credits with room"><Input type="number" name="upper" min={0} max={60} defaultValue={room.upper} /></Field></div>
            <Field label="Note" hint="Kept on the case. Needed if there's no room."><Textarea key={used ? "ai" : "own"} name="note" rows={3} defaultValue={used?.summary ?? ""} /></Field>
            <div className="flex flex-wrap gap-2"><Submit name="decision" value="room">There is room</Submit><Submit name="decision" value="no_room" variant="destructive" confirm="Close this request because there's no room?">No room</Submit></div>
          </StepForm>
        </Panel>
      ) : decision ? (
        <Panel title="Credit room"><p className="text-[15px]"><strong>{decision.decision === "room" ? `Room for ${creditText(c.room_lower, c.room_upper)}` : "No room"}</strong> · {decision.person?.full_name ?? "Advisor"}, {formatWhen(decision.created_at)}</p>{decision.reason ? <p className="mt-2 font-serif text-[15.5px] leading-[24px]">{decision.reason}</p> : null}</Panel>
      ) : null}
      {c.courses.map((k) => (
        <Panel key={k.id} title={`${k.code} · ${k.title}`} aside={<Badge>{k.credits} credits · {k.level} level</Badge>}>
          <p className="text-[15px] leading-[22px]">{k.description}</p>
          <p className="mb-2 mt-4 text-[13px] font-semibold text-label-2">Learning outcomes</p>
          <ol className="space-y-1.5">{c.criteria.filter((x) => x.course_id === k.id).map((x) => <li key={x.id} className="flex gap-3 text-[14.5px] leading-[21px]"><span className="font-mono text-[12.5px] leading-[21px] text-label-2">{x.code}</span>{x.lower_text || x.upper_text || x.title}</li>)}</ol>
          <p className="mt-4 text-[13px] text-label-2">Recommended first: {k.recommended ?? "nothing listed"}{k.source_url ? <> · <a href={k.source_url} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">Course page</a></> : null}</p>
        </Panel>
      ))}
      <Panel title="Program Plan" aside={<span className="text-[13px] text-label-2">{c.program?.name}</span>}>
        {c.plan.length ? (
          <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6">
            <table className="w-full min-w-[560px] text-[14px]">
              <thead><tr className="border-b border-separator text-left text-[13px] text-label-2"><th className="py-2 pr-3 font-medium">Course</th><th className="px-2 font-medium">Credits</th><th className="px-2 font-medium">Level</th><th className="px-2 font-medium">Area</th><th className="pl-2 font-medium">Status</th></tr></thead>
              <tbody>{c.plan.map((p) => { const asked = c.courses.some((k) => k.code === p.code); const [tone, label] = planTone[p.status] ?? planTone.remaining; return <tr key={p.id} className={cn("border-b border-separator last:border-b-0", asked && "bg-accent-subtle")}><td className="py-2.5 pr-3"><span className="font-medium">{p.code}</span> {p.title}{asked ? <Badge tone="accent" className="ml-2">Asked for</Badge> : null}{p.note ? <span className="block text-[13px] text-label-2">{p.note}</span> : null}</td><td className="px-2 tabular-nums">{p.credits}</td><td className="px-2 capitalize">{p.level}</td><td className="px-2 text-label-2">{p.area}</td><td className="pl-2"><Badge tone={tone}>{label}</Badge></td></tr>; })}</tbody>
            </table>
          </div>
        ) : <p className="text-[14.5px] text-label-2">No Program Plan table on file{c.degree_works_path ? ": the Degree Works audit above stands in for it" : ". Upload the Degree Works audit above, or ask Program Advising for the plan"}.</p>}
      </Panel>
    </div>
  );
}

export function ReadinessTab({ c, role, ai }: Ctx) {
  const answers = (c.questionnaire?.answers ?? {}) as Record<string, boolean>;
  const sent = Boolean(c.questionnaire?.submitted_at);
  const run = c.runs.find((r) => r.feature === "recommendation" && r.status === "done");
  const used = run?.human_action === "used" ? (run.output as { suggestion?: string; draft_note?: string } | null) : null;
  const acting = role === "advisor" && c.stage === "readiness" && sent && !c.recommendation;
  const groups = [...new Set(c.questions.map((q) => q.criterion_code))];
  const resume = c.documents.find((d) => d.kind === "resume");
  const title = (code: string) => c.competencyTitles[code] ?? code;
  return (
    <div className="space-y-6">
      {!sent && c.stage === "readiness" ? <Panel><Empty title="Waiting on the student">The questionnaire and resume haven&rsquo;t been sent yet. You&rsquo;ll get a task when they are.</Empty></Panel> : null}
      {acting || run ? <AiPanel feature="recommendation" reference={c.reference} runs={c.runs} enabled={ai("recommendation")} names={names(c)} use="draft" readOnly={!acting} /> : null}
      {acting ? (
        <Panel title="Your recommendation" tone="accent">
          <StepForm key={used ? run!.id : "own"} name="recommend" values={{ case: c.id }} className="space-y-4">
            <Choices name="recommendation" defaultValue={used?.suggestion} options={[{ value: "proceed", label: "Go ahead", hint: "Ready to build a portfolio" }, { value: "strengthen", label: "Strengthen first", hint: "Worth doing after something specific" }, { value: "not_now", label: "Not now", hint: "Another route would serve them better" }]} />
            <Field label="Note to the student" hint="They see this, and the choice stays theirs."><Textarea name="note" rows={7} defaultValue={used?.draft_note ?? ""} required /></Field>
            <Submit>Send recommendation</Submit>
          </StepForm>
        </Panel>
      ) : c.recommendation ? <Panel title="Recommendation" aside={<Badge tone={c.recommendation === "proceed" ? "success" : "warning"}>{recommendationLabel[c.recommendation]}</Badge>}><p className="whitespace-pre-line font-serif text-[15.5px] leading-[24px]">{c.recommendation_note}</p><p className="mt-3 text-[13.5px] text-label-2">{c.student_choice === "proceed" ? "The student chose to go ahead." : c.student_choice === "decline" ? "The student chose not to go ahead." : "Waiting for the student's choice."}</p></Panel> : null}
      {sent ? (
        <Panel title="Readiness questionnaire" aside={<span className="text-[13px] text-label-2">Sent {formatDate(c.questionnaire!.submitted_at)}</span>}>
          <div className="space-y-1">
            {groups.map((g) => {
              const qs = c.questions.filter((q) => q.criterion_code === g);
              const y = (l: string) => { const x = qs.filter((q) => q.level === l); return `${x.filter((q) => answers[String(q.position)]).length}/${x.length}`; };
              return (
                <details key={g} open className="rounded-sm px-3 open:bg-surface-2"><summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[14.5px] font-medium">{title(g)}<span className="flex gap-2 text-[13px] font-normal tabular-nums text-label-2"><span>Lower {y("lower")}</span><span>Upper {y("upper")}</span></span></summary>
                  <ul className="space-y-1.5 pb-3">{qs.map((q) => <li key={q.position} className="flex justify-between gap-4 text-[14px] leading-[20px]"><span>{q.body}</span><strong className={answers[String(q.position)] ? "text-success" : "text-label-2"}>{answers[String(q.position)] ? "Yes" : "No"}</strong></li>)}</ul></details>
              );
            })}
          </div>
        </Panel>
      ) : null}
      {resume ? (
        <Panel title="Resume" aside={resume.file_path ? <FileView file={{ id: resume.id, name: resume.file_name, mime: resume.mime }} label="Full screen" /> : null}>
          {resume.file_path && canView(resume.mime) ? <DocFrame file={{ id: resume.id, name: resume.file_name, mime: resume.mime }} /> : <Prose text={resume.content} />}
        </Panel>
      ) : null}
    </div>
  );
}


/** The whole portfolio: a list on the left, the chosen part on the right. */
export function PortfolioTab({ c, base, docId, tab = "portfolio", aside }: { c: FullCase; base: string; docId?: string; tab?: string; aside?: (docId: string) => React.ReactNode }) {
  const docs = displayOrder.flatMap((k) => c.documents.filter((d) => d.kind === k).sort((a, b) => k === "demonstration" ? c.criteria.findIndex((x) => x.id === a.criterion_id) - c.criteria.findIndex((x) => x.id === b.criterion_id) : Number(a.evidence_no ?? 0) - Number(b.evidence_no ?? 0)));
  if (!docs.length) return <Panel><Empty title="Nothing added yet">The portfolio appears here as the student builds it.</Empty></Panel>;
  const d = docs.find((x) => x.id === docId) ?? docs[0];
  const k = c.criteria.find((x) => x.id === d.criterion_id);
  // The advisor's comments on this file, newest round first, numbered to match the highlights in the text.
  const rounds = [...c.rounds].reverse();
  const comments = c.comments.filter((x) => x.document_id === d.id && x.state === "kept")
    .sort((a, b) => rounds.findIndex((r) => r.id === a.round_id) - rounds.findIndex((r) => r.id === b.round_id));
  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav aria-label="Parts of the portfolio" className="card max-h-64 self-start overflow-y-auto p-2 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)]">
        {displayOrder.map((kind) => {
          const list = docs.filter((x) => x.kind === kind);
          return list.length ? <div key={kind} className="mb-2"><p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-label-2">{kindLabel(kind)}</p>{list.map((x) => { const n = c.comments.filter((m) => m.document_id === x.id && m.state === "kept").length; return <Link key={x.id} scroll={false} href={`${base}?tab=${tab}&doc=${x.id}`} aria-current={x.id === d.id ? "page" : undefined} className={cn("flex items-center gap-2 rounded-sm px-3 py-1.5 text-[13.5px] leading-[18px]", x.id === d.id ? "bg-accent-soft font-medium text-accent-ink" : "hover:bg-fill-1")}><span className="line-clamp-2 flex-1">{x.evidence_no ? `${x.evidence_no}. ` : ""}{x.title}</span>{n ? <span className="rounded-full bg-fill-2 px-1.5 text-[11px] tabular-nums" title={plural(n, "comment")}>{n}</span> : null}</Link>; })}</div> : null;
        })}
      </nav>
      <div className="min-w-0 space-y-5">
        {comments.length ? (
          <Panel title={`Advisor\u2019s comments on this file (${comments.length})`}>
            <div className="space-y-4">
              {rounds.filter((r) => comments.some((x) => x.round_id === r.id)).map((r) => (
                <div key={r.id}>
                  <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-label-2">{roundLabel[r.kind]}{r.released_at ? ` · released ${formatWhen(r.released_at)}` : " · not released yet"}</p>
                  <div className="grid gap-2.5">{comments.filter((x) => x.round_id === r.id).map((x) => <CommentCard key={x.id} c={c} comment={x} mode="read" bare n={comments.indexOf(x) + 1} />)}</div>
                </div>
              ))}
            </div>
            {d.content && comments.some((x) => x.quote) ? <p className="mt-3 text-[13px] text-label-2">The numbers match the highlighted passages in the text below.</p> : null}
          </Panel>
        ) : null}
        <Panel title={`${d.evidence_no ? `Evidence ${d.evidence_no}. ` : ""}${d.title}`} aside={d.file_path ? <FileView file={{ id: d.id, name: d.file_name, mime: d.mime }} /> : <span className="text-[13px] text-label-2">{words(d.content)} words</span>}>
          {k ? <p className="mb-4 rounded-sm bg-surface-2 px-3.5 py-2.5 text-[13.5px] leading-[20px] text-label-2"><strong className="text-label">{c.pathway === "course" ? `${k.code} ` : ""}{k.title}.</strong> {k.lower_text} {k.upper_text}</p> : null}
          {d.description ? <p className="mb-4 text-[15px] leading-[22px]"><strong>What it is and why:</strong> {d.description}</p> : null}
          {d.content ? <Prose text={d.content} marks={comments.map((x) => x.quote)} numbered /> : <p className="text-[14.5px] text-label-2">{answered(d) ? "No text could be read from this file. Open it to view." : "No text."}</p>}
        </Panel>
        {aside?.(d.id)}
      </div>
    </div>
  );
}

type Doc = FullCase["documents"][number];
const kindRank = (k: string) => { const i = displayOrder.indexOf(k); return i < 0 ? 99 : i; };

/** A round's comments, one box per file in portfolio order (comments on no file come last). `open` is each file's button. */
export function CommentsByFile({ c, comments, mode, open }: { c: FullCase; comments: FullCase["comments"]; mode: "student" | "read"; open: (d: Doc) => React.ReactNode }) {
  const docs = c.documents.filter((d) => comments.some((x) => x.document_id === d.id)).sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.title.localeCompare(b.title));
  const general = comments.filter((x) => !docs.some((d) => d.id === x.document_id));
  if (!comments.length) return null;
  const whose = mode === "student" ? "your " : "";
  const box = (key: string, eyebrow: string, name: string, icon: React.ReactNode, list: typeof comments, action: React.ReactNode) => (
    <section key={key} aria-label={`${eyebrow} ${name}`} className="overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_var(--separator-strong)]">
      <header className="flex flex-wrap items-center gap-3 border-b border-separator bg-surface-2 px-4 py-3">
        {icon}
        <span className="min-w-0 flex-1 basis-52">
          <span className="block text-[12px] font-semibold uppercase tracking-wide text-label-2">{eyebrow}</span>
          <span className="block break-words text-[15.5px] font-semibold">{name}</span>
        </span>
        <span className="ml-auto flex items-center gap-1"><span className="mr-1 text-[13px] text-label-2">{plural(list.length, "comment")}</span>{action}</span>
      </header>
      <div className="grid gap-3 p-3 sm:p-4">{list.map((x) => <CommentCard key={x.id} c={c} comment={x} mode={mode} bare />)}</div>
    </section>
  );
  return (
    <div className="space-y-5">
      {docs.map((d) => box(d.id, `Feedback on ${whose}${kindLabel(d.kind).toLowerCase()}`, d.file_name ?? d.title, <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent-subtle text-accent-ink"><FileText className="size-5" /></span>, comments.filter((x) => x.document_id === d.id), open(d)))}
      {general.length ? box("general", "Feedback on", mode === "student" ? "Your portfolio as a whole" : "The portfolio as a whole", <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-fill-1 text-label-2"><FolderFilled className="size-5" /></span>, general, null) : null}
    </div>
  );
}

/** The advisor's overall note for a round. */
export function RoundNote({ text, student }: { text: string; student?: boolean }) {
  return text ? (
    <div className="rounded-md bg-surface-2 px-4 py-3.5">
      <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-label-2">{student ? "Your advisor’s overall note" : "Advisor’s overall note to the student"}</p>
      <p className="whitespace-pre-line font-serif text-[16px] leading-[26px]">{text}</p>
    </div>
  ) : null;
}

/** Every released round for staff: when it was sent and released, the overall note, and each comment under its file. */
export function FeedbackHistory({ c, base, except }: { c: FullCase; base: string; except?: string }) {
  const rounds = c.rounds.filter((r) => r.status === "released" && r.id !== except).reverse();
  if (!rounds.length) return null;
  return (
    <>{rounds.map((r) => {
      const list = c.comments.filter((x) => x.round_id === r.id && x.state === "kept");
      return (
        <Panel key={r.id} title={roundLabel[r.kind]} aside={<span className="text-[13px] text-label-2">Sent {formatWhen(r.requested_at)} · Released {formatWhen(r.released_at)}</span>}>
          <div className="space-y-5">
            {r.student_note ? <p className="text-[14.5px] leading-[21px] text-label-2"><strong className="text-label">Student&rsquo;s note when sending:</strong> &ldquo;{r.student_note}&rdquo;</p> : null}
            <RoundNote text={r.summary} />
            <CommentsByFile c={c} comments={list} mode="read" open={(d) => (
              <>
                {d.file_path ? <FileView file={{ id: d.id, name: d.file_name, mime: d.mime }} /> : null}
                <Link href={`${base}?tab=portfolio&doc=${d.id}`} className="inline-flex h-8 items-center rounded-full bg-fill-1 px-3.5 text-[13px] font-semibold hover:bg-fill-2">In portfolio</Link>
              </>
            )} />
            {!list.length && !r.summary ? <p className="text-[14.5px] text-label-2">No comments.</p> : null}
          </div>
        </Panel>
      );
    })}</>
  );
}

const checkTone: Record<string, [Tone, string]> = { open: ["neutral", "Open"], ok: ["success", "OK"], issue: ["warning", "Issue noted"] };
export function ChecklistRead({ c }: { c: FullCase }) {
  if (!c.checklist.length) return null;
  return <Panel title="Advisor's final checklist"><ul className="space-y-2.5">{c.checklist.map((i) => <li key={i.key} className="flex items-start justify-between gap-4 text-[14.5px] leading-[21px]"><span>{i.label}{i.note ? <span className="block text-[13px] text-label-2">{i.note}</span> : null}</span><Badge tone={checkTone[i.state][0]}>{checkTone[i.state][1]}</Badge></li>)}</ul></Panel>;
}

export const asksUpper = (c: FullCase) => c.pathway === "competency" && c.requested_upper > 0;
export const asksLower = (c: FullCase) => c.pathway === "competency" && (c.requested_lower > 0 || c.requested_upper === 0);
/** Which levels a criterion is rated at: an outcome at its course's level, a competency at each level asked for. */
export function levelsOf(c: FullCase, criterionId: string): ("lower" | "upper")[] {
  if (c.pathway === "course") { const k = c.criteria.find((x) => x.id === criterionId); return [c.courses.find((x) => x.id === k?.course_id)?.level ?? "lower"]; }
  return [...(asksLower(c) ? ["lower" as const] : []), ...(asksUpper(c) ? ["upper" as const] : [])];
}
export const ratingHead = (c: FullCase) => (c.pathway === "course" ? ["Rating"] : [...(asksLower(c) ? ["Lower"] : []), ...(asksUpper(c) ? ["Upper"] : [])]);
export const cells = (c: FullCase, id: string, r?: { value_lower: string | null; value_upper: string | null }) => levelsOf(c, id).map((l) => (l === "lower" ? r?.value_lower : r?.value_upper));

/** Both assessors' private ratings beside each other, and the final one, with differences marked. */
export function RatingsCompare({ c, finals }: { c: FullCase; finals?: boolean }) {
  const who = c.assessors;
  return (
    <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6">
      <table className="w-full min-w-[560px] text-[14.5px]">
        <thead><tr className="border-b border-separator text-left text-[13px] text-label-2"><th className="py-2 pr-3 font-medium">{c.pathway === "course" ? "Learning outcome" : "Competency"}</th>{who.map((a) => <th key={a.id} className="px-2 text-center font-medium">{a.name}<span className="block text-[12px] font-normal">{a.role}</span></th>)}{finals ? <th className="px-2 text-center font-medium">Final</th> : null}</tr></thead>
        <tbody>
          {c.criteria.map((k) => {
            const per = who.map((a) => c.ratings.find((r) => r.criterion_id === k.id && r.assessor_id === a.id));
            const vals = per.map((r) => cells(c, k.id, r).join("/"));
            const differ = new Set(vals).size > 1;
            const f = c.finals.find((x) => x.criterion_id === k.id);
            return (
              <tr key={k.id} className="border-b border-separator align-top last:border-b-0">
                <td className="py-2.5 pr-3"><span className="font-medium">{c.pathway === "course" ? <span className="mr-2 font-mono text-[12.5px] text-label-2">{k.code}</span> : null}{k.title}</span>{differ ? <Badge tone="warning" className="ml-2">Differ</Badge> : null}
                  <span className="mt-1 block space-y-1">{per.map((r, i) => r?.note ? <span key={i} className="block text-[13px] leading-[18px] text-label-2"><strong>{who[i].name.split(" ")[0]}:</strong> {r.note}</span> : null)}{f?.reason ? <span className="block text-[13px] leading-[18px]"><strong>Final:</strong> {f.reason}</span> : null}</span></td>
                {per.map((r, i) => <td key={i} className="px-2 py-2.5 text-center"><span className="inline-flex gap-1">{cells(c, k.id, r).map((v, j) => <RatingBadge key={j} v={v} />)}</span></td>)}
                {finals ? <td className="px-2 py-2.5 text-center"><span className="inline-flex gap-1">{cells(c, k.id, f).map((v, j) => <RatingBadge key={j} v={v} />)}</span></td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** How the recommended credit compares with the Assessment Scale. */
export function ScaleNote({ c }: { c: FullCase }) {
  const met = (l: "lower" | "upper") => c.criteria.filter((k) => ["S", "O"].includes(String(c.finals.find((f) => f.criterion_id === k.id)?.[l === "lower" ? "value_lower" : "value_upper"] ?? ""))).length;
  if (c.pathway === "course") {
    return <ul className="space-y-1.5">{c.courses.map((k) => { const ks = c.criteria.filter((x) => x.course_id === k.id); const ok = ks.filter((x) => { const f = c.finals.find((y) => y.criterion_id === x.id); return ["S", "O"].includes(String(f?.value_lower ?? f?.value_upper ?? "")); }).length; return <li key={k.id} className="text-[14.5px]"><strong>{k.code}</strong>: {ok} of {ks.length} outcomes rated S or O</li>; })}</ul>;
  }
  return <ul className="space-y-1.5">{(["lower", "upper"] as const).filter((l) => (l === "lower" ? asksLower(c) : asksUpper(c))).map((l) => { const [lo, hi] = scaleRange(met(l), l === "lower" ? c.requested_lower : c.requested_upper); return <li key={l} className="text-[14.5px]"><strong className="capitalize">{l} level</strong>: {met(l)} of 8 rated S or O. The Assessment Scale points to {lo === hi ? lo : `${lo} to ${hi}`} credits.</li>; })}</ul>;
}

export function Decisions({ c }: { c: FullCase }) {
  const label: Record<string, string> = { credit_room: "Credit room", recommendation: "Recommendation", student_choice: "Student's choice", approval: "Approval", assignment: "Assessors assigned", report_review: "Report review", final: "Final decision", release: "Result released", questions: "Interview questions", interview: "Interview" };
  if (!c.decisions.length) return null;
  return <Panel title="Decisions on record"><ol className="space-y-3">{[...c.decisions].reverse().map((d) => <li key={d.id}><p className="text-[14.5px]"><strong>{label[d.kind]}:</strong> {d.decision.replace("_", " ")} <span className="text-label-2">· {d.person?.full_name ?? "PLAR"}, {formatWhen(d.created_at)}</span></p>{d.reason ? <p className="text-[14px] leading-[20px] text-label-2">{d.reason}</p> : null}</li>)}</ol></Panel>;
}
