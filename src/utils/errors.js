import { rupees } from './money.js';
import { ShopError } from './shop.js';

const KNOWN = {
  QuotaExceededError: 'err.full',
  SecurityError: 'err.blocked',
  InvalidStateError: 'err.blocked',
  UnknownError: 'err.blocked',
  'permission-denied': 'err.denied',
  unavailable: 'err.internet',
  'resource-exhausted': 'err.quota',
  'auth/invalid-credential': 'err.login',
  'auth/wrong-password': 'err.login',
  'auth/user-not-found': 'err.login',
  'auth/invalid-email': 'err.email',
  'auth/missing-email': 'err.email',
  'auth/email-already-in-use': 'err.emailUsed',
  'auth/weak-password': 'err.weak',
  'auth/network-request-failed': 'err.internet',
  'auth/too-many-requests': 'err.tries',
  'auth/operation-not-allowed': 'err.setup',
  'auth/configuration-not-found': 'err.setup',
  'auth/unauthorized-domain': 'err.setup',
  'auth/invalid-api-key': 'err.setup',
  'auth/admin-restricted-operation': 'err.setup',
  'auth/user-disabled': 'err.disabled',
  'not-found': 'err.noDatabase',
  'failed-precondition': 'err.noDatabase',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'err.setup',
};

// Turns any failure into a line of text that names the real cause.
export const explain = (error, t) => {
  if (error instanceof ShopError) {
    const { due, unit, left, ...values } = error.values || {};
    return t(error.message, { ...values, ...(unit && { left: t.qty(left, unit) }), ...(due != null && { due: rupees(due) }) });
  }
  const code = error?.code && typeof error.code === 'string' ? error.code : error?.name;
  return t(KNOWN[code] || 'err.unknown', { code: code || String(error) });
};
