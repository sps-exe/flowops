import { useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, X } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import { SavedBill, when } from '../parts/BillPad.jsx';
import Sheet from '../parts/Sheet.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { addDays, dayKey, periodOf } from '../utils/dates.js';
import { readNumber, rupees } from '../utils/money.js';
import { addEntry, newId, PAYMENTS, removeEntry, report, upiArrived } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

function EntryForm({ type, day, onClose }) {
  const { act } = useShop();
  const { t, say } = useLanguage();
  const [id] = useState(newId);
  const [amount, setAmount] = useState('');
  const [what, setWhat] = useState('');
  const save = async (e) => {
    e.preventDefault();
    const now = new Date();
    const at = dayKey(day) === dayKey(now) ? now : day;
    const saved = await act((shop) => addEntry(shop, { id, type, amount: readNumber(amount), description: what, at: at.toISOString() }));
    if (!saved) return;
    say(t('set.saved'));
    onClose();
  };
  return (
    <Sheet title={t(type === 'Sale' ? 'day.addSale' : 'day.addSpent')} onClose={onClose}>
      <form className="grid gap-4" onSubmit={save}>
        <Field label={t('day.amount')} prefix="₹" {...number} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        <Field label={t('day.what')} value={what} onChange={(e) => setWhat(e.target.value)} maxLength={80} />
        <button type="submit" className="button">{t('day.save')}</button>
      </form>
    </Sheet>
  );
}

const Row = ({ label, value, strong }) => <p className={strong ? 'row row-strong' : 'row'}><span>{label}</span><b>{rupees(value)}</b></p>;

