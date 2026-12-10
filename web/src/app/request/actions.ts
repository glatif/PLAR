"use server";

import { createClient } from "@/lib/supabase/server";

export type RequestState = { ok?: boolean; error?: string; name?: string; email?: string };

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const n = (f: FormData, k: string) => Math.max(0, Math.round(Number(f.get(k) ?? 0)) || 0);

/** The public request form. No sign-in: the database checks every field and limits how often it can be used. */
export async function submitRequest(_p: RequestState, f: FormData): Promise<RequestState> {
  // A field people never see: anything typed in it came from a bot, which is told it worked.
  if (s(f, "website")) return { ok: true, name: s(f, "name"), email: s(f, "email") };
  if (s(f, "consent") !== "yes") return { error: "Please confirm that PLAR advisors may contact you about this request." };
  const db = await createClient();
  const { error } = await db.rpc("submit_plar_request", {
    p_full_name: s(f, "name"), p_email: s(f, "email"), p_student_number: s(f, "student_number"), p_program: s(f, "program"),
    p_pathway: s(f, "pathway"), p_courses: f.getAll("courses").map(String).filter(Boolean), p_lower: n(f, "lower"), p_upper: n(f, "upper"), p_note: s(f, "note"),
  });
  if (error) {
    const own = ["22023", "23505", "54000"].includes(error.code ?? "") && !/duplicate key|permission denied/.test(error.message);
    return { error: own ? error.message : "Your request couldn't be sent. Please try again in a few minutes." };
  }
  return { ok: true, name: s(f, "name"), email: s(f, "email").toLowerCase() };
}
