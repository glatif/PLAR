"use client";

import { useActionState, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Inbox, Mail, UserPlus } from "lucide-react";
import { acceptRequest, addStudent, type StepState } from "@/app/workspace/flow-actions";
import { Field, StepForm, Submit, Textarea } from "@/components/flow/form";
import { Button } from "@/components/ui/button";
import { Modal, useToast } from "@/components/ui/modal";
import { CaseFields, type CatalogProps } from "@/components/flow/start-case";

type Sent = { name: string; email: string; program: string; request: string };

/** The Caseload's "Add a student": a window with the form, then the temporary password and the sign-in email. */
export function AddStudent({ advisor, ...catalog }: CatalogProps & { advisor: string }) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0); // a fresh form each time the window opens
  return (
    <>
      <Button onClick={() => { setRound((r) => r + 1); setOpen(true); }}><UserPlus className="size-4" />Add a student</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a student" labelledBy="add-student-title" wide>
        <NewStudent key={round} advisor={advisor} {...catalog} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function NewStudent({ advisor, onDone, ...catalog }: CatalogProps & { advisor: string; onDone: () => void }) {
  const [state, dispatch, pending] = useActionState<StepState, FormData>(addStudent, {});
  const [sent, setSent] = useState<Sent | null>(null);

  if (state.ok && state.password && sent) return <Created password={state.password} sent={sent} advisor={advisor} onDone={onDone} />;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const program = catalog.programs.find((p) => p.code === f.get("program"))?.name ?? "";
        const courses = f.getAll("courses").map(String);
        setSent({
          name: String(f.get("name") ?? "").trim(), email: String(f.get("email") ?? "").trim().toLowerCase(), program,
          request: f.get("pathway") === "course" ? courses.join(" and ") : `${f.get("lower") || 0} lower-level and ${f.get("upper") || 0} upper-level elective credits`,
        });
        startTransition(() => dispatch(f));
      }}
      className="mt-5 space-y-5"
    >
      <p className="text-[14.5px] text-label-2">Creates the student&rsquo;s account and opens their case with you as the advisor. Use an email ending in <strong>demo.test</strong> for a test student, so an admin can delete it completely later.</p>
      <CaseFields {...catalog} student />
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      <div className="flex gap-2"><Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add student"}</Button><Button type="button" variant="plain" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

/** After the account is made: the temporary password (shown once) and the email that goes with it. */
function Created({ password, sent: s, advisor, onDone, fromRequest }: { password: string; sent: Sent; advisor: string; onDone: () => void; fromRequest?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState(false);
  const { show, toast } = useToast();
  const copy = (then?: () => void) => navigator.clipboard.writeText(password).then(() => { setCopied(true); then?.(); });
  return (
    <div className="mt-4 space-y-4">
      <div role="status" className="rounded-md bg-success-subtle p-4">
        <p className="text-[15px] font-semibold">Added {s.name} ({s.email}), and their case is open.</p>
        <p className="mt-1 text-[14px]">Temporary password, shown once. They choose their own at first sign-in.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="rounded-sm bg-surface px-3 py-2 font-mono text-[16px]">{password}</code>
          <Button size="sm" variant="neutral" onClick={() => copy()}><Copy className="size-4" />{copied ? "Copied" : "Copy"}</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setPreview(true)}><Mail className="size-4" />{fromRequest ? "Send the welcome email" : "Send sign-in link by email"}</Button>
        <Button variant="plain" onClick={onDone}>Done</Button>
      </div>
      <p className="text-[13px] text-label-2">You&rsquo;ll see the email before anything happens. Email isn&rsquo;t connected yet, so for now this copies the temporary password for you to share.</p>
      <EmailPreview open={preview} onClose={() => setPreview(false)} sent={s} advisor={advisor} fromRequest={fromRequest}
        onSend={() => copy(() => { setPreview(false); show("Email isn't connected yet, so nothing was sent. The temporary password is copied: share it with the student yourself. Sending a sign-in link by email comes in a later version."); })} />
      {toast}
    </div>
  );
}

export type WebRequest = { id: string; name: string; email: string; studentNumber: string; program: string; programName: string; pathway: string; courses: string[]; lower: number; upper: number; note: string; sentAt: string; request: string };

/** A request from the website: read what the student sent, correct anything, then create the account, or decline. */
export function ReviewRequest({ advisor, request: r, ...catalog }: CatalogProps & { advisor: string; request: WebRequest }) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const router = useRouter();
  const close = () => { setOpen(false); router.refresh(); };
  return (
    <>
      <Button size="sm" variant="secondary" className="h-10 px-4" onClick={() => { setRound((x) => x + 1); setOpen(true); }}><Inbox className="size-4" />Review</Button>
      <Modal open={open} onClose={close} title={`Request from ${r.name}`} labelledBy={`request-${r.id}`} wide>
        <AcceptRequest key={round} advisor={advisor} request={r} {...catalog} onDone={close} />
      </Modal>
    </>
  );
}

