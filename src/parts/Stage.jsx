import { useLanguage } from '../store/AppContext.jsx';

// What a wide screen shows around the phone: the name, what to try and a way onto a real phone.
export default function Stage() {
  const { t } = useLanguage();
  return (
    <aside className="stage">
      <div>
        <p className="stage-name">OneFlow</p>
        <p className="stage-line">{t('stage.line')}</p>
        <p className="stage-sub">{t('stage.sub')}</p>
      </div>
      <span />
      <div className="stage-try">
        <p className="stage-line">{t('stage.try')}</p>
        <ol className="grid gap-3">
          {[['⚡', 'stage.rush'], ['🧾', 'stage.bill'], ['📘', 'stage.khata']].map(([icon, key]) => <li key={key}><b aria-hidden="true">{icon}</b>{t(key)}</li>)}
        </ol>
        <div className="stage-qr"><img src="/qr.svg" alt="QR code: flowops-pi.vercel.app" width="140" height="140" /><span>{t('stage.qr')}</span></div>
      </div>
    </aside>
  );
}
