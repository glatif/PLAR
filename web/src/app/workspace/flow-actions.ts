"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import caseStudy from "@/lib/flow/case-study.json";
import type { Json } from "@/lib/supabase/database.types";
import { DEADLINES } from "@/lib/flow/deadlines";

// Every button in the flow. Each step calls one database function that checks who is acting and whether the
// case is at that step; saving a draft is a plain write that row-level security allows or refuses.

export type StepState = { ok?: boolean; error?: string; message?: string; password?: string };
type Db = Awaited<ReturnType<typeof createClient>>;
type Reply = PromiseLike<{ error: { code?: string; message: string } | null }>;

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const n = (f: FormData, k: string) => Math.max(0, Math.round(Number(f.get(k) ?? 0)) || 0);
const yes = (f: FormData, k: string) => ["true", "on", "yes"].includes(String(f.get(k) ?? ""));
const all = (f: FormData, k: string) => f.getAll(k).map(String).filter(Boolean);
const id = (f: FormData) => s(f, "case");

const steps: Record<string, { run: (db: Db, f: FormData) => Reply; done: string }> = {
  start_case: { done: "Your request is open. An advisor will pick it up.", run: (db, f) => db.rpc("student_start_case", { p_program: s(f, "program"), p_pathway: s(f, "pathway"), p_courses: all(f, "courses"), p_lower: n(f, "lower"), p_upper: n(f, "upper") }) },
  claim: { done: "This case is yours.", run: (db, f) => db.rpc("advisor_claim_case", { p_case: id(f) }) },
  update_case: { done: "Saved. The change and the reason are logged on the case.", run: (db, f) => db.rpc("advisor_update_case", { p_case: id(f), p_full_name: s(f, "name"), p_email: s(f, "email"), p_program: s(f, "program"), p_pathway: s(f, "pathway"), p_courses: all(f, "courses"), p_lower: n(f, "lower"), p_upper: n(f, "upper"), p_reason: s(f, "reason") }) },
  credit_room: { done: "Credit room recorded.", run: (db, f) => db.rpc("advisor_record_credit_room", { p_case: id(f), p_has_room: s(f, "decision") === "room", p_lower: n(f, "lower"), p_upper: n(f, "upper"), p_note: s(f, "note") }) },
  submit_questionnaire: { done: "Sent to your advisor.", run: (db, f) => db.rpc("student_submit_questionnaire", { p_case: id(f) }) },
  recommend: { done: "Recommendation sent.", run: (db, f) => db.rpc("advisor_recommend", { p_case: id(f), p_recommendation: s(f, "recommendation"), p_note: s(f, "note") }) },
  choose: { done: "Your choice is saved.", run: (db, f) => db.rpc("student_choose", { p_case: id(f), p_proceed: s(f, "choice") === "proceed" }) },
  new_resume: { done: "Sent. Your advisor will read your new resume and send a new recommendation.", run: (db, f) => db.rpc("student_send_new_resume", { p_case: id(f) }) },
  onboarding: { done: "Saved.", run: (db, f) => db.rpc("advisor_update_onboarding", { p_case: id(f), p_fee: yes(f, "fee"), p_registered: yes(f, "registered") }) },
  sign: { done: "Signed.", run: (db, f) => db.rpc("student_sign_statement", { p_case: id(f), p_name: s(f, "name") }) },
  request_feedback: { done: "Sent to your advisor.", run: (db, f) => db.rpc("student_request_feedback", { p_case: id(f), p_note: s(f, "note") }) },
  submit_final: { done: "Your portfolio is submitted.", run: (db, f) => db.rpc("student_submit_final", { p_case: id(f) }) },
  save_summary: { done: "Draft saved.", run: (db, f) => db.from("feedback_rounds").update({ summary: s(f, "summary") }).eq("id", s(f, "round")) },
  release_feedback: { done: "Feedback released to the student.", run: (db, f) => db.rpc("advisor_release_feedback", { p_case: id(f), p_summary: s(f, "summary") }) },
  send_for_approval: { done: "Sent for approval.", run: (db, f) => db.rpc("advisor_send_for_approval", { p_case: id(f), p_note: s(f, "note") }) },
  keep_suggestions: { done: "Kept. The student sees them when you release.", run: (db, f) => db.from("feedback_comments").update({ state: "kept" }).eq("round_id", s(f, "round")).eq("state", "suggested") },
  mark_comment: { done: "Saved.", run: (db, f) => db.rpc("student_mark_comment", { p_comment: s(f, "comment"), p_done: yes(f, "done") }) },
  request_extension: { done: "Request sent.", run: (db, f) => db.rpc("student_request_extension", { p_case: id(f), p_weeks: n(f, "weeks"), p_reason: s(f, "reason") }) },
  decide_extension: { done: "Saved.", run: (db, f) => db.rpc("advisor_decide_extension", { p_extension: s(f, "extension"), p_approve: s(f, "decision") === "approve" }) },
  approve: { done: "Recorded.", run: (db, f) => db.rpc("office_approve", { p_case: id(f), p_approve: s(f, "decision") === "approve", p_note: s(f, "note") }) },
  decline_request: { done: "Declined. It stays on record.", run: (db, f) => db.rpc("advisor_decline_request", { p_request: s(f, "request"), p_reason: s(f, "reason") }) },
  delete_request: { done: "Deleted.", run: (db, f) => db.rpc("admin_delete_request", { p_request: s(f, "request") }) },
  assign: { done: "Assessors assigned.", run: (db, f) => db.rpc("office_assign", { p_case: id(f), p_chair: s(f, "chair"), p_writer: s(f, "writer"), p_note: s(f, "note") }) },
  reassign: { done: "Assessors changed. Anyone new has a task to rate the portfolio.", run: (db, f) => db.rpc("office_reassign", { p_case: id(f), p_chair: s(f, "chair"), p_writer: s(f, "writer"), p_note: s(f, "note") }) },
  submit_ratings: { done: "Your ratings are submitted.", run: (db, f) => db.rpc("assessor_submit_ratings", { p_case: id(f) }) },
  ready: { done: "Locked.", run: (db, f) => db.rpc("assessor_lock_questions", { p_case: id(f) }) },
  lock_questions: { done: "Locked. Once you've both locked, the advisor sets up the interview.", run: (db, f) => db.rpc("assessor_lock_questions", { p_case: id(f) }) },
  unlock_questions: { done: "Your lock is taken back.", run: (db, f) => db.rpc("assessor_unlock_questions", { p_case: id(f) }) },
  plan_meeting: { done: "Meeting saved. Your co-assessor has a task to look at it.", run: (db, f) => db.rpc("assessor_plan_meeting", { p_case: id(f), p_at: s(f, "at") ? pacific(s(f, "at")) : null, p_link: s(f, "link"), p_note: s(f, "note") }) },
  clear_meeting: { done: "Meeting cancelled.", run: (db, f) => db.rpc("assessor_plan_meeting", { p_case: id(f), p_at: null, p_link: "", p_note: "" }) },
  ask_settle: { done: "Sent to the office.", run: (db, f) => db.rpc("assessor_ask_settle", { p_case: id(f), p_reason: s(f, "reason") }) },
  settle_questions: { done: "Settled and locked. The advisor sets up the interview next.", run: (db, f) => db.rpc("office_settle_questions", { p_case: id(f), p_note: s(f, "note") }) },
  reopen_questions: { done: "Reopened. The assessors have a task to agree and lock again.", run: (db, f) => db.rpc("office_reopen_questions", { p_case: id(f), p_reason: s(f, "reason") }) },
  book: { done: "Interview booked.", run: (db, f) => db.rpc("advisor_book_interview", { p_case: id(f), p_at: pacific(s(f, "at")), p_mode: s(f, "mode") as "built_in" | "zoom" | "phone", p_minutes: n(f, "minutes") || 90 }) },
  setup_ai: { done: "The AI interview is open. The student has a task to take it.", run: (db, f) => db.rpc("advisor_setup_ai_interview", { p_case: id(f), p_minutes: n(f, "minutes") || 60, p_days: n(f, "days") || null }) },
  reopen_ai: { done: "Reopened. The student has a task to take it.", run: (db, f) => db.rpc("advisor_reopen_ai_interview", { p_case: id(f), p_days: n(f, "days") || null, p_note: s(f, "note") }) },
  identity: { done: "Recorded.", run: (db, f) => db.rpc("advisor_confirm_identity", { p_case: id(f), p_status: s(f, "decision"), p_method: s(f, "method") }) },
  complete_interview: { done: "Interview completed.", run: (db, f) => db.rpc("assessor_complete_interview", { p_case: id(f) }) },
  set_award: { done: "Recommendation saved.", run: (db, f) => db.rpc("assessor_set_award", { p_case: id(f), p_lower: n(f, "lower"), p_upper: n(f, "upper"), p_courses: all(f, "courses"), p_reason: s(f, "reason") }) },
  save_report: { done: "Draft saved.", run: (db, f) => keepReport(db, f) },
  send_to_chair: { done: "Sent to the chair.", run: async (db, f) => { const kept = await keepReport(db, f); return kept.error ? kept : db.rpc("assessor_send_to_chair", { p_case: id(f) }); } },
  chair: { done: "Saved.", run: async (db, f) => { const kept = await keepReport(db, f); return kept.error ? kept : db.rpc("assessor_chair_decide", { p_case: id(f), p_submit: s(f, "decision") === "submit", p_note: s(f, "note") }); } },
  log_report: { done: "Logged.", run: (db, f) => db.rpc("advisor_log_report", { p_case: id(f) }) },
  review_report: { done: "Recorded.", run: (db, f) => db.rpc("office_review_report", { p_case: id(f), p_endorse: s(f, "decision") === "endorse", p_note: s(f, "note") }) },
  decide: { done: "Decision recorded. It isn't released yet.", run: (db, f) => db.rpc("office_decide", { p_case: id(f), p_lower: n(f, "lower"), p_upper: n(f, "upper"), p_courses: all(f, "courses"), p_reason: s(f, "reason") }) },
  release: { done: "Released to the student.", run: (db, f) => db.rpc("office_release", { p_case: id(f) }) },
  credit_step: { done: "Recorded.", run: (db, f) => db.rpc("advisor_credit_step", { p_case: id(f), p_step: s(f, "step_name") }) },
  concern: { done: "Sent.", run: (db, f) => db.rpc("raise_concern", { p_case: id(f), p_kind: s(f, "kind"), p_detail: s(f, "detail") }) },
  update_concern: { done: "Saved.", run: (db, f) => db.rpc("director_update_concern", { p_concern: s(f, "concern"), p_status: s(f, "decision"), p_resolution: s(f, "resolution") }) },
};

