import { useEffect, useRef, useState } from 'react';
import { BarChart2, BookOpen, Package, Receipt, Settings } from 'lucide-react';
import Field, { number } from './parts/Field.jsx';
import { Guard } from './parts/Problem.jsx';
import Sheet from './parts/Sheet.jsx';
import Stage from './parts/Stage.jsx';
import { PinPad } from './parts/ui.jsx';
import useHash from './hooks/useHash.js';
import { explain } from './utils/errors.js';
import AuthScreen from './screens/AuthScreen.jsx';
import BillingScreen from './screens/BillingScreen.jsx';
import InventoryScreen from './screens/InventoryScreen.jsx';
import KhataScreen from './screens/KhataScreen.jsx';
import ManualBridgeScreen from './screens/ManualBridgeScreen.jsx';
import OnboardingScreen from './screens/OnboardingScreen.jsx';
import ReportsScreen from './screens/ReportsScreen.jsx';
import RushModeScreen from './screens/RushModeScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import SetupScreen from './screens/SetupScreen.jsx';
import WelcomeScreen, { Splash } from './screens/WelcomeScreen.jsx';
import { LanguageProvider, ShopProvider, useLanguage, useShop } from './store/AppContext.jsx';
import { hasAccounts } from './services/config.js';
import { deleteLocalShop, readLocalShop } from './services/localShop.js';
import { store } from './services/store.js';
import { dayKey } from './utils/dates.js';
import { phoneDigits, readShop } from './utils/shop.js';

const OPEN_KEY = 'oneflow_open';
const TABS = [
  ['bills', 'nav.bills', Receipt],
  ['khata', 'nav.khata', BookOpen],
  ['inventory', 'nav.inventory', Package],
  ['reports', 'nav.insights', BarChart2],
  ['settings', 'nav.settings', Settings],
];
const clock = () => new Date().toTimeString().slice(0, 5);
const later = (time, hours) => `${String(Number(time.slice(0, 2)) + hours).padStart(2, '0')}${time.slice(2)}`;

// A forgotten helper PIN: the account password opens it. A shop without an account asks for something
// the owner saved in it (their phone number, or else the shop name).
// `word` is missing only for a lock set by an older version, which keeps its old question.
function ForgotPin({ word, onDone, onClose }) {
  const { shop, user, cloud } = useShop();
  const { t } = useLanguage();
  const [value, setValue] = useState('');
  const [wrong, setWrong] = useState('');
  const phone = !word && phoneDigits(shop.business.phone);
  const answer = word || shop.business.name;
  const submit = async (e) => {
    e.preventDefault();
    if (user) {
      try {
        await cloud.signIn(user.email, value);
      } catch (error) {
        return setWrong(explain(error, t));
      }
    } else if (phone ? phoneDigits(value) !== phone : value.trim().toLowerCase() !== answer.trim().toLowerCase()) {
      return setWrong(t('set.pinNotOwner'));
    }
    return onDone();
  };
  return (
    <Sheet title={t('set.pinForgot')} onClose={onClose}>
      <form className="grid gap-3" onSubmit={submit}>
        <Field label={t(user ? 'auth.password' : word ? 'set.word' : phone ? 'set.phone' : 'set.name')} value={value} onChange={(e) => setValue(e.target.value)} {...(user ? { type: 'password', autoComplete: 'current-password' } : phone ? { ...number, type: 'tel' } : {})} autoFocus />
        {wrong && <p role="alert" className="text-rose-dark text-[14px] font-bold">{wrong}</p>}
        <button type="submit" className="btn">{t('set.pinRemove')}</button>
      </form>
    </Sheet>
  );
}

