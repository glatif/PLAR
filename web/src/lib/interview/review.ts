import "server-only";
import { activityText, mmss, timed, type Activity, type TimedLine } from "@/lib/interview-lab/plan";
import { SIGNALS, type SignalKey } from "@/lib/interview-lab/signals";
import { serverClient } from "@/lib/interview/server";
import type { Json } from "@/lib/supabase/database.types";

// The AI review of a student's interview, for the assessors (2026-12-17). Run on the server as soon as the interview is
// taken (and again on an assessor's request): the recording, the timed transcript and the page activity go to Gemini
// through OpenRouter, and the notes are kept on the attempt. The AI notes what to watch and scores five integrity
// aspects 0-5; it never rates the learning or suggests credit (the assessors do that). For a person to check.

export const REVIEW_MODEL = process.env.INTERVIEW_REVIEW_MODEL || "google/gemini-4-hydrogen";
/** Recordings larger than this are reviewed from the transcript and activity only (the request would be too large). */
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;

export type Moment = { at: string; what: string };
export type ReviewSignal = { score: number; observed: boolean; reason: string; moments: Moment[] };
export type Review = {
  summary: string;
  areas: { area: string; coverage: "Discussed" | "Briefly" | "Not reached"; note: string; moments: Moment[] }[];
  delivery: string[];
  integrity_flag: "None seen" | "Worth a look" | "Strong signs";
  signals: Record<SignalKey, ReviewSignal>;
  watched: boolean;
  seconds: number;
  cost?: number;
};

const str = (description: string) => ({ type: "string", description });
const moments = (description: string) => ({ type: "array", description, items: { type: "object", additionalProperties: false, properties: { at: str("m:ss in the recording"), what: str("At most 18 words: what was seen, heard or logged") }, required: ["at", "what"] } });
const signal = (hint: string) => ({
  type: "object", additionalProperties: false, description: hint,
  properties: {
    score: { type: "integer", description: "0 nothing seen; 1 one brief, ordinary moment; 2 a few minor moments with likely innocent reasons; 3 a repeated pattern worth a look; 4 strong, repeated signs; 5 clear and sustained" },
    observed: { type: "boolean", description: "false when this couldn't be judged (for example no video for eye movements); then score 0" },
    reason: str("At most 25 words, plain and neutral: why this score, citing what was seen or heard"),
    moments: moments("Up to 6 moments behind the score, in time order"),
  },
  required: ["score", "observed", "reason", "moments"],
});
const schema = {
  type: "object", additionalProperties: false,
  properties: {
    summary: str("At most two sentences, neutral: what the interview covered and how far it got. No judgement of the quality of the learning."),
    areas: {
      type: "array", description: "One entry per area listed, in the same order",
      items: {
        type: "object", additionalProperties: false,
        properties: {
          area: str("The area's name, exactly as listed"),
          coverage: { type: "string", enum: ["Discussed", "Briefly", "Not reached"] },
          note: str("At most 25 words for the assessors: what the student talked about here and what is worth watching. No rating, no credit, no judgement of whether it meets the standard."),
          moments: moments("Up to 3 moments worth watching for this area"),
        },
        required: ["area", "coverage", "note", "moments"],
      },
    },
    delivery: { type: "array", description: "Up to 3 notes, each at most 20 words: something observable (pace, pauses, clarity, looking at the camera), with a time if useful", items: { type: "string" } },
    integrity_flag: { type: "string", enum: ["None seen", "Worth a look", "Strong signs"], description: "\"None seen\" when every score is 0 or 1, \"Strong signs\" when any is 4 or 5, otherwise \"Worth a look\"" },
    signals: { type: "object", additionalProperties: false, properties: Object.fromEntries(SIGNALS.map((x) => [x.key, signal(x.hint)])), required: SIGNALS.map((x) => x.key) },
  },
  required: ["summary", "areas", "delivery", "integrity_flag", "signals"],
};

type Input = { case_id: string; status: string; talked: number | null; transcript: TimedLine[]; activity: Activity[]; video_parts: number; video_type: string | null; pathway: string; areas: { title: string; questions: string[] }[] };

