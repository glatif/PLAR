"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { canView, viewKind as kindOf } from "@/lib/flow/files";

export type ViewFile = { id: string; name: string | null; mime: string | null };
const fileUrl = (id: string) => `/api/portfolio/files/${id}`;

/** A Word, PDF or picture file shown in the page: PDFs in the browser's own viewer, Word files as a clean page. */
export function DocFrame({ file, height = "min(78dvh, 1000px)" }: { file: ViewFile; height?: string }) {
  const kind = kindOf(file.mime);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (kind !== "docx") return;
    let live = true;
    fetch(`${fileUrl(file.id)}/view`).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => live && setHtml(t), () => live && setFailed(true));
    return () => { live = false; };
  }, [file.id, kind]);
  const box = "w-full overflow-hidden rounded-md bg-[#efede9] shadow-[inset_0_0_0_1px_var(--separator-strong)]";
  if (kind === "pdf") return <iframe title={file.name ?? "Document"} src={`${fileUrl(file.id)}#view=FitH&pagemode=none`} className={box} style={{ height }} />;
  if (kind === "image") {
    return (
      <div className={`${box} flex items-center justify-center p-4`} style={{ maxHeight: height }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind sign-in, not an optimisable asset */}
        <img src={fileUrl(file.id)} alt={file.name ?? "Picture"} className="max-h-full max-w-full rounded-sm object-contain" />
      </div>
    );
  }
  if (kind === "docx") {
    if (failed) return <p className="text-[14.5px] text-danger">This Word file couldn&rsquo;t be shown. Download it to read it.</p>;
    if (!html) return <div className={`${box} flex items-center justify-center text-[14px] text-label-2`} style={{ height }}>Opening the document…</div>;
    // sandbox: the converted page runs no scripts and can't reach this app.
    return <iframe title={file.name ?? "Document"} sandbox="" srcDoc={html} className={box} style={{ height }} />;
  }
  return null;
}

/** "View" (opens the file large, in a window) and a download link. Files that can't be shown get the download only. */
export function FileView({ file, label = "View", size = "sm" }: { file: ViewFile; label?: string; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const download = (
    <a href={fileUrl(file.id)} download={file.name ?? true} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-[14px] font-medium text-accent-text hover:bg-fill-1" title={`Download ${file.name ?? "the file"}`}>
      <Download className="size-4" /><span className="sr-only sm:not-sr-only">Download</span>
    </a>
  );
  if (!canView(file.mime)) return download;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Button size="sm" variant="neutral" className={size === "md" ? "h-10 px-4 text-[14px]" : undefined} onClick={() => setOpen(true)}><Eye className="size-4" />{label}</Button>
      {download}
      <Modal open={open} onClose={() => setOpen(false)} title={file.name ?? "Document"} labelledBy={`view-${file.id}`} full
        actions={kindOf(file.mime) === "pdf" ? <a href={fileUrl(file.id)} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-accent-text hover:bg-fill-1"><ExternalLink className="size-4" />New tab</a> : null}>
        <div className="mt-4">{open ? <DocFrame file={file} height="calc(100dvh - 170px)" /> : null}</div>
      </Modal>
    </span>
  );
}
