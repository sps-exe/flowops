import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import useBack from '../hooks/useBack.js';
import { useLanguage } from '../store/AppContext.jsx';

// The second tap of a double tap would land on whatever is behind a sheet that just closed.
const skipSecondTap = (x, y) => {
  const skip = (e) => {
    if (Math.hypot(e.clientX - x, e.clientY - y) > 30) return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('click', skip, true);
  setTimeout(() => window.removeEventListener('click', skip, true), 400);
};

export default function Sheet({ title, onClose, children, plain }) {
  const ref = useRef(null);
  const { t } = useLanguage();
  const lastTap = useRef([0, 0]);
  useBack(onClose);
  // A layout effect, because the browser only gives the focus back while the sheet is still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const tap = lastTap;
    dialog.showModal();
    return () => {
      dialog.close();
      skipSecondTap(...tap.current);
      setTimeout(() => { if (document.activeElement === document.body) document.querySelector('.main')?.focus({ preventScroll: true }); });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={plain ? 'sheet sheet-plain' : 'sheet'}
      aria-label={title}
      onClickCapture={(e) => { lastTap.current = [e.clientX, e.clientY]; }}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="sheet-inside">
        <div className="sheet-top">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('go.close')}><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Ask({ question, onYes, onClose, children }) {
  const { t } = useLanguage();
  return (
    <Sheet title={question} onClose={onClose}>
      {children}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-quiet" onClick={onClose}>{t('go.cancel')}</button>
        <button type="button" className="btn btn-red" onClick={onYes}>{t('go.yes')}</button>
      </div>
    </Sheet>
  );
}
