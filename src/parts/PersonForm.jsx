import { useState } from 'react';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { newId, saveCustomer } from '../utils/shop.js';
import Field from './Field.jsx';

export function PersonForm({ person, onSaved, onCancel }) {
  const { act } = useShop();
  const { t, say } = useLanguage();
  const [id] = useState(() => person?.id || newId());
  const [name, setName] = useState(person?.name || '');
  const [phone, setPhone] = useState(person?.phone || '');

  const save = async (e) => {
    e.preventDefault();
    if (await act((shop) => saveCustomer(shop, { id, name, phone }))) {
      say(t('said.personSaved', { name: name.trim() }));
      onSaved(id);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={save}>
      <Field label={t('person.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
      <Field label={t('person.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" maxLength={20} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>{t('go.cancel')}</button>
        <button type="submit" className="btn">{t('person.save')}</button>
      </div>
    </form>
  );
}
