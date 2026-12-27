import React, { useEffect, useState } from 'react';
import { Bluetooth, BluetoothConnected, Download, Loader2, Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  getThermalLogoDataUrl,
  printReceiptBluetooth,
  tryReconnectActiveBluetoothPrinter,
  useBluetoothPrinter,
} from '../lib/bluetoothPrinter.ts';
import { downloadThermalReceiptPDF } from '../lib/export.ts';
import { formatIDR } from '../lib/format.ts';
import type { ReceiptData } from '../types.ts';

function ReceiptBarcode({ code }: { code: string }) {
  const safe = code || 'RUANGENTER';
  const totalSlots = 64;
  const bars: Array<{ x: number; w: number }> = [];
  for (let i = 0; i < totalSlots; i++) {
    const ch = safe.charCodeAt(i % safe.length);
    const draw =
      i === 0 ||
      i === 2 ||
      i === totalSlots - 1 ||
      i === totalSlots - 3 ||
      (ch + i * 7) % 3 !== 0;
    if (draw) {
      const w = (ch + i) % 5 === 0 ? 2.2 : 1.1;
      bars.push({ x: i * 2.5, w });
    }
  }
  return (
    <svg
      viewBox={`0 0 ${totalSlots * 2.5} 30`}
      className="w-full max-w-[172px] h-7 text-black"
      aria-label={`Barcode ${safe}`}
      role="img"
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={0} width={b.w} height={30} fill="currentColor" />
      ))}
    </svg>
  );
}

