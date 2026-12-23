import { useEffect, useRef } from 'react';

// USB and Bluetooth scanners act like a keyboard that types a code very fast and then presses Enter.
export default function useBarcodeScanner(onScan) {
  const handler = useRef(onScan);
  useEffect(() => { handler.current = onScan; });

  useEffect(() => {
    let code = '';
    let last = 0;
    const onKeyDown = (e) => {
      if (/^(input|textarea|select)$/i.test(e.target.tagName)) return;
      if (e.timeStamp - last > 100) code = '';
      last = e.timeStamp;
      if (e.key === 'Enter') {
        if (code.length < 3) return;
        // Otherwise this Enter would also press the button that was tapped last.
        e.preventDefault();
        handler.current(code);
        code = '';
      } else if (e.key.length === 1) code += e.key;
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
