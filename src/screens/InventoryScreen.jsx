import { useState } from 'react';
import { Download, MessageCircle, Pencil, Plus, Search, Truck } from 'lucide-react';
import Field, { number } from '../parts/Field.jsx';
import Sheet, { Ask } from '../parts/Sheet.jsx';
import { when } from '../parts/SavedBill.jsx';
import { Head } from '../parts/ui.jsx';
import useBarcodeScanner from '../hooks/useBarcodeScanner.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { download, itemsFromCSV, itemsToCSV } from '../utils/csvUtils.js';
import { dayKey } from '../utils/dates.js';
import { readNumber, rupees } from '../utils/money.js';
import { addStock, inStock, isLow, newId, salesByItem, saveItem, saveSupplier, ShopError, stockFilters } from '../utils/shop.js';
import { openWhatsApp } from '../utils/whatsapp.js';

const UNITS = ['piece', 'packet', 'kg', 'litre', 'bottle', 'bag', 'box'];
const FILTERS = [['all', 'stock.all'], ['low', 'stock.low'], ['fast', 'stock.fast'], ['slow', 'stock.slow']];

function SupplierSelect({ value, onChange }) {
  const { shop } = useShop();
  const { t } = useLanguage();
  return (
    <label className="field">
      <span>{t('item.supplier')}</span>
      <span className="field-box">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('stock.noSupplier')}</option>
          {shop.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </span>
    </label>
  );
}

function ItemForm({ item, barcode, onClose }) {
  const { shop, act } = useShop();
  const { t, say, sayError } = useLanguage();
  const [id] = useState(() => item?.id || newId());
  const [form, setForm] = useState(() => ({
    name: item?.name || '', category: item?.category || '', unit: item?.unit || 'piece', price: String(item?.price ?? ''), costPrice: String(item?.costPrice ?? ''),
    stock: String(item?.stock ?? ''), minStock: String(item?.minStock ?? 5), barcode: item?.barcode || barcode || '', supplierId: item?.supplierId || '',
  }));
  const [asking, setAsking] = useState(false);
  const set = (key) => (e) => setForm((old) => ({ ...old, [key]: e.target ? e.target.value : e }));
  const categories = [...new Set(shop.products.map((p) => p.category).filter(Boolean))];

  const save = async (e) => {
    e.preventDefault();
    const read = (value, places) => (String(value).trim() === '' ? 0 : readNumber(value, { places }));
    const values = { price: read(form.price), costPrice: read(form.costPrice), stock: read(form.stock, 3), minStock: read(form.minStock, 3) };
    if (values.price === null || values.costPrice === null) return sayError(new ShopError('err.price'));
    if (values.stock === null || values.minStock === null) return sayError(new ShopError('err.qty'));
    const all = { ...form, ...values, costPrice: values.costPrice || null, name: form.name.trim() };
    // Only what was changed, so a sale on the other phone is not undone.
    const given = item
      ? Object.fromEntries(Object.entries(all).filter(([key]) => {
        const before = key === 'costPrice' ? String(item.costPrice ?? '') : String(item[key] ?? (key === 'minStock' ? 5 : ''));
        return String(form[key]) !== before;
      }))
      : all;
    if (await act((latest) => saveItem(latest, { ...given, id }))) {
      say(t('set.saved'));
      onClose();
    }
    return null;
  };
  const remove = async () => {
    if (await act(() => [{ list: 'products', id, remove: true }])) {
      say(t('stock.removed', { name: item.name }));
      onClose();
    }
  };

  return (
    <Sheet title={item ? t('stock.edit', { name: item.name }) : t('stock.new')} onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        <Field label={t('item.name')} value={form.name} onChange={set('name')} maxLength={60} autoFocus={!item} />
        <Field label={t('item.category')} value={form.category} onChange={set('category')} maxLength={30} list="categories" />
        <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <p className="text-[12px] font-bold text-slate-500 -mb-2">{t('item.unit')}</p>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...UNITS, form.unit])].map((unit) => <button key={unit} type="button" className="chip" aria-pressed={form.unit === unit} onClick={() => set('unit')(unit)}>{t.unit(unit)}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3 items-end">
          <Field label={t('item.price')} value={form.price} onChange={set('price')} {...number} />
          <Field label={t('item.count')} value={form.stock} onChange={set('stock')} {...number} />
          <Field label={t('item.cost')} value={form.costPrice} onChange={set('costPrice')} {...number} />
          <Field label={t('item.remind')} value={form.minStock} onChange={set('minStock')} {...number} />
        </div>
        <Field label={t('item.barcode')} value={form.barcode} onChange={set('barcode')} maxLength={40} />
        <SupplierSelect value={form.supplierId} onChange={set('supplierId')} />
        <button type="submit" className="btn min-h-[56px]">{t('item.save')}</button>
        {item && <button type="button" className="link !text-rose-dark" onClick={() => setAsking(true)}>{t('stock.remove')}</button>}
      </form>
      {asking && <Ask question={t('stock.removeAsk', { name: item.name })} onYes={remove} onClose={() => setAsking(false)} />}
    </Sheet>
  );
}

