import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleShop } from '../src/data/sampleShop.js';
import { periodOf } from '../src/utils/dates.js';
import { replay, sellOnPhone, setInternet, twoPhones } from '../src/utils/story.js';
import {
  addEntry, addStock, applySteps, cancelBill, emptyShop, everythingAsSteps, inStock, isShop, readShop, removeEntry, report,
  saveCustomer, saveItem, sell, takePayment, upiArrived,
} from '../src/utils/shop.js';

const at = '2026-12-23T06:30:00.000Z';
const day = periodOf(new Date(at), 'day');
const sugar = { id: 'sugar', name: 'Sugar', unit: 'kg', price: 45, costPrice: 40, stock: 10, minStock: 3, barcode: '890', supplierId: '' };
const soap = { id: 'soap', name: 'Soap', unit: 'piece', price: 0.1, costPrice: null, stock: 5, minStock: 5, barcode: '', supplierId: '' };

const run = (shop, ...jobs) => jobs.reduce((now, job) => applySteps(now, job(now)), shop);
const shop = run(emptyShop({ name: 'Test' }), (s) => saveItem(s, sugar), (s) => saveItem(s, soap), (s) => saveCustomer(s, { id: 'ram', name: 'Ram' }));
const item = (s, id) => s.products.find((p) => p.id === id);
const ram = (s) => s.customers[0];
const sale = (id, qty, payment = 'Cash', more = {}) => (s) => sell(s, {
  id, payment, at, customerId: payment === 'Khata' ? 'ram' : null, lines: [{ id: 'sugar', name: 'Sugar', price: 45, qty }], ...more,
});
const fails = (key, job) => assert.throws(job, { message: key });

test('a sale lowers stock and counts once, even when saved twice', () => {
  const after = run(shop, sale('b1', 2.5), sale('b1', 2.5));
  assert.equal(after.bills.length, 1);
  assert.equal(after.bills[0].total, 112.5);
  assert.equal(item(after, 'sugar').stock, 7.5);
});

test('totals are exact to the paisa', () => {
  const after = run(shop, (s) => sell(s, { id: 'b', payment: 'Cash', at, lines: [{ id: 'soap', name: 'Soap', price: 0.1, qty: 3 }] }));
  assert.equal(after.bills[0].total, 0.3);
  const cents = run(shop, ...[1, 2, 3].map((n) => (s) => addEntry(s, { id: `e${n}`, type: 'Sale', amount: 0.1, description: '', at })));
  assert.equal(report(cents, ...day).sales, 0.3);
});

test('20 rupees of sugar costs exactly 20 rupees', () => {
  const after = run(shop, (s) => sell(s, { id: 'b', payment: 'UPI', at, lines: [{ id: 'sugar', name: 'Sugar', price: 45, qty: 0.444, total: 20 }] }));
  assert.equal(after.bills[0].total, 20);
  assert.equal(item(after, 'sugar').stock, 9.556);
});

test('stock never goes below zero in one shop', () => {
  fails('err.stock', () => sale('b', 10.5)(shop));
  fails('err.qty', () => sale('b', -1)(shop));
  fails('err.emptyBill', () => sell(shop, { id: 'b', payment: 'Cash', at, lines: [] }));
});

test('a credit sale, a part payment and too much money', () => {
  const owed = run(shop, sale('b1', 2, 'Khata'));
  assert.equal(ram(owed).due, 90);
  fails('err.tooMuch', () => takePayment(owed, { id: 'p', customerId: 'ram', amount: 90.01, method: 'Cash', at }));
  fails('err.amount', () => takePayment(owed, { id: 'p', customerId: 'ram', amount: null, method: 'Cash', at }));
  const pay = (s) => takePayment(s, { id: 'p1', customerId: 'ram', amount: 40, method: 'Cash', at });
  const paid = run(owed, pay, pay);
  assert.equal(ram(paid).due, 50);
  assert.deepEqual(ram(paid).transactions.map((x) => x.amount), [90, 40]);
  const r = report(paid, ...day);
  assert.equal(r.sales, 90, 'the payment is not a second sale');
  assert.equal(r.cash, 40);
  fails('err.alreadyPaid', () => cancelBill(paid, 'b1'));
});