/** Saves what's in the report form, so a step never uses an older draft than the one on the screen. */
function keepReport(db: Db, f: FormData) {
  const sections = Object.fromEntries(["summary", "strengths", "developing", "inconclusive", "courses"].map((k) => [k, s(f, k)])) as Json;
  return db.from("reports").update({ sections, updated_at: new Date().toISOString() }).eq("case_id", id(f));
}

/** A date and time typed in Pacific time (2026-12-01T10:00) as an exact moment. */
function pacific(local: string) {
  const guess = new Date(`${local}:00Z`);
  if (Number.isNaN(guess.getTime())) return local;
  const shown = new Date(guess.toLocaleString("en-US", { timeZone: "America/Vancouver" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (utc.getTime() - shown.getTime())).toISOString();
}

function explain(error: { code?: string; message: string }) {
  const own = ["22023", "23505", "42501", "54000", "55000", "P0002"].includes(error.code ?? "") && !/permission denied|row-level security|duplicate key/.test(error.message);
  return own ? error.message : "That didn't work. Reload the page and try again.";
}

/** Runs a named step from a form. */
export async function step(_prev: StepState, form: FormData): Promise<StepState> {
  // A button can name another step than its form (Save draft beside Release).
  const def = steps[String(form.getAll("step").at(-1) ?? "")];
  if (!def) return { error: "Unknown step." };
  const { error } = await def.run(await createClient(), form);
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true, message: def.done };
}

// --- drafts -----------------------------------------------------------------
async function write(run: (db: Db) => Reply, message = "Saved."): Promise<StepState> {
  const { error } = await run(await createClient());
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true, message };
}