function Shell({ lockKey, onClose, onSignUp, cloudNote }) {
  const { shop, kind } = useShop();
  const { t, say } = useLanguage();
  const [hash, id] = useHash();
  const [pin, setPin] = useState(() => store.get(lockKey));
  const [unlocking, setUnlocking] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [rush, setRush] = useState(null);
  const [now, setNow] = useState(clock);
  const [eodSeen, setEodSeen] = useState(() => store.get(`${lockKey}_eod`));
  const { business } = shop;

  const locked = Boolean(pin);
  const hidden = ['reports', 'settings', 'manual'];
  const known = [...TABS.map(([tab]) => tab), 'manual'].includes(hash) ? hash : 'bills';
  const screen = locked && hidden.includes(known) ? 'bills' : known;

  // Auto rush: once a day, in the two hours after the chosen time, while the app is open.
  const rushAt = useRef(business.rushTime);
  useEffect(() => {
    // Just switched on inside its own window: it starts from tomorrow, not under the owner's finger.
    if (rushAt.current !== business.rushTime) {
      rushAt.current = business.rushTime;
      const time = clock();
      if (business.rushTime && time >= business.rushTime && time < later(business.rushTime, 2)) store.set(`${lockKey}_rush`, dayKey());
    }
    const look = () => {
      const time = clock();
      setNow(time);
      const at = business.rushTime;
      const flag = `${lockKey}_rush`;
      if (!at || time < at || time >= later(at, 2) || store.get(flag) === dayKey()) return;
      // A sheet, the PIN pad or the tour is open: Rush would come up behind or over it. Looks again in 20 s.
      if (document.querySelector('dialog[open], [role=dialog]')) return;
      store.set(flag, dayKey());
      setRush(Date.now());
    };
    const soon = setTimeout(look);
    const timer = setInterval(look, 20000);
    return () => { clearTimeout(soon); clearInterval(timer); };
  }, [business.rushTime, lockKey]);

  const dayEnding = Boolean(business.eodTime) && now >= business.eodTime && eodSeen !== dayKey() && !locked;
  useEffect(() => {
    const flag = `${lockKey}_notified`;
    if (!dayEnding || window.Notification?.permission !== 'granted' || store.get(flag) === dayKey()) return;
    store.set(flag, dayKey());
    navigator.serviceWorker?.ready.then((r) => r.showNotification('OneFlow', { body: t('pos.eod'), icon: '/icon-192.png' })).catch(() => {});
  }, [dayEnding, lockKey, t]);

  // A lock set or lifted in another tab counts here too.
  useEffect(() => {
    const update = (e) => { if (e.key === lockKey) setPin(store.get(lockKey)); };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [lockKey]);

  const lock = (next, word) => {
    if (word) store.set(`${lockKey}_word`, word);
    store.set(lockKey, next);
    setPin(next);
    window.location.hash = 'bills';
  };
  const open = () => {
    store.remove(lockKey);
    store.remove(`${lockKey}_word`);
    setPin(null);
    setUnlocking(false);
    setForgot(false);
    say(t('set.unlocked'));
  };
  const unlock = (typed) => {
    if (typed !== pin) return false;
    open();
    return true;
  };
  const seeDay = () => {
    store.set(`${lockKey}_eod`, dayKey());
    setEodSeen(dayKey());
    window.location.hash = 'reports';
  };

  const reminder = (
    <>
      {cloudNote}
      {kind === 'sample' && <p className="text-center text-[12px] font-bold text-slate-500">{t('status.sample')}</p>}
      {dayEnding && (
        <div className="card !bg-navy text-white">
          <p className="font-bold mb-2">🌙 {t('pos.eod')}</p>
          <button type="button" className="btn btn-amber" onClick={seeDay}>{t('pos.eodGo')}</button>
        </div>
      )}
    </>
  );

  return (
    <main className="phone-frame flex flex-col">
      <div className="flex-1 min-h-0" key={screen}>
        {screen === 'bills' && <BillingScreen tourKey={`${lockKey}_tour`} reminder={reminder} locked={locked} onUnlock={() => setUnlocking(true)} onRush={() => setRush(Date.now())} />}
        {screen === 'khata' && <KhataScreen id={id} />}
        {screen === 'inventory' && <InventoryScreen />}
        {screen === 'reports' && <ReportsScreen />}
        {screen === 'manual' && <ManualBridgeScreen />}
        {screen === 'settings' && (
          <SettingsScreen
            cloudNote={cloudNote} onLock={lock} onClose={onClose} onSignUp={onSignUp}
            onTour={() => { store.remove(`${lockKey}_tour`); window.location.hash = 'bills'; }}
          />
        )}
      </div>
      <nav className="tabs shrink-0 flex bg-[#FFFDF8] border-t border-surface-200 px-1" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {TABS.filter(([tab]) => !locked || !hidden.includes(tab)).map(([tab, label, icon]) => {
          const Icon = icon;
          const active = screen === tab || (tab === 'reports' && screen === 'manual');
          return (
            <a key={tab} href={`#${tab}`} aria-current={active ? 'page' : undefined} className="relative flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1.5">
              {active && <span className="absolute top-0 w-8 h-[3px] bg-amber rounded-b-full" />}
              <span className={`w-10 h-9 rounded-2xl flex items-center justify-center ${active ? 'bg-navy text-white' : 'text-slate-500'}`}><Icon size={21} /></span>
              <span className={`text-[12px] font-bold leading-tight text-center ${active ? 'text-navy' : 'text-slate-500'}`}>{t(label)}</span>
            </a>
          );
        })}
      </nav>
      {rush && <RushModeScreen start={rush} onExit={() => { setRush(null); say(t('rush.off')); }} />}
      {unlocking && <PinPad title={t('set.pinEnter')} help={t('set.pinHelp')} onPin={unlock} onClose={() => setUnlocking(false)} onForgot={() => { setUnlocking(false); setForgot(true); }} />}
      {forgot && <ForgotPin word={store.get(`${lockKey}_word`)} onDone={open} onClose={() => setForgot(false)} />}
    </main>
  );
}

// A new shop sees the four slides and then setup. A shop that already has things goes straight in.
function Shop({ shopKey, onClose, onSignUp, cloudNote }) {
  const { shop, kind, user, cloud, localKey } = useShop();
  const { t, sayError } = useLanguage();
  const [fresh, setFresh] = useState(() => store.get(`flowops_new_${shopKey}`));
  const slidesKey = `oneflow_slides_${shopKey}`;
  const [slides, setSlides] = useState(() => !store.get(slidesKey));
  const { business, products, bills } = shop;
  const isNew = kind !== 'sample' && !business.setup && !products.length && !bills.length;

  // Out of an account setup: nothing has been typed yet, so only the sign-in is undone.
  const exit = async () => {
    if (!user) return onClose();
    try {
      await cloud.leave(user.uid);
      store.remove(`flowops_cloud_${user.uid}`);
      store.remove(`flowops_new_${user.uid}`);
      onClose();
      window.location.reload();
    } catch (error) {
      sayError(error);
    }
    return null;
  };

  // Signed in to an account whose online shop has not answered. Setting up a "new" shop here
  // would later be written over the real one, so it is only done when asked for.
  if (isNew && localKey && !fresh) {
    return (
      <main className="phone-frame screen-enter">
        <div className="h-full overflow-y-auto flex flex-col justify-center gap-4 px-6">
          {cloudNote}
          <p className="text-navy font-bold text-center">{t('cloud.reach')}</p>
          <button type="button" className="btn btn-quiet" onClick={() => { store.set(`flowops_new_${shopKey}`, '1'); setFresh('1'); }}>{t('cloud.newShop')}</button>
          <button type="button" className="link" onClick={exit}>{t('set.signOut')}</button>
        </div>
      </main>
    );
  }
  if (slides && (isNew || kind === 'sample')) return <OnboardingScreen onComplete={() => { store.set(slidesKey, 'seen'); setSlides(false); window.location.hash = 'bills'; }} />;
  if (isNew) return <SetupScreen onExit={exit} />;
  return <Shell lockKey={`oneflow_lock_${shopKey}`} onClose={onClose} onSignUp={onSignUp} cloudNote={cloudNote} />;
}

// Is the online copy ready for this account? If not, the shop runs on the phone and goes online later.
function useOnlineCopy(account, say, t) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const uid = account?.user.uid;
  const cloud = account?.cloud;

  useEffect(() => {
    if (!uid) return undefined;
    let gone = false;
    const flag = `flowops_cloud_${uid}`;
    if (store.get(flag)) return undefined;
    cloud.probe(uid).then(async () => {
      const waiting = await readLocalShop(`acct_${uid}`);
      if (waiting) {
        await cloud.sendWaiting(uid, readShop(waiting));
        await deleteLocalShop(`acct_${uid}`);
      }
      if (gone) return;
      store.set(flag, 'ready');
      store.remove(`flowops_new_${uid}`);
      if (waiting) say(t('cloud.sent'));
      setState({ uid, mode: 'cloud' });
    }).catch((error) => {
      console.warn('Online copy is not ready:', error);
      if (!gone) setState({ uid, mode: 'phone', code: error.code || error.message });
    });
    return () => { gone = true; };
    // `say` and `t` change with the language, which must not probe again.
  }, [uid, cloud, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = () => { setState(null); setAttempt((n) => n + 1); };
  const fail = () => { store.remove(`flowops_cloud_${uid}`); retry(); };
  useEffect(() => {
    if (state?.mode !== 'phone') return undefined;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  });
  // Checked once per phone. After that the account opens at once, with or without internet.
  const ready = uid && store.get(`flowops_cloud_${uid}`);
  return [ready ? { mode: 'cloud' } : state?.uid === uid ? state : null, retry, fail];
}

// A new version waits until the person asks for it, so one page never mixes old and new files.
function UpdateNote() {
  const { t } = useLanguage();
  const [worker, setWorker] = useState(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !navigator.serviceWorker) return undefined;
    let registration;
    const look = () => setWorker(navigator.serviceWorker.controller ? registration.waiting : null);
    navigator.serviceWorker.register('/sw.js').then((r) => {
      registration = r;
      look();
      r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', look));
      r.waiting?.addEventListener('statechange', look);
    }).catch((error) => console.warn('Offline use is not available:', error));
    const check = () => { if (document.visibilityState === 'visible') registration?.update().catch(() => {}); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  if (!worker || hidden) return null;
  const update = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    worker.postMessage('update');
  };
  return (
    <div className="update-note fixed top-3 left-1/2 -translate-x-1/2 z-[95] w-[min(360px,calc(100%-24px))] flex items-center justify-between gap-2 rounded-2xl bg-navy text-white pl-4 pr-2 py-2 shadow-2xl">
      <span className="flex-1 min-w-0 text-sm font-bold">{t('update.ready')}</span>
      <button type="button" className="btn btn-amber !w-auto !min-h-[44px]" onClick={update}>{t('update.now')}</button>
      <button type="button" className="icon-btn !bg-white/10 !text-white" aria-label={t('go.close')} onClick={() => setHidden(true)}>✕</button>
    </div>
  );
}

function Street() {
  const { t, say, sayError } = useLanguage();
  const [splash, setSplash] = useState(true);
  // A build without accounts cannot open one.
  const [kind, setKind] = useState(() => (store.get(OPEN_KEY) === 'account' && !hasAccounts ? null : store.get(OPEN_KEY)));
  const [auth, setAuth] = useState(null);
  const [account, setAccount] = useState(null);
  const [online, retry, fail] = useOnlineCopy(account, say, t);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 1800);
    return () => clearTimeout(timer);
  }, []);

  const open = (next) => {
    store.set(OPEN_KEY, next);
    window.location.hash = 'bills';
    setAuth(null);
    setKind(next);
  };
  const close = () => {
    store.remove(OPEN_KEY);
    window.location.hash = '';
    setKind(null);
    setAccount(null);
  };
  const onPhone = () => { navigator.storage?.persist?.(); open('phone'); };

  useEffect(() => {
    if (kind !== 'account') return undefined;
    let stop;
    let gone = false;
    import('./services/cloudShop.js').then((cloud) => {
      if (gone) return;
      stop = cloud.watchUser((user) => (user ? setAccount({ user, cloud }) : close()));
    }).catch((error) => { sayError(error); close(); });
    return () => { gone = true; stop?.(); };
  }, [kind, sayError]);

  let page;
  if (splash) page = <Splash />;
  else if (auth) {
    page = <AuthScreen start={auth.start} moving={auth.moving} onBack={() => setAuth(null)} onDone={() => open('account')} onPhone={auth.moving ? undefined : onPhone} />;
  } else if (!kind) {
    page = <WelcomeScreen onSignUp={() => setAuth({ start: 'register' })} onSignIn={() => setAuth({ start: 'login' })} onSample={() => open('sample')} onPhone={onPhone} />;
  } else if (kind === 'account' && !(account && online)) page = <Splash />;
  else {
    const uid = account?.user.uid;
    const localKey = online?.mode === 'phone' ? `acct_${uid}` : undefined;
    const key = uid || kind;
    const cloudNote = localKey && (
      <div role="status" className="rounded-2xl bg-amber/10 border border-amber/40 px-4 py-3 text-[13px] font-semibold text-navy">
        {t('cloud.waiting')} <span className="block text-slate-600">{t('cloud.setup', { code: online.code })}</span>
        <button type="button" className="link !px-0" onClick={retry}>{t('cloud.retry')}</button>
      </div>
    );
    page = (
      <ShopProvider key={localKey || key} kind={kind} user={account?.user} cloud={account?.cloud} localKey={localKey} onCloudFail={fail} waiting={<Splash />}>
        <Shop shopKey={key} onClose={close} onSignUp={(moving) => setAuth({ start: 'register', moving })} cloudNote={cloudNote} />
      </ShopProvider>
    );
  }

  return <>{page}<UpdateNote /><Stage /></>;
}

export default function App() {
  return <Guard><LanguageProvider><Street /></LanguageProvider></Guard>;
}
