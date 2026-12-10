"use client";

import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { GripVertical } from "lucide-react";
import { setProgramAdvisor } from "@/app/workspace/flow-actions";
import { AlertFilled, CheckCircleFilled, UserFilled } from "@/components/ui/filled-icons";
import { cn } from "@/lib/cn";

export type BoardProgram = { id: string; code: string; name: string; advisorId: string | null; waiting: number };
export type BoardAdvisor = { id: string; name: string; email: string; openCases: number };

const NONE = "none";

/**
 * Which advisor looks after each program. Drag a program to another advisor, or use its menu (keyboard and
 * phone). Each move saves straight away; requests still waiting go with the program.
 */
export function ProgramBoard({ programs, advisors }: { programs: BoardProgram[]; advisors: BoardAdvisor[] }) {
  const [shown, move] = useOptimistic(programs, (list, m: { id: string; to: string | null }) => list.map((p) => (p.id === m.id ? { ...p, advisorId: m.to } : p)));
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const nameOf = (id: string | null) => advisors.find((a) => a.id === id)?.name ?? "no advisor";

  function assign(id: string, to: string | null) {
    const p = shown.find((x) => x.id === id);
    if (!p || p.advisorId === to) return;
    setMessage(null);
    start(async () => {
      move({ id, to });
      const r = await setProgramAdvisor(id, to);
      setMessage(r.error ? { ok: false, text: r.error } : { ok: true, text: `${p.name} moved to ${nameOf(to)}.${p.waiting ? ` ${p.waiting === 1 ? "Its waiting request went" : `Its ${p.waiting} waiting requests went`} too.` : ""}` });
    });
  }

  const columns: { id: string; title: string; sub: string; list: BoardProgram[] }[] = [
    ...advisors.map((a) => ({ id: a.id, title: a.name, sub: `${a.openCases} open ${a.openCases === 1 ? "case" : "cases"}`, list: shown.filter((p) => p.advisorId === a.id) })),
    { id: NONE, title: "No advisor", sub: "Any advisor can take these requests", list: shown.filter((p) => !p.advisorId || !advisors.some((a) => a.id === p.advisorId)) },
  ];
  const drop = (e: DragEvent, col: string) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) assign(id, col === NONE ? null : col); };

  return (
    <div className="space-y-3">
      <div aria-live="polite" className="min-h-6">
        {message ? <p role={message.ok ? "status" : "alert"} className={cn("flex items-center gap-1.5 text-[14px]", message.ok ? "text-success" : "text-danger")}>{message.ok ? <CheckCircleFilled className="size-4" /> : <AlertFilled className="size-4" />}{message.text}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {columns.map((col) => (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => { e.preventDefault(); setOver(col.id); }}
            onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
            onDrop={(e) => drop(e, col.id)}
            className={cn("flex flex-col rounded-lg p-3 transition-colors", over === col.id ? "bg-accent-subtle shadow-[inset_0_0_0_2px_var(--accent)]" : col.id === NONE ? "bg-fill-1" : "bg-surface shadow-[inset_0_0_0_1px_var(--separator-strong)]")}
          >
            <header className="mb-2.5 flex items-center gap-2.5 px-1">
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", col.id === NONE ? "bg-surface text-label-3" : "bg-accent-subtle text-accent-ink")}><UserFilled className="size-4" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{col.title}</span><span className="block text-[12.5px] text-label-2">{col.sub} · {col.list.length} {col.list.length === 1 ? "program" : "programs"}</span></span>
            </header>
            <ul className="flex min-h-16 flex-1 flex-col gap-2">
              {col.list.map((p) => (
                <li
                  key={p.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }}
                  className="group flex cursor-grab items-start gap-2 rounded-md bg-surface px-2.5 py-2.5 shadow-[inset_0_0_0_1px_var(--separator),var(--elev-1)] active:cursor-grabbing"
                >
                  <GripVertical aria-hidden className="mt-0.5 size-4 shrink-0 text-label-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium leading-[19px]">{p.name}</span>
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] text-label-2">{p.code}{p.waiting ? ` · ${p.waiting} waiting` : ""}</span>
                      <label>
                        <span className="sr-only">Advisor for {p.name}</span>
                        <select
                          value={p.advisorId && advisors.some((a) => a.id === p.advisorId) ? p.advisorId : NONE}
                          onChange={(e) => assign(p.id, e.target.value === NONE ? null : e.target.value)}
                          className="h-7 max-w-[10rem] rounded-full bg-fill-1 px-2.5 text-[12.5px] font-medium hover:bg-fill-2 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          {advisors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                          <option value={NONE}>No advisor</option>
                        </select>
                      </label>
                    </span>
                  </span>
                </li>
              ))}
              {!col.list.length ? <li className="flex flex-1 items-center justify-center rounded-md border-2 border-dashed border-[var(--separator-strong)] px-3 py-4 text-center text-[13px] text-label-2">Drop a program here</li> : null}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
