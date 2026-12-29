import { useEffect, useState } from 'react';
import { ClipboardList, MessageCircle, NotebookPen, Printer, ReceiptText } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import SavedBill, { when } from '../parts/SavedBill.jsx';
import Sheet from '../parts/Sheet.jsx';
import Amt from '../parts/Amt.jsx';
import { Head } from '../parts/ui.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { addDays, dayKey, periodOf } from '../utils/dates.js';
import { readNumber, rupees } from '../utils/money.js';
import { PAYMENTS, report, savePrefs, ShopError, upiArrived } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

const PERIODS = ['day', 'week', 'month'];
const COLOR = { Cash: 'bg-navy', UPI: 'bg-amber', Card: 'bg-emerald', Khata: 'bg-rose' };

export const summaryText = (business, r, label, t) => [
  `*${business.name}* — ${label}`,
  `${t('day.sales')}: ${rupees(r.sales)}`,
  `${t('day.bills')}: ${r.bills.length}`,
  `${t('day.spent')}: ${rupees(r.spent)}`,
  `${t('day.profit')}: ${rupees(r.profit)}`,
  ...PAYMENTS.filter((p) => r.paidBy[p]).map((p) => `${t(`pay.${p}`)}: ${rupees(r.paidBy[p])}`),
].join('\n');

function Goal({ goal, onClose }) {
  const { act } = useShop();
  const { t, say, sayError } = useLanguage();
  const [value, setValue] = useState(goal || '');
  const save = async (e) => {
    e.preventDefault();
    if (value.trim() && !readNumber(value)) return sayError(new ShopError('err.amount'));
    if (await act(() => savePrefs({ goal: value.trim() ? String(readNumber(value)) : '' }))) {
      say(t(value.trim() ? 'said.goal' : 'said.goalOff'));
      onClose();
    }
    return null;
  };
  return (
    <Sheet title={t('day.setGoal')} onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        <Field label={t('set.goal')} value={value} onChange={(e) => setValue(e.target.value)} {...number} autoFocus />
        <button type="submit" className="btn">{t('go.save')}</button>
      </form>
    </Sheet>
  );
}

