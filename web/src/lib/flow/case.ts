import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database, Tables } from "@/lib/supabase/database.types";

// Loads one case with everything on it. Every query runs as the signed-in person, so row-level security
// decides what comes back: a student gets their own part, an assessor gets no private ratings but their own.

type Db = Awaited<ReturnType<typeof createClient>>;
export type CaseRow = Tables<"cases">;
export type Criterion = Tables<"criteria">;
export type Doc = Tables<"documents">;
export type Person = { id: string; full_name: string };
type EventRow = Pick<Tables<"case_events">, "id" | "title" | "detail" | "occurred_at" | "audience" | "kind"> & { actor: string | null };

export type FullCase = Awaited<ReturnType<typeof loadCase>> & object;
export type AppRole = Database["public"]["Enums"]["app_role"];

export const loadCase = cache(async (reference: string) => {
  const db = await createClient();
  const { data: row } = await db
    .from("cases")
    .select("*, program:programs(code, name), student:profiles!cases_student_id_fkey(id, full_name, email), advisor:profiles!cases_advisor_id_fkey(id, full_name)")
    .eq("reference", reference)
    .maybeSingle();
  if (!row) return null;
  const id = row.id;
  const by = <T extends keyof Database["public"]["Tables"]>(t: T) => db.from(t).select("*").eq("case_id" as never, id as never);

  const [criteria, caseCourses, plan, questions, questionnaire, documents, rounds, comments, checklist, messages, extensions, decisions, assessors, sheets, ratings, iq, notes, interviews, finals, award, report, concerns, runs, events, tasks, progress, board, boardComments, attempts] =
    await Promise.all([
      db.from("criteria").select("*").order("position"),
      db.from("case_courses").select("course:courses(*)").eq("case_id", id),
      by("plan_courses").order("position" as never),
      db.from("questionnaire_questions").select("*").order("position"),
      by("questionnaire_responses").maybeSingle(),
      by("documents").order("created_at" as never),
      by("feedback_rounds").order("requested_at" as never),
      by("feedback_comments").order("created_at" as never),
      by("checklist_items").order("position" as never),
      by("messages").order("created_at" as never),
      by("extensions").order("requested_at" as never),
      db.from("case_decisions").select("*, person:profiles!case_decisions_decided_by_fkey(full_name)").eq("case_id", id).order("created_at"),
      db.from("case_assessors").select("role, assessor_id, person:profiles!case_assessors_assessor_id_fkey(full_name)").eq("case_id", id),
      by("rating_sheets"),
      by("ratings"),
      by("interview_questions").order("created_at" as never),
      by("interview_notes"),
      by("interviews").order("scheduled_at" as never, { ascending: false }),
      by("final_ratings"),
      by("case_awards").maybeSingle(),
      by("reports").maybeSingle(),
      by("concerns").order("created_at" as never, { ascending: false }),
      by("ai_runs").order("created_at" as never, { ascending: false }),
      db.from("case_events").select("id, title, detail, occurred_at, audience, kind, actor:profiles!case_events_actor_id_fkey(full_name)").eq("case_id", id).order("occurred_at", { ascending: false }).limit(60),
      by("tasks").order("due_on" as never),
      row.stage === "assessment" ? db.rpc("rating_progress", { p_case: id }) : Promise.resolve({ data: null }),
      by("prep_boards").maybeSingle(),
      db.from("prep_comments").select("id, body, created_at, author_id, author:profiles!prep_comments_author_id_fkey(full_name)").eq("case_id", id).order("created_at"),
      ["interview", "report", "review", "decision", "credit", "closed"].includes(row.stage) ? by("interview_attempts").order("created_at" as never) : Promise.resolve({ data: [] }),
    ]);

  const courses = (caseCourses.data ?? []).map((c) => c.course).filter((c): c is Tables<"courses"> => Boolean(c)).sort((a, b) => a.code.localeCompare(b.code));
  const courseIds = new Set(courses.map((c) => c.id));
  const used = (criteria.data ?? []).filter((k) => (row.pathway === "course" ? k.course_id && courseIds.has(k.course_id) : k.kind === "competency"));
  const order = new Map(courses.map((c, i) => [c.id, i]));
  used.sort((a, b) => (order.get(a.course_id ?? "") ?? 0) - (order.get(b.course_id ?? "") ?? 0) || a.position - b.position);

  return {
    ...row,
    courses,
    criteria: used,
    plan: (plan.data ?? []) as Tables<"plan_courses">[],
    competencyTitles: Object.fromEntries((criteria.data ?? []).filter((k) => k.kind === "competency").map((k) => [k.code, k.title])) as Record<string, string>,
    questions: questions.data ?? [],
    questionnaire: questionnaire.data as Tables<"questionnaire_responses"> | null,
    documents: (documents.data ?? []) as Doc[],
    rounds: (rounds.data ?? []) as Tables<"feedback_rounds">[],
    comments: (comments.data ?? []) as Tables<"feedback_comments">[],
    checklist: (checklist.data ?? []) as Tables<"checklist_items">[],
    messages: (messages.data ?? []) as Tables<"messages">[],
    extensions: (extensions.data ?? []) as Tables<"extensions">[],
    decisions: decisions.data ?? [],
    assessors: (assessors.data ?? []).map((a) => ({ id: a.assessor_id, role: a.role, name: a.person?.full_name ?? "Assessor" })),
    sheets: (sheets.data ?? []) as Tables<"rating_sheets">[],
    ratings: (ratings.data ?? []) as Tables<"ratings">[],
    interviewQuestions: (iq.data ?? []) as Tables<"interview_questions">[],
    notes: (notes.data ?? []) as Tables<"interview_notes">[],
    interview: ((interviews.data ?? []) as Tables<"interviews">[]).find((i) => i.status !== "cancelled") ?? null,
    finals: (finals.data ?? []) as Tables<"final_ratings">[],
    award: award.data as Tables<"case_awards"> | null,
    report: report.data as Tables<"reports"> | null,
    concerns: (concerns.data ?? []) as Tables<"concerns">[],
    runs: (runs.data ?? []) as Tables<"ai_runs">[],
    events: (events.data ?? []).map((e): EventRow => ({ ...e, actor: e.actor?.full_name ?? null })),
    tasks: (tasks.data ?? []) as Tables<"tasks">[],
    ratedCount: (progress as { data: number | null }).data,
    board: board.data as Tables<"prep_boards"> | null,
    attempts: (attempts.data ?? []) as Tables<"interview_attempts">[],
    boardComments: (boardComments.data ?? []).map((x) => ({ id: x.id, body: x.body, at: x.created_at, authorId: x.author_id, author: x.author?.full_name ?? "Someone" })),
  };
});

