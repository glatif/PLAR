import { CalendarPlus, ExternalLink, Flag, Plus } from "lucide-react";
import { AiBadge, Badge } from "@/components/ui/badge";
import { AlertFilled, CalendarFilled, CheckCircleFilled, LockFilled, UsersFilled } from "@/components/ui/filled-icons";
import { AiPanel } from "@/components/flow/ai-panel";
import { BoardLive } from "@/components/flow/board-live";
import { Field, Input, Select, StepForm, Submit, Textarea } from "@/components/flow/form";
import { Facts, Note, Panel } from "@/components/flow/ui";
import { RatingsCompare, type Ctx } from "@/components/flow/views/shared";
import { addBoardComment, addQuestion, deleteBoardComment, flagQuestion, placeQuestion, updateQuestion } from "@/app/workspace/flow-actions";
import type { Outputs } from "@/lib/ai/types";
import type { FullCase } from "@/lib/flow/case";
import { criterionLabel, names } from "@/lib/flow/guard";
import { formatDate, formatDateTime, formatWhen } from "@/lib/format";
import { cn } from "@/lib/cn";

// The question board (design: Resources/docs/21-question-board-and-ai-interview.md §3). Once both assessors have
// submitted their ratings, they agree the final interview questions here, on their own or together, in the order of
// the department's pre-interview meeting, and each locks them. The office (whoever holds "Settle disagreements")
// sees the same board and can settle and lock it.

type Q = FullCase["interviewQuestions"][number];
const slotNames: Record<string, string> = { chair: "Chair's question", writer: "Writer's question", reserve: "Reserve", general: "General question", icebreaker: "Ice-breaker" };
const tone: Record<string, "accent" | "info" | "neutral" | "success"> = { chair: "accent", writer: "info", reserve: "neutral", general: "success", icebreaker: "success" };

/** The pieces the board and the interview use, worked out once. */
export function boardState(c: FullCase) {
  const both = c.assessors.length === 2 && c.assessors.every((a) => c.sheets.some((s) => s.assessor_id === a.id && s.submitted_at));
  const now = Date.now();
  const locks = c.assessors.map((a) => { const sheet = c.sheets.find((s) => s.assessor_id === a.id); return { ...a, at: sheet?.ready_at ?? null, here: !!sheet?.board_seen_at && now - Date.parse(sheet.board_seen_at) < 25_000 }; });
  const missing = c.criteria.filter((k) => !["chair", "writer"].every((slot) => c.interviewQuestions.some((q) => q.criterion_id === k.id && q.slot === slot)));
  const flagged = c.interviewQuestions.filter((q) => q.discuss);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = c.stage === "assessment" && both && !!c.board?.due_on && c.board.due_on < today;
  return { both, locks, missing, flagged, overdue, final: both && c.stage !== "assessment" };
}

/** The locked script, in the order it's asked: ice-breaker, then each competency (writer first, then chair), general, reserve. */
export function interviewScript(c: FullCase) {
  const q = c.interviewQuestions;
  return {
    icebreaker: q.find((x) => x.slot === "icebreaker") ?? null,
    competencies: c.criteria.map((k) => ({ k, label: criterionLabel(c, k.id), questions: ["writer", "chair"].flatMap((slot) => q.filter((x) => x.criterion_id === k.id && x.slot === slot)) })),
    general: q.filter((x) => x.slot === "general"),
    reserve: q.filter((x) => x.slot === "reserve"),
  };
}

const ics = (at: string, title: string, where: string, note: string) => {
  const t = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (v: string) => v.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const start = new Date(at);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TRU PLAR//Question board//EN", "BEGIN:VEVENT", `UID:${t(start)}-plar-board`, `DTSTAMP:${t(new Date())}`, `DTSTART:${t(start)}`, `DTEND:${t(new Date(start.getTime() + 3_600_000))}`, `SUMMARY:${esc(title)}`, where ? `LOCATION:${esc(where)}` : "", `DESCRIPTION:${esc(note)}`, "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
};
/** A Pacific date and time for a datetime-local input. */
const local = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "America/Vancouver" }).slice(0, 16).replace(" ", "T") : "");

