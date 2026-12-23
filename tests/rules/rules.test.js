import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, increment, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

// Needs the Firestore emulator: npm run test:rules
const apps = [];
const connect = (name, user) => {
  const app = initializeApp({ projectId: 'demo-oneflow', apiKey: 'test' }, name);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, user && { mockUserToken: { sub: user } });
  return db;
};
after(() => Promise.all(apps.map(deleteApp)));

const phoneA = connect('a', 'asha');
const phoneB = connect('b', 'asha');
const other = connect('c', 'vikram');
const nobody = connect('d');
const refused = (job) => assert.rejects(job, { code: 'permission-denied' });
const bill = { total: 90, items: [{ name: 'Sugar', qty: 2 }], payment: 'UPI', status: 'pending', createdAt: '2026-12-23T06:30:00.000Z' };

const sell = (db, id) => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'stores/asha/bills', id), bill, { merge: true });
  batch.set(doc(db, 'stores/asha/products/sugar'), { stock: increment(-2) }, { merge: true });
  return batch.commit();
};

test('only the owner can read or change a shop', async () => {
  await setDoc(doc(phoneA, 'stores/asha'), { business: { name: 'Asha Store' } });
  await setDoc(doc(phoneA, 'stores/asha/products/sugar'), { name: 'Sugar', stock: 10 });
  for (const db of [other, nobody]) {
    await refused(getDoc(doc(db, 'stores/asha')));
    await refused(getDoc(doc(db, 'stores/asha/products/sugar')));
    await refused(setDoc(doc(db, 'stores/asha/products/sugar'), { stock: 0 }));
    await refused(setDoc(doc(db, 'stores/asha/bills/x'), bill));
  }
});

const cancel = (db, id) => {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'stores/asha/bills', id));
  batch.set(doc(db, 'stores/asha/products/sugar'), { stock: increment(2) }, { merge: true });
  return batch.commit();
};

test('two phones add up, and a bill cancelled on both comes back once', async () => {
  await Promise.all([sell(phoneA, 'b1'), sell(phoneB, 'b2')]);
  const stock = async () => (await getDoc(doc(phoneA, 'stores/asha/products/sugar'))).data().stock;
  assert.equal(await stock(), 6);
  await cancel(phoneA, 'b2');
  await refused(cancel(phoneB, 'b2'));
  assert.equal(await stock(), 8);
});

test('a saved bill only changes from waiting to done', async () => {
  const ref = doc(phoneA, 'stores/asha/bills/b1');
  await updateDoc(ref, { status: 'done' });
  await updateDoc(doc(phoneB, 'stores/asha/bills/b1'), { status: 'done' });
  await refused(updateDoc(ref, { total: 1 }));
  await refused(setDoc(doc(phoneA, 'stores/asha/bills/bad'), { ...bill, items: [] }));
  await refused(setDoc(doc(phoneA, 'stores/asha/manualEntries/bad'), { amount: -5, createdAt: bill.createdAt }));
});
