"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/** A native dialog that opens and closes with `open` (it handles focus and Escape). */
export function Modal({ open, onClose, title, children, wide, full, labelledBy, actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; full?: boolean; labelledBy: string; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const setRef = (node: HTMLDialogElement | null) => {
    ref.current = node;
    if (node && open && !node.open) node.showModal();
    if (node && !open && node.open) node.close();
  };
  return (
    <dialog
      ref={setRef}
      aria-labelledby={labelledBy}
      // React passes a nested dialog's close event up to this one: react to our own only.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn("m-auto rounded-xl bg-surface p-0 text-label shadow-3 backdrop:bg-black/30 backdrop:backdrop-blur-[2px]", full ? "w-[min(1100px,calc(100vw-32px))]" : wide ? "w-[min(720px,calc(100vw-32px))]" : "w-[min(560px,calc(100vw-32px))]")}
    >
      {open ? (
        <div className="max-h-[calc(100dvh-48px)] overflow-y-auto p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <h2 id={labelledBy} className="min-w-0 break-words font-serif text-[24px] font-semibold leading-[30px] tracking-[-0.02em]">{title}</h2>
            {actions ? <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div> : null}
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-full text-label-2 hover:bg-fill-1">
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** A short message at the bottom of the screen that goes away by itself. */
export function useToast() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => setText(null), 9000);
    return () => clearTimeout(t);
  }, [text]);
  const toast = text ? (
    <div role="status" className="fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-[560px] items-start gap-3 rounded-lg bg-[#1d1d1f] px-4 py-3.5 text-[14.5px] leading-[21px] text-white shadow-3">
      <span className="min-w-0 flex-1">{text}</span>
      <button type="button" onClick={() => setText(null)} aria-label="Dismiss" className="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
    </div>
  ) : null;
  return { show: setText, toast };
}
