"use client";

import { useState } from "react";
import { PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, StepForm, Submit, Textarea } from "@/components/flow/form";
import { CaseFields, type CaseInitial, type CatalogProps } from "@/components/flow/start-case";

type Change = { id: string; at: string; who: string | null; detail: string | null };

/** The advisor corrects the student's details or what they ask for. Every change needs a reason and is logged. */
export function EditCase({ caseId, initial, emailLocked, history, ...catalog }: CatalogProps & { caseId: string; initial: CaseInitial; emailLocked?: string; history: Change[] }) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  return (
    <>
      <Button size="sm" variant="neutral" onClick={() => { setRound((r) => r + 1); setOpen(true); }}><PencilLine className="size-4" />Edit details</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit the case details" labelledBy="edit-case-title" wide>
        <p className="mt-2 text-[14.5px] text-label-2">Correct the student&rsquo;s name or email, the program, or what they&rsquo;re asking credit for. The change and your reason go on the case&rsquo;s activity (the student sees it) and in the admin log.</p>
        <StepForm key={round} name="update_case" values={{ case: caseId }} className="mt-5 space-y-5">
          <CaseFields {...catalog} student initial={initial} emailLocked={emailLocked} />
          <Field label="Why the change" hint="For example: the program was chosen by mistake."><Textarea name="reason" rows={2} required /></Field>
          <Submit>Save changes</Submit>
        </StepForm>
        {history.length ? (
          <section className="mt-7 border-t border-separator pt-5" aria-label="Earlier changes">
            <h3 className="text-[15px] font-semibold">Earlier changes</h3>
            <ul className="mt-2 space-y-3">
              {history.map((h) => (
                <li key={h.id} className="text-[14px] leading-[20px]">
                  <span className="text-label-2">{new Date(h.at).toLocaleString("en-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{h.who ? ` · ${h.who}` : ""}</span>
                  <br />{h.detail}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Modal>
    </>
  );
}
