// Films the AI interview for the showcase video, with a made-up student (Alex) as the camera and microphone.
// The camera is a canvas drawing a generated photo with a slow drift; the microphone is an audio track that
// plays spoken answers on cue (written to fit the plan's questions, then voiced). Real Gemini calls throughout.
//   PLAR_FILM_OUT=<dir> PLAR_FILM_PHOTO=<jpg> npx tsx src/film-interview.ts
// Steps: reads Alex's resume → writes <out>/plan.json → waits for <out>/answers/map.json and its .wav answers →
// briefing → the call (screencast frames to <out>/cast/), answering each turn, until the interviewer wraps up →
// grades → saves screenshots, the app's own recording (call.webm) and the transcript with feedback.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { DEMO_PASSWORD, demoUsers } from "./fixtures.js";

const APP = process.env.PLAR_APP_URL ?? "http://localhost:3100";
const OUT = process.env.PLAR_FILM_OUT ?? "film-interview";
const PHOTO = process.env.PLAR_FILM_PHOTO ?? "";
const VOICE = process.env.PLAR_FILM_VOICE ?? "Charon";
mkdirSync(join(OUT, "cast"), { recursive: true });
mkdirSync(join(OUT, "answers"), { recursive: true });
const photo = `data:image/jpeg;base64,${readFileSync(PHOTO).toString("base64")}`;

/** Camera: a 1280x720 canvas with the photo, cover-fitted, drifting slowly (a little more while the student talks).
 *  Microphone: an audio track that plays clips on request. Plain script text (tsx rewrites page functions). */
const fakeMedia = (src: string) => `
(() => {
  const img = new Image(); img.src = ${JSON.stringify(src)};
  const actx = new AudioContext({ sampleRate: 48000 });
  const dest = actx.createMediaStreamDestination();
  window.__clips = {}; window.__talking = 0;
  window.__load = async (k, b64) => { const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer; window.__clips[k] = await actx.decodeAudioData(b); return window.__clips[k].duration; };
  window.__say = (k) => new Promise((res) => { actx.resume(); const s = actx.createBufferSource(); s.buffer = window.__clips[k]; s.connect(dest); window.__talking = 1; s.onended = () => { window.__talking = 0; res(true); }; s.start(); });
  const R = MediaRecorder.prototype.start; MediaRecorder.prototype.start = function (...a) { window.__recStart = Date.now(); return R.apply(this, a); };
  const hide = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.head.append(st); };
  if (document.head) hide(); else document.addEventListener("DOMContentLoaded", hide);
  const md = navigator.mediaDevices;
  md.enumerateDevices = async () => [{ kind: "videoinput", deviceId: "film", groupId: "film", label: "Film camera" }, { kind: "audioinput", deviceId: "film-mic", groupId: "film", label: "Film microphone" }];
  let stream;
  md.getUserMedia = async () => {
    if (stream) return new MediaStream([...stream.getTracks()].map((t) => t.clone()));
    const canvas = document.createElement("canvas"); canvas.width = 1280; canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const t0 = performance.now(); let talk = 0;
    const draw = () => {
      const t = (performance.now() - t0) / 1000;
      talk += ((window.__talking ? 1 : 0) - talk) * 0.05;
      if (img.complete && img.naturalWidth) {
        const z = 1.06 + 0.012 * Math.sin(t * 0.21) + 0.004 * talk * Math.sin(t * 2.3);
        const c = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight) * z;
        const dx = 10 * Math.sin(t * 0.17) + 3 * talk * Math.sin(t * 1.7), dy = 6 * Math.sin(t * 0.13 + 1) + 4 * talk * Math.sin(t * 2.9);
        ctx.drawImage(img, (canvas.width - img.naturalWidth * c) / 2 + dx, (canvas.height - img.naturalHeight * c) / 2 + dy, img.naturalWidth * c, img.naturalHeight * c);
      }
      requestAnimationFrame(draw);
    };
    draw();
    stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    return new MediaStream([...stream.getTracks()].map((t) => t.clone()));
  };
})();`;

