import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import { Ask } from '../parts/Sheet.jsx';
import { Head } from '../parts/ui.jsx';
import { when } from '../parts/SavedBill.jsx';
import Amt from '../parts/Amt.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { dayKey, periodOf } from '../utils/dates.js';
import { readNumber, rupees, sum } from '../utils/money.js';
import { addEntry, newId, removeEntry, ShopError } from '../utils/shop.js';

const TYPES = [['Sale', '💰'], ['Expense', '💸'], ['Stock', '📦']];
const two = (n) => String(n).padStart(2, '0');

export default function ManualBridgeScreen() {
  const { shop, act, since, setSince } = useShop();
  const { t, language, say, sayError } = useLanguage();
  const [type, setType] = useState('Sale');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => dayKey());
  const [time, setTime] = useState(() => `${two(new Date().getHours())}:${two(new Date().getMinutes())}`);
  const [id, setId] = useState(newId);
  const [removing, setRemoving] = useState(null);

  const [from, to] = periodOf(new Date(`${date}T12:00:00`), 'day');
  const list = shop.manualEntries.filter((e) => e.type !== 'Payment' && new Date(e.createdAt) >= from && new Date(e.createdAt) < to)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pickDate = (value) => {
    if (!value) return;
    setDate(value);
    const start = periodOf(new Date(`${value}T12:00:00`), 'month')[0].toISOString();
    if (start < since) setSince(start);
  };
  const save = async (e) => {
    e.preventDefault();
    const value = readNumber(amount);
    if (!value) return sayError(new ShopError('err.amount'));
    const at = new Date(`${date}T${time || '12:00'}:00`).toISOString();
    if (await act((latest) => addEntry(latest, { id, type, amount: value, description: note, at }))) {
      say(t('man.saved'));
      setAmount('');
      setNote('');
      setId(newId());
    }
    return null;
  };

  return (
    <div className="screen screen-enter">
      <Head title={`📓 ${t('man.title')}`} back="#reports" />
      <div className="body">
        <p className="rounded-2xl bg-amber/10 border border-amber/40 px-4 py-3 text-navy font-semibold text-[14px]">{t('man.promise')}</p>
        <form className="card grid gap-3" onSubmit={save}>
          <div className="seg">{TYPES.map(([key, icon]) => <button key={key} type="button" aria-pressed={type === key} onClick={() => setType(key)}><span aria-hidden="true">{icon}</span>{t(`man.${key}`)}</button>)}</div>
          <Field label={t('man.amount')} prefix="₹" value={amount} onChange={(e) => setAmount(e.target.value)} {...number} />
          <Field label={t('man.note')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} />
          <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <Field label={t('man.date')} type="date" value={date} max={dayKey()} onChange={(e) => pickDate(e.target.value)} />
            <Field label={t('man.time')} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <button type="submit" className="btn min-h-[56px]">✍️ {t('man.save')}</button>
        </form>
        <div className="rounded-[24px] bg-navy text-white p-4">
          <p className="text-blue-100 text-xs font-black uppercase">{t('man.total')} · {t('man.count', { n: list.length })}</p>
          <p className="flex flex-wrap gap-x-4 font-black text-[18px]">{TYPES.map(([key, icon]) => <span key={key}>{icon} <Amt n={sum(list.filter((e) => e.type === key).map((e) => e.amount))} /></span>)}</p>
        </div>
        {!list.length && <p className="text-center text-slate-500">{t('man.none')}</p>}
        {list.map((entry) => (
          <div key={entry.id} className="card !p-3 flex items-center gap-3">
            <span className="text-2xl" aria-hidden="true">{TYPES.find(([key]) => key === entry.type)?.[1]}</span>
            <span className="flex-1 min-w-0"><b className="block text-navy">{entry.description || t(`man.${entry.type}`)}</b><span className="block text-slate-500 text-[12px]">{t(`man.${entry.type}`)} · {when(entry.createdAt, language, { hour: 'numeric', minute: '2-digit' })}</span><b className="block text-navy"><Amt n={entry.amount} /></b></span>
            <button type="button" className="icon-btn !text-rose-dark" aria-label={t('man.removeAsk')} onClick={() => setRemoving(entry)}><Trash2 size={18} /></button>
          </div>
        ))}
      </div>
      {removing && <Ask question={t('man.removeAsk')} onClose={() => setRemoving(null)} onYes={async () => {
        const gone = removing;
        setRemoving(null);
        if (await act((latest) => removeEntry(latest, gone.id))) say(t('said.entryRemoved', { amount: rupees(gone.amount) }));
      }} />}
    </div>
  );
}
