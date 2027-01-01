// Run with the static preview open and the repo's Playwright installed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from "node:url";
const base = process.env.CV_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch(
  process.env.CHANNEL ? { channel: process.env.CHANNEL } : {},
);
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  for (const [code, path] of [
    ["en", "/en"],
    ["br", "/"],
  ]) {
    await page.goto(base + path);
    await page.addStyleTag({
      content: `
    header, .actions, .address, .player, .stack, section,footer,.skip{display:none}
    .hero{padding:0;height:630px;width:1060px;grid-template-columns:39% 1fr;gap:7%}
    .poster:after{display:none}
    .bio{font-size:22px}
    h1{font-size:76px}
    .intro:after{content:"johnvitor.com";color:var(--gold);font-weight:600;font-size:21px}
  `,
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector(".poster img").decode();
    });
    const out = new URL("../career/share-" + code + ".jpg", import.meta.url);
    await page.screenshot({ path: fileURLToPath(out), quality: 90 });
  }
} finally {
  await browser.close();
}
