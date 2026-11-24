// A stand-in for the AI service, for testing the pages without calling a model. It answers any JSON schema with
// placeholder content that says what it is. Usage: npm run mock-ai, with AI_TEST_URL=http://localhost:3199 in web/.env.development.local
import { createServer } from "node:http";

type Schema = { type: string; enum?: string[]; items?: Schema; properties?: Record<string, Schema> };
const keys = (text: string, re: RegExp) => [...new Set([...text.matchAll(re)].map((m) => m[1]))];

function fill(s: Schema, name: string, input: string, i = 0): unknown {
  if (s.enum) return s.enum[i % s.enum.length];
  if (s.type === "integer") return 3;
  if (s.type === "object") return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, fill(v, k, input, i)]));
  if (s.type === "array") {
    const n = name === "criteria" ? Math.max(1, keys(input, /^(?:- )?(\d{4}-\d+|C\d) /gm).length) : name === "items" ? Math.max(1, keys(input, /^(\w+): [A-Z]/gm).length) : name === "comments" ? 8 : name === "assessors" ? keys(input, /Assessor ([0-9a-f]{8}):/g).length : 2;
    return Array.from({ length: n }, (_, j) => fill(s.items!, name, input, j));
  }
  if (name === "code" || name === "criterion_code") return keys(input, /(?:^|\[|- )(\d{4}-\d+|C\d)\b/gm)[i] ?? "";
  if (name === "key") return keys(input, /^(\w+): [A-Z]/gm)[i] ?? "cover";
  if (name === "name") return `Assessor ${keys(input, /Assessor ([0-9a-f]{8}):/g)[i] ?? ""}`;
  if (name === "quote") return "";
  return `Placeholder from the test stand-in (${name}${i ? ` ${i + 1}` : ""}). No model was called. This text only checks that the page shows a full answer properly.`;
}

createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    res.setHeader("Content-Type", "application/json");
    if (req.url?.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "test/stand-in", name: "Test stand-in", context_length: 1000, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["structured_outputs"], architecture: { output_modalities: ["text"] } }] }));
    const q = JSON.parse(body) as { messages: { content: string }[]; response_format: { json_schema: { schema: Schema; name: string } }; provider?: { data_collection?: string } };
    const private_ = q.provider?.data_collection === "deny";
    const out = fill(q.response_format.json_schema.schema, "", q.messages[1].content);
    res.end(JSON.stringify(private_ ? { model: "test stand-in", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 0, completion_tokens: 0, cost: 0 } } : { error: { message: "data_collection must be deny" } }));
  });
}).listen(3199, "127.0.0.1", () => console.log("AI stand-in on http://localhost:3199"));
