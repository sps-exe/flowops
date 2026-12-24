import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile,
} from 'firebase/auth';
import {
  arrayRemove, arrayUnion, clearIndexedDbPersistence, collection, doc, increment, initializeFirestore, limit, onSnapshot, orderBy,
  waitForPendingWrites, persistentLocalCache, getDocFromCache, getDocFromServer, getDocsFromServer, persistentMultipleTabManager, query, terminate, where, writeBatch,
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

const within = (job, ms, key = 'err.internet') => {
  let timer;
  const tooLong = new Promise((_, reject) => { timer = setTimeout(() => reject(new ShopError(key)), ms); });
  return Promise.race([job, tooLong]).finally(() => clearTimeout(timer));
};

// Other tabs must let go of the offline copy, or it cannot be cleared.
const tabs = new BroadcastChannel('oneflow-leave');
tabs.unref?.(); // Only Node has this: it must not keep the tests running.
tabs.onmessage = async () => {
  await terminate(db).catch(() => {});
  store.remove('oneflow_open');
  globalThis.location?.reload();
};

// Leaves nothing of this shop behind for the next person who uses the phone.
export async function leave(uid) {
  // Clearing the phone's copy would lose anything that has not reached the server.
  await within(waitForPendingWrites(db), 5000, 'set.signOutWait');
  tabs.postMessage('leave');
  await signOut(auth);
  store.remove(`flowops_state_${uid}`);
  await terminate(db);
  for (let i = 0; i < 10; i++) {
    try {
      await clearIndexedDbPersistence(db);
      return;
    } catch (error) {
      console.warn(error);
      await new Promise((resolve) => { setTimeout(resolve, 300); });
    }
  }
}

const BATCH = 400;

// Not awaited by the screens: without internet the promise stays open while the
// change is already safe in the phone's own copy.
export function write(uid, steps) {
  const saves = [];
  for (let i = 0; i < steps.length; i += BATCH) {
    const batch = writeBatch(db);
    for (const { list, id, set: given = {}, add = {}, push, pull, remove } of steps.slice(i, i + BATCH)) {
      // Firestore refuses `undefined`, which older phone shops can hold.
      const set = JSON.parse(JSON.stringify(given));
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

// Asks the server itself, so a database that was never set up is found out instead of waited for.
// A phone that already holds this shop may open it without asking.
export const probe = (uid, ms = 8000) => within(getDocFromServer(doc(db, 'stores', uid)), ms).catch(async (error) => {
  const cached = await getDocFromCache(doc(db, 'stores', uid)).catch(() => null);
  if (!cached?.exists()) throw error;
});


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
  await send(uid, shop, online);
}

// Register entries cannot be rewritten under the rules, so those already online are not sent again.
const send = (uid, shop, online) => {
  const there = new Set(online.manualEntries.map((e) => e.id));
  return within(write(uid, everythingAsSteps(shop).filter((s) => !(s.list === 'manualEntries' && there.has(s.id)))), 60000);
};

// Sends a shop that waited on this phone while the online copy was not ready.
export async function sendWaiting(uid, shop) {
  const online = await readWholeShop(uid);
  const profile = await within(getDocFromServer(doc(db, 'stores', uid)), 60000);
  // A shop that already has a name online keeps its own profile.
  await send(uid, readBusiness(profile.data()?.business).name ? { ...shop, business: {} } : shop, online);
}

export function openCloudShop(uid, since, { onChange, onError }) {
  let shop = emptyShop();
  const waiting = new Set(['business', 'lastNumber', ...LISTS]);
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
    // Bill numbers carry on even after a long break.
    watch('lastNumber', query(collection(db, 'stores', uid, 'bills'), orderBy('createdAt', 'desc'), limit(1)),
      (snapshot) => Number(snapshot.docs[0]?.data().number) || 0),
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
