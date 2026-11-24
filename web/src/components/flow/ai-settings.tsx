"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field, Input, StepForm, Submit } from "@/components/flow/form";
import { Panel } from "@/components/flow/ui";
import { saveAiSettings } from "@/app/workspace/flow-actions";
import { featureInfo, featureKeys } from "@/lib/ai/types";

type Model = { id: string; name: string; context: number; input: number; output: number };
type Settings = { enabled: boolean; model: string; effort: string; features: Record<string, boolean> };
const money = (n: number) => (n === 0 ? "free" : `$${n < 1 ? n.toFixed(2) : n.toFixed(n % 1 ? 2 : 0)}`);

function Toggle({ name, on, label }: { name: string; on: boolean; label: string }) {
  return <span className="relative inline-flex"><input type="checkbox" role="switch" name={name} defaultChecked={on} aria-label={label} className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" /><span className="h-7 w-12 rounded-full bg-fill-2 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-white after:shadow-1 after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-accent" /></span>;
}

export function AiSettingsForm({ settings, models }: { settings: Settings; models: Model[] }) {
  const [model, setModel] = useState(settings.model);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => { const q = query.trim().toLowerCase(); return q ? models.filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(q)).slice(0, 40) : []; }, [query, models]);
  const current = models.find((m) => m.id === model);
  return (
    <StepForm action={saveAiSettings} className="space-y-6">
      <Panel title="Model" aside={<label className="flex items-center gap-3 text-[14px] font-medium">AI buttons<Toggle name="enabled" on={settings.enabled} label="All AI buttons" /></label>}>
        <input type="hidden" name="model" value={model} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-ai-subtle px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--ai-border)]">
          <div><p className="text-[16px] font-semibold">{current?.name ?? model}</p><p className="font-mono text-[12.5px] text-label-2">{model}</p></div>
          <div className="flex flex-wrap gap-2">{current ? <><Badge tone="ai">{money(current.input)} in · {money(current.output)} out, per million tokens</Badge><Badge>{Math.round(current.context / 1000).toLocaleString("en-CA")}K context</Badge></> : null}{model !== settings.model ? <Badge tone="warning">Not saved yet</Badge> : null}</div>
        </div>
        <Field label="Swap the model" hint={models.length ? `${models.length} models on OpenRouter can answer in the form PLAR needs.` : "The model list couldn't be loaded. Type an exact model ID."} className="mt-4"><Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Search by name, or paste company/model" /></Field>
        {query ? (
          <ul className="mt-2 max-h-72 overflow-y-auto rounded-md shadow-[inset_0_0_0_1px_var(--separator)]">
            {shown.map((m) => <li key={m.id}><button type="button" onClick={() => { setModel(m.id); setQuery(""); }} className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-separator px-4 py-2.5 text-left last:border-b-0 hover:bg-surface-2"><span><span className="block text-[14.5px] font-medium">{m.name}</span><span className="block font-mono text-[12px] text-label-2">{m.id}</span></span><span className="text-[13px] text-label-2">{money(m.input)} in · {money(m.output)} out</span></button></li>)}
            {!shown.length ? <li className="px-4 py-3 text-[14px] text-label-2">{/^[\w.-]+\/[\w.:-]+$/.test(query.trim()) ? <button type="button" className="font-medium text-accent-text" onClick={() => { setModel(query.trim()); setQuery(""); }}>Use {query.trim()}</button> : "No model matches."}</li> : null}
          </ul>
        ) : null}
        <fieldset className="mt-5"><legend className="mb-1.5 text-[14px] font-[550]">How hard it thinks</legend><div className="flex flex-wrap gap-2">{([["low", "Quick"], ["medium", "Balanced"], ["high", "Thorough"]] as const).map(([v, l]) => <label key={v} className="inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--separator-strong)] has-[:checked]:bg-accent has-[:checked]:text-on-accent has-[:checked]:shadow-none"><input type="radio" name="effort" value={v} defaultChecked={settings.effort === v} className="sr-only" />{l}</label>)}</div></fieldset>
      </Panel>
      <Panel title="Features">
        <ul className="divide-y divide-separator">
          {featureKeys.map((k) => (
            <li key={k} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
              <input type="hidden" name="feature_keys" value={k} />
              <span><span className="flex flex-wrap items-center gap-2 text-[15px] font-medium">{featureInfo[k].label}<Badge>{featureInfo[k].who}</Badge>{k === "rating_check" ? <Badge tone="warning">Not confirmed by the department</Badge> : null}</span><span className="mt-0.5 block text-[13.5px] leading-[19px] text-label-2">{featureInfo[k].about}</span></span>
              <Toggle name={`feature_${k}`} on={Boolean(settings.features[k])} label={featureInfo[k].label} />
            </li>
          ))}
        </ul>
      </Panel>
      <Submit>Save AI settings</Submit>
    </StepForm>
  );
}
