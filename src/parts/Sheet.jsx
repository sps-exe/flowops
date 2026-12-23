import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../store/AppContext.jsx';

export default function Sheet({ title, onClose, children, plain }) {
  const ref = useRef(null);
  const { t } = useLanguage();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={plain ? 'sheet sheet-plain' : 'sheet'}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="sheet-inside">
        <div className="sheet-top">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t('go.close')}><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Ask({ question, onYes, onClose }) {
  const { t } = useLanguage();
  return (
    <Sheet title={question} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="button button-quiet" onClick={onClose}>{t('go.cancel')}</button>
        <button type="button" className="button button-red" onClick={onYes}>{t('go.yes')}</button>
      </div>
    </Sheet>
  );
}
