"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, FileText, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertFilled, CheckCircleFilled } from "@/components/ui/filled-icons";
import { FileView } from "@/components/flow/file-viewer";
import { deleteDocument } from "@/app/workspace/flow-actions";
import { cn } from "@/lib/cn";

export type SectionFile = { id: string; title: string; fileName: string | null; mime: string | null; bytes: number | null; locked: boolean; comments: number; href: string };

const size = (b: number | null) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const typeOf = (mime: string | null) => (mime === "application/pdf" ? "PDF" : mime?.includes("wordprocessingml") ? "Word" : "Text");

/**
 * One part of the portfolio: drop files on it (or choose them), and view, replace or delete each one in one click.
 * `limit` 1 means a new file replaces the one there.
 */
export function SectionUploader({ caseId, kind, limit, accept, types, files, editable }: { caseId: string; kind: string; limit: number; accept: string; types: string; files: SectionFile[]; editable: boolean }) {
  const router = useRouter();
  const pick = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const allowed = accept.split(",").filter((a) => a.startsWith("."));
  const single = limit === 1;
  const legacy = limit === 0; // older parts: read or delete only
  const room = single ? 1 : Math.max(0, limit - files.length);
  const busy = uploading.length > 0;

  async function send(list: File[], replace?: string) {
    setMessage(null);
    const bad = list.filter((f) => !allowed.some((a) => f.name.toLowerCase().endsWith(a)));
    let good = list.filter((f) => !bad.includes(f));
    const notes: string[] = bad.map((f) => `${f.name} isn't a ${types} file`);
    const max = replace ? 1 : room;
    if (good.length > max) { notes.push(max ? `only ${max} more ${max === 1 ? "fits" : "fit"} here (${limit} at most)` : `this part is full (${limit} files)`); good = good.slice(0, max); }
    let done = 0;
    for (const file of good) {
      setUploading((u) => [...u, file.name]);
      const form = new FormData();
      form.set("file", file);
      form.set("case", caseId);
      form.set("kind", kind);
      const target = replace ?? (single ? files[0]?.id : undefined);
      if (target) form.set("doc", target);
      const res = await fetch("/api/portfolio/upload", { method: "POST", body: form }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      setUploading((u) => u.filter((n) => n !== file.name));
      if (res?.ok) done += 1; else notes.push(`${file.name}: ${body?.error ?? "couldn't be uploaded"}`);
    }
    if (pick.current) pick.current.value = "";
    setMessage(notes.length ? { ok: false, text: (done ? `${done} uploaded. ` : "") + notes.join(". ").replace(/^./, (c) => c.toUpperCase()) + "." } : done ? { ok: true, text: done === 1 ? (replace || (single && files.length) ? "Replaced." : "Uploaded.") : `${done} files uploaded.` } : null);
    router.refresh();
  }

  function remove(id: string) {
    setRemoving(id);
    setMessage(null);
    const form = new FormData();
    form.set("doc", id);
    startTransition(async () => {
      const r = await deleteDocument({}, form);
      setRemoving(null);
      if (r.error) setMessage({ ok: false, text: r.error });
      router.refresh();
    });
  }

  const onDrag = (e: DragEvent, on: boolean) => { e.preventDefault(); e.stopPropagation(); if (editable && !busy) setDragging(on); };
  const onDrop = (e: DragEvent) => { onDrag(e, false); if (editable && !busy && e.dataTransfer.files.length) void send(Array.from(e.dataTransfer.files)); };

  return (
    <div className="space-y-3">
      {files.length ? (
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={f.id} className={cn("flex flex-wrap items-center gap-3 rounded-md bg-surface px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--separator-strong)]", removing === f.id && "opacity-50")}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent-subtle text-accent-ink"><FileText className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{f.fileName ?? f.title}</span>
                <span className="block text-[13px] text-label-2">{[f.fileName ? typeOf(f.mime) : "Written in the app", size(f.bytes)].filter(Boolean).join(" · ")}</span>
              </span>
              {f.comments ? <Link href={f.href}><Badge tone="warning">{f.comments === 1 ? "1 comment" : `${f.comments} comments`} to act on</Badge></Link> : f.locked ? <Badge>Locked</Badge> : null}
              <span className="flex items-center gap-1">
                {f.fileName ? <FileView file={{ id: f.id, name: f.fileName, mime: f.mime }} /> : <Link href={f.href} className="inline-flex h-8 items-center rounded-full bg-fill-1 px-3.5 text-[13px] font-semibold hover:bg-fill-2">Open</Link>}
                {editable && !f.locked ? (
                  <>
                    {legacy ? null : <ReplaceButton accept={accept} disabled={busy} onPick={(file) => void send([file], f.id)} />}
                    <Button size="sm" variant="plain" className="px-2.5 text-danger hover:bg-danger-subtle" aria-label={`Delete ${f.fileName ?? f.title}`} title="Delete" disabled={removing === f.id} onClick={() => remove(f.id)}><Trash2 className="size-4" /></Button>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {uploading.length ? (
        <ul className="space-y-2" aria-live="polite">
          {uploading.map((n) => <li key={n} className="flex items-center gap-3 rounded-md bg-surface-2 px-3.5 py-3 text-[14.5px]"><LoaderCircle className="size-5 animate-spin text-accent" />Uploading {n}…</li>)}
        </ul>
      ) : null}

      {editable && !legacy && room > 0 ? (
        <div
          role="button" tabIndex={0} aria-label={`Add ${types} files: drag them here, or press to choose`}
          onClick={() => !busy && pick.current?.click()}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !busy) { e.preventDefault(); pick.current?.click(); } }}
          onDragEnter={(e) => onDrag(e, true)} onDragOver={(e) => onDrag(e, true)} onDragLeave={(e) => onDrag(e, false)} onDrop={onDrop}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            single && files.length ? "py-5" : "py-8",
            dragging ? "border-accent bg-accent-subtle" : "border-[var(--separator-strong)] bg-surface-2 hover:border-accent/60 hover:bg-accent-subtle/50",
            busy && "pointer-events-none opacity-60",
          )}
        >
          <CloudUpload className={cn("size-7", dragging ? "text-accent" : "text-label-3")} />
          <p className="text-[15px] font-medium">{dragging ? "Drop to upload" : single && files.length ? "Drag a new file here to replace it, or click to choose" : single ? "Drag your file here, or click to choose" : "Drag your files here, or click to choose"}</p>
          <p className="text-[13px] text-label-2">{types} only · up to 20 MB each{single ? "" : ` · ${files.length} of ${limit} added`}</p>
        </div>
      ) : editable && !single && !legacy ? <p className="rounded-md bg-surface-2 px-4 py-3 text-[14px] text-label-2">All {limit} added. Delete one to add another.</p> : null}
      <input ref={pick} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={accept} multiple={!single} onChange={(e) => e.target.files?.length && void send(Array.from(e.target.files))} />

      {message ? <p role={message.ok ? "status" : "alert"} className={`flex items-start gap-1.5 text-[13.5px] ${message.ok ? "text-success" : "text-danger"}`}>{message.ok ? <CheckCircleFilled className="mt-0.5 size-4 shrink-0" /> : <AlertFilled className="mt-0.5 size-4 shrink-0" />}{message.text}</p> : null}
    </div>
  );
}

function ReplaceButton({ accept, disabled, onPick }: { accept: string; disabled: boolean; onPick: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button size="sm" variant="plain" className="px-2.5" title="Replace with another file" aria-label="Replace" disabled={disabled} onClick={() => input.current?.click()}><RefreshCw className="size-4" /><span className="sr-only sm:not-sr-only">Replace</span></Button>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={accept} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
    </>
  );
}
