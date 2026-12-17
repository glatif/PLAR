"use client";

import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

/**
 * The student's AI interview recording, for staff on the case: the parts uploaded during the call (listed from
 * storage, so a call that was cut off still plays up to where it stopped), joined in order in this browser. Loaded only when asked (a long interview is tens of megabytes). Row-level security decides who may.
 */
export function InterviewRecording({ caseId, attempt, parts, type }: { caseId: string; attempt: string; parts: number; type: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"" | "loading" | "failed">("");
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(parts);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function load() {
    setState("loading"); setDone(0);
    const db = createClient(), folder = `${caseId}/${attempt}`, blobs: Blob[] = [];
    // The parts that reached the server, in order (a call that was cut off never said how many there were).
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

  return url ? (
    <video src={url} controls playsInline className="aspect-video w-full rounded-lg bg-black" data-interview-video />
  ) : (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#0e0e10] text-white">
      <Button onClick={load} disabled={state === "loading"}><Play className="size-4" />{state === "loading" ? `Loading ${done} of ${total || "…"}` : "Load the recording"}</Button>
      <span className="text-[13px] text-white/60">{state === "failed" ? "No recording reached the server, or it couldn't be loaded." : parts ? `${parts} part${parts === 1 ? "" : "s"}, joined here` : "Uploaded in parts during the call, joined here"}</span>
    </div>
  );
}