function AcceptRequest({ advisor, request: r, onDone, ...catalog }: CatalogProps & { advisor: string; request: WebRequest; onDone: () => void }) {
  const [state, dispatch, pending] = useActionState<StepState, FormData>(acceptRequest, {});
  const [sent, setSent] = useState<Sent | null>(null);
  const [declining, setDeclining] = useState(false);
  if (state.ok && state.password && sent) return <Created password={state.password} sent={sent} advisor={advisor} onDone={onDone} fromRequest />;
  return (
    <div className="mt-4 space-y-5">
      <dl className="grid gap-x-4 gap-y-2 rounded-md bg-surface-2 px-4 py-3.5 text-[14.5px] sm:grid-cols-[150px_1fr]">
        <dt className="text-label-2">Sent</dt><dd>{r.sentAt}</dd>
        <dt className="text-label-2">Student number</dt><dd className="font-mono">{r.studentNumber}</dd>
        <dt className="text-label-2">Program</dt><dd>{r.programName}</dd>
        <dt className="text-label-2">Asking for</dt><dd>{r.request}</dd>
        {r.note ? <><dt className="text-label-2">Their note</dt><dd className="whitespace-pre-line">{r.note}</dd></> : null}
      </dl>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const program = catalog.programs.find((p) => p.code === f.get("program"))?.name ?? "";
          const courses = f.getAll("courses").map(String);
          setSent({
            name: String(f.get("name") ?? "").trim(), email: String(f.get("email") ?? "").trim().toLowerCase(), program,
            request: f.get("pathway") === "course" ? courses.join(" and ") : `${f.get("lower") || 0} lower-level and ${f.get("upper") || 0} upper-level elective credits`,
          });
          startTransition(() => dispatch(f));
        }}
        className="space-y-5 border-t border-separator pt-5"
      >
        <input type="hidden" name="request" value={r.id} />
        <p className="text-[14.5px] text-label-2">Check the details and correct anything that&rsquo;s wrong. Accepting creates the student&rsquo;s account and opens their case with you as the advisor.</p>
        <CaseFields {...catalog} student studentNumber initial={{ name: r.name, email: r.email, studentNumber: r.studentNumber, program: r.program, pathway: r.pathway, courses: r.courses, lower: r.lower, upper: r.upper }} />
        {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Accept and create the account"}</Button>
          <Button type="button" variant="plain" onClick={() => setDeclining((d) => !d)}>Decline</Button>
        </div>
      </form>
      {declining ? (
        <StepForm name="decline_request" values={{ request: r.id }} className="space-y-3 rounded-md bg-surface-2 p-4">
          <Field label="Why you're declining" hint="Kept on record for the PLAR office. The student isn't emailed automatically."><Textarea name="reason" rows={2} required /></Field>
          <Submit variant="neutral" confirm={`Decline ${r.name}'s request?`}>Decline the request</Submit>
        </StepForm>
      ) : null}
    </div>
  );
}

/** What the student would get. Shown before "sending", so the advisor knows what goes out. */
function EmailPreview({ open, onClose, onSend, sent, advisor, fromRequest }: { open: boolean; onClose: () => void; onSend: () => void; sent: Sent; advisor: string; fromRequest?: boolean }) {
  const first = sent.name.split(/\s+/)[0] || "there";
  return (
    <Modal open={open} onClose={onClose} title={fromRequest ? "The welcome email" : "The sign-in email"} labelledBy="email-preview-title" wide>
      <p className="mt-2 text-[14px] text-label-2">A preview. Email isn&rsquo;t connected yet: <strong>Send</strong> copies the temporary password instead.</p>
      <div className="mt-4 overflow-hidden rounded-md shadow-[inset_0_0_0_1px_var(--separator-strong)]">
        <dl className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-1.5 border-b border-separator bg-surface-2 px-5 py-3.5 text-[14px]">
          <dt className="text-label-2">From</dt><dd>PLAR · Open Learning &lt;no-reply@plar.airl.ca&gt;</dd>
          <dt className="text-label-2">To</dt><dd>{sent.name} &lt;{sent.email}&gt;</dd>
          <dt className="text-label-2">Subject</dt><dd className="font-semibold">{fromRequest ? "Thank you for your PLAR request: set up your account" : "Your PLAR request is open: sign in to start"}</dd>
        </dl>
        <div className="space-y-3.5 px-5 py-5 font-serif text-[16px] leading-[25px]">
          <p>Hi {first},</p>
          {fromRequest ? (
            <p>Thank you for contacting the PLAR office at TRU Open Learning. I&rsquo;m {advisor}, your PLAR advisor. I&rsquo;ve read your request for credit for <strong>{sent.request}</strong> in the {sent.program}, and your account is ready.</p>
          ) : (
            <p>{advisor}, your PLAR advisor, has opened your request for credit for <strong>{sent.request}</strong> in the {sent.program}.</p>
          )}
          <p>{fromRequest ? "Use the button below to set up your profile." : "Use the button below to sign in."} The link works once and expires in 24 hours. After you sign in, you&rsquo;ll choose your own password.</p>
          <p className="py-1 font-sans"><span className="inline-flex h-11 items-center rounded-full bg-accent px-5 text-[15px] font-semibold text-white">{fromRequest ? "Set up my profile" : "Sign in to PLAR"}</span></p>
          <p>What happens next: your advisor checks that your program has room for the credit, then you&rsquo;ll answer a short readiness questionnaire and add your resume.</p>
          <p>If you didn&rsquo;t expect this email, you can ignore it, or reply to let us know.</p>
          <p>{advisor}<br /><span className="text-label-2">PLAR advisor, Open Learning</span></p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={onSend}><Mail className="size-4" />Send</Button>
        <Button variant="plain" onClick={onClose}>Not now</Button>
      </div>
    </Modal>
  );
}
