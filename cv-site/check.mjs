import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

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
    await page.goto(base + path);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("h1").innerText(), "João Almeida.");
    assert.match(
      await page.locator(".primary").getAttribute("href"),
      /^mailto:ctt@johnvitor.com/,
    );
    const expectedURL = "https://johnvitor.com" + path;
    const graph = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent(),
    );
    assert.equal(graph.mainEntity["@type"], "Person");
    assert.equal(
      graph.mainEntity.jobTitle,
      await page.locator(".role").innerText(),
    );
    assert.equal(graph.url, expectedURL);
    assert.equal(
      await page.locator("link[rel=canonical]").getAttribute("href"),
      expectedURL,
    );
    assert.equal(await page.locator("link[hreflang]").count(), 3);
    // Netlify adds a separate deploy-preview toolbar outside the CV.
    assert.equal(await page.locator("video,dialog,main iframe,iframe[src*='youtube']").count(), 0);
    if (!(await page.locator("#video").getAttribute("data-youtube")))
      assert.equal(await page.locator(".player").count(), 0);
    assert(
      await page
        .locator(".poster img")
        .evaluate((el) => el.complete && el.naturalWidth > 0),
    );
    for (const width of [1440, 1024, 800, 761, 760, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      assert((await page.locator(".actions").boundingBox()).height < 65);
    }
    const download = page.waitForEvent("download");
    await page.locator(".resume").click();
    const file = await download;
    assert.deepEqual(
      await readFile(await file.path()),
      await readFile(new URL("../cv" + code + ".pdf", import.meta.url)),
    );
    await page.locator(".address button").click();
    await page.waitForFunction(
      () => document.querySelector(".toast").textContent.length,
    );
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      "ctt@johnvitor.com",
    );
    await page.locator(".step").click();
    await page.locator(".step").click();
    assert.match(await page.locator(".state").innerText(), /1042/);
    await page.locator("#pix .copy").click();
    await page.waitForFunction(
      async (url) => (await navigator.clipboard.readText()) === url,
      base + path + "#pix",
    );
    await page.locator(".locales a:not([aria-current])").click();
    await page.waitForURL(base + (code === "en" ? "/" : "/en"));
  }
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(base + "/en");
  assert(await plain.locator("#experience").isVisible());
  assert(await plain.locator(".bio").isVisible());
  assert(await plain.locator(".resume").getAttribute("href"));
  assert.equal(
    await plain.locator(".role").innerText(),
    (await plain.title()).split(" — ")[1].split(" | ")[0],
  );
  // Exercise the future player with a fake provider. Never send a viewer to YouTube during tests.
  const fixture = await browser.newPage({
    viewport: { width: 390, height: 840 },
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
