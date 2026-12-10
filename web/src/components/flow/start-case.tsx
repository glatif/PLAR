"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Field, Input, Select, StepForm, Submit } from "@/components/flow/form";
import { cn } from "@/lib/cn";

type Course = { code: string; title: string; credits: number; level: string };
export type CatalogProps = { programs: { code: string; name: string }[]; courses: Course[]; offered: Record<string, string[]> };
export type CaseInitial = { name?: string; email?: string; studentNumber?: string; program?: string; pathway?: string; courses?: string[]; lower?: number; upper?: number };
type Props = CatalogProps & { student?: boolean; studentNumber?: boolean; initial?: CaseInitial; emailLocked?: string; self?: boolean };

export function StartCase(props: CatalogProps) {
  return (
    <StepForm name="start_case" className="space-y-5">
      <CaseFields {...props} />
      <Submit>Send my request</Submit>
    </StepForm>
  );
}

/**
 * What the credit is for. `student` also asks who the student is (advisors adding or correcting someone, or the
 * public request form, where `self` words it for the student and `studentNumber` asks for their TRU number).
 */
export function CaseFields({ programs, courses, offered, student, studentNumber, initial, emailLocked, self }: Props) {
  const [program, setProgram] = useState(initial?.program ?? "");
  const [pathway, setPathway] = useState(initial?.pathway ?? "competency");
  const [chosen, setChosen] = useState<string[]>(initial?.courses ?? []);
  const inProgram = (p: string) => (offered[p]?.length ? new Set(offered[p]) : null);
  function pickProgram(p: string) {
    setProgram(p);
    const list = inProgram(p);
    // Keep only the courses the new program offers.
    if (list) setChosen((c) => c.filter((k) => list.has(k)));
  }
  return (
    <>
      {student ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={self ? "Your full name" : "Full name"}><Input name="name" required autoComplete={self ? "name" : "off"} maxLength={120} defaultValue={initial?.name} /></Field>
          <Field label={self ? "Your email" : "Email"} hint={emailLocked ?? (self ? "Your advisor writes to you here." : undefined)}><Input name="email" type="email" required autoComplete={self ? "email" : "off"} maxLength={254} defaultValue={initial?.email} readOnly={Boolean(emailLocked)} className={emailLocked ? "bg-fill-1 text-label-2" : undefined} /></Field>
          {studentNumber ? <Field label="TRU student number" hint="A T followed by 8 digits, like T00123456."><Input name="student_number" required minLength={9} maxLength={12} defaultValue={initial?.studentNumber} className="uppercase" /></Field> : null}
        </div>
      ) : null}
      <Field label={self ? "Your program" : "Program"}>
        <Select name="program" required value={program} onChange={(e) => pickProgram(e.target.value)}>
          <option value="" disabled>Choose a program</option>
          {programs.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
        </Select>
      </Field>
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lower-level credits"><Input name="lower" type="number" min={0} max={60} defaultValue={initial?.lower ?? 15} /></Field>
          <Field label="Upper-level credits"><Input name="upper" type="number" min={0} max={60} defaultValue={initial?.upper ?? 0} /></Field>
        </div>
      ) : (
        <CoursePicker courses={courses} program={program} programName={programs.find((p) => p.code === program)?.name} list={inProgram(program)} chosen={chosen} setChosen={setChosen} />
      )}
    </>
  );
}

const subjectOf = (code: string) => code.split(" ")[0];

