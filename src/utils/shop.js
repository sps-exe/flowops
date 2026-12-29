import { paise, round, sum } from './money.js';

export const PAYMENTS = ['Cash', 'UPI', 'Card', 'Khata'];
export const LISTS = ['products', 'customers', 'suppliers', 'bills', 'manualEntries'];
export const emptyShop = (business = {}) => ({
  business, products: [], customers: [], suppliers: [], bills: [], manualEntries: [],
});

export class ShopError extends Error {
  constructor(key, values) {
    super(key);
    this.values = values;
  }
}

export const newId = () => crypto.randomUUID();
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---- Every change is a list of small steps -------------------------------
// { list, id, set, add, push, pull } or { list, id, remove: true }
// `add` is a difference, not a new total, so changes from two phones add up.

const join = (old = [], { push, pull }) => {
  if (pull) return old.filter((x) => x.id !== pull.id);
  return old.some((x) => x.id === push.id) ? old : [...old, push];
};

const applyStep = (item, { set = {}, add = {}, push, pull }) => {
  const next = { ...item, ...set };
  for (const [key, by] of Object.entries(add)) next[key] = round((item[key] || 0) + by, 3);
  if (push || pull) next.transactions = join(item.transactions, { push, pull });
  return next;
};

export function applySteps(shop, steps) {
  const next = { ...shop };
  for (const step of steps) {
    if (step.list === 'business') {
      next.business = { ...next.business, ...step.set };
      continue;
    }
    const items = next[step.list];
    if (step.remove) next[step.list] = items.filter((x) => x.id !== step.id);
    else if (items.some((x) => x.id === step.id)) {
      next[step.list] = items.map((x) => (x.id === step.id ? applyStep(x, step) : x));
    } else next[step.list] = [...items, applyStep({ id: step.id }, step)];
  }
  return next;
}

// An empty profile field is never sent: it would wipe the name already saved online.
export const everythingAsSteps = (shop) => {
  const business = Object.fromEntries(Object.entries(shop.business).filter(([, value]) => value !== '' && value != null));
  return [
    ...(Object.keys(business).length ? [{ list: 'business', set: business }] : []),
    ...LISTS.flatMap((list) => shop[list].map(({ id, ...set }) => ({ list, id, set }))),
  ];
};

// ---- Reading saved records, including ones made by older versions ---------
const text = (value) => String(value ?? '').trim();
const amount = (value) => round(value, 2);

const UNIT_NAMES = {
  kg: ['kgs', 'kilo', 'kilos'], litre: ['l', 'ltr', 'liter', 'litres'], piece: ['pc', 'pcs', 'pieces'], packet: ['pack', 'packs', 'packets', 'pkt'],
  bottle: ['bottles'], bag: ['bags'], box: ['boxes'],
};
export const readUnit = (unit) => {
  const typed = text(unit).toLowerCase();
  return Object.keys(UNIT_NAMES).find((name) => name === typed || UNIT_NAMES[name].includes(typed)) || text(unit) || 'piece';
};

const readers = {
  products: (p) => ({
    ...p,
    name: text(p.name),
    unit: readUnit(p.unit),
    barcode: text(p.barcode),
    category: text(p.category),
    supplierId: p.supplierId == null ? '' : String(p.supplierId),
    price: amount(p.price),
    costPrice: Number(p.costPrice) > 0 ? amount(p.costPrice) : null,
    stock: round(p.stock, 3),
    minStock: Math.max(0, round(p.minStock ?? 5, 3)),
  }),
  customers: (c) => ({ ...c, name: text(c.name), phone: text(c.phone), due: amount(c.due), transactions: c.transactions || [] }),
  suppliers: (s) => ({ ...s, name: text(s.name), phone: text(s.phone), items: text(s.items), location: text(s.location) }),
  bills: (b) => ({ ...b, number: Number(b.number ?? b.id) || 0, total: amount(b.total), items: b.items || [] }),
  // Older versions wrote a khata payment down as a sale, which counted it twice.
  manualEntries: (e) => ({
    ...e,
    amount: amount(e.amount),
    type: e.description === 'Khata Settlement' ? 'Payment' : e.type,
    method: e.method || 'Cash',
  }),
};