export default function TotalsScreen() {
  const { shop, act, since, setSince } = useShop();
  const { t, language } = useLanguage();
  const [kind, setKind] = useState('day');
  const [day, setDay] = useState(() => addDays(new Date(), 0));
  const [open, setOpen] = useState(null);

  const [from, to] = periodOf(day, kind);
  const r = report(shop, from, to);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const long = { day: 'numeric', month: 'long' };
  const title = kind === 'month' ? from.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
    : kind === 'week' ? `${from.toLocaleDateString(locale, long)} – ${addDays(to, -1).toLocaleDateString(locale, long)}`
      : from.toLocaleDateString(locale, { weekday: 'long', ...long });

  const go = (next) => {
    if (dayKey(next) > dayKey()) return;
    setDay(next);
    const start = periodOf(next, kind)[0].toISOString();
    if (start < since) setSince(start);
  };
  const move = (by) => go(kind === 'month' ? new Date(day.getFullYear(), day.getMonth() + by, 1, 12) : addDays(day, kind === 'week' ? by * 7 : by));

  const share = () => openWhatsApp([
    `*${shop.business.name}*`, title, '',
    `${t('day.sold')}: ${rupees(r.sales)} (${t('day.bills', { n: r.bills.length })})`,
    ...PAYMENTS.filter((p) => r.paidBy[p]).map((p) => `${t(`pay.${p}`)}: ${rupees(r.paidBy[p])}`),
    `${t('day.spent')}: ${rupees(r.spent)}`, `${t('day.box')}: ${rupees(r.cash)}`, `${t('day.profit')}: ${rupees(r.profit)}`,
    ...(r.unknownCost ? [t('day.unknown', { amount: rupees(r.unknownCost) })] : []),
  ].join('\n'));

  const most = Math.max(...Object.values(r.paidBy));
  const written = r.entries.filter((e) => ['Sale', 'Expense'].includes(e.type));

  return (
    <div className="totals">
      <div className="period">
        <div className="tabs" role="group">
          {['day', 'week', 'month'].map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); const s = periodOf(day, k)[0].toISOString(); if (s < since) setSince(s); }}>{t(`day.${k}`)}</button>
          ))}
        </div>
        <div className="period-move">
          <button type="button" className="icon-button" aria-label={t('day.earlier')} onClick={() => move(-1)}><ChevronLeft /></button>
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label={t('day.later')} disabled={to > new Date()} onClick={() => move(1)}><ChevronRight /></button>
        </div>
      </div>

      <div className="totals-grid">
        <section className="sheet-paper">
          <p>{t('day.sold')}</p>
          <p className="big">{rupees(r.sales)}</p>
          <p>{r.bills.length === 1 ? t('day.oneBill') : t('day.bills', { n: r.bills.length })}</p>
          {most > 0 && (
            <>
              <h3>{t('day.how')}</h3>
              {PAYMENTS.filter((p) => r.paidBy[p] > 0).map((p) => (
                <div key={p} className="bar">
                  <p className="row"><span>{t(`pay.${p}`)}</span><b>{rupees(r.paidBy[p])}</b></p>
                  <span className={`bar-fill bar-${p}`} style={{ width: `${(r.paidBy[p] / most) * 100}%` }} />
                </div>
              ))}
            </>
          )}
          <h3>{t('day.profit')}</h3>
          <p className="big big-small">{rupees(r.profit)}</p>
          {r.unknownCost > 0 && <p className="note">{t('day.unknown', { amount: rupees(r.unknownCost) })}</p>}
          <button type="button" className="button button-quiet mt-5" onClick={share}><MessageCircle />{t('day.share')}</button>
        </section>

        <div className="grid gap-5 content-start">
          <section className="sheet-paper">
            <h3>{t('day.box')}</h3>
            <Row label={t('day.cashSales')} value={r.paidBy.Cash} />
            {r.notebook > 0 && <Row label={t('day.notebook')} value={r.notebook} />}
            <Row label={t('day.collected')} value={r.collectedCash} />
            <Row label={t('day.spent')} value={-r.spent} />
            <Row label={t('day.box')} value={r.cash} strong />
            {kind === 'day' && <p className="note">{t('day.boxNote')}</p>}
          </section>

          {r.unchecked.length > 0 && (
            <section className="sheet-paper">
              <h3>{t('day.upi')}</h3>
              <ul className="ledger">
                {r.unchecked.map((b) => (
                  <li key={b.id}>
                    <span><b>{rupees(b.total)}</b><small>{t('khata.took', { n: b.number })}, {when(b.createdAt, language)}</small></span>
                    <button type="button" className="button button-small" onClick={() => act(() => upiArrived(b.id))}>{t('day.arrived')}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {r.top.length > 0 && (
            <section className="sheet-paper">
              <h3>{t('day.top')}</h3>
              <ul className="ledger">
                {r.top.map((i) => <li key={i.name}><span>{i.name}<small>{t.qty(i.qty, i.unit)}</small></span><b>{rupees(i.amount)}</b></li>)}
              </ul>
            </section>
          )}
        </div>

        <div className="grid gap-5 content-start">
          {kind === 'day' && (
            <section className="sheet-paper">
              <h3>{t('day.write')}</h3>
              <div className="grid gap-3">
                <button type="button" className="button button-quiet" onClick={() => setOpen({ type: 'Expense' })}>{t('day.addSpent')}</button>
                <button type="button" className="button button-quiet" onClick={() => setOpen({ type: 'Sale' })}>{t('day.addSale')}</button>
              </div>
              {written.length > 0 && (
                <ul className="ledger mt-4">
                  {written.map((e) => (
                    <li key={e.id}>
                      <span>{e.description || t(e.type === 'Sale' ? 'day.notebook' : 'day.spent')}<small>{when(e.createdAt, language)}</small></span>
                      <span className="flex items-center gap-1">
                        <b>{e.type === 'Expense' ? '−' : '+'}{rupees(e.amount)}</b>
                        <button type="button" className="icon-button" aria-label={t('go.remove', { name: e.description })} onClick={() => act((s) => removeEntry(s, e.id))}><X /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <section className="sheet-paper">
            <h3>{t('day.allBills')}</h3>
            {!r.bills.length && <p>{t('day.noBills')}</p>}
            <ul className="ledger ledger-scroll">
              {r.bills.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpen({ bill: b.id })}>
                    <span>{t('khata.took', { n: b.number })}<small>{when(b.createdAt, language)}, {b.customerName || t(`pay.${b.payment}`)}</small></span>
                    <b>{rupees(b.total)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      {open?.type && <EntryForm type={open.type} day={day} onClose={() => setOpen(null)} />}
      {open?.bill && <Sheet plain title={t('bill.title')} onClose={() => setOpen(null)}><SavedBill id={open.bill} onClose={() => setOpen(null)} /></Sheet>}
    </div>
  );
}
