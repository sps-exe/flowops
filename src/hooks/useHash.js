import { useSyncExternalStore } from 'react';

const listen = (change) => {
  window.addEventListener('hashchange', change);
  return () => window.removeEventListener('hashchange', change);
};

// The screen lives in the address, so the phone's back button works.
export default function useHash() {
  const hash = useSyncExternalStore(listen, () => window.location.hash);
  const [screen = '', id = ''] = hash.slice(1).split('/');
  return [screen, decodeURIComponent(id)];
}
