import { Download, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Field, Input, StepForm, Submit } from "@/components/flow/form";
import { Empty, Facts, Note, PageHeader, Panel, StageBadge } from "@/components/flow/ui";
import { deleteSnapshot, deleteStudent, eraseCase, restoreSnapshot, snapshotCase } from "@/app/workspace/testing-actions";
import { AccountBadge } from "@/components/flow/account-status";
import { testFiles, testZip } from "@/content/test-files";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, stageMeta, todayISO } from "@/lib/format";
import { sendTestEmail } from "@/app/workspace/email-actions";
import { emailSettings } from "@/lib/email/resend";
import { getViewer } from "@/lib/auth";

const ALEX = "student@demo.test";
const size = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);
const title = (path: string) => path.split("/").at(-1)!.replace(/\.(pdf|docx)$/, "").replace(/^(\d+)-/, "$1. ").replaceAll("-", " ");
// Portfolio files in the order of the portfolio's parts.
const PARTS = ["Cover-letter", "Resume", "Demonstration", "Evidence", "Reference", "Statement"];
const rank = (path: string) => { const i = PARTS.findIndex((p) => path.split("/").at(-1)!.startsWith(p)); return i < 0 ? 99 : i; };
const groups = [
  { title: "Portfolio documents", hint: "Upload these as Alex in My portfolio, one part at a time: the cover letter, the resume (Word), both Demonstration of Learning files, both evidence files (17 numbered pieces) and the reference letter. The Statement of Authenticity is signed online; this copy is for reference.", test: (p: string) => p.startsWith("1-student/") },
  { title: "University documents", hint: "The two course outlines, the Program Plan, and a Degree Works audit for the advisor to upload at the credit-room check.", test: (p: string) => p.startsWith("2-university/") },
];

