import { describe, expect, it } from "vitest";
import { roomInPlan } from "@/lib/flow/kinds";
import { mask, unmask } from "@/lib/ai/mask";

const ctx = { student: "Alex Morgan", studentId: "T00612345", others: ["Sam Patel", "Dana Whitlock"] };
const RESUME = `# Alex Morgan
T00612345 · alex.morgan@example.test · 416-555-0142 · (604) 555-0199 · +1 250 555 0100 · 28 Sample Lane, Toronto, ON M4B 1B3 · alexmorgan.example.test
A. Morgan led it. MORGAN, ALEX signed. Alex's manager Dana Whitlock (dana@corp.example.test) agreed. See https://example.com/alex?x=1. SIN 123-456-789. Date of birth: 2 March 1999.`;

describe("room in the Program Plan", () => {
  const row = (code: string, level: string, status: string, area = "Required") => ({ code, level, status, area, credits: 3 });
  it("counts only the requested courses still to take", () => {
    const plan = [row("COMP 2681", "lower", "remaining"), row("COMP 3541", "upper", "remaining"), row("COMP 3611", "upper", "remaining"), row("COMP 1131", "lower", "completed")];
    expect(roomInPlan({ pathway: "course", courses: [{ code: "COMP 2681" }, { code: "COMP 3541" }], plan } as never)).toEqual({ lower: 3, upper: 3 });
  });
  it("counts open electives for elective credit", () => {
    const plan = [row("E1", "lower", "remaining", "Elective"), row("E2", "upper", "remaining", "Elective"), row("E3", "upper", "completed", "Elective"), row("C1", "lower", "remaining")];
    expect(roomInPlan({ pathway: "competency", courses: [], plan } as never)).toEqual({ lower: 3, upper: 3 });
  });
});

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
    expect(unmask("Assessor A fits, and [STUDENT NUMBER] is missing", { ...ctx, labels: { "Assessor A": "Jordan Rivera" } })).toBe("Jordan Rivera fits, and the student number is missing");
    expect(unmask({ a: ["[STUDENT] wrote this"] }, ctx)).toEqual({ a: ["Alex Morgan wrote this"] });
  });
});
