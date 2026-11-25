import type { FullCase } from "./case";

// The parts of a portfolio, in the order they appear.
export const kindInfo: Record<string, { label: string; about: string }> = {
  cover_letter: { label: "Cover letter", about: "Addressed to the assessors and the Director. State what credit you're asking for and your student number." },
  contents: { label: "Table of contents", about: "What's in the portfolio, in order." },
  resume: { label: "Resume", about: "Newest first, with dates. Explain gaps, and split formal education into credits already applied and not applied." },
  learning: { label: "Identification of Learning", about: "Your story: the experiences you learned from, and what you learned." },
  demonstration: { label: "Demonstration of Learning", about: "For each one: what you did, why, what you understood, and how you've used it since." },
  evidence_list: { label: "Evidence list", about: "Every piece of evidence with its number, what it is and what it supports." },
  evidence: { label: "Evidence", about: "Work samples, letters, certificates. Say what each one is and why it's included." },
  reference: { label: "Reference letter", about: "At least one, from someone who has seen your work. Your advisor verifies it." },
};
export const kindOrder = ["cover_letter", "contents", "resume", "learning", "demonstration", "evidence_list", "evidence", "reference"];
export const kindsFor = (c: Pick<FullCase, "pathway">) => kindOrder.filter((k) => c.pathway === "competency" || k !== "learning");
export const requiredKinds = (c: Pick<FullCase, "pathway">) => (c.pathway === "course" ? ["cover_letter", "resume", "demonstration", "evidence_list", "evidence"] : ["cover_letter", "contents", "resume", "learning", "demonstration", "evidence_list", "evidence"]);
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
