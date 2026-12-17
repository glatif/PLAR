"use client";

import { FunctionResponseScheduling, GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { addUsage, emptyUsage, usageCost, type Progress, type Usage } from "@/lib/interview-lab/usage";
import { SIGNALS, type SignalKey } from "@/lib/interview-lab/signals";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Download, FileText, Headphones, Maximize, Mic, PhoneOff, RotateCcw, ShieldCheck, Trash2, Upload, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { AlertFilled, AiSparkle } from "@/components/ui/filled-icons";
import { cn } from "@/lib/cn";

type Question = { theme: string; question: string; follow_up: string };
type Plan = { id: string; summary: string; opener: string; questions: Question[]; sent: string; masked: number; ms: number };
type Line = { who: "ai" | "you"; text: string; at: number; end?: number };
type Grade = { grade: string; summary: string; themes: { theme: string; rating: string; comment: string }[]; strengths: string[]; gaps: string[]; next_time: string[]; delivery?: { confidence: string; notes: string[] }; integrity?: { flag: string; signs?: { at: string; what: string }[] }; signals?: Partial<Record<SignalKey, Signal>>; watched?: boolean; ms: number };
type Signal = { score: number; observed: boolean; reason: string; moments: { at: string; what: string }[] };
type Activity = { at: number; kind: string; detail?: string };
type Recording = { blob: Blob; url: string; type: string };
export type SavedRecord = { id: string; at: string; label: string; summary: string; questions: Question[]; voice: string; model: string; lines: Line[]; talked: number; video: string | null; videoType: string | null; videoBytes: number | null; grade: Grade | null; usage: Usage | null; progress: Progress[]; activity: Activity[]; by: string | null };
type Phase = "start" | "reading" | "ready" | "briefing" | "connecting" | "live" | "closing" | "done";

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

/** The transcript as text, with times, and the feedback when there is some. */
function transcriptText(lines: Line[], grade: Grade | null, talked: number, model: string, when: Date) {
  const talk = lines.map((l) => `[${clock(l.at)}] ${l.who === "ai" ? "Interviewer" : "Student"}: ${l.text.trim()}`).join("\n\n");
  const list = (title: string, items: string[]) => (items.length ? `\n${title}\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
  const feedback = grade
    ? `\n\n----\nFEEDBACK (practice, not a PLAR assessment)\n\nGrade: ${grade.grade}\n${grade.summary}\n\nBy question\n${grade.themes.map((t) => `- ${t.theme}: ${t.rating}. ${t.comment}`).join("\n")}\n${list("Strengths", grade.strengths)}${list("Gaps", grade.gaps)}${list("Next time", grade.next_time)}${grade.delivery ? `\nDelivery: ${grade.delivery.confidence}\n${grade.delivery.notes.map((x) => `- ${x}`).join("\n")}\n` : ""}${grade.integrity ? `\nIntegrity: ${grade.integrity.flag} (for a person to check)\n${(grade.integrity.signs ?? []).map((x) => `- ${x.at} ${x.what}`).join("\n")}${SIGNALS.map((k) => { const g = grade.signals?.[k.key]; return g ? `\n${k.label}: ${g.observed ? `${g.score}/5` : "can't tell"}. ${g.reason}${g.moments.map((m) => `\n  - ${m.at} ${m.what}`).join("")}` : ""; }).join("")}\n` : ""}`
    : "";
  return `Interview lab transcript\n${when.toLocaleString("en-CA")} · ${clock(Math.min(talked, 999))} · ${model}\n\n${talk}${feedback}`;
}
/** The whole page in full screen (the interview covers it), or back. Needs a click to enter. */
function fullScreen(on: boolean) {
  try {
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } catch {}
}
function save(name: string, blob: Blob) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** What the interviewer's notepad tool answers: where each planned question stands, newest note first. */
function standing(questions: Question[], notes: Progress[]) {
  const latest = (q: number) => notes.findLast((n) => n.q === q);
  const rows = questions.map((q, i) => {
    const n = latest(i + 1);
    const state = !n ? "not asked yet" : n.status === "answered" ? "answered" : n.status === "skipped" ? "skipped" : "in progress";
    return `${i + 1}. ${q.theme}: ${state}${n?.note ? ` (${n.note})` : ""}`;
  });
  const own = notes.filter((n) => n.q === 0).slice(-3).map((n) => `- ${n.note}`);
  const left = questions.map((_, i) => i + 1).filter((i) => !["answered", "skipped"].includes(latest(i)?.status ?? ""));
  return `Planned questions:\n${rows.join("\n")}${own.length ? `\nYour own questions so far:\n${own.join("\n")}` : ""}\n${left.length ? `Still to ask: ${left.join(", ")}.` : "All planned questions are done: follow their lead or ask new questions from what they said."}`;
}

export function InterviewLab({ voices, ready, model, records, lengths }: { voices: { id: string; label: string }[]; ready: boolean; model: string; records: SavedRecord[]; lengths: readonly number[] }) {
  const [minutes, setMinutes] = useState(lengths[0] ?? 2);
  const router = useRouter();
  const [tab, setTab] = useState<"new" | "past">("new");
  const [recordId, setRecordId] = useState<string | null>(null);
  const [saving, setSaving] = useState<"" | "saving" | "saved" | "failed">("");
  const [phase, setPhase] = useState<Phase>("start");
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [voice, setVoice] = useState(voices[0]?.id ?? "");
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [left, setLeft] = useState(120);
  const [talked, setTalked] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const nudgeTimer = useRef<number | undefined>(undefined);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [grading, setGrading] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [camera, setCamera] = useState(true);
  const live = useRef<{ session?: Session; mic?: MediaStream; inCtx?: AudioContext; outCtx?: AudioContext; node?: AudioWorkletNode; sources: AudioBufferSourceNode[]; next: number; timer?: number; raf?: number; start: number; talk: number; hard: number; warned: boolean; micOff: boolean; ended: boolean; kicked: boolean; closed: boolean; handle?: string; gen: number; reconnecting: boolean; half: boolean; recDest?: MediaStreamAudioDestinationNode; rec?: MediaRecorder; chunks: Blob[]; heard?: number; loud?: number; usage: Usage; progress: Progress[]; activity: Activity[]; unlisten?: () => void }>({ usage: emptyUsage(), progress: [], activity: [], chunks: [], gen: 0, reconnecting: false, half: false,  sources: [], next: 0, start: 0, talk: 120, hard: 150, warned: false, micOff: false, ended: false, kicked: false, closed: false });
  const transcript = useRef<HTMLDivElement>(null);
  const linesRef = useRef<Line[]>([]);
  const talkedRef = useRef(0);
  useEffect(() => { linesRef.current = lines; talkedRef.current = talked; }, [lines, talked]);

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

  const say = (who: Line["who"], raw: string) => { const text = raw.replace(/<[^>]*>/g, ""); if (!text.trim()) return; const split = who === "ai" && take(); setLines((l) => (l.at(-1)?.who === who && !split ? [...l.slice(0, -1), { ...l.at(-1)!, text: l.at(-1)!.text + text }] : [...l, { who, text: text.trimStart(), at: who === "you" && live.current.heard != null ? live.current.heard : elapsed() }])); };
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
    if (m.setupComplete && !L.start) {
      L.start = performance.now();
      setPhase("live");
      if (L.rec?.state === "inactive") L.rec.start(1000);
      kick();
    }
    // Gemini hands out a resumption handle as it goes; a new connection carries on from it.
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) L.handle = m.sessionResumptionUpdate.newHandle;
    // Gemini's own token count for each turn, kept with the interview to see what calls really cost.
    if (m.usageMetadata) addUsage(L.usage, m.usageMetadata, elapsed());
    // The interviewer's notepad: record the note, and answer with where every planned question stands.
    if (m.toolCall?.functionCalls?.length) {
      const replies = m.toolCall.functionCalls.map((f) => {
        const a = (f.args ?? {}) as { question?: number; status?: string; note?: string };
        if (f.name === "note_progress") {
          const status = (["in_progress", "answered", "skipped"] as const).find((x) => x === a.status) ?? "in_progress";
          L.progress.push({ q: Math.max(0, Math.min(20, Math.round(Number(a.question) || 0))), status, note: String(a.note ?? "").slice(0, 300), at: elapsed() });
        }
        return { id: f.id, name: f.name, response: { output: f.name === "note_progress" ? standing(plan?.questions ?? [], L.progress) : "Unknown tool." }, scheduling: FunctionResponseScheduling.SILENT };
      });
      L.session?.sendToolResponse({ functionResponses: replies });
    }
    if (c?.interrupted) silence();
    for (const p of c?.modelTurn?.parts ?? []) if (p.inlineData?.data) play(p.inlineData.data);
    if (c?.outputTranscription?.text) say("ai", c.outputTranscription.text);
    if (c?.inputTranscription?.text) say("you", c.inputTranscription.text);
    // After the person's time is up, the session ends once the closing words have played.
    if (c?.turnComplete) {
      turnEnded.current = true;
      L.heard = undefined;
      if (L.warned) L.closed = true;
      // When the interviewer finished speaking (the audio may still be playing), to measure the pause before the answer.
      const end = elapsed() + Math.max(0, L.next - (L.outCtx?.currentTime ?? 0));
      setLines((l) => (l.at(-1)?.who === "ai" ? [...l.slice(0, -1), { ...l.at(-1)!, end }] : l));
    }
    if (c?.turnComplete && L.micOff) window.setTimeout(() => finish(), Math.max(0, (L.next - (L.outCtx?.currentTime ?? 0)) * 1000) + 400);
    if (m.goAway) void reconnect();
  }

  /** Opens a Live connection (the first, or a resumed one). Old connections' events are ignored. */
  async function connect(handle?: string) {
    const L = live.current;
    const r = await fetch("/api/interview-lab/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: plan!.id, voice, minutes, handle }) });
    const t = await r.json();
    if (!r.ok) throw new Error(t.error ?? "No session.");
    L.talk = t.talkSeconds; L.hard = t.sessionSeconds;
    const gen = ++L.gen;
    const ai = new GoogleGenAI({ apiKey: t.token, httpOptions: { apiVersion: "v1alpha" } });
    L.session = await ai.live.connect({
      model: t.model,
      config: { responseModalities: [Modality.AUDIO], ...(handle ? { sessionResumption: { handle } } : {}) },
      callbacks: {
        onmessage: (m) => { if (gen === L.gen) onMessage(m); },
        onerror: () => { if (gen === L.gen) void reconnect(); },
        onclose: () => { if (gen === L.gen) void reconnect(); },
      },
    });
  }

  /** Google ends a connection after about ten minutes (or it drops): carry on with the same conversation. */
  async function reconnect() {
    const L = live.current;
    if (L.ended || L.reconnecting) return;
    const used = L.start ? (performance.now() - L.start) / 1000 : 0;
    if (!L.handle || used >= L.hard - 5) return finish();
    L.reconnecting = true;
    const old = L.session;
    L.session = undefined;
    L.gen++;
    try { old?.close(); } catch {}
    try {
      await connect(L.handle);
    } catch {
      setError("The connection dropped and couldn't be resumed.");
      L.reconnecting = false;
      return finish();
    }
    L.reconnecting = false;
  }

  async function begin() {
    if (!plan) return;
    setError(""); setAgreed(false); setLines([]); setGrade(null); setRecordId(null); setSaving(""); if (recording) URL.revokeObjectURL(recording.url); setRecording(null);
    fullScreen(true);
    setPhase("briefing");
    const L = live.current;
    Object.assign(L, { usage: emptyUsage(), progress: [], activity: [], sources: [], chunks: [], next: 0, start: 0, warned: false, micOff: false, ended: false, kicked: false, closed: false, half: false, handle: undefined, reconnecting: false });
    try {
      // Ask for the camera and microphone first, so a refusal doesn't use up a token. No camera: audio only.
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      const media = await navigator.mediaDevices.getUserMedia({ audio, video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 }, facingMode: "user" } })
        .catch((e) => (e instanceof DOMException && e.name === "NotAllowedError" ? Promise.reject(e) : navigator.mediaDevices.getUserMedia({ audio })));
      L.mic = media;
      setStream(media);
      setCamera(media.getVideoTracks().length > 0);
      L.outCtx = new AudioContext({ sampleRate: 24000 });
      // The recording: the camera, the person's voice and the interviewer's voice.
      L.recDest = L.outCtx.createMediaStreamDestination();
      try { L.outCtx.createMediaStreamSource(new MediaStream(media.getAudioTracks())).connect(L.recDest); } catch { /* some browsers can't mix rates: the recording keeps the interviewer only */ }
      const kind = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      L.rec = new MediaRecorder(new MediaStream([...media.getVideoTracks(), ...L.recDest.stream.getAudioTracks()]), { ...(kind ? { mimeType: kind } : {}), videoBitsPerSecond: minutes >= 10 ? 250_000 : 500_000, audioBitsPerSecond: 64_000 });
      L.rec.ondataavailable = (e) => { if (e.data.size) L.chunks.push(e.data); };
      L.inCtx = new AudioContext();
      await L.inCtx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })));
      const src = L.inCtx.createMediaStreamSource(media);
      L.node = new AudioWorkletNode(L.inCtx, "plar-mic");
      let peak = 0;
      L.node.port.onmessage = (e) => {
        const chunk = new Int16Array(e.data as ArrayBuffer);
        let p = 0;
        for (let i = 0; i < chunk.length; i += 8) p = Math.max(p, Math.abs(chunk[i]) / 0x8000);
        peak = Math.max(peak, p);
        // When the person starts speaking (three loud 40 ms chunks in a row, once the interviewer's
        // audio has finished, so its echo doesn't count): their words are transcribed later, so their
        // line is timed from here, and the pause before an answer is measured from the interviewer's last word to this.
        L.loud = p > 0.05 ? (L.loud ?? 0) + 1 : 0;
        if (L.loud >= 3 && L.heard == null && L.start && L.next <= (L.outCtx?.currentTime ?? 0)) L.heard = Math.max(0, elapsed() - 0.12);
        if (!L.micOff && L.start && !L.reconnecting) L.session?.sendRealtimeInput({ audio: { data: toBase64(e.data as ArrayBuffer), mimeType: "audio/pcm;rate=16000" } });
      };
      src.connect(L.node);
      const tick = () => {
        const out = L.outCtx;
        setSpeaking(!!out && L.next > out.currentTime + 0.05);
        setLevel((v) => Math.max(peak, v * 0.85)); peak = 0;
        L.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      stop();
      fullScreen(false);
      setPhase("ready");
      setError(e instanceof DOMException && e.name === "NotAllowedError" ? "The camera or microphone is blocked. Allow them for this site and try again." : e instanceof Error ? e.message : "That didn't work.");
    }
  }

  /**
   * The activity log the student agreed to: keys pressed, clicks, copy and paste, and leaving the page, the window
   * or full screen, timed from the start of the call. Only this page: the browser can't see other apps or tabs.
   */
  function watchActivity() {
    const L = live.current;
    const log = (kind: string, detail?: string) => { if (L.activity.length < 3000) L.activity.push({ at: elapsed(), kind, ...(detail ? { detail: detail.slice(0, 60) } : {}) }); };
    log("notice acknowledged", "before starting");
    // Gentle reminders. Copy or paste is never needed, so it's mentioned the first time. Typing or clicking is
    // only mentioned when it's clearly more than a stray key: KEYS presses or CLICKS clicks within WINDOW
    // seconds. At most one reminder every COOL seconds, shown for a few seconds. Each is logged for the grader.
    const KEYS = 12, CLICKS = 8, WINDOW = 30, COOL = 45;
    let lastNudge = -COOL, lastClip = -10;
    const keyTimes: number[] = [], clickTimes: number[] = [];
    const remind = (why: "clipboard" | "keys" | "clicks") => {
      const now = elapsed();
      if (now - lastNudge < COOL || L.micOff) return;
      lastNudge = now;
      log("reminder shown", why === "clipboard" ? "copy or paste" : why === "keys" ? "lots of typing" : "lots of clicking");
      setNudge(why === "clipboard" ? "There's nothing to copy or paste in this interview. Just answer out loud, in your own words."
        : why === "keys" ? "No need to type during the interview. You can leave the keyboard be and just talk it through."
        : "No need to use the mouse during the interview. Just talk it through: the interviewer is listening.");
      window.clearTimeout(nudgeTimer.current);
      nudgeTimer.current = window.setTimeout(() => setNudge(null), 8000);
      keyTimes.length = 0; clickTimes.length = 0;
    };
    const busy = (times: number[], limit: number) => { const now = elapsed(); times.push(now); while (times.length && now - times[0] > WINDOW) times.shift(); return times.length >= limit; };
    const clip = (kind: string, detail?: string) => { log(kind, detail); const now = elapsed(); if (now - lastClip > 1) { lastClip = now; remind("clipboard"); } };
    const key = (e: KeyboardEvent) => {
      // A modifier on its own (Cmd, Ctrl, Shift, Alt) isn't a key press yet: the combination is logged instead.
      if (e.repeat || ["Meta", "Control", "Shift", "Alt", "OS"].includes(e.key)) return;
      const name = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const mod = e.metaKey || e.ctrlKey;
      const combo = [e.metaKey && "Cmd", e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && (mod || name.length > 1) && "Shift", name].filter(Boolean).join("+");
      if (mod && ["C", "V", "X"].includes(name)) return clip("copy-paste shortcut", combo);
      log("key", combo);
      if (busy(keyTimes, KEYS)) remind("keys");
    };
    const click = (e: MouseEvent) => {
      const on = (e.target as HTMLElement | null)?.closest("button,a")?.textContent?.trim().slice(0, 30);
      log("click", `${["left", "middle", "right"][e.button] ?? "other"} button${on ? ` on "${on}"` : ""}, at ${Math.round((e.clientX / innerWidth) * 100)}% across, ${Math.round((e.clientY / innerHeight) * 100)}% down`);
      // Clicks on the call's own buttons (full screen, end, OK) are expected.
      if (!on && busy(clickTimes, CLICKS)) remind("clicks");
    };
    let lastOut = -10;
    const out = () => { if (elapsed() - lastOut > 3) { lastOut = elapsed(); log("pointer left the page"); } };
    const on: [EventTarget, string, EventListener][] = [
      [window, "keydown", key as EventListener],
      [window, "mousedown", click as EventListener],
      [document, "copy", () => clip("copy")],
      [document, "cut", () => clip("copy", "cut")],
      [document, "paste", () => clip("paste")],
      [document, "visibilitychange", () => log(document.hidden ? "tab hidden" : "tab visible")],
      [window, "blur", () => log("left the window")],
      [window, "focus", () => log("back in the window")],
      [document, "fullscreenchange", () => log(document.fullscreenElement ? "back in full screen" : "left full screen")],
      [document.documentElement, "mouseleave", out],
    ];
    for (const [t, ev, f] of on) t.addEventListener(ev, f, true);
    L.unlisten = () => { for (const [t, ev, f] of on) t.removeEventListener(ev, f, true); window.clearTimeout(nudgeTimer.current); setNudge(null); };
  }

  /** After the briefing: connects, and the interviewer opens. */
  async function go() {
    const L = live.current;
    setError(""); setPhase("connecting");
    try {
      await connect();
      watchActivity();
      kick();
      L.timer = window.setInterval(() => {
        if (!L.start) return;
        const used = (performance.now() - L.start) / 1000;
        setLeft(L.talk - used); setTalked(used);
        const warnAt = L.talk <= 120 ? 20 : 60;
        if (!L.half && L.talk >= 600 && used >= L.talk / 2) { L.half = true; L.session?.sendRealtimeInput({ text: `[Halfway: about ${Math.round(L.talk / 120)} minutes left. Pace the rest of the questions.]` }); }
        if (!L.warned && used >= L.talk - warnAt) { L.warned = true; L.session?.sendRealtimeInput({ text: `[About ${warnAt === 20 ? "20 seconds" : "a minute"} left. Let them finish this thought, then thank them warmly and close in one or two sentences.]` }); }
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
    } catch (e) {
      setPhase("briefing");
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
  }

  /** Leaves the briefing without starting. */
  function leave() { stop(); fullScreen(false); setPhase("ready"); }

  // Development only: lets the automated check drop the connection, to test that the call resumes.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as { __labDrop?: () => void }).__labDrop = () => { try { live.current.session?.close(); } catch {} };
  }, []);

  /** Puts the camera into a video element (the briefing's preview and the call's main view). */
  const attachCamera = (v: HTMLVideoElement | null) => {
    const m = stream;
    if (!v || !m || (v.srcObject as MediaStream | null)?.getVideoTracks()[0] === m.getVideoTracks()[0]) return;
    v.srcObject = new MediaStream(m.getVideoTracks());
    v.play().catch(() => {});
  };
  const [isFull, setIsFull] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  useEffect(() => {
    const on = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  /** Ends the recording and keeps it, before the tracks stop. */
  function endRecording(): Promise<Recording | null> {
    const L = live.current, rec = L.rec;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    return new Promise((done) => {
      rec.onstop = () => {
        const type = (rec.mimeType || "video/webm").split(";")[0];
        if (!L.chunks.length) return done(null);
        const blob = new Blob(L.chunks, { type });
        const r = { blob, type, url: URL.createObjectURL(blob) };
        setRecording(r);
        done(r);
      };
      rec.stop();
      window.setTimeout(() => done(null), 3000);
    });
  }

  /** Keeps the finished interview on the server, recording included. */
  async function keep(r: Recording | null) {
    if (!plan) return;
    setSaving("saving");
    const form = new FormData();
    form.set("id", plan.id);
    form.set("lines", JSON.stringify(linesRef.current));
    form.set("talked", String(talkedRef.current));
    form.set("voice", voice);
    form.set("usage", JSON.stringify(live.current.usage));
    form.set("progress", JSON.stringify(live.current.progress));
    form.set("activity", JSON.stringify(live.current.activity));
    if (r) form.set("video", r.blob, `interview.${r.type.includes("mp4") ? "mp4" : "webm"}`);
    const res = await fetch("/api/interview-lab/save", { method: "POST", body: form }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok || !j.id) { setSaving("failed"); setError(j.error ?? "The interview couldn't be saved."); return; }
    setRecordId(j.id); setSaving("saved");
    if (j.warning) setError(j.warning);
    router.refresh();
  }

  function stop() {
    const L = live.current;
    L.unlisten?.(); L.unlisten = undefined;
    window.clearInterval(L.timer); if (L.raf) cancelAnimationFrame(L.raf);
    if (L.rec?.state === "recording") try { L.rec.stop(); } catch {}
    try { L.session?.close(); } catch {}
    L.mic?.getTracks().forEach((t) => t.stop());
    L.node?.disconnect();
    L.inCtx?.close().catch(() => {}); L.outCtx?.close().catch(() => {});
    Object.assign(L, { session: undefined, mic: undefined, inCtx: undefined, outCtx: undefined, node: undefined, recDest: undefined, rec: undefined, sources: [], start: 0 });
    setSpeaking(false); setLevel(0); setStream(null);
  }
  async function finish() {
    const L = live.current;
    if (L.ended) return;
    L.ended = true;
    L.gen++;
    window.clearInterval(L.timer);
    try { L.session?.close(); } catch {}
    const r = await endRecording();
    stop();
    fullScreen(false);
    setPhase("done");
    await keep(r);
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
            <Button variant="plain" onClick={() => { setPlan(null); setFile(null); setPhase("start"); }}>Another resume</Button>
          </div>
        </section>
      ) : null}

      {(phase === "briefing" || phase === "connecting" || phase === "live" || phase === "closing") && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#0e0e10] text-white" role="dialog" aria-modal="true" aria-label={phase === "briefing" ? "Before the interview" : "Interview call"}>
          {phase === "briefing" || phase === "connecting" ? (
            <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center gap-8 px-5 py-10 lg:flex-row lg:items-center lg:gap-12">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#c2550a]/20 px-3 py-1 text-[13px] font-semibold text-[#ffb27a]"><AiSparkle className="size-4" />AI-based interview</span>
                <h2 className="mt-4 font-serif text-[34px] leading-[40px] tracking-[-0.01em] sm:text-[42px] sm:leading-[48px]">Your Discussion of Learning</h2>
                <p className="mt-3 max-w-xl text-[17px] leading-[26px] text-white/75">A practice interview with an <strong className="text-white">AI interviewer</strong>. It has read your resume and will ask about your experience. There are no trick questions and no right answers.</p>
                <ol className="mt-6 space-y-3.5">
                  {[
                    ["You'll hear each question", "and see it on screen. The interviewer asks one question at a time and follows up on what you say."],
                    ["Answer out loud, in your own words", "with real examples: what happened, what you did yourself, what you learned, and where you've used it since."],
                    ["Take your time", "It's fine to pause and think, or to ask for a question again. You can talk over the interviewer to interrupt."],
                    [`It lasts ${minutes} minutes`, "The time left is at the top. Near the end, the interviewer wraps up and says goodbye."],
                    ["It's recorded", "Your camera, both voices and your activity on this page are recorded, so the interview can be reviewed and given feedback."],
                    ["Keep it to yourself", "A quiet room, your face in view, no notes or other screens. Headphones give the best sound."],
                  ].map(([t, d], i) => (
                    <li key={i} className="flex gap-3.5 text-[15.5px] leading-[23px]">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[13px] font-semibold">{i + 1}</span>
                      <span><strong className="font-semibold text-white">{t}</strong> <span className="text-white/70">{d}</span></span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="w-full shrink-0 lg:w-[420px]">
                <div className="relative aspect-video overflow-hidden rounded-[18px] bg-[#1d1d20] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
                  {camera ? <video ref={attachCamera} muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" /> : <span className="absolute inset-0 flex items-center justify-center text-[14px] text-white/60">No camera: the interview will be audio only</span>}
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[12.5px] font-medium">You</span>
                </div>
                <div className="mt-4 space-y-2.5 rounded-[16px] bg-white/[0.06] p-4 text-[14.5px]">
                  <p className="flex items-center gap-2.5"><Check className={cn("size-4", camera ? "text-[#5ad17a]" : "text-white/40")} />{camera ? "Camera on" : "Camera not found"}</p>
                  <div className="flex items-center gap-2.5"><Check className={cn("size-4", level > 0.04 ? "text-[#5ad17a]" : "text-white/40")} /><span className="flex-1">{level > 0.04 ? "Microphone hears you" : "Say something to test your microphone"}</span>
                    <span className="flex h-4 items-end gap-[3px]" aria-hidden>{[0.4, 0.7, 1, 0.7, 0.4].map((k, i) => <span key={i} className="w-[3px] rounded-full bg-[#5ad17a] transition-[height] duration-100" style={{ height: `${Math.max(3, Math.min(16, level * 70 * k))}px` }} />)}</span>
                  </div>
                  <p className="flex items-center gap-2.5 text-white/70"><Headphones className="size-4" />Headphones recommended</p>
                </div>
                <div className="mt-4 rounded-[16px] bg-white/[0.06] p-4 text-[14.5px] leading-[21px] shadow-[inset_0_0_0_1px_rgba(255,178,122,0.35)]" aria-label="Integrity notice" role="group">
                  <p className="flex items-center gap-2 font-semibold text-white"><ShieldCheck className="size-4 text-[#ffb27a]" />Keeping the interview fair</p>
                  <p className="mt-1.5 text-white/75">While the interview runs, this page records:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-white/75">
                    <li>your camera and microphone</li>
                    <li>keys you press and mouse clicks on this page</li>
                    <li>when you leave this page, switch tabs or windows, or exit full screen</li>
                  </ul>
                  <p className="mt-1.5 text-white/75">AI helps review the recording and this activity for signs of outside help, such as reading from notes or another screen. A person checks anything it points out; nothing is decided automatically. Nothing outside this browser tab is recorded.</p>
                  <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-[12px] bg-white/[0.06] p-3 text-white">
                    <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-[#c2550a]" />
                    <span>I understand my video, audio and activity on this page will be recorded and reviewed, and I&rsquo;ll answer on my own, without notes, other people or other screens.</span>
                  </label>
                </div>
                {error ? <p role="alert" className="mt-4 rounded-md bg-[#e5372b]/20 px-4 py-3 text-[14px] text-[#ffb4ae]">{error}</p> : null}
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" onClick={go} disabled={phase === "connecting" || !agreed} className="inline-flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#c2550a] px-6 text-[17px] font-semibold text-white shadow-[0_6px_24px_rgba(194,85,10,0.4)] transition-colors hover:bg-[#a9490a] disabled:opacity-60">{phase === "connecting" ? "Connecting…" : "I'm ready, begin"}</button>
                  <button type="button" onClick={leave} disabled={phase === "connecting"} className="inline-flex h-[52px] items-center rounded-full bg-white/10 px-5 text-[15px] font-medium hover:bg-white/15">Not now</button>
                </div>
              </div>
            </div>
          ) : (
            <section aria-label="Interview call" className="relative h-full min-h-[480px] w-full">
              {camera ? <video ref={attachCamera} muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" /> : <div className="absolute inset-0 flex items-center justify-center"><span className="flex size-28 items-center justify-center rounded-full bg-white/10 text-[40px] font-semibold">S</span></div>}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/80 to-transparent" />
              <div className="absolute left-4 top-4 flex items-center gap-2 sm:left-6 sm:top-6">
                <span className="flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-semibold backdrop-blur"><span className="size-2 animate-pulse rounded-full bg-[#ff453a]" />Recording</span>
                <span className={cn("rounded-full bg-black/55 px-3 py-1.5 font-mono text-[14px] tabular-nums backdrop-blur", left <= 20 && "text-[#ffb27a]")}>{phase === "closing" ? "Wrapping up" : `${clock(left)} left`}</span>
                {!isFull ? <button type="button" onClick={() => fullScreen(true)} className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-medium backdrop-blur hover:bg-black/70"><Maximize className="size-3.5" />Full screen</button> : null}
              </div>
              <div className={cn("absolute right-4 top-4 w-36 overflow-hidden rounded-[14px] bg-[#1d1d20] transition-shadow duration-200 sm:right-6 sm:top-6 sm:w-56", speaking ? "shadow-[0_0_0_3px_#ff9f4a,0_10px_30px_rgba(0,0,0,0.5)]" : "shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_10px_30px_rgba(0,0,0,0.5)]")}>
                <div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-[#2a1a10] to-[#1d1d20]">
                  <span className={cn("absolute size-16 rounded-full bg-[#c2550a]/30 sm:size-20", speaking && "animate-ping [animation-duration:1.6s]")} />
                  <span className="relative flex size-12 items-center justify-center rounded-full bg-[#c2550a] sm:size-14"><AiSparkle className="size-6 text-white sm:size-7" /></span>
                </div>
                <p className="flex items-center justify-between px-2.5 py-1.5 text-[12px] font-medium"><span>AI interviewer</span><span className="text-white/55">{speaking ? "Speaking" : "Listening"}</span></p>
              </div>
              <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center px-4 sm:top-20" role="status" aria-live="polite">
                {nudge ? (
                  <div className="pointer-events-auto flex max-w-md items-start gap-3 rounded-[16px] bg-[#1d1d20]/90 px-4 py-3 text-[15px] leading-[22px] shadow-[0_0_0_1px_rgba(255,178,122,0.35),0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-md" aria-label="Reminder">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#ffb27a]" />
                    <p className="flex-1"><span className="font-semibold">A quick reminder.</span> <span className="text-white/80">{nudge}</span></p>
                    <button type="button" onClick={() => setNudge(null)} className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-[13px] font-medium hover:bg-white/15">OK</button>
                  </div>
                ) : null}
              </div>
              <div className="absolute inset-x-0 bottom-24 px-4 sm:bottom-28 sm:px-10" aria-live="polite">
                <div className="mx-auto max-w-3xl rounded-[18px] bg-black/55 px-5 py-4 backdrop-blur-md sm:px-6">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#ffb27a]">{phase === "closing" ? "Time's up" : "The interviewer asks"}</p>
                  <p className="mt-1 text-[18px] leading-[26px] sm:text-[22px] sm:leading-[31px]">{lines.filter((l) => l.who === "ai").at(-1)?.text ?? "Joining…"}</p>
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-3 sm:bottom-7">
                <span className="flex h-12 items-center gap-2 rounded-full bg-black/55 px-4 backdrop-blur" title="Microphone on"><Mic className="size-5" /><span className="flex h-4 items-end gap-[3px]" aria-hidden>{[0.5, 1, 0.7].map((k, i) => <span key={i} className="w-[3px] rounded-full bg-white transition-[height] duration-100" style={{ height: `${Math.max(3, Math.min(16, level * 60 * k))}px` }} />)}</span></span>
                {camera ? <span className="flex size-12 items-center justify-center rounded-full bg-black/55 backdrop-blur" title="Camera on"><Video className="size-5" /></span> : null}
                <button type="button" onClick={finish} className="flex h-12 items-center gap-2 rounded-full bg-[#e5372b] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#c92d22] active:scale-[0.97]"><PhoneOff className="size-5" />End interview</button>
              </div>
            </section>
          )}
        </div>,
        document.body,
      ) : null}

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
            {saving === "failed" ? <Button variant="bordered" onClick={() => keep(recording)}>Save again</Button> : null}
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
