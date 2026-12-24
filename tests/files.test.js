import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemsFromCSV, itemsToCSV, parseCSV, toCSV } from '../src/utils/csvUtils.js';
import { explain } from '../src/utils/errors.js';
import { readNumber, round, rupees, sum } from '../src/utils/money.js';
import { canPrintSmall, receiptBytes } from '../src/utils/receipt.js';
import { applySteps, emptyShop, phoneDigits, saveItem, ShopError } from '../src/utils/shop.js';
import { TEXT, translator } from '../src/utils/text.js';

const item = { id: 'a', name: '=2+5, "best"', unit: 'kg', price: 45.5, costPrice: 40, stock: 2.5, minStock: 1, barcode: '0012', category: 'Staples', supplierId: '' };
const shop = applySteps(emptyShop(), saveItem(emptyShop(), item));

test('a name that looks like a formula cannot run in Excel', () => {
  for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1']) assert.match(toCSV(['x'], [[bad]]), /"'/);
  assert.match(toCSV(['x'], [[-5]]), /"-5"/);
});

test('an item list survives a round trip', () => {
  const back = itemsFromCSV(emptyShop(), itemsToCSV(shop.products));
  assert.deepEqual([back.saved, back.skipped], [1, 0]);
  assert.deepEqual({ ...applySteps(emptyShop(), back.steps).products[0], id: 'a' }, item);
});

test('bringing in a list updates known items and leaves out bad rows', () => {
  const list = 'Name,Selling price,Stock\n"=2+5, ""best""",50,4\nMilk,30,\nBad,abc,1\n,5,1\nMinus,10,-3\n';
  const { steps, saved, skipped } = itemsFromCSV(shop, list);
  assert.deepEqual([saved, skipped], [2, 3]);
  const after = applySteps(shop, steps);
  assert.deepEqual(after.products.map((p) => [p.id === 'a', p.price, p.stock, p.costPrice]), [[true, 50, 4, 40], [false, 30, 0, null]]);
});

test('Excel damage and wrong files are named', () => {
  const { steps, saved, barcodes } = itemsFromCSV(shop, 'Name,Unit,Price,Barcode\n"=2+5, ""best""",KG,45.5,8.90123E+12\nOil,Ltr,99,\n');
  const after = applySteps(shop, steps);
  assert.deepEqual([saved, barcodes], [2, 1]);
  assert.deepEqual(after.products.map((p) => [p.unit, p.barcode]), [['kg', '0012'], ['litre', '']]);
  assert.throws(() => itemsFromCSV(shop, 'Name;Selling price\nA;4'), { message: 'err.columns' });
  assert.equal(itemsFromCSV(shop, `Name,Price\n${'x'.repeat(400)},4`).skipped, 1);
});

test('money rounds the same way everywhere', () => {
  for (let p = 1; p <= 30000; p += 7) {
    for (const qty of [0.05, 0.1, 0.125, 0.25, 0.75, 1.5]) {
      const exact = Math.floor((p * qty * 1000 + 500) / 1000) / 100;
      assert.equal(round((p / 100) * qty), exact);
      assert.equal(sum([(p / 100) * qty]), exact);
      assert.equal(sum([-(p / 100) * qty]), 0 - exact);
    }
  }
});

test('quotes, commas and line breaks inside a cell', () => {
  assert.deepEqual(parseCSV('\uFEFF"a, ""b""","c\nd"\r\n\r\n1,2'), [['a, "b"', 'c\nd'], ['1', '2']]);
});

test('typed numbers', () => {
  assert.equal(readNumber(' ₹1,250.50 '), 1250.5);
  assert.equal(readNumber('5.'), 5);
  for (const bad of ['', '.', 'abc', '-5', '1e9', '1.234', '99999999', '1.2.3']) assert.equal(readNumber(bad), null, bad);
  assert.equal(readNumber('2.5', { places: 0 }), null);
  assert.equal(rupees(123456.5), '₹1,23,456.50');
  assert.equal(rupees(-20), '−₹20');
});

test('phone numbers for WhatsApp', () => {
  assert.equal(phoneDigits('98100 00000'), '919810000000');
  assert.equal(phoneDigits('098100-00000'), '919810000000');
  assert.equal(phoneDigits('+91 98100 00000'), '919810000000');
  assert.equal(phoneDigits('123'), '');
});

test('the receipt carries this shop’s own name and real totals', () => {
  const bill = { number: 7, createdAt: '2026-12-23T06:30:00.000Z', total: 20, payment: 'Cash', customerName: '', items: [{ name: 'Sugar', qty: 0.444, price: 45, total: 20 }] };
  const paper = String.fromCharCode(...receiptBytes({ name: 'Asha Store' }, bill));
  assert.match(paper, /Asha Store/);
  assert.match(paper, /0\.444 x 45 +20\n/);
  assert.match(paper, /Rs 20/);
  assert.ok(canPrintSmall({ name: 'Asha Store' }, bill));
  assert.ok(!canPrintSmall({ name: 'आशा स्टोर' }, bill));
});

test('messages name the real cause', () => {
  const t = translator('en');
  assert.equal(explain(new ShopError('err.tooMuch', { name: 'Ram', due: 90 }), t), 'Ram only owes ₹90');
  assert.match(explain({ code: 'permission-denied' }, t), /safety rules/);
  assert.match(explain({ name: 'QuotaExceededError', code: 22 }, t), /no space/);
  assert.match(explain({ code: 'auth/new-thing' }, t), /auth\/new-thing/);
});

test('every line exists in all three languages with the same blanks', () => {
  const blanks = (line) => [...line.matchAll(/\{\w+\}/g)].map(String).sort().join();
  for (const [key, lines] of Object.entries(TEXT)) {
    assert.equal(lines.length, 3, key);
    assert.ok(lines.every(Boolean), key);
    assert.equal(new Set(lines.map(blanks)).size, 1, key);
  }
});
