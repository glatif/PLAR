import { as, launch, APP, overflow, type Who } from "./lib/browser.js";
const [who, path, out, width] = process.argv.slice(2);
const b = await launch(); const p = await as(b, who as Who, Number(width ?? 1280));
await p.goto(APP + path); await p.waitForTimeout(2500); console.log("overflow", await overflow(p));
await p.screenshot({ path: out, fullPage: true }); await b.close();
