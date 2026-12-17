import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady } from "@/lib/interview-lab/plan";
import { readChecks } from "@/lib/interview/checks";
import { compareFaces } from "@/lib/interview/id-check";
import { interviewServerReady, serverClient } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Same person throughout: one camera frame from the call, compared with the face photo from the start. The result is
 * recorded for the assessors (by the server's own token); the student isn't told and the call goes on regardless.
 */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!geminiReady() || !interviewServerReady()) return Response.json({ ok: false }, { status: 503 });
  const db = await createClient();
  const { data: settings } = await db.from("ai_settings").select("interview_checks").maybeSingle();
  if (!readChecks(settings?.interview_checks).same_person) return Response.json({ ok: false, off: true });
  const form = await request.formData().catch(() => null);
  const frame = form?.get("frame");
  const at = Math.max(0, Number(form?.get("at")) || 0);
  if (!(frame instanceof File) || !frame.size || frame.size > 4e6) return Response.json({ error: "No frame." }, { status: 400 });
  const { data: a } = await db.from("interview_attempts").select("id, case_id, status").eq("id", String(form?.get("attempt") ?? "")).maybeSingle();
  const { data: mine } = a ? await db.from("cases").select("id").eq("id", a.case_id).eq("student_id", viewer.id).maybeSingle() : { data: null };
  if (!a || !mine) return Response.json({ error: "That interview isn't yours." }, { status: 404 });
  const server = serverClient();
  const { data: ref } = await server.storage.from("interviews").download(`${a.case_id}/${a.id}/reference-face.jpg`);
  if (!ref) return Response.json({ ok: false, reason: "no reference photo" });
  try {
    const r = await compareFaces(Buffer.from(await ref.arrayBuffer()), Buffer.from(await frame.arrayBuffer()));
    await server.rpc("server_record_face_check", { p_attempt: a.id, p_at: at, p_score: r.score, p_note: r.note });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
}
