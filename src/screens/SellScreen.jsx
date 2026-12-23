import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import Shelf from '../parts/Shelf.jsx';
import Sheet from '../parts/Sheet.jsx';
import Field, { number } from '../parts/Field.jsx';
import { OpenBill, SavedBill } from '../parts/BillPad.jsx';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import useBarcodeScanner from '../hooks/useBarcodeScanner.js';
import { buzz } from '../utils/haptics.js';
import { readNumber, round, rupees } from '../utils/money.js';
import { addStock, inStock, isLoose, ShopError, soldCounts } from '../utils/shop.js';

function OtherItem({ onAdd, onClose }) {
  const { t, sayError } = useLanguage();
  const [price, setPrice] = useState('');
  const [name, setName] = useState('');
  const save = (e) => {
    e.preventDefault();
    const amount = readNumber(price);
    if (!amount) sayError(new ShopError('err.price'));
    else onAdd({ name: name.trim() || t('sell.otherDefault'), price: amount, qty: 1 });
  };
  return (
    <Sheet title={t('sell.otherTitle')} onClose={onClose}>
      <form className="grid gap-4" onSubmit={save}>
        <Field label={t('sell.price')} prefix="₹" value={price} onChange={(e) => setPrice(e.target.value)} {...number} autoFocus />
        <Field label={t('sell.otherName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <button type="submit" className="button">{t('sell.add')}</button>
      </form>
    </Sheet>
  );
}

// Loose goods are sold by weight or by "20 rupees of sugar".
function LooseAmount({ item, onAdd, onClose }) {
  const { t, sayError } = useLanguage();
  const [worth, setWorth] = useState('');
  const save = (e) => {
    e.preventDefault();
    const amount = readNumber(worth);
    const qty = amount ? round(amount / item.price, 3) : 0;
    if (!qty) sayError(new ShopError('err.amount'));
    else onAdd(qty, amount);
  };
  return (
    <Sheet title={t('sell.howMuch', { name: item.name })} onClose={onClose}>
      <div className="grid grid-cols-3 gap-3">
        {[0.1, 0.25, 0.5, 1, 2, 5].map((qty) => (
          <button key={qty} type="button" className="button button-tall" onClick={() => onAdd(qty)}>
            {t.qty(qty, item.unit)}
            <small>{rupees(round(item.price * qty))}</small>
          </button>
        ))}
      </div>
      <form className="grid gap-3 mt-5" onSubmit={save}>
        <Field label={t('sell.worth')} prefix="₹" value={worth} onChange={(e) => setWorth(e.target.value)} {...number} />
        <button type="submit" className="button button-quiet">{t('sell.add')}</button>
      </form>
    </Sheet>
  );
}

export default function SellScreen() {
  const { shop, act, draft, putLine, setQty, draftTotal, taken } = useShop();
  const { t, say } = useLanguage();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const [savedId, setSavedId] = useState(null);

  // Best sellers stand in front. The order only changes after a bill is saved.
  const order = useMemo(() => {
    const sold = soldCounts(shop);
    return [...shop.products].sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0) || a.name.localeCompare(b.name));
  }, [shop]);
  const words = search.trim().toLowerCase();
  const items = words ? order.filter((p) => p.name.toLowerCase().includes(words) || p.barcode === search.trim()) : order;

  const put = (item, qty, total) => {
    const inBill = taken[item.id] || 0;
    if (inBill + qty > inStock(item)) {
      setOpen({ kind: 'more', item, qty, total, short: round(inBill + qty - item.stock, 3) });
      return;
    }
    buzz();
    putLine({ id: item.id, name: item.name, unit: item.unit, price: item.price, qty, total });
    setSearch('');
    setOpen((now) => (now?.kind === 'bill' ? now : null));
  };

  const pick = (item) => {
    setSavedId(null);
    if (isLoose(item.unit)) setOpen({ kind: 'loose', item });
    else put(item, 1);
  };

  const scan = (code) => {
    const item = shop.products.find((p) => p.barcode === code);
    if (item) pick(item);
    else say(t('sell.noBarcode', { code }));
  };
  useBarcodeScanner(scan);

  const byLine = (line) => shop.products.find((p) => p.id === line.id);
  const changeAmount = (line) => setOpen({ kind: 'loose', item: byLine(line) || line, line });

  const confirming = useRef(false);
  const confirmMore = async () => {
    if (confirming.current) return;
    confirming.current = true;
    const { item, line, newQty, qty, total, short } = open;
    const counted = await act((latest) => addStock(latest, { id: item.id, qty: short }));
    confirming.current = false;
    if (!counted) return;
    if (line) setQty(line.key, newQty, total);
    else putLine({ id: item.id, name: item.name, unit: item.unit, price: item.price, qty, total });
    setSearch('');
    setOpen(null);
  };

  const pad = savedId
    ? <SavedBill key={savedId} id={savedId} fresh onClose={() => { setSavedId(null); setOpen(null); }} />
    : <OpenBill onSaved={setSavedId} onMore={(line) => (byLine(line) ? put(byLine(line), 1) : null)} onAmount={changeAmount} />;

  const count = draft.lines.length;

  return (
    <div className="sell">
      <section aria-label={t('nav.stock')}>
        <div className="tools">
          <label className="search">
            <Search aria-hidden="true" />
            <span className="sr-only">{t('sell.find')}</span>
            <input
              type="search" placeholder={t('sell.find')} value={search} maxLength={60}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !words) return;
                const exact = shop.products.find((p) => p.barcode === search.trim());
                if (exact || items.length === 1) pick(exact || items[0]);
                else if (/^\d{6,}$/.test(words)) { scan(search.trim()); setSearch(''); }
              }}
            />
          </label>
          <button type="button" className="button" onClick={() => { setSavedId(null); setOpen({ kind: 'other' }); }}>₹ {t('sell.other')}</button>
        </div>
        {shop.products.length === 0 ? (
          <div className="shelf shelf-empty">
            <h2>{t('sell.empty')}</h2>
            <p>{t('sell.emptyHelp')}</p>
            <a className="button" href="#stock/new">{t('stock.new')}</a>
          </div>
        ) : (
          <>
            <p className="hint">{items.length ? t('sell.hint') : t('sell.none', { q: search })}</p>
            <Shelf items={items} taken={taken} onPick={pick} />
          </>
        )}
      </section>

      <aside className="pad">{pad}</aside>

      {count > 0 && (
        <button type="button" className="pad-strip" onClick={() => setOpen({ kind: 'bill' })}>
          <span>{count === 1 ? t('bill.item') : t('bill.items', { n: count })}<b>{rupees(draftTotal)}</b></span>
          <span className="button">{t('bill.see')}</span>
        </button>
      )}

      {open?.kind === 'bill' && <Sheet plain title={t('bill.title')} onClose={() => { setSavedId(null); setOpen(null); }}>{pad}</Sheet>}
      {open?.kind === 'other' && <OtherItem onClose={() => setOpen(null)} onAdd={(line) => { putLine(line); setOpen(null); }} />}
      {open?.kind === 'loose' && (
        <LooseAmount
          item={open.item}
          onClose={() => setOpen(null)}
          onAdd={(qty, total) => {
            if (!open.line) put(open.item, qty, total);
            else if (qty > inStock(open.item)) setOpen({ kind: 'more', item: open.item, line: open.line, newQty: qty, total, short: round(qty - open.item.stock, 3) });
            else { setQty(open.line.key, qty, total); setOpen(null); }
          }}
        />
      )}
      {open?.kind === 'more' && (
        <Sheet title={t('sell.last', { name: open.item.name, left: t.qty(inStock(open.item), open.item.unit) })} onClose={() => setOpen(null)}>
          <p className="mb-4">{t('sell.lastHelp')}</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="button button-quiet" onClick={() => setOpen(null)}>{t('go.cancel')}</button>
            <button type="button" className="button" onClick={confirmMore}>{t('sell.haveMore')}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
