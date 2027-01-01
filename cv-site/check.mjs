import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.env.CV_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
try {
  const context = await browser.newContext({
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write']
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  for (const [path, code] of [['/en','en'], ['/','br']]) {
    await page.goto(base + path);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('h1').innerText(), 'João Almeida.');
    assert.match(await page.locator('.primary').getAttribute('href'), /^mailto:ctt@johnvitor.com/);
    assert.equal(await page.locator('video').evaluate(v => v.currentSrc), '');
    for (const width of [1440, 1024, 800, 761, 760, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert((await page.locator('.actions').boundingBox()).height < 65);
    }
    const download = page.waitForEvent('download');
    await page.locator('.resume').click();
    const file = await download;
    assert.deepEqual(await readFile(await file.path()), await readFile(new URL('../cv'+code+'.pdf',import.meta.url)));
    await page.locator('.address button').click();
    await page.waitForFunction(() => document.querySelector('.toast').textContent.length);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'ctt@johnvitor.com');
    await page.locator('.poster').click();
    await page.waitForFunction(() => document.querySelector('video').currentTime > 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog').isVisible(), false);
    await page.locator('.step').click();
    await page.locator('.step').click();
    assert.match(await page.locator('.state').innerText(), /1042/);
    await page.locator('#pix .copy').click();
    await page.waitForFunction(async url => (await navigator.clipboard.readText()) === url, base + path + '#pix');
    await page.locator('.locales a:not([aria-current])').click();
    await page.waitForURL(base + (code === 'en' ? '/' : '/en'));
  }
  const plain = await browser.newPage({javaScriptEnabled:false});
  await plain.goto(base + '/en');
  assert(await plain.locator('#experience').isVisible());
  assert(await plain.locator('.poster').getAttribute('href'));
  assert.deepEqual(errors, []);
  console.log('CV checks passed.');
} finally {
  await browser.close();
}
