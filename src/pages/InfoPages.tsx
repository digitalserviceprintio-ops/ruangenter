import React, { useState } from 'react';
import {
  ArrowRight,
  Bluetooth,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileBarChart2,
  Info,
  Layers,
  Printer,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { NavRoute } from '../types.ts';
import { btnPrimary, btnSecondary, Card, PageHeader, StatusText } from '../components/ui.tsx';

const QUICK_STEPS: Array<{
  title: string;
  desc: string;
  route: NavRoute;
  cta: string;
}> = [
  {
    title: '1. Lengkapi Profil & Setor Modal Awal',
    desc: 'Isi nama usaha, alamat, dan nomor telepon di Pengaturan (muncul otomatis di nota thermal), lalu catat alokasi modal awal di Arus Kas & Modal.',
    route: 'finance_tx',
    cta: 'Arus Kas & Modal',
  },
  {
    title: '2. Atur Unit Usaha & Master Produk / Jasa',
    desc: 'Edit nama atau target unit usaha bila diperlukan — perubahan langsung tersinkron ke sidebar Operasional, Dashboard, dan Laporan. Tambahkan produk serta katalog layanan beserta kategori.',
    route: 'products',
    cta: 'Produk & Jasa',
  },
  {
    title: '3. Jalankan Transaksi Kasir Harian',
    desc: 'Gunakan lima menu Operasional layaknya kasir toko langsung: hitung kembalian, DP/piutang, cek bentrok jadwal sewa, serta cetak struk thermal berlogo.',
    route: 'pos',
    cta: 'Buka Kasir POS',
  },
  {
    title: '4. Hubungkan Printer Thermal Bluetooth',
    desc: 'Atur ukuran kertas 58 mm / 80 mm dan hubungkan printer Bluetooth aktif agar setiap transaksi dapat dicetak langsung beserta logo hitam-putih.',
    route: 'printer',
    cta: 'Nota Thermal',
  },
  {
    title: '5. Pantau Laba Rugi & Ekspor Laporan',
    desc: 'Cek performa tiap unit di Dashboard & Profit Center, lalu ekspor Laba Rugi, Neraca, dan Paket Keuangan lengkap ke format PDF atau Excel (.xlsx).',
    route: 'reports',
    cta: 'Export PDF / Excel',
  },
];

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Apakah modal awal dan prive memengaruhi omzet atau laba rugi?',
    a: 'Tidak. Setoran modal dicatat sebagai Ekuitas (3001) dan prive sebagai Pengurang Ekuitas, sehingga laporan Laba Rugi tetap mencerminkan kinerja usaha yang sebenarnya.',
  },
  {
    q: 'Mengapa nominal pokok Tarik Tunai tidak dihitung sebagai omzet?',
    a: 'Nominal pokok hanya berpindah antar akun kas/bank. Yang diakui sebagai pendapatan adalah biaya admin/fee pelanggan (4002), dikurangi biaya provider (5002).',
  },
  {
    q: 'Bagaimana sistem mencatat deposit jaminan Sewa Baju?',
    a: 'Deposit jaminan dicatat sebagai kewajiban (akun 2002), bukan pendapatan. Saat pengembalian, sistem menghitung otomatis pengembalian deposit atau potongan denda.',
  },
  {
    q: 'Bagaimana jika ada kesalahan pada transaksi atau jurnal yang sudah diposting?',
    a: 'Jurnal terposting bersifat immutable agar jejak audit rapi. Gunakan fitur Retur/Batal di POS atau Buat Pembalik di Jurnal Umum untuk mengoreksi secara seimbang.',
  },
  {
    q: 'Bagaimana cara mengubah nama unit usaha agar ikut berubah di menu Operasional?',
    a: 'Buka Master Data → Unit Usaha → klik Edit pada kartu unit terkait. Setelah disimpan, nama baru otomatis tersinkron ke menu Operasional, Dashboard, Profit Center, dan Laporan.',
  },
  {
    q: 'Apakah aplikasi bisa dipasang di HP Android, iPhone, atau komputer?',
    a: 'Ya. Klik tombol Instal Aplikasi di header atas. Pada iPhone/iPad (Safari), gunakan menu Bagikan → Tambahkan ke Layar Utama.',
  },
];

