import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleShop } from '../src/data/sampleShop.js';
import { starterSteps, STARTER } from '../src/data/starterItems.js';
import { periodOf } from '../src/utils/dates.js';
import { receiptBytes } from '../src/utils/receipt.js';
import {
  addEntry, addStock, applySteps, askFirst, busiestHour, cancelBill, emptyShop, readShop, report, salesByItem,
  saveCustomer, saveItem, savePrefs, saveSupplier, sell, stockFilters, takePayment, wipeSteps,
} from '../src/utils/shop.js';
import { LANGUAGES, TEXT, translator } from '../src/utils/text.js';

const at = '2026-12-23T06:30:00.000Z';
const run = (shop, ...jobs) => jobs.reduce((now, job) => applySteps(now, job(now)), shop);
const base = run(
  emptyShop({ name: 'Test' }),
  (s) => saveItem(s, { id: 'tea', name: 'Tea', unit: 'packet', price: 100, costPrice: 80, stock: 20, minStock: 3, barcode: '' }),
  (s) => saveCustomer(s, { id: 'ram', name: 'Ram' }),
);
const sale = (id, qty, more = {}) => (s) => sell(s, { id, at, payment: 'Cash', lines: [{ id: 'tea', name: 'Tea', price: 100, qty }], ...more });

test('GST is added to the bill and the receipt, and is not counted as profit', () => {
  const after = run(base, sale('b1', 2, { withGst: true }));
  assert.equal(after.bills[0].total, 210);
  assert.equal(after.bills[0].gst, 10);
  const r = report(after, ...periodOf(new Date(at), 'day'));
  assert.equal(r.sales, 210);
  assert.equal(r.profit, 40);
  assert.equal(r.margin, 20);
  assert.equal(r.unknownCost, 0);
  assert.match(String.fromCharCode(...receiptBytes(after.business, after.bills[0])), /GST 5%/);
  assert.equal(run(after, (s) => cancelBill(s, 'b1')).products[0].stock, 20);
});

test('stock bought from the register leaves the cash box but is not an expense', () => {
  const after = run(base, sale('b1', 2), (s) => addEntry(s, { id: 'e1', type: 'Stock', amount: 50, description: '', at }));
  const r = report(after, ...periodOf(new Date(at), 'day'));
  assert.equal(r.cash, 150);
  assert.equal(r.spent, 0);
});

test('sold today, last sold and the fast and slow filters come from the bills', () => {
  const after = run(base, sale('b1', 6));
  const stats = salesByItem(after, new Date(at));
  assert.deepEqual(stats.tea, { today: 6, week: 6, last: at });
  assert.ok(stockFilters.fast(after.products[0], stats));
  assert.ok(!stockFilters.slow(after.products[0], stats));
  assert.ok(stockFilters.slow(base.products[0], {}));
});

test('adding stock can name the supplier, and a supplier keeps what they bring and where', () => {
  const after = run(
    base,
    (s) => saveSupplier(s, { id: 's', name: 'Mandi', items: 'Tea', location: 'Sonipat' }),
    (s) => addStock(s, { id: 'tea', qty: 5, cost: 90, once: 'd1', supplierId: 's' }),
  );
  assert.equal(after.products[0].supplierId, 's');
  assert.equal(after.products[0].costPrice, 82);
  assert.equal(readShop(after).suppliers[0].location, 'Sonipat');
});

test('owner settings are saved without a shop name, and a reset empties everything', () => {
  const after = run(base, () => savePrefs({ goal: '4000' }), sale('b1', 1));
  assert.equal(after.business.goal, '4000');
  const empty = run(after, wipeSteps);
  assert.deepEqual([empty.products, empty.customers, empty.bills, empty.business.name, empty.business.goal], [[], [], [], '', '']);
});

test('who to ask first is the one who has gone longest without paying', () => {
  const after = run(
    base,
    (s) => saveCustomer(s, { id: 'sita', name: 'Sita' }),
    sale('b1', 1, { payment: 'Khata', customerId: 'ram', at: '2026-12-01T06:00:00.000Z' }),
    sale('b2', 3, { payment: 'Khata', customerId: 'sita', at: '2026-12-10T06:00:00.000Z' }),
  );
  assert.equal(askFirst(after).name, 'Ram');
  const paid = run(after, (s) => takePayment(s, { id: 'p', customerId: 'ram', amount: 10, method: 'Cash', at }));
  assert.equal(askFirst(paid).name, 'Sita');
  assert.equal(busiestHour(base), null);
  assert.ok(busiestHour(sampleShop(new Date(at))) >= 0);
});

test('the starter list adds items once, in the chosen language', () => {
  const picked = STARTER.map((row, i) => ({ i, price: row[2], stock: 10 }));
  const shop = run(emptyShop({ name: 'N' }), (s) => starterSteps(s, picked, 'hi'));
  assert.equal(shop.products.length, STARTER.length);
  assert.equal(shop.products[0].name, 'चीनी');
  assert.equal(starterSteps(shop, picked, 'hi').length, 0);
});

test('every line exists in all three languages with the same blanks', () => {
  const blanks = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
  for (const [key, row] of Object.entries(TEXT)) {
    assert.equal(row.length, LANGUAGES.length, key);
    for (const line of row) {
      assert.ok(line.trim(), key);
      assert.equal(blanks(line), blanks(row[0]), key);
    }
  }
});

test('one of something is not called many, and ready types are translated', () => {
  assert.equal(translator('en')('man.count', { n: 1 }), '1 entry');
  assert.equal(translator('en')('man.count', { n: 2 }), '2 entries');
  assert.equal(translator('hi').category('Oil'), 'तेल');
  assert.equal(translator('hi').category('Pooja'), 'Pooja');
});
