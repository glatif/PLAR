import type { FullCase } from "./case";
import type { RoleSlug } from "@/lib/roles";

// Who a case is waiting on, in one line, and which tab of the case that step lives on.
export type Next = { who: RoleSlug | "both" | "none"; person: string; text: string; tab: string };

export function nextStep(c: FullCase): Next {
  const advisor = c.advisor?.full_name ?? "An advisor";
  const student = c.student?.full_name ?? "The student";
  const s = (text: string, tab = "overview"): Next => ({ who: "student", person: student, text, tab });
  const a = (text: string, tab: string): Next => ({ who: "advisor", person: advisor, text, tab });
  const p = (text: string, tab: string): Next => ({ who: "assessor", person: "The assessors", text, tab });
  const m = (text: string, tab: string): Next => ({ who: "manager", person: "PLAR Manager", text, tab });
  const round = c.rounds.find((r) => r.status === "requested");
  switch (c.stage) {
    case "intake": return c.advisor_id ? a("Check the program has room for PLAR credit", "plan") : { who: "advisor", person: "Any advisor", text: "Take this case", tab: "overview" };
    case "readiness":
      if (c.recommendation) return s("Choose whether to go ahead", "readiness");
      if (c.questionnaire?.submitted_at) return a("Recommend whether to go ahead", "readiness");
      return s("Take the readiness questionnaire and add a resume", "readiness");
    case "onboarding":
      if (!c.fee_paid_at || !c.registered_at) return a("Confirm the fee and the registration", "overview");
      return s("Sign the Statement of Authenticity", "overview");
    case "portfolio": return s(c.rounds.length ? "Revise the portfolio" : "Build the portfolio", "portfolio");
    case "feedback":
      return round?.kind === "final" ? a("Finish the checklist, then send for approval", "checklist") : a(round?.kind === "second" ? "Give the second, shorter round of feedback" : "Give the first, detailed round of feedback", "feedback");
    case "approval": return c.approved_at ? m("Choose the two assessors", "approval") : m("Approve the portfolio for assessment", "approval");
    case "assessment": {
      if ((c.ratedCount ?? 0) < 2 && !c.board) return p("Rate the portfolio, each privately", "worksheet");
      if (c.board?.settle_requested_at && !c.board.settled_at) return m("Settle the interview questions", "questions");
      const late = c.board?.due_on && c.board.due_on < new Date().toISOString().slice(0, 10) ? " (overdue)" : "";
      return p(`Agree and lock the interview questions${late}`, "prepare");
    }
    case "interview":
      if (!c.interview) return a("Set up the interview", "interview");
      if (c.interview.mode === "ai") {
        const tries = c.attempts.filter((x) => x.interview_id === c.interview!.id);
        if (tries.some((x) => x.status === "completed")) return p("Watch the AI interview, then mark it completed", "interview");
        if (tries.at(-1)?.status === "id_failed") return a("Read the student's note about the ID check, then reopen the interview", "interview");
        return s("Take the AI interview", "interview");
      }
      if (c.interview.identity_status !== "confirmed") return a("Confirm the student's identity at the interview", "interview");
      return p("Hold the interview, then mark it completed", "interview");
    case "report":
      if (c.report?.status === "chair_review") return p("The chair reviews the draft report", "report");
      if (c.report?.status === "returned") return p("The writer revises the report", "report");
      return p("Agree the final ratings and write the report", "consensus");
    case "review": return c.report?.logged_at ? m("Review the assessors' report", "report") : a("Log the report", "result");
    case "decision": return c.award?.decided_at ? { who: "director", person: "PLAR Director", text: "Release the result", tab: "decision" } : { who: "director", person: "PLAR Director", text: "Make the final credit decision", tab: "decision" };
    case "credit": return c.credit_requested_at ? a("Confirm Records has entered the credit", "result") : a("Ask Records to enter the credit", "result");
    default: return { who: "none", person: "Nobody", text: c.closed_reason === "completed" ? "Credit is recorded. This case is finished." : c.closed_reason === "no_room" ? "Closed: there was no room for credit." : c.closed_reason === "withdrawn" ? "Closed: the student chose not to go ahead." : "This case is closed.", tab: "overview" };
  }
}
