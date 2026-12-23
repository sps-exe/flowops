import { useState } from 'react';
import { sampleShop } from '../data/sampleShop.js';
import { hasAccounts } from '../services/config.js';
import { useLanguage } from '../store/AppContext.jsx';
import { LANGUAGES } from '../utils/text.js';
import Shelf from './Shelf.jsx';

export function LanguagePicker() {
  const { t, language, setLanguage } = useLanguage();
  return (
    <div className="tabs" role="group" aria-label={t('set.language')}>
      {LANGUAGES.map(([id, name]) => (
        <button key={id} type="button" lang={id === 'hi' ? 'hi' : undefined} aria-pressed={language === id} onClick={() => setLanguage(id)}>{name}</button>
      ))}
    </div>
  );
}

// The closed shop. Opening one rolls the shutter up and shows the real shop behind it.
export default function Front({ rolling, busy, onSample, onHow, onOwn, onSignIn, onGone }) {
  const { t } = useLanguage();
  const [items] = useState(() => sampleShop().products);
  return (
    <main className={rolling ? 'front front-rolling' : 'front'} inert={rolling}>
      {!rolling && (
        <>
          <div className="sign"><div className="sign-board"><p className="sign-name">OneFlow</p></div></div>
          <div className="front-shelf"><Shelf items={items} inert /></div>
        </>
      )}
      <div className="shutter" onAnimationEnd={onGone}>
        <div className="shutter-inside">
          {busy ? <h1>{t('front.opening')}</h1> : (
            <>
              <h1>{t('front.title')}</h1>
              <p>{t('front.about')}</p>
              <button type="button" className="button button-big" onClick={onSample}>{t('front.sample')}</button>
              <p className="shutter-note">{t('front.sampleNote')}</p>
              <div className="shutter-more">
                <button type="button" className="button button-quiet" onClick={onHow}>{t('how.link')}</button>
                <button type="button" className="button button-quiet" onClick={onOwn}>{t('front.own')}</button>
                {hasAccounts && <button type="button" className="button button-quiet" onClick={onSignIn}>{t('front.signIn')}</button>}
              </div>
              <LanguagePicker />
            </>
          )}
        </div>
        <span className="shutter-handle" />
      </div>
    </main>
  );
}
