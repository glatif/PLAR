import type { ListedCase } from "./case";
import type { Row } from "@/components/flow/case-list";

export const toRows = (cases: ListedCase[], base: string): Row[] =>
  cases.map((c) => ({ reference: c.reference, student: c.student, advisor: c.advisor, program: c.program, pathway: c.pathway, stage: c.stage, dueOn: c.due_on, days: c.daysInStage, href: `${base}/cases/${c.reference}` }));
