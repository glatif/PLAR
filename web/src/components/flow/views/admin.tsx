import { Badge } from "@/components/ui/badge";
import { AiSparkle, CheckCircleFilled } from "@/components/ui/filled-icons";
import { AiSettingsForm } from "@/components/flow/ai-settings";
import { Bars, Tiles } from "@/components/flow/charts";
import { CaseList } from "@/components/flow/case-list";
import { Field, Input, StepForm, Submit } from "@/components/flow/form";
import { Note, PageHeader, Panel } from "@/components/flow/ui";
import { headings, Markdown, slug } from "@/components/flow/markdown";
import { interviewLab, manualTesting } from "@/content/docs";
import { saveInterviewChecks, saveWorkflow } from "@/app/workspace/flow-actions";
import { CHECKS, readChecks } from "@/lib/interview/checks";
import { DEADLINES, daysFor } from "@/lib/flow/deadlines";
import { aiAvailable, listModels } from "@/lib/ai/openrouter";
import { featureInfo, type FeatureKey } from "@/lib/ai/types";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, todayISO } from "@/lib/format";

export async function AdminCases() {
  const { data } = await (await createClient()).rpc("admin_case_status");
  // eslint-disable-next-line react-hooks/purity -- a server component: once per request
  const now = Date.now();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Case status" title="Case status" lead="Where every case is. Admins don't see what's in them." />
      <CaseList today={todayISO()} rows={(data ?? []).map((c) => ({ reference: c.reference, student: c.student, advisor: c.advisor, program: c.program, pathway: c.pathway, stage: c.stage, dueOn: c.due_on, days: Math.max(0, Math.floor((now - Date.parse(c.updated_at)) / 86_400_000)) }))} />
    </div>
  );
}

export async function AdminAi() {
  const db = await createClient();
  const [{ data: s }, models] = await Promise.all([db.from("ai_settings").select("*").maybeSingle(), listModels()]);
  const { data: who } = s?.updated_by ? await db.from("profiles").select("full_name").eq("id", s.updated_by).maybeSingle() : { data: null };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · AI settings" title="AI settings" lead="Choose the model behind every AI button, and which buttons are on. AI suggests, and a person decides every step." />
      {!aiAvailable() ? <Note tone="warning">There&rsquo;s no AI key on this server, so every AI button is off.</Note> : null}
      {s ? <AiSettingsForm settings={{ enabled: s.enabled, model: s.model, effort: s.effort, features: s.features as Record<string, boolean> }} models={models} /> : null}
      {s ? (
        <Panel title="Student interview: identity checks and AI review" aside={<span className="text-[13px] text-label-2">{Object.values(readChecks(s.interview_checks)).some(Boolean) ? "Some checks on" : "Checks off"} · AI review {s.interview_review !== false ? "on" : "off"}</span>}>
          <p className="mb-4 text-[14.5px] leading-[21px] text-label-2">Off for testing with demo accounts that have no real photo ID. With the photo ID check off, students go straight to the interview, and the case shows that it was skipped.</p>
          <StepForm action={saveInterviewChecks} className="space-y-4">
            <ul className="divide-y divide-separator">
              {CHECKS.map((k) => (
                <li key={k.key} className="py-3 first:pt-0">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" name={k.key} defaultChecked={readChecks(s.interview_checks)[k.key]} className="mt-1 size-5 shrink-0 accent-[#c2550a]" />
                    <span><span className="block text-[15px] font-medium">{k.label}</span><span className="block text-[13.5px] leading-[19px] text-label-2">{k.hint}</span></span>
                  </label>
                </li>
              ))}
              <li className="py-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" name="interview_review" defaultChecked={s.interview_review !== false} className="mt-1 size-5 shrink-0 accent-[#c2550a]" />
                  <span><span className="block text-[15px] font-medium">AI review for the assessors</span><span className="block text-[13.5px] leading-[19px] text-label-2">As soon as the student finishes, AI watches the recording with the transcript and page activity, and notes for the assessors what to watch in each competency, plus the five integrity meters (0 to 5) with their moments. No ratings or credit. Assessors can also run it again from the Interview tab.</span></span>
                </label>
              </li>
            </ul>
            <Submit variant="neutral">Save</Submit>
          </StepForm>
        </Panel>
      ) : null}
      <Panel title="What's always true">
        <ul className="space-y-2 text-[15px] leading-[22px]">
          {["Names, emails, phone numbers, student numbers, addresses and links are replaced with tokens before anything is sent.", "Only providers that don't keep the data or train on it are used, whichever model is chosen.", "The exact text sent is kept on the case, so whoever ran it can check it.", "No AI answer changes a case. A person acts on it, or doesn't.", "Synthetic data only, until the department approves AI on real student work."].map((t) => <li key={t} className="flex gap-2.5"><CheckCircleFilled className="mt-0.5 size-[18px] shrink-0 text-success" />{t}</li>)}
        </ul>
      </Panel>
      {s?.updated_at ? <p className="text-[13px] text-label-2">Last changed {formatDateTime(s.updated_at)}{who ? `, by ${who.full_name}` : ""}</p> : null}
    </div>
  );
}

