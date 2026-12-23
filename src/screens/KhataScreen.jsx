import { useState } from 'react';
import { ArrowLeft, MessageCircle, Phone, Search } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import { when } from '../parts/BillPad.jsx';
import { PersonForm } from '../parts/PersonForm.jsx';
import Sheet from '../parts/Sheet.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { readNumber, rupees, sum } from '../utils/money.js';
import { newId, phoneDigits, takePayment } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

function TakeMoney({ person, onClose }) {
  const { act } = useShop();
  const { t, say } = useLanguage();
  const [id] = useState(newId);
  const [amount, setAmount] = useState('');

  const save = async (method) => {
    const paid = readNumber(amount);
    const saved = await act((shop) => takePayment(shop, { id, customerId: person.id, amount: paid, method, at: new Date().toISOString() }));
    if (!saved) return;
    say(t('khata.got', { amount: rupees(paid), name: person.name }));
    onClose();
  };

  return (
    <Sheet title={t('khata.takeFrom', { name: person.name })} onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save('Cash'); }}>
        <Field label={t('day.amount')} prefix="₹" value={amount} onChange={(e) => setAmount(e.target.value)} {...number} autoFocus />
        <button type="button" className="button button-quiet" onClick={() => setAmount(String(person.due))}>{t('khata.all', { amount: rupees(person.due) })}</button>
        <div className="grid grid-cols-2 gap-3">
          <button type="submit" className="button">{t('khata.gotCash')}</button>
          <button type="button" className="button" onClick={() => save('UPI')}>{t('khata.gotUpi')}</button>
        </div>
      </form>
    </Sheet>
  );
}

function Page({ person }) {
  const { shop } = useShop();
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(null);
  const { due, phone, name } = person;
  // Older versions kept the newest line first and only a date, newer ones add at the end with a time.
  const lines = [...person.transactions.filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at)), ...person.transactions.filter((x) => !x.at)];

  return (
    <div className="page" key={person.id}>
      <a className="page-back" href="#khata"><ArrowLeft aria-hidden="true" />{t('khata.back')}</a>
      <h2 className="page-name">{name}</h2>
      <p className="page-due">{t(due > 0 ? 'khata.owes' : due < 0 ? 'khata.paidExtra' : 'khata.settled')} {due !== 0 && <b>{rupees(Math.abs(due))}</b>}</p>
      {due > 0 && (
        <div className="grid gap-3 mb-3">
          <button type="button" className="button" onClick={() => setOpen('take')}>{t('khata.take')}</button>
          <button type="button" className="button button-quiet" onClick={() => openWhatsApp(t('khata.reminder', { name, shop: shop.business.name, amount: rupees(due) }), phone)}>
            <MessageCircle />{t('khata.remind')}
          </button>
        </div>
      )}
      {phoneDigits(phone) && <a className="button button-quiet mb-3" href={`tel:+${phoneDigits(phone)}`}><Phone />{t('khata.call')} {phone}</a>}
      <ul className="ledger">
        {lines.map((x, i) => (
          <li key={x.id || i}>
            <span>{x.type === 'payment' ? t('khata.gave') : x.number ? t('khata.took', { n: x.number }) : x.note}<small>{x.at ? when(x.at, language) : x.date}</small></span>
            <b className={x.type === 'payment' ? 'gave' : ''}>{x.type === 'payment' ? '−' : '+'}{rupees(x.amount)}</b>
          </li>
        ))}
      </ul>
      <button type="button" className="text-button mt-2" onClick={() => setOpen('edit')}>{t('khata.edit')}</button>
      {open === 'take' && <TakeMoney person={person} onClose={() => setOpen(null)} />}
      {open === 'edit' && (
        <Sheet title={t('khata.edit')} onClose={() => setOpen(null)}>
          <PersonForm person={person} onSaved={() => setOpen(null)} onCancel={() => setOpen(null)} />
        </Sheet>
      )}
    </div>
  );
}

export default function KhataScreen({ id }) {
  const { shop } = useShop();
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const person = shop.customers.find((c) => c.id === id);
  const owing = shop.customers.filter((c) => c.due > 0);
  const words = search.trim().toLowerCase();
  const people = shop.customers
    .filter((c) => c.name.toLowerCase().includes(words) || c.phone.includes(words))
    .sort((a, b) => b.due - a.due || a.name.localeCompare(b.name));

  return (
    <div className={person ? 'book book-open' : 'book'}>
      <header className="book-cover">
        <p className="book-label">
          {owing.length ? (
            <>
              <span>{t('khata.toCollect')}</span>
              <b>{rupees(sum(owing.map((c) => c.due)))}</b>
              <span>{owing.length === 1 ? t('khata.fromOne') : t('khata.from', { n: owing.length })}</span>
            </>
          ) : <span>{t('khata.clear')}</span>}
        </p>
      </header>
      <section className="page page-names">
        <div className="tools">
          <label className="search">
            <Search aria-hidden="true" />
            <span className="sr-only">{t('khata.find')}</span>
            <input type="search" placeholder={t('khata.find')} value={search} onChange={(e) => setSearch(e.target.value)} maxLength={60} />
          </label>
          <button type="button" className="button" onClick={() => setAdding(true)}>{t('khata.new')}</button>
        </div>
        {!people.length && <p className="page-empty">{t(shop.customers.length ? 'khata.none' : 'khata.empty')}</p>}
        <ul className="ledger">
          {people.map((c) => (
            <li key={c.id}>
              <a href={`#khata/${encodeURIComponent(c.id)}`} aria-current={c.id === id ? 'page' : undefined}>
                <span>{c.name}</span>
                <b className={c.due > 0 ? '' : 'gave'}>{c.due ? rupees(c.due) : t('khata.settled')}</b>
              </a>
            </li>
          ))}
        </ul>
      </section>
      {person ? <Page key={person.id} person={person} /> : <div className="page page-blank"><p className="page-empty">{t('khata.pick')}</p></div>}
      {adding && (
        <Sheet title={t('khata.new')} onClose={() => setAdding(false)}>
          <PersonForm onSaved={(newOne) => { setAdding(false); setSearch(''); window.location.hash = `khata/${newOne}`; }} onCancel={() => setAdding(false)} />
        </Sheet>
      )}
    </div>
  );
}
