"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { AlertFilled, CheckCircleFilled } from "@/components/ui/filled-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { step, type StepState } from "@/app/workspace/flow-actions";

const Pending = createContext(false);
type Action = (prev: StepState, form: FormData) => Promise<StepState>;

/**
 * A form that runs one action, keeps what was typed if it fails, and says what happened. `name` runs a workflow
 * step; `action` runs a draft save. Hidden values go in `values`.
 */
export function StepForm({ name, action, values, children, className, clear, quiet, confirm, autosave }: { name?: string; action?: Action; values?: Record<string, string | null | undefined>; children: ReactNode; className?: string; clear?: boolean; quiet?: boolean; confirm?: string; autosave?: boolean }) {
  const [state, dispatch, pending] = useActionState<StepState, FormData>(action ?? step, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && clear) ref.current?.reset();
  }, [state, clear]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <form
      ref={ref}
      className={className}
      onChange={autosave ? () => { clearTimeout(timer.current); timer.current = setTimeout(() => { const f = ref.current; if (f) startTransition(() => dispatch(new FormData(f))); }, 700); } : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const ask = submitter?.dataset.confirm ?? confirm;
        if (ask && !window.confirm(ask)) return;
        const form = new FormData(e.currentTarget, submitter);
        startTransition(() => dispatch(form));
      }}
    >
      {name ? <input type="hidden" name="step" value={name} /> : null}
      {Object.entries(values ?? {}).map(([k, v]) => (v == null ? null : <input key={k} type="hidden" name={k} value={v} />))}
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      <div aria-live="polite">
        {state.error ? (
          <p role="alert" className="mt-3 flex items-start gap-2 text-[13.5px] leading-[19px] text-danger">
            <AlertFilled className="mt-0.5 size-4 shrink-0" />
            {state.error}
          </p>
        ) : autosave ? (
          <p className="mt-1.5 h-4 text-right text-[12px] leading-4 text-label-2">{pending ? "Saving…" : state.ok ? "Saved" : ""}</p>
        ) : state.ok && state.message && !quiet ? (
          <p className="mt-3 flex items-start gap-2 text-[13.5px] leading-[19px] text-success">
            <CheckCircleFilled className="mt-0.5 size-4 shrink-0" />
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function Submit({ children, confirm, ...props }: ComponentProps<typeof Button> & { confirm?: string }) {
  const pending = useContext(Pending);
  return (
    <Button type="submit" data-confirm={confirm} {...props} disabled={pending || props.disabled}>
      {pending ? <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : null}
      {children}
    </Button>
  );
}

export const inputClass =
  "w-full rounded-sm border border-border-strong bg-surface px-3.5 text-[15px] text-label outline-none transition-[border-color,box-shadow] placeholder:text-label-2 focus:border-accent focus:shadow-[0_0_0_4px_var(--focus-ring)] disabled:bg-surface-3 disabled:text-label-2";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[14px] font-[550]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[13px] leading-[18px] text-label-2">{hint}</span> : null}
    </label>
  );
}
export const Input = (p: ComponentProps<"input">) => <input {...p} className={cn(inputClass, "h-11", p.className)} />;
export const Select = (p: ComponentProps<"select">) => <select {...p} className={cn(inputClass, "h-11", p.className)} />;
export const Textarea = (p: ComponentProps<"textarea">) => <textarea rows={4} {...p} className={cn(inputClass, "py-2.5 leading-[22px]", p.className)} />;

/** A choice between a few options, as tappable rows. */
export function Choices({ name, options, defaultValue, disabled }: { name: string; options: { value: string; label: string; hint?: string }[]; defaultValue?: string; disabled?: boolean }) {
  return (
    <div className="grid gap-2" role="radiogroup">
      {options.map((o) => (
        <label key={o.value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--separator-strong)] transition-colors hover:bg-surface-2 has-[:checked]:bg-accent-subtle has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)]">
          <input type="radio" name={name} value={o.value} defaultChecked={defaultValue === o.value} disabled={disabled} required className="mt-1 size-4 accent-[#c2550a]" />
          <span>
            <span className="block text-[15px] font-medium">{o.label}</span>
            {o.hint ? <span className="block text-[13px] leading-[18px] text-label-2">{o.hint}</span> : null}
          </span>
        </label>
      ))}
    </div>
  );
}
