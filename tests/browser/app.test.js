import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

// Needs a build in dist and a mock-account build in dist-mock (`npm run test:browser` makes both) and Chrome.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const OLD_PAGE = '<!doctype html><title>First version</title><script>navigator.serviceWorker.register("/sw.js")</script>';
let site = 'new';
let server;
let mockServer;
let browser;
let url;
let mockUrl;

const serve = async (root) => {
  const made = createServer((request, response) => {
    // "No internet" for the page: the connection is dropped, like a dead server.
    if (site === 'gone') return request.socket.destroy();
    const path = new URL(request.url, 'http://x').pathname;
    const send = (type, body) => response.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(body);
    if (site === 'old' && path === '/') return send('text/html', OLD_PAGE);
    if (site === 'old' && path === '/sw.js') return send('text/javascript', readFileSync('tests/browser/first-version-sw.js'));
    const file = join(root, path === '/' ? 'index.html' : path);
    if (!existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    return send(TYPES[extname(file)] || 'text/plain', readFileSync(file));
  }).listen(0);
  await new Promise((resolve) => { made.once('listening', resolve); });
  return made;
};

before(async () => {
  server = await serve('dist');
  mockServer = await serve('dist-mock');
  url = `http://localhost:${server.address().port}/`;
  mockUrl = `http://localhost:${mockServer.address().port}/`;
  browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
});
after(async () => {
  await browser?.close();
  for (const s of [server, mockServer]) {
    s.closeAllConnections();
    s.close();
  }
});

const visit = async (options) => {
  site = 'new';
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'en-IN', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return { context, page, errors };
};
const tap = (page, name) => page.getByRole('button', { name, exact: true }).click();
const see = (page, text) => page.getByText(text).first().waitFor();
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
// Nothing on a screen may stick out sideways.
const fits = async (page, where) => assert.equal(await page.evaluate(() => [...document.querySelectorAll('.body, .head, main, nav, dialog[open]')]
  .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className).join()), '', where);
const openSample = async (page) => {
  await page.getByRole('button', { name: /Try a sample shop/ }).click();
  await tap(page, 'Skip');
  await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
};
const quick = (page, name) => page.locator('.body').getByRole('button', { name, exact: true });

test('sign up, setup with the ready list, tour, first bill, khata, and sign in again', async () => {
  const { context, page, errors } = await visit();
  await page.goto(mockUrl);
  await page.getByRole('button', { name: /Sign up/ }).click();
  await page.getByLabel('Shop name').fill('Asha Store');
  await page.getByLabel('Email').fill('asha@example.com');
  await page.getByLabel('Password (6 or more)').fill('secret1');
  await page.getByRole('button', { name: 'Create my shop account' }).click();
  for (let i = 0; i < 3; i++) await tap(page, 'Next');
  await page.getByRole('button', { name: /Get started/ }).click();
  assert.equal(await page.getByLabel('Shop name').inputValue(), 'Asha Store');
  await tap(page, 'Next');
  await tap(page, 'Next');
  await page.getByRole('button', { name: /Sugar/ }).click();
  await page.getByRole('button', { name: /Atta/ }).click();
  await fits(page, 'setup');
  await page.getByRole('button', { name: 'Add 2 items and start' }).click();
  await see(page, 'Search or scan');
  await tap(page, 'Next');
  await tap(page, 'Next');
  await tap(page, 'Let\'s go');

  await quick(page, 'Atta 5 kg').click();
  await page.getByRole('button', { name: /Customer name/ }).click();
  await page.getByLabel(/Customer name/).fill('Ramesh');
  await page.getByRole('button', { name: /Khata/ }).first().click();
  await page.getByRole('button', { name: /Make bill/ }).click();
  await see(page, 'Bill made #1');
  await tap(page, 'New bill');
  await nav(page, 'Khata');
  await page.getByRole('link', { name: /Ramesh/ }).last().click();
  await page.getByRole('button', { name: /Receive money/ }).click();
  await tap(page, '₹100');
  await page.getByRole('button', { name: /Got cash/ }).click();
  await see(page, '₹140');

  await nav(page, 'Settings');
  await tap(page, 'Log out');
  await tap(page, 'Yes');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill('asha@example.com');
  await page.getByLabel('Password', { exact: true }).fill('wrong12');
  await page.getByRole('button', { name: 'Sign in to my shop' }).click();
  await see(page, 'The email or password is not right');
  await page.getByLabel('Password', { exact: true }).fill('secret1');
  await page.getByRole('button', { name: 'Sign in to my shop' }).click();
  await see(page, 'Asha Store');
  assert.deepEqual(errors, []);
  await context.close();
});

