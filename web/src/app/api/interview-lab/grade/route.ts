import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady, gradeInterview, type Activity, type TimedLine } from "@/lib/interview-lab/plan";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

/** Grades a saved interview: the grader gets the resume, the planned questions, the timed transcript and the recording. Admins only. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  if (!geminiReady()) return Response.json({ error: "There's no Gemini key on this server yet." }, { status: 503 });
  const { record } = (await request.json().catch(() => ({}))) as { record?: string };
  const db = await createClient();
  const { data: row } = record ? await db.from("interview_lab_sessions").select("*").eq("id", record).maybeSingle() : { data: null };
  if (!row) return Response.json({ error: "That interview isn't there any more." }, { status: 404 });
  let video: { data: Blob; type: string } | undefined;
  if (row.video_path) {
    const { data } = await db.storage.from("interview-lab").download(row.video_path);
    if (data) video = { data, type: row.video_type ?? "video/webm" };
  }
  try {
    const grade = await gradeInterview({ sent: row.resume_sent, questions: row.questions as never, who: row.hidden_name }, (row.transcript ?? []) as TimedLine[], video, Number(row.talked_seconds) || 0, (row.activity ?? []) as Activity[]);
    await db.from("interview_lab_sessions").update({ grade: grade as unknown as Json, graded_at: new Date().toISOString() }).eq("id", row.id);
    return Response.json(grade);
  } catch {
    return Response.json({ error: "Grading didn't work. Try again." }, { status: 502 });
  }
}
