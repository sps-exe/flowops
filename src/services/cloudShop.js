import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import {
  arrayRemove, arrayUnion, clearIndexedDbPersistence, collection, doc, increment, initializeFirestore, onSnapshot, orderBy,
  persistentLocalCache, persistentMultipleTabManager, query, terminate, waitForPendingWrites, where, writeBatch,
} from 'firebase/firestore';
import { applySteps, emptyShop, everythingAsSteps, LISTS, readBusiness, readList } from '../utils/shop.js';
import { firebaseConfig } from './config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export const watchUser = (onUser) => onAuthStateChanged(auth, onUser);
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const signUp = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);

// Leaves nothing of this shop behind for the next person who uses the phone.
export async function leave(uid) {
  await signOut(auth);
  localStorage.removeItem(`flowops_state_${uid}`);
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {});
}

export const allSaved = () => waitForPendingWrites(db);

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

export const upload = (uid, shop) => write(uid, everythingAsSteps(shop));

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
