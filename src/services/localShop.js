import { applySteps, readShop } from '../utils/shop.js';

// Shops kept only in this browser: one record per shop in IndexedDB.
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('oneflow', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('shops');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Reads, changes and saves in one transaction, so two open tabs cannot undo each other.
async function change(key, update) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('shops', 'readwrite');
    const store = tx.objectStore('shops');
    const read = store.get(key);
    let result;
    let problem;
    read.onsuccess = () => {
      try {
        result = update(read.result);
        if (result === undefined) store.delete(key);
        else if (result !== read.result) store.put(result, key);
      } catch (error) {
        problem = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onabort = () => { db.close(); reject(problem || tx.error); };
  });
}

export const readLocalShop = (key) => change(key, (saved) => saved);
// Other open tabs read the shop again, so none keeps showing what is gone.
const tell = (key) => {
  const channel = new BroadcastChannel(`oneflow-${key}`);
  channel.postMessage('changed');
  channel.close();
};
export const deleteLocalShop = (key) => change(key, () => undefined).then(() => tell(key));
export const replaceLocalShop = (key, shop) => change(key, () => shop).then(() => tell(key));

// Without storage the sample shop can still be tried. It then lives only as long as the page.
export function openShopInMemory(firstShop, onChange) {
  let shop = firstShop();
  onChange(shop);
  return {
    async run(makeSteps) {
      shop = applySteps(shop, makeSteps(shop));
      onChange(shop);
    },
    close: () => {},
  };
}

export function openLocalShop(key, firstShop, onChange) {
  const channel = new BroadcastChannel(`oneflow-${key}`);
  const load = async () => onChange(readShop(await change(key, (saved) => saved ?? firstShop())));
  channel.onmessage = load;
  return {
    ready: load(),
    async run(makeSteps) {
      const shop = await change(key, (saved) => {
        const steps = makeSteps(readShop(saved));
        return steps.length ? applySteps(saved, steps) : saved;
      });
      onChange(readShop(shop));
      channel.postMessage('changed');
    },
    close: () => channel.close(),
  };
}
