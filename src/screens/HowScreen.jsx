import { useState } from 'react';
import { ArrowRight, Wifi, WifiOff } from 'lucide-react';
import Jar from '../parts/Jar.jsx';
import { sampleShop } from '../data/sampleShop.js';
import { useLanguage, useShop } from '../store/AppContext.jsx';
import { explain } from '../utils/errors.js';
import { rupees } from '../utils/money.js';
import { applySteps, inStock, sell, takePayment } from '../utils/shop.js';
import { replay, sale, sellOnPhone, setInternet, soldOn, twoPhones } from '../utils/story.js';

const BISCUIT = 'Glucose biscuit';
const CODE = 'https://github.com/sps-exe/flowops';
const find = (shop, name) => shop.products.find((p) => p.name === name);

// One line for one real step, in the words of the shop.
function stepText(step, shop, t) {
  const { list, id, set, add = {} } = step;
  if (list === 'bills') return t('how.stepBill', { n: set.number, amount: rupees(set.total) });
  if (list === 'products') {
    const item = shop.products.find((p) => p.id === id);
    return t('how.stepStock', { name: item.name, qty: t.qty(-add.stock, item.unit) });
  }
  const person = shop.customers.find((c) => c.id === id);
  return t('how.stepKhata', { name: person.name, amount: rupees(add.due) });
}

const Slips = ({ steps, shop }) => {
  const { t } = useLanguage();
  return <ol className="slips">{steps.map((step, i) => <li key={`${step.list}${step.id}${i}`}>{stepText(step, shop, t)}</li>)}</ol>;
};

const Change = ({ label, from, to }) => (
  <p className="change"><span>{label}</span><b>{from}</b><ArrowRight aria-label="→" /><b>{to}</b></p>
);

function OneSale({ billId }) {
  const { shop } = useShop();
  const { t } = useLanguage();
  const [mine] = useState(() => replay(shop, billId));
  const [done, setDone] = useState(Boolean(mine));
  const [example] = useState(() => {
    const before = sampleShop();
    const steps = sell(before, sale(before, 'Sugar', 2, 'Khata', 'c0'));
    return { before, steps, after: applySteps(before, steps) };
  });
  const { before, steps, after } = mine || example;
  const bill = after.bills.find((b) => b.id === steps[0].id);
  const items = bill.items.filter((i) => i.id).map((i) => [before, after].map((s) => s.products.find((p) => p.id === i.id)));
  const people = bill.payment === 'Khata' ? [before, after].map((s) => s.customers.find((c) => c.id === bill.customerId)) : null;
  const totals = [before, after].map((s) => soldOn(s, bill.createdAt));

  return (
    <section className="sheet-paper how-part">
      <h2>{t('how.saleTitle')}</h2>
      <p>{t(mine ? 'how.saleMine' : 'how.saleText')}</p>
      {!done ? (
        <div className="how-start">
          <Jar item={find(before, 'Sugar')} />
          <button type="button" className="button" onClick={() => setDone(true)}>{t('how.saleGo')}</button>
        </div>
      ) : (
        <div className="how-two" role="status">
          <div>
            <h3>{t('how.steps')}</h3>
            <Slips steps={steps} shop={before} />
            <p className="note">{t('how.stepsNote')}</p>
          </div>
          <div>
            <h3>{t('how.changed')}</h3>
            {items.map(([a, b]) => <Change key={a.id} label={a.name} from={t.qty(inStock(a), a.unit)} to={t.qty(inStock(b), b.unit)} />)}
            {people && <Change label={t('how.owes', people[0])} from={rupees(people[0].due)} to={rupees(people[1].due)} />}
            <Change label={t('how.soldDay')} from={rupees(totals[0].sales)} to={rupees(totals[1].sales)} />
            <Change label={t('how.box')} from={rupees(totals[0].cash)} to={rupees(totals[1].cash)} />
            <p className="note">{t(bill.payment === 'Cash' ? 'how.boxCash' : 'how.boxSame')}</p>
          </div>
        </div>
      )}
    </section>
  );
}

