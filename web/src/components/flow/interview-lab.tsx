"use client";

import { usageCost, type Progress, type Usage } from "@/lib/interview-lab/usage";
import { CallOverlay, clock, useLiveCall, type Activity, type CallResult, type Line, type Question } from "@/components/flow/live-call";
import { SIGNALS, type SignalKey } from "@/lib/interview-lab/signals";
import { useRouter } from "next/navigation";
import { ChevronDown, Download, FileText, Maximize, RotateCcw, ShieldCheck, Trash2, Upload, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertFilled, AiSparkle } from "@/components/ui/filled-icons";
import { cn } from "@/lib/cn";

type Plan = { id: string; summary: string; opener: string; questions: Question[]; sent: string; masked: number; ms: number };
type Grade = { grade: string; summary: string; themes: { theme: string; rating: string; comment: string }[]; strengths: string[]; gaps: string[]; next_time: string[]; delivery?: { confidence: string; notes: string[] }; integrity?: { flag: string; signs?: { at: string; what: string }[] }; signals?: Partial<Record<SignalKey, Signal>>; watched?: boolean; ms: number };
type Signal = { score: number; observed: boolean; reason: string; moments: { at: string; what: string }[] };
export type SavedRecord = { id: string; at: string; label: string; summary: string; questions: Question[]; voice: string; model: string; lines: Line[]; talked: number; video: string | null; videoType: string | null; videoBytes: number | null; grade: Grade | null; usage: Usage | null; progress: Progress[]; activity: Activity[]; by: string | null };
type Phase = "start" | "reading" | "ready";

