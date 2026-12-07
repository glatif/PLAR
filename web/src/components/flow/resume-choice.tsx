"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CheckCircleFilled } from "@/components/ui/filled-icons";
import { StepForm, Submit } from "@/components/flow/form";
import { UploadButton } from "@/components/flow/upload";
import { FileView, type ViewFile } from "@/components/flow/file-viewer";

/**
 * After the advisor's recommendation: continue with what was sent, or send a new resume (the advisor then looks
 * again and sends a new recommendation). `changed`: the resume was replaced after the recommendation.
 */
export function ResumeChoice({ caseId, resume, changed }: { caseId: string; resume: ViewFile | null; changed: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 border-t border-separator pt-5">
      <p className="mb-3 text-[14.5px] text-label-2">When you&rsquo;re ready, continue with what you sent, or send your advisor an updated resume first.</p>
      <div className="flex flex-wrap items-center gap-2">
        <StepForm name="choose" values={{ case: caseId }}><Submit name="choice" value="proceed">Continue with my submission</Submit></StepForm>
        <Button variant="neutral" onClick={() => setOpen(true)}><Upload className="size-4" />Upload a new resume</Button>
      </div>
      <StepForm name="choose" values={{ case: caseId }} className="mt-4">
        <Submit name="choice" value="decline" variant="plain" size="sm" className="-ml-3 text-label-2" confirm="Withdraw your PLAR request? You can start again whenever you like.">Withdraw my request</Submit>
      </StepForm>

      <Modal open={open} onClose={() => setOpen(false)} title="Send a new resume" labelledBy="new-resume-title" wide>
        <p className="mt-2 text-[15px] leading-[23px] text-label-2">Upload your updated resume as a <strong className="text-label">Word (.docx) or PDF</strong> file. Your advisor reads it and sends you a new recommendation. Your questionnaire answers stay as they are.</p>
        <div className="mt-5 space-y-4">
          {changed && resume ? (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-md bg-success-subtle px-4 py-3">
              <CheckCircleFilled className="size-5 shrink-0 text-success" />
              <span className="min-w-0 flex-1 text-[14.5px]"><strong>New resume uploaded:</strong> {resume.name ?? "your file"}</span>
              <FileView file={resume} label="Check it" />
            </div>
          ) : null}
          <UploadButton fields={{ case: caseId, kind: "resume", title: "Resume", doc: resume?.id }} accept=".docx,.pdf" label={changed ? "Upload a different file" : "Choose your new resume"} variant={changed ? "neutral" : "primary"} />
          {changed ? (
            <StepForm name="new_resume" values={{ case: caseId }} className="border-t border-separator pt-4">
              <div className="flex flex-wrap gap-2"><Submit>Send to your advisor</Submit><Button type="button" variant="plain" onClick={() => setOpen(false)}>Not yet</Button></div>
            </StepForm>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
