import React, { useEffect, useState } from 'react';
import { Activity, Bluetooth, BluetoothConnected, CheckCircle2, Download, Loader2, Lock, Printer, RefreshCw, Unlock, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  getThermalLogoDataUrl,
  printReceiptBluetooth,
  useBluetoothPrinter,
} from '../lib/bluetoothPrinter.ts';
import { runCoreCollectionMigration, type CoreMigrationReport } from '../lib/coreMigration.ts';
import { logBackupAction, saveSettings } from '../lib/dataStore.ts';
import { verifyDatabaseConnection, type ConnectionHealthResult } from '../lib/databaseConfig.ts';
import { formatDateID, formatIDR, getJakartaNowISO, getJakartaToday, roundMoney } from '../lib/format.ts';
import { btnEmerald, btnPrimary, btnSecondary, Card, EmptyState, Field, inputCls, PageHeader, StatusText } from '../components/ui.tsx';

function DatabaseHealthCard() {
  const { data, user, realtimeSync, toast } = useApp();
  const [checking, setChecking] = useState(false);
  const [probe, setProbe] = useState<ConnectionHealthResult | null>(null);
  const [report, setReport] = useState<CoreMigrationReport | null>(null);

  if (!data || !user) return null;

  const postedEntries = data.journalEntries.filter((e) => e.status === 'POSTED');
  const totalDebit = roundMoney(postedEntries.reduce((s, e) => s + (e.totalDebit || 0), 0));
  const totalCredit = roundMoney(postedEntries.reduce((s, e) => s + (e.totalCredit || 0), 0));
  const journalDiff = roundMoney(Math.abs(totalDebit - totalCredit));
  const journalBalanced = journalDiff <= 1;

  const handleCheckHealth = async () => {
    setChecking(true);
    try {
      const [conn, migration] = await Promise.all([
        verifyDatabaseConnection(),
        runCoreCollectionMigration(user.uid, { dryRun: true, queryLimit: 150 }),
      ]);
      setProbe(conn);
      setReport(migration);
      toast(
        conn.connected && migration.totalIssues === 0
          ? `Database sehat (${conn.latencyMs} ms) & seluruh data terintegrasi valid.`
          : !conn.connected
          ? conn.message
          : `Pemeriksaan selesai dengan ${migration.totalIssues} catatan integritas.`,
        conn.connected && migration.totalIssues === 0 ? 'success' : 'error'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memeriksa kesehatan database.', 'error');
    } finally {
      setChecking(false);
    }
  };

  const syncList = Object.values(realtimeSync.collections);

  return (
    <Card className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0D9A3D]" />
            <h2 className="text-sm font-semibold text-[#142B46]">
              Kesehatan Database &amp; Sinkronisasi Real-Time
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Memantau koneksi cloud, sinkronisasi otomatis antar 5 unit usaha, dan keseimbangan jurnal akrual.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCheckHealth()}
          disabled={checking}
          className={btnSecondary}
        >
          {checking ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-[#0D9A3D]" />
          )}
          {checking ? 'Memeriksa...' : 'Uji Kesehatan'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[11px] text-slate-500">Koneksi Cloud</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <StatusText
              text={
                probe
                  ? probe.status === 'online'
                    ? 'Terhubung'
                    : probe.status === 'slow'
                    ? 'Lambat'
                    : probe.status === 'offline'
                    ? 'Offline'
                    : 'Gangguan'
                  : realtimeSync.hasError
                  ? 'Perlu Cek'
                  : realtimeSync.activeListeners > 0
                  ? 'Aktif'
                  : 'Menyiapkan'
              }
              tone={
                probe
                  ? probe.status === 'online'
                    ? 'emerald'
                    : probe.status === 'slow'
                    ? 'amber'
                    : 'red'
                  : realtimeSync.hasError
                  ? 'amber'
                  : 'emerald'
              }
            />
            {probe && (
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {probe.latencyMs} ms
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[11px] text-slate-500">Sinkronisasi Unit</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <StatusText
              text={realtimeSync.isFullyLive ? 'Real-Time Aktif' : `${realtimeSync.activeListeners}/${realtimeSync.totalListeners} Aktif`}
              tone={realtimeSync.isFullyLive ? 'emerald' : realtimeSync.hasError ? 'amber' : 'slate'}
            />
            {realtimeSync.lastSyncedAt && (
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {new Date(realtimeSync.lastSyncedAt).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[11px] text-slate-500">Keseimbangan Jurnal</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <StatusText
              text={journalBalanced ? 'Seimbang' : `Selisih ${formatIDR(journalDiff)}`}
              tone={journalBalanced ? 'emerald' : 'red'}
            />
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {postedEntries.length} jurnal
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {syncList.map((item) => (
          <div
            key={item.key}
            className="rounded-xl border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <div className="font-medium text-[#142B46] truncate">{item.label}</div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {item.rowCount} data
              </div>
            </div>
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                item.error
                  ? 'text-red-500'
                  : item.isLive
                  ? 'text-[#0D9A3D]'
                  : 'text-slate-300'
              }`}
            />
          </div>
        ))}
      </div>

      {report && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            report.totalIssues === 0
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="font-semibold">
            {report.totalIssues === 0
              ? 'Validasi integritas skema lulus tanpa temuan.'
              : `Ditemukan ${report.totalIssues} catatan integritas yang perlu ditinjau.`}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-90">
            {report.summaries.map((s) => (
              <span key={s.collection}>
                {s.label}: {s.valid}/{s.checked} valid
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export function SettingsView() {
  const { data, user, refreshData, toast } = useApp();
  const [businessName, setBusinessName] = useState(data?.settings.businessName || 'MPOS Kasir');
  const [ownerName, setOwnerName] = useState(data?.settings.ownerName || '');
  const [address, setAddress] = useState(data?.settings.address || '');
  const [phone, setPhone] = useState(data?.settings.phone || '');
  const [allowPartial, setAllowPartial] = useState(data?.settings.allowPartialPayment !== false);
  const [saving, setSaving] = useState(false);

  if (!data || !user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings(
        user.uid,
        {
          ...data.settings,
          businessName: businessName.trim() || 'MPOS Kasir',
          ownerName: ownerName.trim(),
          address: address.trim(),
          phone: phone.trim(),
          allowPartialPayment: allowPartial,
        },
        'Pembaruan profil usaha MPOS Kasir'
      );
      await refreshData();
      toast('Pengaturan profil usaha berhasil disimpan.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Profil Usaha & Pengaturan" subtitle="Informasi usaha yang tampil pada laporan dan nota thermal." />
      <Card className="p-6 max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Nama Usaha"><input className={inputCls} value={businessName} onChange={(e) => setBusinessName(e.target.value)} required /></Field>
          <Field label="Nama Pemilik"><input className={inputCls} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></Field>
          <Field label="Alamat"><textarea rows={2} className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
          <Field label="Nomor Telepon / WhatsApp"><input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 pt-2">
            <input type="checkbox" checked={allowPartial} onChange={(e) => setAllowPartial(e.target.checked)} />
            Izinkan pembayaran sebagian di POS (sisa menjadi piutang usaha 1004)
          </label>
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><span className="block">Metode Akuntansi</span><strong className="text-[#142B46]">Akrual</strong></div>
            <div><span className="block">Metode HPP</span><strong className="text-[#142B46]">Moving Weighted Avg</strong></div>
            <div><span className="block">Zona Waktu</span><strong className="text-[#142B46]">Asia/Jakarta (IDR)</strong></div>
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className={btnPrimary}>Simpan Pengaturan</button>
          </div>
        </form>
      </Card>
      <DatabaseHealthCard />
    </div>
  );
}

export function PrinterSettingsView() {
  const { data, user, refreshData, toast, setActiveReceipt, unitLabels } = useApp();
  const bt = useBluetoothPrinter();
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(data?.settings.thermalPaperWidth || '58mm');
  const [footer, setFooter] = useState(data?.settings.receiptFooter || '');
  const [thermalLogo, setThermalLogo] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getThermalLogoDataUrl().then((url) => {
      if (!cancelled) setThermalLogo(url);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || !user) return null;

  const buildTestReceipt = () => ({
    businessName: data.settings.businessName,
    address: data.settings.address || 'Alamat Toko MPOS Kasir',
    phone: data.settings.phone || '08xx-xxxx-xxxx',
    footer: footer || data.settings.receiptFooter,
    paperWidth,
    receiptNumber: 'TEST-PRINT-001',
    date: formatDateID(getJakartaToday()),
    unitName: unitLabels.STORE,
    customerName: 'Uji Cetak Thermal',
    paymentMethod: 'TUNAI',
    items: [
      { name: 'Kabel Data Type-C', qty: 1, price: 35000, total: 35000 },
      { name: 'Print Warna A4', qty: 3, price: 2000, total: 6000 },
    ],
    subtotal: 41000,
    discount: 1000,
    total: 40000,
    paidAmount: 50000,
    changeAmount: 10000,
  });

  const handleSave = async () => {
    await saveSettings(
      user.uid,
      { ...data.settings, thermalPaperWidth: paperWidth, receiptFooter: footer.trim() },
      `Pengaturan nota thermal diubah ke ${paperWidth}`
    );
    await refreshData();
    toast('Pengaturan printer thermal disimpan.');
  };

  const handleTestPrint = () => {
    setActiveReceipt(buildTestReceipt());
  };

  const handleConnectBt = async () => {
    try {
      const name = await connectBluetoothPrinter();
      toast(`Berhasil terhubung ke printer Bluetooth: ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan printer Bluetooth.';
      if (!msg.toLowerCase().includes('dibatalkan')) toast(msg, 'error');
    }
  };

  const handleDirectBtTest = async () => {
    try {
      await printReceiptBluetooth(buildTestReceipt());
      toast(`Nota uji berhasil dikirim ke ${bt.deviceName || 'printer Bluetooth'}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencetak uji ke Bluetooth.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Nota Thermal & Bluetooth"
        subtitle="Logo MPOS Kasir otomatis dicetak monokrom pada kertas thermal 58 mm / 80 mm serta terhubung langsung ke printer Bluetooth aktif (Web Bluetooth ESC/POS)."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Printer Bluetooth Aktif</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Saat printer terhubung, tombol Cetak Nota di semua menu operasional otomatis mengirim nota &amp; logo langsung ke printer Bluetooth.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {bt.connected ? (
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-[#16A36A] flex items-center justify-center shrink-0">
                  <BluetoothConnected className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-lg bg-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                  <Bluetooth className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#142B46] truncate">
                  {bt.connected
                    ? bt.deviceName || 'Printer Bluetooth'
                    : bt.lastKnownName
                    ? `Terakhir: ${bt.lastKnownName}`
                    : 'Belum ada printer aktif'}
                </div>
                <StatusText
                  text={
                    bt.connected
                      ? 'Terhubung & siap cetak'
                      : bt.supported
                      ? 'Belum terhubung'
                      : 'Web Bluetooth tidak tersedia'
                  }
                  tone={bt.connected ? 'emerald' : 'amber'}
                />
              </div>
            </div>
          </div>

          {!bt.supported && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Browser saat ini belum mendukung Web Bluetooth. Gunakan <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong> di Android/Desktop untuk cetak langsung ke printer Bluetooth, atau tetap cetak lewat dialog browser/PDF.
            </div>
          )}

          {bt.error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {bt.error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {bt.connected ? (
              <>
                <button
                  type="button"
                  onClick={handleDirectBtTest}
                  disabled={bt.printing}
                  className={btnEmerald}
                >
                  {bt.printing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Mencetak...
                    </>
                  ) : (
                    <>
                      <Printer className="w-4 h-4" />
                      Uji Cetak Bluetooth
                    </>
                  )}
                </button>
                <button type="button" onClick={disconnectBluetoothPrinter} className={btnSecondary}>
                  Putuskan Koneksi
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleConnectBt}
                disabled={!bt.supported || bt.connecting}
                className={btnPrimary}
              >
                {bt.connecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Mencari Printer...
                  </>
                ) : (
                  <>
                    <Bluetooth className="w-4 h-4" />
                    Hubungkan Printer Bluetooth
                  </>
                )}
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-600 mb-2">
              Pratinjau Logo Thermal (Otomatis Hitam-Putih)
            </div>
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 flex items-center justify-center">
              {thermalLogo ? (
                <img
                  src={thermalLogo}
                  alt="Logo Thermal MPOS Kasir"
                  className="max-h-14 max-w-[200px] object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Memuat logo thermal...</span>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-5 h-fit">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Format Kertas &amp; Footer Nota</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dipakai otomatis pada pratinjau nota, cetak Bluetooth ESC/POS, cetak browser, dan unduh PDF.
            </p>
          </div>

          <Field label="Ukuran Kertas Default">
            <div className="flex gap-2">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`flex-1 py-2.5 text-sm font-medium rounded-lg border cursor-pointer ${
                    paperWidth === w ? 'bg-[#142B46] text-white border-[#142B46]' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  Thermal {w}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Teks Footer Nota">
            <textarea rows={3} className={inputCls} value={footer} onChange={(e) => setFooter(e.target.value)} />
          </Field>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={handleTestPrint} className={btnSecondary}>
              <Printer className="w-4 h-4" />
              Pratinjau Nota Uji
            </button>
            <button type="button" onClick={handleSave} className={btnPrimary}>Simpan</button>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function BackupView() {
  const { data, user, refreshData, toast } = useApp();
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  if (!data || !user) return null;

  const handleDownloadBackup = async () => {
    const payload = {
      app: 'MPOS Kasir',
      version: '1.1',
      exportedAt: getJakartaNowISO(),
      ownerId: user.uid,
      data,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-mpos-kasir-${getJakartaToday()}.json`;
    a.click();
    URL.revokeObjectURL(url);

    const recordCount =
      data.products.length +
      data.services.length +
      data.journalEntries.length +
      data.sales.length +
      data.cashTransactions.length +
      data.serviceOrders.length +
      data.rentalItems.length +
      data.rentalOrders.length;

    await logBackupAction(user.uid, {
      backupDate: getJakartaNowISO(),
      sizeBytes: blob.size,
      recordCount,
      status: 'SUCCESS',
      notes: `Backup manual JSON (${recordCount} record utama)`,
    });
    await refreshData();
    toast('File backup JSON berhasil diunduh dan tercatat di riwayat.');
  };

  const handleVerifyRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.data?.journalEntries || !parsed?.data?.accounts) {
        throw new Error('Struktur file backup tidak valid.');
      }
      const jc = parsed.data.journalEntries.length;
      const ac = parsed.data.accounts.length;
      const msg = `Uji baca & validasi restore berhasil: ${ac} akun CoA, ${jc} jurnal umum, diekspor pada ${parsed.exportedAt}.`;
      setVerifyMsg(msg);
      await logBackupAction(user.uid, {
        backupDate: getJakartaNowISO(),
        sizeBytes: file.size,
        recordCount: jc + ac,
        status: 'RESTORED',
        notes: `Uji verifikasi restore file ${file.name}`,
      });
      await refreshData();
      toast('Uji verifikasi file backup berhasil.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File backup rusak atau tidak valid.';
      setVerifyMsg(msg);
      toast(msg, 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Backup & Pemulihan"
        subtitle="Bagian 11 PRD: Ekspor cadangan JSON lengkap untuk disimpan secara terpisah dan uji validitas restore berkala."
        action={
          <button onClick={handleDownloadBackup} className={btnEmerald}>
            <Download className="w-4 h-4" />
            Unduh Backup JSON
          </button>
        }
      />

      <Card className="p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#142B46]">Uji Verifikasi File Backup (Restore Check)</h2>
        <p className="text-xs text-slate-600">
          Keberhasilan backup diverifikasi dengan uji pembacaan dan validasi struktur file — bukan sekadar keberadaan file.
        </p>
        <label className={`${btnSecondary} w-fit`}>
          <Upload className="w-4 h-4" />
          Pilih File Backup (.json)
          <input type="file" accept="application/json,.json" className="hidden" onChange={handleVerifyRestoreFile} />
        </label>
        {verifyMsg && (
          <div className="text-xs p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">{verifyMsg}</div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-[#142B46]">Riwayat Backup &amp; Uji Pemulihan</h2>
        </div>
        {data.backupLogs.length === 0 ? (
          <EmptyState title="Belum ada riwayat backup" description="Klik Unduh Backup JSON untuk membuat cadangan pertama Anda." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                <th className="py-2.5 px-5 font-medium">Waktu</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Ukuran</th>
                <th className="py-2.5 px-3 font-medium text-right">Jumlah Data</th>
                <th className="py-2.5 px-5 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.backupLogs.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-5 text-xs font-mono text-slate-600">{b.backupDate.slice(0, 19).replace('T', ' ')}</td>
                  <td className="py-2.5 px-3">
                    <StatusText text={b.status === 'SUCCESS' ? 'Berhasil' : b.status === 'RESTORED' ? 'Terverifikasi' : 'Gagal'} tone={b.status === 'FAILED' ? 'red' : 'emerald'} />
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                  <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{b.recordCount}</td>
                  <td className="py-2.5 px-5 text-xs text-slate-600">{b.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

export function AuditAndCloseView() {
  const { data, user, refreshData, toast } = useApp();
  const [periodInput, setPeriodInput] = useState(getJakartaToday().slice(0, 7));

  if (!data || !user) return null;

  const closed = data.settings.closedPeriods || [];

  const handleClosePeriod = async () => {
    if (closed.includes(periodInput)) return;
    await saveSettings(
      user.uid,
      { ...data.settings, closedPeriods: [...closed, periodInput].sort() },
      `Tutup buku periode ${periodInput}`
    );
    await refreshData();
    toast(`Periode ${periodInput} berhasil ditutup buku.`);
  };

  const handleReopenPeriod = async (p: string) => {
    await saveSettings(
      user.uid,
      { ...data.settings, closedPeriods: closed.filter((x) => x !== p) },
      `Otorisasi pemilik membuka kembali periode ${p}`
    );
    await refreshData();
    toast(`Periode ${p} dibuka kembali.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tutup Buku & Audit Log"
        subtitle="BR-018: Periode yang telah ditutup buku tidak dapat diposting kecuali dibuka kembali dengan otorisasi pemilik."
      />

      <Card className="p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#142B46]">Manajemen Periode Tutup Buku</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Pilih Bulan (YYYY-MM)">
            <input type="month" className={inputCls} value={periodInput} onChange={(e) => setPeriodInput(e.target.value)} />
          </Field>
          <button onClick={handleClosePeriod} className={btnPrimary}>
            <Lock className="w-4 h-4" />
            Tutup Buku Periode
          </button>
        </div>
        {closed.length > 0 && (
          <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
            {closed.map((p) => (
              <div key={p} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-[#142B46]">Periode {p} — Ditutup</span>
                <button onClick={() => handleReopenPeriod(p)} className="flex items-center gap-1 text-amber-700 hover:underline cursor-pointer">
                  <Unlock className="w-3.5 h-3.5" />
                  Buka Kembali
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-[#142B46]">Audit Log Aktivitas Penting ({data.auditLogs.length})</h2>
        </div>
        {data.auditLogs.length === 0 ? (
          <EmptyState title="Belum ada log aktivitas" description="Seluruh aksi penting seperti posting jurnal, pembatalan, ubah harga, backup, dan tutup buku tercatat otomatis." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">Waktu</th>
                  <th className="py-2.5 px-3 font-medium">Aksi</th>
                  <th className="py-2.5 px-3 font-medium">Modul</th>
                  <th className="py-2.5 px-5 font-medium">Ringkasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-5 text-xs font-mono text-slate-500 whitespace-nowrap">{l.timestamp.slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2.5 px-3 text-xs font-mono text-[#142B46]">{l.action}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{l.entity}</td>
                    <td className="py-2.5 px-5 text-xs text-slate-700">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