function prompt(i: Input, watched: boolean) {
  const area = i.pathway === "course" ? "learning outcome" : "competency";
  return `You help two university assessors review a student's recorded Discussion of Learning: an interview, held by an AI interviewer, about the student's prior-learning portfolio. The assessors watch it and make every judgement. Your notes help them find their way through it.

Hard rules: Do NOT rate the learning, give I/S/O ratings, judge whether a ${area} is met, or suggest credit. Describe what happened and where to look. Be neutral and specific, and write about "the student" in the third person.

The areas (one ${area} each) and the questions the assessors chose:
${i.areas.map((a, n) => `${n + 1}. ${a.title}${a.questions.length ? `: ${a.questions.join(" / ")}` : " (no question was set)"}`).join("\n")}

Transcript, with times from the start of the call (automatic captions: allow for small mistakes in wording)${i.talked ? `; the call lasted ${mmss(i.talked)}` : ""}:
${timed(i.transcript).slice(0, 60_000) || "(nothing was said)"}

${watched ? `The recording is attached (the student's camera, both voices). Watch all of it, and use it to check what was really said where the captions may be wrong.` : `There is no recording to watch: set observed to false (score 0) for eye movements and other people or voices, and judge the rest from the transcript, its pauses and the activity log.`}

Integrity (for a person to check, never a conclusion): score each of the five aspects in "signals" from 0 to 5, with the times of the moments behind each score. Most honest interviews score 0 to 1 everywhere.
${SIGNALS.map((x) => `- ${x.label}: ${x.hint}`).join("\n")}
Be fair: looking away while thinking, glancing down, pausing, nervousness, an accent, a second language, a disability or neurodivergence, and cultural habits (people from oral and Indigenous traditions may pause longer or avoid eye contact out of respect) are normal and are not signs of cheating. Never comment on appearance, clothing, accent or setting. When an innocent reason is likely, say so and keep the score low.

Activity on the interview page, logged by the browser with times from the start of the call (only this page; the student agreed to it before starting). "connection dropped/restored" entries are network problems, not the student's doing:
${activityText(i.activity, i.talked ?? 0)}`;
}

async function callModel(text: string, video: { data: Buffer; type: string } | null) {
  const content: unknown[] = [{ type: "text", text }];
  if (video) content.push({ type: "video_url", video_url: { url: `data:${video.type};base64,${video.data.toString("base64")}` } });
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json", "X-Title": "PLAR interview review" },
    body: JSON.stringify({
      model: REVIEW_MODEL,
      messages: [{ role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name: "interview_review", strict: true, schema } },
      reasoning: { effort: "low", exclude: true },
      max_tokens: 12000,
      // Only providers that don't keep or train on the data.
      provider: { data_collection: "deny", require_parameters: true },
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(300_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { error?: { message?: string }; choices?: { message?: { content?: string } }[]; usage?: { cost?: number } } | null;
  const out = body?.choices?.[0]?.message?.content;
  if (!res.ok || body?.error || !out) throw new Error(`${res.status}: ${(body?.error?.message ?? "empty answer").slice(0, 200)}`);
  return { review: JSON.parse(out.replace(/^```(?:json)?\s*|\s*```$/g, "")) as Omit<Review, "watched" | "seconds" | "cost">, cost: body?.usage?.cost };
}

/** Joins the recording parts (in order) into one file. Null if there's none, or it's too large to send. */
async function recording(i: Input, attempt: string) {
  const db = serverClient(), folder = `${i.case_id}/${attempt}`;
  const { data: files } = await db.storage.from("interviews").list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
  const names = (files ?? []).map((f) => f.name).filter((n) => /^part-\d{4}\./.test(n)).sort();
  if (!names.length) return null;
  const parts: Buffer[] = [];
  let size = 0;
  for (const n of names) {
    const { data } = await db.storage.from("interviews").download(`${folder}/${n}`);
    if (!data) continue;
    const b = Buffer.from(await data.arrayBuffer());
    size += b.length;
    if (size > MAX_VIDEO_BYTES) return null;
    parts.push(b);
  }
  return parts.length ? { data: Buffer.concat(parts), type: names[0].endsWith(".mp4") ? "video/mp4" : (i.video_type ?? "video/webm") } : null;
}

/** Reviews one attempt and keeps the result (or the error) on it. Never throws. */
export async function runReview(attempt: string) {
  const db = serverClient();
  const started = Date.now();
  try {
    if (!process.env.OPENROUTER_API_KEY) throw new Error("There's no OpenRouter key on this server.");
    await db.rpc("server_record_review", { p_attempt: attempt, p_status: "running", p_review: null as unknown as Json, p_error: "", p_model: REVIEW_MODEL });
    const { data, error } = await db.rpc("server_review_input", { p_attempt: attempt });
    if (error || !data) throw new Error("The interview couldn't be read.");
    const input = data as unknown as Input;
    const video = await recording(input, attempt).catch(() => null);
    let result: Awaited<ReturnType<typeof callModel>>, watched = !!video;
    try {
      result = await callModel(prompt(input, watched), video);
    } catch (e) {
      // A recording the service won't take: review from the transcript and activity instead.
      if (!video) throw e;
      watched = false;
      result = await callModel(prompt(input, false), null);
    }
    const review: Review = { ...result.review, watched, seconds: Math.round((Date.now() - started) / 1000), cost: result.cost };
    await db.rpc("server_record_review", { p_attempt: attempt, p_status: "done", p_review: review as unknown as Json, p_error: "", p_model: REVIEW_MODEL });
    return { ok: true as const };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`Interview review ${attempt}: ${message}`);
    await db.rpc("server_record_review", { p_attempt: attempt, p_status: "error", p_review: null as unknown as Json, p_error: message, p_model: REVIEW_MODEL }).then(() => {}, () => {});
    return { ok: false as const, error: message };
  }
}
