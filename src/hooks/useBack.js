import { useEffect, useRef } from 'react';

// The phone's Back button closes what is on top (a sheet, sign up, a setup step) instead of leaving the app.
const stack = [];
let skip = false;
let hash = '';
const push = () => { hash = window.location.hash; window.history.pushState({ oneflowBack: true }, ''); };

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (skip) {
      skip = false;
      if (stack.length) push();
      return;
    }
    // A change of screen also fires this. Only a real Back keeps the same address.
    const top = stack.at(-1);
    if (!top || window.location.hash !== hash) return;
    push();
    top.current();
  });
}

export default function useBack(back) {
  const latest = useRef(back);
  useEffect(() => { latest.current = back; });
  useEffect(() => {
    stack.push(latest);
    if (window.history.state?.oneflowBack) hash = window.location.hash;
    else push();
    return () => {
      stack.splice(stack.indexOf(latest), 1);
      setTimeout(() => {
        if (stack.length || !window.history.state?.oneflowBack) return;
        skip = true;
        window.history.back();
      });
    };
  }, []);
}
