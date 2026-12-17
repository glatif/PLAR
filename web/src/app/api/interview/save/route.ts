import { after, type NextRequest } from "next/server";
import { runReview } from "@/lib/interview/review";
import { getViewer } from "@/lib/auth";
import { LIVE_MODEL } from "@/lib/interview-lab/plan";
import { interviewServerReady, serverClient } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

/** Keeps what the student's call left: the timed transcript, the progress notes, the activity log and token use.
 *  The recording itself went up in parts while the call ran (straight to the private bucket). */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const num = (v: unknown, max = 1e9) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  const transcript = arr(b.lines).slice(0, 1500).map((l: { who?: string; text?: string; at?: number; end?: number }) => ({
    who: l?.who === "ai" ? "ai" : "you", text: String(l?.text ?? "").slice(0, 4000), at: Number(l?.at) || 0, ...(Number.isFinite(l?.end) ? { end: Number(l.end) } : {}),
  }));
  const progress = arr(b.progress).slice(0, 400).map((x: { q?: number; status?: string; note?: string; at?: number }) => ({
    q: num(x?.q, 99), status: ["in_progress", "answered", "skipped"].includes(String(x?.status)) ? String(x.status) : "in_progress", note: String(x?.note ?? "").slice(0, 300), at: Number(x?.at) || 0,
  }));
  const activity = arr(b.activity).slice(0, 6000).map((x: { at?: number; kind?: string; detail?: string }) => ({
    at: Math.round((Number(x?.at) || 0) * 10) / 10, kind: String(x?.kind ?? "").slice(0, 40), ...(x?.detail ? { detail: String(x.detail).slice(0, 60) } : {}),
  })).filter((x) => x.kind);
  const u = (b.usage && typeof b.usage === "object" ? b.usage : null) as Record<string, unknown> | null;
  const counts = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 8).map(([k, v]) => [k.slice(0, 12), num(v)]));
  const usage = u && num(u.turns) > 0 ? { turns: num(u.turns), prompt: num(u.prompt), response: num(u.response), cached: num(u.cached), thoughts: num(u.thoughts), input: counts(u.input), output: counts(u.output), series: arr(u.series).slice(0, 2000).map((r) => [num(r?.[0]), num(r?.[1]), num(r?.[2]), num(r?.[3])]) } : null;
  const type = String(b.videoType ?? "").split(";")[0];
  const db = await createClient();
  const args = {
    p_attempt: String(b.attempt ?? ""), p_transcript: transcript as Json, p_talked: num(b.talked, 99999), p_usage: usage as Json, p_progress: progress as Json, p_activity: activity as Json,
    p_video_type: ["video/webm", "video/mp4"].includes(type) ? type : "", p_video_parts: num(b.videoParts, 999), p_video_bytes: num(b.videoBytes, 1e12), p_voice: String(b.voice ?? "").slice(0, 40), p_model: LIVE_MODEL,
  };
  // A call cut off by a lost connection is kept as interrupted, not taken: early on, the student can start again.
  if (b.interrupted === true) {
    const { data, error } = await db.rpc("student_interrupt_interview", args);
    if (error) return Response.json({ error: /permission|row-level/.test(error.message) ? "This interview isn't yours." : error.message }, { status: 409 });
    return Response.json({ ok: true, interrupted: true, retry: (data as { retry?: boolean } | null)?.retry === true });
  }
  const { error } = await db.rpc("student_save_interview", args);
  if (error) return Response.json({ error: /permission|row-level/.test(error.message) ? "This interview isn't yours." : error.message }, { status: 409 });
  // The face photo kept for the same-person checks goes now (after any last check has had a moment to finish).
  const { data: a } = await db.from("interview_attempts").select("id, case_id").eq("id", String(b.attempt ?? "")).maybeSingle();
  if (a && interviewServerReady()) setTimeout(() => void serverClient().storage.from("interviews").remove([`${a.case_id}/${a.id}/reference-face.jpg`]).catch(() => {}), 20_000);
  // The AI review for the assessors, after the response (it takes a minute or two), when the admin has it on.
  const { data: settings } = await db.from("ai_settings").select("interview_review").maybeSingle();
  if (a && interviewServerReady() && settings?.interview_review !== false) after(() => runReview(a.id));
  return Response.json({ ok: true });
}
