import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { ButtonLink } from "@/components/ui/button";
import { AiSparkle, CheckCircleFilled } from "@/components/ui/filled-icons";
import { commitments, journey, roles } from "@/lib/content";

function SectionHeading({ kicker, title, intro }: { kicker: string; title: string; intro?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-accent-text">{kicker}</p>
      <h2 className="text-balance mt-3 font-serif text-[34px] font-semibold leading-[40px] tracking-[-0.025em] sm:text-[44px] sm:leading-[50px]">
        {title}
      </h2>
      {intro ? <p className="text-balance mt-4 text-[17px] leading-[27px] text-label-2">{intro}</p> : null}
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <div className="hero-gradient pointer-events-none absolute inset-x-0 top-0 -z-10 h-[960px] sm:h-[900px]" aria-hidden />
      <SiteHeader />

      <main id="main" className="flex-1">
        {/* Hero: for students. What PLAR is, what it asks of them, and where to start. */}
        <section aria-labelledby="hero-title" className="mx-auto max-w-6xl px-4 pb-24 pt-16 text-center sm:px-6 sm:pt-24 lg:pb-32">
          <p className="flex items-center justify-center gap-3 text-[12px] font-semibold uppercase leading-[20px] tracking-[0.16em] text-accent-text sm:text-[12.5px]">
            <span aria-hidden className="hidden h-px w-10 bg-tangerine-300 sm:block" />
            <span>Thompson Rivers University<span className="hidden sm:inline"> · </span><span className="block sm:inline">Open Learning</span></span>
            <span aria-hidden className="hidden h-px w-10 bg-tangerine-300 sm:block" />
          </p>
          <h1 id="hero-title" className="text-balance mx-auto mt-7 max-w-4xl font-serif text-[38px] font-semibold leading-[44px] tracking-[-0.028em] sm:text-[64px] sm:leading-[70px]">
            Your experience already counts toward your degree.
          </h1>
          <p className="text-balance mx-auto mt-7 max-w-2xl text-[18px] leading-[29px] text-label-2 sm:text-[19.5px] sm:leading-[31px]">
            Prior Learning Assessment and Recognition (PLAR) awards university credit for learning gained through work,
            volunteering and life. Tell us what you would like credit for, and a PLAR advisor will guide you from your
            first question to the credit on your transcript.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/request" size="lg" className="w-full sm:w-auto">
              Start your PLAR request <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
            <ButtonLink href="/sign-in" size="lg" variant="neutral" className="w-full sm:w-auto">
              Sign in
            </ButtonLink>
          </div>
          <p className="mt-4 text-[14px] text-label-2">It takes about five minutes, and you don&rsquo;t need an account to begin.</p>

          <dl className="glass mx-auto mt-16 grid max-w-4xl overflow-hidden rounded-xl text-left sm:grid-cols-3">
            {[
              ["Credit for learning", "Assessed on what you have learned, not on the years you have worked."],
              ["An advisor at every step", "One PLAR advisor guides your portfolio and answers your questions."],
              ["Online, around your life", "Prepare your portfolio online, alongside work and family."],
            ].map(([term, detail], i) => (
              <div key={term} className={`px-6 py-6 sm:px-7 sm:py-7 ${i ? "border-t border-separator sm:border-l sm:border-t-0" : ""}`}>
                <dt className="flex items-center gap-2.5 font-serif text-[18px] font-semibold leading-[24px]">
                  <span aria-hidden className="font-sans text-[12px] font-semibold tabular-nums text-accent-text">0{i + 1}</span>
                  {term}
                </dt>
                <dd className="mt-2 text-[14.5px] leading-[22px] text-label-2">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Journey */}
        <section id="journey" className="scroll-mt-24 border-t border-separator bg-surface py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              kicker="How it works"
              title="The whole journey, in one place."
              intro="Today the process runs across email, Moodle, Word documents and calendars. The platform brings each stage together, with AI helping where the work is repetitive."
            />
            <ol className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {journey.map((step, i) => (
                <li
                  key={step.title}
                  className="flex flex-col rounded-lg bg-surface-2 p-6 shadow-1 transition-[box-shadow,transform] duration-200 ease-calm hover:-translate-y-0.5 hover:shadow-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-sm bg-accent-soft text-accent-text">
                      <step.icon aria-hidden className="size-5" />
                    </span>
                    <span className="font-mono text-[12px] text-label-2">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.015em]">{step.title}</h3>
                  <p className="text-[14px] font-medium text-accent-ink">{step.summary}</p>
                  <p className="mt-3 text-[15px] leading-[22px] text-label-2">{step.detail}</p>
                  {step.ai ? (
                    <p className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[13px] font-medium text-ai">
                      <AiSparkle className="size-3.5" />
                      AI helps: {step.ai}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Roles */}
        <section id="roles" className="scroll-mt-24 py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              kicker="Who it's for"
              title="Built around the people in the process."
              intro="Each person sees exactly what they need, and nothing they shouldn't."
            />
            <div className="mt-16 grid gap-4 md:grid-cols-2">
              {roles.map((role) => (
                <article key={role.slug} className="card flex flex-col gap-5 p-7 sm:flex-row">
                  <span
                    className="flex size-12 shrink-0 items-center justify-center rounded-md text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
                    style={{ background: role.tile }}
                  >
                    <role.icon className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-[20px] font-semibold tracking-[-0.015em]">{role.title}</h3>
                    <p className="mt-1 text-[15px] leading-[22px] text-label-2">{role.blurb}</p>
                    <ul className="mt-4 space-y-2">
                      {role.points.map((point) => (
                        <li key={point} className="flex items-start gap-2 text-[15px] leading-[22px]">
                          <CheckCircleFilled className="mt-0.5 size-4 shrink-0 text-accent" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Trust */}
        <section id="trust" className="scroll-mt-24 px-4 pb-24 sm:px-6">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-xl bg-linear-to-br from-tangerine-950 via-[#4f1f08] to-tangerine-900 px-6 py-16 text-white sm:px-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_70%_at_95%_0%,rgba(245,118,26,0.55),transparent_70%),radial-gradient(40%_50%_at_0%_100%,rgba(194,85,10,0.45),transparent_70%)]"
            />
            <div className="relative">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tangerine-200">Our commitments</p>
              <h2 className="text-balance mt-3 max-w-2xl font-serif text-[34px] font-semibold leading-[40px] tracking-[-0.025em] sm:text-[44px] sm:leading-[50px]">
                AI assists. <em className="font-medium text-tangerine-200">People decide.</em>
              </h2>
              <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {commitments.map((c) => (
                  <div
                    key={c.title}
                    className="rounded-lg bg-white/[0.07] p-6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] backdrop-blur-sm"
                  >
                    <c.icon aria-hidden className="size-6 text-tangerine-300" />
                    <h3 className="mt-4 text-[17px] font-semibold">{c.title}</h3>
                    <p className="mt-2 text-[14px] leading-[21px] text-white/80">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
