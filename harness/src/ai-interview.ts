// The student's AI interview, end to end, on a synthetic demo case at the interview step (default PLAR-2026-029,
// Elena Marin): the advisor opens it, the student starts it, the ID check runs on Chrome's fake camera, and then
// either the failure path (explain, the advisor reopens) or, with --pass, the call itself.
//
//   npm run ai-interview                 failure path: real AI ID check on the fake camera (about 1 cent)
//   npm run ai-interview -- --pass       the call: needs the dev server started with INTERVIEW_ID_CHECK=skip
//                                        (development only), talks for about 75 s, then the assessor loads it
//
// It changes the case: snapshot it first (Admin → Testing) and load the snapshot afterwards.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, Page } from "playwright";
import { APP, as, launch, problems } from "./lib/browser.js";
import { DEMO_PASSWORD } from "./fixtures.js";

const REF = process.env.PLAR_CASE ?? "PLAR-2026-029";
const STUDENT = process.env.PLAR_STUDENT ?? "elena.marin@students.demo.test";
const pass = process.argv.includes("--pass");
let failed = 0;
const ok = (text: string, good: boolean, detail = "") => { if (!good) failed += 1; console.log(`  ${good ? "✓" : "✗"} ${text}${detail ? `  (${detail})` : ""}`); };
const body = async (p: Page) => (await p.locator("main").innerText()).replace(/\s+/g, " ");

