"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// The student's AI interview: starting an attempt (the ID check comes first) and, after a failed check, explaining
// and asking to reschedule. The ID check result itself is recorded by the server (api/interview/id-check).

export async function beginInterview(caseId: string): Promise<{ attempt?: string; ready?: boolean; error?: string }> {
  const db = await createClient();
  const { data, error } = await db.rpc("student_begin_interview", { p_case: caseId });
  if (error) return { error: !/permission|row-level/.test(error.message) ? error.message : "Your interview can't start right now." };
  // Null: an earlier call was cut off too far in to restart on their own.
  if (!data) { refresh(); return { error: "Your interview was cut off. Your advisor has been told and will open it again." }; }
  // After an early cut-off, the ID check carries over: straight back to the interview.
  const { data: a } = await db.from("interview_attempts").select("status").eq("id", data).maybeSingle();
  return { attempt: data, ready: a?.status === "ready" };
}

export async function explainId(attempt: string, explanation: string): Promise<{ ok?: boolean; error?: string }> {
  const { error } = await (await createClient()).rpc("student_explain_id", { p_attempt: attempt, p_explanation: explanation.slice(0, 2000) });
  if (error) return { error: /permission|row-level/.test(error.message) ? "That didn't work. Reload the page and try again." : error.message };
  refresh();
  return { ok: true };
}
