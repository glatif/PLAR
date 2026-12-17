import "server-only";
import { randomUUID } from "node:crypto";
import { Behavior, createPartFromUri, FileState, GoogleGenAI, MediaResolution, Modality, ThinkingLevel, Type, type FunctionDeclaration, type GenerateContentConfig, type LiveConnectConfig } from "@google/genai";
import { mask } from "@/lib/ai/mask";
import { SIGNALS, type SignalKey } from "@/lib/interview-lab/signals";

// The interview lab (Admin → Interview lab): someone gives a resume, AI reads it (masked) and plans questions
// that draw out their experiences, then a two-minute spoken conversation runs on Gemini Live in the browser.
// The Gemini key stays on the server: the browser gets a one-use token, good for one short session, with
// the model, voice and instructions locked in. Synthetic data only (project lead, 2026-11-26).

// Gemini Live 1 (generally available 2026-12-16; same token prices as 3.8 Live). GEMINI_LIVE_MODEL overrides it.
export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-live-1";
export const PLAN_MODEL = process.env.GEMINI_PLAN_MODEL || "gemini-4-hydrogen";
/** How long the person may talk, and the hard limit on the session (the closing words fit in the difference). */
/** How long the interview may run, in minutes (the admin chooses). The session is cut off 30 seconds after. */
export const LENGTHS = [2, 5, 10, 30] as const;
export const TALK_SECONDS = 120;
export const GRACE_SECONDS = 30;
const pace: Record<number, string> = {
  2: "Aim for two or three questions, going deeper rather than wider.",
  5: "Aim for three or four of the planned questions, each with a follow-up or two.",
  10: "Cover all the planned questions, with two or three follow-ups each. Check the time about halfway.",
  30: "This is a full Discussion of Learning: cover all the planned questions in depth, and ask new questions that come from what they say. Check the time about halfway.",
};
export const VOICES = [
  { id: "Sulafat", label: "Sulafat · warm" },
  { id: "Achird", label: "Achird · friendly" },
  { id: "Aoede", label: "Aoede · light" },
  { id: "Kore", label: "Kore · steady" },
  { id: "Puck", label: "Puck · upbeat" },
  { id: "Charon", label: "Charon · calm, lower" },
] as const;

/**
 * Memory window. Every turn re-bills the whole conversation so far, so a long interview is trimmed: once the
 * conversation reaches TRIGGER tokens, the oldest talk is dropped down to TARGET (audio is about 25 tokens a
 * second, so 32k/16k keeps roughly the last 9 to 17 minutes). The instructions and question plan are always kept,
 * and the progress notes (note_progress) say which questions are done, so nothing is asked twice.
 * GEMINI_LIVE_WINDOW="trigger/target" overrides it.
 */
const [TRIGGER, TARGET] = (process.env.GEMINI_LIVE_WINDOW ?? "32000/16000").split("/").map((n) => String(Math.max(4000, Number(n) || 0)));

/** The interviewer's silent notepad: called after each answer, so the plan's progress survives the trimming. */
export const PROGRESS_TOOL: FunctionDeclaration = {
  name: "note_progress",
  description: "Silently record where the interview stands. Call it each time the person finishes answering a planned question or one of its follow-ups, and when you decide to skip a planned question. Never mention it aloud. Its reply lists which planned questions are answered and which are left.",
  behavior: Behavior.NON_BLOCKING,
  parameters: {
    type: Type.OBJECT,
    properties: {
      question: { type: Type.INTEGER, description: "The planned question's number (1, 2, 3…), or 0 for a question of your own" },
      status: { type: Type.STRING, enum: ["in_progress", "answered", "skipped"], description: "answered: covered well enough to move on; in_progress: more follow-ups to come; skipped: you won't ask it" },
      note: { type: Type.STRING, description: "Up to 20 words, neutral: what they talked about. No names, no judgement." },
    },
    required: ["question", "status", "note"],
  },
};

export const geminiReady = () => Boolean(process.env.GEMINI_API_KEY);
/** Lowest thinking the model accepts: MINIMAL, then LOW, then the model's default. */
export async function lowThinking<T>(run: (thinking: GenerateContentConfig["thinkingConfig"]) => Promise<T>): Promise<T> {
  for (const level of [ThinkingLevel.MINIMAL, ThinkingLevel.LOW]) {
    try { return await run({ thinkingLevel: level }); } catch (e) { if (!/thinking/i.test(e instanceof Error ? e.message : "")) throw e; }
  }
  return run(undefined);
}
export const client = (v1alpha = false) => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, ...(v1alpha ? { httpOptions: { apiVersion: "v1alpha" } } : {}) });

