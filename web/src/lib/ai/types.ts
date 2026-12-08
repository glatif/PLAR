// What each AI feature answers, shared by the server and the panels that show it.

export type Importance = "high" | "medium" | "low";
export type Flag = { item: string; why: string; importance: Importance };

export type Outputs = {
  credit_room: { verdict: "room" | "no_room" | "unclear"; summary: string; room_lower?: number; room_upper?: number; room_basis?: string; courses: { code: string; fit: "fits" | "already_counted" | "conflict" | "check"; reason: string }[]; missing: Flag[]; concerns: string[]; questions: string[] };
  recommendation: { suggestion: "proceed" | "strengthen" | "not_now"; confidence: Importance; summary: string; strengths: string[]; gaps: Flag[]; draft_note: string };
  feedback: { summary_draft: string; comments: { part?: string; criterion_code: string; quote: string; body: string; kind: "encourage" | "develop" | "missing" }[]; missing: Flag[] };
  checklist: { summary: string; items: { key: string; state: "ok" | "issue" | "unclear"; note: string }[] };
  approval: { overview?: string; ready: "ready" | "check" | "not_ready"; summary: string; flags: Flag[]; assessors: { name: string; fit: "strong" | "possible" | "weak"; reason: string }[] };
  evidence_map: { criteria: { code: string; plain?: string; coverage: "clear" | "partial" | "not_found"; lean?: "I" | "S" | "O"; lean_why?: string; points: { quote: string; where: string }[]; gap: string }[]; notes: string[] };
  questions: { questions: { criterion_code: string; body: string; why: string }[] };
  rating_check: { caution: string; criteria: { code: string; suggested: "I" | "S" | "O"; reason: string }[] };
  report_draft: { summary: string; strengths: string; developing: string; inconclusive: string; courses: string };
  report_check: { consistent: "yes" | "partly" | "no"; summary: string; flags: Flag[]; tone: string[] };
  decision: { summary: string; supports: string[]; against: string[]; flags: Flag[]; questions: string[] };
};
export type FeatureKey = keyof Outputs;

export const featureInfo: Record<FeatureKey, { label: string; button: string; who: string; about: string; audience: "advising" | "panel" | "office" }> = {
  credit_room: { label: "Credit-room check", button: "Check with AI", who: "Advisor", about: "Compares the Program Plan or Degree Works audit and the university's courses with what the student is asking for.", audience: "advising" },
  recommendation: { label: "Readiness recommendation", button: "Suggest with AI", who: "Advisor", about: "Reads the questionnaire and resume and suggests a recommendation.", audience: "advising" },
  feedback: { label: "Feedback first pass", button: "First pass with AI", who: "Advisor", about: "Suggests comments on the portfolio. Each one waits for the advisor to keep, change or dismiss it.", audience: "advising" },
  checklist: { label: "Final checklist", button: "Check with AI", who: "Advisor", about: "Looks for anything missing before the portfolio goes for approval.", audience: "advising" },
  approval: { label: "Approval brief", button: "Brief me with AI", who: "Manager, Director", about: "Tells the whole case in a few paragraphs, what the advisor asked for and what changed, then flags what matters for the approval and who would be a good pair of assessors.", audience: "office" },
  evidence_map: { label: "Evidence map", button: "Map evidence with AI", who: "Assessor", about: "Finds where each criterion is addressed, says it in one plain line, and gives the AI\u2019s lean (I, S or O). You rate on your own.", audience: "panel" },
  questions: { label: "Interview questions", button: "Suggest questions with AI", who: "Assessor", about: "Suggests open questions for what the portfolio leaves unclear.", audience: "panel" },
  rating_check: { label: "Rating second look", button: "Compare with AI", who: "Assessor", about: "Suggests a rating to compare with your own, only after you've submitted.", audience: "panel" },
  report_draft: { label: "Report draft", button: "Draft with AI", who: "Assessor (writer)", about: "Drafts the report from the agreed ratings and notes.", audience: "panel" },
  report_check: { label: "Report check", button: "Check with AI", who: "Manager, Director", about: "Checks that the ratings, the story and the credit agree.", audience: "office" },
  decision: { label: "Decision brief", button: "Brief me with AI", who: "Director", about: "Puts what supports the award, what doesn't and what's unclear on one page.", audience: "office" },
};
export const featureKeys = Object.keys(featureInfo) as FeatureKey[];
