import { useState } from 'react';
import { useLanguage } from '../store/AppContext.jsx';
import Field from './Field.jsx';
import Sheet from './Sheet.jsx';

// `moving` is the shop on this phone that goes into the new account.
export default function SignIn({ moving, onDone, onClose }) {
  const { t, say, sayError } = useLanguage();
  const [isNew, setIsNew] = useState(Boolean(moving));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (job) => {
    setBusy(true);
    try {
      await job(await import('../services/cloudShop.js'));
    } catch (error) {
      sayError(error);
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    run(async (cloud) => {
      const mail = email.trim();
      const { user } = await (isNew ? cloud.signUp : cloud.signIn)(mail, password).catch((error) => {
        // The account was made before, but the shop did not get there. Sign in and send it again.
        if (moving && error.code === 'auth/email-already-in-use') return cloud.signIn(mail, password);
        throw error;
      });
      if (moving) await cloud.moveShop(user.uid, moving);
      onDone();
    });
  };
  const forgot = () => run(async (cloud) => {
    await cloud.resetPassword(email.trim());
    say(t('auth.sent', { email: email.trim() }), true);
    setBusy(false);
  });

  return (
    <Sheet title={t(isNew ? 'auth.up' : 'auth.in')} onClose={onClose}>
      <form className="grid gap-4" onSubmit={submit}>
        {moving && <p>{t('auth.moved')}</p>}
        <Field label={t('auth.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <Field
          label={t(isNew ? 'auth.passwordNew' : 'auth.password')} type="password" autoComplete={isNew ? 'new-password' : 'current-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} minLength={isNew ? 6 : undefined} required
        />
        <button type="submit" className="button" disabled={busy}>{t(isNew ? 'auth.make' : 'auth.go')}</button>
        {!isNew && <button type="button" className="text-button" disabled={busy} onClick={forgot}>{t('auth.forgot')}</button>}
        {!moving && <button type="button" className="text-button" onClick={() => setIsNew(!isNew)}>{t(isNew ? 'auth.toIn' : 'auth.toUp')}</button>}
      </form>
    </Sheet>
  );
}
