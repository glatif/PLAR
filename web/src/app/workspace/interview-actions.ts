"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// The student's AI interview: starting an attempt (the ID check comes first) and, after a failed check, explaining
// and asking to reschedule. The ID check result itself is recorded by the server (api/interview/id-check).

export async function beginInterview(caseId: string): Promise<{ attempt?: string; error?: string }> {
  const { data, error } = await (await createClient()).rpc("student_begin_interview", { p_case: caseId });
  if (error || !data) return { error: error && !/permission|row-level/.test(error.message) ? error.message : "Your interview can't start right now." };
  return { attempt: data };
}

export async function explainId(attempt: string, explanation: string): Promise<{ ok?: boolean; error?: string }> {
  const { error } = await (await createClient()).rpc("student_explain_id", { p_attempt: attempt, p_explanation: explanation.slice(0, 2000) });
  if (error) return { error: /permission|row-level/.test(error.message) ? "That didn't work. Reload the page and try again." : error.message };
  refresh();
  return { ok: true };
}
