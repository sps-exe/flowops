import { useState } from 'react';
import { Check, MessageCircle, Plus, Printer } from 'lucide-react';
import useBluetoothPrinter from '../hooks/useBluetoothPrinter.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { rupees } from '../utils/money.js';
import { useRoll } from '../utils/fx.js';
import Amt from './Amt.jsx';
import { canPrintSmall, receiptBytes } from '../utils/receipt.js';
import { cancelBill, lineTotal, ShopError } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';
import { Ask } from './Sheet.jsx';

export function when(date, language, options = { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) {
  return new Date(date).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', options);
}

const STAMP = { Cash: ['stamp.paid', 'text-emerald-dark'], Card: ['stamp.paid', 'text-emerald-dark'], UPI: ['stamp.upi', 'text-amber-dark'], Khata: ['stamp.khata', 'text-rose-dark'] };

// The total counts up once, while the slip prints.
function CountUp({ n }) {
  return <span aria-hidden="true"><Amt n={useRoll(n, 0)} /></span>;
}

const DONE = { Cash: 'bill.takeCash', UPI: 'bill.checkUpi', Card: 'bill.card', Khata: 'bill.inKhata' };

// A saved bill, right after the sale (`fresh`) or opened later from the history.
export default function SavedBill({ id, onClose, fresh }) {
  const { shop, act } = useShop();
  const { t, language, say, sayError } = useLanguage();
  const [asking, setAsking] = useState(false);
  const printer = useBluetoothPrinter();
  const bill = shop.bills.find((b) => b.id === id);
  if (!bill) return null;
  const { business } = shop;

  const send = () => {
    const lines = bill.items.map((i) => `• ${i.name} × ${i.unit ? t.qty(i.qty, i.unit) : i.qty} — ${rupees(lineTotal(i))}`);
    openWhatsApp([
      `*${business.name}*`, `${t('bill.title')} #${bill.number}, ${when(bill.createdAt, language)}`, '', ...lines,
      bill.gst ? `${t('pos.gst')}: ${rupees(bill.gst)}` : '', `*${t('pos.total')}: ${rupees(bill.total)}*`, t(`pay.${bill.payment}`), t('bill.thanks'),
    ].filter((line, i) => line || i === 2).join('\n'), shop.customers.find((c) => c.id === bill.customerId)?.phone);
  };

  const printSmall = async () => {
    try {
      await printer.print(receiptBytes(business, bill));
      say(t('bill.printing'), true);
    } catch (error) {
      // Closing the list of printers is not a problem worth a message.
      if (error.name === 'NotFoundError') return;
      console.error(error);
      sayError(new ShopError('bill.printFailed'));
    }
  };

  const cancel = async () => {
    setAsking(false);
    if (await act((latest) => cancelBill(latest, id))) {
      say(t('bill.cancelled'));
      onClose();
    }
  };

  return (
    <div className="grid gap-3">
      {fresh && (
        <div className="text-center" role="status">
          <div className="success-anim mx-auto w-20 h-20 rounded-full bg-emerald flex items-center justify-center mb-3"><Check size={40} className="text-white" strokeWidth={3} /></div>
          <h1 className="title">{t('bill.made')} #{bill.number}</h1>
          <p className="text-emerald-dark font-black big"><CountUp n={bill.total} /></p>
          <p className="text-navy font-bold">{t(DONE[bill.payment], { amount: rupees(bill.total), name: bill.customerName })}</p>
        </div>
      )}
      {fresh && <div className="slot" aria-hidden="true" />}
      <div className={fresh ? 'feed' : undefined}>
      <div className={fresh ? 'slip' : 'card'} data-print>
        <div className="pb-3 mb-3 border-b border-dashed border-slate-300">
          {fresh && <span className={`stamp ${STAMP[bill.payment]?.[1]}`}>{t(STAMP[bill.payment]?.[0])}</span>}
          <p className={`font-black text-navy text-lg ${fresh ? 'pr-24' : ''}`}>{business.name}</p>
          <p className={`text-slate-500 text-[12px] ${fresh ? 'pr-24' : ''}`}>{[business.location, business.phone, business.gst && `GSTIN ${business.gst}`].filter(Boolean).join(' · ')}</p>
          <p className="text-slate-500 text-[13px]">{t('bill.title')} #{bill.number} · {when(bill.createdAt, language)}</p>
          {bill.customerName && <p className="text-navy font-bold text-[14px]">👤 {bill.customerName}</p>}
        </div>
        <ul className="space-y-2">
          {bill.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-3 text-[14px]">
              <span className="text-slate-600 font-medium min-w-0">{i.name} <span className="text-slate-500">× {i.unit ? t.qty(i.qty, i.unit) : i.qty}</span></span>
              <b className="text-navy shrink-0"><Amt n={lineTotal(i)} /></b>
            </li>
          ))}
          {bill.gst > 0 && <li className="flex justify-between text-[14px] text-slate-500"><span>{t('pos.gst')}</span><b><Amt n={bill.gst} /></b></li>}
        </ul>
        <p className="flex justify-between border-t border-dashed border-slate-300 mt-3 pt-3 font-black text-navy text-lg"><span>{t('pos.total')}</span><Amt n={bill.total} /></p>
        <p className="text-slate-500 text-[13px] font-bold">{t(`pay.${bill.payment}`)}</p>
      </div>
      </div>
      {fresh && <p className="rounded-2xl bg-emerald/10 py-3 text-center text-emerald-dark font-bold">✓ {t('bill.stockUpdated')}</p>}
      {fresh && <button type="button" className="btn min-h-[58px]" onClick={onClose}><Plus size={20} />{t('bill.new')}</button>}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-quiet !px-2 !gap-1 !text-[15px]" onClick={send}><MessageCircle size={18} className="shrink-0" />{t('bill.send')}</button>
        <button type="button" className="btn btn-quiet !px-2 !gap-1 !text-[15px]" onClick={() => window.print()}><Printer size={18} />{t('bill.print')}</button>
      </div>
      {printer.available && canPrintSmall(business, bill) && (
        <button type="button" className="btn btn-quiet" disabled={printer.busy} onClick={printSmall}><Printer size={18} />{t('bill.printer')}</button>
      )}
      <button type="button" className="link" onClick={() => setAsking(true)}>{t('bill.cancel')}</button>
      {asking && <Ask question={t('bill.cancelAsk', { n: bill.number })} onYes={cancel} onClose={() => setAsking(false)} />}
    </div>
  );
}
