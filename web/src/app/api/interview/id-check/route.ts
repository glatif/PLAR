import type { NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { geminiReady } from "@/lib/interview-lab/plan";
import { readChecks } from "@/lib/interview/checks";
import { checkId, ID_TRIES, type IdResult } from "@/lib/interview/id-check";
import { interviewServerReady, serverClient } from "@/lib/interview/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

/**
 * The student's ID check, as the admin's switches say (Admin → AI settings):
 * - photo ID check on: a face photo and a photo of their physical ID, checked by AI (and the name, if that's on);
 * - off: nothing is checked, and the case says it was skipped;
 * - same person throughout on: the face photo is kept until the interview ends, to compare with the call.
 * The ID photo is never kept. The server records the result with its own token, so a student can't record a pass.
 */
export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!interviewServerReady()) return Response.json({ error: "The interview isn't available on this server yet. Tell your advisor." }, { status: 503 });
  const db = await createClient();
  const { data: settings } = await db.from("ai_settings").select("interview_checks").maybeSingle();
  const checks = readChecks(settings?.interview_checks);
  if ((checks.id_card || checks.same_person) && !geminiReady()) return Response.json({ error: "The ID check isn't available on this server yet. Tell your advisor." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const attempt = String(form?.get("attempt") ?? "");
  const face = form?.get("face"), card = form?.get("card");
  const isImage = (f: unknown): f is File => f instanceof File && f.size > 0 && f.size <= 8e6 && f.type.startsWith("image/");
  if ((checks.id_card || checks.same_person) && !isImage(face)) return Response.json({ error: "Take the face photo again." }, { status: 400 });
  if (checks.id_card && !isImage(card)) return Response.json({ error: "Take the photo of your ID again." }, { status: 400 });

  // The attempt, as the student sees it (row-level security: only their own).
  const { data: a } = await db.from("interview_attempts").select("id, status, id_tries, case_id").eq("id", attempt).maybeSingle();
  const { data: mine } = a ? await db.from("cases").select("id").eq("id", a.case_id).eq("student_id", viewer.id).maybeSingle() : { data: null };
  if (!a || !mine) return Response.json({ error: "That interview isn't yours." }, { status: 404 });
  if (a.status !== "checking" || a.id_tries >= ID_TRIES) return Response.json({ error: "There are no ID checks left on this attempt." }, { status: 409 });

  const server = serverClient();
  const { data: who } = await server.rpc("server_student_names", { p_attempt: a.id });
  const names = who as { full_name?: string; request_name?: string } | null;
  const legal = names?.full_name ?? "", requested = names?.request_name ?? "";

  let result: IdResult;
  if (!checks.id_card || (process.env.NODE_ENV !== "production" && process.env.INTERVIEW_ID_CHECK === "skip")) {
    // The photo ID check is off (or skipped in development): nothing is compared.
    result = { passed: true, skipped: true, score: 0, physical: false, name_match: false, document_type: "", full_name: "", date_of_birth: "", id_last4: "", reasons: [], model: "" };
  } else {
    try {
      result = await checkId(Buffer.from(await (face as File).arrayBuffer()), Buffer.from(await (card as File).arrayBuffer()), [legal, requested], checks.name);
    } catch {
      return Response.json({ error: "The ID check didn't work this time. It didn't use up a try: try again in a moment." }, { status: 502 });
    }
  }
  result = { ...result, checks, account_name: legal, request_name: requested && requested !== legal ? requested : "" };

  // A face photo left by an earlier attempt that never finished goes now.
  const { data: earlier } = await db.from("interview_attempts").select("id").eq("case_id", a.case_id).neq("id", a.id);
  if (earlier?.length) await server.storage.from("interviews").remove(earlier.map((x) => `${a.case_id}/${x.id}/reference-face.jpg`)).catch(() => {});
  // Same person throughout: keep the face photo, only until the interview ends.
  if (result.passed && checks.same_person && isImage(face)) {
    const { error: kept } = await server.storage.from("interviews").upload(`${a.case_id}/${a.id}/reference-face.jpg`, face, { contentType: "image/jpeg", upsert: true });
    if (kept) return Response.json({ error: "Your photo couldn't be saved. Try again." }, { status: 500 });
  }
  const { error } = await server.rpc("server_record_id_check", { p_attempt: a.id, p_result: result as unknown as Json });
  if (error) return Response.json({ error: "The result couldn't be saved. Try again." }, { status: 500 });
  return Response.json({ passed: result.passed, skipped: !!result.skipped, score: result.score, reasons: result.reasons, triesLeft: ID_TRIES - (a.id_tries + 1) }, { headers: { "Cache-Control": "no-store" } });
}