export async function AdminAiActivity() {
  const { data, error } = await (await createClient()).rpc("admin_ai_usage");
  const runs = data ?? [];
  const cost = runs.reduce((n, r) => n + Number(r.cost ?? 0), 0);
  const acted = runs.filter((r) => r.human_action);
  const label = (f: string) => featureInfo[f as FeatureKey]?.label ?? f;
  const groups = Object.entries(Object.groupBy(runs, (r) => r.feature)).map(([f, l]) => ({ label: label(f), value: l!.length, note: `${l!.filter((r) => r.human_action === "used").length} used` })).sort((a, b) => b.value - a.value);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · AI activity" title="AI activity" lead="Who ran what, with which model, and what it cost. Not what was asked or answered." />
      {error ? <Note tone="warning">AI activity couldn&rsquo;t be loaded.</Note> : null}
      <Tiles items={[{ label: "Runs", value: String(runs.length), hint: "Latest 500" }, { label: "Cost", value: `$${cost.toFixed(2)}`, hint: "US dollars, as reported" }, { label: "Marked by a person", value: runs.length ? `${Math.round((acted.length / runs.length) * 100)}%` : "0%", hint: `${runs.filter((r) => r.human_action === "used").length} used, ${runs.filter((r) => r.human_action === "dismissed").length} dismissed` }, { label: "Details masked", value: runs.reduce((n, r) => n + r.masked_count, 0).toLocaleString("en-CA"), hint: "Before anything was sent" }]} />
      <Panel title="By feature"><Bars head={["Feature", "Runs"]} rows={groups} /></Panel>
      <Panel title="Latest runs">
        <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6"><table className="w-full min-w-[760px] text-[13.5px]"><thead><tr className="border-b border-separator text-left text-[13px] text-label-2">{["When", "Feature", "Person", "Case", "Model", "Tokens", "Cost", "Outcome"].map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead><tbody>{runs.slice(0, 60).map((r) => <tr key={r.id} className="border-b border-separator last:border-b-0"><td className="whitespace-nowrap py-2 pr-3">{formatDate(r.created_at)}</td><td className="pr-3">{label(r.feature)}</td><td className="pr-3">{r.person ?? "—"}</td><td className="pr-3 font-mono text-[12px]">{r.reference}</td><td className="pr-3 text-label-2">{r.model}</td><td className="pr-3 tabular-nums">{((r.tokens_in ?? 0) + (r.tokens_out ?? 0)).toLocaleString("en-CA")}</td><td className="pr-3 tabular-nums">{r.cost ? `$${Number(r.cost).toFixed(3)}` : "—"}</td><td>{r.status === "error" ? <Badge tone="danger">Failed</Badge> : <Badge tone={r.human_action === "used" ? "success" : r.human_action === "dismissed" ? "neutral" : "info"}>{r.human_action ?? "Not marked"}</Badge>}</td></tr>)}</tbody></table></div>
        {!runs.length ? <p className="flex items-center gap-2 text-[14.5px] text-label-2"><AiSparkle className="size-4" />Nothing run yet.</p> : null}
      </Panel>
    </div>
  );
}

