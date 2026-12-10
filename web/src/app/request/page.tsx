import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { RequestForm } from "@/components/flow/request-form";
import { loadCatalog } from "@/lib/flow/catalog";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Start a PLAR request", description: "Ask TRU Open Learning for credit for what you've learned outside university." };

const next = [
  ["Send this form", "It goes straight to the PLAR advisor for your program."],
  ["Your advisor gets in touch", "They read your request and email you the details to sign in. We set up your account."],
  ["Check your program has room", "Your advisor confirms the credit fits your program before anything else."],
  ["A short readiness check", "You answer a few questions and add your resume, then build your portfolio with your advisor's help."],
];

/** The form needs the program and course lists, read per request. */
async function Form() {
  return <RequestForm {...await loadCatalog(await createClient())} />;
}

export default function RequestPage() {
  return (
    <main id="main" className="hero-glow flex flex-1 flex-col items-center px-4 py-12 sm:py-16">
      <BrandMark className="mb-8" />
      <div className="grid w-full max-w-5xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative rounded-xl bg-surface p-6 shadow-3 sm:p-8">
          <h1 className="font-serif text-[32px] font-semibold leading-[38px] tracking-[-0.022em]">Start a PLAR request</h1>
          <p className="mb-7 mt-2 text-[15.5px] leading-[23px] text-label-2">
            Prior Learning Assessment and Recognition gives university credit for what you&rsquo;ve learned through work and life. Tell us who you are and what you&rsquo;d like credit for. It takes about five minutes.
          </p>
          <Suspense fallback={<div aria-hidden className="h-96 animate-pulse rounded-md bg-fill-1" />}><Form /></Suspense>
        </div>
        <aside aria-labelledby="next-heading" className="rounded-xl bg-surface p-6 shadow-1">
          <h2 id="next-heading" className="text-[17px] font-semibold">What happens next</h2>
          <ol className="mt-4 space-y-4">
            {next.map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-[13px] font-semibold text-accent-ink">{i + 1}</span>
                <span><span className="block text-[15px] font-medium">{title}</span><span className="block text-[14px] leading-[20px] text-label-2">{text}</span></span>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-separator pt-4 text-[14px] leading-[20px] text-label-2">Already have an account? <Link href="/sign-in" className="font-medium text-accent-text hover:underline">Sign in</Link></p>
        </aside>
      </div>
      <Link href="/" className="mt-8 rounded-full px-3 py-1.5 text-[14px] font-medium text-accent-text transition-colors hover:bg-accent-subtle">Back to home</Link>
    </main>
  );
}
