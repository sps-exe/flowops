import { useState } from 'react';
import { Bell, Globe, Info, Lock, Pencil, Shield, Wifi } from 'lucide-react';
import Field from '../parts/Field.jsx';
import Sheet, { Ask } from '../parts/Sheet.jsx';
import { when } from '../parts/SavedBill.jsx';
import { initials, LanguagePick, PinPad, Toggle } from '../parts/ui.jsx';
import { Head } from '../parts/ui.jsx';
import { summaryText } from './ReportsScreen.jsx';
import { sampleShop } from '../data/sampleShop.js';
import { hasAccounts } from '../services/config.js';
import { deleteLocalShop, replaceLocalShop } from '../services/localShop.js';
import { store } from '../services/store.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { download } from '../utils/csvUtils.js';
import { dayKey, periodOf } from '../utils/dates.js';
import { busiestHour, isShop, readShop, report, saveBusiness, savePrefs, ShopError, wipeSteps } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

const PROFILE = [['name', 'set.name', 60], ['owner', 'set.owner', 60], ['type', 'set.type', 60], ['location', 'set.place', 60], ['phone', 'set.phone', 20], ['gst', 'set.gst', 15]];

function Card({ icon, title, children }) {
  const Icon = icon;
  return (
    <section className="card grid gap-3">
      <h2 className="flex items-center gap-2 text-navy font-black text-[15px]">{Icon && <Icon size={18} />}{title}</h2>
      {children}
    </section>
  );
}

function EditProfile({ onClose }) {
  const { shop, act } = useShop();
  const { t, say } = useLanguage();
  const [form, setForm] = useState(() => Object.fromEntries(PROFILE.map(([key]) => [key, shop.business[key] || ''])));
  const save = async (e) => {
    e.preventDefault();
    if (await act(() => saveBusiness(form))) {
      say(t('set.saved'));
      onClose();
    }
  };
  return (
    <Sheet title={t('set.edit')} onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        {PROFILE.map(([key, label, max]) => <Field key={key} label={t(label)} value={form[key]} maxLength={max} type={key === 'phone' ? 'tel' : 'text'} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />)}
        <button type="submit" className="btn min-h-[56px]">{t('go.save')}</button>
      </form>
    </Sheet>
  );
}

// The PIN is typed twice, so one wrong tap does not lock the owner out.
function NewPin({ onPin, onClose }) {
  const { t } = useLanguage();
  const [first, setFirst] = useState('');
  const [missed, setMissed] = useState(false);
  const [done, setDone] = useState('');
  const [word, setWord] = useState('');
  const { user } = useShop();
  const typed = (pin) => {
    if (!first) {
      setMissed(false);
      setFirst(pin);
    } else if (pin === first) {
      // An account owner proves it with the password. Without one, a word the helper has not seen.
      if (user) onPin(pin);
      else setDone(pin);
    }
    else {
      setMissed(true);
      setFirst('');
    }
  };
  if (done) {
    return (
      <Sheet title={t('set.word')} onClose={onClose}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (word.trim()) onPin(done, word.trim()); }}>
          <p className="text-slate-600">{t('set.wordHelp')}</p>
          <Field label={t('set.word')} value={word} onChange={(e) => setWord(e.target.value)} maxLength={40} autoComplete="off" autoFocus />
          <button type="submit" className="btn" disabled={!word.trim()}>{t('set.lock')}</button>
        </form>
      </Sheet>
    );
  }
  return <PinPad key={first ? 'again' : 'new'} title={t(first ? 'set.pinAgain' : 'set.pinNew')} help={t('set.accessNote')} error={missed ? t('set.pinNoMatch') : ''} onPin={typed} onClose={onClose} />;
}

// A time of day with an on/off switch. Empty means off.
function TimeSwitch({ label, value, fallback, onChange }) {
  const { t } = useLanguage();
  return (
    <div className="grid gap-1">
      <Toggle label={label} value={Boolean(value)} onChange={(on) => onChange(on ? fallback : '')} />
      {value && <label className="flex items-center gap-2 text-[13px] font-bold text-slate-500">{t('set.at')}<input type="time" aria-label={`${label} ${t('set.at')}`} className="min-h-[44px] rounded-xl bg-surface-100 px-3 text-navy font-black" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} /></label>}
    </div>
  );
}

