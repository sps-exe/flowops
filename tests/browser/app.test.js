import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

// Needs a build in dist and Chrome. Set BROWSER=msedge to use Edge.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const OLD_PAGE = '<!doctype html><title>First version</title><script>navigator.serviceWorker.register("/sw.js")</script>';
let site = 'new';
let server;
let browser;
let url;

before(async () => {
  server = createServer((request, response) => {
    // "No internet" for the page: the connection is dropped, like a dead server.
    if (site === 'gone') return request.socket.destroy();
    const path = new URL(request.url, 'http://x').pathname;
    const send = (type, body) => response.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(body);
    if (site === 'old' && path === '/') return send('text/html', OLD_PAGE);
    if (site === 'old' && path === '/sw.js') return send('text/javascript', readFileSync('tests/browser/first-version-sw.js'));
    const file = join('dist', path === '/' ? 'index.html' : path);
    if (!existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    return send(TYPES[extname(file)] || 'text/plain', readFileSync(file));
  }).listen(0);
  await new Promise((resolve) => { server.once('listening', resolve); });
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
});
after(async () => {
  await browser?.close();
  server.closeAllConnections();
  server.close();
});

const visit = async (options) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, reducedMotion: 'reduce', locale: 'en-IN', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return { context, page, errors };
};
const item = (page, name) => page.locator('.main .shelf-item', { hasText: name });
const openSample = async (page) => {
  await page.click('text=Open the sample shop');
  await page.waitForSelector('.shutter', { state: 'detached' });
};

test('a sale is saved once, counted, and still there without internet', async () => {
  site = 'new';
  const { context, page, errors } = await visit();
  await page.goto(url);
  await openSample(page);
  await item(page, 'Tea 250 g').click();
  await item(page, 'Tea 250 g').click();
  await page.evaluate(() => {
    const cash = [...document.querySelectorAll('.pad .button')].find((b) => b.textContent === 'Cash');
    cash.click();
    cash.click();
  });
  await page.waitForSelector('text=Take ₹260 in cash');
  assert.match(await item(page, 'Tea 250 g').textContent(), /9 packets left/);

  await page.click('.pad >> text=See what this sale changed');
  await page.waitForSelector('text=This is the bill you just made.');
  await page.waitForSelector('text=Tea 250 g: 2 packets less');

  await page.evaluate(() => navigator.serviceWorker.ready);
  site = 'gone';
  await page.reload();
  await page.click('.nav >> text=Totals');
  await page.waitForSelector('text=You sold');
  assert.equal(await page.locator('.ledger-scroll li', { hasText: '₹260' }).count(), 1);
  await page.click('text=I spent money');
  await page.fill('dialog input >> nth=0', '40');
  await page.click('text=Write it down');
  await page.waitForSelector('dialog', { state: 'detached' });
  await page.reload();
  await page.waitForSelector('text=−₹40');
  await page.locator('.ledger-scroll button', { hasText: '₹260' }).click();
  await page.click('text=Cancel this bill');
  await page.click('dialog >> text=Yes');
  await page.waitForSelector('text=Bill cancelled');
  assert.equal(await page.locator('.ledger-scroll li', { hasText: '₹260' }).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a double tap in a sheet does not also press the shelf behind it', async () => {
  site = 'new';
  const { context, page } = await visit({ viewport: { width: 390, height: 844 } });
  await page.goto(url);
  await openSample(page);
  await item(page, 'Sugar').click();
  const box = await page.locator('dialog .button', { hasText: '250 g' }).boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('.pad-strip');
  assert.match(await page.textContent('.pad-strip'), /1 item/);
  await context.close();
});

test('someone who used the first version can open the new one without internet', async () => {
  site = 'old';
  const { context, page, errors } = await visit();
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  site = 'new';
  await page.reload();
  await page.waitForSelector('text=Open the sample shop');
  const caches = () => page.evaluate(async () => (await window.caches.keys()).join());
  for (let i = 0; i < 100 && (await caches()).includes('flowops-cache-v2'); i++) await page.waitForTimeout(100);
  assert.match(await caches(), /^oneflow-\w+$/);
  assert.equal(await page.locator('.update').count(), 0);
  site = 'gone';
  await page.reload();
  await openSample(page);
  assert.ok(await item(page, 'Sugar').isVisible());
  assert.deepEqual(errors, []);
  await context.close();
});

test('without any storage the sample still opens and says so', async () => {
  site = 'new';
  const { context, page, errors } = await visit({ serviceWorkers: 'block' });
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'indexedDB']) {
      Object.defineProperty(window, name, { get() { throw new DOMException('blocked', 'SecurityError'); } });
    }
  });
  await page.goto(url);
  await openSample(page);
  await page.waitForSelector('text=does not let OneFlow save');
  await page.goto(`${url}#khata/%`);
  await page.waitForSelector('.book');
  assert.deepEqual(errors, []);
  await context.close();
});
