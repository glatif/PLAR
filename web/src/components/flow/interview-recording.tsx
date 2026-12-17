"use client";

import { Gauge, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";

/**
 * The student's AI interview recording, for staff on the case: one seamless video. It uploads in one-minute parts
 * during the call; here they're listed from storage (so a call that was cut off still plays up to where it stopped)
 * and joined in order into one file in this browser. The browser's own recordings don't say how long they are, so
 * the player works the length out first, which makes the timeline, skipping and speed work. Row-level security
 * decides who may load it.
 */
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function InterviewRecording({ caseId, attempt, parts, type, auto = true }: { caseId: string; attempt: string; parts: number; type: string; auto?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"" | "loading" | "failed">("");
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(parts);
  const [rate, setRate] = useState(1);
  const [ready, setReady] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function load() {
    setState("loading"); setDone(0);
    const db = createClient(), folder = `${caseId}/${attempt}`, blobs: Blob[] = [];
    const { data: files } = await db.storage.from("interviews").list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
    const names = (files ?? []).map((f) => f.name).filter((n) => /^part-\d{4}\./.test(n)).sort();
    setTotal(names.length);
    for (const [i, name] of names.entries()) {
      const { data, error } = await db.storage.from("interviews").download(`${folder}/${name}`);
      // A missing part (a dropped upload) leaves a gap; the rest still plays.
      if (!error && data) blobs.push(data);
      setDone(i + 1);
    }
    if (!blobs.length) { setState("failed"); return; }
    setUrl(URL.createObjectURL(new Blob(blobs, { type: names[0]?.endsWith(".mp4") ? "video/mp4" : type })));
    setState("");
  }

  // Loads by itself when the page opens.
  useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** The recording has no length in its header: seek far ahead once, so the browser reads it, then back to the start. */
  function measure() {
    const v = video.current;
    if (!v) return;
    if (Number.isFinite(v.duration) && v.duration > 0) { setReady(true); return; }
    const back = () => { if (!Number.isFinite(v.duration)) return; v.removeEventListener("durationchange", back); v.currentTime = 0; setReady(true); };
    v.addEventListener("durationchange", back);
    v.currentTime = 1e7;
  }
  const speed = (r: number) => { setRate(r); if (video.current) video.current.playbackRate = r; };
  const skip = (s: number) => { const v = video.current; if (v) v.currentTime = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration : 1e9, v.currentTime + s)); };

  if (url) return (
    <div className="space-y-2">
      <video ref={video} src={url} controls playsInline preload="metadata" onLoadedMetadata={measure} className="aspect-video w-full rounded-lg bg-black" data-interview-video />
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Playback">
        <Button size="sm" variant="neutral" className="h-9" onClick={() => skip(-10)} disabled={!ready} aria-label="Back 10 seconds"><RotateCcw className="size-4" />10 s</Button>
        <Button size="sm" variant="neutral" className="h-9" onClick={() => skip(10)} disabled={!ready} aria-label="Forward 10 seconds"><RotateCw className="size-4" />10 s</Button>
        <span className="ml-2 inline-flex items-center gap-1 text-[13px] text-label-2"><Gauge className="size-4" />Speed</span>
        {SPEEDS.map((r) => (
          <button key={r} type="button" onClick={() => speed(r)} aria-pressed={rate === r} className={cn("inline-flex h-9 min-w-11 items-center justify-center rounded-full px-2.5 text-[13.5px] font-medium", rate === r ? "bg-label text-white" : "bg-fill-1 hover:bg-fill-2")}>{r}×</button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#0e0e10] text-white">
      {state === "loading" ? <p className="flex items-center gap-2 text-[14.5px]"><span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />Loading the recording{total ? ` (${done} of ${total})` : ""}…</p>
        : <Button onClick={load}>{state === "failed" ? "Try again" : "Load the recording"}</Button>}
      {state === "failed" ? <span className="text-[13px] text-white/60">No recording reached the server, or it couldn&rsquo;t be loaded.</span> : null}
    </div>
  );
}
