"use client";

import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { Download, FileText, Mic, PhoneOff, RotateCcw, Upload, Video } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertFilled, AiSparkle } from "@/components/ui/filled-icons";
import { cn } from "@/lib/cn";

type Question = { theme: string; question: string; follow_up: string };
type Plan = { id: string; summary: string; opener: string; questions: Question[]; sent: string; masked: number; ms: number };
type Line = { who: "ai" | "you"; text: string; at: number; end?: number };
type Grade = { grade: string; summary: string; themes: { theme: string; rating: string; comment: string }[]; strengths: string[]; gaps: string[]; next_time: string[]; delivery?: { confidence: string; notes: string[] }; integrity?: { flag: string; signs: { at: string; what: string }[] }; watched?: boolean; ms: number };
type Recording = { blob: Blob; url: string; type: string };
type Phase = "start" | "reading" | "ready" | "connecting" | "live" | "closing" | "done";

// The microphone, resampled to 16 kHz 16-bit PCM in an audio worklet, sent in 40 ms chunks.
const WORKLET = `
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.buf = new Int16Array(640); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    while (this.pos < ch.length) {
      const i = Math.floor(this.pos), f = this.pos - i, a = ch[i], b = i + 1 < ch.length ? ch[i + 1] : a;
      const s = Math.max(-1, Math.min(1, a + (b - a) * f));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === this.buf.length) { const out = this.buf.slice(); this.port.postMessage(out.buffer, [out.buffer]); this.n = 0; }
      this.pos += this.step;
    }
    this.pos -= ch.length;
    return true;
  }
}
registerProcessor("plar-mic", Mic);`;

const toBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const clock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

