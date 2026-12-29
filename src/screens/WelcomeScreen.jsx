import { ArrowRight, Store, Zap } from 'lucide-react';
import { useLanguage } from '../store/AppContext.jsx';
import { LanguagePick } from '../parts/ui.jsx';

export function Splash() {
  const { t } = useLanguage();
  return (
    <div className="phone-frame flex flex-col items-center justify-center" style={{ background: 'linear-gradient(180deg,#2B4F89,#1E3F78)' }}>
      <span className="awning awning-dark absolute top-0 left-0 !h-11" aria-hidden="true" />
      <div className="startup-logo-beat w-24 h-24 rounded-full border border-white/30 bg-white/10 flex items-center justify-center"><Zap size={38} className="text-white" /></div>
      <h1 className="mt-8 text-white text-5xl font-semibold tracking-tight">OneFlow</h1>
      <p className="mt-2 text-white/80 text-lg font-medium">{t('app.slogan')}</p>
      <div className="absolute bottom-20 w-[88px] h-2 rounded-full bg-white/20 overflow-hidden"><div className="startup-progress-fill h-full rounded-full bg-white/85" /></div>
      <p className="absolute bottom-11 text-white/70 text-sm font-medium">v {__VERSION__}</p>
    </div>
  );
}

// The first screen: pick a language, then one tap to sign up or sign in.
export default function WelcomeScreen({ onSignUp, onSignIn, onSample, onPhone }) {
  const { t } = useLanguage();
  return (
    <main className="phone-frame screen-enter">
      <div className="h-full overflow-y-auto scroll-hidden bg-navy flex flex-col">
        <span className="awning awning-dark" aria-hidden="true" />
        <div className="hero flex-1 flex flex-col items-center justify-center text-center px-6 py-6 text-white">
          <div className="hero-logo w-14 h-14 bg-white rounded-2xl flex items-center justify-center mb-3"><Zap size={28} className="text-navy" /></div>
          <p className="text-[34px] leading-none font-black tracking-tight">OneFlow</p>
          <h1 className="text-[44px] leading-tight font-black mt-3">{t('welcome.title')}</h1>
          <p className="text-blue-100 font-medium">{t('app.tagline')}</p>
        </div>
        <div className="welcome-sheet bg-surface-50 rounded-t-[30px] px-5 pt-5 space-y-3" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <p className="text-center text-[13px] font-black text-navy">{t('welcome.pick')}</p>
          <LanguagePick />
          <button type="button" className="btn min-h-[60px]" onClick={onSignUp}><Store size={20} />{t('welcome.new')}<ArrowRight size={20} /></button>
          <button type="button" className="btn btn-amber" onClick={onSignIn}>{t('welcome.in')}<ArrowRight size={20} /></button>
          <button type="button" className="btn btn-quiet" onClick={onSample}>👀 {t('welcome.sample')}</button>
          <div className="text-center"><button type="button" className="link" onClick={onPhone}>{t('welcome.phone')}</button></div>
        </div>
      </div>
    </main>
  );
}
