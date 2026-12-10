import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/flow/guard";
import { isRoleSlug, roleConfigs, type RoleSlug } from "@/lib/roles";
import type { Viewer } from "@/lib/auth";
import { FeedbackPage, InterviewPage, MessagesPage, PortfolioPage, ReadinessPage, ResultPage } from "@/components/flow/views/student";
import { BookingsPage, CaseloadPage, LibraryPage } from "@/components/flow/views/advisor";
import { AssessorInterviews, AssessorReports, AssignmentsPage } from "@/components/flow/views/assessor";
import { ApprovalsPage, AssignPage, CasesPage, ConcernsPage, DecisionsPage, OfficeReports, WorkloadPage } from "@/components/flow/views/office";
import { InsightsPage } from "@/components/flow/views/insights";
import { AdminAi, AdminAiActivity, AdminCases, AdminDocs, AdminWorkflow } from "@/components/flow/views/admin";
import { AdminTesting } from "@/components/flow/views/testing";
import { AdminPrograms } from "@/components/flow/views/programs";
import { AdminInterviewLab } from "@/components/flow/views/interview-lab";

// Every page inside a workspace, by role. People, Roles and Microsoft sign-in have their own files.
type View = (p: { viewer: Viewer; role: RoleSlug }) => React.ReactNode | Promise<React.ReactNode>;
const office: Record<string, View> = { approvals: ApprovalsPage, assign: AssignPage, reports: OfficeReports, decisions: DecisionsPage, concerns: ConcernsPage, cases: CasesPage, workload: WorkloadPage, insights: InsightsPage };
const pages: Record<RoleSlug, Record<string, View>> = {
  student: { readiness: ReadinessPage, portfolio: PortfolioPage, feedback: FeedbackPage, interview: InterviewPage, messages: MessagesPage, result: ResultPage },
  advisor: { cases: CaseloadPage, bookings: BookingsPage, library: LibraryPage },
  assessor: { cases: AssignmentsPage, interviews: AssessorInterviews, reports: AssessorReports },
  manager: office,
  director: office,
  admin: { programs: AdminPrograms, cases: AdminCases, ai: AdminAi, "ai-activity": AdminAiActivity, workflow: AdminWorkflow, docs: AdminDocs, testing: AdminTesting, interview: AdminInterviewLab },
};

export async function generateMetadata({ params }: PageProps<"/workspace/[role]/[section]">): Promise<Metadata> {
  const { role, section } = await params;
  const item = isRoleSlug(role) ? roleConfigs[role].nav.find((n) => n.href === `/workspace/${role}/${section}`) : null;
  return { title: item?.label ?? "Workspace" };
}

export default function SectionPage({ params }: PageProps<"/workspace/[role]/[section]">) {
  return (
    <Suspense fallback={<div aria-hidden className="space-y-6"><div className="h-24 w-2/3 animate-pulse rounded-md bg-fill-1" /><div className="h-96 animate-pulse rounded-lg bg-fill-1" /></div>}>
      <Section params={params} />
    </Suspense>
  );
}

async function Section({ params }: { params: PageProps<"/workspace/[role]/[section]">["params"] }) {
  const { role, section } = await params;
  if (!isRoleSlug(role)) notFound();
  const viewer = await requireRole(role);
  const View = Object.hasOwn(pages[role], section) ? pages[role][section] : null;
  if (!View) notFound();
  return <View viewer={viewer} role={role} />;
}