export default function SettingsScreen({ onLock, onClose, onSignUp, onTour, cloudNote }) {
  const { kind, shop, act, user, cloud, status, localKey } = useShop();
  const { t, language, say, sayError } = useLanguage();
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const { business } = shop;
  const prefs = async (set, message) => { if (await act(() => savePrefs(set))) say(message); };
  const turned = (on, label) => t(on ? 'said.on' : 'said.off', { name: t(label) });
  const peak = busiestHour(shop);
  const storageKey = localKey || kind;

  const askNotify = () => { if (window.Notification?.permission === 'default') window.Notification.requestPermission(); };

  const backup = async () => {
    try {
      const all = user && !localKey ? { ...shop, ...await cloud.readWholeShop(user.uid) } : shop;
      download(`oneflow-${dayKey()}.json`, JSON.stringify({ app: 'OneFlow', shop: all }), 'application/json');
      say(t('said.download'));
    } catch (error) {
      sayError(error);
    }
  };
  const restore = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try {
      const copy = JSON.parse(await file.text());
      if (copy.app !== 'OneFlow' || !isShop(copy.shop)) throw new Error();
      setOpen({ kind: 'restore', shop: readShop(copy.shop) });
    } catch {
      sayError(new ShopError('err.file'));
    }
  };
  const replace = async (next, message) => {
    try {
      await (next ? replaceLocalShop(storageKey, next) : deleteLocalShop(storageKey));
      store.remove(`oneflow_bill_${storageKey}`);
      say(t(message));
      setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      sayError(error);
    }
  };
  const reset = async () => {
    close();
    if (!user || localKey) return replace(null, 'set.resetDone');
    if (!navigator.onLine) return sayError(new ShopError('set.resetNet'));
    try {
      // Old bills are not all loaded on this phone, so everything is read first.
      const whole = await cloud.readWholeShop(user.uid);
      if (await act((latest) => wipeSteps({ ...latest, ...whole }))) say(t('set.resetDone'));
    } catch (error) {
      sayError(error);
    }
    return null;
  };

  // The first version kept its own copy here. Parts of it may never have gone online.
  const oldRecords = user && store.get(`flowops_state_${user.uid}`);
  const saveOldRecords = () => {
    try {
      const old = JSON.parse(oldRecords);
      download(`oneflow-old-version-${dayKey()}.json`, JSON.stringify({ app: 'OneFlow', shop: readShop({ ...old, bills: old.recentBills }) }), 'application/json');
      say(t('said.download'));
    } catch (error) {
      sayError(error);
    }
  };

  const signOut = async () => {
    close();
    if (status === 'sending') return sayError(new ShopError('set.signOutWait'));
    try {
      await cloud.leave(user.uid);
      store.remove(`oneflow_bill_${user.uid}`);
      store.remove(`flowops_cloud_${user.uid}`);
      store.remove(`flowops_new_${user.uid}`);
      onClose();
      window.location.reload();
    } catch (error) {
      sayError(error);
    }
    return null;
  };

  const today = report(shop, ...periodOf(new Date(), 'day'));

  return (
    <div className="screen screen-enter">
      <Head title={t('set.title')} />
      <div className="body">
        {cloudNote}
        <Card>
          <div className="flex items-center gap-3">
            <span className="w-14 h-14 shrink-0 rounded-2xl bg-navy text-white font-black text-[20px] flex items-center justify-center">{initials(business.name)}</span>
            <div className="min-w-0">
              <p className="text-navy font-black text-[17px] break-words">{business.name}</p>
              <p className="text-slate-500 text-[13px]">👤 {business.owner || t('set.notSet')}</p>
            </div>
          </div>
          {[['set.type', business.type || t('set.kirana')], ['set.place', business.location], ['set.phone', business.phone], ['set.gst', business.gst]].map(([label, value]) => (
            <p key={label} className="flex justify-between gap-3 text-[13px] border-b border-surface-100 pb-1.5"><span className="text-slate-500 font-semibold">{t(label)}</span><b className="text-navy text-right">{value || t('set.notSet')}</b></p>
          ))}
          <button type="button" className="btn btn-quiet" onClick={() => setOpen({ kind: 'profile' })}><Pencil size={18} />{t('set.edit')}</button>
        </Card>

        <Card icon={Shield} title={t('set.access')}>
          <p className="text-slate-500 text-[13px]">{t('set.accessNote')}</p>
          <button type="button" className="btn btn-quiet !text-rose-dark" onClick={() => setOpen({ kind: 'lock' })}><Lock size={18} />{t('set.lock')}</button>
        </Card>

        <Card icon={Bell} title={t('set.alerts')}>
          <Toggle label={t('set.lowAlerts')} note={t('set.lowAlertsNote')} value={business.lowAlerts !== 'off'} onChange={(on) => prefs({ lowAlerts: on ? '' : 'off' }, turned(on, 'set.lowAlerts'))} />
          <TimeSwitch label={t('set.eod')} value={business.eodTime} fallback="21:00" onChange={(eodTime) => { askNotify(); prefs({ eodTime }, turned(eodTime, 'set.eod')); }} />
          <TimeSwitch label={t('set.autoRush')} value={business.rushTime} fallback="10:00" onChange={(rushTime) => prefs({ rushTime }, turned(rushTime, 'set.autoRush'))} />
          <p className="text-slate-500 text-[12px]">{t('set.openOnly')}</p>
          <p className="flex justify-between gap-3 text-[14px] text-navy font-bold"><span>⏰ {t('set.peak')}</span><span className="text-right">{peak === null ? t('set.peakNone') : `${when(new Date(2000, 0, 1, peak), language, { hour: 'numeric' })} – ${when(new Date(2000, 0, 1, peak + 1), language, { hour: 'numeric' })}`}</span></p>
        </Card>

        <Card icon={Wifi} title={t('set.offline')}>
          <p className="rounded-2xl bg-emerald/10 px-4 py-3 text-emerald-dark text-[13px] font-black">● {t(kind === 'sample' && status !== 'memory' ? 'status.sample' : `status.${status}`)}</p>
          <p className="text-slate-500 text-[13px]">{t('set.offlineNote')}</p>
        </Card>

        <Card icon={Globe} title={t('set.language')}><LanguagePick /></Card>

        <Card title={`💾 ${t('set.backup')}`}>
          <button type="button" className="btn btn-green" onClick={() => openWhatsApp(summaryText(business, today, when(new Date(), language, { day: 'numeric', month: 'long', year: 'numeric' }), t), business.phone)}>{t('set.backupWa')}</button>
          <button type="button" className="btn btn-quiet" onClick={backup}>{t('set.backupFile')}</button>
          {(kind === 'phone' || localKey) && <label className="btn btn-quiet cursor-pointer">{t('set.restore')}<input type="file" accept=".json,application/json" className="sr-only" onChange={restore} /></label>}
        </Card>

        <Card title={`👤 ${t('set.account')}`}>
          {user && <p className="text-slate-500 text-[13px]">{user.email}</p>}
          {oldRecords && <><p className="text-[13px] text-navy">{t('set.old')}</p><button type="button" className="btn btn-quiet" onClick={saveOldRecords}>{t('set.oldSave')}</button></>}
          {kind === 'phone' && hasAccounts && <button type="button" className="btn" onClick={() => onSignUp(shop)}>{t('set.keepOnline')}</button>}
          {user && <button type="button" className="btn btn-quiet !text-rose-dark" onClick={() => setOpen({ kind: 'out' })}>{t('set.signOut')}</button>}
          {!user && <button type="button" className="btn btn-quiet" onClick={onClose}>{t('set.close')}</button>}
          <button type="button" className="btn btn-quiet" onClick={onTour}>🎓 {t('set.tour')}</button>
          {kind === 'sample'
            ? <button type="button" className="btn btn-quiet" onClick={() => replace(sampleShop(), 'set.saved')}>{t('set.sampleAgain')}</button>
            : <button type="button" className="link !text-rose-dark" onClick={() => setOpen({ kind: 'reset' })}>{t('set.reset')}</button>}
        </Card>

        <Card icon={Info} title={t('set.about')}>
          <p className="text-navy font-black">⚡ OneFlow</p>
          <p className="text-slate-500 text-[13px]">{t('set.version', { v: __VERSION__ })}<br />{t('set.group')}</p>
        </Card>
      </div>

      {open?.kind === 'profile' && <EditProfile onClose={close} />}
      {open?.kind === 'lock' && <NewPin onClose={close} onPin={(pin, word) => { close(); onLock(pin, word); }} />}
      {open?.kind === 'out' && <Ask question={t('set.signOutAsk')} onYes={signOut} onClose={close} />}
      {open?.kind === 'reset' && <Ask question={t('set.resetAsk')} onYes={reset} onClose={close} />}
      {open?.kind === 'restore' && <Ask question={t('set.restoreAsk', { items: open.shop.products.length, bills: open.shop.bills.length, people: open.shop.customers.length })} onYes={() => { close(); replace(open.shop, 'set.restored'); }} onClose={close} />}
    </div>
  );
}
