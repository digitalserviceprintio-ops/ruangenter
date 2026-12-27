import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { computeTrialBalance, hasBookingConflict } from '../lib/accounting.ts';
import {
  recordCashTransaction,
  recordPOSSale,
  recordRentalBooking,
  recordServiceOrder,
  returnRentalOrder,
  saveRentalItem,
  seedKonterSampleCatalog,
  settleReceivable,
  updateRentalOrderStatus,
  updateServiceOrderStatus,
} from '../lib/dataStore.ts';
import {
  CASH_ACCOUNT_OPTIONS,
  formatDateID,
  formatIDR,
  formatNumber,
  generateSafeId,
  getJakartaToday,
  safeImageUrl,
} from '../lib/format.ts';
import type {
  CashTransaction,
  RentalItem,
  RentalOrder,
  ServiceOrder,
  ServiceOrderStatus,
} from '../types.ts';
import {
  btnEmerald,
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  Field,
  inputCls,
  MoneyInput,
  PageHeader,
  StatCard,
  StatusText,
} from '../components/ui.tsx';

/* -------------------------------------------------------------------------- */
/*  1. TARIK TUNAI — KASIR LAYANAN TRANSAKSI                                  */
/* -------------------------------------------------------------------------- */

const CASH_MODES = [
  {
    key: 'TARIK' as const,
    label: 'Tarik Tunai',
    desc: 'Serahkan uang tunai, terima transfer/EDC',
    defaultSource: '1002',
    defaultDest: '1003',
  },
  {
    key: 'TRANSFER' as const,
    label: 'Transfer / Setor',
    desc: 'Terima uang tunai, kirim dari saldo bank',
    defaultSource: '1003',
    defaultDest: '1002',
  },
  {
    key: 'EWALLET' as const,
    label: 'Top Up E-Wallet',
    desc: 'Terima uang tunai, potong saldo sumber',
    defaultSource: '1003',
    defaultDest: '1001',
  },
];

const QUICK_NOMINALS = [100_000, 200_000, 300_000, 500_000, 1_000_000, 2_000_000];
const QUICK_FEES = [3_000, 5_000, 7_000, 10_000, 15_000];
const QUICK_PROV_FEES = [0, 1_500, 2_500, 6_500];