export function InterviewLab({ voices, ready, model }: { voices: { id: string; label: string }[]; ready: boolean; model: string }) {
  const [phase, setPhase] = useState<Phase>("start");
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [voice, setVoice] = useState(voices[0]?.id ?? "");
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [left, setLeft] = useState(120);
  const [talked, setTalked] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [grading, setGrading] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [camera, setCamera] = useState(true);
  const selfView = useRef<HTMLVideoElement>(null);
  const live = useRef<{ session?: Session; mic?: MediaStream; inCtx?: AudioContext; outCtx?: AudioContext; node?: AudioWorkletNode; sources: AudioBufferSourceNode[]; next: number; timer?: number; raf?: number; start: number; talk: number; hard: number; warned: boolean; micOff: boolean; ended: boolean; kicked: boolean; closed: boolean; recDest?: MediaStreamAudioDestinationNode; rec?: MediaRecorder; chunks: Blob[] }>({ chunks: [],  sources: [], next: 0, start: 0, talk: 120, hard: 150, warned: false, micOff: false, ended: false, kicked: false, closed: false });
  const transcript = useRef<HTMLDivElement>(null);

  useEffect(() => () => stop(), []); // stop on leaving the page
  useEffect(() => { transcript.current?.scrollTo({ top: transcript.current.scrollHeight }); }, [lines]);

  async function read(sample: boolean) {
    setError(""); setPhase("reading");
    const form = new FormData();
    if (sample) form.set("sample", "1");
    else if (file) form.set("file", file);
    form.set("name", name);
    const r = await fetch("/api/interview-lab/prepare", { method: "POST", body: form }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setError(j.error ?? "That didn't work. Try again."); setPhase("start"); return; }
    setPlan(j as Plan); setPhase("ready");
  }

  const say = (who: Line["who"], raw: string) => { const text = raw.replace(/<[^>]*>/g, ""); if (!text.trim()) return; const split = who === "ai" && take(); setLines((l) => (l.at(-1)?.who === who && !split ? [...l.slice(0, -1), { ...l.at(-1)!, text: l.at(-1)!.text + text }] : [...l, { who, text: text.trimStart(), at: elapsed() }])); };
  const elapsed = () => (live.current.start ? Math.round((performance.now() - live.current.start) / 100) / 10 : 0);

  function play(b64: string) {
    const L = live.current, ctx = L.outCtx;
    if (!ctx) return;
    const raw = atob(b64), pcm = new Int16Array(raw.length >> 1);
    for (let i = 0; i < pcm.length; i++) pcm[i] = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    const buf = ctx.createBuffer(1, pcm.length, 24000), ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.connect(ctx.destination);
    if (L.recDest) src.connect(L.recDest);
    L.next = Math.max(L.next, ctx.currentTime + 0.02);
    src.start(L.next); L.next += buf.duration;
    L.sources.push(src);
    src.onended = () => { L.sources = L.sources.filter((s) => s !== src); };
  }
  function silence() { const L = live.current; for (const s of L.sources) try { s.stop(); } catch {} L.sources = []; L.next = 0; }

  // Each of the interviewer's turns starts a new caption, even with no answer in between.
  const turnEnded = useRef(false);
  const take = () => { const t = turnEnded.current; turnEnded.current = false; return t; };

  /** The interviewer opens once the session is connected and set up (the two can arrive in either order). */
  function kick() {
    const L = live.current;
    if (!L.session || !L.start || L.kicked) return;
    L.kicked = true;
    L.session.sendRealtimeInput({ text: "(The person has joined and can hear you. Begin.)" });
  }

  function onMessage(m: LiveServerMessage) {
    const L = live.current, c = m.serverContent;
    if (m.setupComplete) {
      L.start = performance.now();
      setPhase("live");
      if (L.rec?.state === "inactive") L.rec.start(1000);
      kick();
    }
    if (c?.interrupted) silence();
    for (const p of c?.modelTurn?.parts ?? []) if (p.inlineData?.data) play(p.inlineData.data);
    if (c?.outputTranscription?.text) say("ai", c.outputTranscription.text);
    if (c?.inputTranscription?.text) say("you", c.inputTranscription.text);
    // After the person's time is up, the session ends once the closing words have played.
    if (c?.turnComplete) {
      turnEnded.current = true;
      if (L.warned) L.closed = true;
      // When the interviewer finished speaking (the audio may still be playing), to measure the pause before the answer.
      const end = elapsed() + Math.max(0, L.next - (L.outCtx?.currentTime ?? 0));
      setLines((l) => (l.at(-1)?.who === "ai" ? [...l.slice(0, -1), { ...l.at(-1)!, end }] : l));
    }
    if (c?.turnComplete && L.micOff) window.setTimeout(() => finish(), Math.max(0, (L.next - (L.outCtx?.currentTime ?? 0)) * 1000) + 400);
    if (m.goAway) finish();
  }

  async function begin() {
    if (!plan) return;
    setError(""); setLines([]); setGrade(null); if (recording) URL.revokeObjectURL(recording.url); setRecording(null); setPhase("connecting");
    const L = live.current;
    Object.assign(L, { sources: [], chunks: [], next: 0, start: 0, warned: false, micOff: false, ended: false, kicked: false, closed: false });
    try {
      // Ask for the camera and microphone first, so a refusal doesn't use up a token. No camera: audio only.
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      const media = await navigator.mediaDevices.getUserMedia({ audio, video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 }, facingMode: "user" } })
        .catch((e) => (e instanceof DOMException && e.name === "NotAllowedError" ? Promise.reject(e) : navigator.mediaDevices.getUserMedia({ audio })));
      L.mic = media;
      setCamera(media.getVideoTracks().length > 0);
      L.outCtx = new AudioContext({ sampleRate: 24000 });
      // The recording: the camera, the person's voice and the interviewer's voice.
      L.recDest = L.outCtx.createMediaStreamDestination();
      try { L.outCtx.createMediaStreamSource(new MediaStream(media.getAudioTracks())).connect(L.recDest); } catch { /* some browsers can't mix rates: the recording keeps the interviewer only */ }
      const kind = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      L.rec = new MediaRecorder(new MediaStream([...media.getVideoTracks(), ...L.recDest.stream.getAudioTracks()]), { ...(kind ? { mimeType: kind } : {}), videoBitsPerSecond: 500_000, audioBitsPerSecond: 64_000 });
      L.rec.ondataavailable = (e) => { if (e.data.size) L.chunks.push(e.data); };
      L.inCtx = new AudioContext();
      await L.inCtx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })));
      const r = await fetch("/api/interview-lab/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: plan.id, voice }) });
      const t = await r.json();
      if (!r.ok) throw new Error(t.error ?? "No session.");
      L.talk = t.talkSeconds; L.hard = t.sessionSeconds;
      const ai = new GoogleGenAI({ apiKey: t.token, httpOptions: { apiVersion: "v1alpha" } });
      L.session = await ai.live.connect({
        model: t.model,
        config: { responseModalities: [Modality.AUDIO] },
        callbacks: { onmessage: onMessage, onerror: () => { setError("The connection dropped."); finish(); }, onclose: () => finish() },
      });
      kick();
      const src = L.inCtx.createMediaStreamSource(media);
      L.node = new AudioWorkletNode(L.inCtx, "plar-mic");
      let peak = 0;
      L.node.port.onmessage = (e) => {
        const chunk = new Int16Array(e.data as ArrayBuffer);
        for (let i = 0; i < chunk.length; i += 8) peak = Math.max(peak, Math.abs(chunk[i]) / 0x8000);
        if (!L.micOff && L.start) L.session?.sendRealtimeInput({ audio: { data: toBase64(e.data as ArrayBuffer), mimeType: "audio/pcm;rate=16000" } });
      };
      src.connect(L.node);
      L.timer = window.setInterval(() => {
        if (!L.start) return;
        const used = (performance.now() - L.start) / 1000;
        setLeft(L.talk - used); setTalked(used);
        if (!L.warned && used >= L.talk - 20) { L.warned = true; L.session?.sendRealtimeInput({ text: "[About 20 seconds left. Let them finish this thought, then thank them warmly and close in one or two sentences.]" }); }
        if (!L.micOff && used >= L.talk) {
          L.micOff = true;
          L.session?.sendRealtimeInput({ audioStreamEnd: true });
          setPhase("closing");
          // Already said goodbye after the warning: end once it has finished playing. Otherwise ask for one sentence.
          if (L.closed) window.setTimeout(() => finish(), Math.max(0, (L.next - (L.outCtx?.currentTime ?? 0)) * 1000) + 400);
          else L.session?.sendRealtimeInput({ text: "[Time is up. Thank them and say goodbye in one sentence.]" });
        }
        if (used >= L.hard) finish();
      }, 250);
      const tick = () => {
        const out = L.outCtx;
        setSpeaking(!!out && L.next > out.currentTime + 0.05);
        setLevel((v) => Math.max(peak, v * 0.85)); peak = 0;
        L.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      stop();
      setPhase("ready");
      setError(e instanceof DOMException && e.name === "NotAllowedError" ? "The camera or microphone is blocked. Allow them for this site and try again." : e instanceof Error ? e.message : "That didn't work.");
    }
  }

  // Shows the camera in the student's tile once the call screen is there.
  useEffect(() => {
    const v = selfView.current, m = live.current.mic;
    if (v && m && (phase === "live" || phase === "closing")) { v.srcObject = new MediaStream(m.getVideoTracks()); v.play().catch(() => {}); }
  }, [phase]);

  /** Ends the recording and keeps it, before the tracks stop. */
  function endRecording(): Promise<void> {
    const L = live.current, rec = L.rec;
    if (!rec || rec.state === "inactive") return Promise.resolve();
    return new Promise((done) => {
      rec.onstop = () => {
        const type = (rec.mimeType || "video/webm").split(";")[0];
        if (L.chunks.length) { const blob = new Blob(L.chunks, { type }); setRecording({ blob, type, url: URL.createObjectURL(blob) }); }
        done();
      };
      rec.stop();
      window.setTimeout(done, 1500);
    });
  }

  function stop() {
    const L = live.current;
    window.clearInterval(L.timer); if (L.raf) cancelAnimationFrame(L.raf);
    if (L.rec?.state === "recording") try { L.rec.stop(); } catch {}
    try { L.session?.close(); } catch {}
    L.mic?.getTracks().forEach((t) => t.stop());
    L.node?.disconnect();
    L.inCtx?.close().catch(() => {}); L.outCtx?.close().catch(() => {});
    Object.assign(L, { session: undefined, mic: undefined, inCtx: undefined, outCtx: undefined, node: undefined, recDest: undefined, rec: undefined, sources: [], start: 0 });
    setSpeaking(false); setLevel(0);
  }
  async function finish() {
    const L = live.current;
    if (L.ended) return;
    L.ended = true;
    window.clearInterval(L.timer);
    try { L.session?.close(); } catch {}
    await endRecording();
    stop();
    setPhase("done");
  }

  async function gradeIt() {
    if (!plan) return;
    setError(""); setGrading(true);
    const form = new FormData();
    form.set("id", plan.id);
    form.set("lines", JSON.stringify(lines));
    if (recording) form.set("video", recording.blob, `interview.${recording.type.includes("mp4") ? "mp4" : "webm"}`);
    const r = await fetch("/api/interview-lab/grade", { method: "POST", body: form }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setGrading(false);
    if (!r?.ok) { setError(j.error ?? "Grading didn't work. Try again."); return; }
    setGrade(j as Grade);
  }

  const download = () => {
    const talk = lines.map((l) => `[${clock(l.at)}] ${l.who === "ai" ? "Interviewer" : "Student"}: ${l.text.trim()}`).join("\n\n");
    const list = (title: string, items: string[]) => (items.length ? `\n${title}\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
    const feedback = grade
      ? `\n\n----\nFEEDBACK (practice, not a PLAR assessment)\n\nGrade: ${grade.grade}\n${grade.summary}\n\nBy question\n${grade.themes.map((t) => `- ${t.theme}: ${t.rating}. ${t.comment}`).join("\n")}\n${list("Strengths", grade.strengths)}${list("Gaps", grade.gaps)}${list("Next time", grade.next_time)}${grade.delivery ? `\nDelivery: ${grade.delivery.confidence}\n${grade.delivery.notes.map((x) => `- ${x}`).join("\n")}\n` : ""}${grade.integrity ? `\nIntegrity: ${grade.integrity.flag} (for a person to check)\n${grade.integrity.signs.map((x) => `- ${x.at} ${x.what}`).join("\n")}\n` : ""}`
      : "";
    const head = `Interview lab transcript\n${new Date().toLocaleString("en-CA")} · ${clock(Math.min(talked, 999))} · ${model}\n\n`;
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([head + talk + feedback], { type: "text/plain" })), download: grade ? "interview-lab-transcript-and-feedback.txt" : "interview-lab-transcript.txt" });
    a.click();
  };

  if (!ready) return <p className="flex items-start gap-2 rounded-md bg-warning-subtle px-4 py-3 text-[14.5px] text-warning"><AlertFilled className="mt-0.5 size-4 shrink-0" />There&rsquo;s no Gemini key on this server yet, so the lab is off.</p>;

  return (
    <div className="space-y-6">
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

      {plan && (phase === "ready" || phase === "connecting") ? (
        <section className="card space-y-4 p-5 sm:p-6">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em]">2. The conversation</h2>
          <p className="text-[14.5px] leading-[21px] text-label-2">Two minutes, on camera, like an online meeting. The interviewer starts, and each question shows on screen. The call is recorded in this browser, so the grader can watch it. Headphones give the best sound; you can talk over the interviewer to interrupt.</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-[14px] font-medium">Voice</span>
              <select value={voice} onChange={(e) => setVoice(e.target.value)} className="mt-1.5 block h-11 rounded-md bg-surface px-3 text-[15px] shadow-[inset_0_0_0_1px_var(--separator-strong)]">{voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
            </label>
            <Button size="lg" onClick={begin} disabled={phase === "connecting"}><Mic className="size-5" />{phase === "connecting" ? "Connecting…" : "Start the two minutes"}</Button>
            <Button variant="plain" onClick={() => { setPlan(null); setFile(null); setPhase("start"); }}>Another resume</Button>
          </div>
        </section>
      ) : null}

      {phase === "live" || phase === "closing" ? (
        <section aria-label="Interview call" className="overflow-hidden rounded-[22px] bg-[#141416] text-white shadow-[var(--elev-2)]">
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] sm:px-5">
            <span className="flex min-w-0 items-center gap-2 font-medium"><span className="size-2 shrink-0 animate-pulse rounded-full bg-[#ff453a]" />Recording<span className="truncate text-white/55">· Discussion of Learning practice</span></span>
            <span className={cn("font-mono text-[15px] tabular-nums", left <= 20 ? "text-[#ff9f4a]" : "text-white/85")}>{phase === "closing" ? "Wrapping up" : `${clock(left)} left`}</span>
          </div>
          <div className="grid gap-2 px-2 sm:grid-cols-2 sm:px-3">
            <Tile label="Interviewer" hint={`AI · ${voices.find((v) => v.id === voice)?.id ?? ""}`} active={speaking}>
              <div className="relative flex size-28 items-center justify-center sm:size-32">
                <span className="absolute inset-0 rounded-full bg-[#c2550a]/25 transition-transform duration-150" style={{ transform: `scale(${speaking ? 1.12 : 0.9})` }} />
                <span className={cn("absolute inset-3 rounded-full bg-[#c2550a]/35", speaking && "animate-ping [animation-duration:1.6s]")} />
                <span className="relative flex size-20 items-center justify-center rounded-full bg-[#c2550a] shadow-[0_8px_30px_rgba(194,85,10,0.45)] sm:size-24"><AiSparkle className="size-9 text-white sm:size-10" /></span>
              </div>
            </Tile>
            <Tile label="You" hint="Student" active={!speaking && level > 0.06}>
              {camera ? <video ref={selfView} muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" /> : <span className="flex size-20 items-center justify-center rounded-full bg-white/10 text-[28px] font-semibold">S</span>}
              <span className="absolute bottom-3 right-3 flex h-7 items-end gap-[3px] rounded-full bg-black/45 px-2 py-1.5" aria-hidden>{[0.5, 1, 0.7].map((k, i) => <span key={i} className="w-[3px] rounded-full bg-white transition-[height] duration-100" style={{ height: `${Math.max(3, Math.min(16, level * 60 * k))}px` }} />)}</span>
            </Tile>
          </div>
          <div className="px-4 pb-1 pt-4 sm:px-6" aria-live="polite">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#ff9f4a]">The interviewer asks</p>
            <p className="mt-1 min-h-[52px] text-[18px] leading-[26px] text-white sm:text-[20px] sm:leading-[29px]">{lines.filter((l) => l.who === "ai").at(-1)?.text ?? "Joining…"}</p>
          </div>
          <div className="flex items-center justify-center gap-3 px-4 pb-5 pt-3">
            <span className="flex size-12 items-center justify-center rounded-full bg-white/10" title="Microphone on"><Mic className="size-5" /></span>
            {camera ? <span className="flex size-12 items-center justify-center rounded-full bg-white/10" title="Camera on"><Video className="size-5" /></span> : null}
            <button type="button" onClick={finish} className="flex h-12 items-center gap-2 rounded-full bg-[#e5372b] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#c92d22] active:scale-[0.97]"><PhoneOff className="size-5" />End now</button>
          </div>
        </section>
      ) : null}

      {phase === "done" ? (
        <section className="card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">Finished · {clock(Math.min(talked, 999))} talked</h2>
            {recording ? <span className="text-[13px] text-label-2">Recording {(recording.blob.size / 1e6).toFixed(1)} MB, kept in this browser only</span> : null}
          </div>
          {recording ? <video src={recording.url} controls playsInline className="aspect-video w-full rounded-lg bg-black" /> : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={gradeIt} disabled={!lines.some((l) => l.who === "you") || grading || !!grade}><AiSparkle className="size-4" />{grading ? (recording ? "Watching and grading…" : "Grading…") : grade ? "Graded" : "Grade the interview"}</Button>
            <Button variant="bordered" onClick={download} disabled={!lines.length}><Download className="size-4" />{grade ? "Transcript and feedback" : "Transcript"}</Button>
            {recording ? <a href={recording.url} download={`interview-lab.${recording.type.includes("mp4") ? "mp4" : "webm"}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-surface px-5 text-[15px] font-semibold text-label shadow-[inset_0_0_0_1px_var(--separator-strong)] hover:bg-surface-2"><Video className="size-4" />Video</a> : null}
            <Button variant="plain" onClick={() => setPhase("ready")}><RotateCcw className="size-4" />Talk again</Button>
            <Button variant="plain" onClick={() => { setPlan(null); setFile(null); setLines([]); setGrade(null); setPhase("start"); }}>Another resume</Button>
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
  );
}

function Tile({ label, hint, active, children }: { label: string; hint: string; active: boolean; children: ReactNode }) {
  return (
    <div className={cn("relative flex aspect-video items-center justify-center overflow-hidden rounded-[16px] bg-[#232326] transition-shadow duration-200", active ? "shadow-[inset_0_0_0_3px_#ff9f4a]" : "shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]")}>
      {children}
      <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[12.5px] font-medium">{label}<span className="text-white/60"> · {hint}</span></span>
    </div>
  );
}

const tone: Record<string, string> = { Confident: "bg-success-subtle text-success", "Mostly confident": "bg-info-subtle text-info", Hesitant: "bg-warning-subtle text-warning", "Can't tell": "bg-fill-1 text-label-2", "None seen": "bg-success-subtle text-success", "Worth a look": "bg-warning-subtle text-warning", "Strong signs": "bg-danger-subtle text-danger", Strong: "bg-success-subtle text-success", Adequate: "bg-info-subtle text-info", Thin: "bg-warning-subtle text-warning", "Not reached": "bg-fill-1 text-label-2", "Too short to judge": "bg-fill-1 text-label-2" };
const Pill = ({ v }: { v: string }) => <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12.5px] font-semibold", tone[v] ?? "bg-fill-1 text-label")}>{v}</span>;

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
          {grade.integrity ? (
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">Integrity <Pill v={grade.integrity.flag} /> <span className="font-normal text-label-2">for a person to check</span></h3>
              {grade.integrity.signs.length ? <ul className="mt-1.5 space-y-1 text-[14.5px] leading-[21px]">{grade.integrity.signs.map((x, i) => <li key={i} className="flex gap-2"><span className="shrink-0 font-mono text-[13px] text-label-2">{x.at}</span>{x.what}</li>)}</ul> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
