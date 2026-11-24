import "server-only";

// One place that talks to OpenRouter. Server only; the key never reaches the browser. Every request asks for
// providers that don't keep or train on the data (data_collection: deny) and that support every parameter we
// send, so the answer follows the JSON schema.

const URL = "https://openrouter.ai/api/v1";

export type AiAnswer = { output: unknown; model: string; tokensIn?: number; tokensOut?: number; cost?: number; ms: number };

export function aiAvailable() {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export async function ask(opts: { model: string; effort: string; system: string; user: string; name: string; schema: Record<string, unknown> }): Promise<AiAnswer> {
  const started = Date.now();
  const res = await fetch(`${URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      response_format: { type: "json_schema", json_schema: { name: opts.name, strict: true, schema: opts.schema } },
      reasoning: { effort: opts.effort, exclude: true },
      max_tokens: 16000,
      provider: { data_collection: "deny", require_parameters: true },
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(110_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as {
    error?: { message?: string };
    model?: string;
    choices?: { finish_reason?: string; message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  } | null;
  if (!res.ok || body?.error) throw new Error(body?.error?.message ?? `The AI service answered ${res.status}`);
  const choice = body?.choices?.[0];
  const text = choice?.message?.content ?? "";
  if (!text) throw new Error(choice?.finish_reason === "length" ? "The answer was cut off. Try a lower thinking level in AI settings." : "The AI service sent an empty answer");
  let output: unknown;
  try {
    output = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new Error("The AI's answer wasn't in the expected form. Run it again, or choose another model.");
  }
  return { output, model: body?.model ?? opts.model, tokensIn: body?.usage?.prompt_tokens, tokensOut: body?.usage?.completion_tokens, cost: body?.usage?.cost, ms: Date.now() - started };
}

export type ModelOption = { id: string; name: string; context: number; input: number; output: number };

/** Text models on OpenRouter that can follow a JSON schema (prices per million tokens). Public list, no key sent. */
export async function listModels(): Promise<ModelOption[]> {
  const res = await fetch(`${URL}/models`, { signal: AbortSignal.timeout(15_000), next: { revalidate: 3600 } }).catch(() => null);
  if (!res?.ok) return [];
  const { data } = (await res.json()) as {
    data: { id: string; name: string; context_length: number; pricing: { prompt: string; completion: string }; supported_parameters?: string[]; architecture?: { output_modalities?: string[] } }[];
  };
  return data
    .filter((m) => m.supported_parameters?.includes("structured_outputs") && m.architecture?.output_modalities?.includes("text") && !m.id.includes(":batch"))
    .map((m) => ({ id: m.id, name: m.name, context: m.context_length, input: Number(m.pricing.prompt) * 1e6, output: Number(m.pricing.completion) * 1e6 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
