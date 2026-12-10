import "server-only";

import type { createClient } from "@/lib/supabase/server";
import type { WebRequest } from "@/components/flow/new-password";
import { creditText } from "@/lib/flow/kinds";
import { formatWhen } from "@/lib/format";

type Db = Awaited<ReturnType<typeof createClient>>;
export type RequestRow = WebRequest & { advisorId: string | null; advisor: string | null; status: string; decidedAt: string | null; declineReason: string | null; caseReference: string | null };

/** Requests from the website that the signed-in person can see (the database decides which), newest first. */
export async function loadRequests(db: Db, status?: "new"): Promise<RequestRow[]> {
  let q = db.from("plar_requests")
    .select("*, program:programs(code, name), advisor:profiles!plar_requests_advisor_id_fkey(full_name), case:cases(reference)")
    .order("created_at", { ascending: false }).limit(200);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  return (data ?? []).map((r) => ({
    id: r.id, name: r.full_name, email: r.email, studentNumber: r.student_number, program: r.program?.code ?? "", programName: r.program?.name ?? "",
    pathway: r.pathway, courses: r.courses, lower: r.requested_lower, upper: r.requested_upper, note: r.note, sentAt: formatWhen(r.created_at),
    request: r.pathway === "course" ? r.courses.join(" and ") : `${creditText(r.requested_lower, r.requested_upper)} (elective)`,
    advisorId: r.advisor_id, advisor: r.advisor?.full_name ?? null, status: r.status, decidedAt: r.decided_at, declineReason: r.decline_reason, caseReference: r.case?.reference ?? null,
  }));
}
