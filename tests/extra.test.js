import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelBill, sell } from '../src/utils/shop.js';

test('selling more than counted empties the shelf, and cancelling gives back only what was taken', () => {
  const shop = { bills: [], customers: [], products: [{ id: 'pen', name: 'Pen', unit: 'piece', price: 10, stock: 1 }] };
  const sale = { id: 'b1', lines: [{ id: 'pen', qty: 3, price: 10 }], payment: 'Cash', at: '2026-01-01T10:00:00Z' };
  assert.throws(() => sell(shop, sale));
  const [{ set }, stock] = sell(shop, { ...sale, lines: [{ ...sale.lines[0], extra: true }] });
  assert.equal(stock.add.stock, -1);
  const back = cancelBill({ ...shop, bills: [{ id: 'b1', ...set }] }, 'b1').find((s) => s.list === 'products');
  assert.equal(back.add.stock, 1);
});
