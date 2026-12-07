"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertFilled, CheckCircleFilled } from "@/components/ui/filled-icons";

/** Adds a file to a portfolio section (Word, PDF, text or picture, up to 20 MB). */
export function UploadButton({ fields, label = "Upload a file", variant = "bordered", endpoint = "/api/portfolio/upload", accept = ".docx,.pdf,.txt,.md,.png,.jpg,.jpeg" }: { fields: Record<string, string | null | undefined>; label?: string; variant?: "bordered" | "secondary" | "neutral" | "primary"; endpoint?: string; accept?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  async function send(files: FileList) {
    setBusy(true);
    setResult(null);
    let done = 0;
    for (const file of files) {
      const form = new FormData();
      form.set("file", file);
      for (const [k, v] of Object.entries(fields)) if (v) form.set(k, v);
      const res = await fetch(endpoint, { method: "POST", body: form }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      if (!res?.ok) { setResult({ ok: false, text: `${file.name}: ${body?.error ?? "couldn't be uploaded"}` }); break; }
      done += 1;
    }
    setBusy(false);
    if (done === files.length) setResult({ ok: true, text: done === 1 ? "Uploaded." : `${done} files uploaded.` });
    if (input.current) input.current.value = "";
    router.refresh();
  }
  return (
    <div>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={accept} multiple={!fields.doc && fields.kind === "evidence"} onChange={(e) => e.target.files?.length && send(e.target.files)} />
      <Button variant={variant} size="sm" className="h-10 px-4 text-[14px]" disabled={busy} onClick={() => input.current?.click()}><Upload className="size-4" />{busy ? "Uploading…" : label}</Button>
      {result ? <p role={result.ok ? "status" : "alert"} className={`mt-2 flex items-start gap-1.5 text-[13.5px] ${result.ok ? "text-success" : "text-danger"}`}>{result.ok ? <CheckCircleFilled className="mt-0.5 size-4 shrink-0" /> : <AlertFilled className="mt-0.5 size-4 shrink-0" />}{result.text}</p> : null}
    </div>
  );
}
