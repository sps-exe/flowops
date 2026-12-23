import Jar from './Jar.jsx';
import { useLanguage } from '../store/AppContext.jsx';
import { rupees } from '../utils/money.js';
import { inStock, isLoose, isLow } from '../utils/shop.js';

export default function Shelf({ items, taken = {}, onPick, inert }) {
  const { t } = useLanguage();
  return (
    <ul className="shelf" inert={inert}>
      {items.map((item) => {
        const n = taken[item.id] || 0;
        const left = Math.max(0, inStock(item) - n);
        return (
          <li key={item.id}>
            <button type="button" className="shelf-item" onClick={() => onPick?.(item)}>
              <span className="shelf-space">
                <Jar item={item} taken={n} />
                {n > 0 && <span key={n} className="shelf-count" aria-hidden="true">{isLoose(item.unit) ? t.qty(n, item.unit) : n}</span>}
              </span>
              <span className="shelf-name">{item.name}</span>
              <span className="shelf-price">{rupees(item.price)}<small> / {t.unit(item.unit)}</small></span>
              <span className="sr-only">
                {`. ${t('jar.left', { n: t.qty(left, item.unit) })}`}
                {isLow({ ...item, stock: left }) && `, ${t('jar.low')}`}
                {n > 0 && `, ${t('jar.inBill', { n: t.qty(n, item.unit) })}`}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
