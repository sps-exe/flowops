import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Lock, Minus, Plus, Search, Trash2, UserPlus, X, Zap } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import SavedBill from '../parts/SavedBill.jsx';
import Amt from '../parts/Amt.jsx';
import { tagOf } from '../parts/tags.js';
import { toBill } from '../utils/fx.js';
import Sheet, { Ask } from '../parts/Sheet.jsx';
import useBack from '../hooks/useBack.js';
import useBarcodeScanner from '../hooks/useBarcodeScanner.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { store } from '../services/store.js';
import { buzz } from '../utils/haptics.js';
import { readNumber, round, rupees, sum } from '../utils/money.js';
import { gstOn, inStock, isLoose, isLow, lineTotal, newId, nextNumber, saveCustomer, savePrefs, sell, ShopError, soldCounts } from '../utils/shop.js';

const PAY = [['UPI', '📱'], ['Cash', '💵'], ['Khata', '📘'], ['Card', '💳']];
// With the keyboard open there is little room, so the box being typed in moves to the top.
const toTop = (e) => {
  const box = e.currentTarget;
  setTimeout(() => { if (window.innerHeight < 520) box.scrollIntoView({ block: 'start' }); }, 300);
};

const greeting = (hour) => (hour < 12 ? 'greet.morning' : hour < 17 ? 'greet.afternoon' : 'greet.evening');

