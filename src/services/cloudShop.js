import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile,
} from 'firebase/auth';
import {
  arrayRemove, arrayUnion, clearIndexedDbPersistence, collection, doc, increment, initializeFirestore, onSnapshot, orderBy,
  persistentLocalCache, getDocFromCache, getDocFromServer, getDocsFromServer, persistentMultipleTabManager, query, terminate, where, writeBatch,
} from 'firebase/firestore';
import { applySteps, emptyShop, everythingAsSteps, LISTS, readBusiness, readList, ShopError } from '../utils/shop.js';
import { firebaseConfig } from './config.js';
import { store } from './store.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export const watchUser = (onUser) => onAuthStateChanged(auth, onUser);
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export async function signUp(email, password, name) {
  const made = await createUserWithEmailAndPassword(auth, email, password);
  // The account exists now, so a failure to add the name must not look like a failed sign-up.
  if (name) await updateProfile(made.user, { displayName: name }).catch(console.warn);
  return made;
}
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);

// Leaves nothing of this shop behind for the next person who uses the phone.
export async function leave(uid) {
  await signOut(auth);
  store.remove(`flowops_state_${uid}`);
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {});
}

const BATCH = 400;

// Not awaited by the screens: without internet the promise stays open while the
// change is already safe in the phone's own copy.
export function write(uid, steps) {
  const saves = [];
  for (let i = 0; i < steps.length; i += BATCH) {
    const batch = writeBatch(db);
    for (const { list, id, set, add = {}, push, pull, remove } of steps.slice(i, i + BATCH)) {
      if (list === 'business') {
        batch.set(doc(db, 'stores', uid), { business: set }, { merge: true });
        continue;
      }
      const ref = doc(db, 'stores', uid, list, id);
      if (remove) {
        batch.delete(ref);
        continue;
      }
      const data = { ...set };
      for (const [key, by] of Object.entries(add)) data[key] = increment(by);
      if (push) data.transactions = arrayUnion(push);
      if (pull) data.transactions = arrayRemove(pull);
      // Merge, so a sale is still saved when the other phone has just deleted the item.
      batch.set(ref, data, { merge: true });
    }
    saves.push(batch.commit());
  }
  return Promise.all(saves);
}

const within = (job, ms) => {
  let timer;
  const tooLong = new Promise((_, reject) => { timer = setTimeout(() => reject(new ShopError('err.internet')), ms); });
  return Promise.race([job, tooLong]).finally(() => clearTimeout(timer));
};

// Asks the server itself, so a database that was never set up is found out instead of waited for.
// A phone that already holds this shop may open it without asking.
export const probe = (uid, ms = 8000) => within(getDocFromServer(doc(db, 'stores', uid)), ms).catch(async (error) => {
  const cached = await getDocFromCache(doc(db, 'stores', uid)).catch(() => null);
  if (!cached?.exists()) throw error;
});

// Sends a shop that waited on this phone while the online copy was not ready.
export const sendWaiting = (uid, shop) => within(write(uid, everythingAsSteps(shop)), 60000);

// Everything online, however old. Screens only keep the last two months.
export async function readWholeShop(uid) {
  const lists = await Promise.all(LISTS.map((list) => getDocsFromServer(collection(db, 'stores', uid, list))));
  return Object.fromEntries(LISTS.map((list, i) => [list, readList(list, lists[i].docs.map((d) => ({ ...d.data(), id: d.id })))]));
}

// Fills a new account. Trying again after a refusal is safe, but another shop's account is left alone.
export async function moveShop(uid, shop) {
  const online = await readWholeShop(uid);
  const stranger = LISTS.some((list) => online[list].some((x) => !shop[list].some((y) => y.id === x.id)));
  if (stranger) throw new ShopError('err.otherShop');
  await within(write(uid, everythingAsSteps(shop)), 60000);
}

export function openCloudShop(uid, since, { onChange, onError }) {
  let shop = emptyShop();
  const waiting = new Set(['business', ...LISTS]);
  const unsent = new Set();
  const show = () => !waiting.size && onChange(shop, unsent.size > 0);

  const watch = (list, source, read) => onSnapshot(source, { includeMetadataChanges: true }, (snapshot) => {
    waiting.delete(list);
    unsent[snapshot.metadata.hasPendingWrites ? 'add' : 'delete'](list);
    shop = { ...shop, [list]: read(snapshot) };
    show();
  }, onError);

  const dated = ['bills', 'manualEntries'];
  const stops = [
    watch('business', doc(db, 'stores', uid), (snapshot) => readBusiness(snapshot.data()?.business)),
    ...LISTS.map((list) => {
      const all = collection(db, 'stores', uid, list);
      const source = dated.includes(list) ? query(all, where('createdAt', '>=', since), orderBy('createdAt', 'desc')) : all;
      return watch(list, source, (snapshot) => readList(list, snapshot.docs.map((d) => ({ ...d.data(), id: d.id }))));
    }),
  ];

  return {
    async run(makeSteps) {
      const steps = makeSteps(shop);
      if (!steps.length) return;
      // Applied here first, so a double tap already sees the bill that was just saved.
      shop = applySteps(shop, steps);
      show();
      write(uid, steps).catch(onError);
    },
    close: () => stops.forEach((stop) => stop()),
  };
}
