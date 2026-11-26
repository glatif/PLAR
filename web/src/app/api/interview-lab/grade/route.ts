import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady, getPlan, gradeInterview } from "@/lib/interview-lab/plan";

/** Practice feedback on a finished conversation: the grader gets the resume, the planned questions, the transcript and the recording. Admins only. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  if (!geminiReady()) return Response.json({ error: "There's no Gemini key on this server yet." }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const plan = form ? getPlan(String(form.get("id") ?? "")) : undefined;
  if (!plan) return Response.json({ error: "Read the resume again: that plan has expired." }, { status: 410 });
  let raw: unknown = [];
  try { raw = JSON.parse(String(form!.get("lines") ?? "[]")); } catch {}
  const lines = (Array.isArray(raw) ? raw : []).slice(0, 400).map((l: { who?: string; text?: string; at?: number; end?: number }) => ({ who: l?.who === "ai" ? "ai" : "you", text: String(l?.text ?? "").slice(0, 4000), at: Number.isFinite(l?.at) ? Number(l.at) : undefined, end: Number.isFinite(l?.end) ? Number(l.end) : undefined }));
  const file = form!.get("video");
  let video: { data: Blob; type: string } | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > 80 * 1024 * 1024) return Response.json({ error: "The recording is too large to grade." }, { status: 400 });
    const type = file.type.split(";")[0];
    if (!["video/webm", "video/mp4"].includes(type)) return Response.json({ error: "The recording isn't a video the grader can read." }, { status: 400 });
    video = { data: file, type };
  }
  try {
    return Response.json(await gradeInterview(plan, lines, video));
  } catch {
    return Response.json({ error: "Grading didn't work. Try again." }, { status: 502 });
  }
}