export function QuestionBoard({ c, viewer, ai, base, mode, canSettle = false }: Ctx & { mode: "assessor" | "office"; canSettle?: boolean }) {
  const st = boardState(c);
  const me = c.assessors.find((a) => a.id === viewer.id);
  const edit = c.stage === "assessment" && st.both && (mode === "assessor" ? !!me : canSettle);
  const b = c.board;
  const other = st.locks.find((l) => l.id !== viewer.id);
  const mine = st.locks.find((l) => l.id === viewer.id);
  const general = c.interviewQuestions.filter((q) => !q.criterion_id);
  const meetingUrl = b?.meeting_at ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics(b.meeting_at, `PLAR questions meeting · ${c.student?.full_name ?? c.reference}`, b.meeting_link ?? "", `Agree and lock the interview questions for ${c.reference}.${b.meeting_link ? ` Join: ${b.meeting_link}` : ""}${b.meeting_note ? `\n${b.meeting_note}` : ""}\nBoard: ${base}?tab=${mode === "assessor" ? "prepare" : "questions"}`))}` : null;

  return (
    <div className="space-y-6">
      {edit || (mode === "assessor" && c.stage === "assessment") ? <BoardLive caseId={c.id} present={mode === "assessor"} /> : null}

      {/* Where it stands */}
      <Panel title="Question board" tone={st.final ? undefined : "accent"} aside={st.final ? <Badge tone="success" icon={<LockFilled />}>Locked</Badge> : b?.due_on ? <Badge tone={st.overdue ? "warning" : "neutral"}>{st.overdue ? `Overdue since ${formatDate(b.due_on)}` : `Due ${formatDate(b.due_on)}`}</Badge> : null}>
        {st.final ? (
          <p className="flex items-start gap-2 text-[15px] leading-[22px]"><CheckCircleFilled className="mt-0.5 size-4 shrink-0 text-success" /><span>{b?.settled_at ? <>The office settled and locked the questions, {formatWhen(b.settled_at)}.{b.settle_note ? <span className="text-label-2"> {b.settle_note}</span> : null}</> : "Both assessors locked the questions."} They&rsquo;re the interview script now.</span></p>
        ) : (
          <>
            <p className="text-[14.5px] leading-[21px] text-label-2">Work through it on your own or together, in the meeting&rsquo;s order. Choose one chair and one writer question for each {c.pathway === "course" ? "outcome" : "competency"}, then each of you locks them. Anything that changes after one of you locks undoes that lock, so you both lock the same questions.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {st.locks.map((l) => (
                <li key={l.id} className="inline-flex h-9 items-center gap-2 rounded-full bg-fill-1 px-3.5 text-[14px]">
                  {l.at ? <LockFilled className="size-4 text-success" /> : <span className="size-2 rounded-full bg-label-3" />}
                  <span className="font-medium">{l.name}</span><span className="text-label-2">{l.role} · {l.at ? `locked ${formatWhen(l.at)}` : "not locked yet"}</span>
                  {l.id !== viewer.id && l.here ? <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-success"><span className="size-1.5 animate-pulse rounded-full bg-success" />on the board now</span> : null}
                </li>
              ))}
            </ul>
            {b?.settle_requested_at && !b.settled_at ? <Note tone="warning"><strong>The office has been asked to settle this.</strong> {b.settle_reason} You can still agree and lock it yourselves.</Note> : null}
          </>
        )}
      </Panel>

      {/* The meeting (optional) */}
      {!st.final && (mode === "assessor" || b?.meeting_at) ? (
        <Panel title="Meeting" aside={b?.meeting_at ? <Badge tone="info" icon={<CalendarFilled />}>{formatDateTime(b.meeting_at)}</Badge> : <span className="text-[13px] text-label-2">Optional</span>}>
          {b?.meeting_at ? (
            <div className="space-y-3">
              <Facts items={[["When", `${formatDateTime(b.meeting_at)} Pacific`], ["Where", b.meeting_link ? <a href={b.meeting_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">{b.meeting_link.replace(/^https:\/\//, "").slice(0, 48)}<ExternalLink className="size-3.5" /></a> : "No link yet: add one, or meet in person"], ...(b.meeting_note ? [["Note", b.meeting_note] as [string, string]] : []), ["Planned by", c.assessors.find((a) => a.id === b.meeting_by)?.name ?? "—"]]} />
              <div className="flex flex-wrap gap-2">
                {meetingUrl ? <a href={meetingUrl} download="plar-questions-meeting.ics" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-[14px] font-semibold shadow-[inset_0_0_0_1px_var(--separator-strong)] hover:bg-surface-2"><CalendarPlus className="size-4" />Add to calendar</a> : null}
                {edit && mode === "assessor" ? <StepForm name="clear_meeting" values={{ case: c.id }}><Submit variant="plain" size="sm" className="h-10" confirm="Cancel the meeting? Your co-assessor will see it's cancelled.">Cancel the meeting</Submit></StepForm> : null}
              </div>
            </div>
          ) : <p className="text-[14.5px] leading-[21px] text-label-2">No meeting planned. You don&rsquo;t need one if you settle everything here. If you&rsquo;d like to talk, plan a time and paste a link to your own call (Zoom, Teams or any other).</p>}
          {edit && mode === "assessor" ? (
            <details className="mt-4 border-t border-separator pt-4" open={!b?.meeting_at}>
              <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">{b?.meeting_at ? "Change the time or link" : "Plan a meeting"}</summary>
              <StepForm name="plan_meeting" values={{ case: c.id }} className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Date and time (Pacific)"><Input type="datetime-local" name="at" defaultValue={local(b?.meeting_at)} required /></Field>
                <Field label="Meeting link" hint="Optional. Starts with https://"><Input type="url" name="link" defaultValue={b?.meeting_link ?? ""} placeholder="https://" /></Field>
                <Field label="Note" hint="Optional" className="sm:col-span-2"><Input name="note" defaultValue={b?.meeting_note ?? ""} maxLength={500} placeholder="For example: the flagged questions first" /></Field>
                <div><Submit variant="neutral">{b?.meeting_at ? "Save the change" : "Plan it"}</Submit></div>
              </StepForm>
            </details>
          ) : null}
        </Panel>
      ) : null}

      {st.flagged.length && !st.final ? <Note tone="warning"><strong>{st.flagged.length} flagged to discuss:</strong> {st.flagged.map((q) => q.body.slice(0, 70) + (q.body.length > 70 ? "…" : "")).join(" · ")}</Note> : null}

      {/* 1–2: impressions, estimates and ratings */}
      <Panel title="1. Impressions and first estimates"><Facts items={c.assessors.map((a): [string, string] => { const s = c.sheets.find((x) => x.assessor_id === a.id); return [`${a.name} (${a.role})`, `${s?.estimate_lower ?? 0} lower, ${s?.estimate_upper ?? 0} upper${s?.overall_note ? `. ${s.overall_note}` : ""}`]; })} /></Panel>
      <Panel title="2. Ratings, side by side"><p className="mb-3 text-[14px] text-label-2">Agreement isn&rsquo;t expected yet: differences are good places for questions.</p><RatingsCompare c={c} /></Panel>

      {/* 3: questions for each competency */}
      {edit && mode === "assessor" ? <AiPanel feature="questions" reference={c.reference} runs={c.runs} enabled={ai("questions")} names={names(c)} /> : null}
      {edit && mode === "assessor" ? <Suggestions c={c} /> : null}
      <Panel title={`3. Questions for each ${c.pathway === "course" ? "outcome" : "competency"}`} aside={<span className="text-[13px] tabular-nums text-label-2">{c.criteria.length - st.missing.length} of {c.criteria.length} complete</span>}>
        <ol className="divide-y divide-separator">
          {c.criteria.map((k) => {
            const qs = c.interviewQuestions.filter((q) => q.criterion_id === k.id);
            const has = (slot: string) => qs.some((q) => q.slot === slot);
            return (
              <li key={k.id} className="py-5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-[15.5px] font-semibold">{criterionLabel(c, k.id)}</p>
                  {(["chair", "writer"] as const).map((slot) => <Badge key={slot} tone={has(slot) ? "success" : "neutral"}>{has(slot) ? "✓ " : ""}{slot}</Badge>)}
                </div>
                {qs.length ? <ul className="mt-2 space-y-2">{qs.map((q) => <QuestionRow key={q.id} c={c} q={q} edit={edit} viewerId={viewer.id} general={false} />)}</ul> : <p className="mt-1.5 text-[14px] text-label-2">No questions yet.</p>}
                {edit && mode === "assessor" ? <AddQuestion c={c} criterion={k.id} label={k.title} /> : null}
              </li>
            );
          })}
        </ol>
      </Panel>

      {/* 4: general questions and the ice-breaker */}
      <Panel title="4. General questions and the ice-breaker">
        <p className="mb-3 text-[14px] text-label-2">Questions not tied to one {c.pathway === "course" ? "outcome" : "competency"}. The ice-breaker opens the interview.</p>
        {general.length ? <ul className="space-y-2">{general.map((q) => <QuestionRow key={q.id} c={c} q={q} edit={edit} viewerId={viewer.id} general />)}</ul> : <p className="text-[14px] text-label-2">None yet.</p>}
        {edit && mode === "assessor" ? <AddQuestion c={c} criterion="" label="general" /> : null}
      </Panel>

      {/* 5: roles */}
      <Panel title="5. Roles"><Facts items={c.assessors.map((a): [string, string] => [a.role === "chair" ? "Chair" : "Writer", `${a.name}${a.role === "chair" ? ", leads the interview and reviews the report" : ", asks first in each area and writes the report"}`])} /><p className="mt-3 text-[13.5px] text-label-2">The office assigned these. To swap them, ask the office.</p></Panel>

      {/* Talk it through */}
      <Panel title="Talk it through" aside={<span className="text-[13px] text-label-2">{c.boardComments.length === 1 ? "1 comment" : `${c.boardComments.length} comments`}</span>}>
        {c.boardComments.length ? (
          <ol className="space-y-3">
            {c.boardComments.map((m) => (
              <li key={m.id} className={cn("max-w-[90%] rounded-2xl px-4 py-2.5", m.authorId === viewer.id ? "ml-auto bg-accent-soft" : "bg-fill-1")}>
                <p className="text-[12.5px] text-label-2"><strong className="font-semibold text-label">{m.authorId === viewer.id ? "You" : m.author}</strong> · {formatWhen(m.at)}</p>
                <p className="whitespace-pre-wrap text-[14.5px] leading-[21px]">{m.body}</p>
                {edit && m.authorId === viewer.id ? <StepForm action={deleteBoardComment} values={{ comment: m.id }} quiet><Submit variant="plain" size="sm" className="-ml-3 h-8 text-[13px]">Remove</Submit></StepForm> : null}
              </li>
            ))}
          </ol>
        ) : <p className="text-[14px] text-label-2">Nothing yet. Leave a note for your co-assessor, for example why you chose a question.</p>}
        {edit ? <StepForm action={addBoardComment} values={{ case: c.id }} clear quiet className="mt-4 flex items-end gap-2 border-t border-separator pt-4"><Textarea name="body" rows={2} maxLength={2000} placeholder="Write a comment" aria-label="Comment" className="flex-1 text-[14.5px]" /><Submit variant="neutral">Post</Submit></StepForm> : null}
      </Panel>

      {/* Lock, or settle */}
      {edit ? <LockPanel c={c} mode={mode} mine={mine?.at ?? null} other={other} st={st} /> : null}
      {mode === "office" && !edit && c.stage === "assessment" && st.both && !canSettle ? <Note>Settling disagreements belongs to another role right now. You can read everything here. An admin can change who holds it.</Note> : null}
      {mode === "office" && canSettle && c.stage === "interview" && c.interview?.status !== "completed" ? (
        <Panel title="Reopen the questions">
          <p className="mb-3 text-[14.5px] leading-[21px] text-label-2">If the wrong questions were locked, or something changed, send the board back to the assessors. Any interview set up is cancelled, and the student is told it&rsquo;s being rearranged.</p>
          <StepForm name="reopen_questions" values={{ case: c.id }} className="space-y-3"><Field label="Why"><Textarea name="reason" rows={2} required /></Field><Submit variant="neutral" confirm="Reopen the questions? Any interview set up for the student is cancelled.">Reopen the questions</Submit></StepForm>
        </Panel>
      ) : null}
    </div>
  );
}

function QuestionRow({ c, q, edit, viewerId, general }: { c: FullCase; q: Q; edit: boolean; viewerId: string; general: boolean }) {
  const who = c.assessors.find((a) => a.id === q.author_id)?.name ?? "Someone";
  const options = general ? ["general", "icebreaker", "reserve"] : ["chair", "writer", "reserve"];
  return (
    <li className={cn("flex flex-wrap items-start gap-3 rounded-md p-3", q.discuss ? "bg-warning-subtle" : q.slot && q.slot !== "reserve" ? "bg-surface-2 shadow-[inset_0_0_0_1px_var(--separator)]" : "bg-fill-1/60")}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[15px] leading-[21px]">{q.body}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-label-2">{q.author_id === viewerId ? "You" : who}{q.source === "ai" ? <AiBadge>From AI</AiBadge> : null}{q.slot ? <Badge tone={tone[q.slot]}>{slotNames[q.slot]}</Badge> : <span>Not used</span>}{q.discuss ? <Badge tone="warning" icon={<Flag className="size-3" />}>To discuss</Badge> : null}</p>
      </div>
      {edit ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <StepForm action={placeQuestion} values={{ question: q.id }} autosave quiet>
            <Select name="slot" defaultValue={q.slot ?? ""} aria-label={`Where this question goes: ${q.body.slice(0, 40)}`} className="h-9 w-44 text-[14px]">
              <option value="">Not used</option>
              {options.map((o) => <option key={o} value={o}>{slotNames[o]}</option>)}
            </Select>
          </StepForm>
          <StepForm action={flagQuestion} values={{ question: q.id, discuss: String(!q.discuss) }} quiet><Submit size="sm" variant={q.discuss ? "neutral" : "plain"} className="h-9" aria-label={q.discuss ? "Clear the flag" : "Flag to discuss"}><Flag className="size-4" />{q.discuss ? "Flagged" : "Flag"}</Submit></StepForm>
          {q.author_id === viewerId ? <StepForm action={updateQuestion} values={{ question: q.id, action: "delete" }} quiet><Submit size="sm" variant="plain" className="h-9" confirm="Remove this question?">Remove</Submit></StepForm> : null}
        </div>
      ) : null}
    </li>
  );
}

function AddQuestion({ c, criterion, label }: { c: FullCase; criterion: string; label: string }) {
  return (
    <details className="mt-2">
      <summary className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-[14px] font-medium text-accent-text"><Plus className="size-4" />Add a question</summary>
      <StepForm action={addQuestion} values={{ case: c.id, criterion }} clear quiet className="mt-2 flex items-end gap-2"><Input name="body" required aria-label={`New ${label} question`} placeholder="Ask about a specific situation, and what they learned" className="flex-1" /><Submit variant="neutral">Add</Submit></StepForm>
    </details>
  );
}

function Suggestions({ c }: { c: FullCase }) {
  const run = c.runs.find((r) => r.feature === "questions" && r.status === "done");
  const list = ((run?.output as Outputs["questions"] | undefined)?.questions ?? []).filter((q) => !c.interviewQuestions.some((x) => x.body === q.body));
  if (!list.length) return null;
  return (
    <Panel title="AI suggestions">
      <ul className="space-y-3">
        {list.map((q, i) => {
          const k = c.criteria.find((x) => x.code === q.criterion_code);
          return <li key={i} className="flex items-start gap-3 rounded-md bg-ai-subtle p-3.5"><div className="min-w-0 flex-1"><p className="text-[15px] leading-[21px]">{q.body}</p><p className="mt-1 text-[13px] text-label-2">{k ? criterionLabel(c, k.id) : "General"} · {q.why}</p></div><StepForm action={addQuestion} values={{ case: c.id, criterion: k?.id, body: q.body, source: "ai" }} quiet><Submit size="sm" variant="bordered" className="h-9"><Plus className="size-4" />Add</Submit></StepForm></li>;
        })}
      </ul>
    </Panel>
  );
}

function LockPanel({ c, mode, mine, other, st }: { c: FullCase; mode: "assessor" | "office"; mine: string | null; other?: { name: string; at: string | null }; st: ReturnType<typeof boardState> }) {
  const warnings = [
    st.missing.length ? `${st.missing.length} ${c.pathway === "course" ? "outcome" : "competenc"}${st.missing.length === 1 ? (c.pathway === "course" ? " has" : "y has") : c.pathway === "course" ? "s have" : "ies have"} no chair or writer question yet: ${st.missing.slice(0, 4).map((k) => k.title).join(", ")}${st.missing.length > 4 ? "…" : ""}.` : null,
    st.flagged.length ? `${st.flagged.length} still flagged to discuss.` : null,
    !c.interviewQuestions.some((q) => q.slot === "icebreaker") ? "No ice-breaker chosen (optional)." : null,
  ].filter(Boolean) as string[];
  if (mode === "office") return (
    <Panel title="Settle and lock" tone="accent">
      <p className="mb-3 text-[14.5px] leading-[21px] text-label-2">Set the questions above as you decide, then lock them for both assessors. Your note goes to them and stays on the case.</p>
      {warnings.length ? <ul className="mb-3 space-y-1">{warnings.map((w) => <li key={w} className="flex items-start gap-2 text-[14px] text-warning"><AlertFilled className="mt-0.5 size-4 shrink-0" />{w}</li>)}</ul> : null}
      <StepForm name="settle_questions" values={{ case: c.id }} className="space-y-3"><Field label="Note to the assessors"><Textarea name="note" rows={2} required /></Field><Submit confirm="Lock these questions for both assessors? The case moves to the interview.">Settle and lock</Submit></StepForm>
    </Panel>
  );
  return (
    <Panel title="Lock the final questions" tone="accent">
      {mine ? (
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-x-2 text-[15px]"><LockFilled className="size-4 text-success" /><span>You locked them</span><span className="text-label-2">{formatWhen(mine)}</span>{other?.at ? null : <span className="basis-full text-[14.5px] text-label-2">Waiting for {other?.name ?? "your co-assessor"} to lock them too.</span>}</p>
          <StepForm name="unlock_questions" values={{ case: c.id }}><Submit variant="plain" size="sm">Take back my lock</Submit></StepForm>
        </div>
      ) : (
        <>
          {other?.at ? <p className="mb-3 flex items-center gap-2 text-[15px]"><UsersFilled className="size-4 text-accent-text" />{other.name} has locked them. Check, then lock to finish.</p> : null}
          {warnings.length ? <ul className="mb-3 space-y-1">{warnings.map((w) => <li key={w} className="flex items-start gap-2 text-[14px] text-warning"><AlertFilled className="mt-0.5 size-4 shrink-0" />{w}</li>)}</ul> : null}
          <StepForm name="lock_questions" values={{ case: c.id }}><Submit confirm={warnings.length ? `Lock anyway? ${warnings.join(" ")}` : undefined}><LockFilled className="size-4" />Lock the final questions</Submit></StepForm>
        </>
      )}
      <details className="mt-4 border-t border-separator pt-4">
        <summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Can&rsquo;t agree? Ask the office to settle it</summary>
        {c.board?.settle_requested_at && !c.board.settled_at ? <p className="mt-2 text-[14px] text-label-2">Asked {formatWhen(c.board.settle_requested_at)}. The Manager or Director will look at the board.</p> : (
          <StepForm name="ask_settle" values={{ case: c.id }} className="mt-3 space-y-3"><Field label="What you can't agree on"><Textarea name="reason" rows={2} required /></Field><Submit variant="neutral">Ask the office</Submit></StepForm>
        )}
      </details>
    </Panel>
  );
}
