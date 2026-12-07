import type { FullCase } from "./case";

// The parts of a portfolio, in the order they appear (the same for both pathways since 2026-12-08).
// `guide` is what the student reads above the upload area; `limit` is how many files the part takes.
export type KindInfo = { label: string; about: string; guide?: string[]; limit: number; accept: string; types: string };
const PDF = { accept: ".pdf,application/pdf", types: "PDF" };
export const kindInfo: Record<string, KindInfo> = {
  cover_letter: { label: "Cover letter", ...PDF, limit: 1,
    about: "A one-page letter to the assessors and the PLAR Director: the credit you're asking for, your student number, and your signature." },
  resume: { label: "Resume", accept: ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document", types: "Word (.docx) or PDF", limit: 1,
    about: "Newest first, with dates. Explain gaps, and split formal education into credits already applied and not applied." },
  demonstration: { label: "Demonstration of Learning", ...PDF, limit: 10,
    about: "Shows that you have already learned what each learning outcome asks for, with real examples.",
    guide: [
      "This is the heart of your portfolio. It shows the assessors that you have already learned what the course teaches. Start with the learning outcomes for the credit you're asking for: you'll find them in each course's outline (if you're asking for elective credit, use the eight competencies instead). Every outcome needs to be covered.",
      "For each outcome, describe a real experience: what you did, why you did it that way, what you understood from it, and how you've used that learning since. Write about what you learned, not only what you did, and point to the evidence that backs it up, for example “see Evidence 4”.",
      "You can upload one document that covers every outcome, or split it into a few, for example one per course: up to 10 PDFs. Use a heading for each outcome so the assessors can find it easily.",
    ] },
  evidence: { label: "Evidence", ...PDF, limit: 10,
    about: "Proof that the learning you describe is real.",
    guide: [
      "Evidence is proof that the learning in your Demonstration of Learning is real, and the assessors use it to check what you describe. It can be work samples, reports, code or designs, certificates, training records, performance reviews, or photos of your work. Choose pieces that clearly support the outcomes rather than everything you have: most portfolios have about 16 to 24 pieces.",
      "Number each piece, and start it with a short note: what it is, when it's from, what your part was, and which outcome it supports. You can put several pieces in one PDF or upload them separately, up to 10 PDFs. Remove private details about other people.",
    ] },
  reference: { label: "Reference letters", ...PDF, limit: 10,
    about: "At least one letter from someone who has seen your work first-hand.",
    guide: [
      "At least one letter from someone who has seen your work first-hand, such as a manager, a client or a colleague: on letterhead if possible, signed, with their contact details. It should say what you did and how well you did it. Your advisor may contact the writer to confirm it. Up to 10 PDFs.",
    ] },
};
export const kindOrder = ["cover_letter", "resume", "demonstration", "evidence", "reference"];
// Parts from before 2026-12-08: older cases may still have them. They can be read, but not added.
export const legacyInfo: Record<string, string> = { contents: "Table of contents", learning: "Identification of Learning", evidence_list: "Evidence list" };
export const displayOrder = [...kindOrder, ...Object.keys(legacyInfo)];
export const kindLabel = (k: string) => kindInfo[k]?.label ?? legacyInfo[k] ?? k;
export const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
export const answered = (d: { content: string; file_path: string | null }) => Boolean(d.content || d.file_path);
export const roundLabel: Record<string, string> = { detailed: "First round: detailed", second: "Second round: shorter", final: "Final check" };
export const pathwayLabel = (p: string) => (p === "course" ? "Course-based" : "Competency-based");
export const recommendationLabel: Record<string, string> = { proceed: "Go ahead", strengthen: "Strengthen first", not_now: "Not now" };
export function requestText(c: Pick<FullCase, "pathway" | "courses" | "requested_lower" | "requested_upper">) {
  if (c.pathway === "course") return c.courses.map((k) => `${k.code} ${k.title}`).join(" and ") || "No courses chosen";
  return [c.requested_lower ? `${c.requested_lower} lower-level` : "", c.requested_upper ? `${c.requested_upper} upper-level` : ""].filter(Boolean).join(" and ") + " elective credits";
}
/** Open room in the Program Plan, counted from the plan itself (never by AI): the requested courses still to take, or elective credits still to take. */
export function roomInPlan(c: Pick<FullCase, "pathway" | "courses" | "plan">) {
  const open = c.plan.filter((p) => p.status === "remaining" && (c.pathway === "course" ? c.courses.some((k) => k.code === p.code) : /elective/i.test(p.area)));
  const sum = (level: string) => open.filter((p) => p.level === level).reduce((n, p) => n + p.credits, 0);
  return { lower: sum("lower"), upper: sum("upper") };
}
export function creditText(lower?: number | null, upper?: number | null) {
  return [lower ? `${lower} lower-level` : "", upper ? `${upper} upper-level` : ""].filter(Boolean).join(" and ") + (lower || upper ? " credits" : "No credit");
}