test('credit needs a name', () => {
  fails('err.who', () => sale('b', 1, 'Khata', { customerId: 'nobody' })(shop));
  fails('err.sameCustomer', () => saveCustomer(shop, { id: 'x', name: ' ram ' }));
});

test('cancelling a bill puts everything back', () => {
  const after = run(shop, sale('b1', 4, 'Khata'), (s) => cancelBill(s, 'b1'), (s) => cancelBill(s, 'b1'));
  assert.equal(item(after, 'sugar').stock, 10);
  assert.equal(ram(after).due, 0);
  assert.deepEqual(ram(after).transactions, []);
  for (const payment of ['Cash', 'UPI', 'Card']) {
    const back = run(shop, sale('b1', 4, payment), (s) => cancelBill(s, 'b1'));
    assert.deepEqual([item(back, 'sugar').stock, back.bills.length], [10, 0], payment);
  }
});

test('two phones without internet add up when they meet again', () => {
  const start = run(shop, sale('b0', 1, 'Khata'));
  const phoneA = [...sale('a', 2, 'Khata')(start), ...saveItem(start, { ...item(start, 'sugar'), price: 50 })];
  const phoneB = [
    ...sale('b', 3)(start),
    ...takePayment(start, { id: 'p', customerId: 'ram', amount: 45, method: 'UPI', at }),
    ...addStock(start, { id: 'sugar', qty: 10 }),
  ];
  for (const steps of [[...phoneA, ...phoneB], [...phoneB, ...phoneA]]) {
    const after = applySteps(start, steps);
    assert.equal(item(after, 'sugar').stock, 14);
    assert.equal(item(after, 'sugar').price, 50);
    assert.equal(ram(after).due, 90);
    assert.equal(after.bills.length, 3);
  }
});

test('two phones selling the last kilo show zero, not a minus', () => {
  const start = run(shop, sale('b0', 9));
  const after = applySteps(start, [...sale('a', 1)(start), ...sale('b', 1)(start)]);
  assert.equal(inStock(item(after, 'sugar')), 0);
  assert.equal(after.bills.length, 3);
});

test('new stock mixes the buying price by quantity', () => {
  const after = run(shop, (s) => addStock(s, { id: 'sugar', qty: 10, cost: 50 }));
  assert.equal(item(after, 'sugar').costPrice, 45);
  assert.equal(item(after, 'sugar').stock, 20);
});

test('the same delivery sent twice is added once', () => {
  const came = (s) => addStock(s, { id: 'sugar', qty: 10, once: 'd1' });
  assert.equal(item(run(shop, came, came), 'sugar').stock, 20);
  assert.equal(item(run(shop, came, (s) => addStock(s, { id: 'sugar', qty: 1, once: 'd2' })), 'sugar').stock, 21);
});

test('changing a price does not undo a sale made meanwhile', () => {
  const steps = saveItem(shop, { id: 'sugar', price: 50 });
  assert.deepEqual(steps, [{ list: 'products', id: 'sugar', set: { price: 50 } }]);
  const after = applySteps(run(shop, sale('b1', 4)), steps);
  assert.equal(item(after, 'sugar').stock, 6);
  assert.equal(item(run(after, (s) => saveItem(s, { id: 'sugar', stock: 9 })), 'sugar').stock, 9);
});

test('a damaged copy is refused', () => {
  const good = run(shop, sale('b1', 1, 'Khata'), sale('b2', 1));
  assert.ok(isShop(good));
  assert.ok(isShop(sampleShop()));
  assert.ok(isShop(JSON.parse(JSON.stringify(good))));
  const broken = {
    nothing: null, 'no business': { ...good, business: null }, 'no list': { ...good, bills: undefined }, 'empty record': { ...good, products: [null] },
    'price is text': { ...good, products: [{ ...sugar, price: 'x' }] }, 'lines are text': { ...good, bills: [{ ...good.bills[0], items: 'abc' }] },
    'no date': { ...good, bills: [{ ...good.bills[0], createdAt: 'soon' }] }, 'same id twice': { ...good, products: [sugar, sugar] },
    'khata is not a list': { ...good, customers: [{ ...good.customers[0], transactions: {} }] },
  };
  for (const [what, copy] of Object.entries(broken)) assert.equal(isShop(copy), false, what);
});

