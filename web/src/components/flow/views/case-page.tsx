import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { StepForm, Submit } from "@/components/flow/form";
import { PageHeader, Panel, StageBadge, StageTrack, Tabs } from "@/components/flow/ui";
import { Activity, CaseFacts, ConcernForm, Decisions, Messages, PlanTab, PortfolioTab, ReadinessTab, FeedbackHistory, type Ctx } from "@/components/flow/views/shared";
import { AdvisorInterviewTab, AdvisorResultTab, AddComment, ChecklistTab, ExtensionPanel, FeedbackTab, OnboardingPanel } from "@/components/flow/views/advisor";
import { AssessorInterviewTab, ConsensusTab, PrepareTab, ReportTab, WorksheetTab } from "@/components/flow/views/assessor";
import { ApprovalTab, DecisionTab, OfficeQuestionsTab, OfficeRatingsTab, OfficeReportTab, holdings } from "@/components/flow/views/office";
import type { Viewer } from "@/lib/auth";
import type { RoleSlug } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { loadCase } from "@/lib/flow/case";
import { aiOn } from "@/lib/flow/guard";
import { nextStep } from "@/lib/flow/next";
import { pathwayLabel, requestText } from "@/lib/flow/kinds";
import { loadCatalog } from "@/lib/flow/catalog";
import { AccountBadge } from "@/components/flow/account-status";
import { EditCase } from "@/components/flow/edit-case";

const EDITABLE = ["intake", "readiness", "onboarding", "portfolio", "feedback"];

const tabsFor: Record<string, [string, string][]> = {
  advisor: [["overview", "Overview"], ["plan", "Credit room"], ["readiness", "Readiness"], ["portfolio", "Portfolio"], ["feedback", "Feedback"], ["checklist", "Checklist"], ["interview", "Interview"], ["result", "Report and credit"], ["messages", "Messages"]],
  assessor: [["overview", "Overview"], ["plan", "Plan"], ["portfolio", "Portfolio"], ["worksheet", "Worksheet"], ["prepare", "Compare and prepare"], ["interview", "Interview"], ["consensus", "Final ratings"], ["report", "Report"]],
  manager: [["overview", "Overview"], ["plan", "Credit room"], ["readiness", "Readiness"], ["portfolio", "Portfolio"], ["feedback", "Feedback"], ["approval", "Approval"], ["ratings", "Ratings"], ["questions", "Questions"], ["report", "Report"], ["decision", "Decision"]],
};
tabsFor.director = tabsFor.manager;

