import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-3 py-1.5 text-xs bg-white/10 text-white hover:bg-white/20'
            : 'px-3.5 py-2 text-xs bg-[#16A36A] text-white hover:bg-[#138c5a]'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Instal Aplikasi
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`flex items-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-3 py-1.5 text-xs bg-white/10 text-white hover:bg-white/20'
            : 'px-3 py-1.5 text-xs border border-slate-300 text-slate-700 hover:bg-slate-50'
        }`}
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        {isIOS ? 'Pasang di iOS' : 'Instal Aplikasi'}
      </button>
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#142B46]">
                {isIOS ? 'Pasang di iPhone / iPad' : 'Instal Aplikasi Ruang Enter'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> pada toolbar Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</li>
                <li>Ketuk <strong>Tambah</strong> untuk membuka seperti aplikasi.</li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                <li>Buka URL aplikasi langsung di tab baru <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong>.</li>
                <li>Klik ikon <strong>Instal Aplikasi</strong> di kanan bilah alamat (atau menu ⋮ → <strong>Instal aplikasi / Tambahkan ke layar utama</strong>).</li>
                <li>Aplikasi <strong>Ruang Enter</strong> akan terpasang dan dapat dibuka seperti aplikasi mandiri.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#142B46] py-2 text-sm font-medium text-white hover:bg-[#1F3D61] cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
