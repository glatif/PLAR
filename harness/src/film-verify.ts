// Films the identity check (/verify, then /testing) for the walkthrough video, with still images as the camera.
// The camera is a canvas that draws web/test-assets samples (a generated student photo and a SPECIMEN ID),
// so the real flow runs: face tracking, card detection, uploads, straightening and the AI check.
//   PLAR_FILM_OUT=<dir> npx tsx src/film-verify.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { DEMO_PASSWORD } from "./fixtures.js";

const APP = process.env.PLAR_APP_URL ?? "http://localhost:3100";
const OUT = process.env.PLAR_FILM_OUT ?? "film-verify";
mkdirSync(OUT, { recursive: true });

const SOURCES = {
  face: "faces--student-room.jpg",
  front: "id-cards--bcid-john-doe-front.jpg",
  back: "id-cards--bcid-john-doe-back.jpg",
};

/** Replaces the camera with a 1280x720 canvas drawing window.__cam (one of SOURCES), cover-fitted.
 *  Plain script text: tsx rewrites functions passed to the page with helpers the page doesn't have. */
const fakeCamera = (sources: Record<string, string>) => `
(() => {
  const sources = ${JSON.stringify(sources)};
  const images = {};
  for (const k of Object.keys(sources)) { const img = new Image(); img.src = "/api/verification/samples/" + sources[k]; images[k] = img; }
  window.__cam = "face";
  const md = navigator.mediaDevices;
  md.enumerateDevices = async () => [{ kind: "videoinput", deviceId: "film", groupId: "film", label: "Film camera" }];
  md.getUserMedia = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const draw = () => {
      const img = images[window.__cam];
      if (img && img.complete && img.naturalWidth) {
        const s = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
        const w = img.naturalWidth * s, h = img.naturalHeight * s;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      }
      requestAnimationFrame(draw);
    };
    draw();
    return canvas.captureStream(30);
  };
})();`;

const shot = async (page: Page, name: string) => {
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log(`  shot ${name}`);
};
const cam = (page: Page, k: keyof typeof SOURCES) => page.evaluate(`window.__cam = ${JSON.stringify(k)}`);
const timer = Date.now();
const log = (s: string) => console.log(`${((Date.now() - timer) / 1000).toFixed(1).padStart(6)}s ${s}`);

const browser = await chromium.launch({ channel: "chrome" });
try {
  // The flow is built for phones: film it at iPhone size.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await phone.addInitScript({ content: fakeCamera(SOURCES) });
  const page = await phone.newPage();
  page.setDefaultTimeout(40_000);
  page.on("pageerror", (e) => console.log("  page error:", e.message.slice(0, 200)));

  await page.goto(`${APP}/verify`);
  await page.waitForLoadState("networkidle");
  await shot(page, "01-intro");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Start/ }).click();
  log("started");

  // 1. Face: wait for the oval to turn green (the shutter label changes to "Take photo").
  await page.getByRole("button", { name: "Take photo", exact: true }).waitFor({ timeout: 30_000 }).catch(() => log("face never turned green"));
  await page.waitForTimeout(900);
  await shot(page, "02-face-green");
  await page.getByRole("button", { name: /^Take photo/ }).click();
  await page.getByRole("button", { name: "Use this photo" }).waitFor();
  await page.waitForTimeout(500);
  await shot(page, "03-face-review");
  await page.getByRole("button", { name: "Use this photo" }).click();
  log("face saved");

  // 2. Head movement: a still photo can't turn, so it ends as Partial; continue.
  await page.getByRole("button", { name: "Start recording" }).click({ timeout: 40_000 });
  await page.waitForTimeout(3000);
  await shot(page, "04-head");
  await page.getByRole("button", { name: "Continue anyway" }).click({ timeout: 40_000 });
  log("head step done (partial)");

  // 3–4. ID front and back.
  for (const [side, k] of [["front", "front"], ["back", "back"]] as const) {
    await cam(page, k);
    await page.waitForTimeout(3500);
    await shot(page, `05-id-${side}-live`);
    await page.getByRole("button", { name: /^Take photo/ }).click();
    await page.getByText("Everything is clear and the text is readable").waitFor();
    await page.getByText("Everything is clear and the text is readable").click();
    await page.waitForTimeout(500);
    await shot(page, `06-id-${side}-review`);
    await page.getByRole("button", { name: "Save photo" }).click();
    log(`id ${side} saved`);
  }

  await page.getByText("You're all set").waitFor({ timeout: 90_000 }).catch(() => log("never reached all set"));
  await page.waitForTimeout(800);
  await shot(page, "07-done");

  // Staff side: the identity checks page, at the size the video uses.
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const staff = await desk.newPage();
  staff.setDefaultTimeout(40_000);
  for (let i = 0; i < 30; i++) {
    await staff.goto(`${APP}/testing`);
    await staff.waitForLoadState("networkidle");
    const text = await staff.locator("main").innerText();
    if (/\d+%/.test(text) && !/Checking…/.test(text)) break;
    await staff.waitForTimeout(4000);
  }
  log("AI check in");
  await shot(staff, "08-list-locked");
  await staff.getByPlaceholder("Password").fill(DEMO_PASSWORD);
  await staff.getByRole("button", { name: "Unlock" }).click();
  await staff.getByText("Unlocked.").waitFor();
  await staff.waitForTimeout(800);
  await shot(staff, "09-list-unlocked");
  console.log(await staff.locator("main").innerText().then((t) => t.slice(0, 1500)));
} finally {
  await browser.close();
}
