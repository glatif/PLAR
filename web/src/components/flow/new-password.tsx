"use client";

import { useActionState, useState, startTransition } from "react";
import { addStudent, type StepState } from "@/app/workspace/flow-actions";
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import { CaseFields } from "@/components/flow/start-case";

/** Adds a student, then shows their temporary password once. */
export function NewPassword(props: Parameters<typeof CaseFields>[0]) {
  const [state, dispatch, pending] = useActionState<StepState, FormData>(addStudent, {});
  const [copied, setCopied] = useState(false);
  if (state.ok && state.password)
    return (
      <div role="status" className="rounded-md bg-success-subtle p-4">
        <p className="text-[15px] font-semibold">Added {state.message}, and their case is open.</p>
        <p className="mt-1 text-[14px]">Temporary password, shown once. They choose their own at first sign-in.</p>
        <div className="mt-3 flex items-center gap-2"><code className="rounded-sm bg-surface px-3 py-2 font-mono text-[16px]">{state.password}</code><Button size="sm" variant="neutral" onClick={() => navigator.clipboard.writeText(state.password!).then(() => setCopied(true))}><Copy className="size-4" />{copied ? "Copied" : "Copy"}</Button></div>
      </div>
    );
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => dispatch(f)); }} className="space-y-5">
      <CaseFields {...props} student />
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add student"}</Button>
    </form>
  );
}
