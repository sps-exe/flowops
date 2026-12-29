import { useState } from 'react';
import { MessageCircle, Pencil, Phone, Search, UserPlus } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import { PersonForm } from '../parts/PersonForm.jsx';
import Sheet, { Ask } from '../parts/Sheet.jsx';
import SavedBill, { when } from '../parts/SavedBill.jsx';
import Amt from '../parts/Amt.jsx';
import { Head, initials } from '../parts/ui.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { readNumber, rupees, sum } from '../utils/money.js';
import { askFirst, newId, removeCustomer, ShopError, takePayment, undoPayment } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

function Receive({ person, onClose }) {
  const { act } = useShop();
  const { t, say, sayError } = useLanguage();
  const [value, setValue] = useState('');
  // One id for this sheet, so a double tap takes the money once.
  const [id] = useState(newId);
  const take = async (method) => {
    const amount = readNumber(value);
    if (!amount) return sayError(new ShopError('err.amount'));
    if (await act((shop) => takePayment(shop, { id, customerId: person.id, amount, method, at: new Date().toISOString() }))) {
      say(t('khata.got', { amount: rupees(amount), name: person.name }));
      onClose();
    }
    return null;
  };
  return (
    <Sheet title={t('khata.takeFrom', { name: person.name })} onClose={onClose}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); take('Cash'); }}>
        <Field label={t('man.amount')} prefix="₹" value={value} onChange={(e) => setValue(e.target.value)} {...number} autoFocus />
        <div className="grid grid-cols-3 gap-2">
          {[100, 200, 500].map((n) => <button key={n} type="button" className="btn btn-quiet" onClick={() => setValue(String(n))}>₹{n}</button>)}
        </div>
        <button type="button" className="btn btn-quiet" onClick={() => setValue(String(person.due))}>{t('khata.full', { amount: rupees(person.due) })}</button>
        <button type="submit" className="btn btn-green">💵 {t('khata.gotCash')}</button>
        <button type="button" className="btn" onClick={() => take('UPI')}>📱 {t('khata.gotUpi')}</button>
      </form>
    </Sheet>
  );
}

