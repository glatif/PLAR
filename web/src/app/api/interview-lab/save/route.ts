import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { getPlan, LIVE_MODEL, PLAN_MODEL } from "@/lib/interview-lab/plan";
import { createClient } from "@/lib/supabase/server";
import type { Progress, Usage } from "@/lib/interview-lab/usage";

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
  // Token use and progress notes from the call (shapes checked, sizes capped).
  let usage: Usage | null = null, progress: Progress[] = [];
  try {
    const u = JSON.parse(String(form.get("usage") ?? "null")) as Usage | null;
    const n = (v: unknown) => Math.max(0, Math.min(1e9, Math.round(Number(v) || 0)));
    const counts = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 8).map(([k, v]) => [k.slice(0, 12), n(v)]));
    if (u && typeof u === "object" && n(u.turns) > 0) usage = { turns: n(u.turns), prompt: n(u.prompt), response: n(u.response), cached: n(u.cached), thoughts: n(u.thoughts), input: counts(u.input), output: counts(u.output), series: (Array.isArray(u.series) ? u.series : []).slice(0, 1000).map((r) => [n(r?.[0]), n(r?.[1]), n(r?.[2]), n(r?.[3])] as [number, number, number, number]) };
  } catch {}
  try {
    const p = JSON.parse(String(form.get("progress") ?? "[]"));
    progress = (Array.isArray(p) ? p : []).slice(0, 200).map((x: Progress) => ({ q: Math.max(0, Math.min(20, Math.round(Number(x?.q) || 0))), status: (["in_progress", "answered", "skipped"] as const).find((v) => v === x?.status) ?? "in_progress", note: String(x?.note ?? "").slice(0, 300), at: Number(x?.at) || 0 }));
  } catch {}
  // The page activity log (keys, clicks, leaving the page), as the student agreed before starting.
  let activity: { at: number; kind: string; detail?: string }[] = [];
  try {
    const a = JSON.parse(String(form.get("activity") ?? "[]"));
    activity = (Array.isArray(a) ? a : []).slice(0, 3000).map((x: { at?: number; kind?: string; detail?: string }) => ({ at: Math.round((Number(x?.at) || 0) * 10) / 10, kind: String(x?.kind ?? "").slice(0, 40), ...(x?.detail ? { detail: String(x.detail).slice(0, 60) } : {}) })).filter((x) => x.kind);
  } catch {}
  const db = await createClient();
  const { data: row, error } = await db.from("interview_lab_sessions").insert({
    created_by: viewer.id, resume_label: plan.label, resume_sent: plan.sent, masked: plan.masked, hidden_name: plan.who, summary: plan.summary, questions: plan.questions,
    voice: String(form.get("voice") ?? "").slice(0, 40), live_model: LIVE_MODEL, plan_model: PLAN_MODEL, transcript, talked_seconds: Math.min(9999, Math.max(0, Number(form.get("talked")) || 0)), usage, progress, activity,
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
