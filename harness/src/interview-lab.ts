// Admin → Interview lab, end to end, with real Gemini calls: reads Alex Morgan's resume, then holds the
// two-minute conversation with a spoken answer played into Chrome as a fake microphone (made with macOS `say`).
// Usage: npm run interview-lab [-- --full]        PLAR_APP_URL=… to test a deployed copy.
// By default it ends after one answer and the follow-up, then grades (about 3 cents). --full lets the two minutes run out.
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

const full = process.argv.includes("--full");
const shots = process.env.LAB_SHOTS; // a folder: screenshots of the briefing and the call
let failed = 0;
const ok = (text: string, pass: boolean, detail = "") => { if (!pass) failed += 1; console.log(`  ${pass ? "✓" : "✗"} ${text}${detail ? `  (${detail})` : ""}`); };

const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${answerWav()}`, "--autoplay-policy=no-user-gesture-required"]);
const page = await as(browser, "admin");
await page.context().grantPermissions(["microphone", "camera"], { origin: APP });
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

console.log("\nThe interview");
await page.locator("main select").nth(1).selectOption(full ? "2" : "5");
t = Date.now();
await page.getByRole("button", { name: "Start the interview" }).click();
const briefing = page.getByRole("dialog", { name: "Before the interview" });
await briefing.waitFor({ timeout: 15_000 });
ok("a briefing comes first, saying it's an AI interview", /AI-based interview/.test(await briefing.innerText()) && /It lasts \d+ minutes/.test(await briefing.innerText()));
if (shots) await page.screenshot({ path: `${shots}/lab-briefing.png` });
t = Date.now();
const begin = page.getByRole("button", { name: "I'm ready, begin" });
ok("the integrity notice is shown, and begin waits for the tick box", /keys you press and mouse clicks/.test(await page.getByRole("group", { name: "Integrity notice" }).innerText()) && (await begin.isDisabled()));
await page.getByRole("checkbox").check();
await begin.click();
await page.locator('section[aria-label="Interview call"]').waitFor({ timeout: 20_000 });
ok("connected", true, `${((Date.now() - t) / 1000).toFixed(1)} s`);
const call = page.locator('section[aria-label="Interview call"]');
ok("the call is full screen: the student in the centre, the interviewer small at the top right", (await call.getByText("Recording").count()) > 0 && (await call.locator("video").count()) === 1 && (await call.getByText("AI interviewer").count()) === 1);
const transcript = page.locator('[aria-label="Transcript"]');
await transcript.getByText("Interviewer:").first().waitFor({ timeout: 15_000 });
ok("the interviewer speaks first", true, `first words after ${((Date.now() - t) / 1000).toFixed(1)} s`);
if (!full) { await page.waitForTimeout(5000); ok("it says how long the interview is", /5 minutes|five minutes/i.test(await transcript.innerText())); if (shots) await page.screenshot({ path: `${shots}/lab-call.png` }); }
if (!full) {
  // Wait for the answer and the interviewer's reply to it, then end.
  await transcript.getByText(/Student:/).first().waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => { const p = [...document.querySelectorAll('[aria-label="Transcript"] p')].map((e) => e.textContent ?? ""); const i = p.findIndex((x) => x.startsWith("Student:")); return i >= 0 && p.slice(i + 1).some((x) => x.startsWith("Interviewer:") && x.length > 40); }, null, { timeout: 60_000 });
  await page.waitForTimeout(4000);
  // Some page activity for the log: a key and a click on the call screen.
  await page.keyboard.press("KeyQ");
  await page.mouse.click(40, 300);
  // Copy or paste is never needed: a gentle reminder shows, and goes when dismissed.
  await page.keyboard.press(process.platform === "darwin" ? "Meta+KeyV" : "Control+KeyV");
  const reminder = page.getByLabel("Reminder");
  await reminder.waitFor({ timeout: 3000 }).catch(() => {});
  ok("pasting shows a gentle reminder", /quick reminder.*copy or paste/i.test((await reminder.innerText().catch(() => "")).replace(/\s+/g, " ")), (await reminder.innerText().catch(() => "")).replace(/\s+/g, " "));
  if (shots) await page.screenshot({ path: `${shots}/lab-reminder.png` });
  await reminder.getByRole("button", { name: "OK" }).click().catch(() => {});
  // Drop the connection (development builds only), as Google does after about ten minutes: the call should carry on.
  if (await page.evaluate(() => typeof (window as { __labDrop?: () => void }).__labDrop === "function")) {
    await page.evaluate(() => (window as unknown as { __labDrop: () => void }).__labDrop());
    await page.waitForTimeout(6000);
    ok("after a dropped connection, the call carries on", (await call.count()) === 1 && !(await page.getByText(/couldn't be resumed/).count()));
  }
  await page.getByRole("button", { name: "End interview" }).click();
}
await page.getByText(/^Finished/).waitFor({ timeout: 200_000 });
const total = (Date.now() - t) / 1000;
await page.locator("main video[controls]").waitFor({ timeout: 10_000 }).catch(() => {});
await page.getByText(/^Saved to Past interviews/).waitFor({ timeout: 30_000 }).catch(() => {});
ok("the call was recorded and saved", (await page.locator("main video[controls]").count()) === 1 && (await page.getByText(/^Saved to Past interviews, with the recording/).count()) === 1, (await page.getByText(/^Saved to Past interviews/).textContent().catch(() => "")) ?? "");
const lines = await transcript.locator("p").allInnerTexts();
const you = lines.filter((l) => l.startsWith("Student:")).join(" ");
const ai = lines.filter((l) => l.startsWith("Interviewer:"));
console.log(lines.map((l) => `    ${l}`).join("\n"));
ok("it heard the answer", /book|bike|database|phone/i.test(you));
ok("the interviewer followed up", ai.length >= 2, `${ai.length} turns`);
if (full) ok("it ended by itself, on time", total <= 160, `${total.toFixed(0)} s from start`);
ok("no praise or judging", !ai.some((l) => /great (answer|point|example)|excellent|impressive|perfect|practical approach|good approach/i.test(l)));
ok("no placeholders in the captions", !lines.some((l) => /<[^>]+>/.test(l)));

console.log("\nGrading");
t = Date.now();
await page.getByRole("button", { name: "Grade the interview" }).click();
const feedback = page.locator('section[aria-label="Feedback"]');
await feedback.waitFor({ timeout: 120_000 });
const fb = (await feedback.innerText()).replace(/\s+/g, " ");
console.log(`    ${fb}`);
ok("feedback came back", /Strong|Adequate|Thin|Too short/.test(fb), `${((Date.now() - t) / 1000).toFixed(1)} s`);
ok("it covers each planned question", (await feedback.locator("li").count()) >= 3);
ok("it's short", fb.length < 2600, `${fb.length} characters`);
ok("the grader watched the video", fb.includes("watched the video"));
ok("delivery and integrity are there", fb.includes("Delivery") && fb.includes("Integrity"));
const meters = feedback.getByRole("meter");
ok("five integrity meters, each scored 0 to 5", (await meters.count()) === 5, (await meters.evaluateAll((m) => m.map((x) => `${x.getAttribute("aria-label")} ${x.getAttribute("aria-valuetext")}`))).join(" · "));
if (shots) await feedback.getByRole("group", { name: "Integrity signals" }).screenshot({ path: `${shots}/lab-signals.png` });
const words = fb.replace(/Practice only.*?· [\d.]+ s/, "");
ok("it writes about the student, not to them", !/\b(you|your|you're|you've)\b/i.test(words), words.match(/[^.]*\b(you|your)\b[^.]*/i)?.[0] ?? "");
const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Transcript and feedback" }).click()]);
const saved = readFileSync(await file.path(), "utf8");
ok("the download has the transcript and the feedback", /\] Student: /.test(saved) && !/You: /.test(saved) && /FEEDBACK/.test(saved) && /Grade: /.test(saved) && /Integrity: /.test(saved));

console.log("\nPast interviews");
await page.reload();
await page.waitForSelector("h1");
await page.getByRole("button", { name: /^Past interviews/ }).click();
const past = page.locator('section[aria-label="Past interviews"]');
await past.waitFor();
const before = await past.locator(":scope > ul > li").count();
await past.locator(":scope > ul > li").first().locator("button").first().click();
const first = past.locator(":scope > ul > li").first();
const used = (await first.getByText(/^Live call: about/).first().textContent().catch(() => "")) ?? "";
const act = (await first.locator("summary", { hasText: "Page activity:" }).first().textContent().catch(() => "")) ?? "";
ok("the page activity was logged", /[1-9]\d* keys/.test(act) && /[1-9]\d* clicks/.test(act), act);
console.log(`    ${used}`);
ok("Gemini's token use was recorded", /Live call: about \$\d/.test(used), (await first.locator("li").allInnerTexts().catch(() => [])).filter((l) => /^\d\./.test(l)).join(" | "));
ok("the interview is listed, with its recording and feedback", (await first.locator("video").count()) === 1 && (await first.locator('section[aria-label="Feedback"]').count()) === 1, `${before} saved`);
await first.getByRole("button", { name: "Delete completely" }).click();
await page.waitForFunction((n) => document.querySelectorAll('section[aria-label="Past interviews"] > ul > li').length === n - 1 || (n === 1 && !document.querySelector('section[aria-label="Past interviews"] ul')), before, { timeout: 20_000 }).catch(() => {});
ok("Delete completely removes it", (await page.locator('section[aria-label="Past interviews"] > ul > li').count()) === before - 1);
await browser.close();
if (problems.length) console.log(`\nBrowser errors:\n  ${[...new Set(problems)].join("\n  ")}`);
console.log(failed ? `\n${failed} failed` : "\nThe interview lab passed");
process.exit(failed || problems.length ? 1 : 0);