function NoInternet() {
  const { t } = useLanguage();
  const [state, setState] = useState(() => twoPhones(sampleShop()));
  const { online, phones, connected, sent, start, naive } = state;
  const count = (shop) => inStock(find(shop, BISCUIT));
  const waiting = phones[0].waiting.length + phones[1].waiting.length;
  const total = sent && sent[0] + sent[1];

  return (
    <section className="sheet-paper how-part">
      <h2>{t('how.netTitle')}</h2>
      <p>{t('how.netText')}</p>
      <button type="button" className={connected ? 'button button-red' : 'button'} onClick={() => setState(setInternet(state, !connected, BISCUIT))}>
        {connected ? <WifiOff /> : <Wifi />}{t(connected ? 'how.netCut' : 'how.netBack')}
      </button>
      <div className={connected ? 'phones' : 'phones phones-cut'}>
        {phones.map((phone, n) => (
          <div key={n} className="phone">
            <h3>{t('how.phone', { n: n + 1 })}</h3>
            <Jar item={find(phone.shop, BISCUIT)} />
            <button type="button" className="button button-small" disabled={!count(phone.shop)} onClick={() => setState(sellOnPhone(state, n, BISCUIT))}>{t('how.sellOne')}</button>
            <p className="phone-waiting">{phone.waiting.length ? t('how.waiting', { n: phone.waiting.length }) : t(connected ? 'how.sentAll' : 'how.nothing')}</p>
            <ol className="slips">{phone.waiting.slice(-3).map((steps) => <li key={steps[0].id}>{steps.map((s) => stepText(s, phone.shop, t)).join('. ')}</li>)}</ol>
          </div>
        ))}
        <div className="cloud">
          <h3>{t('how.online')}</h3>
          <Jar item={find(online, BISCUIT)} />
          <p>{t(connected ? 'how.onlineSame' : 'how.onlineOld')}</p>
        </div>
      </div>
      <div role="status">
        {!connected && <p className="how-say">{t(waiting ? 'how.sayWaiting' : 'how.sayCut')}</p>}
        {total > 0 && (
          <div className="how-two">
            <p className="how-good"><b>{t('how.withSteps')}</b>{t('how.withStepsText', { start, a: sent[0], b: sent[1], end: count(online) })}</p>
            {naive !== count(online)
              ? <p className="how-bad"><b>{t('how.withTotals')}</b>{t('how.withTotalsText', { naive, lost: naive - count(online) })}</p>
              : <p className="how-say">{t('how.tryBoth')}</p>}
          </div>
        )}
      </div>
      <p className="note">{t('how.netNote')}</p>
    </section>
  );
}

// Each test runs the real rule and says what the first version of this app did without it.
const TESTS = {
  twice: (shop) => {
    const cash = sale(shop, 'Tea 250 g', 1);
    const once = applySteps(shop, sell(shop, cash));
    const twice = applySteps(once, sell(once, cash));
    return { bills: twice.bills.length - shop.bills.length, left: inStock(find(twice, 'Tea 250 g')), from: inStock(find(shop, 'Tea 250 g')), wrong: rupees(2 * find(shop, 'Tea 250 g').price), right: rupees(find(shop, 'Tea 250 g').price) };
  },
  tooMuch: (shop) => {
    const c = shop.customers[0];
    try {
      takePayment(shop, { id: 'x', customerId: c.id, amount: 5000, method: 'Cash', at: new Date().toISOString() });
    } catch (error) {
      return { error, name: c.name, due: rupees(c.due) };
    }
    return {};
  },
  payment: (shop) => {
    const [before, after] = [shop, applySteps(shop, takePayment(shop, { id: 'x', customerId: 'c0', amount: 200, method: 'Cash', at: new Date().toISOString() }))].map((s) => soldOn(s, new Date()));
    return { sales: rupees(after.sales), cash: rupees(after.cash), oldCash: rupees(before.cash), wrong: rupees(before.sales + 200) };
  },
  oversell: (shop) => {
    const left = inStock(find(shop, 'Cold drink 1 L'));
    try {
      sell(shop, sale(shop, 'Cold drink 1 L', left + 4));
    } catch (error) {
      return { error, left, asked: left + 4 };
    }
    return {};
  },
};

function BreakIt() {
  const { t } = useLanguage();
  const [results, setResults] = useState({});
  return (
    <section className="sheet-paper how-part">
      <h2>{t('how.breakTitle')}</h2>
      <p>{t('how.breakText')}</p>
      <ul className="breaks">
        {Object.entries(TESTS).map(([key, run]) => {
          const result = results[key];
          const values = result && { ...result, message: result.error ? explain(result.error, t) : '' };
          return (
            <li key={key}>
              <div className="break-ask">
                <h3>{t(`how.${key}`)}</h3>
                <button type="button" className="button button-small" onClick={() => setResults({ ...results, [key]: run(sampleShop()) })}>{t('how.try')}</button>
              </div>
              <div role="status">
                {values && (
                  <div className="how-two">
                    <p className="how-good"><b>{t('how.now')}</b>{t(`how.${key}Now`, values)}</p>
                    <p className="how-bad"><b>{t('how.first')}</b>{t(`how.${key}First`, values)}</p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function HowScreen({ id }) {
  const { t } = useLanguage();
  return (
    <div className="how">
      <header className="how-top">
        <h2>{t('how.title')}</h2>
        <p>{t('how.why')}</p>
        <p>{t('how.what')}</p>
        <a className="button button-quiet" href="#sell">{t('how.toShop')}</a>
      </header>
      <OneSale key={id} billId={id} />
      <NoInternet />
      <BreakIt />
      <section className="sheet-paper how-part">
        <h2>{t('how.built')}</h2>
        <p>{t('how.builtText')}</p>
        <a className="button button-quiet" href={CODE} target="_blank" rel="noopener noreferrer">{t('how.code')}</a>
      </section>
    </div>
  );
}
