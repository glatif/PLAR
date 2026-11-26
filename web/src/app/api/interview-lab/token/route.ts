import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady, getPlan, liveToken } from "@/lib/interview-lab/plan";

/** A one-use token for one two-minute Gemini Live session, with the plan's instructions locked in. Admins only. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.workspaces.includes("admin")) return Response.json({ error: "Not found" }, { status: 404 });
  if (!geminiReady()) return Response.json({ error: "There's no Gemini key on this server yet." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { id?: string; voice?: string };
  const plan = body.id ? getPlan(body.id) : undefined;
  if (!plan) return Response.json({ error: "Read the resume again: that plan has expired." }, { status: 410 });
  try {
    return Response.json(await liveToken(plan, String(body.voice ?? "")), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Gemini didn't give a session. Try again in a moment." }, { status: 502 });
  }
}