export async function AdminTesting() {
  const db = await createClient();
  const [{ data: cases, error }, { data: snaps }, { data: students }] = await Promise.all([db.rpc("admin_test_cases"), db.rpc("admin_snapshots"), db.rpc("admin_test_students")]);
  const all = cases ?? [];
  const alex = all.find((c) => c.email === ALEX);
  const others = all.filter((c) => c.email !== ALEX);
  const start = (snaps ?? []).find((x) => x.built_in);
  const today = formatDate(todayISO());
  const email = emailSettings();
  const viewer = await getViewer();

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin · Testing" title="Testing" lead="Get the case-study files, save where a case is, erase it, and load it back, so testing and demonstrations can start again from a known point." />
      <Note>These tools only touch demo cases, whose students have a demo.test account. A real student&rsquo;s case can&rsquo;t be copied, erased or replaced here. Every change is written to the admin log.</Note>
      {error ? <Note tone="warning">The demo cases couldn&rsquo;t be loaded.</Note> : null}

      <Panel title="Alex Morgan&rsquo;s case" tone="accent">
        {alex ? (
          <div className="space-y-5">
            <Facts items={[["Case", <span key="r" className="font-mono text-[14px]">{alex.reference}</span>], ["Stage now", <StageBadge key="s" stage={alex.stage} />], ["Last change", formatDateTime(alex.updated_at)], ["Files uploaded", String(alex.files)]]} />
            <StepForm action={snapshotCase} values={{ case: alex.id }} className="flex flex-wrap items-end gap-3">
              <Field label="Save where Alex is now, as" className="min-w-0 flex-1 basis-64"><Input name="label" required maxLength={120} defaultValue={`Alex at ${stageMeta[alex.stage].label.toLowerCase()} · ${today}`} /></Field>
              <Submit variant="secondary">Save snapshot</Submit>
            </StepForm>
          </div>
        ) : (
          <Empty title="Alex has no case right now">Start again from the beginning below, load a snapshot, or sign in as Alex to open a new request.</Empty>
        )}
        <div className="mt-5 flex flex-wrap gap-3 border-t border-separator pt-5">
          {start ? (
            <StepForm action={restoreSnapshot} values={{ snapshot: start.id }}>
              <Submit confirm={alex ? `Start again? This replaces ${alex.reference} (now at ${stageMeta[alex.stage].label}) with the case as it starts in the demo data. Save a snapshot first if you want to come back to it.` : "Start Alex's case again from the beginning?"}>Start again from the beginning</Submit>
            </StepForm>
          ) : null}
          {alex ? (
            <StepForm action={eraseCase} values={{ case: alex.id }}>
              <Submit variant="destructive" confirm={`Erase ${alex.reference} completely? Everything in it goes: the questionnaire, portfolio and files, feedback, ratings, interview notes, the report, decisions, messages, tasks and AI results. It can't be undone, unless you load a snapshot.`}>Erase Alex&rsquo;s case</Submit>
            </StepForm>
          ) : null}
        </div>
        {!start ? <p className="mt-3 text-[13px] text-label-2">The starting point comes with the demo data. Reseed it to get it back.</p> : null}
      </Panel>

      <Panel title="Case-study files" aside={<a href={`/api/test-files/${testZip.path}`} download className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-[13px] font-semibold text-accent-ink hover:bg-tangerine-200"><Download className="size-4" />All files, {size(testZip.bytes)} zip</a>}>
        <p className="mb-4 text-[14.5px] leading-[21px] text-label-2">Alex Morgan is a self-taught web designer asking for COMP 2681 and COMP 3541. Everything here is made up.</p>
        <div className="grid gap-6 lg:grid-cols-3">
          {groups.map((g) => {
            const files = testFiles.filter((x) => g.test(x.path)).sort((a, b) => rank(a.path) - rank(b.path));
            return (
              <section key={g.title} className="min-w-0">
                <h3 className="text-[15px] font-semibold">{g.title} <span className="font-normal text-label-2">· {files.length}</span></h3>
                <p className="mb-2 text-[13px] leading-[18px] text-label-2">{g.hint}</p>
                <ul className="divide-y divide-separator">
                  {files.map((x) => (
                    <li key={x.path}>
                      <a href={`/api/test-files/${x.path}`} download className="flex items-center gap-2.5 py-2 text-[14px] hover:text-accent-text">
                        <FileText className="size-4 shrink-0 text-label-2" />
                        <span className="min-w-0 flex-1 truncate">{title(x.path)}</span>
                        <span className="shrink-0 text-[12px] text-label-2">{x.path.endsWith(".pdf") ? "PDF" : "Word"} · {size(x.bytes)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </Panel>

      <Panel title="Saved snapshots" aside={<span className="text-[13px] text-label-2">{(snaps ?? []).length} saved</span>}>
        {(snaps ?? []).length ? (
          <ul className="divide-y divide-separator">
            {(snaps ?? []).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium">{x.label}{x.built_in ? <Badge tone="neutral">Comes with the demo data</Badge> : null}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-label-2">
                    <span>{x.student}</span><span className="font-mono">{x.reference}</span><StageBadge stage={x.stage} />
                    <span>{x.rows.toLocaleString("en-CA")} records{x.files ? `, ${x.files} files` : ""}</span>
                    <span>{x.built_in ? "" : `Saved ${formatDateTime(x.created_at)}${x.taken_by ? ` by ${x.taken_by}` : ""}`}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <StepForm action={restoreSnapshot} values={{ snapshot: x.id }} className="text-right">
                    <Submit size="sm" variant="secondary" confirm={`Load “${x.label}”? It replaces ${x.student}'s current case, if there is one, with this saved copy.`}>Load</Submit>
                  </StepForm>
                  {!x.built_in ? (
                    <StepForm action={deleteSnapshot} values={{ snapshot: x.id }} quiet>
                      <Submit size="sm" variant="plain" confirm={`Delete the snapshot “${x.label}”? The case itself isn't changed.`}>Delete</Submit>
                    </StepForm>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No snapshots yet">Save one from Alex&rsquo;s case above, or from any demo case below.</Empty>
        )}
      </Panel>

      <Panel title="Test students you added" aside={<span className="text-[13px] text-label-2">{(students ?? []).length} students</span>}>
        <p className="mb-3 text-[14.5px] leading-[21px] text-label-2">Students an advisor or admin added with a <strong>demo.test</strong> email. <strong>Delete completely</strong> removes every case, every file and the account, so the email can be used again. Erasing a case alone keeps the account.</p>
        {students?.length ? (
          <ul className="-mx-5 sm:-mx-6">
            {students.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-separator px-5 py-3 last:border-b-0 sm:px-6">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                  <span className="block truncate text-[13px] text-label-2">{p.email} · added {formatDate(p.created_at)}{p.reference ? ` · ${p.reference}` : " · no case"}</span>
                </span>
                {p.stage ? <StageBadge stage={p.stage} /> : null}
                <AccountBadge status={p} />
                <StepForm action={deleteStudent} values={{ person: p.id, label: p.name }} quiet>
                  <Submit size="sm" variant="plain" confirm={`Delete ${p.name} (${p.email}) completely? Their ${p.reference ? "case, its files" : "account"} and their account go, and it can't be undone. Snapshots you saved of their case stay.`}>Delete completely</Submit>
                </StepForm>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No test students">Add one from an advisor&rsquo;s Caseload → Add a student, with an email ending in demo.test.</Empty>
        )}
      </Panel>

      <Panel title="Other demo cases" aside={<span className="text-[13px] text-label-2">{others.length} cases</span>}>
        <p className="mb-3 text-[14.5px] leading-[21px] text-label-2">The demo data has cases at every stage. Save one before you change it, so you can put it back. Load a snapshot to bring back one you erased.</p>
        <div className="-mx-5 relative overflow-x-auto px-5 sm:-mx-6 sm:px-6">
          <table className="w-full min-w-[640px] text-[13.5px]">
            <thead><tr className="border-b border-separator text-left text-[13px] text-label-2">{["Case", "Student", "Stage", "Last change", ""].map((h, i) => <th key={i} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {others.map((c) => (
                <tr key={c.id} className="border-b border-separator last:border-b-0">
                  <td className="py-2 pr-3 font-mono text-[12px]">{c.reference}</td>
                  <td className="pr-3">{c.student}</td>
                  <td className="pr-3"><StageBadge stage={c.stage} /></td>
                  <td className="whitespace-nowrap pr-3 text-label-2">{formatDate(c.updated_at)}</td>
                  <td className="py-1.5">
                    <div className="flex justify-end gap-1.5">
                      <StepForm action={snapshotCase} values={{ case: c.id, label: `${c.student} at ${stageMeta[c.stage].label.toLowerCase()} · ${today}` }} quiet>
                        <Submit size="sm" variant="neutral">Save</Submit>
                      </StepForm>
                      <StepForm action={eraseCase} values={{ case: c.id }} quiet>
                        <Submit size="sm" variant="plain" confirm={`Erase ${c.reference} (${c.student}) completely? It can't be undone, unless you load a snapshot.`}>Erase</Submit>
                      </StepForm>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Email" aside={email.enabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}>
        <div className="space-y-4">
          <Facts items={[["Sends from", <span key="f" className="break-all">{email.from}</span>], ["Replies go to", email.replyTo ?? "The sending address"]]} />
          {email.enabled ? (
            <StepForm action={sendTestEmail} className="flex flex-wrap items-end gap-3">
              <Field label="Send a test email to" className="min-w-0 flex-1 basis-64"><Input name="to" type="email" required maxLength={254} defaultValue={viewer?.email ?? ""} /></Field>
              <Submit variant="secondary">Send test email</Submit>
            </StepForm>
          ) : (
            <Note tone="warning">Email is off on this server: no Resend key is set, so nothing is sent.</Note>
          )}
        </div>
      </Panel>
    </div>
  );
}