export default function ReportsScreen() {
  const { shop, act, since, setSince } = useShop();
  const { t, language, say } = useLanguage();
  const [kind, setKind] = useState('day');
  const [date, setDate] = useState(() => new Date());
  const [open, setOpen] = useState(null);
  const [history, setHistory] = useState(false);
  const close = () => setOpen(null);

  const [from, to] = periodOf(date, kind);
  const r = report(shop, from, to);
  const today = dayKey(date) === dayKey() && kind === 'day';
  const label = kind === 'month' ? when(date, language, { month: 'long', year: 'numeric' })
    : kind === 'week' ? `${when(from, language, { day: 'numeric', month: 'short' })} – ${when(addDays(to, -1), language, { day: 'numeric', month: 'short' })}`
      : when(date, language, { weekday: 'long', day: 'numeric', month: 'long' });
  const goal = Number(shop.business.goal) || 0;
  const paid = PAYMENTS.reduce((sum, p) => sum + r.paidBy[p], 0);

  // An account only loads recent bills until somebody looks further back. A week can start in the month before.
  const start = new Date(Math.min(periodOf(date, 'month')[0], from)).toISOString();
  useEffect(() => { if (start < since) setSince(start); }, [start, since, setSince]);
  const go = setDate;
  const step = (by) => go(kind === 'month' ? new Date(date.getFullYear(), date.getMonth() + by, 1, 12) : addDays(date, by * (kind === 'week' ? 7 : 1)));

  return (
    <div className="screen screen-enter">
      <Head
        title={t(today ? 'day.title' : 'day.other')} sub={label}
        extra={<div className="seg mt-3">{PERIODS.map((p) => <button key={p} type="button" aria-pressed={kind === p} onClick={() => setKind(p)}>{t(`day.${p}`)}</button>)}</div>}
      >
        <input type="date" aria-label={t('day.pick')} className="shrink-0 w-[132px] max-[359px]:w-[120px] min-h-[44px] rounded-2xl bg-surface-100 px-2 text-[13px] font-bold text-navy" value={dayKey(date)} max={dayKey()} onChange={(e) => e.target.value && go(new Date(`${e.target.value}T12:00:00`))} />
      </Head>
      <div className="body">
        <div className="flex justify-between">
          <button type="button" className="chip" onClick={() => step(-1)}>← {t('day.earlier')}</button>
          <button type="button" className="chip disabled:opacity-40" disabled={to > new Date()} onClick={() => step(1)}>{t('day.later')} →</button>
        </div>
        <div data-print className="space-y-4">
          <p className="hidden print:block font-black text-xl">{shop.business.name} · {label}</p>
          <div className="rounded-[28px] bg-navy text-white p-5">
            <p className="flex justify-between text-blue-100 text-xs font-black uppercase tracking-widest"><span>{t('day.profit')}</span>{today && <span className="text-amber">● {t('day.live')}</span>}</p>
            <p className="font-black big"><Amt n={r.profit} /></p>
            {r.unknownCost > 0 && <p className="text-blue-100 text-[12px]">{t('day.unknown', { amount: rupees(r.unknownCost) })}</p>}
          </div>
          {kind === 'day' && (goal ? (
            <button type="button" className="card w-full text-left" onClick={() => setOpen({ kind: 'goal' })}>
              <span className="flex justify-between text-navy font-bold text-[14px]"><span>🎯 {t('day.goal')}</span><span>{r.sales > goal ? '100%+' : `${Math.round((r.sales / goal) * 100)}%`}</span></span>
              <span className="block h-3 rounded-full bg-surface-100 overflow-hidden my-2"><span className="block h-full bg-emerald" style={{ width: `${Math.min(100, (r.sales / goal) * 100)}%` }} /></span>
              <span className="text-slate-500 text-[13px]">{r.sales >= goal ? t('day.goalDone') : t('day.goalOf', { sold: rupees(r.sales), goal: rupees(goal) })}</span>
            </button>
          ) : <button type="button" className="btn btn-quiet" onClick={() => setOpen({ kind: 'goal' })}>🎯 {t('day.setGoal')}</button>)}
          <div className="grid grid-cols-2 gap-3">
            {[['day.sales', <Amt key="s" n={r.sales} />, 'text-emerald-dark'], ['day.bills', r.bills.length, 'text-navy'], ['day.spent', <Amt key="x" n={r.spent} />, 'text-rose-dark'], ['day.margin', r.margin === null ? '—' : `${r.margin}%`, 'text-amber-dark']].map(([key, value, tone]) => (
              <div key={key} className="card min-w-0"><p className="label">{t(key)}</p><p className={`font-black mid ${tone}`}>{value}</p></div>
            ))}
          </div>
          <div className="card"><p className="flex justify-between font-black text-navy"><span className="min-w-0">💵 {t('day.box')}</span><Amt n={r.cash} /></p><p className="text-slate-500 text-[12px]">{t('day.boxNote')}</p></div>
          <div className="card space-y-3">
            <p className="label">{t('day.how')}</p>
            {PAYMENTS.map((p) => {
              const share = paid ? Math.round((r.paidBy[p] / paid) * 100) : 0;
              return (
                <div key={p}>
                  <p className="flex justify-between text-[14px] font-bold text-navy"><span>{t(`pay.${p}`)}</span><span>{share}% (<Amt n={r.paidBy[p]} />)</span></p>
                  <div className="h-2.5 rounded-full bg-surface-100 overflow-hidden mt-1"><div className={`h-full ${COLOR[p]}`} style={{ width: `${share}%` }} /></div>
                </div>
              );
            })}
          </div>
          {r.top.length > 0 && (
            <div className="card space-y-3">
              <p className="label">{t('day.top')}</p>
              {r.top.map((row, i) => (
                <div key={row.name} className="flex items-center gap-3">
                  <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-black text-[13px] ${i ? 'bg-surface-100 text-navy' : 'bg-amber text-navy'}`}>{i + 1}</span>
                  <span className="flex-1 min-w-0"><b className="block text-navy text-[14px]">{row.name}</b><span className="text-slate-500 text-[12px]">{t('day.sold', { qty: row.unit ? t.qty(row.qty, row.unit) : row.qty })}</span></span>
                  <b className="shrink-0 text-navy"><Amt n={row.amount} /></b>
                </div>
              ))}
            </div>
          )}
        </div>
        {r.unchecked.length > 0 && (
          <div className="card space-y-2">
            <p className="label">{t('day.upi')}</p>
            {r.unchecked.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-navy font-bold text-[14px]">#{b.number} · <Amt n={b.total} /></span>
                <button type="button" className="chip !bg-emerald/10 !text-emerald-dark" onClick={async () => { if (await act(() => upiArrived(b.id))) say(t('said.upi', { amount: rupees(b.total) })); }}>✓ {t('day.arrived')}</button>
              </div>
            ))}
          </div>
        )}
        <button type="button" className="btn" onClick={() => setOpen({ kind: 'summary' })}><ClipboardList size={18} />{t('day.summary')}</button>
        <a className="btn btn-quiet" href="#manual"><NotebookPen size={18} />{t('day.manual')}</a>
        <button type="button" className="btn btn-quiet" aria-expanded={history} onClick={() => setHistory(!history)}><ReceiptText size={18} />{t('day.history')} ({r.bills.length})</button>
        {history && (
          <div className="space-y-2">
            {!r.bills.length && <p className="text-center text-slate-500">{t('day.noBills')}</p>}
            {r.bills.map((b) => (
              <button key={b.id} type="button" className="card !py-3 w-full flex justify-between text-left" onClick={() => setOpen({ kind: 'bill', id: b.id })}>
                <span className="min-w-0"><b className="block text-navy">#{b.number} {b.customerName}</b><span className="text-slate-500 text-[12px]">{when(b.createdAt, language)} · {t(`pay.${b.payment}`)}</span></span>
                <b className="shrink-0 text-navy"><Amt n={b.total} /></b>
              </button>
            ))}
          </div>
        )}
      </div>
      {open?.kind === 'goal' && <Goal goal={shop.business.goal} onClose={close} />}
      {open?.kind === 'bill' && <Sheet title={t('bill.title')} onClose={close}><SavedBill id={open.id} onClose={close} /></Sheet>}
      {open?.kind === 'summary' && (
        <Sheet title={t('day.summaryTitle')} onClose={close}>
          <pre data-print className="card whitespace-pre-wrap font-sans text-navy font-semibold">{summaryText(shop.business, r, label, t).replaceAll('*', '')}</pre>
          <button type="button" className="btn btn-green" onClick={() => openWhatsApp(summaryText(shop.business, r, label, t))}><MessageCircle size={18} />{t('day.share')}</button>
          <button type="button" className="btn btn-quiet" onClick={() => window.print()}><Printer size={18} />{t('day.pdf')}</button>
        </Sheet>
      )}
    </div>
  );
}