test('with no database the shop still works on the phone and goes online later', async () => {
  const { context, page, errors } = await visit();
  await page.goto(mockUrl);
  await page.evaluate(() => localStorage.setItem('mockDb', 'missing'));
  await page.getByRole('button', { name: /Sign up/ }).click();
  await page.getByLabel('Shop name').fill('Later Store');
  await page.getByLabel('Email').fill('later@example.com');
  await page.getByLabel('Password (6 or more)').fill('secret1');
  await page.getByRole('button', { name: 'Create my shop account' }).click();
  await tap(page, 'Skip');
  await tap(page, 'Next');
  await tap(page, 'Next');
  await page.getByRole('button', { name: 'Start with an empty shop' }).click();
  await see(page, 'Online save is not ready');
  await page.evaluate(() => localStorage.removeItem('mockDb'));
  await tap(page, 'Try online again');
  await see(page, 'Your shop is now online too');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mockShop_u1')).business.name), 'Later Store');
  assert.deepEqual(errors, []);
  await context.close();
});

test('every tab of the sample shop works at 320 px and offline, in Hindi too', async () => {
  const { context, page, errors } = await visit({ viewport: { width: 320, height: 640 } });
  await page.goto(url);
  await openSample(page);
  await page.getByRole('button', { name: /All items/ }).click();
  await quick(page, 'Tea 250 g').click();
  await page.evaluate(() => {
    const make = [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Make bill'));
    make.click();
    make.click();
  });
  await see(page, 'Bill made');
  await fits(page, 'saved bill');
  await tap(page, 'New bill');
  await fits(page, 'bills');
  for (const [tab, text] of [['Khata', 'Money to collect'], ['Stock', 'Total items'], ['Hisaab', 'Net profit'], ['Settings', 'Helper lock']]) {
    await nav(page, tab);
    await see(page, text);
    await fits(page, tab);
  }
  await page.getByRole('button', { name: 'हिंदी' }).click();
  await see(page, 'हेल्पर लॉक');
  await fits(page, 'Hindi settings');
  for (const tab of ['हिसाब', 'माल', 'खाता', 'बिल']) {
    await nav(page, tab);
    await fits(page, `Hindi ${tab}`);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  site = 'gone';
  await page.reload();
  await see(page, 'Gupta Kirana Store');
  assert.deepEqual(errors, []);
  await context.close();
});

test('rush mode, the helper lock and the register all work', async () => {
  const { context, page, errors } = await visit();
  await page.goto(url);
  await openSample(page);

  await page.getByRole('button', { name: 'Rush' }).click();
  await page.getByRole('button', { name: 'New quick bill' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Glucose biscuit' }).click();
  await fits(page, 'quick bill');
  await page.getByRole('button', { name: /Take ₹10/ }).click();
  await see(page, 'Bill done');
  await page.getByRole('button', { name: /Exit/ }).click();

  await nav(page, 'Hisaab');
  await page.getByRole('link', { name: /Write from register/ }).click();
  await page.getByRole('button', { name: /Expense/ }).click();
  await page.getByLabel('How much?').fill('75');
  await page.getByRole('button', { name: /Write it down/ }).click();
  await see(page, '1 entry');

  await nav(page, 'Settings');
  await page.getByRole('button', { name: /Lock now/ }).click();
  for (const n of ['1', '2', '3', '4']) await tap(page, n);
  await see(page, 'Type the same 4 numbers again');
  for (const n of ['1', '2', '3', '4']) await tap(page, n);
  await page.getByRole('textbox', { name: 'Owner word' }).fill('Mango');
  await page.getByRole('dialog').getByRole('button', { name: 'Lock now' }).click();
  assert.equal(await page.getByRole('navigation').getByRole('link').count(), 3);
  await page.goto(`${url}#reports`);
  await page.getByRole('button', { name: /Helper mode/ }).click();
  for (const n of ['1', '2', '3', '4']) await tap(page, n);
  await nav(page, 'Settings');
  assert.deepEqual(errors, []);
  await context.close();
});

const typePin = async (page, pin) => { for (const n of pin) await tap(page, n); };
const addItem = async (page, name, price, count) => {
  await nav(page, 'Stock');
  await page.getByRole('button', { name: 'New item', exact: true }).click();
  await page.getByLabel('What is it?').fill(name);
  await page.getByLabel('Selling price').fill(price);
  await page.getByLabel('How many you have').fill(count);
  await page.getByRole('button', { name: 'Save item' }).click();
  await nav(page, 'Bill');
  // The tour opens a moment after the first item appears.
  await page.getByRole('button', { name: 'Skip', exact: true }).click({ timeout: 3000 }).catch(() => {});
};

test('Back closes sign up, a setup step and a sheet; GST counts on a phone shop, in Rush too', async () => {
  const { context, page, errors } = await visit();
  await page.goto(mockUrl);
  await page.getByRole('button', { name: /Sign up/ }).click();
  await page.goBack();
  await see(page, 'Try a sample shop');
  await tap(page, 'Use without account');
  await tap(page, 'Skip');
  await page.getByLabel('Shop name').fill('Phone Store');
  await tap(page, 'Next');
  await page.goBack();
  await page.getByLabel('Shop name').waitFor();
  await tap(page, 'Next');
  await tap(page, 'Next');
  await page.getByRole('button', { name: 'Start with an empty shop' }).click();
  await addItem(page, 'Pen', '100', '1');

  await page.getByRole('button', { name: /Other item/ }).click();
  await page.goBack();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await see(page, 'Phone Store');

  await quick(page, 'Pen').click();
  await page.getByRole('checkbox').click();
  await see(page, '₹105');
  assert.ok(await page.getByRole('checkbox').isChecked());
  // Selling more than was counted is saved, not an error.
  await quick(page, 'Pen').click();
  await page.getByRole('button', { name: 'Yes, sell it' }).click();
  await see(page, '₹210');

  await page.getByRole('button', { name: 'Rush' }).click();
  await page.getByRole('button', { name: 'New quick bill' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pen' }).click();
  await see(page, 'Take ₹105');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the helper lock asks twice, says a wrong PIN, and a forgotten one can be removed', async () => {
  const { context, page, errors } = await visit();
  await page.goto(url);
  await openSample(page);
  await nav(page, 'Settings');
  await page.getByRole('button', { name: /Lock now/ }).click();
  await typePin(page, '1234');
  await typePin(page, '1235');
  await see(page, 'did not match');
  await typePin(page, '1234');
  await see(page, 'Type the same 4 numbers again');
  await typePin(page, '1234');
  await page.getByRole('textbox', { name: 'Owner word' }).fill('Mango');
  await page.getByRole('dialog').getByRole('button', { name: 'Lock now' }).click();
  await page.getByRole('button', { name: /Helper mode/ }).click();
  await typePin(page, '9999');
  await see(page, 'Wrong PIN');
  await tap(page, 'I forgot the PIN');
  await page.waitForTimeout(500); // past the double-tap guard of the sheet that closed just before
  // What a helper can read on the screen or a bill does not open it.
  await page.getByRole('dialog').locator('input').fill('9812345678');
  await tap(page, 'Remove the lock');
  await see(page, 'does not match');
  await page.getByRole('dialog').locator('input').fill('mango');
  await tap(page, 'Remove the lock');
  await nav(page, 'Settings');
  assert.deepEqual(errors, []);
  await context.close();
});

test('moving a phone shop to an account leaves no copy behind, and a second phone does not start a new shop over it', async () => {
  const { context, page, errors } = await visit();
  await page.goto(mockUrl);
  await tap(page, 'Use without account');
  await tap(page, 'Skip');
  await page.getByLabel('Shop name').fill('Moving Store');
  await tap(page, 'Next');
  await tap(page, 'Next');
  await page.getByRole('button', { name: 'Start with an empty shop' }).click();
  await addItem(page, 'Pen', '10', '5');
  await nav(page, 'Settings');
  await page.getByRole('button', { name: /online/i }).first().click();
  await page.getByLabel('Email').fill('move@example.com');
  await page.getByLabel('Password (6 or more)').fill('secret1');
  await page.getByRole('button', { name: 'Create my shop account' }).click();
  await see(page, 'Moving Store');
  await nav(page, 'Settings');
  await tap(page, 'Log out');
  await tap(page, 'Yes');
  await tap(page, 'Use without account');
  await see(page, 'Skip');
  await context.close();

  const second = await visit();
  await second.page.goto(mockUrl);
  await second.page.evaluate((users) => {
    localStorage.setItem('mockDb', 'missing');
    localStorage.setItem('mockUsers', users);
  }, JSON.stringify({ 'move@example.com': { password: 'secret1', user: { uid: 'u1', email: 'move@example.com' } } }));
  await second.page.getByRole('button', { name: 'Sign in' }).click();
  await second.page.getByLabel('Email').fill('move@example.com');
  await second.page.getByLabel('Password', { exact: true }).fill('secret1');
  await second.page.getByRole('button', { name: 'Sign in to my shop' }).click();
  await see(second.page, 'could not be opened yet');
  assert.deepEqual([...errors, ...second.errors], []);
  await second.context.close();
});

test('someone who used the first version can open the new one without internet', async () => {
  const { context, page, errors } = await visit();
  site = 'old';
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  site = 'new';
  await page.reload();
  await see(page, 'Try a sample shop');
  const caches = () => page.evaluate(async () => (await window.caches.keys()).join());
  for (let i = 0; i < 100 && (await caches()).includes('flowops-cache-v2'); i++) await page.waitForTimeout(100);
  assert.match(await caches(), /^oneflow-\w+$/);
  site = 'gone';
  await page.reload();
  await openSample(page);
  await see(page, 'Gupta Kirana Store');
  assert.deepEqual(errors, []);
  await context.close();
});

test('without any storage the sample still opens and says so', async () => {
  const { context, page, errors } = await visit({ serviceWorkers: 'block' });
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'indexedDB']) {
      Object.defineProperty(window, name, { get() { throw new DOMException('blocked', 'SecurityError'); } });
    }
  });
  await page.goto(url);
  await openSample(page);
  await nav(page, 'Settings');
  await see(page, 'does not let OneFlow save');
  await page.goto(`${url}#khata/%`);
  await see(page, 'Money to collect');
  assert.deepEqual(errors, []);
  await context.close();
});

// Rush can open by itself (at the chosen time) while the first tour is still on the billing screen.
test('rush mode covers the billing screen, tour highlight included', async () => {
  const { context, page, errors } = await visit();
  await page.goto(url);
  await page.getByRole('button', { name: /Try a sample shop/ }).click();
  await tap(page, 'Skip');
  await page.locator('.tour-ring').waitFor();
  const box = await page.locator('.tour-ring').boundingBox();
  await page.getByRole('button', { name: /Rush/ }).press('Enter');
  await page.locator('[data-rush]').waitFor();
  assert.ok(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-rush]'), [box.x + box.width / 2, box.y + box.height / 2]), 'something shows through rush mode');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the open bill keeps its customer, Enter in search adds, Back closes the bill, extra stock is only counted when sold', async () => {
  const { context, page, errors } = await visit();
  await page.goto(url);
  await openSample(page);
  const search = page.getByRole('searchbox', { name: /Search or scan/ });
  await search.fill('biscuit');
  await search.press('Enter');
  await see(page, 'This bill (1)');
  await page.getByRole('button', { name: /Customer name/ }).click();
  await page.getByLabel(/Customer name/).fill('Ramesh');
  await page.getByRole('button', { name: /Khata/ }).first().click();
  await nav(page, 'Stock');
  await nav(page, 'Bill');
  assert.equal(await page.getByLabel(/Customer name/).inputValue(), 'Ramesh');
  assert.equal(await page.locator('.seg [aria-pressed="true"]').textContent(), '📘Khata');
  await page.getByRole('button', { name: /Make bill/ }).click();
  await see(page, 'Bill made');
  await page.goBack();
  await see(page, 'Bill is empty');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a sideways phone keeps the tabs, a complaint stays on its own page, and every save is told', async () => {
  const { context, page, errors } = await visit({ viewport: { width: 844, height: 390 } });
  await page.goto(url);
  await openSample(page);
  await page.getByRole('navigation').waitFor();
  await page.getByRole('searchbox', { name: /Search or scan/ }).focus();
  assert.equal(await page.getByRole('navigation').isVisible(), false, 'tabs leave while typing');
  await page.getByRole('searchbox', { name: /Search or scan/ }).blur();
  await nav(page, 'Hisaab');
  await page.getByRole('link', { name: /Write from register/ }).click();
  await page.getByRole('button', { name: /Write it down/ }).click();
  await page.locator('.toast-bad').waitFor();
  await nav(page, 'Khata');
  await page.locator('.toast-bad').waitFor({ state: 'detached', timeout: 1000 });
  await page.getByRole('button', { name: 'New person' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Kavita');
  await page.getByRole('dialog').getByRole('button', { name: /Save/ }).click();
  await see(page, 'Kavita saved in khata');
  assert.deepEqual(errors, []);
  await context.close();
});
