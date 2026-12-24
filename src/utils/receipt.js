import { lineTotal } from './shop.js';
import { round } from './money.js';

const WIDTH = 32;
const ESC = 0x1b;
const GS = 0x1d;
const INIT = [ESC, 0x40];
const LEFT = [ESC, 0x61, 0];
const CENTER = [ESC, 0x61, 1];
const BIG = [ESC, 0x21, 0x30];
const NORMAL = [ESC, 0x21, 0];
const CUT = [GS, 0x56, 0x41, 0x10];

// These printers only know plain English letters.
export const canPrintSmall = (business, bill) => ![business.name, business.location, bill.customerName, ...bill.items.map((i) => i.name)]
  .some((text) => /[^\x20-\x7e]/.test(text || ''));

const pair = (left, right) => `${left.padEnd(WIDTH - right.length).slice(0, WIDTH - right.length)}${right}\n`;
const money = (value) => String(round(value));

export function receiptBytes(business, bill) {
  const out = [];
  const text = (line) => { for (const c of line) out.push(c.charCodeAt(0)); };
  const line = `${'-'.repeat(WIDTH)}\n`;

  out.push(...INIT, ...CENTER, ...BIG);
  text(`${(business.name || 'Bill').slice(0, WIDTH / 2)}\n`);
  out.push(...NORMAL);
  if (business.location) text(`${business.location}\n`);
  if (business.phone) text(`Ph: ${business.phone}\n`);
  if (business.gst) text(`GSTIN: ${business.gst}\n`);
  const d = new Date(bill.createdAt);
  const two = (n) => String(n).padStart(2, '0');
  text(`Bill ${bill.number}  ${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}\n`);
  if (bill.customerName) text(`${bill.customerName}\n`);
  text(line);
  out.push(...LEFT);
  for (const item of bill.items) {
    text(`${item.name}\n`);
    text(pair(`  ${item.qty} x ${money(item.price)}`, money(lineTotal(item))));
  }
  if (bill.gst) text(pair('GST 5%', money(bill.gst)));
  text(line);
  out.push(...BIG);
  text(`Rs ${money(bill.total)}\n`);
  out.push(...NORMAL, ...CENTER);
  text(`${bill.payment === 'Khata' ? 'On khata, to be paid' : `Paid by ${bill.payment}`}\nThank you\n\n\n\n`);
  out.push(...CUT);
  return new Uint8Array(out);
}
