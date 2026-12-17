import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Check, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CalendarFilled, CheckCircleFilled, FolderFilled, MessageFilled, VideoFilled } from "@/components/ui/filled-icons";
import { Field, Input, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { UploadButton } from "@/components/flow/upload";
import { DocFrame, FileView } from "@/components/flow/file-viewer";
import { canView } from "@/lib/flow/files";
import { ResumeChoice } from "@/components/flow/resume-choice";
import { SectionUploader, type SectionFile } from "@/components/flow/section-uploader";
import { Empty, Facts, Meter, Note, PageHeader, Panel, Prose } from "@/components/flow/ui";
import { CommentCard, CommentsByFile, ConcernForm, Messages, ResultSummary, RoundNote } from "@/components/flow/views/shared";
import { loadCatalog } from "@/lib/flow/catalog";
import { StartCase } from "@/components/flow/start-case";
import { StudentInterview } from "@/components/flow/student-interview";
import { readChecks } from "@/lib/interview/checks";
import { deleteDocument, loadSamples, saveAnswers } from "@/app/workspace/flow-actions";
import type { Viewer } from "@/lib/auth";
import { loadCase, type FullCase } from "@/lib/flow/case";
import { answered, creditText, kindInfo, kindLabel, kindOrder, legacyInfo, recommendationLabel, requestText, roundLabel } from "@/lib/flow/kinds";
import { createClient } from "@/lib/supabase/server";
import { daysBetween, dueLabel, formatDate, formatDateTime, formatWhen, plural, todayISO } from "@/lib/format";

const base = "/workspace/student";

/** The student's case: the open one, or else the latest. */
export async function myCase(viewer: Viewer): Promise<FullCase | null> {
  const db = await createClient();
  const { data } = await db.from("cases").select("reference, stage, created_at").eq("student_id", viewer.id).order("created_at", { ascending: false });
  const row = data?.find((c) => c.stage !== "closed") ?? data?.[0];
  return row ? loadCase(row.reference) : null;
}

const NoCase = ({ title }: { title: string }) => (
  <div className="space-y-6">
    <PageHeader eyebrow="Student" title={title} />
    <div className="card"><Empty title="Nothing here yet" icon={<FolderFilled className="size-6" />}>This opens once you&rsquo;ve asked to start PLAR.</Empty><div className="-mt-4 flex justify-center pb-8"><ButtonLink href={`${base}/readiness`}>Start PLAR</ButtonLink></div></div>
  </div>
);

// ---------------------------------------------------------------------------
// Readiness: start, questionnaire, resume, recommendation, onboarding
// ---------------------------------------------------------------------------
export async function ReadinessPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  const db = await createClient();
  if (!c || (c.stage === "closed" && c.closed_reason !== "completed")) {
    const catalog = await loadCatalog(db);
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Student · Readiness" title="Start PLAR" lead="PLAR gives credit for what you've learned outside university. Tell us what you'd like to ask for, and an advisor checks there's room in your program." />
        {c ? <Note>{c.closed_reason === "no_room" ? "Your last request closed because there was no room for credit in your program." : "You chose not to go ahead last time. You can ask again whenever you like."}</Note> : null}
        <Panel title="What would you like credit for?"><StartCase {...catalog} /></Panel>
      </div>
    );
  }
  const resume = c.documents.find((d) => d.kind === "resume");
  const resumeFile = resume?.file_path ? { id: resume.id, name: resume.file_name, mime: resume.mime } : null;
  const answers = (c.questionnaire?.answers ?? {}) as Record<string, boolean>;
  const count = Object.keys(answers).length;
  const sent = Boolean(c.questionnaire?.submitted_at);
  const demo = viewer.email === "student@demo.test";
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · Readiness" title="Getting ready" lead={`You're asking for ${requestText(c)} in ${c.program?.name}.`} />

      <ol className="grid gap-3 sm:grid-cols-4">
        {([["Room in your program", c.stage !== "intake"], ["Questionnaire and resume", sent], ["Advisor's recommendation", Boolean(c.recommendation)], ["Fee, registration, statement", !["intake", "readiness", "onboarding"].includes(c.stage)]] as const).map(([label, done], i) => (
          <li key={label} className="card flex items-center gap-3 p-4">
            <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${done ? "bg-accent text-on-accent" : "bg-fill-1 text-label-2"}`}>{done ? <Check className="size-4" aria-label="Done" /> : i + 1}</span>
            <span className="text-[14px] font-medium leading-[18px]">{label}</span>
          </li>
        ))}
      </ol>

      {c.stage === "intake" ? <Panel><Empty title="Your advisor is checking your program" icon={<CheckCircleFilled className="size-6" />}>{c.advisor ? `${c.advisor.full_name} is comparing your Program Plan with what you're asking for.` : "An advisor will pick this up."} You don&rsquo;t need to do anything yet.</Empty></Panel> : null}

      {c.stage === "readiness" && sent && !c.recommendation ? <Note>{c.advisor ? `${c.advisor.full_name} is` : "Your advisor is"} reading your questionnaire and resume, and will send you a recommendation here.</Note> : null}

      {c.recommendation ? (
        <Panel title="Your advisor's recommendation" tone={c.stage === "readiness" ? "accent" : undefined} aside={<Badge tone={c.recommendation === "proceed" ? "success" : "warning"}>{recommendationLabel[c.recommendation]}</Badge>}>
          <p className="whitespace-pre-line font-serif text-[16px] leading-[26px]">{c.recommendation_note}</p>
          {c.stage === "readiness" ? (
            <ResumeChoice caseId={c.id} resume={resumeFile} changed={Boolean(resume?.file_path && c.recommended_at && resume.updated_at > c.recommended_at)} />
          ) : <p className="mt-4 text-[14px] text-label-2">{c.student_choice === "proceed" ? "You continued with your submission." : "You withdrew this request."}</p>}
        </Panel>
      ) : null}

      {c.stage === "onboarding" ? (
        <Panel title="Before your portfolio opens" tone="accent">
          <p className="text-[15px] leading-[23px]">Here&rsquo;s what happens next:</p>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-[15px] leading-[23px] marker:text-label-3">
            <li><strong className="font-semibold">PLAR fee.</strong> Your advisor sends you the payment details. {c.fee_paid_at ? <span className="text-success">Received {formatDate(c.fee_paid_at)}.</span> : "Pay it with TRU, and your advisor confirms when it arrives."}</li>
            <li><strong className="font-semibold">Registration.</strong> Once your fee is in, your advisor registers you for PLAR with Records. {c.registered_at ? <span className="text-success">Done {formatDate(c.registered_at)}.</span> : null}</li>
            <li><strong className="font-semibold">Statement of Authenticity.</strong> {c.statement_signed_at ? <span className="text-success">Signed {formatDate(c.statement_signed_at)} as {c.statement_name}.</span> : "Sign it below to say you\u2019ve read these steps and that your portfolio will be your own work."}</li>
            <li><strong className="font-semibold">Your portfolio opens.</strong> When all three are done, you can start building your portfolio here.</li>
          </ul>
          {!c.statement_signed_at ? (
            <StepForm name="sign" values={{ case: c.id }} className="mt-5 space-y-4 border-t border-separator pt-5">
              <p className="font-serif text-[16px] leading-[25px]">I acknowledge the steps above: the PLAR fee, and my registration once the fee is paid. I confirm that my portfolio will be my own work, that it will describe my own experience and learning truthfully, and that I have permission to include the evidence in it. I understand the portfolio may be checked.</p>
              <Field label="Type your full name to sign" hint={`Exactly as on your account: ${c.student?.full_name}`}><Input name="name" autoComplete="off" required /></Field>
              <Submit>Sign the statement</Submit>
            </StepForm>
          ) : null}
        </Panel>
      ) : null}

      {c.stage !== "intake" ? (
        <>
          <Panel title="Resume" aside={resume ? <Badge tone="success" icon={<CheckCircleFilled />}>Added</Badge> : <Badge tone="warning">Needed</Badge>}>
            <p className="text-[14.5px] text-label-2">{kindInfo.resume.about}</p>
            <p className="mb-4 mt-1 text-[14.5px] text-label-2"><strong className="font-semibold text-label">Word (.docx) or PDF only</strong>, up to 20 MB.</p>
            <div className="flex flex-wrap items-start gap-2">
              {resumeFile ? <FileView file={resumeFile} label="View your resume" size="md" /> : resume ? <ButtonLink href={`${base}/portfolio/${resume.id}`} variant="neutral" size="sm" className="h-10 px-4 text-[14px]">Open your resume</ButtonLink> : null}
              {!sent ? <UploadButton fields={{ case: c.id, kind: "resume", title: "Resume", doc: resume?.id }} accept=".docx,.pdf" label={resume ? "Replace with a new file" : "Upload your resume"} variant="secondary" /> : null}
            </div>
          </Panel>

          <Panel title="Readiness questionnaire" aside={sent ? <Badge tone="success" icon={<CheckCircleFilled />}>Sent {formatDate(c.questionnaire!.submitted_at)}</Badge> : <span className="text-[13px] tabular-nums text-label-2">{count} of {c.questions.length} answered</span>}>
            {!sent ? <p className="mb-4 text-[14.5px] leading-[21px] text-label-2">Answer yes or no. There&rsquo;s no pass mark: it helps you and your advisor see where your learning is strongest. Your answers save as you go. <em>Sample questions, until the department&rsquo;s own are added.</em></p> : null}
            <Questionnaire c={c} answers={answers} locked={sent || c.stage !== "readiness"} />
            {!sent && c.stage === "readiness" ? (
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-separator pt-5">
                <StepForm name="submit_questionnaire" values={{ case: c.id }}><Submit disabled={count < c.questions.length || !resume}>Send to your advisor</Submit></StepForm>
                {count < c.questions.length || !resume ? <p className="text-[13.5px] text-label-2">{[count < c.questions.length ? plural(c.questions.length - count, "question") + " left" : "", !resume ? "resume needed" : ""].filter(Boolean).join(", ")}</p> : null}
                {demo ? <StepForm action={loadSamples} values={{ case: c.id, what: "readiness" }} className="sm:ml-auto"><Submit variant="plain">Fill with the case study</Submit></StepForm> : null}
              </div>
            ) : null}
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function Questionnaire({ c, answers, locked }: { c: FullCase; answers: Record<string, boolean>; locked: boolean }) {
  const groups = [...new Set(c.questions.map((q) => q.criterion_code))];
  return (
    <StepForm key={Object.keys(answers).length ? "filled" : "empty"} action={saveAnswers} values={{ case: c.id }} autosave={!locked} className="space-y-2">
      {groups.map((g, gi) => {
        const qs = c.questions.filter((q) => q.criterion_code === g);
        const done = qs.filter((q) => String(q.position) in answers).length;
        return (
          <details key={g} open={!locked && gi === groups.findIndex((x) => c.questions.some((q) => q.criterion_code === x && !(String(q.position) in answers)))} className="rounded-md bg-surface-2 px-4">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2 text-[15px] font-semibold">{qs[0] ? c.competencyTitles[g] ?? g : g}<span className="text-[13px] font-normal tabular-nums text-label-2">{locked ? `${qs.filter((q) => answers[String(q.position)]).length} yes of ${qs.length}` : `${done} of ${qs.length}`}</span></summary>
            <ul className="divide-y divide-separator pb-2">
              {qs.map((q) => (
                <li key={q.position} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <p id={`q${q.position}`} className="text-[14.5px] leading-[20px]">{q.body}</p>
                  <div role="radiogroup" aria-labelledby={`q${q.position}`} className="flex shrink-0 gap-1.5">
                    {(["yes", "no"] as const).map((v) => (
                      <label key={v} className="inline-flex h-9 cursor-pointer items-center rounded-full bg-surface px-4 text-[14px] font-medium capitalize shadow-[inset_0_0_0_1px_var(--separator-strong)] has-[:checked]:bg-accent has-[:checked]:text-on-accent has-[:checked]:shadow-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                        <input type="radio" name={`q${q.position}`} value={v} disabled={locked} defaultChecked={String(q.position) in answers && answers[String(q.position)] === (v === "yes")} className="sr-only" />{v}
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </StepForm>
  );
}
// ---------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------
export async function PortfolioPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  if (!c) return <NoCase title="My portfolio" />;
  if (["intake", "readiness", "onboarding"].includes(c.stage)) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Student · My portfolio" title="My portfolio" />
        <div className="card"><Empty title="Your portfolio isn't open yet" icon={<Lock className="size-5" />}>It opens once your program has room for credit, you&rsquo;ve chosen to go ahead, and the fee, registration and statement are in.</Empty><div className="-mt-4 flex justify-center pb-8"><ButtonLink href={`${base}/readiness`}>See where you are</ButtonLink></div></div>
      </div>
    );
  }
  const open = c.stage === "portfolio";
  const required = kindOrder;
  const complete = required.filter((k) => c.documents.some((d) => d.kind === k && answered(d)));
  const hadDetailed = c.rounds.some((r) => r.kind === "detailed" && r.status === "released");
  const hadSecond = c.rounds.some((r) => r.kind === "second" && r.status === "released");
  const demo = viewer.email === "student@demo.test";
  const weeks = c.due_on ? Math.ceil(daysBetween(todayISO(), c.due_on) / 7) : null;
  const ext = c.extensions[0];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · My portfolio" title="My portfolio" lead={open ? "Add each part as a PDF (your resume can also be Word): drag files onto a part, or click to choose them. Show what you learned, not only what you did." : c.stage === "feedback" ? (c.submitted_at ? "Your final portfolio is submitted. Your advisor is doing the last check." : "Your advisor is reading it, so it's locked for now.") : "Your portfolio is submitted."} />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px]"><strong>{complete.length} of {required.length}</strong> parts added</p>
          {c.due_on && open ? <Badge tone={weeks !== null && weeks <= 3 ? "warning" : "neutral"} icon={<CalendarFilled />}>{dueLabel(c.due_on)}{weeks !== null && weeks > 1 ? ` · ${weeks} weeks left` : ""}</Badge> : null}
        </div>
        <div className="mt-3"><Meter value={complete.length} max={required.length} label="Parts added" /></div>
        {demo && open ? (
          <StepForm action={loadSamples} values={{ case: c.id, what: "portfolio" }} className="mt-4 flex flex-wrap items-center gap-3 border-t border-separator pt-4">
            <Submit variant="secondary">Fill with the case study</Submit><span className="text-[13.5px] text-label-2">Adds the sample portfolio&rsquo;s text to every part, so you don&rsquo;t have to upload files.</span>
          </StepForm>
        ) : null}
      </Panel>

      {kindOrder.map((kind, i) => <KindPanel key={kind} c={c} kind={kind} n={i + 1} open={open} />)}
      <OlderParts c={c} open={open} />

      {open ? (
        <Panel title="Send your portfolio" tone="accent">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-[15px] font-semibold">Ask for feedback</p>
              <p className="mt-1 text-[14px] leading-[20px] text-label-2">You get two rounds: a detailed one, then a shorter one. {hadSecond ? "You've had both." : hadDetailed ? "Your next one is the shorter round." : "Your next one is the detailed round. You can send it before everything is finished."}</p>
              {!hadSecond ? (
                <StepForm name="request_feedback" values={{ case: c.id }} className="mt-3 space-y-3">
                  <Textarea name="note" rows={2} aria-label="Note to your advisor" placeholder="Anything you'd like your advisor to look at? (optional)" />
                  <Submit variant={complete.length >= required.length && hadDetailed ? "secondary" : "primary"} confirm="Send to your advisor? Your sections lock until the feedback comes back.">Send for feedback</Submit>
                </StepForm>
              ) : null}
            </div>
            <div>
              <p className="text-[15px] font-semibold">Submit your final portfolio</p>
              <p className="mt-1 text-[14px] leading-[20px] text-label-2">When it&rsquo;s the portfolio you want assessed. {complete.length < required.length ? `Still to add: ${required.filter((k) => !complete.includes(k)).map((k) => kindInfo[k].label.toLowerCase()).join(", ")}.` : ""}</p>
              <StepForm name="submit_final" values={{ case: c.id }} className="mt-3"><Submit variant={hadDetailed && complete.length >= required.length ? "primary" : "neutral"} disabled={complete.length < required.length} confirm="Submit this as your final portfolio?">Submit final portfolio</Submit></StepForm>
            </div>
          </div>
        </Panel>
      ) : null}

      {["portfolio", "feedback"].includes(c.stage) ? (
        <Panel title="Need more time?">
          {ext ? <p className="text-[14.5px]">You asked for {plural(ext.weeks, "more week")}. <Badge tone={ext.status === "approved" ? "success" : ext.status === "declined" ? "danger" : "warning"}>{ext.status === "requested" ? "Waiting for your advisor" : ext.status}</Badge></p> : (
            <StepForm name="request_extension" values={{ case: c.id }} className="grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end">
              <Field label="Weeks"><Select name="weeks" defaultValue="4">{[2, 4, 6, 8, 12].map((w) => <option key={w} value={w}>{w} weeks</option>)}</Select></Field>
              <Field label="Why"><Input name="reason" required /></Field>
              <Submit variant="neutral">Ask for an extension</Submit>
            </StepForm>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

function KindPanel({ c, kind, n, open }: { c: FullCase; kind: string; n: number; open: boolean }) {
  const info = kindInfo[kind];
  const docs = c.documents.filter((d) => d.kind === kind).sort((a, b) => Number(a.evidence_no ?? 0) - Number(b.evidence_no ?? 0) || a.created_at.localeCompare(b.created_at));
  const files: SectionFile[] = docs.map((d) => ({
    id: d.id, title: d.title, fileName: d.file_name, mime: d.mime, bytes: d.bytes, locked: d.locked, href: `${base}/portfolio/${d.id}`,
    comments: c.comments.filter((x) => x.document_id === d.id && !x.resolved && x.kind !== "encourage").length,
  }));
  const added = docs.some(answered);
  return (
    <Panel title={`${n}. ${info.label}`} aside={added ? <Badge tone="success" icon={<CheckCircleFilled />}>{info.limit > 1 ? plural(docs.length, "file") : "Added"}</Badge> : <Badge tone="warning">Needed</Badge>}>
      {info.guide ? (
        <div className="-mt-1 mb-5 max-w-[72ch] space-y-2.5 text-[15px] leading-[23px] text-label-2">{info.guide.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}</div>
      ) : <p className="-mt-1 mb-4 max-w-[72ch] text-[15px] leading-[23px] text-label-2">{info.about}</p>}
      <SectionUploader caseId={c.id} kind={kind} limit={info.limit} accept={info.accept} types={info.types} files={files} editable={open} />
    </Panel>
  );
}

/** Parts from before the portfolio changed (table of contents and so on): still readable, and the student can remove them. */
function OlderParts({ c, open }: { c: FullCase; open: boolean }) {
  const docs = c.documents.filter((d) => legacyInfo[d.kind]);
  if (!docs.length) return null;
  return (
    <Panel title="From the earlier portfolio format">
      <p className="-mt-1 mb-3 text-[14.5px] text-label-2">The portfolio no longer has these parts. Your advisor can still read them{open ? ", and you can delete them" : ""}.</p>
      <SectionUploader caseId={c.id} kind="legacy" limit={0} accept="" types="" editable={open}
        files={docs.map((d) => ({ id: d.id, title: kindLabel(d.kind), fileName: d.file_name, mime: d.mime, bytes: d.bytes, locked: d.locked, comments: 0, href: `${base}/portfolio/${d.id}` }))} />
    </Panel>
  );
}

/** One file of the portfolio: read it, replace or delete it, and see the advisor's comments on it. */
export async function PortfolioItem({ viewer, item }: { viewer: Viewer; item: string; search?: Record<string, string | undefined> }) {
  const c = await myCase(viewer);
  if (!c) notFound();
  const d = c.documents.find((x) => x.id === item);
  if (!d) redirect(`${base}/portfolio`);
  const info = kindInfo[d.kind];
  const editable = !d.locked && Boolean(info) && (c.stage === "portfolio" || (d.kind === "resume" && ["readiness", "onboarding"].includes(c.stage)));
  const comments = c.comments.filter((x) => x.document_id === d.id);
  const back = d.kind === "resume" && ["readiness", "onboarding"].includes(c.stage) ? `${base}/readiness` : `${base}/portfolio`;
  const file = d.file_path ? { id: d.id, name: d.file_name, mime: d.mime } : null;
  return (
    <div className="space-y-6">
      <Link href={back} className="inline-flex min-h-9 items-center text-[14px] font-medium text-accent-text hover:underline">← {back.endsWith("readiness") ? "Getting ready" : "My portfolio"}</Link>
      <PageHeader eyebrow={kindLabel(d.kind)} title={d.file_name ?? d.title} lead={info?.about} />
      <div className={comments.length ? "grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : ""}>
        <Panel title="The file" aside={file ? <FileView file={file} label="Full screen" /> : null}>
          {file && canView(file.mime) ? <DocFrame file={file} /> : d.content ? <Prose text={d.content} marks={comments.map((x) => x.quote)} /> : <p className="text-[15px] text-label-2">{d.description || "Nothing here yet."}</p>}
          {editable ? (
            <div className="mt-5 flex flex-wrap items-start gap-2 border-t border-separator pt-5">
              <UploadButton fields={{ case: c.id, kind: d.kind, doc: d.id, title: d.title }} accept={info!.accept} label={d.file_path ? "Replace the file" : "Upload a file"} variant="neutral" />
              <StepForm action={deleteDocument} values={{ doc: d.id }} className="ml-auto"><Submit variant="plain" className="text-danger">Delete</Submit></StepForm>
            </div>
          ) : null}
        </Panel>
        {comments.length ? <section aria-label="Comments" className="space-y-3"><h2 className="text-[16px] font-semibold">Your advisor&rsquo;s comments</h2>{comments.map((x) => <CommentCard key={x.id} c={c} comment={x} mode="student" />)}</section> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function FeedbackPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  if (!c) return <NoCase title="Feedback" />;
  const released = [...c.rounds].filter((r) => r.status === "released").reverse();
  const waiting = c.rounds.find((r) => r.status === "requested");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · Feedback" title="Feedback" lead="Your advisor guides, and doesn't grade. Each comment sits under the file it's about. When you've made your changes, update your portfolio." />
      {waiting ? <Note>{roundLabel[waiting.kind]}: sent {formatWhen(waiting.requested_at)}. Your advisor is reading it.</Note> : null}
      {!released.length && !waiting ? <div className="card"><Empty title="No feedback yet" icon={<MessageFilled className="size-6" />}>You get two rounds. Send your portfolio for the first one when you&rsquo;re ready.</Empty></div> : null}
      {released.map((r) => {
        const list = c.comments.filter((x) => x.round_id === r.id);
        const files = new Set(list.map((x) => x.document_id).filter(Boolean)).size;
        return (
          <Panel key={r.id} title={roundLabel[r.kind]} aside={<span className="text-[13px] text-label-2">Released {formatWhen(r.released_at)}{list.length ? ` · ${plural(list.length, "comment")}${files ? ` on ${plural(files, "file")}` : ""}` : ""}</span>}>
            <div className="space-y-5">
              <RoundNote text={r.summary} student />
              <CommentsByFile c={c} comments={list} mode="student" open={(d) => d.file_path ? <FileView file={{ id: d.id, name: d.file_name, mime: d.mime }} label="View file" /> : <Link href={`${base}/portfolio/${d.id}`} className="inline-flex h-8 items-center rounded-full bg-fill-1 px-3.5 text-[13px] font-semibold hover:bg-fill-2">Open</Link>} />
            </div>
          </Panel>
        );
      })}
      {released.length ? (
        <Panel tone="accent">
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-semibold">Ready to make your changes?</h2>
              <p className="mt-1 text-[14.5px] text-label-2">{c.stage === "portfolio" ? "Open your portfolio to replace any of these files with your updated version, or add new ones." : "Your portfolio is with your advisor now, so files can't be changed until it comes back to you."}</p>
            </div>
            {c.stage === "portfolio" ? <ButtonLink href={`${base}/portfolio`}>Update my portfolio<ArrowRight className="size-4" /></ButtonLink> : <ButtonLink href={`${base}/portfolio`} variant="neutral">View my portfolio</ButtonLink>}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

/** Whether an AI interview's window is open now (a plain function: pages render once per request). */
function aiWindow(i: NonNullable<FullCase["interview"]>) {
  const now = Date.now();
  return { open: now >= Date.parse(i.scheduled_at) && !!i.window_closes_at && now < Date.parse(i.window_closes_at), last: i.window_closes_at ? new Date(Date.parse(i.window_closes_at) - 60_000).toISOString() : null };
}

export async function InterviewPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  if (!c) return <NoCase title="Interview" />;
  const i = c.interview;
  const modes = { built_in: "Built-in interview room", zoom: "Zoom", phone: "Phone", ai: "AI interviewer" } as const;
  const finished = ["report", "review", "decision", "credit", "closed"].includes(c.stage);
  const attempts = i ? c.attempts.filter((a) => a.interview_id === i.id) : [];
  const taken = attempts.some((a) => a.status === "completed");
  const current = attempts.findLast((a) => ["checking", "ready"].includes(a.status));
  const w = i?.mode === "ai" ? aiWindow(i) : null;
  const checks = readChecks((await (await createClient()).from("ai_settings").select("interview_checks").maybeSingle()).data?.interview_checks);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · Interview" title="Your interview" lead="A conversation about what you've learned, based on your portfolio. It's called the Discussion of Learning." />
      {i?.mode === "ai" && w ? (
        <>
          <Panel title={taken || i.status === "completed" ? "Taken" : "Ready to take"} tone={taken || i.status === "completed" ? undefined : "accent"} aside={<Badge tone={taken ? "success" : "info"} icon={<VideoFilled />}>{modes.ai}</Badge>}>
            <p className="font-serif text-[24px] font-semibold leading-[30px]">{taken || i.status === "completed" ? "Thank you: your assessors have it" : `Take it by ${formatDate(w.last, { weekday: "long", month: "long", day: "numeric" })}`}</p>
            <p className="mt-1 text-[14.5px] text-label-2">{i.duration_minutes} minutes · any time that suits you{w.last ? `, until 11:59 p.m. Pacific on ${formatDate(w.last, { month: "long", day: "numeric" })}` : ""}</p>
            {!taken ? <p className="mt-4 text-[14.5px] leading-[21px]">An AI interviewer asks the questions your two assessors chose. They watch the recording afterwards and decide. Need more time, or an interview with a person instead? <Link href={`${base}/messages`} className="font-medium text-accent-text hover:underline">Message your advisor</Link>.</p> : null}
          </Panel>
          {!taken && i.status === "scheduled" ? <StudentInterview caseId={c.id} minutes={i.duration_minutes} open={w.open} closes={w.last ? formatDate(w.last, { month: "long", day: "numeric" }) : ""} checks={checks} resume={current ? { attempt: current.id, status: current.status, tries: current.id_tries, reasons: ((current.id_check as { reasons?: string[] } | null)?.reasons ?? []) } : null} /> : null}
        </>
      ) : i ? (
        <Panel title={i.status === "completed" ? "Completed" : "Booked"} tone={i.status === "scheduled" ? "accent" : undefined} aside={<Badge tone={i.status === "completed" ? "success" : "info"} icon={<VideoFilled />}>{modes[i.mode]}</Badge>}>
          <p className="font-serif text-[24px] font-semibold leading-[30px]">{formatDateTime(i.scheduled_at)}</p>
          <p className="mt-1 text-[14.5px] text-label-2">Pacific time · {i.duration_minutes} minutes</p>
          {i.status === "scheduled" ? <p className="mt-4 text-[14.5px] leading-[21px]">Your advisor joins first to confirm who you are. Have your photo ID ready. Need another time? <Link href={`${base}/messages`} className="font-medium text-accent-text hover:underline">Message your advisor</Link>.</p> : null}
        </Panel>
      ) : <div className="card"><Empty title={finished ? "Your interview is finished" : "Not set up yet"} icon={<VideoFilled className="size-6" />}>{finished ? "" : "Your advisor sets it up once both assessors have agreed your interview questions."}</Empty></div>}
      <Panel title="How to prepare">
        <ul className="list-disc space-y-2 pl-5 text-[15px] leading-[23px]">
          <li>Read your portfolio again, and keep it beside you.</li>
          <li>For each part, think of one example you could talk through: what happened, what you understood, and where you&rsquo;ve used it since.</li>
          <li>It&rsquo;s fine to pause and think, or to ask for a question again.</li>
          <li>If you need an accommodation, tell your advisor before the day.</li>
        </ul>
      </Panel>
    </div>
  );
}

export async function MessagesPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  if (!c) return <NoCase title="Messages" />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · Messages" title="Messages" lead={c.advisor ? `Between you and ${c.advisor.full_name}, your advisor.` : "You can write once an advisor has your case."} />
      <Messages c={c} viewerId={viewer.id} />
    </div>
  );
}

export async function ResultPage({ viewer }: { viewer: Viewer }) {
  const c = await myCase(viewer);
  if (!c) return <NoCase title="Result" />;
  const db = await createClient();
  const { data } = c.released_at ? await db.rpc("my_result", { p_case: c.id }) : { data: null };
  const r = data?.[0];
  if (!r) return (
    <div className="space-y-6"><PageHeader eyebrow="Student · Result" title="Your result" /><div className="card"><Empty title="Not released yet" icon={<CheckCircleFilled className="size-6" />}>After your interview, the assessors write a report and the Director makes the final decision. You&rsquo;ll see both here.</Empty></div></div>
  );
  const appeal = c.concerns.find((k) => k.kind === "appeal");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Student · Result" title={r.final_lower || r.final_upper ? creditText(r.final_lower, r.final_upper) : "No credit awarded"} lead={`Released ${formatDate(r.released_at, { day: "numeric", month: "long", year: "numeric" })}.`} />
      <Panel><Facts items={[["Asked for", requestText(c)], ["Awarded", r.final_courses?.length ? `${r.final_courses.join(", ")} (${creditText(r.final_lower, r.final_upper)})` : creditText(r.final_lower, r.final_upper)], ["Request to Records", c.credit_requested_at ? `Sent ${formatDate(c.credit_requested_at)}` : "Your advisor sends it next"], ["On your transcript", c.credit_recorded_at ? `Recorded ${formatDate(c.credit_recorded_at)}` : "Not yet"]]} /></Panel>
      <ResultSummary sections={(r.report ?? {}) as Record<string, string>} ratings={(r.ratings ?? []) as { code: string; title: string; lower: string | null; upper: string | null }[]} course={c.pathway === "course"} />
      <Panel title="Questions about your result?">
        <p className="text-[14.5px] leading-[21px] text-label-2">Talk to your advisor first. If you still disagree, you can appeal, and the Director looks at it.</p>
        {appeal ? <p className="mt-3 text-[14.5px]">Your appeal: <Badge tone={appeal.status === "resolved" ? "success" : "warning"}>{appeal.status === "resolved" ? "Resolved" : "Being looked at"}</Badge>{appeal.resolution ? <span className="mt-2 block font-serif text-[15.5px]">{appeal.resolution}</span> : null}</p> : (
          <details className="mt-3"><summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Appeal this result <ArrowRight className="ml-1 size-4" /></summary><div className="mt-3"><ConcernForm c={c} kinds={["appeal"]} label="Send appeal" /></div></details>
        )}
      </Panel>
    </div>
  );
}
