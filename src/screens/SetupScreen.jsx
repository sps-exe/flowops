import { useState } from 'react';
import useBack from '../hooks/useBack.js';
import { Check, ChevronRight } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import { LanguagePick } from '../parts/ui.jsx';
import { STARTER, starterSteps } from '../data/starterItems.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { store } from '../services/store.js';
import { readNumber, rupees } from '../utils/money.js';
import { saveBusiness, savePrefs, ShopError } from '../utils/shop.js';

export default function SetupScreen({ onExit }) {
  const { shop, act, user } = useShop();
  const { t, language, sayError } = useLanguage();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(shop.business.name || store.get('flowops_newname') || user?.displayName || '');
  const [owner, setOwner] = useState(shop.business.owner || '');
  const [picked, setPicked] = useState({});

  const back = () => (step > 1 ? setStep(step - 1) : onExit());
  useBack(back);
  const chosen = Object.entries(picked);
  const toggle = (i) => setPicked(({ [i]: had, ...rest }) => (had ? rest : { ...rest, [i]: { price: String(STARTER[i][2]), stock: '10' } }));
  const change = (i, key, value) => setPicked((old) => ({ ...old, [i]: { ...old[i], [key]: value } }));

  const finish = async (withItems) => {
    const items = withItems ? chosen.map(([i, v]) => ({ i: Number(i), price: readNumber(v.price), stock: readNumber(v.stock, { places: 3 }) })) : [];
    if (items.some((x) => !x.price)) return sayError(new ShopError('err.price'));
    if (items.some((x) => x.stock === null)) return sayError(new ShopError('err.qty'));
    if (items.length && !(await act((latest) => starterSteps(latest, items, language)))) return null;
    // Saved last: setup is only finished when the items are in.
    const done = await act((latest) => saveBusiness({ ...pick(latest.business), name, owner }));
    if (done) await act(() => savePrefs({ setup: 'done' }));
    return null;
  };

  return (
    <main className="phone-frame screen-enter">
      <form
        className="screen"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1 && !name.trim()) sayError(new ShopError('err.name'));
          else if (step < 3) setStep(step + 1);
          else finish(chosen.length > 0);
        }}
      >
        <header className="head">
          <p className="label">{t('setup.step', { n: step })}</p>
          <div className="flex gap-1.5 my-2">{[1, 2, 3].map((n) => <span key={n} className={`h-2 flex-1 rounded-full ${n <= step ? 'bg-amber' : 'bg-surface-200'}`} />)}</div>
          <h1 className="title">{t(['setup.shop', 'setup.language', 'setup.items'][step - 1])}</h1>
          {step === 3 && <p className="text-slate-500 text-[13px] font-medium mt-1">{t('setup.itemsNote')}</p>}
        </header>
        <div className="body">
          {step === 1 && (
            <>
              <p className="text-6xl text-center" aria-hidden="true">🏪</p>
              <Field label={t('set.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
              <Field label={t('setup.owner')} value={owner} onChange={(e) => setOwner(e.target.value)} maxLength={60} />
            </>
          )}
          {step === 2 && (
            <>
              <p className="text-6xl text-center" aria-hidden="true">🗣️</p>
              <LanguagePick />
            </>
          )}
          {step === 3 && STARTER.map(([names, unit, price], i) => {
            const on = picked[i];
            const label = names[['en', 'hi', 'mix'].indexOf(language)];
            return (
              <div key={names[0]} className={`card !p-3 ${on ? '!border-navy ring-1 ring-navy' : ''}`}>
                <button type="button" className="w-full flex items-center gap-3 text-left min-h-[44px]" aria-pressed={Boolean(on)} onClick={() => toggle(i)}>
                  <span className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center ${on ? 'bg-emerald text-white' : 'bg-surface-100'}`}>{on && <Check size={16} />}</span>
                  <span className="flex-1 min-w-0 font-bold text-navy">{label}</span>
                  <span className="text-slate-500 text-[13px] font-semibold">{rupees(price)} / {t.unit(unit)}</span>
                </button>
                {on && (
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <Field label={t('setup.price')} value={on.price} onChange={(e) => change(i, 'price', e.target.value)} {...number} />
                    <Field label={t('setup.count')} value={on.stock} onChange={(e) => change(i, 'stock', e.target.value)} {...number} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <footer className="bg-white border-t border-surface-200 px-5 pt-3 space-y-1" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <button type="submit" className="btn min-h-[58px]">
            {step < 3 ? t('go.next') : chosen.length ? t('setup.add', { n: chosen.length }) : t('setup.none')}
            <ChevronRight size={20} />
          </button>
          <div className="text-center"><button type="button" className="link" onClick={back}>{t('go.back')}</button></div>
        </footer>
      </form>
    </main>
  );
}

// saveBusiness takes text fields only. Everything else in the profile stays as it is.
const pick = ({ location = '', phone = '', gst = '' }) => ({ location, phone, gst });
