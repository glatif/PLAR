import "server-only";
import sharp from "sharp";
import { client, lowThinking, PLAN_MODEL } from "@/lib/interview-lab/plan";

// The AI identity check before the student's interview (no person approves it; decision 2026-12-17). The student
// holds their physical photo ID up to the camera after a face photo. The model compares the two and reads only what
// the check needs. Nothing else on the card is read into the system, and the photos are never stored.

/** Same-person confidence (0–100) below this doesn't pass. */
export const ID_THRESHOLD = 30;
/** ID checks per attempt, then only "explain and ask to reschedule". */
export const ID_TRIES = 3;

export type IdResult = {
  passed: boolean;
  skipped?: boolean;
  /** false: the admin's photo ID switch is off, so the result is kept for staff but never stops the student. */
  enforced?: boolean;
  /** What the AI itself concluded (kept when the check isn't enforced). */
  ai_passed?: boolean;
  account_name?: string;
  request_name?: string;
  checks?: { id_card: boolean; name: boolean; same_person: boolean };
  score: number;
  physical: boolean;
  name_match: boolean;
  document_type: string;
  full_name: string;
  date_of_birth: string;
  id_last4: string;
  reasons: string[];
  model: string;
};

const schema = {
  type: "object",
  properties: {
    same_person_percent: { type: "integer", minimum: 0, maximum: 100, description: "How likely the face photo and the ID's portrait show the same person, 0 to 100" },
    face_visible: { type: "boolean", description: "One person's face is clearly visible in the face photo" },
    portrait_visible: { type: "boolean", description: "The ID's portrait photo is visible clearly enough to compare" },
    physical_card: { type: "boolean", description: "true only for a real physical card held up to the camera. false for an ID shown on a phone, tablet or computer screen, a printout or photocopy, or a photo of a photo" },
    not_physical_reason: { type: "string", description: "If physical_card is false: what shows it (for example screen edges, pixels, glare from a screen, an app interface). Otherwise empty" },
    document_type: { type: "string", description: "The kind of ID and who issued it, for example \"BC Driver's Licence\", \"Canadian passport\", \"BC Services Card\". Empty if unclear" },
    full_name: { type: "string", description: "The holder's name exactly as printed. Empty if unreadable" },
    date_of_birth: { type: "string", description: "YYYY-MM-DD if the full date is readable, otherwise empty" },
    id_number: { type: "string", description: "The document or licence number as printed. Empty if there isn't one or it's unreadable" },
    problems: {
      type: "array",
      maxItems: 4,
      items: { type: "string", description: "At most 20 words, written to the student, kind and practical, for example \"The card is blurry: hold it closer and keep it still.\"" },
      description: "What stopped a clear check, if anything: blur, glare, the card cut off, the face not visible, a screen instead of a card, the portrait not matching. Empty if everything was clear",
    },
  },
  required: ["same_person_percent", "face_visible", "portrait_visible", "physical_card", "not_physical_reason", "document_type", "full_name", "date_of_birth", "id_number", "problems"],
};

const prompt = `You check a student's identity before their university interview. You get two photos taken just now on their webcam:
1. The student's face.
2. The front of their photo ID, held up to the camera.

Do three things.
A. Compare the face in photo 1 with the portrait on the ID in photo 2. Give same_person_percent from 0 to 100. Allow for age, glasses, hair, lighting and webcam quality. If either face can't be seen clearly, say so in problems and give a low percentage.
B. Decide whether photo 2 shows a physical card. Only a real physical card is accepted. A digital ID on a phone, tablet or computer screen is NOT accepted, and neither is a printout, photocopy or a photo of a photo. Look for screen edges, pixels or moiré, a phone's frame, an app's interface, or screen glare. If it isn't a physical card, set physical_card to false and say why.
C. Read only these from the ID: the kind of document, the holder's full name, the date of birth and the ID number.

Data rules, strictly: Do NOT read, copy or mention anything else on the card: no address, no physical description (eye colour, hair colour, height, weight, sex), no signature, no expiry or issue dates, no barcode or machine-readable text, no restrictions or classes. Copy the name and number exactly as printed; use an empty string for anything you can't read. Never guess.

Write problems to the student: plain, kind and practical, so they know what to fix.`;

const toJpeg = async (data: Buffer, longSide: number) =>
  (await sharp(data).rotate().resize({ width: longSide, height: longSide, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()).toString("base64");

const words = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s'-]/g, " ").split(/[\s'-]+/).filter((w) => w.length > 1);

/**
 * Lenient name match: the family name (last word on the account) appears on the card, or at least two name words
 * match. Middle names, initials and order don't matter.
 */
