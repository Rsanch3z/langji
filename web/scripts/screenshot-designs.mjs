import { chromium } from "playwright";
import { mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outputDir = join(__dirname, "..", "..", "review", "design");
mkdirSync(outputDir, { recursive: true });

const BASE = "http://localhost:3100";
const PAGES = [
  { path: "/design/a", file: "direction-a.png", label: "Direction A: 極簡野地" },
  { path: "/design/b", file: "direction-b.png", label: "Direction B: 溫暖蒐集冊" },
  { path: "/design/c", file: "direction-c.png", label: "Direction C: 資料監測站" },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setViewportSize({ width: 390, height: 844 });

for (const { path, file, label } of PAGES) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const outPath = join(outputDir, file);
  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`✓ ${label} → ${file}`);
}

await browser.close();
console.log(`\nScreenshots saved to: ${outputDir}`);
