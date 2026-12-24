import { applySteps, newId, readUnit, saveItem, ShopError } from './shop.js';
import { readNumber } from './money.js';

// A cell that starts like a formula would run when the file is opened in Excel.
const safe = (value) => (typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value ?? ''));
const cell = (value) => `"${safe(value).replace(/"/g, '""')}"`;

export const toCSV = (headers, rows) => [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');

export function parseCSV(source) {
  const rows = [[]];
  let value = '';
  let quoted = false;
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows.at(-1).push(value.trim());
      value = '';
      if (c === '\n') rows.push([]);
    } else value += c;
  }
  rows.at(-1).push(value.trim());
  return rows.filter((row) => row.some(Boolean));
}

export const ITEM_HEADERS = ['Name', 'Unit', 'Selling price', 'Buying price', 'In stock', 'Remind at', 'Barcode', 'Category'];
export const itemsToCSV = (products) => toCSV(
  ITEM_HEADERS,
  products.map((p) => [p.name, p.unit, p.price, p.costPrice ?? '', p.stock, p.minStock, p.barcode, p.category]),
);

const ALIASES = {
  name: ['name', 'item', 'item name'], unit: ['unit'], price: ['selling price', 'price', 'mrp'],
  costPrice: ['buying price', 'cost price', 'costprice'], stock: ['in stock', 'stock', 'quantity'],
  minStock: ['remind at', 'min stock', 'minstock'], barcode: ['barcode'], category: ['category'],
};

// Adds new items and updates the ones with the same name. Rows that make no sense are counted, not guessed.
export function itemsFromCSV(shop, source) {
  const [head = [], ...rows] = parseCSV(source);
  const names = head.map((h) => h.toLowerCase());
  const at = Object.fromEntries(Object.entries(ALIASES).map(([key, words]) => [key, names.findIndex((n) => words.includes(n))]));
  if (at.name < 0 || at.price < 0) throw new ShopError('err.columns', { found: head.join(', ').slice(0, 80) || '–' });

  let current = shop;
  const steps = [];
  let saved = 0;
  let barcodes = 0;
  for (const row of rows) {
    const read = (key) => (at[key] < 0 ? '' : (row[at[key]] || '').replace(/^'(?=[=+\-@])/, ''));
    const number = (key, fallback, places) => (read(key) === '' ? fallback : readNumber(read(key), { places }));
    const old = current.products.find((p) => p.name.toLowerCase() === read('name').toLowerCase());
    // Excel turns a long barcode into 8.90123E+12 and the real digits are gone.
    const ruined = /^\d+([.,]\d+)?e\+?\d+$/i.test(read('barcode'));
    const item = {
      id: old?.id || newId(),
      name: read('name'),
      unit: readUnit(read('unit') || old?.unit),
      price: number('price', null),
      costPrice: number('costPrice', old?.costPrice ?? 0),
      stock: number('stock', old?.stock ?? 0, 3),
      minStock: number('minStock', old?.minStock ?? 5, 3),
      barcode: (!ruined && read('barcode')) || old?.barcode || '',
      supplierId: old?.supplierId || '',
      category: read('category') || old?.category || '',
    };
    try {
      if ([item.price, item.costPrice, item.stock, item.minStock].includes(null)) throw new Error('number');
      if (item.name.length > 60 || item.barcode.length > 40) throw new Error('too long');
      const more = saveItem(current, { ...item, costPrice: item.costPrice || null });
      current = applySteps(current, more);
      steps.push(...more);
      saved++;
      if (ruined) barcodes++;
    } catch {
      // Counted below and shown to the person.
    }
  }
  return { steps, saved, skipped: rows.length - saved, barcodes };
}

export function download(name, content, type = 'text/csv') {
  const link = document.createElement('a');
  // The mark at the start makes Excel read Hindi and ₹ correctly.
  link.href = URL.createObjectURL(new Blob([type === 'text/csv' ? `\uFEFF${content}` : content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