export function GuideView() {
  const { setRoute, unitLabels } = useApp();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const unitGuides: Array<{
    code: string;
    name: string;
    route: NavRoute;
    points: string[];
  }> = [
    {
      code: 'STORE',
      name: unitLabels.STORE,
      route: 'pos',
      points: [
        'Pilih produk, atur jumlah & diskon, pilih metode bayar (Tunai / Transfer / QRIS).',
        'Mendukung pembayaran lunas atau sebagian (piutang usaha) dengan hitung kembalian otomatis.',
        'Stok, HPP (Moving Weighted Average), jurnal umum, dan nota thermal diperbarui otomatis.',
      ],
    },
    {
      code: 'CASH',
      name: unitLabels.CASH,
      route: 'cash',
      points: [
        'Pilih mode transaksi: Tarik Tunai, Transfer / Setor, atau Top Up E-Wallet.',
        'Nominal pokok terpisah dari fee bersih sehingga saldo kas (1002) dan bank (1003) selalu akurat.',
        'Gunakan preset nominal cepat, catat referensi, dan langsung cetak struk thermal.',
      ],
    },
    {
      code: 'LEGAL',
      name: unitLabels.LEGAL,
      route: 'legal',
      points: [
        'Tambahkan layanan dari katalog atau input manual, terima DP atau bayar lunas.',
        'Ubah progres pesanan langsung dari tabel (Baru → Diproses → Selesai → Diserahkan).',
        'Lunasi sisa piutang pelanggan melalui tombol Pelunasan Piutang.',
      ],
    },
    {
      code: 'COSTUME',
      name: unitLabels.COSTUME,
      route: 'costume',
      points: [
        'Cek bentrok tanggal booking secara otomatis sebelum transaksi disimpan.',
        'Pisahkan uang sewa dengan deposit jaminan (kewajiban 2002) pada nota pelanggan.',
        'Proses serah terima (Dipesan → Disewa) dan pengembalian lengkap dengan perhitungan refund/denda.',
      ],
    },
    {
      code: 'DIGITAL',
      name: unitLabels.DIGITAL,
      route: 'digital',
      points: [
        'Gunakan filter Kategori Produk untuk memilih seluruh produk aktif maupun layanan Konter.',
        'Gabungkan produk dan jasa dalam satu keranjang serta cetak satu nota gabungan.',
        'Penjualan produk otomatis mengurangi stok dan tercatat rapi di unit Konter.',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panduan Aplikasi"
        subtitle="Petunjuk langkah demi langkah menggunakan seluruh fitur Ruang Enter Business Control Center."
      />

      {/* Quick Start Flow */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#16A36A]" />
          <h2 className="text-sm font-semibold text-[#142B46]">Langkah Cepat Memulai</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {QUICK_STEPS.map((step) => (
            <div
              key={step.title}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#142B46]">{step.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => setRoute(step.route)}
                className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-[#16A36A] hover:underline cursor-pointer"
              >
                {step.cta}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Operational Unit Guides */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Store className="w-4 h-4 text-[#142B46]" />
          <h2 className="text-sm font-semibold text-[#142B46]">Panduan Menu Operasional (5 Unit Usaha)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {unitGuides.map((u) => (
            <div key={u.code} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono text-slate-500">{u.code}</span>
                  <h3 className="text-sm font-semibold text-[#142B46]">{u.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRoute(u.route)}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Buka
                </button>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {u.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      {/* Thermal Printer & PWA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Bluetooth className="w-4 h-4 text-[#142B46]" />
            <h2 className="text-sm font-semibold text-[#142B46]">Cetak Nota Thermal &amp; Bluetooth</h2>
          </div>
          <ol className="space-y-2 text-xs text-slate-600 list-decimal list-inside leading-relaxed">
            <li>Nyalakan printer thermal Bluetooth (58 mm / 80 mm) dan pastikan dalam jangkauan.</li>
            <li>Buka menu <strong>Pengaturan → Nota Thermal</strong> lalu klik <strong>Hubungkan Printer Bluetooth</strong> (atau langsung klik <strong>Hubungkan</strong> di jendela pratinjau nota).</li>
            <li>Pilih perangkat printer pada pop-up browser Google Chrome / Microsoft Edge.</li>
            <li>Logo <strong>Ruang Enter</strong> otomatis dikonversi menjadi hitam-putih tajam tanpa latar hitam saat dicetak maupun diunduh PDF.</li>
            <li>Jika Bluetooth belum terhubung, tombol cetak otomatis menggunakan dialog cetak browser sebagai cadangan.</li>
          </ol>
          <button type="button" onClick={() => setRoute('printer')} className={btnSecondary}>
            <Printer className="w-3.5 h-3.5" />
            Buka Pengaturan Nota Thermal
          </button>
        </Card>

        <Card className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#16A36A]" />
            <h2 className="text-sm font-semibold text-[#142B46]">Cara Instal Aplikasi (PWA)</h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li><strong>Android (Chrome / Edge):</strong> Klik tombol <strong>Instal Aplikasi</strong> di header atas atau menu ⋮ → <em>Instal aplikasi</em>.</li>
            <li><strong>Desktop (Chrome / Edge):</strong> Klik ikon pasang aplikasi di bilah alamat kanan atau tombol <strong>Instal Aplikasi</strong> di header.</li>
            <li><strong>iPhone / iPad (Safari):</strong> Ketuk ikon <strong>Bagikan (Share)</strong> → pilih <em>Tambahkan ke Layar Utama</em> → <em>Tambah</em>.</li>
            <li>Aplikasi akan muncul di layar utama dengan ikon resmi <strong>Ruang Enter</strong> dan terbuka dalam tampilan mandiri.</li>
          </ul>
          <button type="button" onClick={() => setRoute('backup')} className={btnSecondary}>
            <ShieldCheck className="w-3.5 h-3.5" />
            Backup &amp; Restore Data
          </button>
        </Card>
      </div>

      {/* FAQ */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-[#142B46]">Pertanyaan Umum (FAQ)</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-medium text-[#142B46]">{item.q}</span>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {expanded && (
                  <div className="px-5 pb-4 text-xs text-slate-600 leading-relaxed">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

export function AboutView() {
  const { data, setRoute, getUnitLabel } = useApp();

  const specs = [
    { label: 'Nama Aplikasi', value: 'Ruang Enter Business Control Center' },
    { label: 'Versi', value: 'v1.1 (All In One)' },
    { label: 'Metode Akuntansi', value: 'Akrual Berbasis Jurnal Seimbang' },
    { label: 'Metode HPP', value: 'Moving Weighted Average' },
    { label: 'Mata Uang & Format', value: 'IDR · Pemisah titik (1.000.000)' },
    { label: 'Zona Waktu', value: 'Asia/Jakarta (WIB)' },
    { label: 'Nota Thermal', value: '58 mm / 80 mm · Logo & Bluetooth ESC/POS' },
    { label: 'Ekspor Laporan', value: 'PDF & Microsoft Excel (.xlsx)' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tentang Aplikasi"
        subtitle="Informasi sistem, daftar unit usaha terintegrasi, dan spesifikasi Ruang Enter Business Control Center."
      />

      {/* Brand Hero */}
      <Card className="overflow-hidden border-0">
        <div className="bg-[#142B46] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
          <img
            src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
            alt="Ruang Enter"
            className="h-16 sm:h-20 w-auto object-contain mix-blend-screen shrink-0 self-start md:self-center"
          />
          <div className="md:border-l md:border-white/15 md:pl-6 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight">Ruang Enter Business Control Center</h2>
              <span className="px-2 py-0.5 rounded bg-[#16A36A]/20 text-emerald-300 text-xs font-mono font-medium">
                v1.1
              </span>
            </div>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Aplikasi manajemen usaha terpadu untuk mengendalikan operasional kasir, persediaan barang, penyewaan dengan deposit, arus kas, akuntansi akrual, analisis profit center, serta laporan keuangan PDF &amp; Excel dalam satu tempat.
            </p>
            <div className="pt-1 text-xs text-slate-400">
              © Ruang Enter 2026 - All In One
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Technical Info */}
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <Info className="w-4 h-4 text-[#142B46]" />
            <h2 className="text-sm font-semibold text-[#142B46]">Spesifikasi &amp; Standar Sistem</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {specs.map((s) => (
              <div key={s.label} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-500">{s.label}</span>
                <span className="font-medium text-[#142B46] text-right">{s.value}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Active Business Units */}
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-sm font-semibold text-[#142B46]">Unit Usaha Terhubung</h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('units')}
              className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer"
            >
              Kelola Unit
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.businessUnits || []).map((u) => (
              <div key={u.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#142B46] truncate">{getUnitLabel(u.code)}</div>
                  <div className="text-[11px] font-mono text-slate-500">{u.code}</div>
                </div>
                <StatusText text={u.active ? 'Aktif' : 'Nonaktif'} tone={u.active ? 'emerald' : 'amber'} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Shortcuts */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#142B46]">Akses Cepat Bantuan &amp; Pengaturan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pelajari alur kerja operasional atau sesuaikan pengaturan usaha dan printer thermal Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setRoute('guide')} className={btnPrimary}>
            <BookOpen className="w-4 h-4" />
            Panduan Aplikasi
          </button>
          <button type="button" onClick={() => setRoute('reports')} className={btnSecondary}>
            <FileBarChart2 className="w-4 h-4" />
            Laporan PDF / Excel
          </button>
          <button type="button" onClick={() => setRoute('printer')} className={btnSecondary}>
            <Printer className="w-4 h-4" />
            Nota Thermal
          </button>
        </div>
      </Card>
    </div>
  );
}
