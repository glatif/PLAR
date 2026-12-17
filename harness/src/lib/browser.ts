// Drives the real app in Chrome as a demo account. Set PLAR_APP_URL to test a deployed copy.
import { chromium, type Browser, type Page } from "playwright";
import { DEMO_PASSWORD, demoUsers } from "../fixtures.js";

export const APP = process.env.PLAR_APP_URL ?? "http://localhost:3100";
export type Who = keyof typeof demoUsers;
export const problems: string[] = [];

export async function launch(args: string[] = []): Promise<Browser> {
  return chromium.launch({ channel: "chrome", args });
}

const pages = new Map<string, Page>();
/** A signed-in page for one demo account (kept for the run). */
export async function as(browser: Browser, who: Who, width = 1280): Promise<Page> {
  const key = `${who}-${width}`;
  const have = pages.get(key);
  if (have) return have;
  // PLAR_FILM=1: the size and sharpness the video needs (1440x900 at 2x).
  const context = await browser.newContext(process.env.PLAR_FILM ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { viewport: { width, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (e) => problems.push(`${who}: ${page.url()}: ${e.message.slice(0, 200)}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) problems.push(`${who}: ${page.url()}: ${m.text().slice(0, 300)}`); });
  page.on("dialog", (d) => void d.accept());
  await page.goto(`${APP}/sign-in`);
  // PLAR_ADMIN_EMAIL: sign in as a throwaway synthetic admin (demo password) instead of the seed admin.
  await page.fill("#email", who === "admin" && process.env.PLAR_ADMIN_EMAIL ? process.env.PLAR_ADMIN_EMAIL : demoUsers[who].email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForURL(/\/workspace\//);
  pages.set(key, page);
  return page;
}

/** Wider than the screen means the page scrolls sideways on a phone. */
export const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