export const readList = (list, items) => items
  .map((item) => readers[list]({ ...item, id: String(item.id) }))
  // An item deleted on one phone and sold on another comes back without a name.
  .filter((item) => !['products', 'customers', 'suppliers'].includes(list) || item.name);

// Older versions let people edit fullName and kept the first name in name.
export const readBusiness = (b = {}) => ({ ...b, name: text(b.fullName || b.name) });
export const saveBusiness = (fields) => {
  if (!fields.name.trim()) throw new ShopError('err.name');
  if (fields.phone?.trim() && !phoneDigits(fields.phone)) throw new ShopError('err.phone');
  const set = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]));
  return [{ list: 'business', set: { ...set, fullName: set.name } }];
};

// Owner settings (goal, reminders, GST switch). Kept as text, and they never need a shop name.
export const savePrefs = (set) => [{ list: 'business', set }];

export const readShop = (saved) => ({
  business: readBusiness(saved.business),
  ...Object.fromEntries(LISTS.map((list) => [list, readList(list, Array.isArray(saved[list]) ? saved[list] : [])])),
});

// A copy that is damaged or made by hand is refused as a whole, before it replaces a shop.
export const isShop = (saved) => {
  const has = (list, check) => Array.isArray(saved?.[list]) && saved[list].every((x) => x && typeof x === 'object' && x.id != null && check(x));
  const amount = (value) => Number.isFinite(value) && Math.abs(value) < 1e9;
  const named = (x) => typeof x.name === 'string';
  const dated = (x) => !Number.isNaN(Date.parse(x.createdAt));
  const line = (l) => l && named(l) && amount(l.qty) && amount(l.price);
  return saved?.business !== null && typeof saved?.business === 'object'
    && ['name', 'fullName', 'owner', 'type', 'location', 'phone', 'gst', 'goal'].every((key) => ['string', 'undefined'].includes(typeof saved.business[key]))
    && has('products', (p) => named(p) && amount(p.price) && amount(p.stock))
    && has('customers', (c) => named(c) && amount(c.due) && Array.isArray(c.transactions) && c.transactions.every((x) => x && amount(x.amount)))
    && has('suppliers', named)
    && has('bills', (b) => amount(b.total) && dated(b) && Array.isArray(b.items) && b.items.every(line))
    && has('manualEntries', (e) => amount(e.amount) && dated(e))
    && LISTS.every((list) => new Set(saved[list].map((x) => String(x.id))).size === saved[list].length);
};

// ---- Stock ----------------------------------------------------------------
export const isLoose = (unit) => unit === 'kg' || unit === 'litre';
export const inStock = (p) => Math.max(0, p.stock);
export const isLow = (p) => inStock(p) <= p.minStock;
// A jar is full at three times the level where the owner wants a reminder.
export const fillLevel = (p, taken = 0) => Math.min(1, Math.max(0, (inStock(p) - taken) / (Math.max(p.minStock, 1) * 3)));

export const lineTotal = (line) => line.total ?? sum([line.price * line.qty]);
export const billTotal = (lines) => sum(lines.map(lineTotal));

// For an item that exists, `given` holds only what the person changed. Anything else may have moved on since.
export function saveItem(shop, given) {
  const old = shop.products.find((p) => p.id === given.id);
  const item = { ...old, ...given };
  if (!item.name.trim()) throw new ShopError('err.name');
  if (!(item.price > 0)) throw new ShopError('err.price');
  if (shop.products.some((p) => p.id !== item.id && same(p.name, item.name))) throw new ShopError('err.sameItem', { name: item.name });
  if (item.barcode && shop.products.some((p) => p.id !== item.id && p.barcode === item.barcode)) throw new ShopError('err.sameBarcode');
  const { id, stock, ...fields } = given;
  if (!old) return [{ list: 'products', id, set: { ...fields, name: item.name.trim(), stock } }];
  const set = Object.fromEntries(Object.entries(fields).filter(([key, value]) => old[key] !== value));
  const by = stock === undefined ? 0 : round(stock - old.stock, 3);
  return Object.keys(set).length || by ? [{ list: 'products', id, set, ...(by && { add: { stock: by } }) }] : [];
}