export async function CasePage({ viewer, role, reference, search }: { viewer: Viewer; role: RoleSlug; reference: string; search: Record<string, string | undefined> }) {
  const c = await loadCase(reference);
  if (!c) notFound();
  // The role in the address decides which screens show; the database already decided what came back.
  if (role === "advisor" && c.advisor_id && c.advisor_id !== viewer.id) notFound();
  if (role === "assessor" && !c.assessors.some((a) => a.id === viewer.id)) notFound();
  const tabs = tabsFor[role];
  const tab = tabs.some(([k]) => k === search.tab) ? search.tab! : "overview";
  const base = `/workspace/${role}/cases/${reference}`;
  const ctx: Ctx = { c, viewer, role, base, ai: await aiOn() };
  const next = nextStep(c);
  const holds = ["manager", "director"].includes(role) ? await holdings(role) : null;
  const officeStep: Record<string, string> = { approval: c.approved_at ? "assign" : "approve", report: "review", decision: c.award?.decided_at ? "release" : "decide", questions: "settle" };
  const mine = holds ? (next.who === "manager" || next.who === "director") && holds(officeStep[next.tab] ?? "") : next.who === role;
  const nextTab = tabs.some(([k]) => k === next.tab) ? next.tab : "overview";
  // Staff see whether the student has used their temporary password; the case's advisor can correct the details.
  const db = await createClient();
  const account = role !== "assessor" && c.student ? (await db.rpc("account_status", { p_ids: [c.student.id] })).data?.[0] ?? null : null;
  const editor = role === "advisor" && c.advisor_id === viewer.id && EDITABLE.includes(c.stage) && c.student ? {
    ...(await loadCatalog(db)),
    caseId: c.id,
    initial: { name: c.student.full_name, email: c.student.email, program: c.program?.code, pathway: c.pathway, courses: c.courses.map((k) => k.code), lower: c.requested_lower, upper: c.requested_upper },
    emailLocked: account && !account.must_change_password ? "The student has chosen their own password, so only an admin can change their email." : undefined,
    history: c.events.filter((e) => e.title === "Case details changed").map((e) => ({ id: e.id, at: e.occurred_at, who: e.actor, detail: e.detail })),
  } : null;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${c.reference} · ${pathwayLabel(c.pathway)}`} title={c.student?.full_name ?? "Student"} lead={<>{c.program?.name} · asking for {requestText(c)}</>}>
        <div className="flex flex-wrap items-center gap-2">
          {account ? <AccountBadge status={account} /> : null}
          <StageBadge stage={c.stage} />
          {editor ? <EditCase {...editor} /> : null}
        </div>
      </PageHeader>
      <StageTrack stage={c.stage} />
      <Tabs base={base} active={tab} tabs={tabs.map(([key, label]) => ({ key, label, dot: mine && key === nextTab && key !== "overview" }))} />
      {tab === "overview" ? <Overview ctx={ctx} mine={mine} next={next} nextTab={nextTab} /> : <Body ctx={ctx} tab={tab} docId={search.doc} />}
    </div>
  );
}

function Overview({ ctx, mine, next, nextTab }: { ctx: Ctx; mine: boolean; next: ReturnType<typeof nextStep>; nextTab: string }) {
  const { c, role, base } = ctx;
  const unclaimed = role === "advisor" && !c.advisor_id && c.stage !== "closed";
  return (
    <>
      <Panel tone={mine ? "accent" : undefined}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1"><p className="text-[13px] text-label-2">{next.who === "none" ? "Finished" : mine ? "Waiting on you" : `Waiting on ${next.person}`}</p><p className="text-[18px] font-semibold tracking-[-0.015em]">{next.text}</p></div>
          {unclaimed ? <StepForm name="claim" values={{ case: c.id }}><Submit>Take this case</Submit></StepForm> : mine && nextTab !== "overview" ? <ButtonLink href={`${base}?tab=${nextTab}`}>Open this step<ArrowRight className="size-4" /></ButtonLink> : null}
        </div>
      </Panel>
      {role === "advisor" && c.stage === "onboarding" ? <OnboardingPanel {...ctx} /> : null}
      {role === "advisor" ? <ExtensionPanel {...ctx} /> : null}
      <CaseFacts c={c} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Activity c={c} />
        <div className="space-y-6">
          <Decisions c={c} />
          <Panel title="Raise a concern">
            {c.concerns.length ? <ul className="mb-4 space-y-2">{c.concerns.map((k) => <li key={k.id} className="text-[14.5px]"><Badge tone={k.status === "resolved" ? "success" : "warning"}>{k.status.replace("_", " ")}</Badge> {k.detail}</li>)}</ul> : null}
            <details><summary className="inline-flex min-h-9 cursor-pointer items-center text-[14px] font-medium text-accent-text">Tell the Director about something</summary><div className="mt-3"><ConcernForm c={c} kinds={["integrity", "wellbeing", "access", "disagreement"]} label="Send to the Director" /></div></details>
          </Panel>
        </div>
      </div>
    </>
  );
}

async function Body({ ctx, tab, docId }: { ctx: Ctx; tab: string; docId?: string }) {
  const { c, role, base, viewer } = ctx;
  switch (tab) {
    case "plan": return <PlanTab {...ctx} />;
    case "readiness": return <ReadinessTab {...ctx} />;
    case "portfolio": {
      const round = role === "advisor" ? c.rounds.find((r) => r.status === "requested") : undefined;
      const library = round ? (await (await createClient()).from("standard_comments").select("id, section, body").order("section")).data : null;
      return <PortfolioTab c={c} base={base} docId={docId} aside={round ? (d) => <Panel title="Comment on this part" aside={<Link href={`${base}?tab=feedback`} className="text-[14px] font-medium text-accent-text hover:underline">All comments</Link>}><AddComment key={d} c={c} round={round.id} library={library ?? []} docId={d} /></Panel> : undefined} />;
    }
    case "feedback": return <FeedbackTab {...ctx} />;
    case "checklist": return <ChecklistTab {...ctx} />;
    case "messages": return <Messages c={c} viewerId={viewer.id} />;
    case "worksheet": return <WorksheetTab {...ctx} />;
    case "prepare": return <PrepareTab {...ctx} />;
    case "consensus": return <ConsensusTab {...ctx} />;
    case "approval": return <ApprovalTab {...ctx} />;
    case "ratings": return <OfficeRatingsTab {...ctx} />;
    case "questions": return <OfficeQuestionsTab {...ctx} />;
    case "decision": return <DecisionTab {...ctx} />;
    case "interview": return role === "advisor" ? <AdvisorInterviewTab {...ctx} /> : <AssessorInterviewTab {...ctx} />;
    case "result": return <AdvisorResultTab {...ctx} />;
    case "report": return role === "assessor" ? <ReportTab {...ctx} /> : <OfficeReportTab {...ctx} />;
    default: return <FeedbackHistory c={c} base={base} />;
  }
}

