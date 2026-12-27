import { useEffect, useState } from 'react';
import type { ReceiptData } from '../types.ts';
import { formatIDR } from './format.ts';

export const APP_LOGO_PATH = '/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png';

// Minimal local Web Bluetooth types so tsc passes without extra @types packages
interface BTCharacteristic {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface BTService {
  getCharacteristics: () => Promise<BTCharacteristic[]>;
}

interface BTServer {
  connected: boolean;
  connect: () => Promise<BTServer>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BTService[]>;
  getPrimaryService: (uuid: string) => Promise<BTService>;
}

interface BTDevice {
  id: string;
  name?: string;
  gatt?: BTServer;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

interface BTNavigator {
  bluetooth?: {
    requestDevice: (options: {
      filters?: Array<{ services?: string[]; namePrefix?: string }>;
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<BTDevice>;
    getDevices?: () => Promise<BTDevice[]>;
  };
}

// Common BLE GATT service UUIDs used by 58mm/80mm thermal printers (Xprinter, Eppos, RPP, Goojprt, etc.)
const THERMAL_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae00-0000-1000-8000-00805f9b34fb',
  '0000af00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

const LAST_PRINTER_KEY = 'ruang_enter_last_bt_printer_name';

export interface BluetoothPrinterState {
  supported: boolean;
  connected: boolean;
  connecting: boolean;
  printing: boolean;
  deviceName: string | null;
  lastKnownName: string | null;
  error: string | null;
}

function getBluetooth(): BTNavigator['bluetooth'] | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as BTNavigator).bluetooth;
}

function readLastName(): string | null {
  try {
    return localStorage.getItem(LAST_PRINTER_KEY);
  } catch {
    return null;
  }
}

function saveLastName(name: string | null) {
  try {
    if (name) localStorage.setItem(LAST_PRINTER_KEY, name);
    else localStorage.removeItem(LAST_PRINTER_KEY);
  } catch {
    // ignore storage errors
  }
}

let activeDevice: BTDevice | null = null;
let activeCharacteristic: BTCharacteristic | null = null;
let handleDisconnectRef: (() => void) | null = null;

let state: BluetoothPrinterState = {
  supported: Boolean(getBluetooth()),
  connected: false,
  connecting: false,
  printing: false,
  deviceName: null,
  lastKnownName: readLastName(),
  error: null,
};

const listeners = new Set<(s: BluetoothPrinterState) => void>();

function emit(patch: Partial<BluetoothPrinterState>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn(state);
}

async function resolveWritableCharacteristic(server: BTServer): Promise<BTCharacteristic> {
  // First try known thermal printer service UUIDs directly
  for (const uuid of THERMAL_SERVICE_UUIDS) {
    try {
      const svc = await server.getPrimaryService(uuid);
      const chars = await svc.getCharacteristics();
      const writable = chars.find(
        (c) => c.properties.writeWithoutResponse || c.properties.write
      );
      if (writable) return writable;
    } catch {
      // try next service UUID
    }
  }
  // Fallback: enumerate all available primary services
  try {
    const services = await server.getPrimaryServices();
    for (const svc of services) {
      try {
        const chars = await svc.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties.writeWithoutResponse || c.properties.write
        );
        if (writable) return writable;
      } catch {
        // continue scanning
      }
    }
  } catch {
    // ignore and throw friendly error below
  }
  throw new Error(
    'Karakteristik tulis printer tidak ditemukan. Pastikan perangkat adalah printer thermal BLE (ESC/POS).'
  );
}

function detachDeviceListeners() {
  if (activeDevice && handleDisconnectRef) {
    activeDevice.removeEventListener('gattserverdisconnected', handleDisconnectRef);
  }
  handleDisconnectRef = null;
}

async function attachAndConnect(device: BTDevice): Promise<string> {
  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth ini tidak mendukung koneksi GATT.');
  }
  detachDeviceListeners();
  activeDevice = device;

  const onDisconnect = () => {
    activeCharacteristic = null;
    emit({ connected: false, connecting: false });
  };
  handleDisconnectRef = onDisconnect;
  device.addEventListener('gattserverdisconnected', onDisconnect);

  const server = await device.gatt.connect();
  const char = await resolveWritableCharacteristic(server);
  activeCharacteristic = char;

  const name = device.name?.trim() || 'Printer Bluetooth';
  saveLastName(name);
  emit({
    connected: true,
    connecting: false,
    deviceName: name,
    lastKnownName: name,
    error: null,
  });
  return name;
}

