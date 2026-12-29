import { rupees } from '../utils/money.js';

export default function Amt({ n, className = '' }) {
  const text = rupees(n);
  return <span className={`amt ${text.length > 10 ? 'amt-long' : ''} ${className}`}>{text}</span>;
}