function AddStock({ item, onClose }) {
  const { act } = useShop();
  const { t, language, say, sayError } = useLanguage();
  const [once] = useState(newId);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [supplierId, setSupplierId] = useState(item.supplierId);
  const save = async (e) => {
    e.preventDefault();
    const n = readNumber(qty, { places: 3 });
    const paid = cost.trim() ? readNumber(cost) : 0;
    if (!n) return sayError(new ShopError('err.qty'));
    if (paid === null) return sayError(new ShopError('err.price'));
    if (await act((latest) => addStock(latest, { id: item.id, qty: n, cost: paid, once, supplierId }))) {
      say(t('stock.added', { name: item.name }));
      onClose();
    }
    return null;
  };
  return (
    <Sheet title={`${t('stock.add')}: ${item.name}`} onClose={onClose}>
      <form className="grid gap-3" onSubmit={save}>
        <Field label={t('stock.came')} value={qty} onChange={(e) => setQty(e.target.value)} {...number} autoFocus />
        <Field label={t('stock.paidEach', { unit: t.unit(item.unit) })} prefix="₹" value={cost} onChange={(e) => setCost(e.target.value)} {...number} />
        <SupplierSelect value={supplierId} onChange={setSupplierId} />
        <p className="text-[13px] font-semibold text-slate-500">{t('stock.date', { date: when(new Date(), language, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
        <button type="submit" className="btn min-h-[56px]">{t('stock.put')}</button>
      </form>
    </Sheet>
  );
}

function SupplierForm({ supplier, onDone }) {
  const { act } = useShop();
  const { t, say } = useLanguage();
  const [id] = useState(() => supplier?.id || newId());
  const [asking, setAsking] = useState(false);
  const [form, setForm] = useState({ name: supplier?.name || '', phone: supplier?.phone || '', items: supplier?.items || '', location: supplier?.location || '' });
  const save = async (e) => {
    e.preventDefault();
    if (await act((latest) => saveSupplier(latest, { id, ...form }))) {
      say(t('said.supplierSaved', { name: form.name.trim() }), true);
      onDone();
    }
  };
  return (
    <form className="grid gap-3" onSubmit={save}>
      {[['name', 'sup.name', 60], ['phone', 'sup.phone', 20], ['items', 'sup.items', 100], ['location', 'sup.location', 60]].map(([key, label, max]) => (
        <Field key={key} label={t(label)} value={form[key]} type={key === 'phone' ? 'tel' : 'text'} maxLength={max} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ))}
      <button type="submit" className="btn">{t('go.save')}</button>
      {supplier && <button type="button" className="link !text-rose-dark" onClick={() => setAsking(true)}>{t('sup.delete')}</button>}
      {asking && <Ask question={t('sup.deleteAsk', { name: supplier.name })} onClose={() => setAsking(false)} onYes={async () => { if (await act(() => [{ list: 'suppliers', id, remove: true }])) { say(t('said.supplierDeleted', { name: supplier.name }), true); onDone(); } }} />}
    </form>
  );
}

// Suppliers, what to buy from each, and the Excel list.
function More({ onClose }) {
  const { shop, act } = useShop();
  const { t, say } = useLanguage();
  const [editing, setEditing] = useState(null);
  const low = shop.products.filter(isLow);
  const groups = [...shop.suppliers, { id: '', name: t('stock.noSupplier') }]
    .map((s) => ({ ...s, items: low.filter((p) => (shop.suppliers.some((x) => x.id === p.supplierId) ? p.supplierId : '') === s.id) }))
    .filter((g) => g.items.length);

  const bringIn = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    const source = await file.text();
    const result = {};
    const saved = await act((latest) => {
      const { steps, ...counts } = itemsFromCSV(latest, source);
      Object.assign(result, counts);
      return steps;
    });
    if (saved) say([t('stock.itemsDone', { ...result, n: result.saved }), result.barcodes && t('stock.barcodes', { n: result.barcodes })].filter(Boolean).join(' '), true);
  };

  return (
    <Sheet title={t('stock.suppliers')} onClose={onClose}>
      {editing ? <SupplierForm supplier={editing.supplier} onDone={() => setEditing(null)} /> : (
        <>
          <p className="label">{t('stock.buyList')}</p>
          {!groups.length && <p className="text-slate-500">{t('stock.buyNone')}</p>}
          {groups.map((g) => (
            <div key={g.id} className="card">
              <b className="text-navy">{g.name}</b>
              <p className="text-slate-600 text-[13px] mb-2">{g.items.map((p) => `${p.name} (${t.qty(inStock(p), p.unit)})`).join(', ')}</p>
              <button type="button" className="btn btn-green" onClick={() => openWhatsApp(`${t('stock.orderText', { shop: shop.business.name })}\n${g.items.map((p) => `• ${p.name}`).join('\n')}`, g.phone)}><MessageCircle size={18} />{t('stock.reorder')}</button>
            </div>
          ))}
          {shop.suppliers.map((s) => (
            <button key={s.id} type="button" className="card !py-3 text-left" onClick={() => setEditing({ supplier: s })}>
              <b className="block text-navy">{s.name} ✏️</b>
              <span className="text-slate-500 text-[13px]">{[s.phone, s.items, s.location].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
          <button type="button" className="btn btn-quiet" onClick={() => setEditing({})}><Plus size={18} />{t('stock.newSupplier')}</button>
          <p className="label mt-2">{t('stock.excel')}</p>
          <p className="text-slate-500 text-[13px] -mt-2">{t('stock.excelNote')}</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-quiet" onClick={() => { download(`oneflow-items-${dayKey()}.csv`, itemsToCSV(shop.products)); say(t('said.download'), true); }}>{t('stock.itemsOut')}</button>
            <label className="btn btn-quiet cursor-pointer">{t('stock.itemsIn')}<input type="file" accept=".csv,text/csv" className="sr-only" onChange={bringIn} /></label>
          </div>
        </>
      )}
    </Sheet>
  );
}

export default function InventoryScreen() {
  const { shop } = useShop();
  const { t, language, say } = useLanguage();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);

  // A scanned barcode opens that item, or a new one with the code filled in.
  useBarcodeScanner((code) => {
    const item = shop.products.find((p) => p.barcode === code);
    setOpen(item ? { kind: 'stock', item } : { kind: 'item', barcode: code });
  });

  const stats = salesByItem(shop);
  const categories = [...new Set(shop.products.map((p) => p.category).filter(Boolean))].sort();
  const words = search.trim().toLowerCase();
  const items = shop.products
    .filter((p) => stockFilters[filter](p, stats) && (!category || p.category === category) && (!words || p.name.toLowerCase().includes(words) || p.barcode === words))
    .sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name));
  const tiles = [
    [shop.products.length, 'stock.total', 'bg-surface-50 text-navy', 'all'],
    [shop.products.filter(isLow).length, 'stock.low', 'bg-amber/10 text-amber-dark', 'low'],
    [shop.products.filter((p) => inStock(p) === 0).length, 'stock.out', 'bg-rose/10 text-rose-dark', 'low'],
  ];

  return (
    <div className="screen screen-enter">
      <Head
        title={`📦 ${t('stock.title')}`}
        // With items, Suppliers sits in the filter row and the list gets the space.
        extra={!shop.products.length && <button type="button" className="btn btn-quiet mt-3 !min-h-[44px] !text-[14px]" onClick={() => setOpen({ kind: 'more' })}><Truck size={18} />{t('stock.suppliers')}</button>}
      >
        <button type="button" className="icon-btn" aria-label={t('stock.itemsOut')} onClick={() => { download(`oneflow-items-${dayKey()}.csv`, itemsToCSV(shop.products)); say(t('said.download')); }}><Download size={20} /></button>
        <button type="button" className="icon-btn !bg-navy !text-white" aria-label={t('stock.new')} onClick={() => setOpen({ kind: 'item' })}><Plus size={22} /></button>
      </Head>
      <div className="body">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map(([n, label, tone, to]) => (
            <button key={label} type="button" className={`rounded-[20px] border border-surface-200 py-2.5 px-1 ${tone}`} onClick={() => setFilter(to)}>
              <b className="block text-[24px] font-black">{n}</b><span className="text-[12px] font-bold leading-tight">{t(label)}</span>
            </button>
          ))}
        </div>
        {!shop.products.length ? (
          <div className="card">
            <p className="label mb-2">{t('stock.steps')}</p>
            {[1, 2, 3].map((n) => <p key={n} className="flex items-center gap-3 py-1.5 text-navy font-bold"><span className="w-8 h-8 shrink-0 rounded-full bg-amber/20 flex items-center justify-center">{n}</span>{t(`stock.step${n}`)}</p>)}
            <button type="button" className="btn mt-3 min-h-[56px]" onClick={() => setOpen({ kind: 'item' })}><Plus size={20} />{t('stock.first')}</button>
          </div>
        ) : (
          <>
            <div className="field-box !bg-white"><Search size={18} className="text-slate-500" /><input type="search" aria-label={t('stock.search')} placeholder={t('stock.search')} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <div className="flex gap-2 overflow-x-auto scroll-hidden">
              <button type="button" className="chip flex items-center gap-1.5 !text-navy" onClick={() => setOpen({ kind: 'more' })}><Truck size={16} />{t('stock.suppliers')}</button>
              {FILTERS.map(([id, label]) => <button key={id} type="button" className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{t(label)}</button>)}
            </div>
            {categories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto scroll-hidden">
                {['', ...categories].map((c) => <button key={c} type="button" className="chip !text-[12px]" aria-pressed={category === c} onClick={() => setCategory(c)}>{c ? t.category(c) : t('stock.anyCategory')}</button>)}
              </div>
            )}
            {!items.length && <p className="text-center text-slate-500 py-6">{t('stock.noMatch')}</p>}
            {items.map((p) => {
              const sold = stats[p.id];
              const critical = inStock(p) <= 2;
              const tone = critical ? 'rose' : isLow(p) ? 'amber' : 'emerald';
              return (
                <article key={p.id} className="card" aria-label={p.name}>
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-navy font-black text-[16px] leading-tight">{p.name}</h2>
                      <p className="text-slate-500 text-[12px] font-medium">{[t.category(p.category), rupees(p.price), sold?.last ? t('stock.lastSold', { when: when(sold.last, language) }) : t('stock.neverSold')].filter(Boolean).join(' • ')}</p>
                    </div>
                    <p className="shrink-0 text-right text-slate-500 text-[12px] font-bold uppercase">{t('stock.soldToday')}<b className="block text-navy text-[20px]">{sold?.today || 0}</b></p>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <p className="text-[20px] font-black text-navy">{t('stock.remaining', { left: t.qty(inStock(p), p.unit) })}</p>
                    {(critical || isLow(p)) && <span className={`rounded-full px-2 py-0.5 text-[12px] font-black ${critical ? 'bg-rose/15 text-rose-dark' : 'bg-amber/15 text-amber-dark'}`}>{t(critical ? 'stock.critical' : 'stock.lowBadge')}</span>}
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-100 overflow-hidden my-2"><div className={`h-full ${tone === 'rose' ? 'bg-rose' : tone === 'amber' ? 'bg-amber' : 'bg-emerald'}`} style={{ width: `${Math.min(100, (inStock(p) / (Math.max(p.minStock, 1) * 3)) * 100)}%` }} /></div>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-quiet !w-auto" aria-label={t('stock.edit', { name: p.name })} onClick={() => setOpen({ kind: 'item', item: p })}><Pencil size={18} /></button>
                    <button type="button" className="btn" onClick={() => setOpen({ kind: 'stock', item: p })}><Plus size={18} />{t('stock.add')}</button>
                  </div>
                </article>
              );
            })}
          </>
        )}
      </div>
      {open?.kind === 'item' && <ItemForm item={open.item} barcode={open.barcode} onClose={close} />}
      {open?.kind === 'stock' && <AddStock item={open.item} onClose={close} />}
      {open?.kind === 'more' && <More onClose={close} />}
    </div>
  );
}
