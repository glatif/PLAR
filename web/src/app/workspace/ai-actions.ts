"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth";
import { features, SYSTEM } from "@/lib/ai/features";
import { mask, unmask, type MaskContext } from "@/lib/ai/mask";
import { aiAvailable, ask } from "@/lib/ai/openrouter";
import { featureInfo, type FeatureKey } from "@/lib/ai/types";
import { loadCase } from "@/lib/flow/case";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

export type AiResult = { ok: true; runId: string } | { ok: false; error: string };
const HOURLY_LIMIT = 40;

/** Runs one AI feature on one case, as the signed-in person. Masks first, records everything, changes nothing on the case. */
export async function runAi(feature: FeatureKey, reference: string): Promise<AiResult> {
  const def = features[feature];
  const viewer = await getViewer();
  if (!def || !viewer) return { ok: false, error: "Sign in again." };
  if (!def.roles.some((r) => viewer.roles.includes(r))) return { ok: false, error: "This isn't available to your role." };
  if (!aiAvailable()) return { ok: false, error: "AI isn't set up on this server." };

  const db = await createClient();
  const { data: settings } = await db.from("ai_settings").select("*").maybeSingle();
  if (!settings?.enabled || !(settings.features as Record<string, boolean>)[feature]) return { ok: false, error: "An admin has switched this off." };
  const c = await loadCase(reference);
  if (!c) return { ok: false, error: "That case isn't available to you." };
  const blocked = def.blocked?.(c, viewer.id);
  if (blocked) return { ok: false, error: blocked };
  const { count } = await db.from("ai_runs").select("id", { count: "exact", head: true }).eq("created_by", viewer.id).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= HOURLY_LIMIT) return { ok: false, error: "That's a lot of AI checks in an hour. Try again later." };

  const ctx: MaskContext = { student: c.student?.full_name ?? "Student", studentId: c.t_id, others: [c.advisor?.full_name, ...c.assessors.map((a) => a.name)].filter((n): n is string => Boolean(n)) };
  const masked = mask(await def.input(c, db, viewer.id), ctx);
  const base = { case_id: c.id, feature, audience: featureInfo[feature].audience, model: settings.model, input_masked: masked.text, masked_count: masked.count };
  try {
    const answer = await ask({ model: settings.model, effort: settings.effort, system: SYSTEM, user: `${def.task}\n\n<material>\n${masked.text}\n</material>`, name: feature, schema: def.schema });
    const { data, error } = await db
      .from("ai_runs")
      .insert({ ...base, model: answer.model, status: "done", output: unmask(answer.output, { ...ctx, labels: await def.labels?.(db) }) as Json, tokens_in: answer.tokensIn, tokens_out: answer.tokensOut, cost: answer.cost, duration_ms: answer.ms })
      .select("id")
      .single();
    if (error) return { ok: false, error: "The answer couldn't be saved. Try again." };
    refresh();
    return { ok: true, runId: data.id };
  } catch (e) {
    const message = e instanceof Error ? (e.name === "TimeoutError" ? "The AI took too long. Try again." : e.message) : "The AI check failed.";
    await db.from("ai_runs").insert({ ...base, status: "error", error: message.slice(0, 300) });
    refresh();
    return { ok: false, error: message.slice(0, 200) };
  }
}

/** Records what the person did with an AI answer. */
export async function recordAiAction(runId: string, action: "used" | "edited" | "dismissed") {
  const db = await createClient();
  await db.from("ai_runs").update({ human_action: action, acted_at: new Date().toISOString() }).eq("id", runId);
  refresh();
}

/** Turns an AI first pass into suggested comments on the open round. They stay suggestions until the advisor keeps them. */
export async function addSuggestedComments(runId: string, reference: string): Promise<AiResult> {
  const db = await createClient();
  const c = await loadCase(reference);
  const run = c?.runs.find((r) => r.id === runId && r.feature === "feedback");
  const round = c?.rounds.find((r) => r.status === "requested");
  if (!c || !run?.output || !round) return { ok: false, error: "There is no open round to add these to." };
  const out = run.output as unknown as { comments: { part?: string; criterion_code: string; quote: string; body: string; kind: string }[]; summary_draft: string };
  const rows = out.comments.map((x) => {
    const criterion = c.criteria.find((k) => k.code === x.criterion_code);
    const quote = x.quote.trim();
    const docs = c.documents.filter((d) => d.content);
    const ofPart = x.part && x.part !== "whole" ? c.documents.filter((d) => d.kind === x.part) : [];
    // The file the comment is about: the one holding the quote, else the only file of its part, else the
    // Demonstration of Learning file that covers its outcome (by link, or by naming the outcome's code).
    const doc = (quote && docs.find((d) => d.content.includes(quote)))
      || (ofPart.length === 1 ? ofPart[0] : null)
      || (criterion && (docs.find((d) => d.kind === "demonstration" && d.criterion_id === criterion.id) || docs.find((d) => d.kind === "demonstration" && d.content.includes(criterion.code))));
    // A quote that isn't word for word in the portfolio isn't shown as one.
    return { round_id: round.id, case_id: c.id, document_id: doc ? doc.id : null, criterion_id: criterion?.id ?? null, quote: quote && doc && doc.content.includes(quote) ? quote : null, body: x.body, kind: x.kind, source: "ai", state: "suggested" };
  });
  if (rows.length) {
    const { error } = await db.from("feedback_comments").insert(rows);
    if (error) return { ok: false, error: "Those couldn't be added. Try again." };
  }
  if (!round.summary) await db.from("feedback_rounds").update({ summary: out.summary_draft }).eq("id", round.id);
  await recordAiAction(runId, "used");
  return { ok: true, runId };
}
