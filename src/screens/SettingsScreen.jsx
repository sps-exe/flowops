import { useState } from 'react';
import Field from '../parts/Field.jsx';
import { LanguagePicker } from '../parts/Front.jsx';
import Lock from '../parts/Lock.jsx';
import { Ask } from '../parts/Sheet.jsx';
import SignIn from '../parts/SignIn.jsx';
import { sampleShop } from '../data/sampleShop.js';
import { hasAccounts } from '../services/config.js';
import { deleteLocalShop, replaceLocalShop } from '../services/localShop.js';
import { store } from '../services/store.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { download, itemsFromCSV, itemsToCSV } from '../utils/csvUtils.js';
import { dayKey } from '../utils/dates.js';
import { isShop, readShop, saveBusiness, ShopError } from '../utils/shop.js';

const DETAILS = [['name', 60], ['location', 60], ['phone', 20], ['gst', 15]];
const LABELS = { name: 'set.name', location: 'set.place', phone: 'set.phone', gst: 'set.gst' };

function FileButton({ label, accept, onText }) {
  return (
    <label className="button button-quiet">
      {label}
      <input
        type="file" accept={accept} className="sr-only"
        onChange={async (e) => {
          const [file] = e.target.files;
          e.target.value = '';
          if (file) onText(await file.text());
        }}
      />
    </label>
  );
}

export default function SettingsScreen({ onLock, onClose }) {
  const { kind, shop, act, user, cloud, status } = useShop();
  const { t, say, sayError } = useLanguage();
  const [form, setForm] = useState(() => Object.fromEntries(DETAILS.map(([key]) => [key, shop.business[key] || ''])));
  const [copy, setCopy] = useState(null);
  const [open, setOpen] = useState(null);

  const saveDetails = async (e) => {
    e.preventDefault();
    if (await act(() => saveBusiness(form))) say(t('set.saved'));
  };

  const readCopy = (source) => {
    try {
      const file = JSON.parse(source);
      if (file.app !== 'OneFlow' || !isShop(file.shop)) throw new Error();
      setCopy(readShop(file.shop));
    } catch {
      sayError(new ShopError('err.file'));
    }
  };

  const replace = async (next, message) => {
    try {
      await (next ? replaceLocalShop(kind, next) : deleteLocalShop(kind));
      store.remove(`oneflow_bill_${kind}`);
      say(t(message));
      setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      sayError(error);
    }
  };

  const bringIn = async (source) => {
    const result = {};
    const saved = await act((latest) => {
      const { steps, ...counts } = itemsFromCSV(latest, source);
      Object.assign(result, counts);
      return steps;
    });
    if (saved) say([t('set.itemsDone', result), result.barcodes && t('set.barcodes', { n: result.barcodes })].filter(Boolean).join(' '));
  };

  const saveCopy = (content, name = 'oneflow') => download(`${name}-${dayKey()}.json`, JSON.stringify({ app: 'OneFlow', shop: content }), 'application/json');
  const backup = async () => {
    try {
      saveCopy(user ? { ...shop, ...await cloud.readWholeShop(user.uid) } : shop);
    } catch (error) {
      sayError(error);
    }
  };

  // The first version kept its own copy here. Parts of it may never have gone online.
  const oldRecords = user && store.get(`flowops_state_${user.uid}`);
  const saveOldRecords = () => {
    try {
      const old = JSON.parse(oldRecords);
      saveCopy(readShop({ ...old, bills: old.recentBills }), 'oneflow-old-version');
    } catch (error) {
      sayError(error);
    }
  };
  const oldButton = oldRecords && (
    <div className="grid gap-3 mb-4">
      <p>{t('set.old')}</p>
      <button type="button" className="button button-quiet" onClick={saveOldRecords}>{t('set.oldSave')}</button>
    </div>
  );

  const signOut = async () => {
    setOpen(null);
    try {
      await cloud.leave(user.uid);
      store.remove(`oneflow_bill_${user.uid}`);
      onClose();
      window.location.reload();
    } catch (error) {
      sayError(error);
    }
  };

  return (
    <div className="settings">
      <form className="sheet-paper grid gap-4" onSubmit={saveDetails}>
        <h2>{t('set.shop')}</h2>
        {DETAILS.map(([key, max]) => (
          <Field key={key} label={t(LABELS[key])} value={form[key]} maxLength={max} type={key === 'phone' ? 'tel' : 'text'} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        ))}
        <button type="submit" className="button">{t('set.save')}</button>
      </form>

      <div className="grid gap-5 content-start">
        <section className="sheet-paper"><h2>{t('set.language')}</h2><LanguagePicker /></section>
        <Lock onChange={onLock} />
        {kind === 'phone' && hasAccounts && (
          <section className="sheet-paper">
            <h2>{t('set.account')}</h2>
            <p>{t('set.accountNote')}</p>
            <button type="button" className="button" onClick={() => setOpen('account')}>{t('auth.make')}</button>
          </section>
        )}
        {kind === 'account' && (
          <section className="sheet-paper">
            <h2>{t('set.account')}</h2>
            <p>{user.email}</p>
            {oldButton}
            <button type="button" className="button button-quiet" onClick={() => (status === 'online' ? setOpen('out') : say(t('set.signOutWait')))}>{t('set.signOut')}</button>
          </section>
        )}
        {kind === 'sample' && (
          <section className="sheet-paper">
            <h2>{t('sample.note')}</h2>
            <button type="button" className="button button-quiet" onClick={() => replace(sampleShop(), 'set.saved')}>{t('set.again')}</button>
          </section>
        )}
        {kind !== 'account' && (
          <section className="sheet-paper">
            <p>{t('set.closeNote')}</p>
            <button type="button" className="button button-quiet" onClick={onClose}>{t('set.close')}</button>
          </section>
        )}
        <a className="text-button text-link" href="#how">{t('how.link')}</a>
      </div>

      <div className="grid gap-5 content-start">
        <section className="sheet-paper">
          <h2>{t('set.copy')}</h2>
          <p>{t('set.copyNote')}</p>
          <button type="button" className="button button-quiet" onClick={backup}>{t('set.backup')}</button>
          {kind !== 'account' && <FileButton label={t('set.restore')} accept=".json,application/json" onText={readCopy} />}
        </section>
        <section className="sheet-paper">
          <h2>{t('set.excel')}</h2>
          <p>{t('set.excelNote')}</p>
          <button type="button" className="button button-quiet" onClick={() => download('oneflow-items.csv', itemsToCSV(shop.products))}>{t('set.itemsOut')}</button>
          <FileButton label={t('set.itemsIn')} accept=".csv,text/csv" onText={bringIn} />
        </section>
      </div>

      {copy && (
        <Ask
          question={t('set.restoreAsk', { items: copy.products.length, bills: copy.bills.length, people: copy.customers.length })}
          onYes={() => { setCopy(null); replace(copy, 'set.restored'); }} onClose={() => setCopy(null)}
        />
      )}
      {open === 'out' && <Ask question={t('set.signOutAsk')} onYes={signOut} onClose={() => setOpen(null)}>{oldButton}</Ask>}
      {open === 'account' && <SignIn moving={shop} onClose={() => setOpen(null)} onDone={async () => { await deleteLocalShop('phone'); store.set('oneflow_open', 'account'); window.location.reload(); }} />}
    </div>
  );
}
