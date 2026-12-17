"use client";

import { FunctionResponseScheduling, GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { Check, Headphones, Maximize, Mic, PhoneOff, ShieldCheck, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AiSparkle } from "@/components/ui/filled-icons";
import { addUsage, emptyUsage, type Progress, type Usage } from "@/lib/interview-lab/usage";
import { cn } from "@/lib/cn";

// The live AI interview call, shared by the interview lab (Admin) and the student's interview (case flow): the
// microphone and camera, the Gemini Live session (one-use tokens, resumed every ~10 minutes), the recording in the
// browser, the interviewer's silent progress notes, the timer, and the integrity notice, activity log and gentle
// reminders. The caller supplies the token, the questions (for the progress notes) and what to do with the result.

export type Question = { theme: string; question: string; follow_up: string };
export type Line = { who: "ai" | "you"; text: string; at: number; end?: number };
export type Activity = { at: number; kind: string; detail?: string };
export type Recording = { blob: Blob; url: string; type: string };
export type CallPhase = "idle" | "briefing" | "connecting" | "live" | "closing" | "done";
export type CallToken = { token: string; model: string; talkSeconds: number; sessionSeconds: number };
export type CallResult = { recording: Recording | null; lines: Line[]; talked: number; usage: Usage; progress: Progress[]; activity: Activity[]; parts: number; partsFailed: number;
  /** The connection was lost and couldn't be restored (not ended by the time or the End button). */
  interrupted: boolean };
export type CallConfig = {
  /** A one-use token for a new session, or to resume one with Gemini's handle, or (rejoin) a fresh session that carries
   *  on the same call when there's no handle to resume from. Throws with a message to show. */
  token: (handle?: string, rejoin?: boolean) => Promise<CallToken>;
  /** The planned questions, numbered from 1, for the interviewer's progress notes. */
  questions: Question[];
  minutes: number;
  /** After the call ends (the recording is finished, and any parts are uploaded). */
  onDone: (result: CallResult) => void | Promise<void>;
  /** Optional: upload the recording in parts while the call runs (about one a minute, then the rest at the end).
   *  Parts are numbered from 1 and joined in order give the whole recording. Throw if a part couldn't be kept. */
  onPart?: (blob: Blob, n: number, type: string) => Promise<void>;
  /** Optional: a still from the camera about 20 seconds in, then every `frameEvery` seconds (same-person checks). */
  onFrame?: (jpeg: Blob, at: number) => void;
  frameEvery?: number;
};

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
export const clock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

/** The whole page in full screen (the interview covers it), or back. Needs a click to enter. */
export function fullScreen(on: boolean) {
  try {
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } catch {}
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

export function useLiveCall(config: CallConfig) {
  const cfg = useRef(config);
  useEffect(() => { cfg.current = config; });
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [error, setError] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [left, setLeft] = useState(config.minutes * 60);
  const [talked, setTalked] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const nudgeTimer = useRef<number | undefined>(undefined);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [camera, setCamera] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const live = useRef<{ session?: Session; mic?: MediaStream; inCtx?: AudioContext; outCtx?: AudioContext; node?: AudioWorkletNode; sources: AudioBufferSourceNode[]; next: number; timer?: number; raf?: number; start: number; talk: number; hard: number; warned: boolean; micOff: boolean; ended: boolean; kicked: boolean; closed: boolean; handle?: string; gen: number; reconnecting: boolean; half: boolean; recDest?: MediaStreamAudioDestinationNode; rec?: MediaRecorder; chunks: Blob[]; heard?: number; loud?: number; usage: Usage; progress: Progress[]; activity: Activity[]; unlisten?: () => void; recType: string; flushed: number; parts: number; failed: number; lastFlush: number; chain: Promise<void>; nextFrame: number; still?: HTMLVideoElement; rejoin: boolean; rejoinReady: boolean; lost: boolean }>({ rejoin: false, rejoinReady: false, lost: false, nextFrame: 20, recType: "video/webm", flushed: 0, parts: 0, failed: 0, lastFlush: 0, chain: Promise.resolve(), usage: emptyUsage(), progress: [], activity: [], chunks: [], gen: 0, reconnecting: false, half: false, sources: [], next: 0, start: 0, talk: 120, hard: 150, warned: false, micOff: false, ended: false, kicked: false, closed: false });
  const linesRef = useRef<Line[]>([]);
  const talkedRef = useRef(0);
  useEffect(() => { linesRef.current = lines; talkedRef.current = talked; }, [lines, talked]);
  useEffect(() => () => stop(), []); // stop on leaving the page
  // Leaving the page mid-call loses the recording: the browser asks first.
  useEffect(() => {
    if (!["connecting", "live", "closing"].includes(phase)) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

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

  /** After a fresh session replaces a dropped one: it carries on rather than starting over. Like kick(), it waits for
   *  both the session object and its set-up (they can arrive in either order). */
  function rejoinKick() {
    const L = live.current;
    trace(`rejoinKick rejoin=${L.rejoin} ready=${L.rejoinReady} session=${!!L.session}`);
    if (!L.rejoin || !L.rejoinReady || !L.session) return;
    L.rejoin = false; L.rejoinReady = false;
    L.session.sendRealtimeInput({ text: `[The connection dropped for a moment and the person is back. Don't welcome them again or start over. Say briefly that you lost them for a moment, then carry on from where you were.\n${standing(cfg.current.questions, L.progress)}]` });
  }

  /** The interviewer opens once the session is connected and set up (the two can arrive in either order). */
  function kick() {
    const L = live.current;
    if (!L.session || !L.start || L.kicked) return;
    L.kicked = true;
    L.session.sendRealtimeInput({ text: "(The person has joined and can hear you. Begin.)" });
  }

  function onMessage(m: LiveServerMessage) {
    const L = live.current, c = m.serverContent;
    if (m.setupComplete) trace(`setupComplete start=${!!L.start} rejoin=${L.rejoin}`);
    if (c?.outputTranscription?.text) trace("ai speaks");
    if (m.setupComplete && !L.start) {
      L.start = performance.now();
      setPhase("live");
      if (L.rec?.state === "inactive") L.rec.start(1000);
      kick();
    } else if (m.setupComplete && L.rejoin) {
      L.rejoinReady = true;
      rejoinKick();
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
        return { id: f.id, name: f.name, response: { output: f.name === "note_progress" ? standing(cfg.current.questions, L.progress) : "Unknown tool." }, scheduling: FunctionResponseScheduling.SILENT };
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
  async function connect(handle?: string, rejoin = false) {
    const L = live.current;
    if (process.env.NODE_ENV !== "production" && (window as { __labOffline?: boolean }).__labOffline) throw new Error("offline (test)");
    const t = await cfg.current.token(handle, rejoin);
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
    if (used >= L.hard - 5) return finish();
    L.reconnecting = true;
    setReconnecting(true);
    const old = L.session;
    L.session = undefined;
    L.gen++;
    try { old?.close(); } catch {}
    silence();
    // Whatever the interviewer says next starts a new caption (the cut-off line never finished).
    turnEnded.current = true;
    if (L.activity.length < 3000) L.activity.push({ at: elapsed(), kind: "connection dropped" });
    // Resume from Gemini's handle if there is one; otherwise (or if resuming fails twice) a fresh session that carries
    // on. Five tries over about half a minute, while the time keeps running.
    for (const [i, wait] of [0, 1500, 4000, 8000, 15000].entries()) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      if (L.ended) return;
      if (L.start && (performance.now() - L.start) / 1000 >= L.hard - 5) break;
      try {
        if (L.handle && i < 2) await connect(L.handle);
        else { L.rejoin = true; L.rejoinReady = false; await connect(undefined, true); rejoinKick(); }
        L.reconnecting = false;
        setReconnecting(false);
        if (L.activity.length < 3000) L.activity.push({ at: elapsed(), kind: "connection restored" });
        return;
      } catch { /* try again */ }
    }
    L.reconnecting = false;
    setReconnecting(false);
    L.lost = (performance.now() - L.start) / 1000 < L.hard - 5;
    if (L.lost) setError("The connection was lost and couldn't be restored.");
    return finish();
  }

  async function begin() {
    setError(""); setAgreed(false); setLines([]); setLeft(cfg.current.minutes * 60); setTalked(0); if (recording) URL.revokeObjectURL(recording.url); setRecording(null);
    fullScreen(true);
    setPhase("briefing");
    const L = live.current;
    Object.assign(L, { rejoin: false, rejoinReady: false, lost: false, nextFrame: 20, still: undefined, flushed: 0, parts: 0, failed: 0, lastFlush: 0, chain: Promise.resolve(), usage: emptyUsage(), progress: [], activity: [], sources: [], chunks: [], next: 0, start: 0, warned: false, micOff: false, ended: false, kicked: false, closed: false, half: false, handle: undefined, reconnecting: false });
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
      L.rec = new MediaRecorder(new MediaStream([...media.getVideoTracks(), ...L.recDest.stream.getAudioTracks()]), { ...(kind ? { mimeType: kind } : {}), videoBitsPerSecond: cfg.current.minutes >= 10 ? 250_000 : 500_000, audioBitsPerSecond: 64_000 });
      L.recType = (L.rec.mimeType || kind || "video/webm").split(";")[0];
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
      setPhase("idle");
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
        if (cfg.current.onPart && performance.now() - L.lastFlush > 60_000) { L.lastFlush = performance.now(); flush(); }
        if (cfg.current.onFrame && !L.micOff && used >= L.nextFrame) { L.nextFrame = used + (cfg.current.frameEvery ?? 300); still(used); }
      }, 250);
    } catch (e) {
      setPhase("briefing");
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
  }

  /** Leaves the briefing without starting. */
  function leave() { stop(); fullScreen(false); setPhase("idle"); }

  // Development only: lets the automated check drop the connection, to test that the call resumes.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    // __labDrop(true) also forgets the resume point, to test the fresh-session rejoin; __labOffline = true makes every
    // new connection fail, to test a connection that can't be restored.
    (window as { __labDrop?: (fresh?: boolean) => void }).__labDrop = (fresh) => { if (fresh) live.current.handle = undefined; try { live.current.session?.close(); } catch {} };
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

  /** A still from the camera, handed to the caller as a JPEG. */
  function still(at: number) {
    const L = live.current, track = L.mic?.getVideoTracks()[0], send = cfg.current.onFrame;
    if (!track || !send) return;
    if (!L.still) { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([track]); void v.play().catch(() => {}); L.still = v; }
    const v = L.still;
    window.setTimeout(() => {
      if (!v.videoWidth) return;
      const c = document.createElement("canvas");
      const k = Math.min(1, 960 / v.videoWidth);
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => { if (b) send(b, Math.round(at)); }, "image/jpeg", 0.85);
    }, 300);
  }

  /** Development only: a trace the automated checks read (window.__labTrace). */
  function trace(t: string) {
    if (process.env.NODE_ENV === "production") return;
    const w = window as { __labTrace?: string[] };
    (w.__labTrace ??= []).push(`${elapsed().toFixed(1)} ${t}`);
  }

  /** Hands the recording made since the last part to the caller, in order. */
  function flush() {
    const L = live.current, upload = cfg.current.onPart;
    if (!upload || L.chunks.length <= L.flushed) return;
    const blob = new Blob(L.chunks.slice(L.flushed), { type: L.recType });
    L.flushed = L.chunks.length;
    const n = ++L.parts, type = L.recType;
    L.chain = L.chain.then(() => upload(blob, n, type)).catch(() => { L.failed++; });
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
    flush();
    await L.chain;
    await cfg.current.onDone({ recording: r, lines: linesRef.current, talked: talkedRef.current, usage: L.usage, progress: L.progress, activity: L.activity, parts: L.parts, partsFailed: L.failed, interrupted: L.lost });
  }

  /** Back to the start, after a finished call. */
  function reset() { setPhase("idle"); setError(""); }

  return { phase, error, setError, lines, left, talked, agreed, setAgreed, nudge, setNudge, speaking, level, recording, camera, stream, isFull, reconnecting, begin, go, leave, finish, reset, attachCamera };
}

export type LiveCall = ReturnType<typeof useLiveCall>;
export type Briefing = { badge: string; title: string; intro: React.ReactNode; recorded: string };

/** The full-screen briefing (with the integrity notice), then the call itself. */
export function CallOverlay({ call, minutes, briefing }: { call: LiveCall; minutes: number; briefing: Briefing }) {
  const { phase, camera, attachCamera, level, agreed, setAgreed, error, go, leave, isFull, left, speaking, nudge, setNudge, lines, finish, reconnecting } = call;
  if (!(phase === "briefing" || phase === "connecting" || phase === "live" || phase === "closing") || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#0e0e10] text-white" role="dialog" aria-modal="true" aria-label={phase === "briefing" ? "Before the interview" : "Interview call"}>
      {phase === "briefing" || phase === "connecting" ? (
        <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center gap-8 px-5 py-10 lg:flex-row lg:items-center lg:gap-12">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#c2550a]/20 px-3 py-1 text-[13px] font-semibold text-[#ffb27a]"><AiSparkle className="size-4" />{briefing.badge}</span>
            <h2 className="mt-4 font-serif text-[34px] leading-[40px] tracking-[-0.01em] sm:text-[42px] sm:leading-[48px]">{briefing.title}</h2>
            <p className="mt-3 max-w-xl text-[17px] leading-[26px] text-white/75">{briefing.intro}</p>
            <ol className="mt-6 space-y-3.5">
              {[
                ["You'll hear each question", "and see it on screen. The interviewer asks one question at a time and follows up on what you say."],
                ["Answer out loud, in your own words", "with real examples: what happened, what you did yourself, what you learned, and where you've used it since."],
                ["Take your time", "It's fine to pause and think, or to ask for a question again. You can talk over the interviewer to interrupt."],
                [`It lasts ${minutes} minutes`, "The time left is at the top. Near the end, the interviewer wraps up and says goodbye."],
                ["It's recorded", briefing.recorded],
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
            {reconnecting ? (
              <div className="flex max-w-md items-center gap-3 rounded-[16px] bg-[#1d1d20]/90 px-4 py-3 text-[15px] leading-[22px] shadow-[0_0_0_1px_rgba(255,178,122,0.35),0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-md" aria-label="Reconnecting">
                <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#ffb27a] border-r-transparent" />
                <p><span className="font-semibold">Reconnecting…</span> <span className="text-white/80">The connection dropped. Please stay here: the interviewer will carry on in a moment.</span></p>
              </div>
            ) : nudge ? (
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
  );

}