test('the page that explains a sale uses the real one', () => {
  const after = run(shop, sale('b1', 2, 'Khata'));
  const told = replay(after, 'b1');
  assert.equal(item(told.before, 'sugar').stock, 10);
  assert.deepEqual(told.after, after);
  assert.equal(replay(after, 'gone'), null);
  assert.ok(replay(run(shop, sale('b2', 1)), 'b2'));
});

test('the two phones on the page add up, and the old way does not', () => {
  let state = setInternet(twoPhones(shop), false, 'Sugar');
  for (const phone of [0, 1, 1]) state = sellOnPhone(state, phone, 'Sugar');
  assert.equal(item(state.online, 'sugar').stock, 10);
  assert.deepEqual(state.phones.map((p) => p.waiting.length), [1, 2]);
  state = setInternet(state, true, 'Sugar');
  assert.equal(item(state.online, 'sugar').stock, 7);
  assert.equal(state.naive, 8);
});

test('profit counts only sales with a known buying price', () => {
  const after = run(
    shop, sale('b1', 2), sale('b2', 1, 'UPI'), sale('b3', 1, 'Card'),
    (s) => sell(s, { id: 'b4', payment: 'Cash', at, lines: [{ name: 'Other', price: 30, qty: 1 }] }),
    (s) => addEntry(s, { id: 'e', type: 'Expense', amount: 5, description: 'tea', at }),
  );
  const r = report(after, ...day);
  assert.equal(r.sales, 210);
  assert.equal(r.profit, 15);
  assert.equal(r.unknownCost, 30);
  assert.equal(r.cash, 115);
  assert.equal(Object.values(r.paidBy).reduce((a, b) => a + b), 210);
  assert.equal(r.unchecked.length, 1);
  assert.equal(report(run(after, () => upiArrived('b2')), ...day).unchecked.length, 0);
  assert.equal(report(run(after, (s) => removeEntry(s, 'e')), ...day).profit, 20);
});

test('a bill just after midnight belongs to the new local day', () => {
  const [from, to] = periodOf(new Date(2026, 11, 23, 15), 'day');
  const after = run(shop, sale('b1', 1, 'Cash', { at: new Date(2026, 11, 23, 0, 10).toISOString() }), sale('b2', 1, 'Cash', { at: new Date(2026, 11, 22, 23, 50).toISOString() }));
  assert.deepEqual(report(after, from, to).bills.map((b) => b.id), ['b1']);
});

test('records from the first version are read correctly', () => {
  const old = readShop({
    business: { name: 'My Store', fullName: 'Asha Store' },
    products: [{ id: 7, name: 'Tea', price: 10, costPrice: 0, stock: '4', minStock: 2 }, { id: 8, stock: -2 }],
    bills: [{ id: '12', total: 20, createdAt: at, payment: 'Cash', items: [{ id: 7, name: 'Tea', qty: 2, price: 10, costPrice: 8 }] }],
    manualEntries: [{ id: 'S1', type: 'Sale', description: 'Khata Settlement', amount: 50, createdAt: at }],
  });
  assert.equal(old.business.name, 'Asha Store');
  assert.deepEqual(old.products.map((p) => [p.id, p.costPrice, p.stock]), [['7', null, 4]]);
  const r = report(old, ...day);
  assert.equal(r.sales, 20);
  assert.equal(r.profit, 4);
  assert.equal(r.collected, 50);
  assert.equal(sale('new', 1)({ ...old, products: [{ ...sugar }] })[0].set.number, 13);
});

test('moving a shop to an account keeps every record', () => {
  const full = run(shop, sale('b1', 2, 'Khata'));
  assert.deepEqual(applySteps(emptyShop(), everythingAsSteps(full)), full);
});

test('the sample shop is a possible shop at any hour', () => {
  for (const now of [new Date(2026, 0, 1, 0, 5), new Date(2026, 5, 30, 14), new Date(2026, 11, 31, 23, 59)]) {
    const s = sampleShop(now);
    assert.ok(s.products.every((p) => p.stock >= 0));
    assert.ok(s.bills.every((b) => new Date(b.createdAt) <= now));
    for (const c of s.customers) {
      const owed = c.transactions.reduce((sum, x) => sum + (x.type === 'credit' ? x.amount : -x.amount), 0);
      assert.ok(Math.abs(owed - c.due) < 0.005);
    }
  }
});