export type ListedCase = Pick<CaseRow, "id" | "reference" | "stage" | "pathway" | "started_on" | "due_on" | "updated_at" | "requested_lower" | "requested_upper" | "sections_done" | "sections_total" | "evidence_count" | "approved_at" | "closed_reason" | "released_at"> & {
  student: string;
  advisor: string | null;
  advisorId: string | null;
  program: string;
  daysInStage: number;
};

/** Every case the signed-in person can see, with how long each has been at its stage (since its last activity). */
export async function listCases(db?: Db): Promise<ListedCase[]> {
  const client = db ?? (await createClient());
  const { data } = await client
    .from("cases")
    .select("id, reference, stage, pathway, started_on, due_on, updated_at, requested_lower, requested_upper, sections_done, sections_total, evidence_count, approved_at, closed_reason, released_at, advisor_id, program:programs(code), student:profiles!cases_student_id_fkey(full_name), advisor:profiles!cases_advisor_id_fkey(full_name)")
    .order("updated_at", { ascending: false });
  return (data ?? []).map(({ program, student, advisor, advisor_id, ...c }) => ({
    ...c,
    advisorId: advisor_id,
    student: student?.full_name ?? "Student",
    advisor: advisor?.full_name ?? null,
    program: program?.code ?? "",
    daysInStage: Math.max(0, Math.floor((Date.now() - Date.parse(c.updated_at)) / 86_400_000)),
  }));
}

/** The credit range the Assessment Scale points to, from how many of the 8 competencies are rated S or O. */
export function scaleRange(met: number, available: number): [number, number] {
  const [lo, hi] = met >= 7 ? [0.9, 1] : met >= 5 ? [0.6, 0.9] : met >= 3 ? [0.3, 0.6] : met >= 1 ? [0.1, 0.3] : [0, 0];
  return [Math.round(available * lo), Math.round(available * hi)];
}