export function EnterCashView() {
  const { data, user, refreshData, toast, setActiveReceipt, unitLabels } = useApp();
  const today = getJakartaToday();

  const [mode, setMode] = useState<'TARIK' | 'TRANSFER' | 'EWALLET'>('TARIK');
  const [txDate, setTxDate] = useState(today);
  const [principal, setPrincipal] = useState('500000');
  const [custFee, setCustFee] = useState('5000');
  const [provFee, setProvFee] = useState('1500');
  const [sourceCode, setSourceCode] = useState('1002');
  const [destCode, setDestCode] = useState('1003');
  const [customerLabel, setCustomerLabel] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [status, setStatus] = useState<'SUCCESS' | 'FAILED' | 'CANCELLED'>('SUCCESS');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'OTHER'>('ALL');

  const accountBalances = useMemo(() => {
    if (!data) return { '1001': 0, '1002': 0, '1003': 0 };
    const tb = computeTrialBalance(data.accounts, data.journalEntries);
    const findBal = (code: string) => tb.find((r) => r.code === code)?.balance || 0;
    return {
      '1001': findBal('1001'),
      '1002': findBal('1002'),
      '1003': findBal('1003'),
    };
  }, [data]);

  const filteredTx = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.cashTransactions.filter((t) => {
      if (statusFilter === 'SUCCESS' && t.status !== 'SUCCESS') return false;
      if (statusFilter === 'OTHER' && t.status === 'SUCCESS') return false;
      if (!q) return true;
      return (
        t.txNumber.toLowerCase().includes(q) ||
        (t.providerRef || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  if (!data || !user) return null;

  const currentMode = CASH_MODES.find((m) => m.key === mode)!;
  const principalNum = Math.max(0, Number(principal) || 0);
  const custFeeNum = Math.max(0, Number(custFee) || 0);
  const provFeeNum = Math.max(0, Number(provFee) || 0);
  const netFee = custFeeNum - provFeeNum;
  const totalCustomerAmount = principalNum + custFeeNum;

  const todaySuccess = data.cashTransactions.filter(
    (t) => t.status === 'SUCCESS' && t.txDate === today
  );
  const todayPrincipal = todaySuccess.reduce((s, t) => s + t.principalAmount, 0);
  const todayNetFee = todaySuccess.reduce((s, t) => s + t.netFee, 0);

  const handleSwitchMode = (next: 'TARIK' | 'TRANSFER' | 'EWALLET') => {
    setMode(next);
    const cfg = CASH_MODES.find((m) => m.key === next)!;
    setSourceCode(cfg.defaultSource);
    setDestCode(cfg.defaultDest);
  };

  const openReceiptForTx = (t: CashTransaction, labelOverride?: string) => {
    setActiveReceipt({
      businessName: data.settings.businessName,
      address: data.settings.address,
      phone: data.settings.phone,
      footer: data.settings.receiptFooter,
      paperWidth: data.settings.thermalPaperWidth,
      receiptNumber: t.txNumber,
      date: formatDateID(t.txDate),
      unitName: unitLabels.CASH,
      customerName: labelOverride || t.notes || undefined,
      paymentMethod: t.sourceAccountCode === '1003' ? 'Saldo Bank / Transfer' : 'Tunai',
      items: [
        {
          name: `Nominal Pokok${t.providerRef ? ` (${t.providerRef})` : ''}`,
          qty: 1,
          price: t.principalAmount,
          total: t.principalAmount,
        },
        ...(t.customerFee > 0
          ? [{ name: 'Biaya Layanan / Admin', qty: 1, price: t.customerFee, total: t.customerFee }]
          : []),
      ],
      subtotal: t.principalAmount + t.customerFee,
      discount: 0,
      total: t.principalAmount + t.customerFee,
      paidAmount: t.principalAmount + t.customerFee,
      changeAmount: 0,
      depositNote: t.status !== 'SUCCESS' ? `STATUS: ${t.status === 'FAILED' ? 'GAGAL' : 'BATAL'}` : undefined,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (principalNum <= 0) {
      toast('Masukkan nominal pokok transaksi terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const combinedNote = [currentMode.label, customerLabel.trim(), notes.trim()]
        .filter(Boolean)
        .join(' · ');

      const res = await recordCashTransaction({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        txDate,
        principalAmount: principalNum,
        customerFee: custFeeNum,
        providerFee: provFeeNum,
        sourceAccountCode: sourceCode,
        destAccountCode: destCode,
        providerRef: providerRef.trim(),
        status,
        notes: combinedNote,
      });

      const receiptTx: CashTransaction = {
        id: res.id,
        ownerId: user.uid,
        txNumber: res.txNumber,
        txDate,
        principalAmount: principalNum,
        customerFee: custFeeNum,
        providerFee: provFeeNum,
        netFee,
        sourceAccountCode: sourceCode,
        destAccountCode: destCode,
        providerRef: providerRef.trim(),
        status,
        notes: combinedNote,
      };

      setCustomerLabel('');
      setProviderRef('');
      setNotes('');
      await refreshData();
      openReceiptForTx(receiptTx, customerLabel.trim() || currentMode.label);
      toast(
        status === 'SUCCESS'
          ? `Transaksi ${res.txNumber} selesai & struk siap dicetak.`
          : `Transaksi ${res.txNumber} dicatat (${status}) tanpa masuk omzet.`
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses transaksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${unitLabels.CASH} — Kasir Layanan Transaksi`}
        subtitle="Kelola tarik tunai, transfer, dan top up e-wallet langsung dengan cetak struk. Nominal pokok tetap terpisah dari pendapatan fee."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={`Kas ${unitLabels.CASH} (1002)`}
          value={formatIDR(accountBalances['1002'])}
          sub="Saldo tunai siap layani"
        />
        <StatCard
          label="Saldo Bank / QRIS (1003)"
          value={formatIDR(accountBalances['1003'])}
          sub="Saldo rekening / EDC"
        />
        <StatCard
          label="Fee Bersih Hari Ini"
          value={formatIDR(todayNetFee)}
          sub={`${todaySuccess.length} transaksi sukses`}
          tone="emerald"
        />
        <StatCard
          label="Perputaran Pokok Hari Ini"
          value={formatIDR(todayPrincipal)}
          sub="Bukan omzet penjualan"
        />
      </div>

      {/* Live Store Counter */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-5 sm:p-6 space-y-5">
          <div>
            <div className="text-xs font-medium text-slate-500 mb-2">Jenis Layanan</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {CASH_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => handleSwitchMode(m.key)}
                  className={`text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                    mode === m.key
                      ? 'border-[#142B46] bg-[#142B46] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                  <div className={`text-[11px] mt-0.5 ${mode === m.key ? 'text-slate-200' : 'text-slate-500'}`}>
                    {m.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Field label="Nominal Pokok (Rp)">
              <MoneyInput value={principal} onValueChange={setPrincipal} required />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NOMINALS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPrincipal(String(n))}
                  className={`rounded-md border px-2.5 py-1 text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                    principalNum === n
                      ? 'border-[#142B46] bg-[#142B46] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {formatNumber(n)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Field label="Fee Pelanggan (Rp)">
                <MoneyInput value={custFee} onValueChange={setCustFee} required />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FEES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCustFee(String(f))}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-mono tabular-nums cursor-pointer ${
                      custFeeNum === f
                        ? 'border-[#16A36A] bg-[#16A36A] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {formatNumber(f)}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Field label="Biaya Provider / Bank (Rp)">
                <MoneyInput value={provFee} onValueChange={setProvFee} required />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROV_FEES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setProvFee(String(f))}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-mono tabular-nums cursor-pointer ${
                      provFeeNum === f
                        ? 'border-[#142B46] bg-[#142B46] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {formatNumber(f)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <Field label="Sumber Dana Keluar">
              <select className={inputCls} value={sourceCode} onChange={(e) => setSourceCode(e.target.value)}>
                {CASH_ACCOUNT_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tujuan Dana Masuk">
              <select className={inputCls} value={destCode} onChange={(e) => setDestCode(e.target.value)}>
                {CASH_ACCOUNT_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nama Pelanggan / Tujuan">
              <input
                className={inputCls}
                placeholder="Mis: Budi / BCA 1234..."
                value={customerLabel}
                onChange={(e) => setCustomerLabel(e.target.value)}
              />
            </Field>
            <Field label="No. Ref Provider / Bank">
              <input
                className={inputCls}
                placeholder="No. referensi / RRN"
                value={providerRef}
                onChange={(e) => setProviderRef(e.target.value)}
              />
            </Field>
            <Field label="Tanggal">
              <input
                type="date"
                className={inputCls}
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Status Transaksi">
              <select
                className={inputCls}
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
              >
                <option value="SUCCESS">Berhasil</option>
                <option value="FAILED">Gagal (tidak masuk omzet)</option>
                <option value="CANCELLED">Dibatalkan</option>
              </select>
            </Field>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-[#142B46]">Ringkasan Kasir</h2>
              <StatusText text={currentMode.label} tone="navy" />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{mode === 'TARIK' ? 'Uang tunai diserahkan ke pelanggan' : 'Saldo dikirim dari akun sumber'}</span>
                <span className="font-mono tabular-nums font-semibold text-[#142B46]">
                  {formatIDR(principalNum)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Fee layanan pelanggan</span>
                <span className="font-mono tabular-nums">{formatIDR(custFeeNum)}</span>
              </div>
              <div className="flex justify-between text-slate-600 pt-2 border-t border-slate-200">
                <span>{mode === 'TARIK' ? 'Total transfer diterima' : 'Total tunai diterima dari pelanggan'}</span>
                <span className="font-mono tabular-nums font-semibold text-base text-[#142B46]">
                  {formatIDR(totalCustomerAmount)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Potongan / biaya provider</span>
                <span className="font-mono">-{formatIDR(provFeeNum)}</span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-slate-100">
                <span className="font-semibold text-[#142B46]">Fee Bersih (Laba Diakui)</span>
                <span className={`font-mono text-lg font-semibold ${netFee < 0 ? 'text-red-700' : 'text-[#16A36A]'}`}>
                  {formatIDR(netFee)}
                </span>
              </div>
            </div>

            <Field label="Catatan Tambahan (Opsional)">
              <input
                className={inputCls}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan singkat transaksi"
              />
            </Field>
          </div>

          <div className="space-y-2">
            <button
              type="submit"
              disabled={submitting || principalNum <= 0}
              className={`${btnEmerald} w-full py-2.5`}
            >
              <Printer className="w-4 h-4" />
              {submitting ? 'Memproses...' : 'Proses Transaksi & Cetak Struk'}
            </button>
            <p className="text-[11px] text-slate-500 text-center">
              Otomatis memisahkan nominal pokok dari pendapatan fee (BR-007).
            </p>
          </div>
        </Card>
      </form>

      {/* History */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#142B46]">Riwayat Transaksi</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                className={`${inputCls} pl-8 py-1.5 text-xs w-48`}
                placeholder="Cari no / ref / catatan..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  ['ALL', 'Semua'],
                  ['SUCCESS', 'Berhasil'],
                  ['OTHER', 'Gagal/Batal'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    statusFilter === k ? 'bg-white text-[#142B46] font-medium shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
        {filteredTx.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi yang sesuai"
            description="Proses transaksi tarik tunai, transfer, atau top up dari panel kasir di atas."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">No / Tanggal</th>
                  <th className="py-2.5 px-3 font-medium">Keterangan &amp; Ref</th>
                  <th className="py-2.5 px-3 font-medium text-right">Pokok</th>
                  <th className="py-2.5 px-3 font-medium text-right">Fee Plg</th>
                  <th className="py-2.5 px-3 font-medium text-right">Biaya Prov</th>
                  <th className="py-2.5 px-3 font-medium text-right">Fee Bersih</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-5 font-medium text-right">Struk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTx.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="text-xs font-mono font-semibold text-[#142B46]">{t.txNumber}</div>
                      <div className="text-[11px] text-slate-500">{formatDateID(t.txDate)}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700">
                      <div>{t.notes || '-'}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {t.sourceAccountCode} → {t.destAccountCode}
                        {t.providerRef ? ` · Ref: ${t.providerRef}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(t.principalAmount)}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(t.customerFee)}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(t.providerFee)}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold text-[#16A36A]">{formatIDR(t.netFee)}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusText
                        text={t.status === 'SUCCESS' ? 'Berhasil' : t.status === 'FAILED' ? 'Gagal' : 'Batal'}
                        tone={t.status === 'SUCCESS' ? 'emerald' : 'red'}
                      />
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openReceiptForTx(t)}
                        className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 inline mr-1" />
                        Struk
                      </button>
                    </td>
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

/* -------------------------------------------------------------------------- */
/*  2. JASA & KONTER — KASIR LAYANAN & KERANJANG ORDER                        */
/* -------------------------------------------------------------------------- */

const LEGAL_STATUSES: ServiceOrderStatus[] = [
  'Baru',
  'Menunggu Dokumen',
  'Diproses',
  'Selesai',
  'Diserahkan',
  'Dibatalkan',
];

interface ServiceCartItem {
  id: string;
  kind: 'SERVICE' | 'PRODUCT';
  productId?: string;
  maxStock?: number;
  name: string;
  qty: number;
  unitPrice: number;
  directCostPerUnit: number;
}

export function EnterServiceView({ unitCode }: { unitCode: 'LEGAL' | 'DIGITAL' }) {
  const { data, user, refreshData, toast, setActiveReceipt, setRoute, unitLabels } = useApp();
  const isLegal = unitCode === 'LEGAL';
  const today = getJakartaToday();

  const [tab, setTab] = useState<'pos' | 'orders'>('pos');
  const [searchCatalog, setSearchCatalog] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [catalogView, setCatalogView] = useState<'ALL' | 'PRODUCTS' | 'SERVICES'>('ALL');
  const [cart, setCart] = useState<ServiceCartItem[]>([]);

  // Quick manual item adder
  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState(isLegal ? '150000' : '2000');
  const [manualCost, setManualCost] = useState(isLegal ? '15000' : '500');
  const [showManualAdder, setShowManualAdder] = useState(false);

  // Checkout state
  const [orderDate, setOrderDate] = useState(today);
  const [targetDate, setTargetDate] = useState(today);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'TUNAI' | 'TRANSFER' | 'QRIS'>('TUNAI');
  const [cashAccountCode, setCashAccountCode] = useState('1001');
  const [paidInput, setPaidInput] = useState('');
  const [docChecklist, setDocChecklist] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Order history filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'OPEN' | 'UNPAID' | 'DONE' | 'CANCELLED'>('ALL');

  // Settle receivable modal
  const [settleTarget, setSettleTarget] = useState<ServiceOrder | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleAccount, setSettleAccount] = useState('1001');
  const [settling, setSettling] = useState(false);
  const [seedingKonter, setSeedingKonter] = useState(false);

  // Reset cart & defaults when switching between Jasa and Konter
  useEffect(() => {
    setCart([]);
    setPaidInput('');
    setDocChecklist('');
    setNotes('');
    setSelectedCategory('ALL');
    setCatalogView('ALL');
    setManualPrice(unitCode === 'LEGAL' ? '150000' : '2000');
    setManualCost(unitCode === 'LEGAL' ? '15000' : '500');
    setOrderFilter('ALL');
  }, [unitCode]);

  const orders = useMemo(
    () => (data?.serviceOrders || []).filter((o) => o.unitCode === unitCode),
    [data, unitCode]
  );

  const productCategories = useMemo(() => {
    if (!data || isLegal) return [];
    const set = new Set<string>();
    for (const c of data.categories) {
      if (c.kind === 'PRODUCT' && c.name.trim()) set.add(c.name.trim());
    }
    for (const p of data.products) {
      if (p.status === 'ACTIVE' && p.categoryName?.trim()) set.add(p.categoryName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data, isLegal]);

  const filteredProducts = useMemo(() => {
    if (!data || isLegal) return [];
    const q = searchCatalog.trim().toLowerCase();
    return data.products.filter((p) => {
      if (p.status !== 'ACTIVE') return false;
      if (selectedCategory !== 'ALL' && (p.categoryName || 'Umum') !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q)
      );
    });
  }, [data, isLegal, searchCatalog, selectedCategory]);

  const catalog = useMemo(
    () =>
      (data?.services || []).filter(
        (s) =>
          s.unitCode === unitCode &&
          s.status === 'ACTIVE' &&
          (!searchCatalog.trim() || s.name.toLowerCase().includes(searchCatalog.trim().toLowerCase()))
      ),
    [data, unitCode, searchCatalog]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter === 'OPEN' && ['Selesai', 'Diserahkan', 'Dibatalkan'].includes(o.status)) return false;
      if (orderFilter === 'UNPAID' && (o.remainingReceivable <= 0 || o.status === 'Dibatalkan')) return false;
      if (orderFilter === 'DONE' && !['Selesai', 'Diserahkan'].includes(o.status)) return false;
      if (orderFilter === 'CANCELLED' && o.status !== 'Dibatalkan') return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.serviceName.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderFilter]);

  if (!data || !user) return null;

  const subtotal = cart.reduce((s, it) => s + it.qty * it.unitPrice, 0);
  const totalDirectCost = cart.reduce((s, it) => s + it.qty * it.directCostPerUnit, 0);
  const estProfit = subtotal - totalDirectCost;
  const rawPaid = paidInput === '' ? subtotal : Math.max(0, Number(paidInput) || 0);
  const appliedPaid = Math.min(subtotal, rawPaid);
  const changeAmount = Math.max(0, rawPaid - subtotal);
  const remaining = Math.max(0, subtotal - appliedPaid);

  const todayOrders = orders.filter((o) => o.orderDate === today && o.status !== 'Dibatalkan');
  const todayRevenue = todayOrders.reduce((s, o) => s + o.totalFee, 0);
  const totalUnpaid = orders
    .filter((o) => o.status !== 'Dibatalkan')
    .reduce((s, o) => s + o.remainingReceivable, 0);
  const activeCount = orders.filter((o) => ['Baru', 'Menunggu Dokumen', 'Diproses'].includes(o.status)).length;

  const handleSeedKonter = async () => {
    setSeedingKonter(true);
    try {
      const res = await seedKonterSampleCatalog({
        ownerId: user.uid,
        existingCategories: data.categories,
        existingProducts: data.products,
        existingServices: data.services,
      });
      await refreshData();
      const total = res.addedProducts + res.addedServices + res.addedCategories + res.updatedImages;
      if (total === 0) {
        toast('Semua contoh produk & jasa Konter beserta gambarnya sudah tersedia.');
      } else {
        toast(`Berhasil sinkron Konter: +${res.addedProducts} produk, +${res.addedServices} jasa, ${res.updatedImages} gambar.`);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memuat contoh Konter.', 'error');
    } finally {
      setSeedingKonter(false);
    }
  };

  const addCatalogItem = (srvId: string, name: string, price: number, cost: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.id === srvId);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x));
      }
      return [...prev, { id: srvId, kind: 'SERVICE', name, qty: 1, unitPrice: price, directCostPerUnit: cost }];
    });
  };

  const addProductItem = (prodId: string, name: string, sellPrice: number, avgCost: number, stock: number) => {
    if (stock <= 0) {
      toast(`Stok ${name} habis.`, 'error');
      return;
    }
    setCart((prev) => {
      const cartId = `prod_${prodId}`;
      const idx = prev.findIndex((x) => x.id === cartId);
      if (idx >= 0) {
        if (prev[idx].qty >= stock) {
          toast(`Stok ${name} tersisa ${stock}.`, 'error');
          return prev;
        }
        return prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1, maxStock: stock } : x));
      }
      return [
        ...prev,
        {
          id: cartId,
          kind: 'PRODUCT',
          productId: prodId,
          maxStock: stock,
          name,
          qty: 1,
          unitPrice: sellPrice,
          directCostPerUnit: avgCost,
        },
      ];
    });
  };

  const handleAddManualItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    const price = Math.max(0, Number(manualPrice) || 0);
    const cost = Math.max(0, Number(manualCost) || 0);
    addCatalogItem(`custom_${Date.now()}`, manualName.trim(), price, cost);
    setManualName('');
    setShowManualAdder(false);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((x) => {
          if (x.id !== id) return x;
          const nextQty = x.qty + delta;
          if (x.kind === 'PRODUCT' && x.maxStock !== undefined && nextQty > x.maxStock) {
            toast(`Stok ${x.name} tersisa ${x.maxStock}.`, 'error');
            return x;
          }
          return { ...x, qty: nextQty };
        })
        .filter((x) => x.qty > 0)
    );
  };

  const openReceipt = (o: ServiceOrder, itemsOverride?: ServiceCartItem[], change = 0) => {
    setActiveReceipt({
      businessName: data.settings.businessName,
      address: data.settings.address,
      phone: data.settings.phone,
      footer: data.settings.receiptFooter,
      paperWidth: data.settings.thermalPaperWidth,
      receiptNumber: o.orderNumber,
      date: formatDateID(o.orderDate),
      unitName: isLegal ? unitLabels.LEGAL : unitLabels.DIGITAL,
      customerName: o.customerName,
      paymentMethod: o.cashAccountCode === '1003' ? 'Transfer / QRIS' : 'Tunai',
      items: itemsOverride
        ? itemsOverride.map((it) => ({
            name: it.name,
            qty: it.qty,
            price: it.unitPrice,
            total: it.qty * it.unitPrice,
          }))
        : [
            {
              name: o.serviceName,
              qty: o.quantity,
              price: o.unitPrice || o.totalFee / Math.max(1, o.quantity),
              total: o.totalFee,
            },
          ],
      subtotal: o.totalFee,
      discount: 0,
      total: o.totalFee,
      paidAmount: o.paidAmount,
      changeAmount: change,
      remainingReceivable: o.remainingReceivable,
    });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      toast('Tambahkan minimal 1 produk atau layanan ke keranjang.', 'error');
      return;
    }
    const cust = customerName.trim() || (isLegal ? 'Pelanggan Jasa' : 'Pelanggan Umum');
    const productItems = cart.filter((c) => c.kind === 'PRODUCT' && c.productId);
    const serviceItems = cart.filter((c) => c.kind === 'SERVICE');
    const productTotal = productItems.reduce((s, c) => s + c.qty * c.unitPrice, 0);
    const serviceTotal = serviceItems.reduce((s, c) => s + c.qty * c.unitPrice, 0);
    const serviceCost = serviceItems.reduce((s, c) => s + c.qty * c.directCostPerUnit, 0);
    const cartSnapshot = [...cart];

    setSubmitting(true);
    try {
      let receiptNo = '';
      let paidForProducts = Math.min(productTotal, appliedPaid);
      let paidForServices = Math.max(0, appliedPaid - paidForProducts);

      if (productItems.length > 0) {
        const sale = await recordPOSSale({
          ownerId: user.uid,
          accounts: data.accounts,
          settings: data.settings,
          products: data.products,
          existingSales: data.sales,
          saleDate: orderDate,
          customerName: cust,
          cart: productItems.map((p) => ({ productId: p.productId!, qty: p.qty })),
          discount: 0,
          paymentMethod,
          cashAccountCode,
          paidAmount: paidForProducts,
          idempotencyKey: generateSafeId('knt'),
          unitCode: 'DIGITAL',
        });
        receiptNo = sale.invoiceNumber;
      }

      if (serviceItems.length > 0) {
        const summaryName =
          serviceItems.length === 1
            ? serviceItems[0].name
            : `${serviceItems.map((c) => `${c.name} (${c.qty}x)`).join(', ')}`;
        const totalQty = serviceItems.reduce((s, c) => s + c.qty, 0);
        const effectiveUnitPrice =
          serviceItems.length === 1 ? serviceItems[0].unitPrice : serviceTotal / Math.max(1, totalQty);

        const res = await recordServiceOrder({
          ownerId: user.uid,
          accounts: data.accounts,
          settings: data.settings,
          unitCode,
          orderDate,
          targetDate,
          customerName: cust,
          serviceName: summaryName,
          quantity: serviceItems.length === 1 ? serviceItems[0].qty : totalQty,
          unitPrice: effectiveUnitPrice,
          directCost: serviceCost,
          paidAmount: paidForServices,
          cashAccountCode,
          status: isLegal ? 'Baru' : serviceTotal - paidForServices > 0 ? 'Diproses' : 'Selesai',
          documentChecklist: docChecklist.trim(),
          notes: [paymentMethod, notes.trim()].filter(Boolean).join(' · '),
        });
        receiptNo = receiptNo ? `${receiptNo} / ${res.orderNumber}` : res.orderNumber;
      }

      const combinedOrder: ServiceOrder = {
        id: 'combined',
        ownerId: user.uid,
        orderNumber: receiptNo || 'ORD',
        orderDate,
        targetDate,
        unitCode,
        customerName: cust,
        serviceName: cartSnapshot.map((c) => `${c.name} (${c.qty}x)`).join(', '),
        quantity: cartSnapshot.reduce((s, c) => s + c.qty, 0),
        totalFee: subtotal,
        directCost: totalDirectCost,
        paidAmount: appliedPaid,
        remainingReceivable: remaining,
        cashAccountCode,
        status: isLegal ? 'Baru' : remaining > 0 ? 'Diproses' : 'Selesai',
        revenueRecognized: true,
      };

      setCart([]);
      setPaidInput('');
      setCustomerName('');
      setDocChecklist('');
      setNotes('');
      await refreshData();
      openReceipt(combinedOrder, cartSnapshot, changeAmount);
      toast(`Transaksi ${receiptNo} berhasil diproses & nota siap dicetak.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses transaksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    const pay = Math.max(0, Number(settleAmount) || 0);
    if (pay <= 0 || pay > settleTarget.remainingReceivable) {
      toast('Nominal pelunasan harus lebih dari 0 dan tidak melebihi sisa piutang.', 'error');
      return;
    }
    setSettling(true);
    try {
      await settleReceivable({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        kind: 'SERVICE',
        docId: settleTarget.id,
        docNumber: settleTarget.orderNumber,
        unitCode,
        currentPaid: settleTarget.paidAmount,
        currentRemaining: settleTarget.remainingReceivable,
        paymentAmount: pay,
        cashAccountCode: settleAccount,
        date: today,
      });
      setSettleTarget(null);
      setSettleAmount('');
      await refreshData();
      toast(`Pembayaran ${formatIDR(pay)} berhasil dicatat untuk ${settleTarget.orderNumber}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses pelunasan.', 'error');
    } finally {
      setSettling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isLegal
            ? `${unitLabels.LEGAL} — Kasir & Kelola Pesanan`
            : `${unitLabels.DIGITAL} — Kasir Print, Scan & Digital`
        }
        subtitle={
          isLegal
            ? 'Proses order jasa langsung dari katalog, terima DP atau lunas, cetak nota, kelola progres, dan lunasi piutang.'
            : 'Pilih layanan cepat ke keranjang, hitung biaya bahan & laba langsung, terima pembayaran, dan cetak nota.'
        }
        action={
          <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('pos')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'pos' ? 'bg-[#142B46] text-white' : 'text-slate-600'
              }`}
            >
              Kasir Order Baru
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'orders' ? 'bg-[#142B46] text-white' : 'text-slate-600'
              }`}
            >
              Daftar Pesanan ({orders.length})
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Order Hari Ini" value={`${todayOrders.length} order`} sub="Tidak termasuk batal" />
        <StatCard label="Omzet Hari Ini" value={formatIDR(todayRevenue)} sub="Diakui secara akrual" tone="emerald" />
        <StatCard label="Piutang Belum Lunas" value={formatIDR(totalUnpaid)} sub="Tagihan DP / sisa bayar" tone={totalUnpaid > 0 ? 'amber' : 'default'} />
        <StatCard label="Dalam Proses" value={`${activeCount} order`} sub="Baru / tunggu dok / proses" />
      </div>

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Product Categories + Full Product Catalog (Konter) + Service Catalog */}
          <div className="lg:col-span-7 space-y-4">
            <Card className="p-4 space-y-3">
              <div className={`grid grid-cols-1 gap-3 ${isLegal ? 'sm:grid-cols-12' : 'sm:grid-cols-12'}`}>
                <div className={isLegal ? 'sm:col-span-8 relative' : 'sm:col-span-5 relative'}>
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className={`${inputCls} pl-9`}
                    placeholder={isLegal ? 'Cari layanan jasa...' : 'Cari produk atau layanan...'}
                    value={searchCatalog}
                    onChange={(e) => setSearchCatalog(e.target.value)}
                  />
                </div>
                {!isLegal && (
                  <div className="sm:col-span-4">
                    <select
                      className={inputCls}
                      aria-label="Kategori Produk"
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                    >
                      <option value="ALL">Semua Kategori Produk</option>
                      {productCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className={isLegal ? 'sm:col-span-4 flex justify-end' : 'sm:col-span-3 flex justify-end'}>
                  <button
                    type="button"
                    onClick={() => setShowManualAdder((v) => !v)}
                    className={`${btnSecondary} w-full`}
                  >
                    <Plus className="w-4 h-4" />
                    Manual
                  </button>
                </div>
              </div>

              {!isLegal && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
                    {(
                      [
                        ['ALL', `Semua (${filteredProducts.length + catalog.length})`],
                        ['PRODUCTS', `Produk (${filteredProducts.length})`],
                        ['SERVICES', `Layanan (${catalog.length})`],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setCatalogView(k)}
                        className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                          catalogView === k ? 'bg-white text-[#142B46] font-medium shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  {!isLegal && (
                    <button
                      type="button"
                      onClick={handleSeedKonter}
                      disabled={seedingKonter}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0D9A3D] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {seedingKonter ? 'Menyinkronkan...' : 'Muat / Sinkron Contoh Konter'}
                    </button>
                  )}
                </div>
              )}

              {(showManualAdder || (isLegal && catalog.length === 0)) && (
                <form
                  onSubmit={handleAddManualItem}
                  className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <Field label="Nama Layanan / Pekerjaan">
                      <input
                        className={inputCls}
                        placeholder={isLegal ? 'Mis: Pendampingan NIB OSS' : 'Mis: Print Warna A4'}
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        required
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Tarif (Rp)">
                      <MoneyInput value={manualPrice} onValueChange={setManualPrice} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Biaya (Rp)">
                      <MoneyInput value={manualCost} onValueChange={setManualCost} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <button type="submit" className={`${btnPrimary} w-full`}>
                      Tambah
                    </button>
                  </div>
                </form>
              )}
            </Card>

            {/* Konter: Produk Section */}
            {!isLegal && (catalogView === 'ALL' || catalogView === 'PRODUCTS') && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#142B46]">
                    <Package className="w-4 h-4 text-[#16A36A]" />
                    <span>
                      Produk{selectedCategory !== 'ALL' ? ` — ${selectedCategory}` : ''} ({filteredProducts.length})
                    </span>
                  </div>
                  {selectedCategory !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('ALL')}
                      className="text-[11px] font-medium text-[#142B46] hover:underline cursor-pointer"
                    >
                      Tampilkan semua kategori
                    </button>
                  )}
                </div>

                {filteredProducts.length === 0 ? (
                  <Card>
                    <EmptyState
                      title="Tidak ada produk ditemukan"
                      description={
                        data.products.length === 0
                          ? 'Belum ada produk di master data. Tambahkan produk beserta kategorinya terlebih dahulu.'
                          : 'Tidak ada produk aktif yang cocok dengan filter kategori atau kata kunci.'
                      }
                      action={
                        data.products.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={handleSeedKonter}
                              disabled={seedingKonter}
                              className={btnEmerald}
                            >
                              <Sparkles className="w-4 h-4" />
                              {seedingKonter ? 'Menyinkronkan...' : 'Muat Contoh Konter'}
                            </button>
                            <button type="button" onClick={() => setRoute('products')} className={btnSecondary}>
                              Buka Produk &amp; Jasa
                            </button>
                          </div>
                        ) : undefined
                      }
                    />
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredProducts.map((p) => {
                      const inCart = cart.find((c) => c.id === `prod_${p.id}`);
                      const outOfStock = p.stock <= 0;
                      const lowStock = p.stock > 0 && p.stock <= p.minStock;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            addProductItem(p.id, p.name, p.sellPrice, p.avgCost, p.stock)
                          }
                          disabled={outOfStock}
                          className={`text-left bg-white rounded-xl border overflow-hidden transition-colors flex flex-col ${
                            outOfStock
                              ? 'border-slate-200 opacity-60 cursor-not-allowed'
                              : inCart
                              ? 'border-[#16A36A] ring-1 ring-[#16A36A]/30 cursor-pointer'
                              : 'border-slate-200/90 hover:border-[#142B46] cursor-pointer'
                          }`}
                        >
                          {safeImageUrl(p.imageUrl) && (
                            <div className="aspect-[4/3] w-full bg-slate-50 border-b border-slate-100 overflow-hidden">
                              <img
                                src={safeImageUrl(p.imageUrl)}
                                alt={p.name}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            </div>
                          )}
                          <div className="p-3.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[11px] font-medium text-slate-500 truncate">
                                  {p.categoryName || 'Umum'}
                                </div>
                                {inCart && (
                                  <span className="text-xs font-mono font-semibold text-[#16A36A] shrink-0">
                                    {inCart.qty}×
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-sm font-semibold text-[#142B46] leading-snug line-clamp-2">
                                {p.name}
                              </div>
                              <div className="mt-1 flex items-center justify-between text-[11px]">
                                <span className="font-mono text-slate-500">{p.sku}</span>
                                <span
                                  className={`font-mono font-medium ${
                                    outOfStock
                                      ? 'text-red-700'
                                      : lowStock
                                      ? 'text-amber-700'
                                      : 'text-[#16A36A]'
                                  }`}
                                >
                                  {outOfStock ? 'Habis' : `Stok ${p.stock}`}
                                </span>
                              </div>
                            </div>
                            <div className="mt-3 flex items-baseline justify-between">
                              <span className="text-sm font-mono font-semibold text-[#142B46] tabular-nums">
                                {formatIDR(p.sellPrice)}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                HPP {formatIDR(p.avgCost)}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Layanan Section */}
            {(isLegal || catalogView === 'ALL' || catalogView === 'SERVICES') && catalog.length > 0 && (
              <div className="space-y-2.5">
                {!isLegal && (
                  <div className="text-xs font-semibold text-[#142B46] px-0.5">
                    Layanan {unitLabels.DIGITAL} ({catalog.length})
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {catalog.map((s) => {
                    const inCart = cart.find((c) => c.id === s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => addCatalogItem(s.id, s.name, s.standardRate, s.directCostEstimate)}
                        className={`text-left bg-white rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                          inCart
                            ? 'border-[#16A36A] ring-1 ring-[#16A36A]/30'
                            : 'border-slate-200/90 hover:border-[#142B46]'
                        }`}
                      >
                        {safeImageUrl(s.imageUrl) && (
                          <div className="aspect-[4/3] w-full bg-slate-50 border-b border-slate-100 overflow-hidden">
                            <img
                              src={safeImageUrl(s.imageUrl)}
                              alt={s.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          </div>
                        )}
                        <div className="p-3.5 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-sm font-semibold text-[#142B46] leading-snug">{s.name}</div>
                              {inCart && (
                                <span className="text-xs font-mono font-semibold text-[#16A36A] shrink-0">
                                  {inCart.qty}×
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              {s.unitLabel || (isLegal ? 'paket' : 'job')}
                              {s.estimatedTime ? ` · Est. ${s.estimatedTime}` : ''}
                            </div>
                          </div>
                          <div className="mt-3 flex items-baseline justify-between">
                            <span className="text-sm font-mono font-semibold text-[#142B46] tabular-nums">
                              {formatIDR(s.standardRate)}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                              Biaya {formatIDR(s.directCostEstimate)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Order Cart & Payment Counter */}
          <Card className="lg:col-span-5 p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-[#142B46]">Keranjang Layanan</h2>
              <span className="text-xs text-slate-500">{cart.reduce((s, c) => s + c.qty, 0)} item</span>
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Klik layanan dari katalog atau tambahkan layanan manual untuk mulai transaksi.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
                {cart.map((it) => (
                  <div key={it.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-medium text-slate-900">{it.name}</div>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((x) => x.id !== it.id))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Hapus layanan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-slate-200 rounded-md">
                        <button
                          type="button"
                          onClick={() => updateCartQty(it.id, -1)}
                          className="p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-mono tabular-nums">{it.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(it.id, 1)}
                          className="p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="w-28">
                        {it.kind === 'PRODUCT' ? (
                          <div className="w-full rounded border border-slate-100 bg-slate-50 px-2 py-1 text-xs font-mono text-right text-slate-600 tabular-nums">
                            {formatIDR(it.unitPrice)}
                          </div>
                        ) : (
                          <MoneyInput
                            value={it.unitPrice}
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs text-right"
                            onValueChange={(val) =>
                              setCart((prev) =>
                                prev.map((x) => (x.id === it.id ? { ...x, unitPrice: Number(val) || 0 } : x))
                              )
                            }
                          />
                        )}
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#142B46] tabular-nums w-24 text-right">
                        {formatIDR(it.qty * it.unitPrice)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCheckout} className="space-y-3 pt-3 border-t border-slate-100">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tanggal Order">
                  <input type="date" className={inputCls} value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
                </Field>
                {isLegal ? (
                  <Field label="Target Selesai">
                    <input type="date" className={inputCls} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                  </Field>
                ) : (
                  <Field label="Pelanggan">
                    <input
                      list="service-customer-list"
                      className={inputCls}
                      placeholder="Umum / nama"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                  </Field>
                )}
              </div>

              {isLegal && (
                <>
                  <Field label="Nama Pelanggan">
                    <input
                      list="service-customer-list"
                      className={inputCls}
                      placeholder="Pilih atau ketik nama pelanggan"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Checklist Dokumen (tanpa password)" hint="Contoh: KTP, KK, email aktif">
                    <input className={inputCls} value={docChecklist} onChange={(e) => setDocChecklist(e.target.value)} />
                  </Field>
                </>
              )}

              <datalist id="service-customer-list">
                {data.customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Metode Pembayaran">
                  <select
                    className={inputCls}
                    value={paymentMethod}
                    onChange={(e) => {
                      const m = e.target.value as 'TUNAI' | 'TRANSFER' | 'QRIS';
                      setPaymentMethod(m);
                      setCashAccountCode(m === 'TUNAI' ? '1001' : '1003');
                    }}
                  >
                    <option value="TUNAI">Tunai</option>
                    <option value="TRANSFER">Transfer Bank</option>
                    <option value="QRIS">QRIS</option>
                  </select>
                </Field>
                <Field label="Akun Penerima">
                  <select className={inputCls} value={cashAccountCode} onChange={(e) => setCashAccountCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.code} · {o.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="space-y-1.5">
                <Field label="Jumlah Bayar / DP (Rp)" hint="Kosong = Lunas penuh">
                  <MoneyInput placeholder={String(subtotal)} value={paidInput} onValueChange={setPaidInput} />
                </Field>
                {subtotal > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaidInput(String(subtotal))}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Lunas
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidInput(String(Math.round(subtotal / 2)))}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      DP 50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidInput('0')}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Bayar Nanti
                    </button>
                  </div>
                )}
              </div>

              <Field label="Catatan (Opsional)">
                <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan pengerjaan" />
              </Field>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Estimasi Biaya Langsung</span>
                  <span className="font-mono">{formatIDR(totalDirectCost)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimasi Laba Kotor</span>
                  <span className="font-mono text-[#16A36A]">{formatIDR(estProfit)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-[#142B46] pt-1">
                  <span>Total Tagihan</span>
                  <span className="font-mono">{formatIDR(subtotal)}</span>
                </div>
                {changeAmount > 0 && (
                  <div className="flex justify-between text-[#16A36A] font-medium">
                    <span>Kembalian</span>
                    <span className="font-mono">{formatIDR(changeAmount)}</span>
                  </div>
                )}
                {remaining > 0 && (
                  <div className="flex justify-between text-amber-700 font-medium">
                    <span>Menjadi Piutang Usaha</span>
                    <span className="font-mono">{formatIDR(remaining)}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className={`${btnEmerald} w-full py-2.5`}
              >
                <Printer className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Proses Order & Cetak Nota'}
              </button>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                className={`${inputCls} pl-8 py-1.5 text-xs w-56`}
                placeholder="Cari no order / pelanggan..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
              />
            </div>
            <div className="inline-flex flex-wrap p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  ['ALL', 'Semua'],
                  ['OPEN', 'Proses'],
                  ['UNPAID', 'Piutang'],
                  ['DONE', 'Selesai'],
                  ['CANCELLED', 'Batal'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOrderFilter(k)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    orderFilter === k ? 'bg-white text-[#142B46] font-medium shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState
              title="Belum ada pesanan yang sesuai"
              description="Gunakan tab Kasir Order Baru untuk menerima order pelanggan langsung."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">No / Tanggal</th>
                    <th className="py-2.5 px-3 font-medium">Pelanggan &amp; Layanan</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total</th>
                    <th className="py-2.5 px-3 font-medium text-right">Piutang</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="text-xs font-mono font-semibold text-[#142B46]">{o.orderNumber}</div>
                        <div className="text-[11px] text-slate-500">{formatDateID(o.orderDate)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs font-medium text-slate-900">{o.serviceName}</div>
                        <div className="text-[11px] text-slate-500">
                          {o.customerName}
                          {o.documentChecklist ? ` · Dok: ${o.documentChecklist}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold">{formatIDR(o.totalFee)}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right text-amber-700">
                        {o.remainingReceivable > 0 ? formatIDR(o.remainingReceivable) : 'Lunas'}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          value={o.status}
                          onChange={async (e) => {
                            await updateServiceOrderStatus(user.uid, o, e.target.value as ServiceOrderStatus);
                            await refreshData();
                            toast(`Status ${o.orderNumber} diperbarui.`);
                          }}
                        >
                          {LEGAL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-3">
                        {o.remainingReceivable > 0 && o.status !== 'Dibatalkan' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSettleTarget(o);
                              setSettleAmount(String(o.remainingReceivable));
                              setSettleAccount(o.cashAccountCode || '1001');
                            }}
                            className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5 inline mr-1" />
                            Lunasi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openReceipt(o)}
                          className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 inline mr-1" />
                          Nota
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Quick Receivable Settlement Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSettle}
            className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-[#142B46]">Pelunasan {settleTarget.orderNumber}</h3>
            <p className="text-xs text-slate-600">
              Pelanggan: <strong>{settleTarget.customerName}</strong> · Sisa piutang:{' '}
              <strong className="font-mono text-amber-700">{formatIDR(settleTarget.remainingReceivable)}</strong>
            </p>
            <Field label="Nominal Pembayaran (Rp)">
              <MoneyInput value={settleAmount} onValueChange={setSettleAmount} required />
            </Field>
            <Field label="Akun Penerima">
              <select className={inputCls} value={settleAccount} onChange={(e) => setSettleAccount(e.target.value)}>
                {CASH_ACCOUNT_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSettleTarget(null)} className={btnSecondary}>
                Batal
              </button>
              <button type="submit" disabled={settling} className={btnEmerald}>
                {settling ? 'Memproses...' : 'Terima Pembayaran'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. SEWA BAJU — KASIR PENYEWAAN & PENGEMBALIAN                             */
/* -------------------------------------------------------------------------- */

const RENTAL_ITEM_STATUSES: RentalItem['status'][] = [
  'Tersedia',
  'Dipesan',
  'Disewa',
  'Perawatan',
  'Rusak',
];

export function EnterCostumeView() {
  const { data, user, refreshData, toast, setActiveReceipt, unitLabels } = useApp();
  const today = getJakartaToday();

  const [tab, setTab] = useState<'pos' | 'orders' | 'items'>('pos');
  const [searchItem, setSearchItem] = useState('');
  const [searchOrder, setSearchOrder] = useState('');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'ACTIVE' | 'OVERDUE' | 'UNPAID' | 'RETURNED'>('ALL');

  // Item form
  const [showItemForm, setShowItemForm] = useState(false);
  const [iCode, setICode] = useState('');
  const [iName, setIName] = useState('');
  const [iSize, setISize] = useState('M (5-6 th)');
  const [iPurchase, setIPurchase] = useState('250000');
  const [iPrice, setIPrice] = useState('75000');
  const [iDeposit, setIDeposit] = useState('100000');

  // Booking checkout form
  const [bItemId, setBItemId] = useState('');
  const [bCustomer, setBCustomer] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bStart, setBStart] = useState(today);
  const [bEnd, setBEnd] = useState(today);
  const [bFee, setBFee] = useState('75000');
  const [bDeposit, setBDeposit] = useState('100000');
  const [bPaid, setBPaid] = useState('75000');
  const [bPayMethod, setBPayMethod] = useState<'TUNAI' | 'TRANSFER' | 'QRIS'>('TUNAI');
  const [bAccount, setBAccount] = useState('1001');
  const [submitting, setSubmitting] = useState(false);

  // Return modal
  const [returnTarget, setReturnTarget] = useState<RentalOrder | null>(null);
  const [retCond, setRetCond] = useState('Baik / lengkap');
  const [retLate, setRetLate] = useState('0');
  const [retDamage, setRetDamage] = useState('0');
  const [retItemStatus, setRetItemStatus] = useState<RentalItem['status']>('Tersedia');

  // Settle receivable modal
  const [settleTarget, setSettleTarget] = useState<RentalOrder | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleAccount, setSettleAccount] = useState('1001');

  const heldDepositTotal = useMemo(
    () =>
      (data?.rentalOrders || [])
        .filter((o) => o.depositStatus === 'HELD')
        .reduce((s, o) => s + o.depositAmount, 0),
    [data]
  );

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = searchItem.trim().toLowerCase();
    return data.rentalItems.filter(
      (it) =>
        !q ||
        it.name.toLowerCase().includes(q) ||
        it.code.toLowerCase().includes(q) ||
        it.size.toLowerCase().includes(q)
    );
  }, [data, searchItem]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    const q = searchOrder.trim().toLowerCase();
    return data.rentalOrders.filter((r) => {
      const overdue = !['Dikembalikan', 'Dibatalkan'].includes(r.status) && r.endDate < today;
      if (orderFilter === 'ACTIVE' && ['Dikembalikan', 'Dibatalkan'].includes(r.status)) return false;
      if (orderFilter === 'OVERDUE' && !overdue) return false;
      if (orderFilter === 'UNPAID' && ((r.remainingReceivable || 0) <= 0 || r.status === 'Dibatalkan')) return false;
      if (orderFilter === 'RETURNED' && r.status !== 'Dikembalikan') return false;
      if (!q) return true;
      return (
        r.orderNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.rentalItemName || '').toLowerCase().includes(q)
      );
    });
  }, [data, searchOrder, orderFilter, today]);

  if (!data || !user) return null;

  const selectedItem = data.rentalItems.find((i) => i.id === bItemId);
  const rentalDays = (() => {
    const s = new Date(bStart);
    const e = new Date(bEnd);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    return Number.isFinite(diff) && diff >= 0 ? diff + 1 : 1;
  })();

  const bFeeNum = Math.max(0, Number(bFee) || 0);
  const bDepositNum = Math.max(0, Number(bDeposit) || 0);
  const bPaidNum = Math.min(bFeeNum, Math.max(0, Number(bPaid) || 0));
  const bRemaining = Math.max(0, bFeeNum - bPaidNum);
  const totalCashInNow = bPaidNum + bDepositNum;

  const availableCount = data.rentalItems.filter((i) => i.status === 'Tersedia').length;
  const activeOrdersCount = data.rentalOrders.filter(
    (o) => !['Dikembalikan', 'Dibatalkan'].includes(o.status)
  ).length;
  const rentalReceivables = data.rentalOrders
    .filter((o) => o.status !== 'Dibatalkan')
    .reduce((s, o) => s + (o.remainingReceivable || 0), 0);

  const retPenaltyTotal = (Number(retLate) || 0) + (Number(retDamage) || 0);
  const retHeld = returnTarget && returnTarget.depositStatus === 'HELD' ? returnTarget.depositAmount : 0;
  const retRefundPreview = Math.max(0, retHeld - retPenaltyTotal);
  const retExtraDuePreview = Math.max(0, retPenaltyTotal - retHeld);

  const openRentalReceipt = (r: RentalOrder) => {
    setActiveReceipt({
      businessName: data.settings.businessName,
      address: data.settings.address,
      phone: data.settings.phone,
      footer: data.settings.receiptFooter,
      paperWidth: data.settings.thermalPaperWidth,
      receiptNumber: r.orderNumber,
      date: formatDateID(r.startDate),
      unitName: unitLabels.COSTUME,
      customerName: `${r.customerName}${r.customerPhone ? ` (${r.customerPhone})` : ''}`,
      paymentMethod: r.cashAccountCode === '1003' ? 'Transfer / QRIS' : 'Tunai',
      items: [
        {
          name: `${r.rentalItemName} (${formatDateID(r.startDate)} – ${formatDateID(r.endDate)})`,
          qty: 1,
          price: r.rentalFee,
          total: r.rentalFee,
        },
        ...(r.depositAmount > 0
          ? [{ name: 'Deposit Jaminan (Titipan)', qty: 1, price: r.depositAmount, total: r.depositAmount }]
          : []),
      ],
      subtotal: r.rentalFee + r.depositAmount,
      discount: 0,
      total: r.rentalFee + r.depositAmount,
      paidAmount: (r.paidAmount || 0) + r.depositAmount,
      changeAmount: 0,
      remainingReceivable: r.remainingReceivable || 0,
      depositNote:
        r.depositAmount > 0
          ? `Deposit ${formatIDR(r.depositAmount)} dikembalikan saat kostum kembali baik.`
          : undefined,
    });
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iName.trim()) return;
    await saveRentalItem(user.uid, {
      code: iCode.trim() || `CST-${data.rentalItems.length + 1}`,
      name: iName.trim(),
      size: iSize.trim(),
      categoryName: 'Baju Adat Anak',
      purchaseCost: Math.max(0, Number(iPurchase) || 0),
      rentalPrice: Math.max(0, Number(iPrice) || 0),
      defaultDeposit: Math.max(0, Number(iDeposit) || 0),
      condition: 'Baik',
      status: 'Tersedia',
    });
    setShowItemForm(false);
    setIName('');
    await refreshData();
    toast('Koleksi baju adat berhasil ditambahkan.');
  };

  const handleSelectItem = (it: RentalItem) => {
    setBItemId(it.id);
    setBFee(String(it.rentalPrice));
    setBPaid(String(it.rentalPrice));
    setBDeposit(String(it.defaultDeposit || 100000));
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      toast('Pilih koleksi kostum dari katalog terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordRentalBooking({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        existingOrders: data.rentalOrders,
        rentalItem: selectedItem,
        customerName: bCustomer.trim(),
        customerPhone: bPhone.trim(),
        startDate: bStart,
        endDate: bEnd,
        rentalFee: bFeeNum,
        depositAmount: bDepositNum,
        paidAmount: bPaidNum,
        cashAccountCode: bAccount,
        notes: bPayMethod,
      });

      const receiptOrder: RentalOrder = {
        id: res.id,
        ownerId: user.uid,
        orderNumber: res.orderNumber,
        rentalItemId: selectedItem.id,
        rentalItemName: selectedItem.name,
        customerName: bCustomer.trim(),
        customerPhone: bPhone.trim(),
        startDate: bStart,
        endDate: bEnd,
        rentalFee: bFeeNum,
        depositAmount: bDepositNum,
        depositStatus: bDepositNum > 0 ? 'HELD' : 'NONE',
        lateFee: 0,
        damageFee: 0,
        paidAmount: bPaidNum,
        remainingReceivable: bRemaining,
        cashAccountCode: bAccount,
        status: 'Dipesan',
      };

      setBCustomer('');
      setBPhone('');
      setBItemId('');
      await refreshData();
      openRentalReceipt(receiptOrder);
      toast(`Booking ${res.orderNumber} tersimpan & nota sewa siap dicetak.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat booking.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!returnTarget) return;
    try {
      await returnRentalOrder({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        order: returnTarget,
        returnDate: today,
        returnCondition: retCond,
        lateFee: Math.max(0, Number(retLate) || 0),
        damageFee: Math.max(0, Number(retDamage) || 0),
        cashAccountCode: returnTarget.cashAccountCode || '1001',
        newItemStatus: retItemStatus,
      });
      setReturnTarget(null);
      setRetLate('0');
      setRetDamage('0');
      await refreshData();
      toast('Pengembalian selesai & deposit telah diselesaikan.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses pengembalian.', 'error');
    }
  };

  const handleSettleRental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    const pay = Math.max(0, Number(settleAmount) || 0);
    const currentRem = settleTarget.remainingReceivable || 0;
    if (pay <= 0 || pay > currentRem) {
      toast('Nominal pelunasan harus valid dan tidak melebihi sisa piutang.', 'error');
      return;
    }
    try {
      await settleReceivable({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        kind: 'RENTAL',
        docId: settleTarget.id,
        docNumber: settleTarget.orderNumber,
        unitCode: 'COSTUME',
        currentPaid: settleTarget.paidAmount || 0,
        currentRemaining: currentRem,
        paymentAmount: pay,
        cashAccountCode: settleAccount,
        date: today,
      });
      setSettleTarget(null);
      setSettleAmount('');
      await refreshData();
      toast(`Pelunasan ${formatIDR(pay)} untuk ${settleTarget.orderNumber} berhasil.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses pelunasan.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${unitLabels.COSTUME} — Kasir & Kelola Penyewaan`}
        subtitle="Pilih koleksi dari katalog, cek bentrok jadwal otomatis, terima bayar sewa + deposit jaminan (2002), cetak nota, dan proses pengembalian."
        action={
          <button
            type="button"
            onClick={() => {
              setTab('items');
              setICode(`CST-${String(data.rentalItems.length + 1).padStart(3, '0')}`);
              setShowItemForm(true);
            }}
            className={btnEmerald}
          >
            <Plus className="w-4 h-4" />
            Tambah Koleksi
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Koleksi Tersedia" value={`${availableCount} / ${data.rentalItems.length} set`} sub="Siap disewakan" />
        <StatCard label="Deposit Dititipkan (2002)" value={formatIDR(heldDepositTotal)} sub="Kewajiban — bukan omzet" tone="amber" />
        <StatCard label="Sewa Aktif" value={`${activeOrdersCount} order`} sub="Dicegah dari jadwal bentrok" />
        <StatCard label="Piutang Sewa" value={formatIDR(rentalReceivables)} sub="Sisa sewa belum lunas" tone={rentalReceivables > 0 ? 'amber' : 'default'} />
      </div>

      <div className="inline-flex flex-wrap p-1 bg-white border border-slate-200 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('pos')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'pos' ? 'bg-[#142B46] text-white' : 'text-slate-600'
          }`}
        >
          Kasir Sewa Baru
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'orders' ? 'bg-[#142B46] text-white' : 'text-slate-600'
          }`}
        >
          Transaksi &amp; Kembali ({data.rentalOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('items')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'items' ? 'bg-[#142B46] text-white' : 'text-slate-600'
          }`}
        >
          Katalog Koleksi ({data.rentalItems.length})
        </button>
      </div>

      {showItemForm && tab === 'items' && (
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[#142B46] mb-4">Tambah Koleksi Baju Adat</h2>
          <form onSubmit={handleSaveItem} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Kode Koleksi"><input className={inputCls} value={iCode} onChange={(e) => setICode(e.target.value)} /></Field>
            <Field label="Nama Koleksi"><input className={inputCls} value={iName} onChange={(e) => setIName(e.target.value)} required placeholder="Baju Adat Bali Anak" /></Field>
            <Field label="Ukuran"><input className={inputCls} value={iSize} onChange={(e) => setISize(e.target.value)} /></Field>
            <Field label="Harga Perolehan (Rp)"><MoneyInput value={iPurchase} onValueChange={setIPurchase} /></Field>
            <Field label="Tarif Sewa (Rp)"><MoneyInput value={iPrice} onValueChange={setIPrice} /></Field>
            <Field label="Deposit Standar (Rp)"><MoneyInput value={iDeposit} onValueChange={setIDeposit} /></Field>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowItemForm(false)} className={btnSecondary}>Batal</button>
              <button type="submit" className={btnPrimary}>Simpan Koleksi</button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Date Picker + Searchable Costume Grid */}
          <div className="lg:col-span-7 space-y-4">
            <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Field label="Tanggal Mulai Sewa">
                <input type="date" className={inputCls} value={bStart} onChange={(e) => setBStart(e.target.value)} />
              </Field>
              <Field label="Tanggal Kembali">
                <input type="date" className={inputCls} value={bEnd} onChange={(e) => setBEnd(e.target.value)} />
              </Field>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className={`${inputCls} pl-9`}
                  placeholder="Cari kostum..."
                  value={searchItem}
                  onChange={(e) => setSearchItem(e.target.value)}
                />
              </div>
            </Card>

            {filteredItems.length === 0 ? (
              <Card>
                <EmptyState
                  title="Belum ada koleksi kostum"
                  description="Tambahkan baju adat atau perlengkapan acara terlebih dahulu agar dapat disewakan langsung."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setTab('items');
                        setICode(`CST-${String(data.rentalItems.length + 1).padStart(3, '0')}`);
                        setShowItemForm(true);
                      }}
                      className={btnPrimary}
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Koleksi
                    </button>
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredItems.map((it) => {
                  const conflict =
                    bEnd >= bStart
                      ? hasBookingConflict(data.rentalOrders, it.id, bStart, bEnd)
                      : null;
                  const unavailable = !!conflict || it.status === 'Perawatan' || it.status === 'Rusak';
                  const selected = bItemId === it.id;

                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => handleSelectItem(it)}
                      disabled={unavailable}
                      className={`text-left bg-white rounded-xl border p-4 transition-colors ${
                        unavailable
                          ? 'border-slate-200 opacity-60 cursor-not-allowed'
                          : selected
                          ? 'border-[#16A36A] ring-1 ring-[#16A36A]/40 cursor-pointer'
                          : 'border-slate-200/90 hover:border-[#142B46] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[11px] font-mono text-slate-500">{it.code}</div>
                        <StatusText
                          text={conflict ? 'Bentrok' : it.status === 'Perawatan' || it.status === 'Rusak' ? it.status : 'Siap'}
                          tone={conflict || it.status === 'Rusak' ? 'red' : it.status === 'Perawatan' ? 'amber' : 'emerald'}
                        />
                      </div>
                      <div className="mt-1 text-sm font-semibold text-[#142B46]">{it.name}</div>
                      <div className="text-[11px] text-slate-500">{it.size}</div>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-sm font-mono font-semibold text-[#142B46] tabular-nums">
                          {formatIDR(it.rentalPrice)}
                        </span>
                        <span className="text-[11px] font-mono text-amber-700 tabular-nums">
                          Dep {formatIDR(it.defaultDeposit || 0)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Rental Checkout Panel */}
          <Card className="lg:col-span-5 p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-[#142B46]">Checkout Sewa &amp; Deposit</h2>
              <span className="text-xs text-slate-500">{rentalDays} hari</span>
            </div>

            {selectedItem ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#142B46]">{selectedItem.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {selectedItem.code} · {selectedItem.size} · {formatDateID(bStart)} – {formatDateID(bEnd)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBItemId('')}
                  className="text-xs text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  Ganti
                </button>
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-500 rounded-lg border border-dashed border-slate-200">
                Pilih kostum yang tersedia di sebelah kiri.
              </div>
            )}

            <form onSubmit={handleBook} className="space-y-3">
              <Field label="Nama Penyewa">
                <input
                  list="rental-customer-list"
                  className={inputCls}
                  value={bCustomer}
                  onChange={(e) => setBCustomer(e.target.value)}
                  placeholder="Pilih atau ketik nama penyewa"
                  required
                />
              </Field>
              <datalist id="rental-customer-list">
                {data.customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <Field label="No. HP / WhatsApp">
                <input className={inputCls} value={bPhone} onChange={(e) => setBPhone(e.target.value)} placeholder="08..." />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Tarif Sewa (Rp)">
                  <MoneyInput value={bFee} onValueChange={setBFee} />
                </Field>
                <Field label="Deposit Jaminan (Rp)" hint="Kewajiban 2002">
                  <MoneyInput value={bDeposit} onValueChange={setBDeposit} />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Metode Pembayaran">
                  <select
                    className={inputCls}
                    value={bPayMethod}
                    onChange={(e) => {
                      const m = e.target.value as 'TUNAI' | 'TRANSFER' | 'QRIS';
                      setBPayMethod(m);
                      setBAccount(m === 'TUNAI' ? '1001' : '1003');
                    }}
                  >
                    <option value="TUNAI">Tunai</option>
                    <option value="TRANSFER">Transfer Bank</option>
                    <option value="QRIS">QRIS</option>
                  </select>
                </Field>
                <Field label="Akun Penerima">
                  <select className={inputCls} value={bAccount} onChange={(e) => setBAccount(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.code} · {o.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="space-y-1.5">
                <Field label="Jumlah Bayar Sewa (Rp)" hint="Deposit dibayar penuh terpisah">
                  <MoneyInput value={bPaid} onValueChange={setBPaid} />
                </Field>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBPaid(String(bFeeNum))}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Sewa Lunas
                  </button>
                  <button
                    type="button"
                    onClick={() => setBPaid(String(Math.round(bFeeNum / 2)))}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    DP 50%
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Bayar Sewa</span>
                  <span className="font-mono">{formatIDR(bPaidNum)}</span>
                </div>
                <div className="flex justify-between text-amber-700">
                  <span>Deposit Jaminan (Titipan)</span>
                  <span className="font-mono">{formatIDR(bDepositNum)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-[#142B46] pt-1">
                  <span>Total Kas Masuk Sekarang</span>
                  <span className="font-mono">{formatIDR(totalCashInNow)}</span>
                </div>
                {bRemaining > 0 && (
                  <div className="flex justify-between text-amber-700 font-medium">
                    <span>Sisa Piutang Sewa</span>
                    <span className="font-mono">{formatIDR(bRemaining)}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedItem}
                className={`${btnEmerald} w-full py-2.5`}
              >
                <Printer className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Proses Sewa & Cetak Nota'}
              </button>
            </form>
          </Card>
        </div>
      ) : tab === 'orders' ? (
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                className={`${inputCls} pl-8 py-1.5 text-xs w-56`}
                placeholder="Cari no / penyewa / kostum..."
                value={searchOrder}
                onChange={(e) => setSearchOrder(e.target.value)}
              />
            </div>
            <div className="inline-flex flex-wrap p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  ['ALL', 'Semua'],
                  ['ACTIVE', 'Aktif'],
                  ['OVERDUE', 'Terlambat'],
                  ['UNPAID', 'Piutang'],
                  ['RETURNED', 'Kembali'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOrderFilter(k)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    orderFilter === k ? 'bg-white text-[#142B46] font-medium shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi sewa yang sesuai"
              description="Gunakan tab Kasir Sewa Baru untuk membuat penyewaan langsung."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">No / Koleksi</th>
                    <th className="py-2.5 px-3 font-medium">Penyewa</th>
                    <th className="py-2.5 px-3 font-medium">Periode</th>
                    <th className="py-2.5 px-3 font-medium text-right">Sewa / Piutang</th>
                    <th className="py-2.5 px-3 font-medium text-right">Deposit</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((r) => {
                    const overdue = !['Dikembalikan', 'Dibatalkan'].includes(r.status) && r.endDate < today;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <div className="text-xs font-mono font-semibold text-[#142B46]">{r.orderNumber}</div>
                          <div className="text-[11px] text-slate-600">{r.rentalItemName}</div>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {r.customerName}
                          <div className="text-[11px] text-slate-500">{r.customerPhone}</div>
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          {formatDateID(r.startDate)} – {formatDateID(r.endDate)}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">
                          <div>{formatIDR(r.rentalFee)}</div>
                          {(r.remainingReceivable || 0) > 0 && (
                            <div className="text-[10px] text-amber-700">Sisa {formatIDR(r.remainingReceivable || 0)}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">
                          {formatIDR(r.depositAmount)}
                          <div className="text-[10px] text-slate-500">
                            {r.depositStatus === 'HELD'
                              ? 'Ditahan'
                              : r.depositStatus === 'REFUNDED'
                              ? 'Dikembalikan'
                              : r.depositStatus === 'APPLIED'
                              ? 'Dipotong denda'
                              : '-'}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusText
                            text={overdue ? 'Terlambat' : r.status}
                            tone={overdue ? 'red' : r.status === 'Dikembalikan' ? 'emerald' : 'navy'}
                          />
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap space-x-2.5">
                          {r.status === 'Dipesan' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateRentalOrderStatus(user.uid, r, 'Disewa', 'Disewa');
                                await refreshData();
                                toast(`${r.orderNumber} diserahkan ke penyewa.`);
                              }}
                              className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 inline mr-0.5" />
                              Serahkan
                            </button>
                          )}
                          {(r.remainingReceivable || 0) > 0 && r.status !== 'Dibatalkan' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleTarget(r);
                                setSettleAmount(String(r.remainingReceivable || 0));
                                setSettleAccount(r.cashAccountCode || '1001');
                              }}
                              className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                            >
                              Lunasi
                            </button>
                          )}
                          {!['Dikembalikan', 'Dibatalkan'].includes(r.status) && (
                            <button
                              type="button"
                              onClick={() => setReturnTarget(r)}
                              className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer"
                            >
                              Kembali
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openRentalReceipt(r)}
                            className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {data.rentalItems.length === 0 ? (
            <EmptyState
              title="Belum ada koleksi kostum"
              description="Klik tombol Tambah Koleksi untuk mendaftarkan baju adat anak dan perlengkapan acara."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">Kode / Nama</th>
                    <th className="py-2.5 px-3 font-medium">Ukuran</th>
                    <th className="py-2.5 px-3 font-medium text-right">Harga Sewa</th>
                    <th className="py-2.5 px-3 font-medium text-right">Deposit</th>
                    <th className="py-2.5 px-5 font-medium">Status Koleksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rentalItems.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="text-xs font-medium text-slate-900">{it.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{it.code}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">{it.size}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(it.rentalPrice)}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(it.defaultDeposit || 0)}</td>
                      <td className="py-3 px-5">
                        <select
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          value={it.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as RentalItem['status'];
                            const { id: itemId, ownerId: _o, ...rest } = it;
                            await saveRentalItem(user.uid, { ...rest, status: nextStatus }, itemId);
                            await refreshData();
                            toast(`Status ${it.name} diubah ke ${nextStatus}.`);
                          }}
                        >
                          {RENTAL_ITEM_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Return Modal with Live Deposit Refund / Penalty Calculation */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#142B46]">Pengembalian {returnTarget.orderNumber}</h3>
            <p className="text-xs text-slate-600">
              Kostum: <strong>{returnTarget.rentalItemName}</strong> · Deposit ditahan:{' '}
              <strong className="font-mono">{formatIDR(retHeld)}</strong>
            </p>
            <Field label="Kondisi Barang">
              <input className={inputCls} value={retCond} onChange={(e) => setRetCond(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Denda Terlambat (Rp)">
                <MoneyInput value={retLate} onValueChange={setRetLate} />
              </Field>
              <Field label="Denda Kerusakan (Rp)">
                <MoneyInput value={retDamage} onValueChange={setRetDamage} />
              </Field>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Total Denda</span>
                <span className="font-mono">{formatIDR(retPenaltyTotal)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[#16A36A]">
                <span>Deposit Dikembalikan ke Penyewa</span>
                <span className="font-mono">{formatIDR(retRefundPreview)}</span>
              </div>
              {retExtraDuePreview > 0 && (
                <div className="flex justify-between font-semibold text-red-700">
                  <span>Kekurangan Denda Dibayar Tunai</span>
                  <span className="font-mono">{formatIDR(retExtraDuePreview)}</span>
                </div>
              )}
            </div>
            <Field label="Status Koleksi Setelah Kembali">
              <select
                className={inputCls}
                value={retItemStatus}
                onChange={(e) => setRetItemStatus(e.target.value as RentalItem['status'])}
              >
                <option value="Tersedia">Tersedia</option>
                <option value="Perawatan">Perawatan / Cuci</option>
                <option value="Rusak">Rusak</option>
              </select>
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnTarget(null)} className={btnSecondary}>
                Batal
              </button>
              <button type="button" onClick={handleReturn} className={btnPrimary}>
                Selesaikan Pengembalian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rental Receivable Settlement Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSettleRental}
            className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-[#142B46]">Pelunasan Sewa {settleTarget.orderNumber}</h3>
            <p className="text-xs text-slate-600">
              Penyewa: <strong>{settleTarget.customerName}</strong> · Sisa piutang sewa:{' '}
              <strong className="font-mono text-amber-700">{formatIDR(settleTarget.remainingReceivable || 0)}</strong>
            </p>
            <Field label="Nominal Pembayaran (Rp)">
              <MoneyInput value={settleAmount} onValueChange={setSettleAmount} required />
            </Field>
            <Field label="Akun Penerima">
              <select className={inputCls} value={settleAccount} onChange={(e) => setSettleAccount(e.target.value)}>
                {CASH_ACCOUNT_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSettleTarget(null)} className={btnSecondary}>
                Batal
              </button>
              <button type="submit" className={btnEmerald}>
                Terima Pembayaran
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