export async function connectBluetoothPrinter(): Promise<string> {
  const bt = getBluetooth();
  if (!bt) {
    const msg =
      'Browser ini belum mendukung Web Bluetooth. Gunakan Google Chrome / Edge pada Android atau Desktop.';
    emit({ supported: false, error: msg });
    throw new Error(msg);
  }
  emit({ connecting: true, error: null });
  try {
    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_SERVICE_UUIDS,
    });
    return await attachAndConnect(device);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const isCancel =
      raw.toLowerCase().includes('cancelled') ||
      raw.toLowerCase().includes('canceled') ||
      (err instanceof Error && err.name === 'NotFoundError');
    const msg = isCancel ? 'Pemilihan printer Bluetooth dibatalkan.' : raw;
    emit({ connecting: false, error: isCancel ? null : msg });
    throw new Error(msg);
  }
}

export async function tryReconnectActiveBluetoothPrinter(): Promise<boolean> {
  if (activeDevice?.gatt?.connected && activeCharacteristic) {
    emit({ connected: true });
    return true;
  }
  const bt = getBluetooth();
  if (!bt?.getDevices) return false;
  try {
    const devices = await bt.getDevices();
    if (!devices || devices.length === 0) return false;
    const savedName = readLastName();
    const preferred =
      devices.find((d) => savedName && d.name === savedName) || devices[0];
    if (!preferred?.gatt) return false;
    await attachAndConnect(preferred);
    return true;
  } catch {
    return false;
  }
}

export function disconnectBluetoothPrinter() {
  try {
    detachDeviceListeners();
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // ignore disconnect errors
  }
  activeDevice = null;
  activeCharacteristic = null;
  emit({ connected: false, connecting: false, deviceName: null, error: null });
}

export function useBluetoothPrinter(): BluetoothPrinterState {
  const [snap, setSnap] = useState<BluetoothPrinterState>(state);

  useEffect(() => {
    setSnap(state);
    listeners.add(setSnap);
    return () => {
      listeners.delete(setSnap);
    };
  }, []);

  return snap;
}

// ---------- Monochrome Thermal Logo Processing ----------

let cachedLogoDataUrl: string | null = null;
let cachedLogoPromise: Promise<string | null> | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

/**
 * Converts the dark-background Ruang Enter logo into a crisp high-contrast
 * black-on-white PNG data URL suitable for thermal paper (browser print, PDF, ESC/POS).
 */