export function ReceiptModal({
  receipt,
  onClose,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
}) {
  const { toast } = useApp();
  const bt = useBluetoothPrinter();
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(receipt?.paperWidth || '58mm');
  const [thermalLogo, setThermalLogo] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    if (receipt?.paperWidth) {
      setPaperWidth(receipt.paperWidth);
    }
  }, [receipt?.paperWidth]);

  useEffect(() => {
    if (!receipt) return;
    let cancelled = false;
    void getThermalLogoDataUrl().then((url) => {
      if (!cancelled) setThermalLogo(url);
    });
    if (bt.supported && !bt.connected) {
      void tryReconnectActiveBluetoothPrinter();
    }
    return () => {
      cancelled = true;
    };
  }, [receipt, bt.supported, bt.connected]);

  if (!receipt) return null;

  const currentReceipt: ReceiptData = { ...receipt, paperWidth };

  const handleConnectBluetooth = async () => {
    try {
      const name = await connectBluetoothPrinter();
      toast(`Terhubung ke printer Bluetooth: ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan printer Bluetooth.';
      if (!msg.toLowerCase().includes('dibatalkan')) {
        toast(msg, 'error');
      }
    }
  };

  const handlePrint = async () => {
    if (bt.connected) {
      try {
        await printReceiptBluetooth(currentReceipt);
        toast(`Nota berhasil dicetak ke ${bt.deviceName || 'printer Bluetooth'}.`);
        return;
      } catch (err) {
        toast(
          err instanceof Error
            ? `${err.message} Membuka cetak browser sebagai alternatif.`
            : 'Gagal mencetak via Bluetooth. Membuka cetak browser.',
          'error'
        );
        window.print();
        return;
      }
    }

    // Attempt silent reconnect to a previously authorized Bluetooth printer
    if (bt.supported) {
      const reconnected = await tryReconnectActiveBluetoothPrinter();
      if (reconnected) {
        try {
          await printReceiptBluetooth(currentReceipt);
          toast('Nota berhasil dicetak ke printer Bluetooth aktif.');
          return;
        } catch (err) {
          toast(
            err instanceof Error ? err.message : 'Gagal mencetak via Bluetooth.',
            'error'
          );
        }
      }
    }

    window.print();
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      await downloadThermalReceiptPDF(currentReceipt);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 no-print">
          <div>
            <h3 className="text-sm font-semibold text-[#142B46]">Pratinjau Nota Thermal</h3>
            <p className="text-xs text-slate-500">Nomor {receipt.receiptNumber}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 bg-slate-100 rounded-md text-xs">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                    paperWidth === w ? 'bg-white text-[#142B46] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Bluetooth Printer Bar */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs no-print">
          <div className="flex items-center gap-2 min-w-0">
            {bt.connected ? (
              <BluetoothConnected className="w-4 h-4 text-[#16A36A] shrink-0" />
            ) : (
              <Bluetooth className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <div className="min-w-0">
              {bt.connected ? (
                <span className="text-[#142B46] font-medium truncate block">
                  BT Aktif: {bt.deviceName || 'Printer Bluetooth'}
                </span>
              ) : bt.supported ? (
                <span className="text-slate-600 truncate block">
                  {bt.lastKnownName
                    ? `Belum terhubung (${bt.lastKnownName})`
                    : 'Printer Bluetooth belum terhubung'}
                </span>
              ) : (
                <span className="text-slate-500 truncate block">
                  Browser ini memakai cetak sistem
                </span>
              )}
            </div>
          </div>

          {bt.connected ? (
            <button
              type="button"
              onClick={disconnectBluetoothPrinter}
              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-600 hover:text-red-700 hover:border-red-200 font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Putus
            </button>
          ) : bt.supported ? (
            <button
              type="button"
              onClick={handleConnectBluetooth}
              disabled={bt.connecting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#142B46] text-white hover:bg-[#1F3D61] font-medium disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {bt.connecting ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Mencari...
                </>
              ) : (
                'Hubungkan'
              )}
            </button>
          ) : null}
        </div>

        <div className="p-7 bg-[#E8EEF4] flex justify-center overflow-y-auto max-h-[68vh]">
          <div
            id="thermal-receipt-print"
            className={`receipt-paper px-4 py-4 font-mono text-neutral-900 leading-tight ${
              paperWidth === '58mm'
                ? 'w-[244px] text-[10px] print-58mm'
                : 'w-[318px] text-[11px] print-80mm'
            }`}
          >
            {/* Header Supermarket */}
            <div className="text-center pb-2">
              {thermalLogo && (
                <img
                  src={thermalLogo}
                  alt={receipt.businessName}
                  className={`mx-auto mb-1.5 object-contain grayscale contrast-125 ${
                    paperWidth === '58mm' ? 'max-h-10 max-w-[140px]' : 'max-h-12 max-w-[180px]'
                  }`}
                />
              )}
              <div className="font-bold text-sm uppercase tracking-[0.08em] text-black">
                {receipt.businessName}
              </div>
              <div className="text-[9px] uppercase tracking-[0.12em] text-neutral-700 mt-0.5">
                {receipt.unitName}
              </div>
              {receipt.address && (
                <div className="text-[9.5px] text-neutral-700 mt-1 leading-snug">
                  {receipt.address}
                </div>
              )}
              {receipt.phone && (
                <div className="text-[9.5px] text-neutral-700 mt-0.5">
                  Telp: {receipt.phone}
                </div>
              )}
            </div>

            <div className="border-t-2 border-double border-neutral-900 my-1.5" />

            {/* Metadata Struk */}
            <div className="py-1 space-y-0.5 text-[9.5px] tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600 shrink-0">No. Struk</span>
                <span className="font-bold text-black text-right truncate">
                  {receipt.receiptNumber}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600 shrink-0">Tanggal</span>
                <span className="text-right">{receipt.date}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600 shrink-0">Kasir / Unit</span>
                <span className="text-right uppercase truncate">{receipt.unitName}</span>
              </div>
              {receipt.customerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600 shrink-0">Pelanggan</span>
                  <span className="text-right truncate max-w-[140px]">
                    {receipt.customerName}
                  </span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-neutral-500 my-1.5" />

            {/* Column header */}
            <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-neutral-700 pb-1">
              <span>Barang / Qty x Harga</span>
              <span>Jumlah</span>
            </div>

            {/* Items */}
            <div className="space-y-1.5 py-0.5">
              {receipt.items.map((it, idx) => (
                <div key={idx} className="leading-snug">
                  <div className="font-semibold uppercase text-black break-words">
                    {it.name}
                  </div>
                  <div className="flex justify-between text-neutral-800 tabular-nums pl-2">
                    <span>
                      {it.qty} &times; {Math.round(it.price).toLocaleString('id-ID')}
                    </span>
                    <span className="font-medium text-black">
                      {Math.round(it.total).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-neutral-500 my-2" />

            {/* Totals Supermarket */}
            {(() => {
              const totalQty = receipt.items.reduce((s, it) => s + it.qty, 0);
              return (
                <div className="space-y-0.5 tabular-nums">
                  <div className="flex justify-between text-[9.5px] text-neutral-700">
                    <span>Total Item</span>
                    <span>
                      {receipt.items.length} jenis ({totalQty} qty)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatIDR(receipt.subtotal)}</span>
                  </div>
                  {receipt.discount > 0 && (
                    <div className="flex justify-between text-neutral-800">
                      <span>Diskon</span>
                      <span>-{formatIDR(receipt.discount)}</span>
                    </div>
                  )}

                  <div className="border-t border-neutral-800 my-1.5 pt-1.5 flex justify-between items-baseline font-bold text-xs text-black">
                    <span className="uppercase">Total Belanja</span>
                    <span>{formatIDR(receipt.total)}</span>
                  </div>

                  <div className="flex justify-between pt-0.5">
                    <span className="uppercase">Bayar ({receipt.paymentMethod})</span>
                    <span>{formatIDR(receipt.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-black">
                    <span className="uppercase">Kembali</span>
                    <span>{formatIDR(receipt.changeAmount)}</span>
                  </div>
                  {receipt.remainingReceivable && receipt.remainingReceivable > 0 ? (
                    <div className="flex justify-between font-bold text-black pt-0.5">
                      <span className="uppercase">Sisa Piutang</span>
                      <span>{formatIDR(receipt.remainingReceivable)}</span>
                    </div>
                  ) : null}

                  {receipt.discount > 0 && (
                    <div className="mt-2 py-1 text-center border-y border-dashed border-neutral-500 text-[9.5px] font-bold uppercase tracking-wide text-black">
                      *** Anda Hemat {formatIDR(receipt.discount)} ***
                    </div>
                  )}
                </div>
              );
            })()}

            {receipt.depositNote && (
              <div className="mt-2 py-1.5 border-t border-dashed border-neutral-500 text-[9.5px] leading-snug text-neutral-800">
                {receipt.depositNote}
              </div>
            )}

            <div className="border-t-2 border-double border-neutral-900 mt-2.5 pt-2 text-center space-y-1.5">
              <div className="font-bold text-[10.5px] uppercase tracking-[0.12em] text-black">
                Terima Kasih
              </div>
              <div className="text-[9.5px] text-neutral-700 leading-snug">
                {receipt.footer || 'Terima kasih telah bertransaksi di MPOS Kasir.'}
              </div>
              <div className="text-[8.5px] text-neutral-500 leading-snug">
                Simpan struk ini sebagai bukti transaksi yang sah.
              </div>

              {/* Supermarket-style deterministic barcode */}
              <div className="pt-1.5 flex flex-col items-center">
                <ReceiptBarcode code={receipt.receiptNumber} />
                <div className="text-[8.5px] tracking-[0.2em] text-neutral-700 mt-0.5 font-mono">
                  {receipt.receiptNumber}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 no-print">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={pdfBusy}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {pdfBusy ? 'Menyiapkan...' : 'Unduh PDF'}
          </button>
          {bt.connected && (
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Browser
            </button>
          )}
          <button
            type="button"
            onClick={handlePrint}
            disabled={bt.printing || bt.connecting}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#142B46] text-white rounded-lg hover:bg-[#1F3D61] disabled:opacity-50 cursor-pointer"
          >
            {bt.printing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Mencetak...
              </>
            ) : bt.connected ? (
              <>
                <BluetoothConnected className="w-3.5 h-3.5" />
                Cetak Bluetooth
              </>
            ) : (
              <>
                <Printer className="w-3.5 h-3.5" />
                Cetak Thermal
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
