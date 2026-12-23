import { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import Jar from '../parts/Jar.jsx';
import Shelf from '../parts/Shelf.jsx';
import Sheet, { Ask } from '../parts/Sheet.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { readNumber } from '../utils/money.js';
import { addStock, inStock, isLoose, isLow, newId, saveItem, saveSupplier, ShopError } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

const UNITS = ['piece', 'packet', 'kg', 'litre', 'bottle', 'bag', 'box'];

const read = (value, unit, problem) => {
  const amount = readNumber(value, { places: unit === undefined ? 2 : isLoose(unit) ? 3 : 0 });
  if (amount === null) throw new ShopError(problem);
  return amount;
};

function ItemForm({ item, onDone }) {
  const { shop, act } = useShop();
  const { t } = useLanguage();
  const [id] = useState(() => item?.id || newId());
  const [supplierId] = useState(newId);
  const [first] = useState({
    name: item?.name || '', unit: item?.unit || 'piece', price: String(item?.price ?? ''), stock: String(item ? inStock(item) : ''),
    costPrice: String(item?.costPrice ?? ''), minStock: String(item?.minStock ?? 5), barcode: item?.barcode || '',
    supplier: item?.supplierId || '', supplierName: '', supplierPhone: '',
  });
  const [form, setForm] = useState(first);
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const units = UNITS.includes(form.unit) ? UNITS : [form.unit, ...UNITS];

  // A new item sends everything, a known item only what was changed here.
  const edited = (key) => !item || form[key] !== first[key];

  const save = async (e) => {
    e.preventDefault();
    const { name, unit, barcode, supplier, supplierName, supplierPhone } = form;
    const saved = await act((latest) => [
      ...(supplier === 'new' ? saveSupplier(latest, { id: supplierId, name: supplierName, phone: supplierPhone }) : []),
      ...saveItem(latest, {
        id,
        ...(edited('name') && { name: name.trim() }),
        ...(edited('unit') && { unit }),
        ...(edited('barcode') && { barcode: barcode.trim() }),
        ...(edited('price') && { price: read(form.price, undefined, 'err.price') }),
        ...(edited('stock') && { stock: read(form.stock || '0', unit, 'err.qty') }),
        ...(edited('costPrice') && { costPrice: form.costPrice.trim() ? read(form.costPrice, undefined, 'err.price') || null : null }),
        ...(edited('minStock') && { minStock: read(form.minStock || '0', unit, 'err.qty') }),
        ...(edited('supplier') && { supplierId: supplier === 'new' ? supplierId : supplier }),
      }),
    ]);
    if (saved) onDone(name.trim());
  };

  return (
    <form className="grid gap-4" onSubmit={save}>
      <Field label={t('item.name')} {...bind('name')} maxLength={60} autoFocus />
      <div className="grid grid-cols-2 gap-3 items-end">
        <label className="field">
          <span>{t('item.unit')}</span>
          <span className="field-box"><select {...bind('unit')}>{units.map((u) => <option key={u} value={u}>{t.unit(u)}</option>)}</select></span>
        </label>
        <Field label={t('item.price')} prefix="₹" {...bind('price')} {...number} />
      </div>
      <Field label={t('item.count')} {...bind('stock')} {...number} />
      <details open={Boolean(item)}>
        <summary>{t('item.more')}</summary>
        <div className="grid gap-4 mt-4">
          <Field label={t('item.cost')} prefix="₹" {...bind('costPrice')} {...number} />
          <Field label={t('item.remind')} {...bind('minStock')} {...number} />
          <Field
            label={t('item.barcode')} {...bind('barcode')} maxLength={40}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          />
          <label className="field">
            <span>{t('item.supplier')}</span>
            <span className="field-box">
              <select {...bind('supplier')}>
                <option value="">{t('stock.noSupplier')}</option>
                {shop.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                <option value="new">{t('item.newSupplier')}</option>
              </select>
            </span>
          </label>
          {form.supplier === 'new' && (
            <>
              <Field label={t('person.name')} {...bind('supplierName')} maxLength={60} />
              <Field label={t('item.supplierPhone')} {...bind('supplierPhone')} type="tel" maxLength={20} />
            </>
          )}
        </div>
      </details>
      <button type="submit" className="button">{t('item.save')}</button>
    </form>
  );
}

function ItemSheet({ item, onClose }) {
  const { act } = useShop();
  const { t, say } = useLanguage();
  const [view, setView] = useState('add');
  const [once] = useState(newId);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const unit = t.unit(item.unit);

  const add = async (e) => {
    e.preventDefault();
    const saved = await act((shop) => addStock(shop, {
      id: item.id, once, qty: read(qty, item.unit, 'err.qty'), cost: cost.trim() ? read(cost, undefined, 'err.price') : 0,
    }));
    if (!saved) return;
    say(t('stock.added', item));
    onClose();
  };
  const remove = async () => {
    if (!await act(() => [{ list: 'products', id: item.id, remove: true }])) return;
    say(t('stock.removed', item));
    onClose();
  };

  if (view === 'ask') return <Ask question={t('stock.removeAsk', item)} onYes={remove} onClose={() => setView('edit')} />;
  return (
    <Sheet title={item.name} onClose={onClose}>
      {view === 'edit' ? (
        <>
          <ItemForm item={item} onDone={() => { say(t('set.saved')); onClose(); }} />
          <button type="button" className="text-button mt-3" onClick={() => setView('ask')}>{t('stock.remove')}</button>
        </>
      ) : (
        <form className="grid gap-4" onSubmit={add}>
          <div className="item-now"><Jar item={item} /><p>{t('jar.left', { n: t.qty(inStock(item), item.unit) })}</p></div>
          <Field label={t('stock.came')} {...number} value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
          <Field label={t('stock.paidEach', { unit })} prefix="₹" {...number} value={cost} onChange={(e) => setCost(e.target.value)} />
          <button type="submit" className="button">{t('stock.add')}</button>
          <button type="button" className="text-button" onClick={() => setView('edit')}>{t('stock.change')}</button>
        </form>
      )}
    </Sheet>
  );
}

function ToBuy({ items }) {
  const { shop } = useShop();
  const { t } = useLanguage();
  const known = (p) => shop.suppliers.some((s) => s.id === p.supplierId);
  const groups = [
    ...shop.suppliers.map((s) => [s, items.filter((p) => p.supplierId === s.id)]),
    [null, items.filter((p) => !known(p))],
  ].filter(([, list]) => list.length);
  const left = (p) => t('jar.left', { n: t.qty(inStock(p), p.unit) });

  return (
    <section className="slip">
      <h2>{t('stock.buy')}</h2>
      {!items.length && <p>{t('stock.buyNone')}</p>}
      <div className="slip-groups">
        {groups.map(([supplier, list]) => (
            <div key={supplier?.id || 'none'} className="slip-group">
              <h3>{supplier?.name || t('stock.noSupplier')}</h3>
              <ul>{list.map((p) => <li key={p.id}><span>{p.name}</span><span>{left(p)}</span></li>)}</ul>
              <button
                type="button" className="button button-quiet"
                onClick={() => openWhatsApp([t('stock.orderText', { shop: shop.business.name }), ...list.map((p) => `• ${p.name}`)].join('\n'), supplier?.phone)}
              >
                <MessageCircle />{t('stock.order')}
              </button>
            </div>
        ))}
      </div>
    </section>
  );
}

export default function StockScreen({ id }) {
  const { shop } = useShop();
  const { t, say } = useLanguage();
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const items = useMemo(() => [...shop.products].sort((a, b) => isLow(b) - isLow(a) || a.name.localeCompare(b.name)), [shop.products]);
  const shown = items.filter((p) => p.name.toLowerCase().includes(words) || p.barcode === search.trim());
  const item = shop.products.find((p) => p.id === id);
  const close = () => { window.location.hash = 'stock'; };

  return (
    <div className="stock">
      {items.length > 0 && <ToBuy items={items.filter(isLow)} />}
      <section>
        <div className="tools">
          <label className="search">
            <Search aria-hidden="true" />
            <span className="sr-only">{t('sell.find')}</span>
            <input type="search" placeholder={t('sell.find')} value={search} onChange={(e) => setSearch(e.target.value)} maxLength={60} />
          </label>
          <a className="button" href="#stock/new">{t('stock.new')}</a>
        </div>
        {items.length ? (
          <>
            <p className="hint">{shown.length ? t('stock.hint') : t('sell.none', { q: search })}</p>
            <Shelf items={shown} onPick={(p) => { window.location.hash = `stock/${encodeURIComponent(p.id)}`; }} />
          </>
        ) : (
          <div className="shelf shelf-empty"><h2>{t('sell.empty')}</h2><a className="button" href="#stock/new">{t('stock.new')}</a></div>
        )}
      </section>
      {id === 'new' && (
        <Sheet title={t('stock.new')} onClose={close}>
          <ItemForm onDone={(name) => { say(t('stock.added', { name })); close(); }} />
        </Sheet>
      )}
      {item && <ItemSheet key={item.id} item={item} onClose={close} />}
    </div>
  );
}
