import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, ScanFace, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { AiSparkle, IdCardFilled, InboxFilled, InfoFilled, KeyFilled, UsersFilled } from "@/components/ui/filled-icons";
import { labEnabled } from "@/lib/verification/storage";
import { ActivityFeed, CaseTable, JourneyCard, StagePipeline, StatGrid, TaskList } from "@/components/app/overview";
import { getViewer, roleLabels } from "@/lib/auth";
import { firstName } from "@/lib/format";
import { isRoleSlug, roleConfigs, roleSlugs } from "@/lib/roles";
import { loadOverview } from "@/lib/workspace-data";
import { loadRequests } from "@/lib/flow/requests";
import { createClient } from "@/lib/supabase/server";


export function generateStaticParams() {
  return roleSlugs.map((role) => ({ role }));
}

export async function generateMetadata({ params }: PageProps<"/workspace/[role]">): Promise<Metadata> {
  const { role } = await params;
  return { title: isRoleSlug(role) ? `${roleConfigs[role].label} workspace` : "Workspace" };
}

// URL and session data are read inside <Suspense> so the shell renders instantly (Cache Components).
export default function RoleOverviewPage({ params }: PageProps<"/workspace/[role]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <RoleOverview params={params} />
    </Suspense>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div className="h-24 w-2/3 animate-pulse rounded-md bg-fill-1" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-lg bg-fill-1" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-lg bg-fill-1" />
    </div>
  );
}

async function RoleOverview({ params }: { params: PageProps<"/workspace/[role]">["params"] }) {
  const { role } = await params;
  if (!isRoleSlug(role)) notFound();

  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  if (!viewer.workspaces.includes(role)) redirect(viewer.workspaces[0] ? `/workspace/${viewer.workspaces[0]}` : "/sign-in");

  const config = roleConfigs[role];
  const data = await loadOverview(role, viewer);
  const roleNames = viewer.roles.map((r) => roleLabels[r]).join(" · ");
  const oversees = role === "manager" || role === "director";

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-accent-text">{roleNames} workspace</p>
        <h1 className="mt-2 font-serif text-[40px] font-semibold leading-[46px] tracking-[-0.025em]">Welcome back, {firstName(viewer.name)}.</h1>
        <p className="mt-1 text-[17px] text-label-2">{config.greeting}</p>
      </div>

      <div role="note" className="flex items-start gap-3 rounded-md bg-accent-subtle px-4 py-3 text-[14px] leading-[20px] text-accent-ink shadow-[inset_0_0_0_1px_var(--color-tangerine-200)]">
        <InfoFilled className="mt-0.5 size-4 shrink-0 text-accent-text" />
        <p>Demo environment. Every person and case is synthetic, and what you change is saved.</p>
      </div>

      {role === "admin" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <PeopleShortcut />
          <AiShortcut />
          <RolesShortcut />
          {labEnabled() ? <VerificationShortcut /> : null}
        </div>
      ) : null}

      {role === "advisor" ? <NewRequests /> : null}

      {data.stats.length ? <StatGrid stats={data.stats} /> : null}

      {role === "student" && !data.studentCase ? (
        <section className="card flex flex-col items-start gap-4 p-6"><div><h2 className="text-[19px] font-semibold">Start PLAR</h2><p className="mt-1 text-[15px] text-label-2">Ask for credit for what you&rsquo;ve learned outside university.</p></div><ButtonLink href="/workspace/student/readiness">Start PLAR<ArrowRight aria-hidden className="size-4" /></ButtonLink></section>
      ) : data.studentCase ? (
        <div className="space-y-6">
          <TaskList title="Your next steps" tasks={data.tasks} />
          <JourneyCard studentCase={data.studentCase} />
        </div>
      ) : (
        <>
          {data.pipeline ? <StagePipeline pipeline={data.pipeline} /> : null}
          {role !== "admin" ? (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <TaskList title="Needs your attention" tasks={data.tasks} />
              <ActivityFeed events={data.activity} />
            </div>
          ) : null}
          {data.cases.length ? <CaseTable title={data.casesTitle} cases={data.cases} showAdvisor={oversees} base={`/workspace/${role}`} /> : null}
        </>
      )}
    </div>
  );
}

