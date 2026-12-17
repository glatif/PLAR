// The deadlines an admin sets on Admin → Workflow, in days: [key, label, hint, default].
export const DEADLINES: [string, string, string, number][] = [
  ["rate", "Rate the portfolio", "Each assessor, from being assigned", 14],
  ["prep", "Agree and lock the questions", "From both assessors submitting their ratings", 14],
  ["book", "Set up the interview", "The advisor, from the questions being locked", 5],
  ["window", "Take the AI interview", "The student, from the interview being set up", 7],
  ["report", "Write the report", "From the interview being completed", 7],
];

/** The days for a step, from the saved settings (or the default). */
export function daysFor(saved: unknown, key: string) {
  const d = DEADLINES.find(([k]) => k === key);
  const v = Number((saved as Record<string, unknown> | null)?.[key]);
  return Number.isFinite(v) && v > 0 ? v : (d?.[3] ?? 7);
}
