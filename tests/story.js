import { periodOf } from '../src/utils/dates.js';
import { applySteps, cancelBill, inStock, newId, report, sell, ShopError } from '../src/utils/shop.js';

// The "How it works" page runs the shop's own rules on a copy, so nothing here is acted out.
export const sale = (shop, name, qty, payment = 'Cash', customerId = null) => {
  const item = shop.products.find((p) => p.name === name);
  return { id: newId(), lines: [{ ...item, qty }], payment, customerId, at: new Date().toISOString() };
};

// Takes a saved bill back out of a copy of the shop and sells it again, to show what it changed.
export function replay(shop, billId) {
  const bill = shop.bills.find((b) => b.id === billId);
  if (!bill) return null;
  try {
    const before = applySteps(shop, cancelBill(shop, billId));
    const steps = sell(before, { id: bill.id, lines: bill.items, payment: bill.payment, customerId: bill.customerId, at: bill.createdAt });
    return { before, steps, after: applySteps(before, steps) };
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
    // Part of it was paid already, or an item is gone. The example is shown instead.
    return null;
  }
}

export const soldOn = (shop, date) => report(shop, ...periodOf(new Date(date), 'day'));

// Two phones and the online copy. Without internet the steps of a sale wait on the phone.
export const twoPhones = (shop) => ({ online: shop, connected: true, start: null, naive: null, phones: [{ shop, waiting: [] }, { shop, waiting: [] }] });

export function sellOnPhone(state, n, name) {
  const steps = sell(state.phones[n].shop, sale(state.phones[n].shop, name, 1));
  if (state.connected) {
    const online = applySteps(state.online, steps);
    return { ...twoPhones(online) };
  }
  const phones = state.phones.map((phone, i) => (i === n ? { shop: applySteps(phone.shop, steps), waiting: [...phone.waiting, steps] } : phone));
  return { ...state, phones };
}

export function setInternet(state, connected, name) {
  const count = (shop) => inStock(shop.products.find((p) => p.name === name));
  if (!connected) return { ...state, connected, start: count(state.online), naive: null, sent: null };
  const sent = state.phones.map((phone) => phone.waiting.length);
  const online = applySteps(state.online, state.phones.flatMap((phone) => phone.waiting.flat()));
  // What two phones would leave behind if each one sent its own new total and the last one won.
  const naive = count(state.phones[1].waiting.length ? state.phones[1].shop : state.phones[0].shop);
  return { ...twoPhones(online), start: state.start, sent, naive };
}
