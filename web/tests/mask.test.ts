import { describe, expect, it } from "vitest";
import { mask, unmask } from "@/lib/ai/mask";

const ctx = { student: "Alex Morgan", studentId: "T00612345", others: ["Sam Patel", "Dana Whitlock"] };
const RESUME = `# Alex Morgan
T00612345 · alex.morgan@example.test · 416-555-0142 · (604) 555-0199 · +1 250 555 0100 · 28 Sample Lane, Toronto, ON M4B 1B3 · alexmorgan.example.test
A. Morgan led it. MORGAN, ALEX signed. Alex's manager Dana Whitlock (dana@corp.example.test) agreed. See https://example.com/alex?x=1. SIN 123-456-789. Date of birth: 2 March 1999.`;

describe("masking before AI", () => {
  const { text, count } = mask(RESUME, ctx);
  it("removes every personal detail it knows about", () => {
    for (const secret of ["Alex", "ALEX", "Morgan", "MORGAN", "T00612345", "@example", "555", "Sample Lane", "M4B", "alexmorgan", "Dana", "Whitlock", "https", "123-456-789", "1999"]) expect(text).not.toContain(secret);
    expect(count).toBeGreaterThan(12);
  });
  it("keeps the meaning: dates, courses, amounts and ordinary words stay", () => {
    const plain = "In 2023 I managed $48,000 and 1,400,000 rows. COMP 2681 and COMP 3541, 120 credits. With grace and patience, the sample lane was wide. Node.js and PHP 8.2.";
    expect(mask(plain, { student: "Grace Lane" }).text).toBe(plain);
  });
  it("puts the student's name back for display", () => {
    expect(unmask({ a: ["[STUDENT] wrote this"] }, ctx)).toEqual({ a: ["Alex Morgan wrote this"] });
  });
});