/** The transcript as text, with times, and the feedback when there is some. */
function transcriptText(lines: Line[], grade: Grade | null, talked: number, model: string, when: Date) {
  const talk = lines.map((l) => `[${clock(l.at)}] ${l.who === "ai" ? "Interviewer" : "Student"}: ${l.text.trim()}`).join("\n\n");
  const list = (title: string, items: string[]) => (items.length ? `\n${title}\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
  const feedback = grade
    ? `\n\n----\nFEEDBACK (practice, not a PLAR assessment)\n\nGrade: ${grade.grade}\n${grade.summary}\n\nBy question\n${grade.themes.map((t) => `- ${t.theme}: ${t.rating}. ${t.comment}`).join("\n")}\n${list("Strengths", grade.strengths)}${list("Gaps", grade.gaps)}${list("Next time", grade.next_time)}${grade.delivery ? `\nDelivery: ${grade.delivery.confidence}\n${grade.delivery.notes.map((x) => `- ${x}`).join("\n")}\n` : ""}${grade.integrity ? `\nIntegrity: ${grade.integrity.flag} (for a person to check)\n${(grade.integrity.signs ?? []).map((x) => `- ${x.at} ${x.what}`).join("\n")}${SIGNALS.map((k) => { const g = grade.signals?.[k.key]; return g ? `\n${k.label}: ${g.observed ? `${g.score}/5` : "can't tell"}. ${g.reason}${g.moments.map((m) => `\n  - ${m.at} ${m.what}`).join("")}` : ""; }).join("")}\n` : ""}`
    : "";
  return `Interview lab transcript\n${when.toLocaleString("en-CA")} · ${clock(Math.min(talked, 999))} · ${model}\n\n${talk}${feedback}`;
}
function save(name: string, blob: Blob) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function InterviewLab({ voices, ready, model, records, lengths }: { voices: { id: string; label: string }[]; ready: boolean; model: string; records: SavedRecord[]; lengths: readonly number[] }) {
  const [minutes, setMinutes] = useState(lengths[0] ?? 2);
  const router = useRouter();
  const [tab, setTab] = useState<"new" | "past">("new");
  const [recordId, setRecordId] = useState<string | null>(null);
  const [saving, setSaving] = useState<"" | "saving" | "saved" | "failed">("");
  const [labPhase, setLabPhase] = useState<Phase>("start");
  const [labError, setLabError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [voice, setVoice] = useState(voices[0]?.id ?? "");
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [grading, setGrading] = useState(false);
  const transcript = useRef<HTMLDivElement>(null);
  const last = useRef<CallResult | null>(null);

  const call = useLiveCall({
    minutes,
    questions: plan?.questions ?? [],
    token: async (handle, rejoin) => {
      const r = await fetch("/api/interview-lab/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: plan!.id, voice, minutes, handle, rejoin }) });
      const t = await r.json();
      if (!r.ok) throw new Error(t.error ?? "No session.");
      return t;
    },
    onDone: (result) => { last.current = result; return keep(result); },
  });
  const { lines, talked, recording } = call;
  const phase = call.phase === "idle" ? labPhase : call.phase;
  const error = labError || call.error;
  const setError = (e: string) => { setLabError(e); call.setError(""); };
  useEffect(() => { transcript.current?.scrollTo({ top: transcript.current.scrollHeight }); }, [lines]);

  async function read(sample: boolean) {
    setError(""); setLabPhase("reading");
    const form = new FormData();
    if (sample) form.set("sample", "1");
    else if (file) form.set("file", file);
    form.set("name", name);
    const r = await fetch("/api/interview-lab/prepare", { method: "POST", body: form }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setError(j.error ?? "That didn't work. Try again."); setLabPhase("start"); return; }
    setPlan(j as Plan); setLabPhase("ready");
  }

  function begin() {
    if (!plan) return;
    setError(""); setGrade(null); setRecordId(null); setSaving("");
    void call.begin();
  }

  /** Keeps the finished interview on the server, recording included. */
  async function keep({ recording: r, lines: said, talked: secs, usage, progress, activity }: CallResult) {
    if (!plan) return;
    setSaving("saving");
    const form = new FormData();
    form.set("id", plan.id);
    form.set("lines", JSON.stringify(said));
    form.set("talked", String(secs));
    form.set("voice", voice);
    form.set("usage", JSON.stringify(usage));
    form.set("progress", JSON.stringify(progress));
    form.set("activity", JSON.stringify(activity));
    if (r) form.set("video", r.blob, `interview.${r.type.includes("mp4") ? "mp4" : "webm"}`);
    const res = await fetch("/api/interview-lab/save", { method: "POST", body: form }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok || !j.id) { setSaving("failed"); setError(j.error ?? "The interview couldn't be saved."); return; }
    setRecordId(j.id); setSaving("saved");
    if (j.warning) setError(j.warning);
    router.refresh();
  }

  async function gradeIt() {
    if (!recordId) return;
    setError(""); setGrading(true);
    const r = await fetch("/api/interview-lab/grade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ record: recordId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setGrading(false);
    if (!r?.ok) { setError(j.error ?? "Grading didn't work. Try again."); return; }
    setGrade(j as Grade);
    router.refresh();
  }

  const download = () => save(grade ? "interview-lab-transcript-and-feedback.txt" : "interview-lab-transcript.txt", new Blob([transcriptText(lines, grade, talked, model, new Date())], { type: "text/plain" }));

  if (!ready) return <p className="flex items-start gap-2 rounded-md bg-warning-subtle px-4 py-3 text-[14.5px] text-warning"><AlertFilled className="mt-0.5 size-4 shrink-0" />There&rsquo;s no Gemini key on this server yet, so the lab is off.</p>;

  const inCall = phase === "briefing" || phase === "connecting" || phase === "live" || phase === "closing";
  return (
    <div className="space-y-6">
      <nav aria-label="Interview lab" className="flex gap-1.5">
        {([["new", "New interview"], ["past", `Past interviews · ${records.length}`]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} disabled={inCall && k === "past"} aria-current={tab === k ? "page" : undefined}
            className={cn("inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-colors disabled:opacity-40", tab === k ? "bg-label text-white" : "bg-surface text-label shadow-1 hover:bg-fill-1")}>{label}</button>
        ))}
      </nav>
      {tab === "past" ? <PastInterviews records={records} /> : null}
      <div className={cn("space-y-6", tab === "past" && "hidden")}>
      {error ? <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle px-4 py-3 text-[14.5px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{error}</p> : null}

      {phase === "start" || phase === "reading" ? (
        <section className="card space-y-5 p-5 sm:p-6">
          <div>
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">1. The resume</h2>
            <p className="mt-1 text-[14.5px] leading-[21px] text-label-2">AI reads it and plans questions that draw out real experiences. Names, emails, phone numbers and addresses are taken out first.</p>
          </div>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-separator-strong px-4 py-8 text-center hover:bg-surface-2">
            <Upload className="size-6 text-label-2" />
            <span className="text-[15px] font-medium">{file ? file.name : "Choose a resume"}</span>
            <span className="text-[13px] text-label-2">Word (.docx), PDF or text, up to 20 MB</span>
            <input type="file" accept=".docx,.pdf,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <label className="block max-w-sm">
            <span className="text-[14px] font-medium">Their name, to take out <span className="font-normal text-label-2">(optional)</span></span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Found from the first line if left empty" className="mt-1.5 h-11 w-full rounded-md bg-surface px-3 text-[15px] shadow-[inset_0_0_0_1px_var(--separator-strong)] focus:outline-none focus:shadow-[inset_0_0_0_2px_var(--accent)]" />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => read(false)} disabled={!file || phase === "reading"}>{phase === "reading" ? "Reading…" : "Read the resume"}</Button>
            <Button variant="bordered" onClick={() => read(true)} disabled={phase === "reading"}><FileText className="size-4" />Use Alex Morgan&rsquo;s resume</Button>
          </div>
          {phase === "reading" ? <p className="flex items-center gap-2 text-[14px] text-label-2"><span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />Reading it and planning questions. About 5 to 10 seconds.</p> : null}
        </section>
      ) : null}

      {plan && phase !== "start" && phase !== "reading" ? (
        <section className="card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.015em]"><AiSparkle className="size-[18px] text-accent-text" />What the interviewer will ask about</h2>
            <span className="text-[13px] text-label-2">Read in {(plan.ms / 1000).toFixed(1)} s · {plan.masked} details taken out</span>
          </div>
          <p className="text-[15px] leading-[22px]">{plan.summary}</p>
          <ol className="space-y-2.5">
            {plan.questions.map((q, i) => (
              <li key={i} className="flex gap-3 text-[14.5px] leading-[21px]">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent-ink">{i + 1}</span>
                <span><span className="font-medium">{q.theme}.</span> {q.question} <span className="text-label-2">Then: {q.follow_up}</span></span>
              </li>
            ))}
          </ol>
          <details className="text-[13.5px]"><summary className="cursor-pointer font-medium text-accent-text">See exactly what was sent</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-fill-1 p-3 text-[12.5px] leading-[18px]">{plan.sent}</pre></details>
        </section>
      ) : null}

      {plan && phase === "ready" ? (
        <section className="card space-y-4 p-5 sm:p-6">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">2. The conversation</h2>
          <p className="text-[14.5px] leading-[21px] text-label-2">The interview opens full screen, on camera, for the length you choose, starting with a short briefing. The interviewer starts, and each question shows on screen. The call is recorded in this browser, so the grader can watch it. Headphones give the best sound; you can talk over the interviewer to interrupt.</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-[14px] font-medium">Voice</span>
              <select value={voice} onChange={(e) => setVoice(e.target.value)} className="mt-1.5 block h-11 rounded-md bg-surface px-3 text-[15px] shadow-[inset_0_0_0_1px_var(--separator-strong)]">{voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
            </label>
            <label className="block">
              <span className="text-[14px] font-medium">Length</span>
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="mt-1.5 block h-11 rounded-md bg-surface px-3 text-[15px] shadow-[inset_0_0_0_1px_var(--separator-strong)]">{lengths.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select>
            </label>
            <Button size="lg" onClick={begin}><Maximize className="size-5" />Start the interview</Button>
            <Button variant="plain" onClick={() => { setPlan(null); setFile(null); setLabPhase("start"); }}>Another resume</Button>
          </div>
        </section>
      ) : null}

      <CallOverlay call={call} minutes={minutes} briefing={{ badge: "AI-based interview", title: "Your Discussion of Learning", intro: <>A practice interview with an <strong className="text-white">AI interviewer</strong>. It has read your resume and will ask about your experience. There are no trick questions and no right answers.</>, recorded: "Your camera, both voices and your activity on this page are recorded, so the interview can be reviewed and given feedback." }} />

      {phase === "done" ? (
        <section className="card space-y-5 p-5 sm:p-6" data-interview>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">Finished · {clock(Math.min(talked, 999))} talked</h2>
            <span className="text-[13px] text-label-2">{saving === "saving" ? "Saving…" : saving === "saved" ? `Saved to Past interviews${recording ? `, with the recording (${(recording.blob.size / 1e6).toFixed(1)} MB)` : ""}` : saving === "failed" ? "Not saved" : ""}</span>
          </div>
          {recording ? <video src={recording.url} controls playsInline className="aspect-video w-full rounded-lg bg-black" /> : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={gradeIt} disabled={!recordId || !lines.some((l) => l.who === "you") || grading || !!grade}><AiSparkle className="size-4" />{grading ? (recording ? "Watching and grading…" : "Grading…") : grade ? "Graded" : "Grade the interview"}</Button>
            <Button variant="bordered" onClick={download} disabled={!lines.length}><Download className="size-4" />{grade ? "Transcript and feedback" : "Transcript"}</Button>
            {recording ? <a href={recording.url} download={`interview-lab.${recording.type.includes("mp4") ? "mp4" : "webm"}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-surface px-5 text-[15px] font-semibold text-label shadow-[inset_0_0_0_1px_var(--separator-strong)] hover:bg-surface-2"><Video className="size-4" />Video</a> : null}
            {saving === "failed" ? <Button variant="bordered" onClick={() => last.current && keep(last.current)}>Save again</Button> : null}
            <Button variant="plain" onClick={() => call.reset()}><RotateCcw className="size-4" />Talk again</Button>
            <Button variant="plain" onClick={() => { setPlan(null); setFile(null); setGrade(null); call.reset(); setLabPhase("start"); }}>Another resume</Button>
          </div>
          {grading && recording ? <p className="text-[13.5px] text-label-2">The grader watches the recording too, so this takes about 20 to 40 seconds.</p> : null}
        </section>
      ) : null}

      {phase === "live" || phase === "closing" || phase === "done" ? (
        <section className="card p-5 sm:p-6">
          <h2 className="mb-3 text-[16px] font-semibold">Transcript</h2>
          <div ref={transcript} className="max-h-80 space-y-3 overflow-y-auto" aria-label="Transcript">
            {lines.length ? lines.map((l, i) => (
              <div key={i} className={cn("flex", l.who === "you" && "justify-end")}>
                <p className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-[14.5px] leading-[21px]", l.who === "ai" ? "bg-fill-1" : "bg-accent-soft text-accent-ink")}><span className="sr-only">{l.who === "ai" ? "Interviewer: " : "Student: "}</span>{l.text}</p>
              </div>
            )) : <p className="text-center text-[14px] text-label-2">{phase === "done" ? "Nothing was said." : "The words appear here as you talk."}</p>}
          </div>
          <p className="mt-3 text-[12px] text-label-2">{model} · captions are automatic and can be wrong.</p>
        </section>
      ) : null}

      {grade ? <Feedback grade={grade} /> : null}
      </div>
    </div>
  );
}

