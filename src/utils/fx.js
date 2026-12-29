import { useEffect, useRef, useState } from 'react';

export const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The tag bounces and a coin flies from it to the bill button. Only for the eyes, so nothing waits on it.
export function toBill(tag) {
  const to = document.querySelector('[data-make]');
  if (still() || !tag?.animate || !to) return;
  tag.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9) rotate(-2deg)' }, { transform: 'scale(1.06) rotate(1deg)' }, { transform: 'scale(1)' }], 320);
  const a = tag.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const coin = document.body.appendChild(Object.assign(document.createElement('i'), { className: 'fly' }));
  coin.style.left = `${a.left + a.width / 2}px`;
  coin.style.top = `${a.top + a.height / 2}px`;
  const dx = b.left + b.width / 2 - a.left - a.width / 2;
  const dy = b.top + b.height / 2 - a.top - a.height / 2;
  coin.animate([{ transform: 'none' }, { transform: `translate(${dx / 2}px, ${dy / 2 - 90}px) scale(1.2)` }, { transform: `translate(${dx}px, ${dy}px) scale(.4)` }], { duration: 550, easing: 'ease-in' })
    .finished.finally(() => coin.remove());
}

// A number that rolls up to its new value. `from` is where it starts the first time.
export function useRoll(value, from = value) {
  const [shown, setShown] = useState(from);
  const last = useRef(from);
  useEffect(() => {
    const start = last.current;
    if (start === value || still()) return undefined;
    let frame;
    const began = performance.now();
    const step = (now) => {
      const done = Math.min(1, Math.max(0, now - began) / 700);
      last.current = done < 1 ? Math.round(start + (value - start) * (1 - (1 - done) ** 3)) : value;
      setShown(last.current);
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return still() ? value : shown;
}