/** Updates the row, or adds it if it isn't there yet. (An upsert would also rewrite the key columns, which nobody may change.) */
async function put(table: "questionnaire_responses" | "ratings" | "interview_notes" | "final_ratings", key: Record<string, string>, values: Record<string, Json>): Promise<StepState> {
  const db = await createClient();
  const { data, error } = await db.from(table).update(values as never).match(key).select("case_id");
  if (error) return { error: explain(error) };
  if (!data.length) {
    const { error: added } = await db.from(table).insert({ ...key, ...values } as never);
    if (added) return { error: explain(added) };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

export async function saveAnswers(_p: StepState, f: FormData): Promise<StepState> {
  const answers: Record<string, boolean> = {};
  for (const [k, v] of f.entries()) if (/^q\d+$/.test(k)) answers[k.slice(1)] = v === "yes";
  return put("questionnaire_responses", { case_id: id(f) }, { answers });
}

export async function deleteDocument(_p: StepState, f: FormData): Promise<StepState> {
  const db = await createClient();
  const { data: doc } = await db.from("documents").select("file_path").eq("id", s(f, "doc")).maybeSingle();
  if (doc?.file_path) await db.storage.from("portfolio").remove([doc.file_path]);
  return write((d) => d.from("documents").delete().eq("id", s(f, "doc")), "Removed.");
}

export async function sendMessage(_p: StepState, f: FormData): Promise<StepState> {
  if (!s(f, "body")) return { error: "Write a message first." };
  return write((db) => db.from("messages").insert({ case_id: id(f), body: s(f, "body").slice(0, 4000) }), "Sent.");
}

export async function addComment(_p: StepState, f: FormData): Promise<StepState> {
  if (!s(f, "body")) return { error: "Write the comment first." };
  return write((db) => db.from("feedback_comments").insert({ round_id: s(f, "round"), case_id: id(f), document_id: s(f, "doc") || null, criterion_id: s(f, "criterion") || null, quote: s(f, "quote") || null, body: s(f, "body"), kind: s(f, "kind") || "develop", source: s(f, "source") || "advisor" }), "Comment added.");
}

export async function updateComment(_p: StepState, f: FormData): Promise<StepState> {
  const action = s(f, "action");
  if (action === "delete") return write((db) => db.from("feedback_comments").delete().eq("id", s(f, "comment")), "Removed.");
  return write((db) => db.from("feedback_comments").update({ state: action === "dismiss" ? "dismissed" : "kept", ...(s(f, "body") ? { body: s(f, "body") } : {}) }).eq("id", s(f, "comment")), action === "dismiss" ? "Dismissed." : "Kept.");
}

export async function tickChecklist(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  return write((db) => db.from("checklist_items").update({ state: s(f, "state"), note: s(f, "note") || null, checked_by: viewer!.id, checked_at: new Date().toISOString() }).eq("case_id", id(f)).eq("key", s(f, "key")));
}

const value = (f: FormData, k: string) => (["I", "S", "O"].includes(s(f, k)) ? s(f, k) : null);

export async function saveRating(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  return put("ratings", { case_id: id(f), assessor_id: viewer!.id, criterion_id: s(f, "criterion") }, { value_lower: value(f, "lower"), value_upper: value(f, "upper"), note: s(f, "note") });
}

export async function saveSheet(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  return write((db) => db.from("rating_sheets").update({ overall_note: s(f, "note"), estimate_lower: n(f, "lower"), estimate_upper: n(f, "upper") }).eq("case_id", id(f)).eq("assessor_id", viewer!.id));
}

export async function addQuestion(_p: StepState, f: FormData): Promise<StepState> {
  if (!s(f, "body")) return { error: "Write the question first." };
  return write((db) => db.from("interview_questions").insert({ case_id: id(f), criterion_id: s(f, "criterion") || null, body: s(f, "body"), source: s(f, "source") || "assessor" }), "Added.");
}

export async function updateQuestion(_p: StepState, f: FormData): Promise<StepState> {
  if (s(f, "action") === "delete") return write((db) => db.from("interview_questions").delete().eq("id", s(f, "question")), "Removed.");
  if (!s(f, "body")) return { error: "The question can't be empty." };
  return write((db) => db.from("interview_questions").update({ body: s(f, "body") }).eq("id", s(f, "question")));
}

// --- the question board -----------------------------------------------------------
/** Where a question goes on the board: chair, writer, reserve, general, icebreaker, or "" to leave it out. */
export async function placeQuestion(_p: StepState, f: FormData): Promise<StepState> {
  return write((db) => db.rpc("board_place_question", { p_question: s(f, "question"), p_slot: s(f, "slot") }));
}

export async function flagQuestion(_p: StepState, f: FormData): Promise<StepState> {
  return write((db) => db.rpc("board_flag_question", { p_question: s(f, "question"), p_discuss: yes(f, "discuss") }), yes(f, "discuss") ? "Flagged to discuss." : "Flag cleared.");
}

export async function addBoardComment(_p: StepState, f: FormData): Promise<StepState> {
  if (!s(f, "body")) return { error: "Write the comment first." };
  return write((db) => db.from("prep_comments").insert({ case_id: id(f), body: s(f, "body").slice(0, 2000) }), "Posted.");
}

export async function deleteBoardComment(_p: StepState, f: FormData): Promise<StepState> {
  return write((db) => db.from("prep_comments").delete().eq("id", s(f, "comment")), "Removed.");
}

/** "I have the board open", every few seconds while it is. No refresh: the board refreshes itself. */
export async function boardSeen(caseId: string) {
  await (await createClient()).rpc("board_seen", { p_case: caseId });
}

export async function saveNote(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  return put("interview_notes", { case_id: id(f), assessor_id: viewer!.id, criterion_id: s(f, "criterion") }, { body: s(f, "body") });
}

export async function saveFinal(_p: StepState, f: FormData): Promise<StepState> {
  return put("final_ratings", { case_id: id(f), criterion_id: s(f, "criterion") }, { value_lower: value(f, "lower"), value_upper: value(f, "upper"), reason: s(f, "reason") });
}

// --- admin ------------------------------------------------------------------
export async function saveAiSettings(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  const keys = all(f, "feature_keys");
  const features = Object.fromEntries(keys.map((k) => [k, yes(f, `feature_${k}`)]));
  const model = s(f, "model");
  if (!/^[\w.-]+\/[\w.:-]+$/.test(model)) return { error: "Choose a model from the list, or type one as company/model." };
  return write((db) => db.from("ai_settings").update({ enabled: yes(f, "enabled"), model, effort: s(f, "effort"), features, updated_by: viewer!.id, updated_at: new Date().toISOString() }).eq("id", 1), "AI settings saved.");
}

/** Admin → AI settings: which identity checks the student AI interview runs. */
export async function saveInterviewChecks(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  const checks = { id_card: yes(f, "id_card"), name: yes(f, "id_card") && yes(f, "name"), same_person: yes(f, "same_person") };
  return write((db) => db.from("ai_settings").update({ interview_checks: checks, interview_review: yes(f, "interview_review"), updated_by: viewer!.id, updated_at: new Date().toISOString() }).eq("id", 1), "Interview settings saved.");
}

export async function saveWorkflow(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  const holders = Object.fromEntries(["approve", "assign", "review", "decide", "release", "settle"].map((k) => [k, all(f, k)]));
  if (Object.values(holders).some((h) => !h.length)) return { error: "Every step needs at least one role." };
  const deadlines = Object.fromEntries(DEADLINES.map(([k, , , fallback]) => [k, Math.min(120, Math.max(1, n(f, `days_${k}`) || fallback))]));
  return write((db) => db.from("workflow_settings").update({ holders, deadlines, portfolio_weeks: Math.min(52, Math.max(1, n(f, "weeks") || 24)), updated_by: viewer!.id, updated_at: new Date().toISOString() }).eq("id", 1), "Workflow saved.");
}

// --- advisors add students ----------------------------------------------------
/** A temporary password the student replaces at first sign-in: three groups of four, no look-alike characters. */
function temporaryPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("")).join("-");
}

