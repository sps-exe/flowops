import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import Field from './parts/Field.jsx';
import Front from './parts/Front.jsx';
import { Guard } from './parts/Problem.jsx';
import Lock from './parts/Lock.jsx';
import Sheet from './parts/Sheet.jsx';
import SignIn from './parts/SignIn.jsx';
import useHash from './hooks/useHash.js';
import HowScreen from './screens/HowScreen.jsx';
import KhataScreen from './screens/KhataScreen.jsx';
import SellScreen from './screens/SellScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import StockScreen from './screens/StockScreen.jsx';
import TotalsScreen from './screens/TotalsScreen.jsx';
import { LanguageProvider, ShopProvider, useLanguage, useShop } from './store/AppContext.jsx';
import { store } from './services/store.js';
import { saveBusiness } from './utils/shop.js';

const OPEN_KEY = 'oneflow_open';

const ICONS = {
  sell: 'M5 3h14v3H5zM6 8h12q2 1 2 4v9H4v-9q0-3 2-4z',
  khata: 'M5 3h13q2 0 2 2v16H7q-3 0-3-3V4zM8 3v15M11 8h6M11 12h6',
  stock: 'M3 3v18M21 3v18M3 10h18M3 19h18M7 5h4v5H7zM13 13h5v6h-5zM6 14h4v5H6z',
  totals: 'M3 8h18v12H3zM3 13h18M10 16h4M6 8V4h12v4',
};
const TABS = { sell: 'nav.sell', khata: 'nav.khata', stock: 'nav.stock', totals: 'nav.today' };

function NameYourShop({ first, onSave, onClose }) {
  const { t } = useLanguage();
  const [name, setName] = useState(first || '');
  return (
    <Sheet title={t('own.title')} onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onSave(name); }}>
        <Field label={t('set.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
        <button type="submit" className="button">{t('own.start')}</button>
        <p className="note">{t('own.note')}</p>
      </form>
    </Sheet>
  );
}

function Shop({ lockKey, onClose }) {
  const { shop, act, kind, status, user } = useShop();
  const { t } = useLanguage();
  const [hash, id] = useHash();
  const [pin, setPin] = useState(() => store.get(lockKey));
  const screen = TABS[hash] || ['settings', 'how'].includes(hash) ? hash : 'sell';

  useEffect(() => { window.scrollTo(0, 0); }, [screen, id]);

  const lock = (next) => {
    if (next) store.set(lockKey, next);
    else store.remove(lockKey);
    setPin(next);
  };

  return (
    <>
      <header className="sign">
        <div className="sign-board">
          <h1 className="sign-name">{shop.business.name || 'OneFlow'}</h1>
          <p className="sign-status">{t(kind === 'sample' && status !== 'memory' ? 'sample.note' : `status.${status}`)}</p>
          {kind === 'sample' && <a className="sign-how" href="#how" aria-current={screen === 'how' ? 'page' : undefined}>{t('how.link')}</a>}
          <a className="sign-settings" href="#settings" aria-label={t('nav.settings')} aria-current={screen === 'settings' ? 'page' : undefined}><Settings /></a>
        </div>
      </header>
      <nav className="nav">
        {Object.entries(TABS).map(([tab, label]) => (
          <a key={tab} href={`#${tab}`} aria-current={screen === tab ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[tab]} /></svg>{t(label)}
          </a>
        ))}
      </nav>
      <main className="main" key={screen} tabIndex={-1}>
        {screen === 'sell' && <SellScreen />}
        {screen === 'khata' && <KhataScreen id={id} />}
        {screen === 'stock' && <StockScreen id={id} />}
        {screen === 'how' && <HowScreen id={id} />}
        {pin && (screen === 'totals' || screen === 'settings') ? <Lock pin={pin} onChange={lock} /> : (
          <>
            {screen === 'totals' && <TotalsScreen />}
            {screen === 'settings' && <SettingsScreen onLock={lock} onClose={onClose} />}
          </>
        )}
      </main>
      {!shop.business.name && <NameYourShop first={user?.displayName} onSave={(name) => act(() => saveBusiness({ name }))} onClose={onClose} />}
    </>
  );
}

// A new version waits until the person asks for it, so one page never mixes old and new files.
function UpdateNote() {
  const { t } = useLanguage();
  const [worker, setWorker] = useState(null);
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

  if (!worker) return null;
  const update = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    worker.postMessage('update');
  };
  return <div className="update"><span>{t('update.ready')}</span><button type="button" className="button button-small" onClick={update}>{t('update.now')}</button></div>;
}

function Street() {
  const { sayError } = useLanguage();
  const [kind, setKind] = useState(() => store.get(OPEN_KEY));
  const [rolling, setRolling] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [account, setAccount] = useState(null);

  const open = (next, page = 'sell') => {
    store.set(OPEN_KEY, next);
    window.location.hash = page;
    setKind(next);
    setRolling(true);
  };
  const close = () => {
    store.remove(OPEN_KEY);
    window.location.hash = '';
    setKind(null);
    setAccount(null);
  };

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

  const closed = <Front busy />;
  const key = account ? account.user.uid : kind;
  return (
    <>
      {kind && (kind !== 'account' || account) && (
        <ShopProvider key={key} kind={kind} user={account?.user} cloud={account?.cloud} waiting={rolling ? null : closed}>
          <Shop lockKey={`oneflow_lock_${key}`} onClose={close} />
        </ShopProvider>
      )}
      {kind === 'account' && !account && closed}
      {(!kind || rolling) && (
        <Front rolling={rolling} onSample={() => open('sample')} onHow={() => open('sample', 'how')} onOwn={() => { navigator.storage?.persist?.(); open('phone'); }} onSignIn={() => setSigningIn(true)} onGone={() => setRolling(false)} />
      )}
      {signingIn && <SignIn onClose={() => setSigningIn(false)} onDone={() => { setSigningIn(false); open('account'); }} />}
      <UpdateNote />
    </>
  );
}

export default function App() {
  return <Guard><LanguageProvider><Street /></LanguageProvider></Guard>;
}
