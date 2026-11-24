import Link from "next/link";
import { LogoTile } from "@/components/ui/logo";
import { cn } from "@/lib/cn";

/** The PLAR logo with the product name. Not a TRU logo (branding pending TRU guidelines). */
export function BrandMark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-semibold tracking-[-0.015em] text-label", className)}>
      <LogoTile />
      <span className="text-[15px]">
        PLAR <span className="font-medium text-label-2">Platform</span>
      </span>
    </Link>
  );
}