/** Every saved interview, newest first: watch it, read it, grade it, download it, or delete it completely. */
const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : String(n));

/** What the call used, from Gemini's own counts, and the interviewer's progress notes. */
function CallUsage({ r }: { r: SavedRecord }) {
  const u = r.usage;
  const done = r.questions.map((q, i) => ({ q, n: r.progress.findLast((p) => p.q === i + 1) }));
  const a = r.activity ?? [];
  const n = (k: string) => a.filter((x) => x.kind === k).length;
  const tally = a.length ? `${n("key")} keys · ${n("click")} clicks · ${n("copy") + n("paste")} copy or paste · left the page ${n("left the window") + n("tab hidden")}× · out of full screen ${n("left full screen")}×` : "";
  if (!u && !r.progress.length && !tally) return null;
  return (
    <div className="space-y-3 rounded-lg bg-fill-1 px-4 py-3 text-[14px] leading-[20px]">
      {u ? (
        <p>
          <span className="font-medium">Live call: about ${usageCost(u).toFixed(2)}</span>
          <span className="text-label-2"> · {r.model} · {u.turns} turns · {k(u.prompt)} tokens in{u.cached ? ` (${k(u.cached)} cached)` : ""}, {k(u.response)} out · largest turn {k(Math.max(0, ...u.series.map((s) => s[1])))} in</span>
        </p>
      ) : null}
      {tally ? (
        <details className="group">
          <summary className="cursor-pointer list-none"><span className="font-medium">Page activity:</span> <span className="text-label-2">{tally}</span> <ChevronDown className="inline size-4 align-[-3px] text-label-2 transition-transform group-open:rotate-180" /></summary>
          <ul className="mt-1.5 max-h-56 space-y-0.5 overflow-y-auto font-mono text-[12.5px] text-label-2">{a.map((x, i) => <li key={i}>{clock(Math.max(0, x.at))} {x.kind}{x.detail ? `: ${x.detail}` : ""}</li>)}</ul>
        </details>
      ) : null}
      {r.progress.length ? (
        <ul className="space-y-1">
          {done.map(({ q, n }, i) => (
            <li key={i}><span className="font-medium">{i + 1}. {q.theme}:</span> <span className="text-label-2">{!n ? "not asked" : n.status === "in_progress" ? "in progress" : n.status}{n?.note ? ` · ${n.note}` : ""}</span></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PastInterviews({ records }: { records: SavedRecord[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function remove(r: SavedRecord) {
    if (!window.confirm(`Delete this interview completely? The recording (video and sound), the transcript, the questions and the feedback are all removed. This can't be undone.`)) return;
    setBusy(r.id); setError("");
    const res = await fetch(`/api/interview-lab/records/${r.id}`, { method: "DELETE" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(null);
    if (!res?.ok) { setError(j.error ?? "That didn't work."); return; }
    router.refresh();
  }
  async function grade(r: SavedRecord) {
    setBusy(r.id); setError("");
    const res = await fetch("/api/interview-lab/grade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ record: r.id }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(null);
    if (!res?.ok) { setError(j.error ?? "Grading didn't work."); return; }
    router.refresh();
  }
  async function video(r: SavedRecord) {
    if (!r.video) return;
    const res = await fetch(r.video).catch(() => null);
    if (!res?.ok) { setError("The recording couldn't be downloaded. Reload the page and try again."); return; }
    save(`interview-lab-${r.at.slice(0, 10)}.${r.videoType?.includes("mp4") ? "mp4" : "webm"}`, await res.blob());
  }
  if (!records.length) return <section className="card p-8 text-center"><p className="text-[16px] font-semibold">No interviews yet</p><p className="mt-1 text-[14px] text-label-2">Each finished interview is saved here, with its recording.</p></section>;
  return (
    <section className="card p-2 sm:p-3" aria-label="Past interviews">
      {error ? <p role="alert" className="m-3 flex items-start gap-2 rounded-md bg-danger-subtle px-4 py-3 text-[14.5px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{error}</p> : null}
      <ul className="divide-y divide-separator">
        {records.map((r) => {
          const shown = open === r.id;
          return (
            <li key={r.id} data-interview>
              <button type="button" onClick={() => setOpen(shown ? null : r.id)} aria-expanded={shown} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-3 text-left hover:bg-fill-1">
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block truncate text-[15px] font-medium">{r.label || "Resume"}</span>
                  <span className="block text-[13px] text-label-2">{new Date(r.at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })} · {clock(r.talked)} talked{r.video ? " · recorded" : ""}{r.by ? ` · ${r.by}` : ""}</span>
                </span>
                {r.grade ? <Pill v={r.grade.grade} /> : <span className="text-[13px] text-label-2">Not graded</span>}
                {r.grade?.integrity && r.grade.integrity.flag !== "None seen" ? <Pill v={r.grade.integrity.flag} /> : null}
                <ChevronDown className={cn("size-4 shrink-0 text-label-2 transition-transform", shown && "rotate-180")} />
              </button>
              {shown ? (
                <div className="space-y-5 px-3 pb-5 pt-2">
                  {r.video ? <video src={r.video} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black" /> : <p className="text-[14px] text-label-2">No recording was kept for this one.</p>}
                  <CallUsage r={r} />
                  <div className="flex flex-wrap gap-3">
                    {!r.grade ? <Button onClick={() => grade(r)} disabled={busy === r.id || !r.lines.some((l) => l.who === "you")}><AiSparkle className="size-4" />{busy === r.id ? "Grading…" : "Grade the interview"}</Button> : null}
                    <Button variant="bordered" onClick={() => save(`interview-lab-${r.at.slice(0, 10)}.txt`, new Blob([transcriptText(r.lines, r.grade, r.talked, r.model, new Date(r.at))], { type: "text/plain" }))}><Download className="size-4" />{r.grade ? "Transcript and feedback" : "Transcript"}</Button>
                    {r.video ? <Button variant="bordered" onClick={() => video(r)}><Video className="size-4" />Video{r.videoBytes ? ` · ${(r.videoBytes / 1e6).toFixed(1)} MB` : ""}</Button> : null}
                    <Button variant="destructive" onClick={() => remove(r)} disabled={busy === r.id}><Trash2 className="size-4" />Delete completely</Button>
                  </div>
                  {r.grade ? <Feedback grade={r.grade} /> : null}
                  <details className="text-[14px]">
                    <summary className="cursor-pointer font-medium text-accent-text">The plan and the transcript</summary>
                    <p className="mt-3 text-[14.5px] leading-[21px]">{r.summary}</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-[14px] leading-[20px] text-label-2">{r.questions.map((q, i) => <li key={i}><span className="font-medium text-label">{q.theme}.</span> {q.question}</li>)}</ol>
                    <div className="mt-4 space-y-2">{r.lines.map((l, i) => <p key={i} className="text-[14px] leading-[20px]"><span className="font-mono text-[12px] text-label-2">{clock(l.at)}</span> <span className="font-semibold">{l.who === "ai" ? "Interviewer" : "Student"}:</span> {l.text}</p>)}</div>
                  </details>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const tone: Record<string, string> = { Confident: "bg-success-subtle text-success", "Mostly confident": "bg-info-subtle text-info", Hesitant: "bg-warning-subtle text-warning", "Can't tell": "bg-fill-1 text-label-2", "None seen": "bg-success-subtle text-success", "Worth a look": "bg-warning-subtle text-warning", "Strong signs": "bg-danger-subtle text-danger", Strong: "bg-success-subtle text-success", Adequate: "bg-info-subtle text-info", Thin: "bg-warning-subtle text-warning", "Not reached": "bg-fill-1 text-label-2", "Too short to judge": "bg-fill-1 text-label-2" };
const Pill = ({ v }: { v: string }) => <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12.5px] font-semibold", tone[v] ?? "bg-fill-1 text-label")}>{v}</span>;

/** A half-moon meter, 0 to 5: green when nothing's seen, through amber, to red. */
function Meter({ score, observed, label }: { score: number; observed: boolean; label: string }) {
  const s = Math.max(0, Math.min(5, Math.round(score)));
  const tone = !observed ? "text-label-3" : s <= 1 ? "text-success" : s === 2 ? "text-warning" : s === 3 ? "text-tangerine-600" : "text-danger";
  const arc = "M 12 60 A 48 48 0 0 1 108 60";
  const len = Math.PI * 48;
  // The needle: from the left end (0) round to the right end (5).
  const a = Math.PI * (1 - (observed ? s : 0) / 5), nx = 60 + 36 * Math.cos(a), ny = 60 - 36 * Math.sin(a);
  return (
    <svg viewBox="0 0 120 72" className="w-[132px] max-w-full" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={observed ? s : undefined} aria-valuetext={observed ? `${s} out of 5` : "Can't tell"}>
      <path d={arc} fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" className="text-fill-2" />
      {observed && s > 0 ? <path d={arc} fill="none" stroke="currentColor" strokeWidth={11} strokeLinecap="round" strokeDasharray={`${(len * s) / 5} ${len}`} className={cn(tone, "transition-[stroke-dasharray] duration-700")} /> : null}
      {observed ? <line x1={60} y1={60} x2={nx} y2={ny} stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="text-label" /> : null}
      <circle cx={60} cy={60} r={4} fill="currentColor" className={observed ? "text-label" : "text-label-3"} />
      <text x={12} y={71} fontSize={8} textAnchor="middle" fill="currentColor" className="text-label-2">0</text>
      <text x={108} y={71} fontSize={8} textAnchor="middle" fill="currentColor" className="text-label-2">5</text>
    </svg>
  );
}

/** Jumps the recording next to this feedback to a time like "1:23". */
function seek(e: React.MouseEvent, at: string) {
  const [m, sec] = at.split(":").map(Number);
  const v = (e.currentTarget.closest("[data-interview]") ?? document).querySelector("video[controls]") as HTMLVideoElement | null;
  if (!v || !Number.isFinite(m)) return;
  v.currentTime = m * 60 + (sec || 0);
  v.scrollIntoView({ behavior: "smooth", block: "center" });
  void v.play().catch(() => {});
}

/** The five integrity aspects, each a meter with its reason, and the moments behind it in a drop-down. */
function Signals({ grade }: { grade: Grade }) {
  return (
    <div className="space-y-3 border-t border-separator pt-4" aria-label="Integrity signals" role="group">
      <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold"><ShieldCheck className="size-4 text-accent-text" />Integrity signals {grade.integrity ? <Pill v={grade.integrity.flag} /> : null}<span className="font-normal text-label-2">0 nothing seen · 5 clear signs · for a person to check, never a finding</span></h3>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SIGNALS.map((k) => {
          const g = grade.signals?.[k.key];
          if (!g) return null;
          return (
            <li key={k.key} className="flex min-w-0 flex-col rounded-lg bg-fill-1 p-3.5">
              <div className="flex items-center gap-3">
                <Meter score={g.score} observed={g.observed} label={k.label} />
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold leading-[20px]">{k.label}</p>
                  <p className="font-mono text-[22px] font-semibold leading-[28px]">{g.observed ? <>{Math.round(g.score)}<span className="text-[14px] text-label-2">/5</span></> : <span className="text-[15px] font-sans font-medium text-label-2">Can&rsquo;t tell</span>}</p>
                </div>
              </div>
              <p className="mt-2 text-[14px] leading-[20px] text-label-2">{g.reason}</p>
              {g.moments.length ? (
                <details className="group mt-2">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[13.5px] font-medium text-accent-text"><ChevronDown className="size-4 transition-transform group-open:rotate-180" />Why, and when ({g.moments.length})</summary>
                  <ul className="mt-2 space-y-1.5">
                    {g.moments.map((m, i) => (
                      <li key={i} className="flex gap-2 text-[14px] leading-[20px]">
                        <button type="button" onClick={(e) => seek(e, m.at)} className="h-fit shrink-0 rounded bg-fill-2 px-1.5 font-mono text-[12.5px] hover:bg-accent-soft" title="Play the recording from here">{m.at}</button>
                        <span>{m.what}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : <p className="mt-2 text-[13px] text-label-3">No moments to show.</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Feedback({ grade }: { grade: Grade }) {
  const list = (title: string, items: string[]) =>
    items.length ? (
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14.5px] leading-[21px]">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    ) : null;
  return (
    <section className="card space-y-5 p-5 sm:p-6" aria-label="Feedback">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.015em]"><AiSparkle className="size-[18px] text-accent-text" />Feedback</h2>
        <span className="text-[13px] text-label-2">Practice only, not a PLAR assessment · {grade.watched ? "watched the video · " : ""}{(grade.ms / 1000).toFixed(1)} s</span>
      </div>
      <div className="flex items-start gap-3"><Pill v={grade.grade} /><p className="text-[15px] leading-[22px]">{grade.summary}</p></div>
      <ul className="divide-y divide-separator">
        {grade.themes.map((t, i) => (
          <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <span className="w-44 shrink-0 text-[14.5px] font-medium">{t.theme}</span>
            <Pill v={t.rating} />
            <span className="min-w-0 flex-1 basis-56 text-[14px] leading-[20px] text-label-2">{t.comment}</span>
          </li>
        ))}
      </ul>
      <div className="grid gap-5 sm:grid-cols-3">{list("Strengths", grade.strengths)}{list("Gaps", grade.gaps)}{list("Next time", grade.next_time)}</div>
      {grade.delivery || grade.integrity ? (
        <div className="grid gap-5 border-t border-separator pt-4 sm:grid-cols-2">
          {grade.delivery ? (
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">Delivery <Pill v={grade.delivery.confidence} /> <span className="font-normal text-label-2">not part of the grade</span></h3>
              {grade.delivery.notes.length ? <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14.5px] leading-[21px]">{grade.delivery.notes.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
            </div>
          ) : null}
          {grade.integrity && !grade.signals ? (
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">Integrity <Pill v={grade.integrity.flag} /> <span className="font-normal text-label-2">for a person to check</span></h3>
              {grade.integrity.signs?.length ? <ul className="mt-1.5 space-y-1 text-[14.5px] leading-[21px]">{grade.integrity.signs.map((x, i) => <li key={i} className="flex gap-2"><span className="shrink-0 font-mono text-[13px] text-label-2">{x.at}</span>{x.what}</li>)}</ul> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {grade.signals ? <Signals grade={grade} /> : null}
    </section>
  );
}