export function namesMatch(account: string, card: string) {
  const a = words(account), c = new Set(words(card));
  if (!a.length || !c.size) return false;
  return c.has(a.at(-1)!) || a.filter((w) => c.has(w)).length >= 2;
}

/**
 * Checks the card and the face. `names`: the legal name on the account first, then the name in the student's request
 * (if different); the name on the card must match one of them when `checkName` is on.
 */
export async function checkId(face: Buffer, card: Buffer, names: string[], checkName: boolean): Promise<IdResult> {
  const [f, c] = await Promise.all([toJpeg(face, 1024), toJpeg(card, 1600)]);
  const ai = client();
  const reply = await lowThinking((thinkingConfig) => ai.models.generateContent({
    model: PLAN_MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }, { text: "Photo 1: the student's face." }, { inlineData: { mimeType: "image/jpeg", data: f } }, { text: "Photo 2: the front of their ID." }, { inlineData: { mimeType: "image/jpeg", data: c } }] }],
    config: { responseMimeType: "application/json", responseJsonSchema: schema, thinkingConfig, temperature: 0 },
  }));
  const r = JSON.parse(reply.text ?? "{}") as { same_person_percent?: number; face_visible?: boolean; portrait_visible?: boolean; physical_card?: boolean; not_physical_reason?: string; document_type?: string; full_name?: string; date_of_birth?: string; id_number?: string; problems?: string[] };
  const score = Math.max(0, Math.min(100, Math.round(Number(r.same_person_percent) || 0)));
  const physical = r.physical_card === true;
  const nameMatch = !!r.full_name && names.filter(Boolean).some((n) => namesMatch(n, r.full_name!));
  const reasons: string[] = [];
  if (!physical) reasons.push(`We need your physical ID card, not a digital or printed copy.${r.not_physical_reason ? ` ${r.not_physical_reason.slice(0, 140)}` : ""}`);
  if (physical && score < ID_THRESHOLD) reasons.push("We couldn't match your face with the photo on your ID.");
  if (checkName && physical && r.full_name && !nameMatch) reasons.push("The name on the ID doesn't match your legal name on your PLAR account. If your name has changed, explain below.");
  if (checkName && physical && !r.full_name) reasons.push("We couldn't read the name on your ID.");
  for (const p of r.problems ?? []) if (reasons.length < 4 && p.trim()) reasons.push(p.trim().slice(0, 200));
  const passed = physical && score >= ID_THRESHOLD && (!checkName || nameMatch) && r.face_visible !== false && r.portrait_visible !== false;
  return {
    passed, score, physical, name_match: nameMatch,
    document_type: (r.document_type ?? "").slice(0, 80),
    full_name: (r.full_name ?? "").slice(0, 120),
    date_of_birth: /^\d{4}-\d{2}-\d{2}$/.test(r.date_of_birth ?? "") ? r.date_of_birth! : "",
    // Only the last four characters of the number are ever kept.
    id_last4: (r.id_number ?? "").replace(/[^A-Za-z0-9]/g, "").slice(-4),
    reasons: passed ? [] : reasons.slice(0, 4),
    model: PLAN_MODEL,
  };
}

const faceSchema = {
  type: "object",
  properties: {
    same_person_percent: { type: "integer", minimum: 0, maximum: 100, description: "How likely photo 1 and photo 2 show the same person, 0 to 100" },
    note: { type: "string", description: "At most 15 words, neutral: what limited the comparison, or \"Same person\" / \"A different person\" / \"No face visible\"" },
  },
  required: ["same_person_percent", "note"],
};

/** Same person throughout: compares a camera frame from the call with the face photo from the start. */
export async function compareFaces(reference: Buffer, frame: Buffer) {
  const [a, b] = await Promise.all([toJpeg(reference, 768), toJpeg(frame, 768)]);
  const ai = client();
  const reply = await lowThinking((thinkingConfig) => ai.models.generateContent({
    model: PLAN_MODEL,
    contents: [{ role: "user", parts: [
      { text: "Two webcam photos from the same online interview: photo 1 was taken at the start, photo 2 during the interview. Is it the same person? Allow for lighting, angle, glasses, expression and looking away. If no face is visible in photo 2, give 0 and say so. Say nothing about appearance beyond what the comparison needs." },
      { text: "Photo 1:" }, { inlineData: { mimeType: "image/jpeg", data: a } }, { text: "Photo 2:" }, { inlineData: { mimeType: "image/jpeg", data: b } },
    ] }],
    config: { responseMimeType: "application/json", responseJsonSchema: faceSchema, thinkingConfig, temperature: 0 },
  }));
  const r = JSON.parse(reply.text ?? "{}") as { same_person_percent?: number; note?: string };
  return { score: Math.max(0, Math.min(100, Math.round(Number(r.same_person_percent) || 0))), note: (r.note ?? "").slice(0, 160) };
}