const timer = Date.now();
const log = (s: string) => console.log(`${((Date.now() - timer) / 1000).toFixed(1).padStart(6)}s ${s}`);
const shot = async (page: Page, name: string) => { await page.screenshot({ path: join(OUT, `${name}.png`) }); log(`shot ${name}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  await context.addInitScript({ content: fakeMedia(photo) });
  await context.grantPermissions(["microphone", "camera"], { origin: APP });
  const page = await context.newPage();
  page.setDefaultTimeout(40_000);
  page.on("pageerror", (e) => log(`page error: ${e.message.slice(0, 200)}`));
  await page.goto(`${APP}/sign-in`);
  await page.fill("#email", demoUsers.admin.email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForURL(/\/workspace\//);
  await page.goto(`${APP}/workspace/admin/interview`);
  await page.waitForSelector("h1");
  await sleep(800);
  await page.locator("main section").first().screenshot({ path: join(OUT, "01-resume.png") });

  log("reading the resume");
  await page.getByRole("button", { name: /Use Alex Morgan/ }).click();
  await page.getByText("What the interviewer will ask about").waitFor({ timeout: 90_000 });
  await sleep(1200);
  const planCard = page.locator("section", { has: page.getByText("What the interviewer will ask about") }).last();
  await planCard.screenshot({ path: join(OUT, "02-plan.png") });
  await page.locator("main").screenshot({ path: join(OUT, "02-plan-main.png") });
  writeFileSync(join(OUT, "plan.json"), JSON.stringify({ text: (await planCard.innerText()), sent: (await page.locator("main pre").textContent()) ?? "" }, null, 1));
  log(`plan written to ${OUT}/plan.json, waiting for answers/map.json`);
  while (!existsSync(join(OUT, "answers", "map.json"))) await sleep(2000);
  await sleep(1500);
  for (const k of readdirSync(join(OUT, "answers")).filter((x) => x.endsWith(".wav")).map((x) => x.slice(0, -4))) {
    const f = join(OUT, "answers", `${k}.wav`);
    if (existsSync(f)) log(`loaded ${k}: ${(await page.evaluate(`window.__load(${JSON.stringify(k)}, ${JSON.stringify(readFileSync(f).toString("base64"))})`) as number).toFixed(1)} s`);
  }

  log("the briefing");
  await page.locator("main select").nth(0).selectOption(VOICE);
  await page.locator("main select").nth(1).selectOption(process.env.PLAR_FILM_MINUTES ?? "5");
  await page.getByRole("button", { name: "Start the interview" }).click();
  await page.getByRole("dialog", { name: "Before the interview" }).waitFor({ timeout: 15_000 });
  await sleep(1500);
  await shot(page, "03-briefing");
  if (existsSync(join(OUT, "answers", "hello.wav"))) {
    const said = page.evaluate(`window.__say("hello")`);
    await sleep(900);
    await shot(page, "03-briefing-mic");
    await said;
  }

  // The call, screencast to JPEG frames with their times.
  const cdp = await context.newCDPSession(page);
  const frames: { f: string; t: number }[] = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const f = `${String(frames.length).padStart(5, "0")}.jpg`;
    frames.push({ f, t: metadata.timestamp ?? Date.now() / 1000 });
    writeFileSync(join(OUT, "cast", f), Buffer.from(data, "base64"));
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1200, everyNthFrame: 1 });
  const castStart = Date.now();
  await page.getByRole("button", { name: "I'm ready, begin" }).click();
  const call = page.locator('section[aria-label="Interview call"]');
  await call.waitFor({ timeout: 25_000 });
  log("connected");
  const events: { t: number; e: string }[] = [];
  const mark = (e: string) => { events.push({ t: Date.now(), e }); log(e); };
  const aiLines = async () => (await page.locator('[aria-label="Transcript"] p').allInnerTexts()).filter((l) => l.startsWith("Interviewer:"));
  /** Waits until the interviewer has said something new and then listened for 1.6 s. */
  const nextTurn = async (seen: number) => {
    const until = Date.now() + 90_000;
    let quiet = 0;
    while (Date.now() < until) {
      const lines = await aiLines();
      const listening = (await call.getByText("Listening").count()) > 0;
      if (lines.length > seen && listening) { quiet += 250; if (quiet >= 1600) return lines; } else quiet = 0;
      await sleep(250);
    }
    throw new Error("the interviewer didn't finish a turn");
  };
  // Answers: answers/map.json lists the topics in order, each {match: regex source, main, follow}, plus extras and a goodbye.
  // Each interviewer turn gets the answer that fits it: a new topic's main answer, else the current topic's follow-up.
  const map = JSON.parse(readFileSync(join(OUT, "answers", "map.json"), "utf8")) as { topics: { match: string; main: string; follow: string }[]; extras: string[]; bye?: string };
  const used = new Set<string>();
  let current = -1, lines: string[] = [];
  const finished = () => page.getByText(/^Finished/).count().then((n) => n > 0);
  const answer = async (k: string, shotName?: string) => {
    used.add(k); await sleep(700); mark(`student: ${k}`);
    const said = page.evaluate(`window.__say(${JSON.stringify(k)})`);
    if (shotName) { await sleep(3500); await shot(page, shotName); }
    await said; mark(`student: ${k} done`);
  };
  for (let turn = 0; turn < 24; turn++) {
    try { lines = await nextTurn(lines.length); } catch { if (await finished()) break; throw new Error("no turn"); }
    const said = lines.at(-1) ?? "";
    mark(`interviewer: ${said.slice(13, 140)}`);
    if (turn === 0) await shot(page, "04-call-question");
    if ((await call.getByText("Time's up").count()) > 0 || /goodbye|that's (all|our time)|out of time|best of luck|take care/i.test(said)) {
      await shot(page, "10-call-wrap");
      if (map.bye && !used.has(map.bye)) await answer(map.bye);
      break;
    }
    const next = map.topics.findIndex((t, i) => i > current && new RegExp(t.match, "i").test(said));
    if (next >= 0) { current = next; await answer(map.topics[next].main, next === 0 ? "05-call-a1" : undefined); continue; }
    if (current < 0 && /ready|hear me|can you hear|shall we/i.test(said)) { await answer("ready"); continue; }
    if (current >= 0 && !used.has(map.topics[current].follow)) { await answer(map.topics[current].follow, current === 0 ? "06-call-after-a1" : undefined); continue; }
    const extra = map.extras.find((k) => !used.has(k));
    if (extra) await answer(extra);
  }
  mark("waiting for the call to end");
  await page.getByText(/^Finished/).waitFor({ timeout: 120_000 }).catch(async () => { mark("ending it"); await page.getByRole("button", { name: "End interview" }).click(); });
  await page.getByText(/^Finished/).waitFor({ timeout: 60_000 });
  await sleep(1500);
  await cdp.send("Page.stopScreencast");
  const recStart = (await page.evaluate("window.__recStart")) as number;
  writeFileSync(join(OUT, "cast.json"), JSON.stringify({ castStart, recStart, frames, events }, null, 1));
  log(`${frames.length} frames in ${((Date.now() - castStart) / 1000).toFixed(0)} s`);

  await page.getByText(/^Saved to Past interviews/).waitFor({ timeout: 40_000 }).catch(() => log("not saved?"));
  const [video] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Video" }).click()]);
  await video.saveAs(join(OUT, "call.webm"));
  log("saved call.webm");
  await page.locator("main").screenshot({ path: join(OUT, "07-finished.png") });

  log("grading");
  await page.getByRole("button", { name: "Grade the interview" }).click();
  const feedback = page.locator('section[aria-label="Feedback"]');
  await feedback.waitFor({ timeout: 180_000 });
  await sleep(1200);
  await feedback.screenshot({ path: join(OUT, "08-feedback.png") });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Transcript and feedback" }).click()]);
  await file.saveAs(join(OUT, "transcript.txt"));
  await page.locator('[aria-label="Transcript"]').evaluate((e) => e.scrollTo(0, 0)).catch(() => {});
  await page.locator("section", { has: page.locator('[aria-label="Transcript"]') }).last().screenshot({ path: join(OUT, "09-transcript.png") });
  log("done");
} finally {
  await browser.close();
}
