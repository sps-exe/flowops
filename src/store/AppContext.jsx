import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sampleShop } from '../data/sampleShop.js';
import Problem from '../parts/Problem.jsx';
import { openLocalShop, openShopInMemory } from '../services/localShop.js';
import { store } from '../services/store.js';
import { explain } from '../utils/errors.js';
import { billTotal, emptyShop, newId, ShopError } from '../utils/shop.js';
import { round } from '../utils/money.js';
import { translator } from '../utils/text.js';

const AppContext = createContext();
const LanguageContext = createContext();
const emptyDraft = () => ({ id: newId(), lines: [] });

const readDraft = (key) => {
  try {
    return JSON.parse(store.get(key)) || emptyDraft();
  } catch {
    return emptyDraft();
  }
};

const readLanguage = () => store.get('flowops_lang') || (navigator.language.startsWith('hi') ? 'hi' : 'en');

// Bills older than the last full month are only fetched when somebody looks at them.
const lastMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
};

// The open bill follows the shelf: a price changed in Stock reaches the lines already added.
const freshen = (lines, products) => lines.map((line) => {
  const item = line.id && products.find((p) => p.id === line.id);
  if (!item || (item.price === line.price && item.name === line.name && item.unit === line.unit)) return line;
  return { ...line, name: item.name, unit: item.unit, price: item.price, total: item.price === line.price ? line.total : undefined };
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readLanguage);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en' : language === 'hi' ? 'hi' : 'hi-Latn';
  }, [language]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), toast.bad ? 4500 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  // A complaint belongs to the page it was made on.
  useEffect(() => {
    const leave = () => setToast((old) => (old?.bad ? null : old));
    window.addEventListener('hashchange', leave);
    return () => window.removeEventListener('hashchange', leave);
  }, []);

  const value = useMemo(() => {
    const t = translator(language);
    return {
      t,
      language,
      setLanguage: (next) => {
        store.set('flowops_lang', next);
        setLanguageState(next);
      },
      // `here` keeps the message on the open sheet, which covers the rest of the page.
      say: (message, here) => setToast({ message, here }),
      // Something worked, so an old complaint must not stay over the buttons.
      hush: () => setToast((old) => (old?.bad ? null : old)),
      sayError: (error) => {
        if (!(error instanceof ShopError)) console.error(error);
        setToast({ message: explain(error, t), bad: true, here: true });
      },
    };
  }, [language]);

  const note = toast && <div className="toast-place"><button type="button" className={toast.bad ? 'toast toast-bad' : 'toast'} onClick={() => setToast(null)}>{toast.message}</button></div>;
  const sheet = toast?.here && [...document.querySelectorAll('dialog[open]')].at(-1);

  return (
    <LanguageContext.Provider value={value}>
      {children}
      <div role="status">{!sheet && note}</div>
      {sheet && createPortal(<div role="alert">{note}</div>, sheet)}
    </LanguageContext.Provider>
  );
}

// kind: 'sample' or 'phone' (kept in this browser) or 'account' (Firestore, also works offline)
// `localKey`: the account's shop while its online copy is not ready.
export function ShopProvider({ kind, user, cloud, localKey, onCloudFail, children, waiting }) {
  const key = user ? user.uid : kind;
  const draftKey = `oneflow_bill_${key}`;
  const [shop, setShop] = useState(null);
  const [problem, setProblem] = useState(null);
  const [forgetful, setForgetful] = useState(false);
  const [unsent, setUnsent] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [since, setSince] = useState(lastMonth);
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const { t, sayError, hush } = useLanguage();
  const backend = useRef(null);
  const onError = useRef(sayError);
  const quiet = useRef(hush);

  useEffect(() => { onError.current = sayError; quiet.current = hush; }, [sayError, hush]);

  useEffect(() => {
    if (user && !localKey) {
      let opened = false;
      backend.current = cloud.openCloudShop(user.uid, since, {
        onChange: (next, pending) => { opened = true; setShop(next); setUnsent(pending); },
        // Before the shop is open there is nothing to show the message on.
        onError: (error) => {
          if (opened) return onError.current(error);
          // The online copy stopped answering. The app checks it again and uses the phone meanwhile.
          return onCloudFail ? onCloudFail(error) : setProblem(error);
        },
      });
    } else {
      const first = kind === 'sample' ? sampleShop : emptyShop;
      backend.current = openLocalShop(localKey || kind, first, setShop);
      backend.current.ready.catch((error) => {
        console.error(error);
        if (kind !== 'sample') return setProblem(error);
        backend.current = openShopInMemory(sampleShop, setShop);
        return setForgetful(true);
      });
    }
    return () => backend.current.close();
  }, [kind, user, cloud, since, localKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    store.set(draftKey, JSON.stringify(draft));
  }, [draft, draftKey]);

  // Two open tabs share the one open bill. Otherwise both could save different bills under the same id.
  useEffect(() => {
    const update = (e) => { if (e.key === draftKey) setDraft(readDraft(draftKey)); };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [draftKey]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Runs a change on the newest saved shop. Resolves to true only when it was saved.
  const act = useCallback(async (makeSteps) => {
    try {
      await backend.current.run(makeSteps);
      quiet.current();
      return true;
    } catch (error) {
      onError.current(error);
      return false;
    }
  }, []);

  const products = shop?.products || [];
  const putLine = (line) => setDraft((draftNow) => {
    const old = { ...draftNow, lines: freshen(draftNow.lines, products) };
    const same = line.id && old.lines.find((l) => l.id === line.id);
    if (!same) return { ...old, lines: [...old.lines, { key: line.id || newId(), ...line }] };
    const total = same.total || line.total ? round((same.total ?? same.price * same.qty) + (line.total ?? line.price * line.qty)) : undefined;
    return { ...old, lines: old.lines.map((l) => (l === same ? { ...l, qty: round(l.qty + line.qty, 3), total, ...(line.extra && { extra: true }) } : l)) };
  });

  const setQty = (lineKey, qty, total) => setDraft((old) => ({
    ...old,
    lines: freshen(old.lines, products).flatMap((l) => (l.key !== lineKey ? l : qty > 0 ? { ...l, qty, total } : [])),
  }));

  if (!shop) return problem ? <Problem error={problem} title="problem.shop" t={t} /> : waiting;

  const lines = freshen(draft.lines, products);
  const value = {
    kind, shop, act, user, cloud, since, setSince, localKey,
    draft: { ...draft, lines }, putLine, setQty,
    noteDraft: (patch) => setDraft((old) => ({ ...old, ...patch })),
    clearDraft: () => setDraft(emptyDraft()),
    draftTotal: billTotal(lines),
    taken: Object.fromEntries(lines.filter((l) => l.id).map((l) => [l.id, l.qty])),
    status: forgetful ? 'memory' : localKey ? 'waiting' : kind !== 'account' ? 'phone' : !online ? 'offline' : unsent ? 'sending' : 'online',
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useShop = () => useContext(AppContext);
export const useLanguage = () => useContext(LanguageContext);
