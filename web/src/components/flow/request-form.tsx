"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertFilled, CheckCircleFilled } from "@/components/ui/filled-icons";
import { Field, Textarea } from "@/components/flow/form";
import { CaseFields, type CatalogProps } from "@/components/flow/start-case";
import { submitRequest, type RequestState } from "@/app/request/actions";

/** The public "Start a PLAR request" form, then the thank-you message. */
export function RequestForm(catalog: CatalogProps) {
  const [state, dispatch, pending] = useActionState<RequestState, FormData>(submitRequest, {});

  if (state.ok) {
    return (
      <div role="status" className="space-y-4">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-subtle"><CheckCircleFilled className="size-7 text-success" /></span>
        <h2 className="font-serif text-[28px] font-semibold leading-[34px] tracking-[-0.02em]">Thank you{state.name ? `, ${state.name.split(/\s+/)[0]}` : ""}. Your request is in.</h2>
        <p className="text-[16px] leading-[25px] text-label-2">
          A PLAR advisor will reach out to you at <strong className="text-label">{state.email}</strong> with the details to sign in to the PLAR platform, and we&rsquo;ll set up your account for you.
        </p>
        <p className="text-[16px] leading-[25px] text-label-2">There&rsquo;s nothing else to do for now. If you don&rsquo;t hear from us within a few working days, check your junk folder, then contact the PLAR office.</p>
      </div>
    );
  }

  return (
    <form action={dispatch} className="space-y-5">
      <CaseFields {...catalog} student studentNumber self />
      <Field label="Anything your advisor should know (optional)" hint="For example, the best time to reach you, or a question about PLAR.">
        <Textarea name="note" rows={3} maxLength={2000} />
      </Field>
      {/* Hidden from people; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="flex items-start gap-3 text-[14.5px] leading-[21px]">
        <input type="checkbox" name="consent" value="yes" required className="mt-0.5 size-5 shrink-0 accent-[#c2550a]" />
        <span>PLAR advisors at TRU Open Learning may use these details to contact me about this request and to set up my account.</span>
      </label>
      {state.error ? <p role="alert" className="flex items-start gap-2 text-[14px] leading-[20px] text-danger"><AlertFilled className="mt-0.5 size-4 shrink-0" />{state.error}</p> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <Send className="size-4" />}
        {pending ? "Sending…" : "Send my request"}
      </Button>
    </form>
  );
}