const stepNames: [string, string, string][] = [["approve", "Approve portfolios for assessment", "After the advisor's checklist"], ["assign", "Choose the two assessors", "After approval"], ["review", "Review the assessors' report", "After the advisor logs it"], ["decide", "Make the final credit decision", "After the report is endorsed"], ["release", "Release the result to the student", "After the decision"], ["settle", "Settle disagreements about interview questions", "When the assessors ask, or the prep deadline has passed"]];
export async function AdminWorkflow() {
  const { data: w } = await (await createClient()).from("workflow_settings").select("*").maybeSingle();
  const h = (w?.holders ?? {}) as Record<string, string[]>;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Workflow" title="Workflow" lead="Which role holds each office step, and how long each step has. The department's documents name different roles for some of these, so they can be changed here." />
      <Panel>
        <StepForm action={saveWorkflow} className="space-y-5">
          <ul className="divide-y divide-separator">{stepNames.map(([k, label, hint]) => <li key={k} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0"><span><span className="block text-[15px] font-medium">{label}</span><span className="block text-[13px] text-label-2">{hint}</span></span><span className="flex gap-2">{([["manager", "Manager"], ["director", "Director"]] as const).map(([v, l]) => <label key={v} className="inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--separator-strong)] has-[:checked]:bg-accent-soft has-[:checked]:text-accent-ink has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)]"><input type="checkbox" name={k} value={v} defaultChecked={h[k]?.includes(v)} className="mr-2 size-4 accent-[#c2550a]" />{l}</label>)}</span></li>)}</ul>
          <fieldset className="border-t border-separator pt-5">
            <legend className="text-[16px] font-semibold">Deadlines</legend>
            <p className="mt-1 text-[13.5px] text-label-2">Used for each new task&rsquo;s due date. Changes apply from the next task on; tasks already given keep their dates.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Weeks to build a portfolio" hint="The student, from onboarding"><Input type="number" name="weeks" min={1} max={52} defaultValue={w?.portfolio_weeks ?? 24} /></Field>
              {DEADLINES.map(([k, label, hint]) => <Field key={k} label={`${label}, in days`} hint={hint}><Input type="number" name={`days_${k}`} min={1} max={120} defaultValue={daysFor(w?.deadlines, k)} /></Field>)}
            </div>
          </fieldset>
          <Submit>Save workflow</Submit>
        </StepForm>
      </Panel>
    </div>
  );
}

const guides = [
  { key: "testing", title: "Testing PLAR by hand", about: "Alex Morgan's case from the first request to credit on the transcript, as every role, with spot checks, access checks, admin settings and the phone layout.", text: manualTesting },
  { key: "interview-lab", title: "Using the interview lab", about: "A two-minute practice interview on camera with a live AI voice, based on a resume, then critical feedback from an AI grader who watches the recording.", text: interviewLab },
];
export async function AdminDocs() {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Documentation" title="Documentation" lead="Guides for the people who run and test PLAR." />
      <div className="grid gap-4 md:grid-cols-2">
        {guides.map((doc) => (
          <Panel key={doc.key}>
            <a href={`#${doc.key}`} className="text-[17px] font-semibold hover:text-accent-text">{doc.title}</a>
            <p className="mt-1 text-[14.5px] leading-[21px] text-label-2">{doc.about}</p>
            <nav aria-label={`Sections of ${doc.title}`} className="mt-4 flex flex-wrap gap-2">{headings(doc.text).map((s) => <a key={s} href={`#${slug(s)}`} className="inline-flex h-9 items-center rounded-full bg-fill-1 px-3.5 text-[13.5px] font-medium hover:bg-fill-2">{s.replace(/^(Part [A-F]|\d+)\.\s*/, "")}</a>)}</nav>
          </Panel>
        ))}
      </div>
      {guides.map((doc) => (
        <article key={doc.key} id={doc.key} className="card scroll-mt-24 p-5 sm:p-8">
          <h2 className="mb-5 font-serif text-[28px] leading-[34px] tracking-[-0.01em]">{doc.title}</h2>
          <Markdown text={doc.text.replace(/^# .*\n+/, "")} />
        </article>
      ))}
    </div>
  );
}