/** A long course list made easy: only the program's courses, a search, a level filter, grouped by subject. */
function CoursePicker({ courses, program, programName, list, chosen, setChosen }: { courses: Course[]; program: string; programName?: string; list: Set<string> | null; chosen: string[]; setChosen: (f: (c: string[]) => string[]) => void }) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"all" | "lower" | "upper">("all");
  const byCode = useMemo(() => new Map(courses.map((k) => [k.code, k])), [courses]);
  const available = useMemo(() => (list ? courses.filter((k) => list.has(k.code)) : courses), [courses, list]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return available.filter((k) => (level === "all" || k.level === level) && words.every((w) => `${k.code} ${k.code.replace(" ", "")} ${k.title}`.toLowerCase().includes(w)));
  }, [available, query, level]);
  const groups = useMemo(() => {
    const g = new Map<string, Course[]>();
    for (const k of shown) g.set(subjectOf(k.code), [...(g.get(subjectOf(k.code)) ?? []), k]);
    return [...g];
  }, [shown]);
  const toggle = (code: string) => setChosen((c) => (c.includes(code) ? c.filter((x) => x !== code) : [...c, code].sort()));
  const picked = chosen.map((c) => byCode.get(c)).filter((k): k is Course => Boolean(k));
  const credits = (l: string) => picked.filter((k) => k.level === l).reduce((n, k) => n + k.credits, 0);

  if (!program) return <p className="rounded-sm bg-fill-1 px-4 py-3 text-[14.5px] text-label-2">Choose a program first: the courses listed are the ones it offers.</p>;
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 text-[14px] font-[550]">Courses</legend>
      {chosen.map((c) => <input key={c} type="hidden" name="courses" value={c} />)}
      <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-sm bg-surface-2 px-3 py-2" aria-live="polite">
        {picked.length ? (
          <>
            {picked.map((k) => (
              <span key={k.code} className="inline-flex items-center gap-1 rounded-full bg-accent-subtle py-1 pl-3 pr-1 text-[13.5px] font-medium text-accent-ink">
                {k.code}
                <button type="button" onClick={() => toggle(k.code)} aria-label={`Remove ${k.code}`} className="flex size-6 items-center justify-center rounded-full hover:bg-tangerine-200"><X className="size-3.5" /></button>
              </span>
            ))}
            <span className="ml-auto text-[13px] text-label-2">{[credits("lower") ? `${credits("lower")} lower-level` : "", credits("upper") ? `${credits("upper")} upper-level` : ""].filter(Boolean).join(" and ")} credits</span>
          </>
        ) : <span className="text-[14px] text-label-2">No courses chosen yet</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">Search courses</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-label-3" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by code or title, e.g. COMP 3541 or web" className="pl-9" />
        </label>
        <div role="group" aria-label="Level" className="flex rounded-sm bg-fill-1 p-0.5">
          {(["all", "lower", "upper"] as const).map((l) => (
            <button key={l} type="button" onClick={() => setLevel(l)} aria-pressed={level === l} className={cn("h-10 rounded-[6px] px-3 text-[14px] font-medium capitalize", level === l ? "bg-surface shadow-1" : "text-label-2 hover:text-label")}>{l === "all" ? "All levels" : l}</button>
          ))}
        </div>
      </div>
      <div className="max-h-80 overflow-y-auto rounded-sm shadow-[inset_0_0_0_1px_var(--separator)]">
        {groups.length ? groups.map(([subject, list]) => (
          <div key={subject}>
            <p className="sticky top-0 z-10 border-b border-separator bg-surface px-3 py-1.5 text-[12.5px] font-semibold uppercase tracking-[0.04em] text-label-2">{subject} · {list.length}</p>
            {list.map((k) => (
              <label key={k.code} className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-surface-2">
                <input type="checkbox" checked={chosen.includes(k.code)} onChange={() => toggle(k.code)} className="size-4 shrink-0 accent-[#c2550a]" />
                <span className="min-w-0 text-[14.5px] leading-[20px]"><strong className="font-semibold">{k.code}</strong> {k.title} <span className="whitespace-nowrap text-label-2">· {k.credits} credits, {k.level}</span></span>
              </label>
            ))}
          </div>
        )) : <p className="px-3 py-4 text-[14px] text-label-2">No course matches. Try another word, or All levels.</p>}
      </div>
      <p className="text-[12.5px] leading-[17px] text-label-3">{available.length} courses {list ? `in ${programName ?? "this program"}` : "(this program has no list yet, so every course shows)"}. Lists are from TRU Open Learning&rsquo;s public pages and still to be checked by the PLAR office.</p>
    </fieldset>
  );
}
