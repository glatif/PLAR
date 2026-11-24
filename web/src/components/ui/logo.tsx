import { cn } from "@/lib/cn";
import { logoPaths } from "@/components/ui/logo-paths";

/** The PLAR mark: an open book with a star above it. One colour, taken from the text colour around it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="30 30 452 452" fill="currentColor" aria-hidden className={className}>
      {logoPaths.map((d) => <path key={d.slice(0, 24)} d={d} fillRule="evenodd" />)}
    </svg>
  );
}

/** The mark in white on its tangerine tile. */
export function LogoTile({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-linear-to-br from-tangerine-500 via-[#da610f] to-tangerine-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_6px_-1px_rgba(194,85,10,0.45)]", className)}>
      <LogoMark className="size-[80%]" />
    </span>
  );
}
