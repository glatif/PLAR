import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady, liveSession } from "@/lib/interview-lab/plan";
import { interviewInstruction, plannedQuestions, type Script } from "@/lib/interview/plan";
import { interviewServerReady, serverClient } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";

/**
 * A one-use Gemini Live token for the student's interview (or to resume it), with the instructions built here from
 * the locked questions. The student's own session starts the call (it must have passed the ID check); the script is
 * read with the server's token, so the questions never reach the browser before they're asked.
 */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!geminiReady() || !interviewServerReady()) return Response.json({ error: "The interview isn't available on this server yet. Tell your advisor." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { attempt?: string; voice?: string; handle?: string };
  const db = await createClient();
  const { data: started, error } = await db.rpc("student_start_call", { p_attempt: String(body.attempt ?? "") });
  if (error || !started) return Response.json({ error: error?.message && !/permission|row-level/.test(error.message) ? error.message : "The interview can't start." }, { status: 409 });
  const { data: script, error: noScript } = await serverClient().rpc("server_interview_script", { p_attempt: String(body.attempt) });
  if (noScript || !script) return Response.json({ error: "The interview questions couldn't be loaded. Try again." }, { status: 502 });
  const s = script as unknown as Script;
  const { started_at, minutes } = started as { started_at: string; minutes: number };
  try {
    const t = await liveSession({ instruction: interviewInstruction(s), voice: String(body.voice ?? ""), started: Date.parse(started_at), minutes, handle: typeof body.handle === "string" && body.handle ? body.handle.slice(0, 2000) : undefined });
    // The question themes only (for the progress notes), never the questions themselves.
    return Response.json({ ...t, questions: plannedQuestions(s).map((q) => ({ theme: q.theme, question: "", follow_up: "" })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof Error && e.message === "over") return Response.json({ error: "The interview's time is up." }, { status: 410 });
    return Response.json({ error: "The interviewer couldn't connect. Try again in a moment." }, { status: 502 });
  }
}
