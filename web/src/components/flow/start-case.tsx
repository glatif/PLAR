"use client";

import { useState } from "react";
import { Field, Input, Select, StepForm, Submit } from "@/components/flow/form";

type Props = { programs: { code: string; name: string }[]; courses: { code: string; title: string; credits: number; level: string }[]; student?: boolean };

export function StartCase(props: Props) {
  return (
    <StepForm name="start_case" className="space-y-5">
      <CaseFields {...props} />
      <Submit>Send my request</Submit>
    </StepForm>
  );
}

/** What the credit is for. `student` also asks who the student is (advisors adding someone). */
export function CaseFields({ programs, courses, student }: Props) {
  const [pathway, setPathway] = useState("competency");
  return (
    <>
      {student ? <div className="grid gap-4 sm:grid-cols-2"><Field label="Full name"><Input name="name" required /></Field><Field label="Email"><Input name="email" type="email" required /></Field></div> : null}
      <Field label="Program"><Select name="program" required defaultValue=""><option value="" disabled>Choose a program</option>{programs.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</Select></Field>
      <fieldset>
        <legend className="mb-1.5 text-[14px] font-[550]">Credit for</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["competency", "Elective credit", "Judged on the 8 critical competencies"], ["course", "Named courses", "Judged on each course's learning outcomes"]] as const).map(([v, l, h]) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--separator-strong)] has-[:checked]:bg-accent-subtle has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)]">
              <input type="radio" name="pathway" value={v} checked={pathway === v} onChange={() => setPathway(v)} className="mt-1 size-4 accent-[#c2550a]" />
              <span><span className="block text-[15px] font-medium">{l}</span><span className="block text-[13px] text-label-2">{h}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {pathway === "competency" ? (
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Lower-level credits"><Input name="lower" type="number" min={0} max={60} defaultValue={15} /></Field><Field label="Upper-level credits"><Input name="upper" type="number" min={0} max={60} defaultValue={0} /></Field></div>
      ) : (
        <fieldset><legend className="mb-1.5 text-[14px] font-[550]">Courses</legend><div className="space-y-1">{courses.map((k) => <label key={k.code} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-surface-2"><input type="checkbox" name="courses" value={k.code} className="size-4 accent-[#c2550a]" /><span className="text-[15px]"><strong>{k.code}</strong> {k.title} <span className="text-label-2">{k.credits} credits, {k.level} level</span></span></label>)}</div></fieldset>
      )}
    </>
  );
}
