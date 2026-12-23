export const dayKey = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);

// The first moment of the day, week (from Monday) or month, and the first moment after it.
export const periodOf = (date, kind) => {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  if (kind === 'month') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  if (kind === 'week') {
    const monday = d - ((date.getDay() + 6) % 7);
    return [new Date(y, m, monday), new Date(y, m, monday + 7)];
  }
  return [new Date(y, m, d), new Date(y, m, d + 1)];
};