const ANSWER = "Sure. At the food bank I rebuilt the volunteer schedule after we kept running short on Saturdays. I learned to ask the volunteers first instead of guessing, and I've used that with every team since.";
function answerWav() {
  const dir = mkdtempSync(join(tmpdir(), "plar-ai-"));
  execFileSync("say", ["-o", join(dir, "a.aiff"), ANSWER]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@24000", "-c", "1", join(dir, "a.aiff"), join(dir, "a.wav")]);
  const wav = readFileSync(join(dir, "a.wav"));
  const at = wav.indexOf("data") + 8;
  const quiet = (s: number) => Buffer.alloc(s * 24000 * 2);
  const pcm = Buffer.concat([quiet(12), wav.subarray(at), quiet(240)]);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(24000, 24); head.writeUInt32LE(48000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const out = join(dir, "answer.wav");
  writeFileSync(out, Buffer.concat([head, pcm]));
  return out;
}

/** A signed-in page for any synthetic account (demo password). */
async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.grantPermissions(["microphone", "camera"], { origin: APP });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("dialog", (d) => void d.accept());
  page.on("pageerror", (e) => problems.push(`${email}: ${e.message.slice(0, 200)}`));
  await page.goto(`${APP}/sign-in`);
  await page.fill("#email", email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForURL(/\/workspace\//);
  return page;
}

const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${answerWav()}`, "--autoplay-policy=no-user-gesture-required"]);
const advisor = await as(browser, "advisor");
const student = await signIn(browser, STUDENT);

{
  console.log(`\nThe advisor opens the AI interview (${REF})`);
  await advisor.goto(`${APP}/workspace/advisor/cases/${REF}?tab=interview`);
  await advisor.getByText(/Change how the interview happens|Set up the interview|The student takes it on their portal/).first().waitFor();
  if (await advisor.getByRole("button", { name: "Open the AI interview" }).isVisible().catch(() => false)) {
    await advisor.getByLabel("Length").first().selectOption("30");
    await advisor.getByRole("button", { name: "Open the AI interview" }).click();
  }
  await advisor.getByText("The student takes it on their portal").waitFor();
  ok("it opens, replacing the booking", /Window/.test(await body(advisor)));
}

console.log("\nThe student starts it");
await student.goto(`${APP}/workspace/student/interview`);
await student.getByText(/Take it by/).first().waitFor();
await student.waitForLoadState("networkidle").catch(() => {});
ok("the student sees the window", /Take it by/.test(await body(student)));
const start = student.getByRole("button", { name: "Start my interview" });
const resumed = pass && (await student.getByRole("button", { name: "Go to the briefing" }).isVisible().catch(() => false));
if (await start.isVisible().catch(() => false)) await start.click();
if (!resumed) {
// Which photos are asked for depends on the checks switched on (Admin → AI settings).
const first = student.getByRole("button", { name: "Take the photo" }).or(student.getByRole("button", { name: "Go to the briefing" })).first();
await first.waitFor({ timeout: 60_000 });
if (await student.getByRole("button", { name: "Take the photo" }).isVisible().catch(() => false)) {
  ok("a face photo first", /Look at the camera/.test(await body(student)));
  await student.waitForTimeout(1500);
  await student.getByRole("button", { name: "Take the photo" }).click();
  await student.getByText(/Hold up the front of your physical ID|Is it clear\?/).first().waitFor().catch(() => {});
  const card = /physical ID/.test(await body(student));
  console.log(`  (${card ? "photo ID check on" : "face photo only: same-person check on"})`);
  if (card) { await student.waitForTimeout(800); await student.getByRole("button", { name: "Take the photo" }).click(); }
  await student.getByRole("button", { name: card ? "Check my ID" : "Use this photo" }).click();
  const t = Date.now();
  await student.getByText(/Identity confirmed|Ready when you are|your photos are taken|couldn.t confirm your identity/).first().waitFor({ timeout: 90_000 });
  console.log(`  (checked in ${((Date.now() - t) / 1000).toFixed(1)} s)`);
} else console.log("  (no photos: the checks are off)");
}
const said = await body(student);

if (!pass) {
  ok("the fake camera doesn't pass", /couldn.t confirm your identity/.test(said));
  ok("it says why", /Here.s why/.test(said), said.match(/Here.s why:(.{0,200})/)?.[1]?.trim());
  ok("a retake is offered", /Retake the photos \(2 tries left\)/.test(said));
  await student.getByLabel("Something we should know?").fill("Testing with a synthetic account: my card is at home.");
  await student.getByRole("button", { name: "Send and ask to reschedule" }).click();
  await student.getByText("Your advisor has your note").waitFor();
  ok("the student asks to reschedule", true);

  console.log("\nThe advisor reads the note and reopens it");
  await advisor.goto(`${APP}/workspace/advisor/cases/${REF}?tab=interview`);
  await advisor.getByText("The student wrote").first().waitFor().catch(() => {});
  ok("the advisor sees the note", /Testing with a synthetic account/.test(await body(advisor)));
  ok("and the check's result, without the card's other details", /Didn.t pass/.test(await body(advisor)) && !/address|eye/i.test(await body(advisor)));
  await advisor.getByRole("button", { name: "Reopen the interview" }).click();
  await advisor.getByText(/Reopened/).first().waitFor();
  await student.goto(`${APP}/workspace/student/interview`);
  await student.getByRole("button", { name: "Start my interview" }).waitFor();
  ok("the student can start again", await student.getByRole("button", { name: "Start my interview" }).isEnabled());
} else {
  ok("the student can go on to the interview", /Identity confirmed|Ready when you are|your photos are taken/.test(said));
  if (/your photos are taken/.test(said)) ok("with the check not enforced, no score or reasons are shown", !/%|Here.s why|couldn.t/.test(said));
  console.log("\nThe call");
  await student.getByRole("button", { name: "Go to the briefing" }).click();
  await student.getByRole("checkbox").check();
  await student.getByRole("button", { name: "I'm ready, begin" }).click();
  await student.getByText("Recording", { exact: true }).waitFor({ timeout: 30_000 });
  ok("the call is live", true);
  await student.waitForTimeout(75_000);
  const asked = await student.locator("text=The interviewer asks").locator("..").innerText().catch(() => "");
  ok("the interviewer speaks", asked.length > 30, asked.replace(/\s+/g, " ").slice(0, 160));
  await student.getByRole("button", { name: "End interview" }).click();
  await student.getByText("Thank you. Your interview is done.").waitFor({ timeout: 60_000 });
  ok("saved", true);

  console.log("\nThe assessor watches it");
  const chair = await as(browser, "assessor");
  await chair.goto(`${APP}/workspace/assessor/cases/${REF}?tab=interview`);
  ok("the assessor sees it was taken", /AI interview taken/.test(await body(chair)));
  await chair.getByRole("button", { name: "Load the recording" }).click();
  await chair.locator("video[data-interview-video]").waitFor({ timeout: 60_000 });
  const secs = await chair.locator("video[data-interview-video]").evaluate((v: HTMLVideoElement) => new Promise<number>((r) => { if (v.readyState >= 1) r(v.duration); else v.onloadedmetadata = () => r(v.duration); setTimeout(() => r(-1), 8000); }));
  ok("the recording loads from its parts", secs !== 0, `${Number.isFinite(secs) ? secs.toFixed(0) : "streamed"} s`);
  await chair.getByText(/^Transcript \(/).click();
  ok("with the transcript", /Interviewer:/.test(await body(chair)));
  const who = (await body(chair)).match(/(No photo ID check.{0,120}|Same person throughout.{0,160})/g);
  console.log(`  ${who?.join("\n  ") ?? "(no identity notes)"}`);
}

if (problems.length) { console.log("\nBrowser errors:"); for (const p of problems) console.log(`  ${p}`); }
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
