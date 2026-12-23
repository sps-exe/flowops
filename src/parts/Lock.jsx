import { useState } from 'react';
import { useLanguage } from '../store/AppContext.jsx';
import { ShopError } from '../utils/shop.js';
import Field from './Field.jsx';

// Keeps a helper out of the totals. It is a curtain, not a safe: the numbers are kept on this phone.
export default function Lock({ pin, onChange }) {
  const { t, sayError } = useLanguage();
  const [typed, setTyped] = useState('');
  const save = (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(typed)) sayError(new ShopError('err.pinFour'));
    else if (pin && typed !== pin) sayError(new ShopError('err.pin'));
    else onChange(pin ? null : typed);
    setTyped('');
  };
  return (
    <form className="sheet-paper lock" onSubmit={save}>
      <h2>{t(pin ? 'set.locked' : 'set.helper')}</h2>
      <p>{t(pin ? 'set.unlockNote' : 'set.helperNote')}</p>
      <div className="lock-row">
        <Field label={t('set.pin')} type="password" inputMode="numeric" maxLength={4} value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button type="submit" className="button">{t(pin ? 'set.unlock' : 'set.lock')}</button>
      </div>
    </form>
  );
}
