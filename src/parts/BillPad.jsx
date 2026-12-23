import { useState } from 'react';
import { MessageCircle, Minus, Plus, Printer, X } from 'lucide-react';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import useBluetoothPrinter from '../hooks/useBluetoothPrinter.js';
import { buzz } from '../utils/haptics.js';
import { rupees } from '../utils/money.js';
import { canPrintSmall, receiptBytes } from '../utils/receipt.js';
import { billTotal, cancelBill, isLoose, lineTotal, nextNumber, PAYMENTS, sell, ShopError } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';
import { PersonForm } from './PersonForm.jsx';
import { Ask } from './Sheet.jsx';

export function when(date, language) {
  return new Date(date).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

function BillHead({ number, date }) {
  const { shop } = useShop();
  const { t, language } = useLanguage();
  const { name, location, phone, gst } = shop.business;
  return (
    <header className="bill-head">
      <p className="bill-shop">{name}</p>
      <p className="bill-place">{[location, phone, gst && `GSTIN ${gst}`].filter(Boolean).join(' · ')}</p>
      <p className="bill-number"><span>{t('bill.title')} <b>{number}</b></span><span>{when(date, language)}</span></p>
    </header>
  );
}

const Total = ({ amount }) => {
  const { t } = useLanguage();
  return <p className="bill-total"><span>{t('bill.total')}</span><b>{rupees(amount)}</b></p>;
};

// A bill that is being made: the lines, then how the customer pays.
export function OpenBill({ onSaved, onMore, onAmount }) {
  const { shop, act, draft, setQty, clearDraft } = useShop();
  const { t } = useLanguage();
  const [step, setStep] = useState('lines');
  const total = billTotal(draft.lines);

  const pay = async (payment, customerId) => {
    const { id, lines } = draft;
    const saved = await act((latest) => sell(latest, { id, lines, payment, customerId, at: new Date().toISOString() }));
    if (!saved) return;
    buzz(40);
    clearDraft();
    setStep('lines');
    onSaved(id);
  };

  if (!draft.lines.length) return <div className="bill"><p className="bill-empty">{t('bill.empty')}</p></div>;

  if (step !== 'lines') {
    const people = [...shop.customers].sort((a, b) => a.name.localeCompare(b.name));
    return (
      <div className="bill">
        <h3 className="bill-ask">{t('bill.who')} <b>{rupees(total)}</b></h3>
        {step === 'new' || !people.length
          ? <PersonForm onSaved={(id) => pay('Khata', id)} onCancel={() => setStep(people.length ? 'who' : 'lines')} />
          : (
            <>
              <ul className="names">
                {people.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => pay('Khata', c.id)}><span>{c.name}</span><span>{c.due ? rupees(c.due) : ''}</span></button>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <button type="button" className="button button-quiet" onClick={() => setStep('lines')}>{t('go.cancel')}</button>
                <button type="button" className="button" onClick={() => setStep('new')}>{t('khata.new')}</button>
              </div>
            </>
          )}
      </div>
    );
  }

  return (
    <div className="bill">
      <BillHead number={nextNumber(shop)} date={new Date()} />
      <ul className="bill-lines">
        {draft.lines.map((line) => (
          <li key={line.key}>
            <span className="bill-name">{line.name}<small>{line.id && `${rupees(line.price)} / ${t.unit(line.unit)}`}</small></span>
            {!line.id ? <span /> : isLoose(line.unit)
              ? <button type="button" className="qty-loose" onClick={() => onAmount(line)}>{t.qty(line.qty, line.unit)}</button>
              : (
                <span className="qty">
                  <button type="button" aria-label={t('go.less', line)} onClick={() => setQty(line.key, line.qty - 1)}><Minus /></button>
                  <b>{line.qty}</b>
                  <button type="button" aria-label={t('go.more', line)} onClick={() => onMore(line)}><Plus /></button>
                </span>
              )}
            <span className="bill-amount">{rupees(lineTotal(line))}</span>
            <button type="button" className="bill-remove" aria-label={t('go.remove', line)} onClick={() => setQty(line.key, 0)}><X /></button>
          </li>
        ))}
      </ul>
      <Total amount={total} />
      <h3 className="bill-ask">{t('bill.how')}</h3>
      <div className="grid grid-cols-2 gap-3">
        {PAYMENTS.map((p) => (
          <button key={p} type="button" className={p === 'Khata' ? 'button button-red' : 'button'} onClick={() => (p === 'Khata' ? setStep('who') : pay(p))}>
            {t(`pay.${p}`)}
          </button>
        ))}
      </div>
      <button type="button" className="text-button mt-3" onClick={clearDraft}>{t('bill.clear')}</button>
    </div>
  );
}

const DONE = { Cash: 'bill.takeCash', UPI: 'bill.checkUpi', Card: 'bill.card', Khata: 'bill.inKhata' };

// A saved bill, right after the sale or opened later from the totals.
export function SavedBill({ id, onClose, fresh }) {
  const { shop, act, kind } = useShop();
  const { t, language, say, sayError } = useLanguage();
  const [asking, setAsking] = useState(false);
  const printer = useBluetoothPrinter();
  const bill = shop.bills.find((b) => b.id === id);
  if (!bill) return null;
  const { business } = shop;

  const send = () => {
    const lines = bill.items.map((i) => `${i.name}, ${i.unit ? t.qty(i.qty, i.unit) : i.qty}: ${rupees(lineTotal(i))}`);
    openWhatsApp([
      `*${business.name}*`, `${t('bill.title')} ${bill.number}, ${when(bill.createdAt, language)}`, '',
      ...lines, '', `*${t('bill.total')}: ${rupees(bill.total)}*`, t(`pay.${bill.payment}`), t('bill.thanks'),
    ].join('\n'), shop.customers.find((c) => c.id === bill.customerId)?.phone);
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
    <>
      {fresh && (
        <p className="bill-done" role="status">
          <b>{t('bill.saved')}</b>
          {t(DONE[bill.payment], { amount: rupees(bill.total), name: bill.customerName })}
        </p>
      )}
      <div className={fresh ? 'bill bill-torn' : 'bill'} data-print>
        <BillHead number={bill.number} date={bill.createdAt} />
        {bill.customerName && <p className="bill-customer">{bill.customerName}</p>}
        <ul className="bill-lines bill-lines-saved">
          {bill.items.map((i, n) => (
            <li key={n}>
              <span className="bill-name">{i.name}<small>{i.unit ? t.qty(i.qty, i.unit) : i.qty} × {rupees(i.price)}</small></span>
              <span className="bill-amount">{rupees(lineTotal(i))}</span>
            </li>
          ))}
        </ul>
        <Total amount={bill.total} />
        <p className="bill-paid">{t(`pay.${bill.payment}`)}</p>
      </div>
      <div className="grid gap-3 mt-4">
        {fresh && <button type="button" className="button" autoFocus onClick={onClose}>{t('bill.next')}</button>}
        {fresh && kind === 'sample' && <a className="text-button text-link" href={`#how/${id}`}>{t('how.seeSale')}</a>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="button button-quiet" onClick={send}><MessageCircle />{t('bill.send')}</button>
          <button type="button" className="button button-quiet" onClick={() => window.print()}><Printer />{t('bill.print')}</button>
        </div>
        {printer.available && canPrintSmall(business, bill) && (
          <button type="button" className="button button-quiet" disabled={printer.busy} onClick={printSmall}>{t('bill.smallPrinter')}</button>
        )}
        <button type="button" className="text-button" onClick={() => setAsking(true)}>{t('bill.cancel')}</button>
      </div>
      {asking && <Ask question={t('bill.cancelAsk', { n: bill.number })} onYes={cancel} onClose={() => setAsking(false)} />}
    </>
  );
}
