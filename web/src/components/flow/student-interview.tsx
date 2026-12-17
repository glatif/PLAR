"use client";

import { Camera, Check, CreditCard, RotateCcw, ScanFace, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertFilled, CheckCircleFilled, IdCardFilled } from "@/components/ui/filled-icons";
import { CallOverlay, useLiveCall, type CallResult, type Question } from "@/components/flow/live-call";
import { beginInterview, explainId } from "@/app/workspace/interview-actions";
import { createClient } from "@/lib/supabase/client";
import type { InterviewChecks } from "@/lib/interview/checks";
import { cn } from "@/lib/cn";

// The student's AI interview, from their portal (design: Resources/docs/21-question-board-and-ai-interview.md §5):
// before you start → ID check (face, then the physical ID card, checked by AI; no person approves it) → the
// integrity notice and the call with the AI interviewer, which asks the questions the assessors locked → done.
// The recording goes up in parts while the call runs, so a dropped connection keeps what was recorded.

type Step = "intro" | "starting" | "id" | "checking" | "failed" | "passed" | "explained" | "saving" | "done" | "cut";
type Check = { passed: boolean; score: number; reasons: string[]; triesLeft: number };

export function StudentInterview({ caseId, minutes, open: windowOpen, closes, resume, checks }: { caseId: string; minutes: number; open: boolean; closes: string; resume: { attempt: string; status: string; tries: number; reasons: string[] } | null; checks: InterviewChecks }) {
  // The face and the physical ID are always photographed and checked; the admin's switch only decides whether the
  // result counts (and is shown to the student).
  const photos = true;
  const router = useRouter();
  const [step, setStep] = useState<Step>(resume?.status === "ready" ? "passed" : resume?.status === "checking" && resume.tries > 0 ? "failed" : "intro");
  const [attempt, setAttempt] = useState<string | null>(resume?.attempt ?? null);
  const [check, setCheck] = useState<Check | null>(resume && resume.tries > 0 && resume.status === "checking" ? { passed: false, score: 0, reasons: resume.reasons, triesLeft: Math.max(0, 3 - resume.tries) } : null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [themes, setThemes] = useState<Question[]>([]);
  const [saveError, setSaveError] = useState("");
  const [enforced, setEnforced] = useState(checks.id_card);
  const [cut, setCut] = useState<{ retry: boolean; talked: number } | null>(null);
  const last = useRef<CallResult | null>(null);

  const call = useLiveCall({
    minutes,
    questions: themes,
    token: async (handle) => {
      const r = await fetch("/api/interview/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attempt, handle }) });
      const t = await r.json();
      if (!r.ok) throw new Error(t.error ?? "The interviewer couldn't connect.");
      if (Array.isArray(t.questions)) setThemes(t.questions);
      return t;
    },
    onPart: async (blob, n, type) => {
      const db = createClient();
      const path = `${caseId}/${attempt}/part-${String(n).padStart(4, "0")}.${type.includes("mp4") ? "mp4" : "webm"}`;
      for (let i = 0; i < 3; i++) {
        const { error: failed } = await db.storage.from("interviews").upload(path, blob, { contentType: type, upsert: false });
        if (!failed || /exists|duplicate/i.test(failed.message)) return;
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
      throw new Error("part not kept");
    },
    onDone: (result) => { last.current = result; return save(result); },
    // Same person throughout: a still now and then, checked on the server; the student isn't interrupted.
    ...(checks.same_person ? { frameEvery: 300, onFrame: (jpeg: Blob, at: number) => {
      const form = new FormData();
      form.set("attempt", attempt ?? ""); form.set("at", String(at)); form.set("frame", jpeg, "frame.jpg");
      void fetch("/api/interview/face-check", { method: "POST", body: form }).catch(() => {});
    } } : {}),
  });

  async function save(r: CallResult) {
    setStep("saving"); setSaveError("");
    const res = await fetch("/api/interview/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attempt, interrupted: r.interrupted, lines: r.lines, talked: r.talked, usage: r.usage, progress: r.progress, activity: r.activity, videoType: r.recording?.type ?? "", videoParts: r.parts, videoBytes: r.recording?.blob.size ?? 0 }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setSaveError(j.error ?? "Your interview couldn't be saved. Stay on this page and try again."); return; }
    if (j.interrupted) { setCut({ retry: !!j.retry, talked: r.talked }); setStep("cut"); router.refresh(); return; }
    setStep("done");
    router.refresh();
  }

  async function start() {
    setError(""); setStep("starting");
    const r = await beginInterview(caseId);
    if (!r.attempt) { setError(r.error ?? "Your interview can't start right now."); setStep("intro"); return; }
    setAttempt(r.attempt);
    setCut(null);
    // After an early cut-off the ID check carries over; with no photos to take, straight on.
    if (r.ready) { setEnforced(true); setStep("passed"); }
    else if (photos) setStep("id"); else await sendId(null, null, r.attempt);
  }

  async function sendId(face: Blob | null, card: Blob | null, id = attempt) {
    if (!id) return;
    setError(""); setStep("checking");
    const form = new FormData();
    form.set("attempt", id);
    if (face) form.set("face", face, "face.jpg");
    if (card) form.set("card", card, "card.jpg");
    const r = await fetch("/api/interview/id-check", { method: "POST", body: form }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setError(j.error ?? "The ID check didn't work. Try again."); setStep(photos ? "id" : "intro"); return; }
    setCheck(j as Check);
    setEnforced((j as { enforced?: boolean }).enforced !== false);
    setStep((j as Check).passed ? "passed" : "failed");
  }

  async function explain() {
    if (!attempt || !note.trim()) return;
    setError("");
    const r = await explainId(attempt, note);
    if (r.error) { setError(r.error); return; }
    setStep("explained");
  }

  if (step === "done") return (
    <section className="card space-y-3 p-5 sm:p-6" aria-live="polite">
      <p className="flex items-center gap-2 text-[18px] font-semibold"><CheckCircleFilled className="size-5 text-success" />Thank you. Your interview is done.</p>
      <p className="text-[15px] leading-[23px] text-label-2">Your assessors will watch it and write their report. Your advisor will let you know what happens next. You don&rsquo;t need to do anything else for now.</p>
    </section>
  );
  if (step === "saving") return (
    <section className="card space-y-3 p-5 sm:p-6" aria-live="polite">
      {saveError ? <><p role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle px-4 py-3 text-[14.5px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{saveError}</p><Button onClick={() => last.current && save(last.current)}>Try again</Button></> : <p className="flex items-center gap-2 text-[15px]"><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />Saving your interview. Please keep this page open.</p>}
    </section>
  );
  if (step === "cut" && cut) return (
    <section className="card space-y-3 p-5 sm:p-6" aria-live="polite">
      <p className="flex items-center gap-2 text-[18px] font-semibold"><AlertFilled className="size-5 text-warning" />The connection dropped</p>
      {cut.retry ? (
        <>
          <p className="text-[15px] leading-[23px] text-label-2">It happened early, so it doesn&rsquo;t count as your interview. You can start again now: you won&rsquo;t need to show your ID again.</p>
          {error ? <p role="alert" className="text-[14.5px] text-danger">{error}</p> : null}
          <Button size="lg" onClick={start}>Start again</Button>
        </>
      ) : <p className="text-[15px] leading-[23px] text-label-2">Your interview was cut off after {Math.max(1, Math.round(cut.talked / 60))} minutes. What was recorded is kept. Your advisor has been told and will open it again for you; you&rsquo;ll see a new task here.</p>}
    </section>
  );
  if (step === "explained") return (
    <section className="card space-y-2 p-5 sm:p-6">
      <p className="text-[17px] font-semibold">Your advisor has your note</p>
      <p className="text-[15px] leading-[23px] text-label-2">They&rsquo;ll read it and open your interview again. You&rsquo;ll see a new task here when it&rsquo;s ready.</p>
    </section>
  );

  return (
    <div className="space-y-6">
      {error ? <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle px-4 py-3 text-[14.5px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{error}</p> : null}

      {step === "intro" || step === "starting" ? (
        <section className="card space-y-5 p-5 sm:p-6">
          <div>
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">Before you start</h2>
            <p className="mt-1 text-[14.5px] leading-[21px] text-label-2">It takes about {minutes + 5} minutes in all. You can only take it once, so start when you&rsquo;re ready.</p>
          </div>
          <ul className="space-y-3">
            {[
              [<IdCardFilled key="i" className="size-5 text-accent-text" />, "Your physical photo ID, in your hand", "A driver's licence, passport, BC Services Card or other government photo ID. A digital ID on your phone or a photocopy won't be accepted."],
              [<Camera key="c" className="size-5 text-accent-text" />, "A camera and microphone", "On a computer is best. Headphones give the clearest sound."],
              [<ShieldCheck key="s" className="size-5 text-accent-text" />, "A quiet room, on your own", "No notes, other screens or other people. Your camera, voice and activity on the page are recorded."],
            ].map(([icon, title, text], i) => <li key={i} className="flex gap-3"><span className="mt-0.5 shrink-0">{icon}</span><span><span className="block text-[15px] font-medium">{title}</span><span className="block text-[14px] leading-[20px] text-label-2">{text}</span></span></li>)}
          </ul>
          <p className="text-[13.5px] leading-[19px] text-label-2">First, a photo of your face and of your ID. AI checks that the person on camera matches the photo ID. It reads only your name, date of birth, the kind of ID and the last four characters of its number. The ID photo isn&rsquo;t kept.{checks.same_person ? " Your face photo is kept until the interview ends, to check it's you throughout, then deleted." : ""}</p>
          <Button size="lg" onClick={start} disabled={!windowOpen || step === "starting"}>{step === "starting" ? "Starting…" : "Start my interview"}</Button>
          {!windowOpen ? <p className="text-[14px] text-label-2">It isn&rsquo;t open right now{closes ? ` (it closed ${closes})` : ""}. Message your advisor to open it again.</p> : null}
        </section>
      ) : null}

      {(step === "id" || step === "checking") && photos ? <IdCapture onDone={sendId} busy={step === "checking"} needCard /> : null}
      {step === "checking" && !photos ? <section className="card p-5 sm:p-6"><p className="flex items-center gap-2 text-[15px]"><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />Getting your interview ready…</p></section> : null}

      {step === "failed" && check ? (
        <section className="card space-y-4 p-5 sm:p-6" aria-live="polite">
          <div>
            <h2 className="flex items-center gap-2 text-[18px] font-semibold"><AlertFilled className="size-5 text-warning" />Please wait: we couldn&rsquo;t confirm your identity</h2>
            <p className="mt-1 text-[14.5px] leading-[21px] text-label-2">Your interview hasn&rsquo;t started, and nothing is lost. Here&rsquo;s why:</p>
          </div>
          <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-[22px]">{(check.reasons.length ? check.reasons : ["The photos weren't clear enough to compare."]).map((r, i) => <li key={i}>{r}</li>)}</ul>
          {check.triesLeft > 0 ? <Button onClick={() => { setError(""); setStep("id"); }}><RotateCcw className="size-4" />Retake the photos ({check.triesLeft} {check.triesLeft === 1 ? "try" : "tries"} left)</Button> : null}
          <div className="space-y-2 border-t border-separator pt-4">
            <label htmlFor="explain" className="block text-[15px] font-medium">Something we should know?</label>
            <p className="text-[13.5px] text-label-2">Tell your advisor what happened. They&rsquo;ll read it and reschedule your interview.</p>
            <textarea id="explain" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-md bg-surface px-3 py-2 text-[15px] shadow-[inset_0_0_0_1px_var(--separator-strong)] focus:shadow-[inset_0_0_0_2px_var(--accent)] focus:outline-none" placeholder="For example: my name changed after marriage, or my card is worn" />
            <Button variant={check.triesLeft > 0 ? "neutral" : "primary"} onClick={explain} disabled={!note.trim()}>Send and ask to reschedule</Button>
          </div>
        </section>
      ) : null}

      {step === "passed" ? (
        <section className="card space-y-4 p-5 sm:p-6">
          <p className="flex items-center gap-2 text-[18px] font-semibold"><CheckCircleFilled className="size-5 text-success" />{enforced ? "Identity confirmed" : "Thank you: your photos are taken"}</p>
          <p className="text-[15px] leading-[23px] text-label-2">You can put your ID away. Next: a short briefing, then the interview opens full screen. The AI interviewer asks the questions your assessors chose, one at a time. It lasts {minutes} minutes.</p>
          <Button size="lg" onClick={() => void call.begin()}>Go to the briefing</Button>
        </section>
      ) : null}

      <CallOverlay call={call} minutes={minutes} briefing={{ badge: "AI interviewer", title: "Your Discussion of Learning", intro: <>An <strong className="text-white">AI interviewer</strong> asks the questions your two assessors chose about your portfolio. They&rsquo;ll watch the recording afterwards. There are no trick questions.</>, recorded: "Your camera, both voices and your activity on this page are recorded for your assessors." }} />
    </div>
  );
}

/** Two photos on the camera: the face, then the front of the physical ID card. Nothing is stored here. */
function IdCapture({ onDone, busy, needCard }: { onDone: (face: Blob, card: Blob | null) => void; busy: boolean; needCard: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState("");
  const [shots, setShots] = useState<{ face?: { blob: Blob; url: string }; card?: { blob: Blob; url: string } }>({});
  const which: "face" | "card" | "review" = !shots.face ? "face" : needCard && !shots.card ? "card" : "review";

  useEffect(() => {
    let s: MediaStream | null = null, gone = false;
    navigator.mediaDevices?.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" }, audio: false })
      .then((m) => { if (gone) m.getTracks().forEach((t) => t.stop()); else { s = m; setStream(m); } })
      .catch((e) => setCamError(e instanceof DOMException && e.name === "NotAllowedError" ? "The camera is blocked. Allow it for this site, then reload the page." : "No camera was found. You need one for the interview."));
    return () => { gone = true; s?.getTracks().forEach((t) => t.stop()); };
  }, []);
  useEffect(() => { if (video.current && stream) { video.current.srcObject = stream; void video.current.play().catch(() => {}); } }, [stream, which]);
  useEffect(() => () => { if (shots.face) URL.revokeObjectURL(shots.face.url); if (shots.card) URL.revokeObjectURL(shots.card.url); }, [shots]);

  function take() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    canvas.toBlob((b) => { if (b) setShots((s) => ({ ...s, [which]: { blob: b, url: URL.createObjectURL(b) } })); }, "image/jpeg", 0.92);
  }

  if (camError) return <section className="card p-5 sm:p-6"><p role="alert" className="flex items-start gap-2 text-[15px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{camError}</p></section>;
  return (
    <section className="card space-y-4 p-5 sm:p-6" aria-label="ID check">
      <div className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium">
        {(needCard ? [["face", "1. Your face"], ["card", "2. Your ID card"], ["review", "3. Check"]] : [["face", "1. Your face"], ["review", "2. Check"]]).map(([k, label]) => <span key={k} className={cn("rounded-full px-3 py-1", which === k ? "bg-accent text-on-accent" : "bg-fill-1 text-label-2")}>{label}</span>)}
      </div>
      {which !== "review" ? (
        <>
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">{which === "face" ? "Look at the camera" : "Hold up the front of your physical ID"}</h2>
          <p className="text-[14.5px] leading-[21px] text-label-2">{which === "face" ? "Your face in the oval, in good light, without a hat or sunglasses." : "Hold the card itself (not a phone or a copy) close to the camera so it fills the frame, flat and still, with no glare on the photo or the name."}</p>
          <div className="relative mx-auto aspect-video w-full max-w-2xl overflow-hidden rounded-[18px] bg-[#0e0e10]">
            <video ref={video} muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />
            <div aria-hidden className={cn("pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-[3px] border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]", which === "face" ? "h-[78%] w-[36%] rounded-[50%]" : "aspect-[1.586] w-[70%] rounded-[14px]")} />
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[13px] font-medium text-white">{which === "face" ? <><ScanFace className="size-4" />Face</> : <><CreditCard className="size-4" />ID card, front</>}</span>
          </div>
          <Button size="lg" onClick={take} disabled={!stream}><Camera className="size-5" />Take the photo</Button>
        </>
      ) : (
        <>
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">{needCard ? "Are both clear?" : "Is it clear?"}</h2>
          <p className="text-[14.5px] text-label-2">{needCard ? "Your face should be easy to see, and the photo and name on the card readable." : "Your face should be easy to see."}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(needCard ? (["face", "card"] as const) : (["face"] as const)).map((k) => (
              <figure key={k} className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local photo the student just took */}
                <img src={shots[k]!.url} alt={k === "face" ? "Your face photo" : "Your ID card photo"} className="aspect-video w-full rounded-[14px] bg-black object-cover" />
                <Button size="sm" variant="plain" onClick={() => setShots((s) => ({ ...s, [k]: undefined }))} disabled={busy}><RotateCcw className="size-4" />Retake</Button>
              </figure>
            ))}
          </div>
          <Button size="lg" onClick={() => onDone(shots.face!.blob, shots.card?.blob ?? null)} disabled={busy}>{busy ? <><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />{needCard ? "Checking… about 10 seconds" : "Saving…"}</> : <><Check className="size-5" />{needCard ? "Check my ID" : "Use this photo"}</>}</Button>
        </>
      )}
    </section>
  );
}