function OtherItem({ onAdd, onClose }) {
  const { t, sayError } = useLanguage();
  const [price, setPrice] = useState('');
  const [name, setName] = useState('');
  const save = (e) => {
    e.preventDefault();
    const amount = readNumber(price);
    if (!amount) sayError(new ShopError('err.price'));
    else onAdd({ name: name.trim() || t('pos.otherDefault'), price: amount, qty: 1 });
  };
  return (
    <Sheet title={t('pos.other')} onClose={onClose}>
      <form className="grid gap-4" onSubmit={save}>
        <Field label={t('setup.price')} value={price} onChange={(e) => setPrice(e.target.value)} {...number} autoFocus />
        <Field label={t('pos.otherName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <button type="submit" className="btn">{t('pos.add')}</button>
      </form>
    </Sheet>
  );
}

// Loose goods are sold by weight or by "20 rupees of sugar".
export function LooseAmount({ item, onAdd, onClose }) {
  const { t, sayError } = useLanguage();
  const [worth, setWorth] = useState('');
  const save = (e) => {
    e.preventDefault();
    const amount = readNumber(worth);
    const qty = amount ? round(amount / item.price, 3) : 0;
    if (!qty) sayError(new ShopError('err.amount'));
    else onAdd(qty, amount);
  };
  return (
    <Sheet title={t('pos.howMuch', { name: item.name })} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2">
        {[0.1, 0.25, 0.5, 1, 2, 5].map((qty) => (
          <button key={qty} type="button" className="btn btn-quiet flex-col !gap-0" onClick={() => onAdd(qty)}>
            {t.qty(qty, item.unit)}<small className="text-slate-500"><Amt n={round(item.price * qty)} /></small>
          </button>
        ))}
      </div>
      <form className="grid gap-3" onSubmit={save}>
        <Field label={t('pos.worth')} prefix="₹" value={worth} onChange={(e) => setWorth(e.target.value)} {...number} />
        <button type="submit" className="btn">{t('pos.add')}</button>
      </form>
    </Sheet>
  );
}

function BillMade({ id, onClose }) {
  useBack(onClose);
  return (
    <div className="screen screen-enter">
      <div className="body" style={{ paddingTop: 'max(24px, env(safe-area-inset-top))' }}><SavedBill id={id} fresh onClose={onClose} /></div>
    </div>
  );
}

export default function BillingScreen({ tourKey, onRush, locked, onUnlock, reminder }) {
  const { shop, act, draft, putLine, setQty, noteDraft, clearDraft, draftTotal, taken } = useShop();
  const { t, say, sayError } = useLanguage();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [asking, setAsking] = useState(false);
  const { customer = '', payment = 'UPI' } = draft;
  const setCustomer = (name) => noteDraft({ customer: name });
  const setPayment = (id) => noteDraft({ payment: id });
  const [tour, setTour] = useState(() => (store.get(tourKey) ? 0 : 1));

  const { business, products, customers } = shop;
  const withGst = business.gstOn === 'on';
  const gst = withGst && draft.lines.length ? gstOn(draftTotal) : 0;
  const total = sum([draftTotal, gst]);
  const lowCount = business.lowAlerts === 'off' ? 0 : products.filter(isLow).length;

  // Best sellers first. The order only changes after a bill is saved.
  const order = useMemo(() => {
    const sold = soldCounts(shop);
    return [...shop.products].sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0) || a.name.localeCompare(b.name));
  }, [shop]);
  const words = search.trim().toLowerCase();
  const found = words ? order.filter((p) => p.name.toLowerCase().includes(words) || p.barcode === search.trim()) : [];

  // The thing being explained is scrolled to the top, and the note sits away from it.
  useEffect(() => { if (tour) document.querySelector('.tour-ring')?.scrollIntoView({ block: 'start' }); }, [tour]);

  const nextTour = () => {
    if (tour < 3) return setTour(tour + 1);
    store.set(tourKey, 'done');
    return setTour(0);
  };

  const put = (item, qty, amount) => {
    const inBill = taken[item.id] || 0;
    if (inBill + qty > inStock(item) && !draft.lines.find((l) => l.id === item.id)?.extra) {
      setOpen({ kind: 'more', item, qty, amount });
      return;
    }
    buzz();
    putLine({ id: item.id, name: item.name, unit: item.unit, price: item.price, qty, total: amount });
    setSearch('');
    setOpen(null);
  };
  const more = (line) => {
    if (!line.id) return setQty(line.key, line.qty + 1);
    const item = products.find((p) => p.id === line.id);
    if (item) return put(item, 1);
    // Deleted from the shelf since it was added.
    setQty(line.key, 0);
    return sayError(new ShopError('err.gone', { name: line.name }));
  };
  const pick = (item) => (isLoose(item.unit) ? setOpen({ kind: 'loose', item }) : put(item, 1));

  useBarcodeScanner((code) => {
    const item = shop.products.find((p) => p.barcode === code);
    if (item) pick(item);
    else say(t('pos.noBarcode', { code }));
  });

  const haveMore = () => {
    const { item, qty, amount } = open;
    setOpen(null);
    setSearch('');
    putLine({ id: item.id, name: item.name, unit: item.unit, price: item.price, qty, total: amount, extra: true });
  };

  const make = async () => {
    const { id, lines } = draft;
    const name = customer.trim();
    let customerId = customers.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id || null;
    if (payment === 'Khata' && !name) {
      setAsking(true);
      return sayError(new ShopError('err.who'));
    }
    // A new name goes into the khata list.
    if (name && !customerId) {
      customerId = newId();
      if (!await act((latest) => saveCustomer(latest, { id: customerId, name }))) return null;
    }
    const saved = await act((latest) => sell(latest, { id, lines, payment, customerId, withGst, at: new Date().toISOString() }));
    if (!saved) return null;
    buzz(40);
    clearDraft();
    setAsking(false);
    return setSavedId(id);
  };

  if (savedId && shop.bills.some((b) => b.id === savedId)) {
    return <BillMade id={savedId} onClose={() => setSavedId(null)} />;
  }

  const matches = customer.trim() ? customers.filter((c) => c.name.toLowerCase().includes(customer.trim().toLowerCase()) && c.name !== customer).slice(0, 3) : [];
  const count = draft.lines.length;

  return (
    <div className="screen screen-enter relative isolate">
      {locked && <button type="button" className="locked-bar shrink-0 min-h-[44px] flex items-center justify-center gap-2 bg-rose-dark text-white text-[13px] font-bold py-2.5" style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }} onClick={onUnlock}><Lock size={15} />{t('pos.staff')}</button>}
      <header className="head !pb-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <p className="label greeting">{t(greeting(new Date().getHours()))}</p>
            <h1 className="title !text-[18px] line-clamp-2 break-words">{business.name || 'OneFlow'}</h1>
          </div>
          <button type="button" className="shrink-0 min-h-[44px] flex items-center gap-1 rounded-2xl bg-amber/10 border border-amber/30 px-3 text-amber-dark font-black text-[13px]" onClick={onRush}>
            <Zap size={15} fill="currentColor" />{t('pos.rush')}
          </button>
          <span className="amt shrink-0 rounded-2xl bg-surface-100 px-3 py-3 text-navy font-bold text-[14px]">#{nextNumber(shop)}</span>
        </div>
      </header>

      <div className="body">
        {reminder}
        {lowCount > 0 && !count && <a href="#inventory" className="block rounded-2xl bg-amber/10 border border-amber/40 px-4 py-3 text-[14px] font-bold text-navy">⚠️ {t('pos.lowNow', { n: lowCount })}</a>}

        {asking || customer ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2" onFocus={toTop}>
            <div className="field-box !bg-white">
              <UserPlus size={18} className="text-slate-500" />
              <input autoFocus={asking} aria-label={t('pos.customer')} placeholder={t('pos.customerShort')} value={customer} maxLength={60} onChange={(e) => setCustomer(e.target.value)} />
              <button type="button" className="icon-btn" aria-label={t('go.close')} onClick={() => { setCustomer(''); setAsking(false); }}><X size={16} /></button>
            </div>
            {matches.map((c) => (
              <button key={c.id} type="button" className="card !py-2.5 flex justify-between text-left" onClick={() => setCustomer(c.name)}>
                <span className="flex-1 min-w-0"><b className="text-navy">{c.name}</b> <span className="text-slate-500 text-[13px]">{c.phone}</span></span>
                {c.due > 0 && <b className="shrink-0 text-rose-dark"><Amt n={c.due} /></b>}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className="card !py-3 w-full flex items-center gap-3 text-left" onClick={() => setAsking(true)}>
            <UserPlus size={18} className="text-slate-500" /><span className="flex-1 text-slate-500 font-semibold text-[14px]">{t('pos.customer')}</span><ChevronRight size={18} className="text-slate-300" />
          </button>
        )}

        <div className="seg">
          {PAY.map(([id, icon]) => (
            <button key={id} type="button" aria-pressed={payment === id} onClick={() => { setPayment(id); if (id === 'Khata' && !customer) setAsking(true); }}>
              <span className="text-[18px]" aria-hidden="true">{icon}</span>{id === 'Khata' ? t('nav.khata') : t(`pay.${id}`)}
            </button>
          ))}
        </div>

        <div className={tour === 1 ? 'tour-ring' : ''} onFocus={toTop}>
          <div className="field-box !bg-white !rounded-[24px] shadow-sm">
            <Search size={18} className="text-slate-500" />
            <input type="search" aria-label={t('pos.search')} placeholder={t('pos.search')} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const hit = products.find((p) => p.barcode && p.barcode === search.trim()) || (found.length === 1 && found[0]);
              if (!hit) return;
              e.preventDefault();
              pick(hit);
            }} />
          </div>
        </div>
        {words && (
          <div className="card !p-2">
            {found.length === 0 && <p className="p-3 text-slate-500 font-medium">{t('pos.none', { q: search.trim() })}</p>}
            {found.slice(0, 8).map((p) => (
              <button key={p.id} type="button" className="w-full flex items-center gap-3 p-3 rounded-2xl text-left active:bg-surface-100" onClick={() => pick(p)}>
                <span className="flex-1 min-w-0"><b className="block text-navy">{p.name}</b><span className="text-slate-500 text-[13px]">{t('stock.remaining', { left: t.qty(inStock(p), p.unit) })}</span></span>
                <b className="shrink-0 text-navy"><Amt n={p.price} /></b><Plus size={18} className="text-navy" />
              </button>
            ))}
          </div>
        )}

        {!words && (products.length ? (
          <div className={tour === 2 ? 'tour-ring p-2' : ''}>
            <p className="label mb-2">{t('pos.quick')}</p>
            <div className="grid grid-cols-2 gap-2">
              {order.slice(0, tour === 2 ? 2 : open?.kind === 'all' ? order.length : 6).map((p) => {
                const [Sign, ink, paper] = tagOf(p.category);
                return (
                  <button key={p.id} type="button" aria-label={p.name} style={{ '--tint': paper }} className={`tag p-3 text-left flex flex-col active:scale-[.97] ${taken[p.id] ? 'tag-on' : ''}`} onClick={(e) => { if (!isLoose(p.unit)) toBill(e.currentTarget); pick(p); }}>
                    <span className="flex justify-between gap-1 pl-2">
                      <b className="min-w-0 text-navy text-[14px] leading-tight line-clamp-2">{p.name}</b>
                      <Sign size={22} className="shrink-0" style={{ color: ink }} aria-hidden="true" />
                    </span>
                    <span className={`text-[12px] font-semibold ${isLow(p) ? 'text-rose-dark' : 'text-slate-600'}`}>{t('stock.remaining', { left: t.qty(inStock(p), p.unit) })}</span>
                    <span className="flex flex-wrap items-center justify-between gap-1 mt-auto pt-2">
                      <b className="text-navy text-[19px]"><Amt n={p.price} /></b>
                      <span className="ml-auto min-w-[32px] h-8 px-1 rounded-full bg-navy flex items-center justify-center text-white">{taken[p.id] ? <b key={taken[p.id]} className="pop text-[12px]">{taken[p.id]}</b> : <Plus size={16} />}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {order.length > 6 && tour !== 2 && <button type="button" className="btn btn-quiet mt-2" aria-pressed={open?.kind === 'all'} onClick={() => setOpen(open?.kind === 'all' ? null : { kind: 'all' })}>{t('pos.all')} ({order.length})</button>}
          </div>
        ) : (
          <div className="card text-center">
            <p className="text-4xl" aria-hidden="true">📦</p>
            <p className="text-navy font-black">{t('pos.emptyStock')}</p>
            <p className="text-slate-500 text-[13px] mb-3">{t('pos.emptyStockHelp')}</p>
            <a className="btn" href="#inventory">{t('pos.addItems')}</a>
          </div>
        ))}
        <button type="button" className="btn btn-quiet" onClick={() => setOpen({ kind: 'other' })}>➕ {t('pos.other')}</button>

        {!count ? (
          <div className="text-center py-4 text-slate-500"><p className="text-4xl" aria-hidden="true">🛒</p><p className="font-black">{t('pos.cartEmpty')}</p><p className="text-[13px]">{t('pos.cartEmptyHelp')}</p></div>
        ) : (
          <section id="cart" aria-label={t('pos.cart')} className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="label">{t('pos.cart')} ({count})</p>
              <button type="button" className="chip !text-rose-dark flex items-center gap-1" onClick={() => setOpen({ kind: 'clear' })}><Trash2 size={14} />{t('pos.clear')}</button>
            </div>
            {draft.lines.map((line) => (
              <div key={line.key} className="card !p-3">
                <div className="flex justify-between gap-2"><b className="text-navy min-w-0">{line.name}</b><b className="shrink-0 text-navy"><Amt n={lineTotal(line)} /></b></div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-slate-500 text-[13px]">{rupees(line.price)}{line.unit ? ` / ${t.unit(line.unit)}` : ''}</span>
                  <span className="flex items-center gap-2">
                    {isLoose(line.unit) ? <b className="text-navy">{t.qty(line.qty, line.unit)}</b> : (
                      <>
                        <button type="button" className="icon-btn" aria-label={t('go.less', line)} onClick={() => setQty(line.key, line.qty - 1)}><Minus size={18} /></button>
                        <b className="min-w-[24px] text-center text-navy">{line.qty}</b>
                        <button type="button" className="icon-btn !bg-navy !text-white" aria-label={t('go.more', line)} onClick={() => more(line)}><Plus size={18} /></button>
                      </>
                    )}
                    <button type="button" className="icon-btn" aria-label={t('go.remove', line)} onClick={() => setQty(line.key, 0)}><X size={18} /></button>
                  </span>
                </div>
              </div>
            ))}
            <div className="card space-y-2">
              <p className="flex justify-between text-slate-500 font-medium"><span>{t('pos.subtotal')}</span><b className="text-navy"><Amt n={draftTotal} /></b></p>
              <div className="flex items-center justify-between text-slate-500 font-medium">
                <label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" className="w-5 h-5 accent-emerald-600" checked={withGst} onChange={(e) => {
                  // Read now: a phone shop runs the step later, after React has reset the box.
                  const on = e.target.checked;
                  act(() => savePrefs({ gstOn: on ? 'on' : '' }));
                }} />{t('pos.gst')}</label>
                <b><Amt n={gst} /></b>
              </div>
              <p className="flex justify-between font-black text-[22px] text-navy"><span>{t('pos.total')}</span><Amt n={total} className="text-emerald-dark" /></p>
            </div>
          </section>
        )}
      </div>

      <div className="shrink-0 bg-white border-t border-surface-200 rounded-t-[28px] px-5 py-3">
        {count > 0 && (
          // The bill itself is below the quick items, so its total stays in sight here.
          <button type="button" className="pinned-total w-full min-h-[44px] -mt-2 mb-1 flex items-center justify-between gap-3 text-left text-navy font-bold text-[14px]" onClick={() => document.getElementById('cart')?.scrollIntoView({ block: 'start' })}>
            <span className="min-w-0">{t('pos.cart')} ({count}){gst > 0 && ` · ${t('pos.gst')} ${rupees(gst)}`}</span>
            <b className="shrink-0 text-emerald-dark text-[18px]"><Amt n={total} /></b>
          </button>
        )}
        <button type="button" data-make className={`btn min-h-[56px] ${tour === 3 ? '!relative z-50 ring-4 ring-amber' : ''}`} disabled={!count && tour !== 3} onClick={make}>
          {t('pos.make')}{count > 0 && <> — <Amt n={total} /></>}
        </button>
      </div>

      {tour > 0 && products.length > 0 && (
        <div className={`absolute inset-0 z-40 bg-navy/75 flex p-4 ${tour === 3 ? 'items-start pt-20' : 'items-end'}`}>
          <div className="tour-card w-full rounded-[28px] bg-[#102B4B] border border-white/20 p-5 text-center" role="dialog" aria-label={t(`tour.${tour}.title`)}>
            <h2 className="text-white font-black text-[20px]">{t(`tour.${tour}.title`)}</h2>
            <p className="text-blue-100 font-medium my-2">{t(`tour.${tour}.body`)}</p>
            <p className="flex justify-center gap-2 mb-3">{[1, 2, 3].map((n) => <span key={n} className={`h-1.5 rounded-full ${n === tour ? 'w-8 bg-amber' : 'w-2 bg-white/30'}`} />)}</p>
            <button type="button" className="btn btn-amber" onClick={nextTour}>{t(tour === 3 ? 'tour.done' : 'go.next')}</button>
            <button type="button" className="link !text-blue-100" onClick={() => { store.set(tourKey, 'done'); setTour(0); }}>{t('go.skip')}</button>
          </div>
        </div>
      )}

      {open?.kind === 'clear' && <Ask question={t('pos.clearAsk')} onYes={() => { clearDraft(); setOpen(null); say(t('said.cleared')); }} onClose={() => setOpen(null)} />}
      {open?.kind === 'other' && <OtherItem onClose={() => setOpen(null)} onAdd={(line) => { putLine(line); setOpen(null); }} />}
      {open?.kind === 'loose' && <LooseAmount item={open.item} onClose={() => setOpen(null)} onAdd={(qty, amount) => put(open.item, qty, amount)} />}
      {open?.kind === 'more' && (
        <Sheet title={t('pos.more', { name: open.item.name, left: t.qty(inStock(open.item), open.item.unit) })} onClose={() => setOpen(null)}>
          <p className="text-slate-600">{t('pos.moreHelp')}</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>{t('go.cancel')}</button>
            <button type="button" className="btn" onClick={haveMore}>{t('pos.moreYes')}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
