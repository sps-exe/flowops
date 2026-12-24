import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, Lock, Mail, Store, Zap } from 'lucide-react';
import { useLanguage } from '../store/AppContext.jsx';
import useBack from '../hooks/useBack.js';
import { hasAccounts } from '../services/config.js';
import { deleteLocalShop } from '../services/localShop.js';
import { store } from '../services/store.js';
import { explain } from '../utils/errors.js';
import { ShopError } from '../utils/shop.js';

function Input({ icon, label, ...input }) {
  const Icon = icon;
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-box"><Icon size={20} className="text-slate-500 shrink-0" /><input {...input} /></span>
    </label>
  );
}

// The shop now lives in the account. A copy left behind would be shown, out of date, to whoever comes next.
async function forgetPhoneShop(uid) {
  // The helper lock, tour and seen notes go with the shop.
  for (const [from, to] of ['', '_tour', '_eod', '_rush'].map((end) => [`oneflow_lock_phone${end}`, `oneflow_lock_${uid}${end}`])
    .concat([['oneflow_slides_phone', `oneflow_slides_${uid}`], ['oneflow_bill_phone', `oneflow_bill_${uid}`]])) {
    const value = store.get(from);
    if (value !== null) store.set(to, value);
    store.remove(from);
  }
  await deleteLocalShop('phone');
}

// `moving` is the shop on this phone that goes into the new account.
export default function AuthScreen({ start = 'register', moving, onDone, onBack, onPhone }) {
  const { t } = useLanguage();
  const [isNew, setIsNew] = useState(start === 'register' || Boolean(moving));
  const [shopName, setShopName] = useState(moving?.business.name || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  useBack(onBack);

  const run = async (job) => {
    setBusy(true);
    setNote(null);
    try {
      await job(await import('../services/cloudShop.js'));
    } catch (error) {
      if (!(error instanceof ShopError)) console.error(error);
      setNote({ bad: true, text: explain(error, t) });
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (isNew && !shopName.trim()) return setNote({ bad: true, text: t('err.name') });
    return run(async (cloud) => {
      const mail = email.trim();
      if (isNew) store.set('flowops_newname', shopName.trim());
      let made = isNew;
      const job = isNew ? cloud.signUp(mail, password, shopName.trim()) : cloud.signIn(mail, password);
      const { user } = await job.catch((error) => {
        // The account was made before, but the shop did not get there. Sign in and send it again.
        if (moving && error.code === 'auth/email-already-in-use') {
          made = false;
          return cloud.signIn(mail, password);
        }
        throw error;
      });
      // A new account may set up its shop even while the online copy is not ready.
      if (made) store.set(`flowops_new_${user.uid}`, '1');
      if (moving) {
        await cloud.moveShop(user.uid, moving);
        await forgetPhoneShop(user.uid).catch(console.warn);
      }
      onDone(user);
    });
  };
  const forgot = () => run(async (cloud) => {
    await cloud.resetPassword(email.trim());
    setNote({ text: t('auth.sent', { email: email.trim() }) });
    setBusy(false);
  });

  return (
    <main className="phone-frame screen-enter">
      <div className="h-full overflow-y-auto scroll-hidden bg-navy flex flex-col">
        <div className="relative shrink-0 flex flex-col items-center px-6 pb-5 text-white" style={{ paddingTop: 'max(32px, calc(env(safe-area-inset-top) + 16px))' }}>
          <button type="button" className="icon-btn absolute left-4 bg-white/10 text-white" style={{ top: 'max(16px, env(safe-area-inset-top))' }} onClick={onBack} aria-label={t('go.back')}><ArrowLeft size={20} /></button>
          <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-3"><Zap size={28} className="text-navy" /></div>
          <h1 className="text-3xl font-black">OneFlow</h1>
          <p className="text-blue-100 text-sm font-medium">{t('app.tagline')}</p>
        </div>
        <div className="flex-1 bg-white rounded-t-[32px] px-5 pt-5 pb-8 space-y-4">
          {!moving && (
            <div className="seg">
              <button type="button" aria-pressed={!isNew} onClick={() => { setIsNew(false); setNote(null); }}>{t('auth.login')}</button>
              <button type="button" aria-pressed={isNew} onClick={() => { setIsNew(true); setNote(null); }}>{t('auth.register')}</button>
            </div>
          )}
          {moving && <p className="text-navy font-semibold">{t('auth.moved')}</p>}
          {!hasAccounts ? (
            <>
              <p className="rounded-2xl bg-amber/10 border border-amber/40 p-4 text-[14px] font-semibold text-navy">{t('auth.off')}</p>
              {onPhone && <button type="button" className="btn" onClick={onPhone}>{t('welcome.phone')}</button>}
            </>
          ) : (
            <form className="grid gap-3" onSubmit={submit}>
              {isNew && <Input icon={Store} label={t('auth.storeName')} value={shopName} onChange={(e) => setShopName(e.target.value)} maxLength={60} autoComplete="organization" required />}
              <Input icon={Mail} label={t('auth.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
              <Input icon={Lock} label={t(isNew ? 'auth.passwordNew' : 'auth.password')} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 6 : undefined} required />
              <button type="button" className="flex items-center gap-2 min-h-[44px] text-[13px] font-bold text-slate-500" aria-pressed={show} onClick={() => setShow(!show)}><Eye size={18} />{t('auth.show')}</button>
              {note && <p role="alert" className={`rounded-2xl px-4 py-3 text-[14px] font-semibold ${note.bad ? 'bg-rose/10 text-rose-dark' : 'bg-emerald/10 text-navy'}`}>{note.text}</p>}
              <button type="submit" className="btn min-h-[58px]" disabled={busy}>{t(busy ? 'auth.wait' : isNew ? 'auth.make' : 'auth.go')}{!busy && <ArrowRight size={20} />}</button>
              {!isNew && <button type="button" className="link" disabled={busy} onClick={forgot}>{t('auth.forgot')}</button>}
              {onPhone && note?.bad && <button type="button" className="btn btn-quiet" onClick={onPhone}>{t('welcome.phone')}</button>}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