export type Question = { theme: string; question: string; follow_up: string };
export type Plan = { id: string; summary: string; opener: string; questions: Question[]; sent: string; masked: number; ms: number; created: number; who: string; label: string; started?: number; minutes?: number };

// Plans live in memory for an hour: the token step looks them up, so the browser can't change the instructions.
const store: Map<string, Plan> = ((globalThis as { __interviewPlans?: Map<string, Plan> }).__interviewPlans ??= new Map());
export const getPlan = (id: string) => store.get(id);

/** A first line like "Alex Morgan" is almost always the person's name. */
function guessName(text: string) {
  const first = text.split("\n").map((l) => l.replace(/[#*]/g, "").trim()).find(Boolean) ?? "";
  return /^(?:[A-Z][a-zA-Z'’-]+\s){1,3}[A-Z][a-zA-Z'’-]+$/.test(first) ? first : "";
}

const schema = {
  type: "object",
  properties: {
    summary: { type: "string", description: "Two sentences: who this person is and what their experience covers. No names." },
    opener: { type: "string", description: "A warm one-sentence welcome that names something specific and interesting from the resume, without names." },
    questions: {
      type: "array",
      minItems: 3,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          theme: { type: "string", description: "Two to four words" },
          question: { type: "string", description: "One open question, tied to something specific in the resume, asking for a real situation" },
          follow_up: { type: "string", description: "One short probe for what they did, what they learned or where they've used it since" },
        },
        required: ["theme", "question", "follow_up"],
      },
    },
  },
  required: ["summary", "opener", "questions"],
};

export async function makePlan(resume: string, name: string, label = ""): Promise<Plan> {
  const who = name.trim() || guessName(resume);
  const { text: sent, count } = mask(resume.slice(0, 30_000), { student: who });
  const prompt = `This is a resume. Personal details are replaced with tokens like [STUDENT].

${sent}

Plan a two-minute spoken conversation for a prior-learning interview: it should get this person talking about real experiences, in their own words, and what they learned from them (what happened, what they did, what they understood, where they've used it since).
Choose the three to five most promising experiences in the resume: a project, a responsibility, a change of direction, teaching or helping others, a problem they solved. Avoid yes/no questions, questions about dates or titles, and anything about personal life, health, age or background. Plain, friendly wording that's easy to answer out loud.`;
  const started = Date.now();
  const ai = client();
  const reply = await lowThinking((thinkingConfig) => ai.models.generateContent({ model: PLAN_MODEL, contents: prompt, config: { responseMimeType: "application/json", responseJsonSchema: schema, thinkingConfig } }));
  const out = JSON.parse(reply.text ?? "{}") as { summary: string; opener: string; questions: Question[] };
  const plan: Plan = { id: randomUUID(), summary: out.summary, opener: out.opener, questions: (out.questions ?? []).slice(0, 5), sent, masked: count, ms: Date.now() - started, created: Date.now(), who, label: label.slice(0, 200) };
  for (const [k, p] of store) if (Date.now() - p.created > 3_600_000) store.delete(k);
  store.set(plan.id, plan);
  return plan;
}

/** What the voice is told. Conduct follows the department's interview guidance: neutral, never leading. */
function instruction(plan: Plan, minutes: number) {
  const length = minutes === 1 ? "one minute" : `${minutes} minutes`;
  return `You are a warm, curious interviewer for Thompson Rivers University Open Learning's prior learning (PLAR) program. This is a practice conversation, not an assessment. Your one goal: help the person tell real stories about what they've done and learned, in their own words.

How to talk
- Speak naturally, warmly and briefly: one or two sentences per turn, then stop and listen.
- Ask one question at a time. Build each follow-up on what they just said: ask for a specific moment, what they did themselves, what they understood afterwards, or where they've used it since.
- Acknowledge answers briefly and neutrally: "Thank you", "Thanks for sharing that", "I see". Never describe or rate what they said or did: no "great", "excellent", "impressive", "practical", "smart", "good approach", and no hints about credit or outcomes. Reflect their own words back instead of judging them.
- Don't lead them or put words in their mouth. Never answer for them or assume what they would say, even after a silence. Silence is fine: give them time to think. After a long pause, gently offer to repeat or rephrase the question.
- If they seem stressed, slow down and reassure them that this is a relaxed conversation.
- Don't ask for or repeat personal details (names, contact details, employers' private matters, health, age, family, background). If the resume text has tokens like [STUDENT], never say them.
- If they speak another language, reply in that language.

Keeping track
- You have a silent notepad, the note_progress tool. Call it each time the person finishes answering a planned question or a follow-up, and when you decide to skip one. Never mention it or pause for it: keep talking naturally.
- Its reply lists which planned questions are answered and which are left. In a long conversation the earliest talk may fade from your memory: trust that list. Never ask a planned question again once it shows as answered, and never ask them to repeat something they already told you.

Time
- The whole conversation is ${length}. ${pace[minutes] ?? pace[2]}
- When you get a message in square brackets about time, follow it: finish their thought, thank them warmly, and close in one or two sentences.

Start: welcome them in one short sentence (you can use this: "${plan.opener}"), say you'll chat for about ${length}, and ask your first question. Keep the opening under 30 words in all.

About this person: ${plan.summary}

Questions you planned (use them as a guide, in any order, and follow the person's lead):
${plan.questions.map((q, i) => `${i + 1}. ${q.question} (follow-up: ${q.follow_up})`).join("\n")}`;
}

/**
 * A one-use token for one session, with everything about it locked. Google ends a connection after about ten
 * minutes, so a longer interview resumes on a new token with the handle Gemini gave: the server keeps the start
 * time, so the whole interview still ends at its length plus GRACE_SECONDS.
 */
export async function liveToken(plan: Plan, voice: string, minutes: number, handle?: string, rejoin = false) {
  const now = Date.now();
  // A new call starts the clock; a resumed or rejoined one keeps it.
  if (!handle && !(rejoin && plan.started)) { plan.started = now; plan.minutes = (LENGTHS as readonly number[]).includes(minutes) ? minutes : 2; }
  return liveSession({ instruction: instruction(plan, plan.minutes ?? 2), voice, started: plan.started ?? now, minutes: plan.minutes ?? 2, handle });
}

/**
 * A one-use Gemini Live token with everything locked: the model, the voice, the instructions, the progress tool and
 * the memory window. The session must end by `started` + `minutes` + GRACE_SECONDS; a resumed one carries on from
 * Gemini's handle. Used by the lab and by the student's interview.
 */
export async function liveSession({ instruction: text, voice, started, minutes, handle }: { instruction: string; voice: string; started: number; minutes: number; handle?: string }) {
  const now = Date.now();
  const end = started + (minutes * 60 + GRACE_SECONDS) * 1000;
  if (handle && end - now < 5_000) throw new Error("over");
  const config: LiveConnectConfig = {
    responseModalities: [Modality.AUDIO],
    systemInstruction: text,
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES.some((v) => v.id === voice) ? voice : VOICES[0].id } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    // Lets a long interview pass the audio session limit and survive a new connection.
    contextWindowCompression: { triggerTokens: TRIGGER, slidingWindow: { targetTokens: TARGET } },
    tools: [{ functionDeclarations: [PROGRESS_TOOL] }],
    sessionResumption: handle ? { handle } : {},
  };
  const token = await client(true).authTokens.create({
    config: { uses: 1, newSessionExpireTime: new Date(now + 60_000).toISOString(), expireTime: new Date(end + 30_000).toISOString(), liveConnectConstraints: { model: LIVE_MODEL, config } },
  });
  // The whole call's length (the browser times it from its own start), and how long since the call began.
  return { token: token.name!, model: LIVE_MODEL, talkSeconds: minutes * 60, sessionSeconds: minutes * 60 + GRACE_SECONDS, elapsed: Math.max(0, Math.round((now - started) / 1000)), resumed: !!handle };
}

// --- Grading ------------------------------------------------------------------
// Practice feedback for the lab, not a PLAR assessment: how much real evidence of learning the person gave.

const LEVELS = ["Strong", "Adequate", "Thin", "Not reached"];
export function signalSchema(hint: string) {
  return {
    type: "object",
    description: hint,
    properties: {
      score: { type: "integer", minimum: 0, maximum: 5, description: "0 nothing seen; 1 one brief, ordinary moment; 2 a few minor moments with likely innocent reasons; 3 a repeated pattern worth a look; 4 strong, repeated signs; 5 clear and sustained" },
      observed: { type: "boolean", description: "false when this couldn't be judged (for example no video for eye movements); then score 0" },
      reason: { type: "string", description: "At most 25 words, plain and neutral: why this score, citing what was seen or heard" },
      moments: { type: "array", maxItems: 6, items: { type: "object", properties: { at: { type: "string", description: "m:ss in the call" }, what: { type: "string", description: "At most 18 words: what was seen, heard or logged" } }, required: ["at", "what"] } },
    },
    required: ["score", "observed", "reason", "moments"],
  };
}
const gradeSchema = {
  type: "object",
  properties: {
    grade: { type: "string", enum: ["Strong", "Adequate", "Thin", "Too short to judge"], description: "Overall, for the evidence of learning given in the conversation" },
    summary: { type: "string", description: "At most two short sentences. Critical and plain: the main reason for the grade." },
    themes: {
      type: "array",
      description: "One entry per planned question, in order",
      items: {
        type: "object",
        properties: {
          theme: { type: "string" },
          rating: { type: "string", enum: LEVELS },
          comment: { type: "string", description: "At most 20 words, about the student in the third person: what was missing or what made it work, citing what they said" },
        },
        required: ["theme", "rating", "comment"],
      },
    },
    strengths: { type: "array", maxItems: 3, items: { type: "string", description: "At most 15 words" } },
    gaps: { type: "array", maxItems: 3, items: { type: "string", description: "At most 20 words, specific" } },
    next_time: { type: "array", maxItems: 3, items: { type: "string", description: "At most 20 words: one concrete thing to do differently" } },
    delivery: {
      type: "object",
      description: "How the answers were delivered, from the recording (and the pauses). Not part of the grade.",
      properties: {
        confidence: { type: "string", enum: ["Confident", "Mostly confident", "Hesitant", "Can't tell"] },
        notes: { type: "array", maxItems: 3, items: { type: "string", description: "At most 20 words: something observable (pace, pauses, clarity, posture, looking at the camera), with a time if useful" } },
      },
      required: ["confidence", "notes"],
    },
    integrity: {
      type: "object",
      description: "Overall: signs that answers were not the student's own, for a person to check. Not a finding.",
      properties: { flag: { type: "string", enum: ["None seen", "Worth a look", "Strong signs"] } },
      required: ["flag"],
    },
    signals: {
      type: "object",
      description: "The five integrity aspects, each scored 0 to 5 for how strongly it suggests outside help. For a person to check, never a conclusion.",
      properties: Object.fromEntries(SIGNALS.map((x) => [x.key, signalSchema(x.hint)])),
      required: SIGNALS.map((x) => x.key),
    },
  },
  required: ["grade", "summary", "themes", "strengths", "gaps", "next_time", "delivery", "integrity", "signals"],
};
export type Signal = { score: number; observed: boolean; reason: string; moments: { at: string; what: string }[] };
export type Grade = { grade: string; summary: string; themes: { theme: string; rating: string; comment: string }[]; strengths: string[]; gaps: string[]; next_time: string[]; delivery: { confidence: string; notes: string[] }; integrity: { flag: string; signs?: { at: string; what: string }[] }; signals?: Partial<Record<SignalKey, Signal>>; watched: boolean; ms: number };

/** With a recording, the grader watches it too (uploaded to the Gemini Files API, then deleted). */
export type TimedLine = { who: string; text: string; at?: number; end?: number };
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** The transcript with times, and how long the student waited after each question before answering. */
export function timed(lines: TimedLine[]) {
  return lines.map((l, i) => {
    const prev = lines[i - 1];
    const pause = l.who !== "ai" && prev?.who === "ai" && prev.end != null && l.at != null ? Math.max(0, l.at - prev.end) : null;
    return `[${l.at != null ? mmss(l.at) : "?"}] ${l.who === "ai" ? "Interviewer" : "Student"}${pause != null ? ` (answered after a ${pause.toFixed(0)} s pause)` : ""}: ${l.text.trim()}`;
  }).join("\n");
}

export type Activity = { at: number; kind: string; detail?: string };
/** The activity log as the grader reads it, with a short tally first. */
export function activityText(a: Activity[], talked: number) {
  if (!a.length) return "(no activity was logged: no keys, clicks or leaving the page)";
  const n = (k: string) => a.filter((x) => x.kind === k).length;
  let away = 0;
  for (let i = 0; i < a.length; i++) if (a[i].kind === "left the window" || a[i].kind === "tab hidden") { const back = a.slice(i + 1).find((x) => x.kind === "back in the window" || x.kind === "tab visible"); away += (back?.at ?? talked) - a[i].at; }
  const tally = `Tally: ${n("key")} key presses, ${n("copy-paste shortcut")} copy or paste shortcuts (Cmd/Ctrl+C, V or X), ${n("paste") + n("copy")} copy or paste events, ${n("click")} clicks, ${n("left the window") + n("tab hidden")} times away from the page (about ${Math.round(away)} s in all), ${n("left full screen")} times out of full screen, ${n("reminder shown")} gentle reminders shown to the student.`;
  return `${tally}\nEvery entry, with its exact time:\n${a.slice(0, 600).map((x) => `[${mmss(Math.max(0, x.at))}] ${x.kind}${x.detail ? `: ${x.detail}` : ""}`).join("\n")}`;
}

/** What the grader needs from the plan (also rebuilt from a saved record). */
export type GradeInput = Pick<Plan, "sent" | "questions" | "who">;

export async function gradeInterview(plan: GradeInput, lines: TimedLine[], video?: { data: Blob; type: string }, talked = 0, activity: Activity[] = []): Promise<Grade> {
  const said = timed(lines).slice(0, 40_000);
  const { text: transcript } = mask(said, { student: plan.who });
  const prompt = `You are a strict, experienced PLAR assessor giving practice feedback after a short spoken interview${talked ? ` (it lasted ${mmss(talked)})` : ""}. Judge only the student's answers, against what a prior-learning assessor needs: a specific situation, what the student did themselves, the result, what they learned, and where they have used it since. Description without reflection, vague or general claims, "we" without the student's own part, and claims that don't match the resume all count against them. A short answer is not a strong one. Don't soften it, don't praise politeness, and don't invent anything they didn't say. If they barely spoke, say so.

Resume (personal details replaced with tokens):
${plan.sent.slice(0, 20_000)}

Planned questions:
${plan.questions.map((q, i) => `${i + 1}. ${q.theme}: ${q.question} (follow-up: ${q.follow_up})`).join("\n")}

Transcript, with times from the start of the call (automatic captions, so allow for small mistakes in wording):
${transcript || "(nothing was said)"}

${video ? `The recording of the call is attached (the student's camera, both voices). Watch all of it.
- Use it to check what was really said where the captions may be wrong.
- Delivery (separate from the grade): how confident they come across, and observable body language: pace, pauses and hesitations, clarity, posture, whether they look at the camera or away. Describe what you see, with times; don't guess at feelings or personality. Don't comment on appearance, clothing, accent, setting or any disability. Remember that people from oral and Indigenous traditions, and people speaking a second language, may pause longer or look away out of respect, so say so when it could explain what you saw.
- Integrity (for a person to check, never a conclusion): score each of the five aspects in "signals" from 0 to 5, with the times of the moments behind the score. Set "integrity.flag" overall: "None seen" when every score is 0 or 1, "Strong signs" when any is 4 or 5, otherwise "Worth a look".` : `There is no recording: set delivery.confidence to "Can't tell" with no notes. In "signals", set observed to false (score 0) for eye movements and other people; judge the rest from the transcript, its pauses and the activity log.`}

Integrity aspects (score how strongly each suggests the answers weren't the student's own; most honest interviews score 0 to 1 everywhere):
${SIGNALS.map((x) => `- ${x.label}: ${x.hint}`).join("\n")}
Be fair: looking away while thinking, glancing down, pausing, fidgeting, nervousness, an accent, a second language, a disability or neurodivergence, and cultural habits (people from oral and Indigenous traditions may pause longer or avoid eye contact out of respect) are normal and are not signs of cheating. Never score on appearance or setting. When an innocent reason is likely, say so in the reason and keep the score low.

Activity on the interview page, logged by the browser with times from the start of the call (only this page: nothing outside the browser tab is visible). The student was told this would be recorded and agreed before starting:
${activityText(activity, talked)}

Write succinctly, in plain words, in the third person: refer to them as "the student" (for example "The student described…"), never "you".`;
  const started = Date.now();
  const ai = client();
  let uploaded: { name: string; uri: string; mimeType: string } | null = null;
  try {
    if (video) {
      let f = await ai.files.upload({ file: video.data, config: { mimeType: video.type, displayName: "interview-lab" } });
      for (let i = 0; f.state === FileState.PROCESSING && i < 60; i++) { await new Promise((r) => setTimeout(r, 1500)); f = await ai.files.get({ name: f.name! }); }
      if (f.state === FileState.ACTIVE && f.uri) uploaded = { name: f.name!, uri: f.uri, mimeType: f.mimeType ?? video.type };
    }
    const contents = uploaded ? [{ role: "user", parts: [createPartFromUri(uploaded.uri, uploaded.mimeType), { text: prompt }] }] : prompt;
    const reply = await lowThinking((thinkingConfig) => ai.models.generateContent({ model: PLAN_MODEL, contents, config: { responseMimeType: "application/json", responseJsonSchema: gradeSchema, mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW, thinkingConfig } }));
    return { ...(JSON.parse(reply.text ?? "{}") as Omit<Grade, "ms" | "watched">), watched: !!uploaded, ms: Date.now() - started };
  } finally {
    if (uploaded) await ai.files.delete({ name: uploaded.name }).catch(() => {});
  }
}
