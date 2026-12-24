import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake } from './fakeFirebase.js';
import {
  addStock, applySteps, emptyShop, everythingAsSteps, nextNumber, removeCustomer, saveCustomer, saveItem, sell, takePayment, undoPayment,
} from '../src/utils/shop.js';

const cloud = await import('../src/services/cloudShop.js');
const at = '2026-12-23T06:30:00.000Z';
const run = (shop, ...jobs) => jobs.reduce((now, job) => applySteps(now, job(now)), shop);
const base = run(
  emptyShop({ name: 'Test' }),
  (s) => saveItem(s, { id: 'tea', name: 'Tea', unit: 'packet', price: 100, costPrice: null, stock: 1, minStock: 3, barcode: '' }),
  (s) => saveCustomer(s, { id: 'ram', name: 'Ram' }),
);
const reset = (docs = {}) => Object.assign(fake, { docs, writes: [], log: [], pending: Promise.resolve() });
const hasUndefined = (value) => value === undefined || (value !== null && typeof value === 'object' && Object.values(value).some(hasUndefined));

test('logging out waits for unsent bills, and keeps the phone copy when they cannot be sent', async (t) => {
  reset();
  fake.pending = new Promise(() => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const leaving = cloud.leave('u1');
  t.mock.timers.tick(5000);
  await assert.rejects(leaving, { message: 'set.signOutWait' });
  assert.deepEqual(fake.log, []);
  fake.pending = Promise.resolve();
  t.mock.timers.reset();
  await cloud.leave('u1');
  assert.deepEqual(fake.log, ['signOut', 'terminate', 'clear']);
});

test('selling more than was counted writes nothing undefined, also from an older phone shop', async () => {
  const steps = addStock(base, { id: 'tea', qty: 2 });
  assert.ok(!hasUndefined(steps));
  reset();
  const damaged = run(base, () => [{ list: 'products', id: 'tea', set: { lastDelivery: undefined } }]);
  await cloud.write('u1', everythingAsSteps(damaged));
  assert.ok(fake.writes.length);
  assert.ok(!hasUndefined(fake.writes));
});

test('a second phone with nothing typed does not wipe the shop name', async () => {
  assert.deepEqual(everythingAsSteps(emptyShop({ name: '' })), []);
  reset({ 'stores/u1': { business: { name: 'Asha Store' } } });
  await cloud.sendWaiting('u1', emptyShop({ name: '' }));
  await cloud.sendWaiting('u1', base);
  assert.ok(!fake.writes.some((w) => w.ref === 'stores/u1'));
  assert.ok(fake.writes.some((w) => w.ref === 'stores/u1/products/tea'));
});

test('sending again skips register entries already online, which the rules would refuse', async () => {
  const shop = run(
    base,
    (s) => sell(s, { id: 'b', at, payment: 'Khata', customerId: 'ram', lines: [{ id: 'tea', name: 'Tea', price: 100, qty: 1 }] }),
    (s) => takePayment(s, { id: 'p1', customerId: 'ram', amount: 10, method: 'Cash', at }),
    (s) => takePayment(s, { id: 'p2', customerId: 'ram', amount: 5, method: 'Cash', at }),
  );
  const online = { 'stores/u1/manualEntries/p1': { amount: 10, type: 'Payment', createdAt: at } };
  for (const send of [cloud.moveShop, cloud.sendWaiting]) {
    reset(online);
    await send('u1', shop);
    assert.deepEqual(fake.writes.filter((w) => w.ref.includes('manualEntries')).map((w) => w.ref), ['stores/u1/manualEntries/p2']);
  }
});

test('a payment typed by mistake can be undone, and only then can the name be removed', () => {
  const owed = run(base, (s) => sell(s, { id: 'b', at, payment: 'Khata', customerId: 'ram', lines: [{ id: 'tea', name: 'Tea', price: 100, qty: 1 }] }));
  const paid = run(owed, (s) => takePayment(s, { id: 'p', customerId: 'ram', amount: 100, method: 'Cash', at }));
  const back = run(paid, (s) => undoPayment(s, { customerId: 'ram', id: 'p' }));
  assert.equal(back.customers[0].due, 100);
  assert.deepEqual(back.manualEntries, []);
  assert.deepEqual(back.customers[0].transactions.map((x) => x.type), ['credit']);
  assert.deepEqual(undoPayment(back, { customerId: 'ram', id: 'p' }), []);
  assert.throws(() => removeCustomer(back, 'ram'), { message: 'err.hasDue' });
  assert.deepEqual(run(paid, (s) => removeCustomer(s, 'ram')).customers, []);
});

test('bill numbers carry on from a bill too old to be loaded', () => {
  assert.equal(nextNumber({ ...emptyShop(), lastNumber: 41 }), 42);
});
