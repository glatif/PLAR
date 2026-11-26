import "server-only";
import { randomUUID } from "node:crypto";
import { GoogleGenAI, Modality, type LiveConnectConfig } from "@google/genai";
import { mask } from "@/lib/ai/mask";

// The interview lab (Admin → Interview lab): someone gives a resume, AI reads it (masked) and plans questions
// that draw out their experiences, then a two-minute spoken conversation runs on Gemini Live in the browser.
// The Gemini key stays on the server: the browser gets a one-use token, good for one short session, with
// the model, voice and instructions locked in. Synthetic data only (project lead, 2026-11-26).

export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live";
export const PLAN_MODEL = process.env.GEMINI_PLAN_MODEL || "gemini-4-hydrogen";
/** How long the person may talk, and the hard limit on the session (the closing words fit in the difference). */
export const TALK_SECONDS = 120;
const SESSION_SECONDS = 150;
export const VOICES = [
  { id: "Sulafat", label: "Sulafat · warm" },
  { id: "Achird", label: "Achird · friendly" },
  { id: "Aoede", label: "Aoede · light" },
  { id: "Kore", label: "Kore · steady" },
  { id: "Puck", label: "Puck · upbeat" },
  { id: "Charon", label: "Charon · calm, lower" },
] as const;

export const geminiReady = () => Boolean(process.env.GEMINI_API_KEY);
const client = (v1alpha = false) => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, ...(v1alpha ? { httpOptions: { apiVersion: "v1alpha" } } : {}) });

export type Question = { theme: string; question: string; follow_up: string };
export type Plan = { id: string; summary: string; opener: string; questions: Question[]; sent: string; masked: number; ms: number; created: number };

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

export async function makePlan(resume: string, name: string): Promise<Plan> {
  const who = name.trim() || guessName(resume);
  const { text: sent, count } = mask(resume.slice(0, 30_000), { student: who });
  const prompt = `This is a resume. Personal details are replaced with tokens like [STUDENT].

${sent}

Plan a two-minute spoken conversation for a prior-learning interview: it should get this person talking about real experiences, in their own words, and what they learned from them (what happened, what they did, what they understood, where they've used it since).
Choose the three to five most promising experiences in the resume: a project, a responsibility, a change of direction, teaching or helping others, a problem they solved. Avoid yes/no questions, questions about dates or titles, and anything about personal life, health, age or background. Plain, friendly wording that's easy to answer out loud.`;
  const started = Date.now();
  const ai = client();
  const ask = (thinking: boolean) =>
    ai.models.generateContent({ model: PLAN_MODEL, contents: prompt, config: { responseMimeType: "application/json", responseJsonSchema: schema, ...(thinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}) } });
  const reply = await ask(true).catch((e: Error) => (/thinking/i.test(e.message) ? ask(false) : Promise.reject(e)));
  const out = JSON.parse(reply.text ?? "{}") as { summary: string; opener: string; questions: Question[] };
  const plan: Plan = { id: randomUUID(), summary: out.summary, opener: out.opener, questions: (out.questions ?? []).slice(0, 5), sent, masked: count, ms: Date.now() - started, created: Date.now() };
  for (const [k, p] of store) if (Date.now() - p.created > 3_600_000) store.delete(k);
  store.set(plan.id, plan);
  return plan;
}

/** What the voice is told. Conduct follows the department's interview guidance: neutral, never leading. */
function instruction(plan: Plan) {
  return `You are a warm, curious interviewer for Thompson Rivers University Open Learning's prior learning (PLAR) program. This is a short practice conversation, not an assessment. Your one goal: help the person tell real stories about what they've done and learned, in their own words.

How to talk
- Speak naturally, warmly and briefly: one or two sentences per turn, then stop and listen.
- Ask one question at a time. Build each follow-up on what they just said: ask for a specific moment, what they did themselves, what they understood afterwards, or where they've used it since.
- Acknowledge answers briefly and neutrally: "Thank you", "Thanks for sharing that", "I see". Never describe or rate what they said or did: no "great", "excellent", "impressive", "practical", "smart", "good approach", and no hints about credit or outcomes. Reflect their own words back instead of judging them.
- Don't lead them or put words in their mouth. Never answer for them or assume what they would say, even after a silence. Silence is fine: give them time to think. After a long pause, gently offer to repeat or rephrase the question.
- If they seem stressed, slow down and reassure them that this is a relaxed conversation.
- Don't ask for or repeat personal details (names, contact details, employers' private matters, health, age, family, background). If the resume text has tokens like [STUDENT], never say them.
- If they speak another language, reply in that language.

Time
- The whole conversation is two minutes. Aim for two or three questions, going deeper rather than wider.
- When you get a message in square brackets about time, follow it: finish their thought, thank them warmly, and close in one or two sentences.

Start: welcome them in one short sentence (you can use this: "${plan.opener}"), say you'll chat for about two minutes, and ask your first question. Keep the opening under 30 words in all.

About this person: ${plan.summary}

Questions you planned (use them as a guide, in any order, and follow the person's lead):
${plan.questions.map((q, i) => `${i + 1}. ${q.question} (follow-up: ${q.follow_up})`).join("\n")}`;
}

/** A one-use token for one session of at most SESSION_SECONDS, with everything about the session locked. */
export async function liveToken(plan: Plan, voice: string) {
  const config: LiveConnectConfig = {
    responseModalities: [Modality.AUDIO],
    systemInstruction: instruction(plan),
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES.some((v) => v.id === voice) ? voice : VOICES[0].id } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };
  const now = Date.now();
  const token = await client(true).authTokens.create({
    config: { uses: 1, newSessionExpireTime: new Date(now + 60_000).toISOString(), expireTime: new Date(now + (SESSION_SECONDS + 60) * 1000).toISOString(), liveConnectConstraints: { model: LIVE_MODEL, config } },
  });
  return { token: token.name!, model: LIVE_MODEL, talkSeconds: TALK_SECONDS, sessionSeconds: SESSION_SECONDS };
}
