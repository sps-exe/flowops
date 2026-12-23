// Amounts are kept in rupees and added up in whole paise, so 0.1 + 0.2 never drifts.
export const paise = (rupees) => Math.round((Number(rupees) || 0) * 100);
export const sum = (amounts) => amounts.reduce((total, a) => total + paise(a), 0) / 100;
export const round = (value, places = 2) => Number(`${Math.round(`${Number(value) || 0}e${places}`)}e-${places}`) || 0;

export const rupees = (amount) => {
  const value = paise(amount) / 100;
  const text = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? '−' : ''}₹${text}`;
};

// Reads what a person typed. Returns null when it is not a usable number.
export const readNumber = (text, { max = 1e7, places = 2 } = {}) => {
  const clean = String(text ?? '').replace(/[₹,\s]/g, '');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(clean)) return null;
  const value = Number(clean);
  return value <= max && Math.abs(value - round(value, places)) < 1e-9 ? value : null;
};
