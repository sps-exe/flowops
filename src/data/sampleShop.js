import { addEntry, applySteps, emptyShop, saveCustomer, saveItem, sell, takePayment, upiArrived } from '../utils/shop.js';

// name, unit, price, buying price, first stock, reminder level, supplier
const ITEMS = [
  ['Sugar', 'kg', 45, 40, 24, 10, 1], ['Toor dal', 'kg', 160, 142, 10, 8, 1], ['Rice', 'kg', 62, 54, 80, 15, 1],
  ['Chana', 'kg', 95, 82, 12, 6, 1], ['Mustard oil 1 L', 'bottle', 175, 160, 24, 8, 1], ['Glucose biscuit', 'packet', 10, 8.5, 34, 20, 2],
  ['Atta 5 kg', 'bag', 240, 218, 14, 6, 1], ['Tea 250 g', 'packet', 130, 112, 14, 6, 2], ['Milk 500 ml', 'packet', 34, 32, 40, 15, 2],
  ['Noodles', 'packet', 14, 12, 50, 15, 2], ['Bath soap', 'piece', 38, 32, 36, 10, 2], ['Turmeric', 'kg', 280, 236, 2, 1, 1],
  ['Cold drink 1 L', 'bottle', 70, 61, 10, 6, 2], ['Washing powder', 'packet', 65, 56, 16, 6, 2], ['Salt 1 kg', 'packet', 28, 23.5, 13, 8, 1],
];

// Each bill: time, how it was paid, then item number and quantity. K0 to K3 is the khata of that customer.
const DAY = [
  ['8:12', 'Cash', [8, 2], [5, 3]], ['8:47', 'UPI', [6, 1], [0, 1.5]], ['9:20', 'K0', [1, 1], [4, 1]],
  ['10:35', 'Cash', [9, 4]], ['12:10', 'UPI', [2, 5], [3, 0.5]], ['17:40', 'Cash', [7, 1], [0, 1], [5, 2]],
  ['18:25', 'K1', [2, 3], [10, 2]], ['19:05', 'UPI', [12, 1], [9, 3]], ['19:50', 'Cash', [13, 1], [14, 1]],
];

const CATEGORY = 'Staples Staples Staples Staples Oil Snacks Staples Drinks Dairy Snacks Home Spices Drinks Home Spices'.split(' ');
const PEOPLE = ['Ramesh (tea stall)', 'Sunita ji', 'Imran bhai', 'Meera didi'];

export function sampleShop(now = new Date()) {
  let shop = {
    ...emptyShop({ name: 'Gupta Kirana Store', owner: 'Gupta ji', location: 'Sonipat', goal: '4000', setup: 'done' }),
    suppliers: [{ id: 's1', name: 'Mandi wholesale', phone: '' }, { id: 's2', name: 'City distributor', phone: '' }],
  };
  const run = (steps) => { shop = applySteps(shop, steps); };

  ITEMS.forEach(([name, unit, price, costPrice, stock, minStock, supplier], i) => run(saveItem(shop, {
    id: `i${i}`, name, unit, price, costPrice, stock, minStock, supplierId: `s${supplier}`, barcode: '', category: CATEGORY[i],
  })));
  PEOPLE.forEach((name, i) => run(saveCustomer(shop, { id: `c${i}`, name })));

  const at = (daysAgo, time) => {
    const [h, m] = time.split(':').map(Number);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, h, m);
  };

  for (let day = 6; day >= 0; day--) {
    DAY.filter((_, i) => day < 2 || (i + day) % 3 === 0).forEach(([time, paid, ...items], i) => {
      // Early in the morning today's bills move closer to midnight, never into the future.
      const share = (now - at(0, '0:00')) / 864e5;
      const when = day ? at(day, time) : new Date(at(0, '0:00').getTime() + (at(0, time) - at(0, '0:00')) * share);
      const id = `b${day}-${i}`;
      const khata = paid[0] === 'K';
      run(sell(shop, {
        id,
        at: when.toISOString(),
        lines: items.map(([n, qty]) => ({ ...shop.products[n], qty })),
        payment: khata ? 'Khata' : paid,
        customerId: khata ? `c${(Number(paid[1]) + day) % 4}` : null,
      }));
      if (day && paid === 'UPI') run(upiArrived(id));
    });
    if (day === 3) run(takePayment(shop, { id: 'p1', customerId: 'c0', amount: 100, method: 'Cash', at: at(3, '20:00').toISOString() }));
    if (day === 1) run(addEntry(shop, { id: 'e1', type: 'Expense', amount: 120, description: 'Auto from the mandi', at: at(1, '11:00').toISOString() }));
  }
  return shop;
}
