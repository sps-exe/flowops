// A pretend Firebase for the browser tests: accounts and shops live in this browser's localStorage.
// localStorage.mockDb = 'missing' plays a project whose database was never set up.
import { applySteps, emptyShop, everythingAsSteps, readShop, ShopError } from '../../src/utils/shop.js';

const read = (key, fallback) => JSON.parse(localStorage.getItem(key)) ?? fallback;
const write_ = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const fail = (code) => Promise.reject(Object.assign(new Error(code), { code }));
const users = () => read('mockUsers', {});
let tell = () => {};
const enter = (user) => { write_('mockUser', user); tell(user); return Promise.resolve({ user }); };

export const watchUser = (onUser) => { tell = onUser; setTimeout(() => onUser(read('mockUser', null))); return () => {}; };
export const signUp = (email, password, name) => {
  if (users()[email]) return fail('auth/email-already-in-use');
  if (password.length < 6) return fail('auth/weak-password');
  const user = { uid: `u${Object.keys(users()).length + 1}`, email, displayName: name };
  write_('mockUsers', { ...users(), [email]: { password, user } });
  return enter(user);
};
export const signIn = (email, password) => (users()[email]?.password === password ? enter(users()[email].user) : fail('auth/invalid-credential'));
export const resetPassword = () => Promise.resolve();
export const leave = async () => localStorage.removeItem('mockUser');

const ready = () => (localStorage.getItem('mockDb') === 'missing' ? fail('not-found') : Promise.resolve());
const load = (uid) => read(`mockShop_${uid}`, emptyShop());
export const write = async (uid, steps) => { await ready(); write_(`mockShop_${uid}`, applySteps(load(uid), steps)); };
export const probe = () => ready();
export const sendWaiting = (uid, shop) => write(uid, everythingAsSteps(shop));
export const readWholeShop = async (uid) => load(uid);
export const moveShop = async (uid, shop) => {
  if (load(uid).products.length) throw new ShopError('err.otherShop');
  await write(uid, everythingAsSteps(shop));
};
export function openCloudShop(uid, since, { onChange }) {
  setTimeout(() => onChange(readShop(load(uid)), false));
  return {
    async run(makeSteps) {
      const steps = makeSteps(readShop(load(uid)));
      await write(uid, steps);
      onChange(readShop(load(uid)), false);
    },
    close: () => {},
  };
}
