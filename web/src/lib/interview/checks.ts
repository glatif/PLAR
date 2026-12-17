// The student AI interview's identity checks, each switched on or off by an admin (Admin → AI settings). All off by
// default while testing with synthetic accounts that have no real photo ID (2026-12-17).
export type InterviewChecks = { id_card: boolean; name: boolean; same_person: boolean };

export const CHECKS: { key: keyof InterviewChecks; label: string; hint: string }[] = [
  { key: "id_card", label: "Check the photo ID", hint: "The student holds up their physical ID. AI checks it's a real card (not on a screen or a copy) and that their face matches its photo (30% or more)." },
  { key: "name", label: "Check the name on the ID", hint: "The name on the ID must match the student's legal name on their account, or the name in their request. Needs the photo ID check on." },
  { key: "same_person", label: "Check it's the same person throughout", hint: "Camera frames during the interview are compared with the face photo from the start. A mismatch is flagged for the assessors; the interview isn't stopped." },
];

export function readChecks(v: unknown): InterviewChecks {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { id_card: o.id_card === true, name: o.id_card === true && o.name === true, same_person: o.same_person === true };
}