export async function addStudent(_p: StepState, f: FormData): Promise<StepState> {
  const password = temporaryPassword();
  const db = await createClient();
  const { error } = await db.rpc("advisor_add_student", { p_email: s(f, "email"), p_full_name: s(f, "name"), p_password: password, p_program: s(f, "program"), p_pathway: s(f, "pathway"), p_courses: all(f, "courses"), p_lower: n(f, "lower"), p_upper: n(f, "upper") });
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true, message: s(f, "email").toLowerCase(), password };
}

/** A request from the website: the advisor (after any corrections) creates the account and opens the case. */
export async function acceptRequest(_p: StepState, f: FormData): Promise<StepState> {
  const password = temporaryPassword();
  const db = await createClient();
  const { error } = await db.rpc("advisor_accept_request", { p_request: s(f, "request"), p_email: s(f, "email"), p_full_name: s(f, "name"), p_student_number: s(f, "student_number"), p_password: password, p_program: s(f, "program"), p_pathway: s(f, "pathway"), p_courses: all(f, "courses"), p_lower: n(f, "lower"), p_upper: n(f, "upper") });
  if (error) return { error: explain(error) };
  // No refresh here: the request would leave the list and take the window (and the password) with it.
  // The window refreshes the page when it closes.
  return { ok: true, message: s(f, "email").toLowerCase(), password };
}

