import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { getPlan, LIVE_MODEL, PLAN_MODEL } from "@/lib/interview-lab/plan";
import { createClient } from "@/lib/supabase/server";

/** Keeps a finished interview: the plan, the transcript and the recording (private bucket). Admins only, as themselves. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  const form = await request.formData().catch(() => null);
  const plan = form ? getPlan(String(form.get("id") ?? "")) : undefined;
  if (!form || !plan) return Response.json({ error: "Read the resume again: that plan has expired." }, { status: 410 });
  let raw: unknown = [];
  try { raw = JSON.parse(String(form.get("lines") ?? "[]")); } catch {}
  const transcript = (Array.isArray(raw) ? raw : []).slice(0, 400).map((l: { who?: string; text?: string; at?: number; end?: number }) => ({
    who: l?.who === "ai" ? "ai" : "you", text: String(l?.text ?? "").slice(0, 4000), at: Number(l?.at) || 0, ...(Number.isFinite(l?.end) ? { end: Number(l.end) } : {}),
  }));
  const db = await createClient();
  const { data: row, error } = await db.from("interview_lab_sessions").insert({
    created_by: viewer.id, resume_label: plan.label, resume_sent: plan.sent, masked: plan.masked, hidden_name: plan.who, summary: plan.summary, questions: plan.questions,
    voice: String(form.get("voice") ?? "").slice(0, 40), live_model: LIVE_MODEL, plan_model: PLAN_MODEL, transcript, talked_seconds: Math.min(9999, Math.max(0, Number(form.get("talked")) || 0)),
  }).select("id").single();
  if (error || !row) return Response.json({ error: "The interview couldn't be saved." }, { status: 500 });
  const video = form.get("video");
  if (video instanceof File && video.size > 0 && video.size <= 100 * 1024 * 1024) {
    const type = video.type.split(";")[0];
    if (type === "video/webm" || type === "video/mp4") {
      const path = `${row.id}/recording.${type === "video/mp4" ? "mp4" : "webm"}`;
      const { error: stored } = await db.storage.from("interview-lab").upload(path, video, { contentType: type });
      if (!stored) await db.from("interview_lab_sessions").update({ video_path: path, video_type: type, video_bytes: video.size }).eq("id", row.id);
      else return Response.json({ id: row.id, warning: "Saved, but the recording couldn't be stored." });
    }
  }
  return Response.json({ id: row.id });
}