function Person({ person, onOpen }) {
  const { shop, kind, since, setSince } = useShop();
  const { t, language } = useLanguage();
  const [all, setAll] = useState(false);
  const history = [...person.transactions].reverse();
  const balance = person.due > 0 ? t('khata.owes') : person.due < 0 ? t('khata.extra') : t('khata.settled');
  const remind = () => openWhatsApp(t('khata.reminder', { name: person.name, shop: shop.business.name, amount: rupees(person.due) }), person.phone);

  return (
    <div className="screen screen-enter">
      <Head title={person.name} sub={person.phone} back="#khata" />
      <div className="body">
        <div className="card text-center">
          <p className="label">{balance}</p>
          <p className={`font-black big ${person.due > 0 ? 'text-rose-dark' : 'text-emerald-dark'}`}><Amt n={Math.abs(person.due)} /></p>
        </div>
        {person.due > 0 && <button type="button" className="btn btn-green min-h-[58px]" onClick={() => onOpen({ kind: 'take', person })}>💰 {t('khata.take')}</button>}
        {person.due > 0 && <button type="button" className="btn btn-quiet" onClick={remind}><MessageCircle size={18} />{t('khata.remind')}</button>}
        {person.phone && <a className="btn btn-quiet" href={`tel:${person.phone}`}><Phone size={18} />{t('khata.call')}</a>}
        <button type="button" className="btn btn-quiet" onClick={() => onOpen({ kind: 'edit', person })}><Pencil size={18} />{t('khata.edit')}</button>
        {history.length > 0 && (
          <div>
            <p className="label mb-2">{t('khata.history')}</p>
            {history.slice(0, all ? history.length : 5).map((entry) => {
              const took = entry.type === 'credit';
              // An account loads older bills only when one is asked for.
              const older = kind === 'account' && entry.at < since;
              const bill = took && (older || shop.bills.some((b) => b.id === entry.id));
              const openBill = () => {
                const at = new Date(entry.at);
                if (older) setSince(new Date(at.getFullYear(), at.getMonth(), 1).toISOString());
                onOpen({ kind: 'bill', id: entry.id });
              };
              const Row = bill ? 'button' : 'div';
              return (
                <Row key={entry.id} type={bill ? 'button' : undefined} className="card !py-3 mb-2 w-full flex justify-between text-left" onClick={bill ? openBill : undefined}>
                  <span className="min-w-0"><b className="block text-navy">{took ? t('khata.took', { n: entry.number }) : t('khata.gave')}</b><span className="text-slate-500 text-[12px]">{when(entry.at, language)}</span></span>
                  <span className="shrink-0 flex items-center gap-2">
                    <b className={`amt ${took ? 'text-rose-dark' : 'text-emerald-dark'}`}>{took ? '+' : '−'}{rupees(entry.amount)}</b>
                    {!took && !older && <button type="button" className="chip" onClick={() => onOpen({ kind: 'undo', person, entry })}>{t('khata.undo')}</button>}
                  </span>
                </Row>
              );
            })}
            {history.length > 5 && !all && <button type="button" className="btn btn-quiet" onClick={() => setAll(true)}>{t('khata.all')}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

export default function KhataScreen({ id }) {
  const { shop, act } = useShop();
  const { t, language, say } = useLanguage();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const person = shop.customers.find((c) => c.id === id);
  const close = () => setOpen(null);

  const owing = shop.customers.filter((c) => c.due > 0);
  const words = search.trim().toLowerCase();
  const list = shop.customers
    .filter((c) => !words || c.name.toLowerCase().includes(words) || c.phone.includes(words))
    .sort((a, b) => b.due - a.due || a.name.localeCompare(b.name));
  const first = askFirst(shop);

  const sheets = (
    <>
      {open?.kind === 'take' && <Receive person={open.person} onClose={close} />}
      {open?.kind === 'new' && <Sheet title={t('khata.new')} onClose={close}><PersonForm onSaved={close} onCancel={close} /></Sheet>}
      {open?.kind === 'edit' && (
        <Sheet title={t('khata.edit')} onClose={close}>
          <PersonForm person={open.person} onSaved={close} onCancel={close} />
          <button type="button" className="link !text-rose-dark" onClick={() => setOpen({ kind: 'delete', person: open.person })}>{t('khata.delete')}</button>
        </Sheet>
      )}
      {open?.kind === 'delete' && (
        <Ask
          question={t('khata.deleteAsk', { name: open.person.name })} onClose={close}
          onYes={async () => {
            close();
            if (await act((latest) => removeCustomer(latest, open.person.id))) {
              window.location.hash = 'khata';
              say(t('said.personDeleted', { name: open.person.name }));
            }
          }}
        />
      )}
      {open?.kind === 'undo' && (
        <Ask
          question={t('khata.undoAsk', { amount: rupees(open.entry.amount), name: open.person.name })} onClose={close}
          onYes={async () => {
            close();
            if (await act((latest) => undoPayment(latest, { customerId: open.person.id, id: open.entry.id }))) say(t('said.undone', { amount: rupees(open.entry.amount) }));
          }}
        />
      )}
      {open?.kind === 'bill' && <Sheet title={t('bill.title')} onClose={close}><SavedBill id={open.id} onClose={close} /></Sheet>}
    </>
  );
  if (person) return <><Person person={person} onOpen={setOpen} />{sheets}</>;

  return (
    <div className="screen screen-enter">
      <Head title={`📘 ${t('khata.title')}`}>
        <button type="button" className="shrink-0 min-h-[44px] flex items-center gap-1.5 rounded-2xl bg-navy text-white px-3 text-[13px] font-bold" onClick={() => setOpen({ kind: 'new' })}><UserPlus size={16} />{t('khata.new')}</button>
      </Head>
      <div className="body">
        <div className="rounded-[24px] bg-navy text-white p-5">
          <p className="text-blue-100 text-xs font-black uppercase tracking-widest">{t('khata.toCollect')}</p>
          <p className="font-black big"><Amt n={sum(owing.map((c) => c.due))} /></p>
          <p className="text-blue-100 text-[13px]">{owing.length ? t('khata.from', { n: owing.length }) : t('khata.clear')}</p>
        </div>
        {first && (
          <a href={`#khata/${encodeURIComponent(first.id)}`} className="block rounded-2xl bg-amber/10 border border-amber/40 px-4 py-3 text-navy">
            <b className="block">💡 {t('khata.first', { name: first.name, amount: rupees(first.due) })}</b>
            {first.since && <span className="text-[13px] text-slate-600">{t('khata.since', { date: when(first.since, language, { day: 'numeric', month: 'short' }) })}</span>}
          </a>
        )}
        {shop.customers.length > 0 && (
          <div className="field-box !bg-white"><Search size={18} className="text-slate-500" /><input type="search" aria-label={t('khata.find')} placeholder={t('khata.find')} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        )}
        {!list.length && <p className="card text-center text-slate-500 font-medium">{t(shop.customers.length ? 'khata.none' : 'khata.empty')}</p>}
        {list.map((c) => (
          <div key={c.id} className="card !p-3 flex items-center gap-3">
            <a href={`#khata/${encodeURIComponent(c.id)}`} className="flex-1 min-w-0 flex items-center gap-3 min-h-[48px]">
              <span className="w-11 h-11 shrink-0 rounded-2xl bg-surface-100 text-navy font-black flex items-center justify-center">{initials(c.name)}</span>
              {/* The amount drops under the name when the two do not fit side by side. */}
              <span className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-x-2">
                <span className="flex-1 min-w-[7em]"><b className="block text-navy">{c.name}</b><span className="text-slate-500 text-[12px]">{c.phone}</span></span>
                <b className={c.due > 0 ? 'text-rose-dark' : 'text-emerald-dark'}>{c.due ? <Amt n={c.due} /> : `✓ ${t('khata.settled')}`}</b>
              </span>
            </a>
            {c.phone && <a className="icon-btn" href={`tel:${c.phone}`} aria-label={`${t('khata.call')} ${c.name}`}><Phone size={18} /></a>}
          </div>
        ))}
      </div>
      {sheets}
    </div>
  );
}
