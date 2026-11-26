// Pictures of whole pages for the video (1440x900 at 2x), signed in as each person.
// Usage: PLAR_FILM=1 PLAR_APP_URL=https://plar.airl.ca npx tsx src/film-static.ts <dir> before|after
import { mkdirSync } from "node:fs";
import type { Page } from "playwright";
import { chromium } from "playwright";
import { APP, as, launch, type Who } from "./lib/browser.js";

const [dir, when] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
type Shot = [Who | null, string, string, string?, ((p: Page) => Promise<void>)?];
const before: Shot[] = [
  [null, "/", "home"],
  [null, "/sign-in", "sign-in"],
  [null, "/sign-in/microsoft", "microsoft-picker"],
  ["student", "/workspace/student", "student-overview-intake"],
  ["advisor", "/workspace/advisor", "advisor-overview"],
  ["advisor", "/workspace/advisor/cases", "advisor-caseload"],
  ["advisor", "/workspace/advisor/cases/PLAR-2026-101", "advisor-case-intake"],
  ["admin", "/workspace/admin/roles", "admin-roles"],
  ["admin", "/workspace/admin/roles", "admin-roles-table", "What each role can do"],
];
const after: Shot[] = [
  ["student", "/workspace/student", "student-overview-closed"],
  ["assessor", "/workspace/assessor", "assessor-overview"],
  ["manager", "/workspace/manager", "manager-overview"],
  ["manager", "/workspace/manager/approvals", "manager-approvals"],
  ["manager", "/workspace/manager/workload", "manager-workload"],
  ["manager", "/workspace/manager/cases", "manager-all-cases"],
  ["director", "/workspace/director", "director-overview"],
  ["director", "/workspace/director/insights", "director-insights"],
  ["director", "/workspace/director/insights", "director-insights-2", "Median days at each stage"],
  ["director", "/workspace/director/concerns", "director-concerns"],
  ["director", "/workspace/director/decisions", "director-decisions"],
  ["admin", "/workspace/admin", "admin-overview"],
  ["admin", "/workspace/admin/ai", "admin-ai-settings"],
  ["admin", "/workspace/admin/ai", "admin-ai-features", "Features"],
  ["admin", "/workspace/admin/ai", "admin-ai-search", undefined, async (p) => { await p.getByPlaceholder("Search by name, or paste company/model").fill("claude"); await p.waitForTimeout(800); }],
  ["admin", "/workspace/admin/ai-activity", "admin-ai-activity"],
  ["admin", "/workspace/admin/ai-activity", "admin-ai-runs", "Latest runs"],
  ["admin", "/workspace/admin/workflow", "admin-workflow"],
  ["admin", "/workspace/admin/people", "admin-people"],
];
const browser = await launch();
const anon = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
for (const [who, path, name, focus, act] of when === "after" ? after : before) {
  const p = who ? await as(browser, who) : anon;
  await p.goto(APP + path);
  await p.waitForSelector("h1");
  await p.waitForFunction(() => !document.querySelector("main .animate-pulse")).catch(() => {});
  await p.waitForTimeout(1200);
  if (act) await act(p);
  if (focus) await p.locator("main").getByText(focus).first().evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 92));
  await p.mouse.move(1430, 890); await p.waitForTimeout(500);
  await p.screenshot({ path: `${dir}/${name}.png` });
  console.log("✓", name);
}
// Phone pictures for the student (390x844 at 3x).
if (when === "after") {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await p.goto(`${APP}/sign-in`); await p.fill("#email", "student@demo.test"); await p.fill("#password", "demo1234"); await p.getByRole("button", { name: /^Sign in$/ }).click(); await p.waitForURL(/workspace/);
  for (const [path, name] of [["/workspace/student", "phone-student-overview"], ["/workspace/student/result", "phone-student-result"], ["/workspace/student/feedback", "phone-student-feedback"]]) {
    await p.goto(APP + path); await p.waitForSelector("h1"); await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/${name}.png` }); console.log("✓", name);
  }
}
await browser.close();
void chromium;
