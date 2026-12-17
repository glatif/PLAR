import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { runReview } from "@/lib/interview/review";
import { interviewServerReady } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";

/** Staff on the case (not the student) run the AI review again, for example after it failed. Waits for the result. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!interviewServerReady() || !process.env.OPENROUTER_API_KEY) return Response.json({ error: "The AI review isn't available on this server." }, { status: 503 });
  const { attempt } = (await request.json().catch(() => ({}))) as { attempt?: string };
  const db = await createClient();
  // Row-level security: only the student and staff on the case can read the attempt; the student is turned away here.
  const { data: a } = await db.from("interview_attempts").select("id, case_id, started_at, review_status").eq("id", String(attempt ?? "")).maybeSingle();
  const { data: own } = a ? await db.from("cases").select("id").eq("id", a.case_id).eq("student_id", viewer.id).maybeSingle() : { data: null };
  if (!a || own) return Response.json({ error: "Not found" }, { status: 404 });
  if (!a.started_at) return Response.json({ error: "There's no interview to review yet." }, { status: 409 });
  const { data: settings } = await db.from("ai_settings").select("interview_review").maybeSingle();
  if (settings?.interview_review === false) return Response.json({ error: "The AI review is switched off (Admin → AI settings)." }, { status: 409 });
  const r = await runReview(a.id);
  return Response.json(r, { status: r.ok ? 200 : 502 });
}
