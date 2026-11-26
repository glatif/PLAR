// Admin → Interview lab, end to end, with real Gemini calls: reads Alex Morgan's resume, then holds the
// two-minute conversation with a spoken answer played into Chrome as a fake microphone (made with macOS `say`).
// Usage: npm run interview-lab        PLAR_APP_URL=… to test a deployed copy. Costs a few cents.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP, as, launch, problems } from "./lib/browser.js";

const ANSWER =
  "Sure. When I built the booking site for my friend's bike shop, the hardest part was double bookings. Two people could book the same time slot. " +
  "I learned to lock the slot in the database while someone was paying, and I tested it by booking from two phones at once. Since then I check for that in every booking system I build.";

/** A WAV of 24 kHz mono speech: 9 s of quiet while the interviewer opens, the answer, then quiet to listen. */
function answerWav() {
  const dir = mkdtempSync(join(tmpdir(), "plar-lab-"));
  execFileSync("say", ["-o", join(dir, "a.aiff"), ANSWER]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@24000", "-c", "1", join(dir, "a.aiff"), join(dir, "a.wav")]);
  const wav = readFileSync(join(dir, "a.wav"));
  const at = wav.indexOf("data") + 8;
  const quiet = (s: number) => Buffer.alloc(s * 24000 * 2);
  const pcm = Buffer.concat([quiet(9), wav.subarray(at), quiet(150)]);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(24000, 24); head.writeUInt32LE(48000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const out = join(dir, "answer.wav");
  writeFileSync(out, Buffer.concat([head, pcm]));
  return out;
}

let failed = 0;
const ok = (text: string, pass: boolean, detail = "") => { if (!pass) failed += 1; console.log(`  ${pass ? "✓" : "✗"} ${text}${detail ? `  (${detail})` : ""}`); };

const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${answerWav()}`, "--autoplay-policy=no-user-gesture-required"]);
const page = await as(browser, "admin");
await page.context().grantPermissions(["microphone"], { origin: APP });
await page.goto(`${APP}/workspace/admin/interview`);
await page.waitForSelector("h1");

console.log("\nReading the resume");
let t = Date.now();
await page.getByRole("button", { name: /Use Alex Morgan/ }).click();
await page.getByText("What the interviewer will ask about").waitFor({ timeout: 60_000 });
const plan = (await page.locator("main").innerText()).replace(/\s+/g, " ");
ok("the plan is ready", true, `${((Date.now() - t) / 1000).toFixed(1)} s`);
const sent = (await page.locator("main pre").textContent()) ?? "";
ok("Alex's name and contact details were taken out", !/Alex|Morgan|416-555|alex\.morgan/i.test(sent), `${sent.length} characters checked`);
ok("questions come from the resume", /bike|booking|Mapleframe|coding club|accessib/i.test(plan));

console.log("\nThe two minutes");
t = Date.now();
await page.getByRole("button", { name: "Start the two minutes" }).click();
await page.getByText(/^(Listening|Speaking)$/).first().waitFor({ timeout: 20_000 });
ok("connected", true, `${((Date.now() - t) / 1000).toFixed(1)} s`);
const transcript = page.locator('[aria-label="Transcript"]');
await transcript.getByText("Interviewer:").first().waitFor({ timeout: 15_000 });
ok("the interviewer speaks first", true, `first words after ${((Date.now() - t) / 1000).toFixed(1)} s`);
await page.getByText(/^Finished/).waitFor({ timeout: 200_000 });
const total = (Date.now() - t) / 1000;
const lines = await transcript.locator("p").allInnerTexts();
const you = lines.filter((l) => l.startsWith("You:")).join(" ");
const ai = lines.filter((l) => l.startsWith("Interviewer:"));
console.log(lines.map((l) => `    ${l}`).join("\n"));
ok("it heard the answer", /book|bike|database|phone/i.test(you));
ok("the interviewer followed up", ai.length >= 2, `${ai.length} turns`);
ok("it ended by itself, on time", total <= 160, `${total.toFixed(0)} s from start`);
ok("no praise or judging", !ai.some((l) => /great|excellent|impressive|perfect|practical approach|good approach/i.test(l)));
ok("no placeholders in the captions", !lines.some((l) => /<[^>]+>/.test(l)));
await browser.close();
if (problems.length) console.log(`\nBrowser errors:\n  ${[...new Set(problems)].join("\n  ")}`);
console.log(failed ? `\n${failed} failed` : "\nThe interview lab passed");
process.exit(failed || problems.length ? 1 : 0);
