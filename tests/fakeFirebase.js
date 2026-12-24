// Loads the real cloudShop.js in Node with a pretend Firebase SDK that keeps a log of what was written.
import { registerHooks } from 'node:module';

export const fake = globalThis.fake = { docs: {}, writes: [], log: [], pending: Promise.resolve() };

const SDK = `
const fake = globalThis.fake;
const path = (...p) => p.filter((x) => typeof x === 'string').join('/');
export const initializeApp = () => ({}), getAuth = () => ({}), initializeFirestore = () => ({});
export const persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
export const onAuthStateChanged = () => {}, createUserWithEmailAndPassword = () => {}, sendPasswordResetEmail = () => {};
export const signInWithEmailAndPassword = () => {}, updateProfile = () => {};
export const signOut = async () => { fake.log.push('signOut'); };
export const terminate = async () => { fake.log.push('terminate'); };
export const clearIndexedDbPersistence = async () => { fake.log.push('clear'); };
export const waitForPendingWrites = () => fake.pending;
export const doc = (db, ...p) => path(...p), collection = doc;
export const query = (source) => source, where = () => null, orderBy = () => null, limit = () => null;
export const increment = (by) => ({ by }), arrayUnion = (x) => ({ union: x }), arrayRemove = (x) => ({ remove: x });
export const writeBatch = () => {
  const ops = [];
  return {
    set: (ref, data) => ops.push({ ref, data }),
    delete: (ref) => ops.push({ ref, gone: true }),
    commit: async () => { fake.writes.push(...ops); },
  };
};
const one = (ref) => ({ data: () => fake.docs[ref], exists: () => ref in fake.docs });
export const getDocFromServer = async (ref) => one(ref), getDocFromCache = getDocFromServer;
export const getDocsFromServer = async (ref) => ({
  docs: Object.entries(fake.docs).filter(([key]) => key.slice(0, key.lastIndexOf('/')) === ref).map(([key, data]) => ({ id: key.split('/').at(-1), data: () => data })),
});
export const onSnapshot = () => () => {};
`;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('firebase/')) return { url: 'fake:sdk', shortCircuit: true };
    if (specifier === './config.js') return { url: 'fake:config', shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'fake:sdk') return { format: 'module', source: SDK, shortCircuit: true };
    if (url === 'fake:config') return { format: 'module', source: 'export const firebaseConfig = {};', shortCircuit: true };
    return next(url, context);
  },
});
