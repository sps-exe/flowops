import { useState } from 'react';
import { ArrowLeft, Delete } from 'lucide-react';
import useBack from '../hooks/useBack.js';
import { useLanguage } from '../store/AppContext.jsx';
import { LANGUAGES } from '../utils/text.js';
import { buzz } from '../utils/haptics.js';

export function Head({ title, sub, back, children, extra }) {
  const { t } = useLanguage();
  return (
    <header className="head">
      <div className="flex items-center gap-3">
        {back && <a className="icon-btn" href={back} aria-label={t('go.back')}><ArrowLeft size={20} /></a>}
        <div className="flex-1 min-w-0">
          <h1 className="title break-words">{title}</h1>
          {sub && <p className="text-slate-500 text-[13px] font-medium mt-0.5">{sub}</p>}
        </div>
        {children}
      </div>
      {extra}
    </header>
  );
}

export function LanguagePick({ dark }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div className="grid grid-cols-3 gap-2">
      {LANGUAGES.map(([id, name]) => (
        <button
          key={id} type="button" aria-pressed={language === id} onClick={() => setLanguage(id)}
          className={`min-h-[48px] rounded-2xl text-[14px] font-bold border ${language === id ? (dark ? 'bg-amber text-navy border-amber' : 'bg-navy text-white border-navy') : 'bg-surface-50 text-slate-700 border-surface-200'}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, note, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-slate-700 text-[15px] font-bold">{label}</p>
        {note && <p className="text-slate-500 text-[12px] font-medium">{note}</p>}
      </div>
      <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)} className="shrink-0 py-2.5">
        <span className={`block w-12 h-6 rounded-full relative transition-colors ${value ? 'bg-emerald' : 'bg-slate-300'}`}>
          <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${value ? 'left-[26px]' : 'left-0.5'}`} />
        </span>
      </button>
    </div>
  );
}

// The original dark PIN pad. `onPin` returns false when the four numbers are wrong.
export function PinPad({ title, help, error, onPin, onClose, onForgot }) {
  const { t } = useLanguage();
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);
  useBack(onClose);
  const press = (digit) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setWrong(false);
    buzz();
    if (next.length === 4 && onPin(next) === false) {
      setWrong(true);
      setTimeout(() => setPin(''), 400);
    }
  };
  return (
    <div className="pinpad absolute inset-0 z-[70] bg-navy/90 flex overflow-y-auto p-5" role="dialog" aria-label={title}>
      <div className="pinpad-box m-auto w-full max-w-[320px] rounded-[30px] bg-[#102B4B] border border-white/15 p-5 text-center">
        <p className="pinpad-lock text-3xl mb-2" aria-hidden="true">🔒</p>
        <h2 className="text-white font-black text-2xl">{title}</h2>
        <p className="pinpad-help text-blue-100 text-[14px] font-semibold mb-4">{help}</p>
        <div className="flex justify-center gap-3 mb-4" aria-label={`${pin.length}/4`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={`w-3.5 h-3.5 rounded-full ${pin.length > i ? 'bg-amber' : 'bg-white/30'}`} />)}
        </div>
        {(wrong || error) && <p role="alert" className="text-amber text-[14px] font-bold mb-3">{error || t('set.pinWrong')}</p>}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((key, i) => (key === '' ? <span key={i} /> : (
            <button
              key={i} type="button" aria-label={key === '⌫' ? t('set.delete') : undefined}
              className="pin-key min-h-[56px] rounded-2xl bg-white/10 text-white text-xl font-black active:bg-white/25 flex items-center justify-center"
              onClick={() => (key === '⌫' ? setPin(pin.slice(0, -1)) : press(String(key)))}
            >
              {key === '⌫' ? <Delete size={22} /> : key}
            </button>
          )))}
        </div>
        <button type="button" className="btn bg-white/15 mt-4" onClick={onClose}>{t('go.cancel')}</button>
        {onForgot && <button type="button" className="link !text-blue-100" onClick={onForgot}>{t('set.pinForgot')}</button>}
      </div>
    </div>
  );
}

export const initials = (name) => (name || 'OF').split(/\s+/).map((w) => [...w.replace(/^[^\p{L}\p{N}]+/u, '')][0] || '').join('').slice(0, 2).toUpperCase();
