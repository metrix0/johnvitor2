import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

import { stackIcons } from "./src/logos.mjs";
const snapshot = JSON.parse(
  await readFile(new URL("./src/content.json", import.meta.url), "utf8"),
);
const base = process.env.CV_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch(
  process.env.CHANNEL ? { channel: process.env.CHANNEL } : {},
);
try {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  for (const [path, code] of [
    ["/en", "en"],
    ["/", "br"],
  ]) {
    const expected = snapshot[code === "br" ? "pt" : "en"];
    const response = await page.goto(base + path);
    if (base.includes("netlify.app"))
      assert.equal(response.headers()["x-cv-source"], "knowledge");
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      (await page.locator("h1").textContent()).replace(/\s+/g, " ").trim(),
      "João Vitor Almeida.",
    );
    assert.equal(
      await page
        .locator('a[href^="mailto:"],a[download],.simulation,#engineering')
        .count(),
      0,
    );
    const resumeLinks = page.locator('[data-track="resume"]');
    assert.equal(await resumeLinks.count(), 3);
    for (const link of await resumeLinks.all()) {
      assert.equal(
        (await link.innerText()).trim(),
        code === "en" ? "View résumé" : "Abrir currículo",
      );
      assert.equal(await link.getAttribute("href"), "/cv" + code + ".pdf");
      assert.equal(await link.getAttribute("target"), "_blank");
    }
    for (const img of await page.locator(".work-art img").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate((el) => el.decode());
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.locator(".curtain").isVisible(), false);
    assert.equal(
      await page
        .locator(".portrait")
        .evaluate((el) => el.style.getPropertyValue("--glint")),
      "",
    );
    assert.equal(await page.locator("meta[name=description]").count(), 1);
    assert.equal(
      await page.locator(".jobs article").count(),
      expected.jobs.length,
    );
    const expectedURL = "https://johnvitor.com" + path;
    const graph = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent(),
    );
    assert.equal(graph.mainEntity["@type"], "Person");
    assert.equal(
      graph.mainEntity.jobTitle,
      (await page.locator(".role").textContent()).trim().replace(/\s+/g, " "),
    );
    assert.equal(graph.url, expectedURL);
    assert.equal(graph.mainEntity.address.addressLocality, "Rio Claro");
    assert.equal(graph.mainEntity.address.addressRegion, "SP");
    assert.match(
      await page.locator(".caption span").innerText(),
      /Rio Claro, SP, Bra[sz]il/,
    );
    assert.match(
      await page.locator(".bio strong").first().innerText(),
      /R\$\s?10.*GMV/,
    );
    assert.deepEqual(
      await page.locator(".tools dd").allInnerTexts(),
      expected.skills.map(([, terms]) => terms.join(", ")),
    );
    assert.equal(
      await page.locator("link[rel=canonical]").getAttribute("href"),
      expectedURL,
    );
    assert.equal(await page.locator("link[hreflang]").count(), 3);
    // Netlify adds a separate deploy-preview toolbar outside the CV.
    assert.equal(
      await page
        .locator("video,dialog,main iframe,iframe[src*='youtube']")
        .count(),
      0,
    );
    if (!(await page.locator("#video").getAttribute("data-youtube")))
      assert.equal(await page.locator(".player").count(), 0);
    assert(
      await page
        .locator(".poster img")
        .evaluate((el) => el.complete && el.naturalWidth > 0),
    );
    assert.equal(await page.locator(".stack, .ai-tools").count(), 0);
    assert.equal(await page.locator(".hero + #experience").count(), 1);
    const highlights = page.locator("#skills .skill-highlights li");
    assert.deepEqual(
      (await highlights.allTextContents()).map((s) => s.trim()),
      [...new Set(expected.skills.flatMap(([, terms]) => terms))].filter(
        (term) => stackIcons.some(({ title }) => title === term),
      ),
    );
    const skills = await page.locator("#skills .tools").textContent();
    for (const name of [
      "ChatGPT",
      "OpenAI Codex",
      "Claude Code",
      "OpenAI API",
      "Supabase",
      "TypeScript",
    ])
      assert(skills.includes(name));
    for (const width of [
      1920, 1536, 1440, 1280, 1081, 1024, 941, 940, 820, 801, 800, 760, 561,
      560, 430, 390, 360, 320,
    ]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      assert((await page.locator(".actions").boundingBox()).height < 65);
      const frame = await page.locator(".portrait").boundingBox();
      assert(
        Math.abs((frame.width * 9) / 16 - frame.height) < 1,
        "16:9 at " + width,
      );
      const clipped = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "h1,h2,h3,.skill-highlights,.skill-highlights li,.caption,.actions,.channels,.address,header",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [
            el.tagName,
            el.className,
            el.clientWidth,
            el.scrollWidth,
          ]),
      );
      assert.deepEqual(
        clipped,
        [],
        "Clipped at " + width + ": " + JSON.stringify(clipped),
      );
    }
    await page.locator(".toggle").click();
    assert(await page.locator("#menu").isVisible());
    assert(await page.locator("#menu a:focus").count());
    await page.keyboard.press("Escape");
    assert(!(await page.locator("#menu").isVisible()));
    const pathPDF = "/cv" + code + ".pdf";
    const popup = page.waitForEvent("popup");
    await page.locator(".resume").click();
    const tab = await popup;
    await tab.waitForURL(base + pathPDF, {
      waitUntil: "commit",
      timeout: 8000,
    });
    await tab.close();
    const pdf = await context.request.get(base + pathPDF);
    if (base.includes("netlify.app"))
      assert.equal(pdf.headers()["x-cv-source"], "knowledge");
    assert.match(pdf.headers()["content-type"], /^application\/pdf/);
    assert.match(pdf.headers()["content-disposition"], /^inline/);
    assert.deepEqual(
      await pdf.body(),
      await readFile(new URL(".." + pathPDF, import.meta.url)),
    );
    await page.locator(".actions .copy").click();
    await page.waitForFunction(
      () => document.querySelector(".toast").textContent.length,
    );
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      "j@johnvitor.com",
    );
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: undefined,
        configurable: true,
      }),
    );
    await page.locator(".address button").click();
    assert.equal(
      await page.evaluate(() => window.getSelection().toString()),
      "j@johnvitor.com",
    );
    await page.locator(".locales a:not([aria-current])").click();
    await page.waitForURL(base + (code === "en" ? "/" : "/en"));
  }
  // 1920x1080 at 125%, allowing for the browser toolbar.
  const zoom = await browser.newPage({
    viewport: { width: 1536, height: 776 },
    deviceScaleFactor: 1.25,
    reducedMotion: "reduce",
  });
  for (const path of ["/", "/en"]) {
    await zoom.goto(base + path);
    await zoom.evaluate(() => document.fonts.ready);
    const actions = await zoom.locator(".actions").boundingBox();
    assert(
      actions.y + actions.height <= 776,
      "actions should be in view at 125%",
    );
    assert(!(await zoom.locator(".role i").isVisible()));
    assert.equal(
      await zoom.evaluate(() => document.documentElement.scrollWidth),
      1536,
    );
  }
  await zoom.close();
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(base + "/en");
  assert(await plain.locator("#experience").isVisible());
  assert(await plain.locator(".bio").isVisible());
  assert(await plain.locator(".address span").isVisible());
  assert.equal(await plain.locator(".curtain").isVisible(), false);
  const animated = await browser.newPage({ reducedMotion: "no-preference" });
  await animated.goto(base + "/");
  assert(await animated.locator("html.opening").count());
  await animated
    .locator(".curtain")
    .waitFor({ state: "hidden", timeout: 3000 });
  assert.equal(
    await animated
      .locator(".curtain b")
      .first()
      .evaluate((el) => getComputedStyle(el).animationDelay),
    "0.24s",
  );
  await animated.goto(base + "/en");
  assert.equal(await animated.locator("html.opening").count(), 0);
  assert(await plain.locator(".resume").getAttribute("href"));
  assert.equal(
    (await plain.locator(".role").textContent()).trim().replace(/\s+/g, " "),
    (await plain.title()).split(" — ")[1],
  );
  // Exercise the future player with a fake provider. Never send a viewer to YouTube during tests.
  const fixture = await browser.newPage({
    viewport: { width: 390, height: 840 },
    reducedMotion: "reduce",
  });
  fixture.setDefaultTimeout(5000);
  await fixture.route("**/career/site.js", async (route) => {
    const res = await route.fetch();
    const init = `
      const videoBox=document.querySelector('#video');
      videoBox.dataset.youtube='abcDEF_12-3';
      videoBox.querySelector('.poster').innerHTML='<a class="player" href="#video">Play</a>';
      videoBox.insertAdjacentHTML('afterend','<div class="video-tools"><button class="reset-video" hidden>Back</button><span class="video-status"></span></div>');
    `;
    await route.fulfill({ response: res, body: init + (await res.text()) });
  });
  await fixture.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.YT={Player:class{
      constructor(el,config){
        if(config.host!=='https://www.youtube-nocookie.com'||config.playerVars.playsinline!==1)throw Error();
        this.frame=document.createElement("iframe");el.replaceWith(this.frame);
        window.triggerFailure=config.events.onError;
        config.events.onReady({target:this});
      }
      getIframe(){return this.frame}
      destroy(){this.frame.remove()}
    }};window.onYouTubeIframeAPIReady();`,
    }),
  );
  await fixture.goto(base + "/en");
  const photo = fixture.locator("#video .poster");
  const size = await photo.boundingBox();
  await fixture.locator(".player").click();
  const embed = fixture.locator("#video iframe");
  await embed.waitFor();
  const rendered = await embed.boundingBox();
  assert.equal(rendered.width, size.width);
  assert.equal(rendered.height, size.height);
  await fixture.locator(".reset-video").click();
  assert.equal(await embed.count(), 0);
  await fixture.locator(".player").click();
  await fixture.evaluate(() => window.triggerFailure());
  assert(await photo.isVisible());
  assert(await fixture.locator(".video-status .external").isVisible());
  assert.deepEqual(errors, []);
  console.log("CV checks passed.");
} finally {
  await browser.close();
}
