// Token use reported by Gemini Live during a call, and what it costs. Shared by the browser (which adds it up
// as the call goes) and the server (which shows it on saved interviews). Prices: Google's paid tier, USD per
// million tokens, December 2026; Gemini Live 1, 4 Live and 3.8 Live are priced the same.

export type Usage = {
  turns: number;
  prompt: number;
  response: number;
  cached: number;
  thoughts: number;
  /** Input and output tokens by modality (AUDIO, TEXT, IMAGE, VIDEO). */
  input: Record<string, number>;
  output: Record<string, number>;
  /** One entry per report: [seconds into the call, prompt tokens, response tokens, cached tokens]. */
  series: [number, number, number, number][];
};

export const emptyUsage = (): Usage => ({ turns: 0, prompt: 0, response: 0, cached: 0, thoughts: 0, input: {}, output: {}, series: [] });

type Meta = { promptTokenCount?: number; responseTokenCount?: number; cachedContentTokenCount?: number; thoughtsTokenCount?: number; promptTokensDetails?: { modality?: string; tokenCount?: number }[]; responseTokensDetails?: { modality?: string; tokenCount?: number }[] };

/** Adds one usage report from the Live session. */
export function addUsage(u: Usage, m: Meta, at: number) {
  u.turns++;
  u.prompt += m.promptTokenCount ?? 0;
  u.response += m.responseTokenCount ?? 0;
  u.cached += m.cachedContentTokenCount ?? 0;
  u.thoughts += m.thoughtsTokenCount ?? 0;
  for (const d of m.promptTokensDetails ?? []) if (d.modality) u.input[d.modality] = (u.input[d.modality] ?? 0) + (d.tokenCount ?? 0);
  for (const d of m.responseTokensDetails ?? []) if (d.modality) u.output[d.modality] = (u.output[d.modality] ?? 0) + (d.tokenCount ?? 0);
  if (u.series.length < 1000) u.series.push([Math.round(at), m.promptTokenCount ?? 0, m.responseTokenCount ?? 0, m.cachedContentTokenCount ?? 0]);
}

const IN: Record<string, number> = { AUDIO: 3, TEXT: 0.75, IMAGE: 1, VIDEO: 1 };
const OUT: Record<string, number> = { AUDIO: 12, TEXT: 4.5 };
/** Cached input is billed at 5% (Google lists a 95% discount for implicit caching on Live 1). */
const CACHED = 0.05;

/** Estimated cost in US dollars. */
export function usageCost(u: Usage | null | undefined) {
  if (!u?.turns) return 0;
  const inTotal = Object.values(u.input).reduce((a, b) => a + b, 0);
  const listedIn = Object.entries(u.input).reduce((a, [k, n]) => a + n * (IN[k] ?? 3), 0);
  // Any input tokens the details don't break down are priced as audio, the most common.
  const input = listedIn + Math.max(0, u.prompt - inTotal) * 3;
  const avgIn = u.prompt ? input / u.prompt : 3;
  const cachedSaving = Math.min(u.cached, u.prompt) * avgIn * (1 - CACHED);
  const outTotal = Object.values(u.output).reduce((a, b) => a + b, 0);
  const output = Object.entries(u.output).reduce((a, [k, n]) => a + n * (OUT[k] ?? 12), 0) + Math.max(0, u.response - outTotal) * 12 + u.thoughts * 4.5;
  return (input - cachedSaving + output) / 1_000_000;
}

export type Progress = { q: number; status: "in_progress" | "answered" | "skipped"; note: string; at: number };
