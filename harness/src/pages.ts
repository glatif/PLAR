// Opens every page of every role, on a desktop and a phone: loads, no errors, no sideways scroll.
// Usage: npm run pages [-- --shots <folder>]
import { mkdirSync } from "node:fs";
import { APP, as, launch, overflow, problems, type Who } from "./lib/browser.js";

const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const roles: [Who, string][] = [["student", "student"], ["advisor", "advisor"], ["assessor", "assessor"], ["manager", "manager"], ["director", "director"], ["admin", "admin"]];

const browser = await launch();
let failed = 0;
for (const [who, role] of roles) {
  if (only && only !== who) continue;
  const page = await as(browser, who);
  await page.goto(`${APP}/workspace/${role}`);
  await page.waitForSelector("h1");
  const nav = await page.locator("aside nav a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!).filter((h) => h.startsWith("/workspace")));
  const paths = new Set(nav);
  // For staff: one case per stage, every tab.
  if (!["student", "admin"].includes(role)) {
    await page.goto(`${APP}/workspace/${role}/cases`);
    await page.waitForSelector("h1");
    const hrefs = await page.locator("main a[href*='/cases/PLAR']").evaluateAll((as) => as.map((a) => [(a as HTMLAnchorElement).getAttribute("href")!, a.textContent ?? ""] as [string, string]));
    const stages = new Map<string, string>();
    for (const [h, t] of hrefs) { const s = ["Credit room", "Readiness", "Onboarding", "Portfolio", "Feedback", "Approval", "Assessment", "Interview", "Report review", "Report", "Decision", "Credit entry", "Closed"].find((x) => t.includes(x)) ?? "?"; if (!stages.has(s)) stages.set(s, h); }
    for (const h of stages.values()) {
      paths.add(h);
      await page.goto(APP + h);
      await page.waitForSelector("nav[aria-label='Parts of this case']");
      for (const t of await page.locator("nav[aria-label='Parts of this case'] a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))) paths.add(t);
    }
  }
  if (role === "student") for (const h of ["/workspace/student/portfolio/new?kind=resume"]) paths.add(h);
  const phone = await as(browser, who, 390);
  console.log(`\n${role}: ${paths.size} pages`);
  for (const path of paths) {
    for (const [p, size] of [[page, "desktop"], [phone, "phone"]] as const) {
      const before = problems.length;
      const res = await p.goto(APP + path);
      await p.waitForSelector("h1", { timeout: 20_000 }).catch(() => problems.push(`${who}: ${path}: no heading`));
      await p.waitForFunction(() => !document.querySelector("main .animate-pulse"), null, { timeout: 15_000 }).catch(() => {});
      const wide = await overflow(p);
      const bad = [...(res && res.status() >= 400 ? [`HTTP ${res.status()}`] : []), ...(wide > 1 ? [`scrolls sideways by ${wide}px`] : []), ...problems.slice(before)];
      if (bad.length) { failed += 1; console.log(`  ✗ ${size} ${path}\n      ${bad.join("\n      ")}`); }
      if (shots) await p.screenshot({ path: `${shots}/${role}-${size}${path.replace(`/workspace/${role}`, "").replace(/[^\w-]+/g, "_")}.png`, fullPage: true });
    }
  }
}
await browser.close();
console.log(failed ? `\n${failed} problems` : "\nEvery page passed");
process.exitCode = failed ? 1 : 0;
