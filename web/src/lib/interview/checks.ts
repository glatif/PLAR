// The student AI interview's identity checks, each switched on or off by an admin (Admin → AI settings). All off by
// default while testing with synthetic accounts that have no real photo ID (2026-12-17).
export type InterviewChecks = { id_card: boolean; name: boolean; same_person: boolean };

export const CHECKS: { key: keyof InterviewChecks; label: string; hint: string }[] = [
  { key: "id_card", label: "Enforce the photo ID check", hint: "The student always takes a face photo and holds up their physical ID, and AI always checks them. On: a copy or screen, or a face match below 30%, stops the student with the reasons. Off: staff still see the result, marked \"not enforced\", but the student isn't shown it and goes on to the interview whatever the score." },
  { key: "name", label: "Check the name on the ID", hint: "The name on the ID must match the student's legal name on their account, or the name in their request. Only enforced while the photo ID check is enforced; staff always see whether it matched." },
  { key: "same_person", label: "Check it's the same person throughout", hint: "Camera frames during the interview are compared with the face photo from the start. A mismatch is flagged for the assessors; the interview isn't stopped." },
];

export function readChecks(v: unknown): InterviewChecks {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { id_card: o.id_card === true, name: o.id_card === true && o.name === true, same_person: o.same_person === true };
}
