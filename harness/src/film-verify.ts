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
/** How wide each picture is drawn, as a multiple of the (portrait) camera width: the face fits the oval, the card the frame. */
const WIDTH = { face: 1.9, front: 0.95, back: 0.95 };
/** Vertical shift, as a fraction of the camera height (the oval sits above centre). */
const SHIFT = { face: -0.08, front: 0, back: 0 };

/** Replaces the camera with a 1280x720 canvas drawing window.__cam (one of SOURCES), cover-fitted.
 *  Plain script text: tsx rewrites functions passed to the page with helpers the page doesn't have. */
const fakeCamera = (sources: Record<string, string>, widths: Record<string, number>, shifts: Record<string, number>) => `
(() => {
  const sources = ${JSON.stringify(sources)};
  const widths = ${JSON.stringify(widths)};
  const shifts = ${JSON.stringify(shifts)};
  const images = {};
  for (const k of Object.keys(sources)) { const img = new Image(); img.src = "/api/verification/samples/" + sources[k]; images[k] = img; }
  window.__cam = "face";
  const md = navigator.mediaDevices;
  md.enumerateDevices = async () => [{ kind: "videoinput", deviceId: "film", groupId: "film", label: "Film camera" }];
  const hide = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.head.append(st); };
  if (document.head) hide(); else document.addEventListener("DOMContentLoaded", hide);
  md.getUserMedia = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 720; canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    const draw = () => {
      const img = images[window.__cam];
      if (img && img.complete && img.naturalWidth) {
        // A blurred, cover-fitted copy fills the frame; the sharp picture sits on top at its set width.
        const c = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
        ctx.filter = "blur(28px)";
        ctx.drawImage(img, (canvas.width - img.naturalWidth * c) / 2, (canvas.height - img.naturalHeight * c) / 2, img.naturalWidth * c, img.naturalHeight * c);
        ctx.filter = "none";
        const w = canvas.width * widths[window.__cam], h = w * img.naturalHeight / img.naturalWidth;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2 + canvas.height * shifts[window.__cam], w, h);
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
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    // A phone browser, so the page treats the ID camera as the back camera (not mirrored).
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
  await phone.addInitScript({ content: fakeCamera(SOURCES, WIDTH, SHIFT) });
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
  await desk.addInitScript({ content: `document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.head.append(st); });` });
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
  // Only the demo student on screen.
  await staff.getByPlaceholder("Search by name").fill("Doe");
  await staff.waitForTimeout(800);
  await shot(staff, "09-list-unlocked");
  await staff.getByText("Doe, John").first().click();
  await staff.waitForTimeout(2500);
  await shot(staff, "10-row-open");
  for (let i = 1; i <= 4; i++) {
    await staff.mouse.wheel(0, 650);
    await staff.waitForTimeout(700);
    await shot(staff, `11-row-scroll-${i}`);
  }
  // A person decides.
  await staff.mouse.wheel(0, -5000);
  await staff.waitForTimeout(600);
  await staff.getByRole("radio", { name: "Verified" }).first().click().catch(async () => staff.getByRole("button", { name: /^Verified$/ }).first().click());
  await staff.waitForTimeout(1200);
  await shot(staff, "12-verified");
  console.log((await staff.locator("main").innerText()).slice(0, 1200));
} finally {
  await browser.close();
}
