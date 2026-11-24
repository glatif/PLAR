import { Bars, Columns, RatingSplit, Tiles } from "@/components/flow/charts";
import { PageHeader, Panel } from "@/components/flow/ui";
import { featureInfo, type FeatureKey } from "@/lib/ai/types";
import { listCases } from "@/lib/flow/case";
import { createClient } from "@/lib/supabase/server";
import type { RoleSlug } from "@/lib/roles";
import { formatDate, plural, stageMeta, stageOrder, type CaseStage } from "@/lib/format";

const DAY = 86_400_000;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export async function InsightsPage({ role }: { role: RoleSlug }) {
  const db = await createClient();
  const [cases, { data: awards }, { data: finals }, { data: criteria }, { data: events }, { data: runs }] = await Promise.all([
    listCases(db),
    db.from("case_awards").select("case_id, final_lower, final_upper, recommended_lower, recommended_upper, decided_at"),
    db.from("final_ratings").select("criterion_id, value_lower, value_upper"),
    db.from("criteria").select("id, title, kind, position").eq("kind", "competency").order("position"),
    db.from("case_events").select("case_id, kind, occurred_at").order("occurred_at").limit(5000),
    db.from("ai_runs").select("feature, human_action, status"),
  ]);
  const open = cases.filter((c) => c.stage !== "closed");
  const released = cases.filter((c) => c.released_at);
  const weeksToResult = released.map((c) => (Date.parse(c.released_at!) - Date.parse(c.started_on)) / DAY / 7);
  const byCase = new Map(cases.map((c) => [c.id, c]));
  const given = (awards ?? []).filter((a) => a.decided_at && byCase.get(a.case_id)?.released_at);
  const credits = given.reduce((n, a) => n + (a.final_lower ?? 0) + (a.final_upper ?? 0), 0);
  const asked = given.reduce((n, a) => { const c = byCase.get(a.case_id)!; return n + c.requested_lower + c.requested_upper; }, 0);
  const declined = cases.filter((c) => c.closed_reason && c.closed_reason !== "completed");

  // Weeks, oldest first.
  // eslint-disable-next-line react-hooks/purity -- a server component: once per request
  const now = Date.now();
  const weeks = Array.from({ length: 12 }, (_, i) => now - (11 - i) * 7 * DAY);
  const inWeek = (iso: string | null | undefined, end: number) => { if (!iso) return false; const t = Date.parse(iso); return t > end - 7 * DAY && t <= end; };
  const flow = weeks.map((w) => ({ label: formatDate(new Date(w - 6 * DAY).toISOString()), a: cases.filter((c) => inWeek(`${c.started_on}T12:00:00Z`, w)).length, b: released.filter((c) => inWeek(c.released_at, w)).length }));

  // How long each stage takes: from the first entry of one stage to the first entry of the next.
  const firsts = new Map<string, Map<CaseStage, number>>();
  for (const e of events ?? []) {
    if (!stageOrder.includes(e.kind as CaseStage)) continue;
    const m = firsts.get(e.case_id) ?? new Map();
    if (!m.has(e.kind)) m.set(e.kind as CaseStage, Date.parse(e.occurred_at));
    firsts.set(e.case_id, m);
  }
  const spans = stageOrder.filter((s) => s !== "closed").map((s, i, list) => {
    const xs: number[] = [];
    for (const m of firsts.values()) { const a = m.get(s); const next = list.slice(i + 1).map((n) => m.get(n)).find(Boolean); if (a && next && next >= a) xs.push((next - a) / DAY); }
    return { label: stageMeta[s].label, value: Math.round(median(xs)), note: plural(xs.length, "case"), count: xs.length };
  }).filter((s) => s.count && s.label !== "Credit entry");

  const split = (criteria ?? []).map((k) => {
    const vs = (finals ?? []).filter((f) => f.criterion_id === k.id).flatMap((f) => [f.value_lower, f.value_upper]);
    return { label: k.title, I: vs.filter((v) => v === "I").length, S: vs.filter((v) => v === "S").length, O: vs.filter((v) => v === "O").length };
  });
  const ai = Object.entries(Object.groupBy(runs ?? [], (r) => r.feature)).map(([f, l]) => ({ label: featureInfo[f as FeatureKey]?.label ?? f, value: l?.length ?? 0, note: `${l?.filter((r) => r.human_action === "used" || r.human_action === "edited").length} used, ${l?.filter((r) => r.human_action === "dismissed").length} dismissed` })).sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${role === "manager" ? "PLAR Manager" : "PLAR Director"} · Insights`} title="Insights" lead={`${plural(cases.length, "case")} since ${formatDate(cases.map((c) => c.started_on).sort()[0], { day: "numeric", month: "long", year: "numeric" })}.`} />
      <Tiles items={[
        { label: "Open cases", value: String(open.length), hint: `${cases.length - open.length} closed, ${declined.length} of them before a decision` },
        { label: "Results released", value: String(released.length), hint: `${given.filter((a) => a.final_lower !== a.recommended_lower || a.final_upper !== a.recommended_upper).length} changed from the recommendation` },
        { label: "Median time to a result", value: String(Math.round(median(weeksToResult))), unit: "weeks", hint: "From the first request to release" },
        { label: "Credits awarded", value: String(credits), hint: `${asked} asked for in the same cases` },
      ]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Where cases are"><Bars head={["Stage", "Cases"]} rows={stageOrder.filter((s) => s !== "closed").map((s) => ({ label: stageMeta[s].label, value: open.filter((c) => c.stage === s).length }))} /></Panel>
        <Panel title="Started and released, by week"><Columns rows={flow} series={["Requests started", "Results released"]} /></Panel>
        <Panel title="Median days at each stage"><Bars head={["Stage", "Days"]} unit=" d" rows={spans} /></Panel>
        <Panel title="AI help used"><Bars head={["Feature", "Runs"]} rows={ai} /></Panel>
      </div>
      <Panel title="Final ratings by competency"><RatingSplit rows={split} /></Panel>
    </div>
  );
}