// `once` is the id of this delivery, so pressing the button twice adds it once.
export function addStock(shop, { id, qty, cost, once, supplierId }) {
  const item = shop.products.find((p) => p.id === id);
  if (item && once && item.lastDelivery === once) return [];
  if (!item || !(qty > 0)) throw new ShopError('err.qty');
  const from = supplierId === undefined ? {} : { supplierId };
  if (!cost) return [{ list: 'products', id, set: { ...from, ...(once && { lastDelivery: once }) }, add: { stock: qty } }];
  // Mix the old and new buying price by how much of each is on the shelf.
  const old = item.costPrice ? inStock(item) : 0;
  const costPrice = round(((item.costPrice || 0) * old + cost * qty) / (old + qty));
  return [{ list: 'products', id, set: { ...from, costPrice, ...(once && { lastDelivery: once }) }, add: { stock: qty } }];
}

// ---- Bills ----------------------------------------------------------------
// `lastNumber` is the newest bill of an account, which may be older than the bills loaded on this phone.
export const nextNumber = (shop) => shop.bills.reduce((top, b) => Math.max(top, b.number), shop.lastNumber || 0) + 1;

const khataStep = (customerId, by, entry) => ({ list: 'customers', id: customerId, add: { due: by }, ...entry });

export const GST_RATE = 0.05;
export const gstOn = (subtotal) => round(subtotal * GST_RATE);

export function sell(shop, { id, lines, payment, customerId, at, withGst }) {
  if (shop.bills.some((b) => b.id === id)) return [];
  if (!lines.length) throw new ShopError('err.emptyBill');
  if (!PAYMENTS.includes(payment)) throw new ShopError('err.payment');

  const items = lines.map((line) => {
    if (!(line.qty > 0)) throw new ShopError('err.qty');
    if (!line.id) {
      if (!(line.price > 0)) throw new ShopError('err.price');
      return { name: line.name, qty: line.qty, price: line.price, total: lineTotal(line), costPrice: null };
    }
    const p = shop.products.find((x) => x.id === line.id);
    if (!p) throw new ShopError('err.gone', { name: line.name });
    if (line.qty > inStock(p) && !line.extra) throw new ShopError('err.stock', { name: p.name, left: inStock(p), unit: p.unit });
    // `extra`: more than the shelf count, so the count stops at zero and cancelling gives back only what was taken.
    const extra = round(Math.max(0, line.qty - inStock(p)), 3);
    return { id: p.id, name: p.name, unit: p.unit, qty: line.qty, price: line.price, total: lineTotal(line), costPrice: p.costPrice, ...(extra && { extra }) };
  });
  const customer = shop.customers.find((c) => c.id === customerId);
  if (payment === 'Khata' && !customer) throw new ShopError('err.who');

  const gst = withGst ? gstOn(billTotal(items)) : 0;
  const total = sum([billTotal(items), gst]);
  const bill = {
    number: nextNumber(shop), createdAt: at, items, total, payment, ...(gst && { gst }),
    status: payment === 'UPI' ? 'pending' : 'done',
    customerId: customer?.id || null, customerName: customer?.name || '',
  };
  return [
    { list: 'bills', id, set: bill },
    ...items.filter((i) => i.id).map((i) => ({ list: 'products', id: i.id, add: { stock: -round(i.qty - (i.extra || 0), 3) } })),
    ...(payment === 'Khata'
      ? [khataStep(customer.id, total, { push: { id, type: 'credit', amount: total, at, number: bill.number } })]
      : []),
  ];
}

export function cancelBill(shop, id) {
  const bill = shop.bills.find((b) => b.id === id);
  if (!bill) return [];
  const customer = bill.payment === 'Khata' ? shop.customers.find((c) => c.id === bill.customerId) : null;
  if (customer && paise(customer.due) < paise(bill.total)) throw new ShopError('err.alreadyPaid', { name: customer.name });
  const entry = customer?.transactions.find((x) => x.id === id);
  return [
    { list: 'bills', id, remove: true },
    ...bill.items
      .filter((i) => shop.products.some((p) => p.id === String(i.id)))
      .map((i) => ({ list: 'products', id: String(i.id), add: { stock: round(i.qty - (i.extra || 0), 3) } })),
    ...(customer ? [khataStep(customer.id, -bill.total, entry ? { pull: entry } : {})] : []),
  ];
}