export async function getThermalLogoDataUrl(src: string = APP_LOGO_PATH): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (cachedLogoPromise) return cachedLogoPromise;

  cachedLogoPromise = (async () => {
    try {
      const img = await loadImage(src);
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = img.naturalWidth || img.width;
      rawCanvas.height = img.naturalHeight || img.height;
      const rCtx = rawCanvas.getContext('2d');
      if (!rCtx) return null;

      rCtx.drawImage(img, 0, 0);
      const imgData = rCtx.getImageData(0, 0, rawCanvas.width, rawCanvas.height);
      const d = imgData.data;

      // Detect bounding box of non-black logo content so margins stay tight
      let minX = rawCanvas.width;
      let minY = rawCanvas.height;
      let maxX = 0;
      let maxY = 0;
      let found = false;

      for (let y = 0; y < rawCanvas.height; y++) {
        for (let x = 0; x < rawCanvas.width; x++) {
          const i = (y * rawCanvas.width + x) * 4;
          const a = d[i + 3];
          const maxCh = Math.max(d[i], d[i + 1], d[i + 2]);
          if (a > 24 && maxCh > 26) {
            found = true;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      const cropX = found ? Math.max(0, minX - 6) : 0;
      const cropY = found ? Math.max(0, minY - 6) : 0;
      const cropW = found ? Math.min(rawCanvas.width - cropX, maxX - minX + 12) : rawCanvas.width;
      const cropH = found ? Math.min(rawCanvas.height - cropY, maxY - minY + 12) : rawCanvas.height;

      const outCanvas = document.createElement('canvas');
      const targetMaxW = 480;
      const scale = Math.min(1, targetMaxW / cropW);
      outCanvas.width = Math.max(1, Math.round(cropW * scale));
      outCanvas.height = Math.max(1, Math.round(cropH * scale));
      const oCtx = outCanvas.getContext('2d');
      if (!oCtx) return null;

      oCtx.fillStyle = '#FFFFFF';
      oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      oCtx.drawImage(rawCanvas, cropX, cropY, cropW, cropH, 0, 0, outCanvas.width, outCanvas.height);

      const outData = oCtx.getImageData(0, 0, outCanvas.width, outCanvas.height);
      const od = outData.data;

      // Key out dark background to white; map bright logo pixels to crisp dark ink
      for (let i = 0; i < od.length; i += 4) {
        const r = od[i];
        const g = od[i + 1];
        const b = od[i + 2];
        const maxCh = Math.max(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (maxCh < 28) {
          od[i] = 255;
          od[i + 1] = 255;
          od[i + 2] = 255;
          od[i + 3] = 255;
        } else {
          // Invert intensity into sharp dark monochrome ink for thermal printing
          const strength = Math.min(1, (Math.max(maxCh, lum) - 20) / 145);
          const ink = Math.round(255 * (1 - Math.pow(strength, 0.78)));
          od[i] = ink;
          od[i + 1] = ink;
          od[i + 2] = ink;
          od[i + 3] = 255;
        }
      }

      oCtx.putImageData(outData, 0, 0);
      cachedLogoDataUrl = outCanvas.toDataURL('image/png');
      return cachedLogoDataUrl;
    } catch {
      return null;
    }
  })();

  const result = await cachedLogoPromise;
  if (!result) cachedLogoPromise = null;
  return result;
}

/**
 * Rasterizes the monochrome logo to ESC/POS `GS v 0` bitmap command bytes.
 */
async function buildLogoEscPosBytes(maxWidthDots: number): Promise<number[]> {
  try {
    const logoUrl = await getThermalLogoDataUrl();
    if (!logoUrl) return [];
    const img = await loadImage(logoUrl);

    // Width must be a multiple of 8 for ESC/POS raster bit image
    const rawW = Math.min(maxWidthDots, img.naturalWidth || maxWidthDots);
    const width = Math.max(8, Math.floor(rawW / 8) * 8);
    const aspect = (img.naturalHeight || 1) / (img.naturalWidth || 1);
    const height = Math.max(1, Math.min(180, Math.round(width * aspect)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;

    const bytesPerRow = width / 8;
    const xL = bytesPerRow & 0xff;
    const xH = (bytesPerRow >> 8) & 0xff;
    const yL = height & 0xff;
    const yH = (height >> 8) & 0xff;

    // GS v 0 m xL xH yL yH d1...dk
    const bytes: number[] = [0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    for (let y = 0; y < height; y++) {
      for (let bx = 0; bx < bytesPerRow; bx++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = bx * 8 + bit;
          const idx = (y * width + x) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum < 185) {
            byte |= 1 << (7 - bit);
          }
        }
        bytes.push(byte);
      }
    }
    bytes.push(0x0a); // newline after logo
    return bytes;
  } catch {
    return [];
  }
}

// ---------- ESC/POS Formatting Helpers ----------

function sanitizeAscii(str: string): string {
  return str
    .replace(/×/g, 'x')
    .replace(/–|—/g, '-')
    .replace(/•|·/g, '-')
    .replace(/[^\x20-\x7E]/g, '');
}

function padTwoCol(left: string, right: string, width: number): string {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  if (l.length + r.length + 1 <= width) {
    return l + ' '.repeat(width - l.length - r.length) + r;
  }
  const avail = Math.max(1, width - r.length - 1);
  return l.slice(0, avail) + ' ' + r;
}

function wrapText(text: string, width: number): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= width) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
    while (current.length > width) {
      lines.push(current.slice(0, width));
      current = current.slice(width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function buildReceiptEscPosBytes(receipt: ReceiptData): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const is58 = receipt.paperWidth === '58mm';
  const chars = is58 ? 32 : 48;
  const doubleDivider = '='.repeat(chars);
  const divider = '-'.repeat(chars);
  const out: number[] = [];

  const pushBytes = (arr: number[]) => {
    for (const b of arr) out.push(b);
  };
  const pushLine = (text = '') => {
    const encoded = encoder.encode(sanitizeAscii(text) + '\n');
    for (const b of encoded) out.push(b);
  };

  const totalQty = receipt.items.reduce((s, it) => s + it.qty, 0);

  // Initialize printer
  pushBytes([0x1b, 0x40]);

  // Center align + Logo bitmap
  pushBytes([0x1b, 0x61, 0x01]);
  const logoBytes = await buildLogoEscPosBytes(is58 ? 216 : 304);
  if (logoBytes.length > 0) {
    pushBytes(logoBytes);
  }

  // Supermarket Header (uppercase bold)
  pushBytes([0x1b, 0x45, 0x01]);
  pushLine(receipt.businessName.toUpperCase());
  pushBytes([0x1b, 0x45, 0x00]);
  pushLine(receipt.unitName.toUpperCase());
  if (receipt.address) {
    for (const line of wrapText(receipt.address, chars)) pushLine(line);
  }
  if (receipt.phone) pushLine(`Telp: ${receipt.phone}`);

  // Metadata
  pushBytes([0x1b, 0x61, 0x00]);
  pushLine(doubleDivider);
  pushLine(padTwoCol('No. Struk', receipt.receiptNumber, chars));
  pushLine(padTwoCol('Tanggal', receipt.date, chars));
  pushLine(padTwoCol('Kasir/Unit', receipt.unitName.toUpperCase(), chars));
  if (receipt.customerName) {
    pushLine(padTwoCol('Pelanggan', receipt.customerName, chars));
  }
  pushLine(divider);
  pushLine(padTwoCol('BARANG / QTY x HARGA', 'JUMLAH', chars));

  // Items
  for (const item of receipt.items) {
    for (const l of wrapText(item.name.toUpperCase(), chars)) pushLine(l);
    pushLine(
      padTwoCol(
        ` ${item.qty} x ${Math.round(item.price).toLocaleString('id-ID')}`,
        Math.round(item.total).toLocaleString('id-ID'),
        chars
      )
    );
  }
  pushLine(divider);

  // Totals
  pushLine(padTwoCol('Total Item', `${receipt.items.length} jns (${totalQty} qty)`, chars));
  pushLine(padTwoCol('Subtotal', formatIDR(receipt.subtotal), chars));
  if (receipt.discount > 0) {
    pushLine(padTwoCol('Diskon', `-${formatIDR(receipt.discount)}`, chars));
  }
  pushLine(divider);
  pushBytes([0x1b, 0x45, 0x01]);
  pushLine(padTwoCol('TOTAL BELANJA', formatIDR(receipt.total), chars));
  pushBytes([0x1b, 0x45, 0x00]);
  pushLine(padTwoCol(`BAYAR (${receipt.paymentMethod})`, formatIDR(receipt.paidAmount), chars));
  pushBytes([0x1b, 0x45, 0x01]);
  pushLine(padTwoCol('KEMBALI', formatIDR(receipt.changeAmount), chars));
  pushBytes([0x1b, 0x45, 0x00]);
  if (receipt.remainingReceivable && receipt.remainingReceivable > 0) {
    pushBytes([0x1b, 0x45, 0x01]);
    pushLine(padTwoCol('SISA PIUTANG', formatIDR(receipt.remainingReceivable), chars));
    pushBytes([0x1b, 0x45, 0x00]);
  }

  if (receipt.discount > 0) {
    pushLine(divider);
    pushBytes([0x1b, 0x61, 0x01]);
    pushBytes([0x1b, 0x45, 0x01]);
    pushLine(`*** ANDA HEMAT ${formatIDR(receipt.discount)} ***`);
    pushBytes([0x1b, 0x45, 0x00]);
    pushBytes([0x1b, 0x61, 0x00]);
  }

  if (receipt.depositNote) {
    pushLine(divider);
    for (const line of wrapText(receipt.depositNote, chars)) pushLine(line);
  }

  // Footer centered
  pushLine(doubleDivider);
  pushBytes([0x1b, 0x61, 0x01]);
  pushBytes([0x1b, 0x45, 0x01]);
  pushLine('TERIMA KASIH');
  pushBytes([0x1b, 0x45, 0x00]);
  const footer = receipt.footer || 'Terima kasih telah bertransaksi di MPOS Kasir.';
  for (const line of wrapText(footer, chars)) pushLine(line);
  for (const line of wrapText('Simpan struk ini sebagai bukti transaksi sah.', chars)) pushLine(line);
  pushLine('');
  pushLine(receipt.receiptNumber);

  // Feed paper & partial cut
  pushLine('');
  pushLine('');
  pushLine('');
  pushBytes([0x1d, 0x56, 0x42, 0x00]);

  return new Uint8Array(out);
}

async function writeChunked(char: BTCharacteristic, payload: Uint8Array) {
  const chunkSize = 100;
  for (let i = 0; i < payload.length; i += chunkSize) {
    const chunk = payload.slice(i, Math.min(i + chunkSize, payload.length));
    if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
      await char.writeValueWithoutResponse(chunk);
    } else {
      await char.writeValue(chunk);
    }
    await new Promise((res) => window.setTimeout(res, 18));
  }
}

export async function printReceiptBluetooth(receipt: ReceiptData): Promise<void> {
  if (!activeCharacteristic || !activeDevice?.gatt?.connected) {
    const reconnected = await tryReconnectActiveBluetoothPrinter();
    if (!reconnected || !activeCharacteristic) {
      throw new Error('Tidak ada printer Bluetooth aktif. Hubungkan printer terlebih dahulu.');
    }
  }
  emit({ printing: true, error: null });
  try {
    const bytes = await buildReceiptEscPosBytes(receipt);
    await writeChunked(activeCharacteristic, bytes);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal mengirim nota ke printer Bluetooth.';
    emit({ error: msg });
    throw new Error(msg);
  } finally {
    emit({ printing: false });
  }
}
