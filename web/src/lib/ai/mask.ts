// Removes personal details from text before it goes to an AI service: the student's name, other people's
// names on the case, emails, phone numbers, student numbers, addresses, postal codes, social insurance
// numbers and web addresses. It can't recognise a name it hasn't been told about (for example a referee's),
// so the exact masked text is always kept and shown to the person who ran the check.

export type MaskContext = { student: string; studentId?: string | null; others?: string[]; labels?: Record<string, string> };
export type Masked = { text: string; count: number };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const letters = "A-Za-zÀ-ÖØ-öø-ÿ";

/** Matches a whole name, or any part of it of three letters or more, with a capital (so "grace" the noun stays). */
function nameRules(name: string, token: string): [RegExp, string][] {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const rules: [RegExp, string][] = [];
  if (parts.length > 1) {
    const [first, last] = [parts[0], parts[parts.length - 1]];
    rules.push([new RegExp(`(?<![${letters}])${parts.map(escape).join("[\\s,.-]+(?:[A-Z]\\.?\\s+)?")}(?![${letters}])`, "gi"), token]);
    rules.push([new RegExp(`(?<![${letters}])${escape(last)},\\s*${escape(first)}(?![${letters}])`, "gi"), token]);
    rules.push([new RegExp(`(?<![${letters}])${escape(first[0])}\\.\\s*${escape(last)}(?![${letters}])`, "g"), token]);
    rules.push([new RegExp(`(?<![${letters}])${escape(first)}${escape(last)}(?![${letters}])`, "gi"), token]);
  }
  for (const part of parts) if (part.length >= 3) rules.push([new RegExp(`(?<![${letters}])(?:${escape(part)}|${escape(part.toUpperCase())})(?=['’]s\\b|(?![${letters}]))`, "g"), token]);
  return rules;
}

const PATTERNS: [RegExp, string][] = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL]"],
  [/\bhttps?:\/\/[^\s)>\]]+/gi, "[LINK]"],
  [/\b(?:www\.)?(?:[a-z0-9-]+\.)+(?:test|com|ca|org|net|io|dev|me|co)\b(?:\/[^\s)>\]]*)?/gi, "[LINK]"],
  [/\bT[-\s]?0\d{7}\b/gi, "[STUDENT NUMBER]"],
  [/\b\d{3}[-\s]\d{3}[-\s]\d{3}\b(?![-\s]?\d)/g, "[ID NUMBER]"],
  [/(?<!\d)(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}(?!\d)/g, "[PHONE]"],
  [/\b[ABCEGHJ-NPRSTVXY]\d[A-Z][ -]?\d[A-Z]\d\b/gi, "[POSTAL CODE]"],
  [/\b\d{1,5}\s+(?:[A-Z][\w'’]*\s+){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Court|Ct|Crescent|Cres|Boulevard|Blvd|Way|Place|Pl)\b\.?/g, "[ADDRESS]"],
  [/\b(?:born(?: on)?|date of birth|DOB)[:\s]+[A-Za-z0-9 ,/-]{4,24}/gi, "[DATE OF BIRTH]"],
];

export function mask(text: string, ctx: MaskContext): Masked {
  let count = 0;
  let out = text;
  const apply = (re: RegExp, token: string) => {
    out = out.replace(re, () => {
      count += 1;
      return token;
    });
  };
  if (ctx.studentId) apply(new RegExp(escape(ctx.studentId), "gi"), "[STUDENT NUMBER]");
  for (const [re, token] of PATTERNS) apply(re, token);
  for (const [re, token] of nameRules(ctx.student, "[STUDENT]")) apply(re, token);
  for (const other of ctx.others ?? []) for (const [re, token] of nameRules(other, "[PERSON]")) apply(re, token);
  return { text: out, count };
}

/** Puts the student's name back into AI wording, on the server only, so quotes match the portfolio again. */
export function unmask<T>(value: T, ctx: MaskContext): T {
  if (typeof value === "string") {
    const named = value.replaceAll("[STUDENT]", ctx.student).replace(/\[(STUDENT NUMBER|ID NUMBER|EMAIL|PHONE|ADDRESS|POSTAL CODE|LINK|DATE OF BIRTH)\]/g, (_, t: string) => `the ${t.toLowerCase()}`).replaceAll("[PERSON]", "a colleague");
    return (ctx.labels ? named.replace(/\bAssessor [A-Z]{1,2}\b/g, (l) => ctx.labels![l] ?? l) : named) as T;
  }
  if (Array.isArray(value)) return value.map((v) => unmask(v, ctx)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unmask(v, ctx)])) as T;
  return value;
}
