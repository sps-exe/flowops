import { useState } from 'react';

// The service most small Bluetooth receipt printers offer.
const SERVICE = '000018f0-0000-1000-8000-00805f9b34fb';
const WRITE = '00002af1-0000-1000-8000-00805f9b34fb';
const CHUNK = 100;

let printer = null;

async function connect() {
  if (printer?.service.device.gatt.connected) return printer;
  const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(SERVICE);
  printer = await service.getCharacteristic(WRITE);
  return printer;
}

export default function useBluetoothPrinter() {
  const [busy, setBusy] = useState(false);

  const print = async (bytes) => {
    setBusy(true);
    try {
      const target = await connect();
      for (let i = 0; i < bytes.length; i += CHUNK) await target.writeValue(bytes.slice(i, i + CHUNK));
    } finally {
      setBusy(false);
    }
  };
  return { available: Boolean(navigator.bluetooth), busy, print };
}