/** Admin only: the model behind the AI buttons, and which are on. */
function AiShortcut() {
  return (
    <section aria-labelledby="ai-shortcut" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-ai-soft"><AiSparkle className="size-6" /></span>
        <div className="min-w-0">
          <h2 id="ai-shortcut" className="text-[17px] font-semibold">AI settings</h2>
          <p className="mt-0.5 text-[14px] leading-[20px] text-label-2">Swap the model, turn AI buttons on or off, and see what was used.</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <ButtonLink href="/workspace/admin/ai" variant="secondary" className="w-full sm:w-auto">Open AI settings<ArrowRight aria-hidden className="size-4" /></ButtonLink>
        <ButtonLink href="/workspace/admin/ai-activity" variant="neutral" className="w-full sm:w-auto">AI activity</ButtonLink>
      </div>
    </section>
  );
}

/** Admin only: opens the page that explains each role's purpose and access. */
function RolesShortcut() {
  return (
    <section aria-labelledby="roles-shortcut" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] text-white" style={{ background: roleConfigs.admin.tile }}>
          <KeyFilled className="size-6" />
        </span>
        <div className="min-w-0">
          <h2 id="roles-shortcut" className="text-[17px] font-semibold">Roles and access</h2>
          <p className="mt-0.5 text-[14px] leading-[20px] text-label-2">The six roles in PLAR, what each one is for and what each can see and do.</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <ButtonLink href="/workspace/admin/roles" variant="secondary" className="w-full sm:w-auto">
          Open roles and access
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}

/** Admin only, when the verification lab is on: run the face, head-movement and ID check, then review it. */
function VerificationShortcut() {
  return (
    <section aria-labelledby="verify-shortcut" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-[#0F8C82] text-white">
          <IdCardFilled className="size-6" />
        </span>
        <div className="min-w-0">
          <h2 id="verify-shortcut" className="text-[17px] font-semibold">Test the identity check</h2>
          <p className="mt-0.5 text-[14px] leading-[20px] text-label-2">Take the face photo, head-movement video and ID photos, then review the result.</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <ButtonLink href="/verify" className="w-full sm:w-auto">
          <ScanFace aria-hidden className="size-4" />
          Start a test
        </ButtonLink>
        <ButtonLink href="/testing" variant="neutral" className="w-full sm:w-auto">
          <ShieldCheck aria-hidden className="size-4" />
          Identity checks
        </ButtonLink>
      </div>
    </section>
  );
}

/** Admin only: add people, change roles, reset passwords, deactivate accounts. */
function PeopleShortcut() {
  return (
    <section aria-labelledby="people-shortcut" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-[#5E5CE6] text-white">
          <UsersFilled className="size-6" />
        </span>
        <div className="min-w-0">
          <h2 id="people-shortcut" className="text-[17px] font-semibold">People</h2>
          <p className="mt-0.5 text-[14px] leading-[20px] text-label-2">Add people, change their roles, reset passwords and deactivate accounts.</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <ButtonLink href="/workspace/admin/people" variant="secondary" className="w-full sm:w-auto">
          Manage people
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}

/** Advisor only: requests from the website waiting for them (or for any advisor). */
async function NewRequests() {
  const list = [...(await loadRequests(await createClient(), "new"))].reverse();
  if (!list.length) return null;
  return (
    <section aria-labelledby="new-requests" className="card overflow-hidden shadow-[inset_0_0_0_1.5px_var(--color-tangerine-200),var(--elev-1)]">
      <div className="flex flex-wrap items-center gap-4 border-b border-separator px-5 py-4 sm:px-6">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-subtle text-accent-ink"><InboxFilled className="size-6" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="new-requests" className="text-[17px] font-semibold">{list.length === 1 ? "1 new request" : `${list.length} new requests`} from the website</h2>
          <p className="text-[14px] text-label-2">Review each one, then create the account and send the welcome email.</p>
        </div>
        <ButtonLink href="/workspace/advisor/cases#requests" variant="secondary">Review<ArrowRight aria-hidden className="size-4" /></ButtonLink>
      </div>
      <ul>{list.slice(0, 5).map((r) => (
        <li key={r.id} className="border-b border-separator px-5 py-3 last:border-b-0 sm:px-6">
          <span className="block text-[15px] font-medium">{r.name}</span>
          <span className="block text-[13px] text-label-2">{r.programName} · {r.request} · sent {r.sentAt}</span>
        </li>
      ))}</ul>
    </section>
  );
}
