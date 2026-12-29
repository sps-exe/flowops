import { useEffect, useState } from 'react';
import { Check, Minus, Plus, Search, X, Zap } from 'lucide-react';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { LooseAmount } from './BillingScreen.jsx';
import Amt from '../parts/Amt.jsx';
import { useRoll } from '../utils/fx.js';
import { when } from '../parts/SavedBill.jsx';
import { dayKey } from '../utils/dates.js';
import useBack from '../hooks/useBack.js';
import useBarcodeScanner from '../hooks/useBarcodeScanner.js';
import { buzz } from '../utils/haptics.js';
import { rupees, sum } from '../utils/money.js';
import { billTotal, gstOn, inStock, isLoose, isLow, lineTotal, newId, salesByItem, sell } from '../utils/shop.js';

const DARK = { background: '#0B1C2E' };

function QuickBill({ code, onClose, onCharge }) {
  const { shop } = useShop();
  const { t, say } = useLanguage();
  const scanned = (barcode) => barcode && shop.products.find((p) => p.barcode === barcode && inStock(p) > 0);
  const [cart, setCart] = useState(() => (scanned(code) ? { [scanned(code).id]: Math.min(1, inStock(scanned(code))) } : {}));
  useBack(onClose);
  const [payment, setPayment] = useState('Cash');
  const [search, setSearch] = useState('');
  const [loose, setLoose] = useState(null);
  // Rupees asked for ("20 rupees of sugar"), kept so the line costs exactly that.
  const [worth, setWorth] = useState({});
  const [category, setCategory] = useState('');
  // One bill id, so a double tap on the charge button saves one bill.
  const [id] = useState(newId);

  const stats = salesByItem(shop);
  const available = shop.products.filter((p) => inStock(p) > 0);
  const top = [...available].sort((a, b) => (stats[b.id]?.week || 0) - (stats[a.id]?.week || 0)).slice(0, 6);
  const categories = [...new Set(shop.products.map((p) => p.category).filter(Boolean))].sort();
  const words = search.trim().toLowerCase();
  const shown = words ? available.filter((p) => p.name.toLowerCase().includes(words)) : category ? available.filter((p) => p.category === category) : top;

  const lines = shop.products.filter((p) => cart[p.id]).map((p) => ({ id: p.id, name: p.name, unit: p.unit, price: p.price, qty: cart[p.id], total: worth[p.id] }));
  const withGst = shop.business.gstOn === 'on';
  const subtotal = billTotal(lines);
  const total = sum([subtotal, withGst && lines.length ? gstOn(subtotal) : 0]);
  const count = lines.length ? sum(lines.map((l) => (isLoose(l.unit) ? 1 : l.qty))) : 0;
  const change = (p, by) => {
    buzz();
    setCart((old) => ({ ...old, [p.id]: Math.max(0, Math.min(inStock(p), (old[p.id] || 0) + by)) }));
  };

  const pick = (p) => (isLoose(p.unit) ? setLoose(p) : change(p, 1));
  const addLoose = (qty, amount) => {
    const before = cart[loose.id] || 0;
    const fits = before + qty <= inStock(loose);
    setWorth((old) => ({ ...old, [loose.id]: fits && amount ? sum([before ? old[loose.id] ?? loose.price * before : 0, amount]) : undefined }));
    change(loose, qty);
    setLoose(null);
  };

  useBarcodeScanner((barcode) => {
    const item = scanned(barcode);
    const known = shop.products.find((p) => p.barcode === barcode);
    if (item) pick(item);
    else say(known ? t('pos.soldOut', { name: known.name }) : t('pos.noBarcode', { code: barcode }));
  }, true);

  return (
    <div className="absolute inset-0 z-50 flex flex-col" style={DARK} role="dialog" aria-label={t('rush.new')}>
      <div className="qb-head flex items-center justify-between px-5 pb-2" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <h2 className="text-white font-black text-[20px]">{t('rush.new')}</h2>
        <button type="button" className="icon-btn !bg-white/10 !text-white" aria-label={t('go.close')} onClick={onClose}><X size={20} /></button>
      </div>
      <div className="px-5 pb-2 space-y-2">
        <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-3">
          <Search size={16} className="text-white/60" />
          <input type="search" className="flex-1 min-w-0 min-h-[46px] bg-transparent text-white outline-none placeholder-white/50" aria-label={t('pos.search')} placeholder={t('pos.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!words && (
          <div className="qb-chips flex gap-2 overflow-x-auto scroll-hidden">
            {['', ...categories].map((c) => (
              <button key={c} type="button" aria-pressed={category === c} className={`chip ${category === c ? '!bg-amber !border-amber !text-navy' : '!bg-white/10 !border-white/10 !text-white/80'}`} onClick={() => setCategory(c)}>{c ? t.category(c) : `⚡ ${t('rush.top')}`}</button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto scroll-hidden px-5 pb-3">
        <div className="grid grid-cols-2 gap-2.5">
          {shown.map((p) => (
            <button key={p.id} type="button" aria-label={p.name} className={`relative rounded-[20px] p-3 text-left border ${cart[p.id] ? 'bg-amber/20 border-amber' : 'bg-white/10 border-white/10'}`} onClick={() => pick(p)}>
              {cart[p.id] > 0 && <span className="absolute -top-1 -right-1 min-w-[24px] h-6 px-1 rounded-full bg-amber text-navy text-[12px] font-black flex items-center justify-center">{cart[p.id]}</span>}
              <span className="block text-white font-bold text-[14px] leading-tight line-clamp-2">{p.name}</span>
              <span className="block text-white/60 text-[12px]">{t('stock.remaining', { left: t.qty(inStock(p), p.unit) })}</span>
              <span className="block text-amber font-black text-[17px] mt-1"><Amt n={p.price} /></span>
            </button>
          ))}
        </div>
        {lines.length > 0 && (
          <div className="mt-4 space-y-2">
            {lines.map((l) => {
              const p = shop.products.find((x) => x.id === l.id);
              return (
                <div key={l.id} className="rounded-2xl bg-white/10 px-3 py-2 flex items-center gap-2">
                  <span className="flex-1 min-w-0"><b className="block text-white text-[14px] truncate">{l.name}</b><b className="text-amber text-[13px]"><Amt n={lineTotal(l)} /></b></span>
                  {isLoose(l.unit) ? (
                    <>
                      <b className="text-white">{t.qty(l.qty, l.unit)}</b>
                      <button type="button" className="icon-btn !bg-white/10 !text-white" aria-label={t('go.remove', l)} onClick={() => { setWorth((old) => ({ ...old, [p.id]: undefined })); change(p, -l.qty); }}><X size={16} /></button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="icon-btn !bg-white/10 !text-white" aria-label={t('go.less', l)} onClick={() => change(p, -1)}><Minus size={16} /></button>
                      <b className="text-white w-7 text-center">{l.qty}</b>
                      <button type="button" className="icon-btn !bg-amber !text-navy" aria-label={t('go.more', l)} onClick={() => change(p, 1)}><Plus size={16} /></button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="qb-foot px-5 pt-3 border-t border-white/10 space-y-2" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        <div className="flex gap-2">
          {['Cash', 'UPI'].map((p) => (
            <button key={p} type="button" aria-pressed={payment === p} className={`flex-1 min-h-[46px] rounded-2xl font-bold ${payment === p ? 'bg-amber text-navy' : 'bg-white/10 text-white/70'}`} onClick={() => setPayment(p)}>{p === 'Cash' ? '💵' : '📱'} {t(`pay.${p}`)}</button>
          ))}
        </div>
        <button type="button" className="btn btn-amber min-h-[58px]" disabled={!lines.length} onClick={() => onCharge({ id, lines, payment, total, withGst })}>
          {lines.length ? <><Check size={20} />{t('rush.charge', { amount: rupees(total), n: count })}</> : t('rush.pick')}
        </button>
      </div>
      {loose && <LooseAmount item={loose} onClose={() => setLoose(null)} onAdd={addLoose} />}
    </div>
  );
}

export default function RushModeScreen({ start, onExit }) {
  const { shop, act } = useShop();
  const { t, language } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  const [billing, setBilling] = useState(false);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!flash) return undefined;
    const timer = setTimeout(() => setFlash(null), 2500);
    return () => clearTimeout(timer);
  }, [flash]);

  useBack(onExit);
  // A scan before the quick bill is open starts one with that item.
  useBarcodeScanner((code) => { if (!billing) setBilling(code); }, true);

  const charge = async ({ id, lines, payment, total, withGst }) => {
    if (!await act((latest) => sell(latest, { id, lines, payment, withGst, at: new Date().toISOString() }))) return;
    buzz(40);
    setBilling(false);
    // The count before this sale, minus what was just sold.
    const critical = shop.products.map((p) => ({ p, left: inStock(p) - (lines.find((l) => l.id === p.id)?.qty || 0), sold: lines.some((l) => l.id === p.id) })).find((x) => x.sold && x.left <= 2);
    setFlash({ total, critical: critical && t('rush.left', { name: critical.p.name, left: t.qty(critical.left, critical.p.unit) }) });
  };

  const secs = Math.max(0, Math.floor((now - start) / 1000));
  const today = shop.bills.filter((b) => dayKey(b.createdAt) === dayKey());
  const since = sum(shop.bills.filter((b) => Date.parse(b.createdAt) >= start).map((b) => b.total));
  const recent = [...today].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const low = shop.products.filter(isLow).slice(0, 4);
  const takings = useRoll(since, 0);
  const streak = shop.bills.filter((b) => Date.parse(b.createdAt) >= start).length;

  return (
    <div className="absolute inset-0 z-40 flex flex-col screen-enter" style={DARK} data-rush>
      <span className="bolt" aria-hidden="true" />
      <span className="awning awning-dark" aria-hidden="true" />
      <header className="flex items-center justify-between px-5 pt-1 pb-3">
        <div>
          <p className="text-amber text-xs font-black uppercase tracking-widest flex items-center gap-1"><Zap size={14} fill="currentColor" />{t('rush.title')}</p>
          <p className="text-white font-black text-[26px]" role="timer">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</p>
        </div>
        <button type="button" className="min-h-[44px] rounded-2xl bg-white/10 px-4 text-white font-bold" onClick={onExit}>✕ {t('rush.exit')}</button>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto scroll-hidden px-5 pb-6 space-y-4">
        <div className="rounded-3xl bg-white/10 p-3 text-center">
          <p className="text-white/70 text-xs font-bold uppercase tracking-widest">{t('rush.since')}</p>
          <p className="big text-emerald-light font-black !text-[clamp(34px,13vw,56px)]"><Amt n={takings} /></p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <p className="text-white/70 text-[13px] font-bold"><b className="amt text-white text-[20px] mr-1">{today.length}</b>{t('rush.bills')}</p>
            {streak > 0 && <p key={streak} className="pop rounded-full bg-amber px-3 py-1 text-navy text-[13px] font-black">🔥 {t('rush.streak', { n: streak })}</p>}
          </div>
        </div>
        <button type="button" className="btn btn-amber min-h-[120px] !text-[24px] !rounded-[32px]" onClick={() => setBilling(true)}><Plus size={30} />{t('rush.new')}</button>
        {low.length > 0 && (
          <div>
            <p className="text-white/60 text-xs font-black uppercase tracking-widest mb-2">{t('rush.low')}</p>
            <div className="flex flex-wrap gap-2">{low.map((p) => <span key={p.id} className="rounded-full bg-rose/20 border border-rose/40 px-3 py-1.5 text-white text-[13px] font-bold">{p.name}: {t.qty(inStock(p), p.unit)}</span>)}</div>
          </div>
        )}
        {recent.length > 0 && (
          <div>
            <p className="text-white/60 text-xs font-black uppercase tracking-widest mb-2">{t('rush.recent')}</p>
            {recent.map((b) => (
              <p key={b.id} className="flex justify-between rounded-2xl bg-white/5 px-4 py-2.5 mb-1.5 text-white text-[14px]"><span className="min-w-0">#{b.number} · {when(b.createdAt, language, { hour: 'numeric', minute: '2-digit' })} · {t(`pay.${b.payment}`)}</span><b className="shrink-0"><Amt n={b.total} /></b></p>
            ))}
          </div>
        )}
      </div>
      {billing && <QuickBill code={billing === true ? '' : billing} onClose={() => setBilling(false)} onCharge={charge} />}
      {flash && (
        <button type="button" className="absolute inset-0 z-[55] bg-emerald-dark flex flex-col items-center justify-center text-white p-6 text-center" onClick={() => setFlash(null)}>
          <span className="success-anim w-20 h-20 rounded-full bg-white/20 flex items-center justify-center mb-4"><Check size={44} /></span>
          <span className="font-black text-[40px]"><Amt n={flash.total} /></span>
          <span className="font-bold">{t('rush.done')}</span>
          {flash.critical && <span role="alert" className="mt-5 rounded-2xl bg-rose px-4 py-3 font-black">⚠️ {flash.critical}</span>}
        </button>
      )}
    </div>
  );
}
