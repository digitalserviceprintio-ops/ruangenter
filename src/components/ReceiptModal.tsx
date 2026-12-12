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

        <div className="p-6 bg-[#F3F6FA] flex justify-center">
          <div
            id="thermal-receipt-print"
            className={`bg-white border border-slate-200 p-4 font-mono text-slate-900 ${
              paperWidth === '58mm' ? 'w-[228px] text-[10px] print-58mm' : 'w-[304px] text-[11px] print-80mm'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-2">
              {thermalLogo && (
                <img
                  src={thermalLogo}
                  alt={receipt.businessName}
                  className={`mx-auto mb-1.5 object-contain ${
                    paperWidth === '58mm' ? 'max-h-10 max-w-[140px]' : 'max-h-12 max-w-[180px]'
                  }`}
                />
              )}
              <div className="font-bold text-sm tracking-tight">{receipt.businessName}</div>
              {receipt.address && <div className="text-[10px] text-slate-600 mt-0.5">{receipt.address}</div>}
              {receipt.phone && <div className="text-[10px] text-slate-600">{receipt.phone}</div>}
            </div>

            <div className="py-2 border-b border-dashed border-slate-300 space-y-0.5">
              <div className="flex justify-between">
                <span>No</span>
                <span className="font-medium">{receipt.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Tgl</span>
                <span>{receipt.date}</span>
              </div>
              <div className="flex justify-between">
                <span>Unit</span>
                <span>{receipt.unitName}</span>
              </div>
              {receipt.customerName && (
                <div className="flex justify-between">
                  <span>Pelanggan</span>
                  <span className="truncate max-w-[140px]">{receipt.customerName}</span>
                </div>
              )}
            </div>

            <div className="py-2 border-b border-dashed border-slate-300 space-y-1.5">
              {receipt.items.map((it, idx) => (
                <div key={idx}>
                  <div className="font-medium">{it.name}</div>
                  <div className="flex justify-between text-slate-700 tabular-nums">
                    <span>
                      {it.qty} × {formatIDR(it.price)}
                    </span>
                    <span>{formatIDR(it.total)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="py-2 border-b border-dashed border-slate-300 space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatIDR(receipt.subtotal)}</span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatIDR(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs pt-1">
                <span>Total</span>
                <span>{formatIDR(receipt.total)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bayar ({receipt.paymentMethod})</span>
                <span>{formatIDR(receipt.paidAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kembali</span>
                <span>{formatIDR(receipt.changeAmount)}</span>
              </div>
              {receipt.remainingReceivable && receipt.remainingReceivable > 0 ? (
                <div className="flex justify-between font-semibold">
                  <span>Sisa Piutang</span>
                  <span>{formatIDR(receipt.remainingReceivable)}</span>
                </div>
              ) : null}
            </div>

            {receipt.depositNote && (
              <div className="py-1.5 border-b border-dashed border-slate-300 text-[10px]">
                {receipt.depositNote}
              </div>
            )}

            <div className="pt-2 text-center text-[10px] text-slate-600">
              {receipt.footer || 'Terima kasih telah bertransaksi di Ruang Enter.'}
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
