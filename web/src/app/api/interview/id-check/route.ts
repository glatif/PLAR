import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady } from "@/lib/interview-lab/plan";
import { checkId, ID_TRIES, type IdResult } from "@/lib/interview/id-check";
import { interviewServerReady, serverClient } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

/**
 * The student's AI ID check: a face photo and a photo of their physical ID's front, taken just now on the camera.
 * The photos go to the AI and are then dropped; the server records only the result (with its own token, so a
 * student can't record a pass themselves).
 */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!geminiReady() || !interviewServerReady()) return Response.json({ error: "The ID check isn't available on this server yet. Tell your advisor." }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const attempt = String(form?.get("attempt") ?? "");
  const face = form?.get("face"), card = form?.get("card");
  if (!(face instanceof File) || !(card instanceof File) || face.size > 8e6 || card.size > 8e6 || !face.type.startsWith("image/") || !card.type.startsWith("image/")) {
    return Response.json({ error: "Take both photos again." }, { status: 400 });
  }
  // The attempt, as the student sees it (row-level security: only their own).
  const db = await createClient();
  const { data: a } = await db.from("interview_attempts").select("id, status, id_tries, case_id").eq("id", attempt).maybeSingle();
  const { data: mine } = a ? await db.from("cases").select("id").eq("id", a.case_id).eq("student_id", viewer.id).maybeSingle() : { data: null };
  if (!a || !mine) return Response.json({ error: "That interview isn't yours." }, { status: 404 });
  if (a.status !== "checking" || a.id_tries >= ID_TRIES) return Response.json({ error: "There are no ID checks left on this attempt." }, { status: 409 });

  let result: IdResult;
  // Development only: skip the AI (for automated tests with a fake camera). Never in production.
  if (process.env.NODE_ENV !== "production" && process.env.INTERVIEW_ID_CHECK === "skip") {
    result = { passed: true, score: 100, physical: true, name_match: true, document_type: "Skipped (development)", full_name: viewer.name, date_of_birth: "", id_last4: "", reasons: [], model: "none" };
  } else {
    try {
      result = await checkId(Buffer.from(await face.arrayBuffer()), Buffer.from(await card.arrayBuffer()), viewer.name);
    } catch {
      return Response.json({ error: "The ID check didn't work this time. It didn't use up a try: try again in a moment." }, { status: 502 });
    }
  }
  const { error } = await serverClient().rpc("server_record_id_check", { p_attempt: a.id, p_result: result as unknown as Json });
  if (error) return Response.json({ error: "The result couldn't be saved. Try again." }, { status: 500 });
  return Response.json({ passed: result.passed, score: result.score, reasons: result.reasons, triesLeft: ID_TRIES - (a.id_tries + 1) }, { headers: { "Cache-Control": "no-store" } });
}