export const upiArrived = (id) => [{ list: 'bills', id, set: { status: 'done' } }];

// ---- Khata ----------------------------------------------------------------
export const phoneDigits = (phone) => {
  const digits = text(phone).replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits[0] === '0') return `91${digits.slice(1)}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : '';
};

export function saveCustomer(shop, { id, name, phone = '' }) {
  if (!name.trim()) throw new ShopError('err.name');
  if (phone.trim() && !phoneDigits(phone)) throw new ShopError('err.phone');
  const old = shop.customers.find((c) => c.id === id);
  if (shop.customers.some((c) => c.id !== id && same(c.name, name))) throw new ShopError('err.sameCustomer', { name: name.trim() });
  const set = { name: name.trim(), phone: phone.trim() };
  return [{ list: 'customers', id, set: old ? set : { ...set, due: 0, transactions: [] } }];
}

export function takePayment(shop, { id, customerId, amount: paid, method, at }) {
  if (shop.manualEntries.some((e) => e.id === id)) return [];
  const customer = shop.customers.find((c) => c.id === customerId);
  if (!customer) throw new ShopError('err.who');
  if (!(paid > 0)) throw new ShopError('err.amount');
  if (paise(paid) > paise(customer.due)) throw new ShopError('err.tooMuch', { name: customer.name, due: customer.due });
  return [
    { list: 'manualEntries', id, set: { type: 'Payment', amount: paid, method, customerId, description: customer.name, createdAt: at } },
    khataStep(customerId, -paid, { push: { id, type: 'payment', amount: paid, at } }),
  ];
}

// A payment typed by mistake: the money goes back on the khata and out of the register.
export function undoPayment(shop, { customerId, id }) {
  const customer = shop.customers.find((c) => c.id === customerId);
  const entry = customer?.transactions.find((x) => x.id === id && x.type === 'payment');
  if (!entry) return [];
  return [
    // The rules refuse deleting what is not there, and with it the whole change.
    ...(shop.manualEntries.some((e) => e.id === id) ? [{ list: 'manualEntries', id, remove: true }] : []),
    khataStep(customerId, entry.amount, { pull: entry }),
  ];
}

// Only someone with a clear khata can be removed, so no money is forgotten.
export function removeCustomer(shop, id) {
  const customer = shop.customers.find((c) => c.id === id);
  if (!customer) return [];
  if (paise(customer.due)) throw new ShopError('err.hasDue', { name: customer.name, due: Math.abs(customer.due) });
  return [{ list: 'customers', id, remove: true }];
}

// ---- Money written down by hand ---------------------------------------------
export function addEntry(shop, { id, type, amount: value, description, at }) {
  if (shop.manualEntries.some((e) => e.id === id)) return [];
  if (!(value > 0)) throw new ShopError('err.amount');
  return [{ list: 'manualEntries', id, set: { type, amount: value, description: description.trim(), method: 'Cash', createdAt: at } }];
}

export function removeEntry(shop, id) {
  const entry = shop.manualEntries.find((e) => e.id === id);
  return entry && entry.type !== 'Payment' ? [{ list: 'manualEntries', id, remove: true }] : [];
}

export function saveSupplier(shop, { id, name, phone = '', items = '', location = '' }) {
  if (!name.trim()) throw new ShopError('err.name');
  if (phone.trim() && !phoneDigits(phone)) throw new ShopError('err.phone');
  return [{ list: 'suppliers', id, set: { name: name.trim(), phone: phone.trim(), items: items.trim(), location: location.trim() } }];
}

// Empties a shop. The name goes too, so setup starts again.
export const wipeSteps = (shop) => [
  ...LISTS.flatMap((list) => shop[list].map(({ id }) => ({ list, id, remove: true }))),
  { list: 'business', set: Object.fromEntries(Object.keys(shop.business).map((key) => [key, ''])) },
];

// ---- Totals -----------------------------------------------------------------
const within = (records, from, to) => records.filter((r) => {
  const at = new Date(r.createdAt);
  return at >= from && at < to;
});

export function report(shop, from, to) {
  const bills = within(shop.bills, from, to).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const entries = within(shop.manualEntries, from, to);
  const ofType = (type, method) => sum(entries.filter((e) => e.type === type && (!method || e.method === method)).map((e) => e.amount));
  const paidBy = Object.fromEntries(PAYMENTS.map((p) => [p, sum(bills.filter((b) => b.payment === p).map((b) => b.total))]));

  const notebook = ofType('Sale');
  const spent = ofType('Expense');
  const lines = bills.flatMap((b) => b.items);
  const known = lines.filter((l) => Number(l.costPrice) > 0);
  const sales = sum([...bills.map((b) => b.total), notebook]);
  const gst = sum(bills.map((b) => b.gst || 0));
  const bought = ofType('Stock');
  const withCost = sum(known.map(lineTotal));

  const byItem = {};
  for (const line of lines) {
    const row = (byItem[line.name] ??= { name: line.name, unit: line.unit || '', qty: 0, amount: 0 });
    row.qty = round(row.qty + line.qty, 3);
    row.amount = sum([row.amount, lineTotal(line)]);
  }
  return {
    bills, entries, sales, spent, notebook, paidBy, gst, bought,
    cash: sum([paidBy.Cash, notebook, ofType('Payment', 'Cash'), -spent, -bought]),
    // Profit as a share of the sales it was worked out from.
    margin: withCost ? Math.round((sum([withCost, -sum(known.map((l) => l.costPrice * l.qty)), -spent]) / withCost) * 100) : null,
    collected: ofType('Payment'),
    collectedCash: ofType('Payment', 'Cash'),
    profit: sum([withCost, -sum(known.map((l) => l.costPrice * l.qty)), -spent]),
    unknownCost: sum([sales, -gst, -withCost]),
    unchecked: bills.filter((b) => b.payment === 'UPI' && b.status === 'pending'),
    top: Object.values(byItem).sort((a, b) => b.amount - a.amount).slice(0, 5),
  };
}

export const soldCounts = (shop) => {
  const counts = {};
  for (const bill of shop.bills) for (const i of bill.items) if (i.id) counts[i.id] = (counts[i.id] || 0) + 1;
  return counts;
};

// Sold today, sold in the last 7 days and the last time, for each item on the shelf.
export function salesByItem(shop, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const stats = {};
  for (const bill of shop.bills) {
    const at = new Date(bill.createdAt);
    for (const line of bill.items) {
      if (!line.id) continue;
      const row = (stats[line.id] ??= { today: 0, week: 0, last: '' });
      if (at >= today) row.today = round(row.today + line.qty, 3);
      if (at >= week) row.week = round(row.week + line.qty, 3);
      if (bill.createdAt > row.last) row.last = bill.createdAt;
    }
  }
  return stats;
}

export const FAST_WEEK = 5;
export const stockFilters = {
  all: () => true,
  low: (p) => isLow(p),
  fast: (p, stats) => (stats[p.id]?.week || 0) >= FAST_WEEK,
  slow: (p, stats) => !stats[p.id]?.week,
};

// The hour of the day with the most bills, or null before there are enough to say.
export function busiestHour(shop) {
  if (shop.bills.length < 5) return null;
  const hours = Array(24).fill(0);
  for (const bill of shop.bills) hours[new Date(bill.createdAt).getHours()]++;
  return hours.indexOf(Math.max(...hours));
}

// Who to ask first: the person who has gone longest without giving money.
export function askFirst(shop) {
  const since = (c) => (c.transactions.filter((x) => x.type === 'payment').at(-1) || c.transactions[0])?.at || '';
  const owing = shop.customers.filter((c) => c.due > 0).map((c) => ({ ...c, since: since(c) }));
  return owing.sort((a, b) => a.since.localeCompare(b.since) || b.due - a.due)[0] || null;
}
