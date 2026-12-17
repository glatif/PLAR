import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { StepForm, Submit } from "@/components/flow/form";
import { Note, PageHeader, Panel } from "@/components/flow/ui";
import { ProgramBoard } from "@/components/flow/program-board";
import { loadRequests } from "@/lib/flow/requests";
import { createClient } from "@/lib/supabase/server";

/** Admin · Programs and advisors: who looks after each program, and every request from the website. */
export async function AdminPrograms() {
  const db = await createClient();
  const [{ data: programs }, { data: links }, { data: people }, { data: cases }, requests] = await Promise.all([
    db.from("programs").select("id, code, name").order("name"),
    db.from("program_advisors").select("program_id, advisor_id"),
    db.rpc("admin_list_people"),
    db.rpc("admin_case_status"),
    loadRequests(db),
  ]);
  const advisors = (people ?? []).filter((p) => p.roles.includes("advisor") && p.active)
    .map((p) => ({ id: p.id, name: p.full_name, email: p.email, openCases: (cases ?? []).filter((c) => c.advisor === p.full_name && c.stage !== "closed").length }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const board = (programs ?? []).map((p) => ({ id: p.id, code: p.code, name: p.name, advisorId: links?.find((l) => l.program_id === p.id)?.advisor_id ?? null, waiting: requests.filter((r) => r.program === p.code && r.status === "new").length }));
  const unassigned = board.filter((p) => !p.advisorId).length;
  const status: Record<string, [string, "warning" | "success" | "neutral"]> = { new: ["Waiting", "warning"], accepted: ["Accepted", "success"], declined: ["Declined", "neutral"] };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Programs and advisors" title="Programs and advisors" lead="Each program has one advisor. A request from the website goes straight to the advisor for the student's program." />
      {unassigned ? <Note tone="warning">{unassigned === 1 ? "1 program has" : `${unassigned} programs have`} no advisor. Requests for {unassigned === 1 ? "it" : "them"} show to every advisor until one takes them.</Note> : null}
      <Panel title="Who looks after each program" aside={<Link href="/request" className="text-[14px] font-medium text-accent-text hover:underline" target="_blank">Open the request page</Link>}>
        <p className="-mt-1 mb-4 text-[14px] leading-[20px] text-label-2">Drag a program to another advisor, or choose from its menu. Changes save straight away. Requests still waiting move with the program; cases already open stay with their advisor. New advisors appear here once they have the advisor role (People).</p>
        <ProgramBoard programs={board} advisors={advisors} />
      </Panel>
      <Panel title="Requests from the website" aside={<span className="text-[13px] text-label-2">{requests.length} in all</span>}>
        {requests.length ? (
          <div className="relative -mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
            <table className="w-full min-w-[720px] text-[14px]">
              <thead><tr className="border-b border-separator text-left text-[12.5px] text-label-2"><th className="py-2 pr-3 font-medium">Student</th><th className="pr-3 font-medium">Program</th><th className="pr-3 font-medium">Sent</th><th className="pr-3 font-medium">Advisor</th><th className="pr-3 font-medium">Status</th><th className="sr-only">Actions</th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} className="border-b border-separator align-top last:border-b-0">
                    <td className="py-2.5 pr-3"><span className="block font-medium">{r.name}</span><span className="block text-[12.5px] text-label-2">{r.email} · {r.studentNumber}</span></td>
                    <td className="py-2.5 pr-3">{r.programName}<span className="block text-[12.5px] text-label-2">{r.request}</span></td>
                    <td className="whitespace-nowrap py-2.5 pr-3">{r.sentAt}</td>
                    <td className="py-2.5 pr-3">{r.advisor ?? <span className="text-label-2">None yet</span>}</td>
                    <td className="py-2.5 pr-3"><Badge tone={status[r.status]?.[1] ?? "neutral"}>{status[r.status]?.[0] ?? r.status}</Badge>{r.caseReference ? <span className="mt-1 block text-[12.5px] text-label-2">{r.caseReference}</span> : null}{r.declineReason ? <span className="mt-1 block text-[12.5px] text-label-2">{r.declineReason}</span> : null}</td>
                    <td className="py-2 text-right"><StepForm name="delete_request" values={{ request: r.id }} quiet><Submit size="sm" variant="plain" className="text-danger" confirm={`Delete ${r.name}'s request? Their account and case, if any, stay.`}>Delete</Submit></StepForm></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[14.5px] text-label-2">None yet. They appear here as students send them.</p>}
      </Panel>
    </div>
  );
}