/** Admins: which advisor looks after a program (empty: none). */
export async function setProgramAdvisor(program: string, advisor: string | null): Promise<StepState> {
  const db = await createClient();
  const { error } = await db.rpc("admin_set_program_advisor", { p_program: program, p_advisor: advisor });
  if (error) return { error: explain(error) };
  refresh();
  return { ok: true };
}

// --- case study samples (only for the demo student's own case) -----------------
export async function loadSamples(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  if (viewer?.email !== "student@demo.test") return { error: "Samples are only for the demo student." };
  const db = await createClient();
  const what = s(f, "what");
  if (what === "readiness") {
    const { data: qs } = await db.from("questionnaire_questions").select("position");
    const answers = Object.fromEntries((qs ?? []).map((q) => [q.position, !caseStudy.noAnswers.includes(q.position)]));
    const { data: has } = await db.from("documents").select("id").eq("case_id", id(f)).eq("kind", "resume").limit(1);
    if (!has?.length) await db.from("documents").insert({ case_id: id(f), kind: "resume", title: "Resume", content: caseStudy.resume });
    return put("questionnaire_responses", { case_id: id(f) }, { answers });
  }
  const { data: existing } = await db.from("documents").select("kind, title").eq("case_id", id(f));
  const rows = (caseStudy.documents as { kind: string; title: string; content: string; description?: string }[])
    .map((d) => ({ case_id: id(f), kind: d.kind, title: d.title, content: d.content, description: d.description ?? "" }))
    .filter((d) => !existing?.some((e) => e.kind === d.kind && (e.title === d.title || ["cover_letter", "resume"].includes(d.kind))));
  if (!rows.length) return { ok: true, message: "The samples are already here." };
  return write((d) => d.from("documents").insert(rows), `${rows.length} sample sections added.`);
}

/** Marks a task done and opens where it leads. */
export async function openTask(form: FormData) {
  redirect(s(form, "href") || "/workspace");
}
