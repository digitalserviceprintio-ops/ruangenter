import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';
import { MeasuredChartContainer } from '../components/MeasuredChartContainer.tsx';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeBalanceSheet,
  computeBusinessHealth,
  computeIncomeStatement,
  computeProfitCenter,
  computeTrialBalance,
  filterEntriesByDate,
} from '../lib/accounting.ts';
import { saveSettings } from '../lib/dataStore.ts';
import { exportMultiSectionPDF, exportRowsToXLSX, exportTableToPDF } from '../lib/export.ts';
import { formatDateID, formatIDR, formatNumber, formatPct, formatShortIDR, getJakartaToday } from '../lib/format.ts';
import { btnEmerald, btnPrimary, btnSecondary, Card, inputCls, MoneyInput, PageHeader, StatCard, StatusText } from '../components/ui.tsx';

export function ProfitCenterView() {
  const { data, user, refreshData, toast, unitLabels } = useApp();
  const today = getJakartaToday();
  const [start, setStart] = useState(`${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(today);

  const rows = useMemo(() => {
    if (!data) return [];
    return computeProfitCenter(
      filterEntriesByDate(data.journalEntries, start, end),
      data.settings.allocationMethod
    ).map((r) => ({ ...r, unitName: unitLabels[r.unitCode] || r.unitName }));
  }, [data, start, end, unitLabels]);

  if (!data || !user) return null;

  const toggleAlloc = async (method: 'revenue' | 'equal') => {
    await saveSettings(
      user.uid,
      { ...data.settings, allocationMethod: method },
      `Metode alokasi biaya bersama diubah ke ${method === 'revenue' ? 'proporsional omzet' : 'rata 5 unit'}`
    );
    await refreshData();
    toast('Metode alokasi biaya bersama diperbarui.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profit Center — Laba per Unit Bisnis"
        subtitle="FR-11 & BR-015: Mengukur pendapatan, biaya langsung, alokasi biaya bersama yang transparan, dan laba operasional tiap unit."
        action={
          <div className="flex items-center gap-2 text-xs">
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
            <span className="text-slate-400">s/d</span>
            <input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="text-slate-600 font-medium">Metode alokasi biaya bersama:</span>
        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg">
          <button
            onClick={() => toggleAlloc('revenue')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${data.settings.allocationMethod === 'revenue' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
          >
            Proporsional Omzet
          </button>
          <button
            onClick={() => toggleAlloc('equal')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${data.settings.allocationMethod === 'equal' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
          >
            Bagi Rata (5 Unit)
          </button>
        </div>
      </div>

      <Card className="p-5 min-w-0">
        <MeasuredChartContainer height={288}>
            <BarChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="unitName" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatShortIDR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={68} />
              <Tooltip formatter={(val) => formatIDR(Number(val))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="revenue" name="Pendapatan" fill="#142B46" radius={[4, 4, 0, 0]} />
              <Bar dataKey="operatingProfit" name="Laba Operasional" fill="#16A36A" radius={[4, 4, 0, 0]} />
            </BarChart>
        </MeasuredChartContainer>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                <th className="py-2.5 px-5 font-medium">Unit Bisnis</th>
                <th className="py-2.5 px-3 font-medium text-right">Pendapatan</th>
                <th className="py-2.5 px-3 font-medium text-right">Biaya Langsung</th>
                <th className="py-2.5 px-3 font-medium text-right">Laba Kotor</th>
                <th className="py-2.5 px-3 font-medium text-right">Alokasi Biaya Ops</th>
                <th className="py-2.5 px-3 font-medium text-right">Laba Operasional</th>
                <th className="py-2.5 px-5 font-medium text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.unitCode}>
                  <td className="py-3 px-5 font-medium text-[#142B46]">{r.unitName}</td>
                  <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.revenue)}</td>
                  <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.directCost)}</td>
                  <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.grossProfit)}</td>
                  <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.allocatedSharedCost)}</td>
                  <td className={`py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold ${r.operatingProfit < 0 ? 'text-red-700' : 'text-[#16A36A]'}`}>
                    {formatIDR(r.operatingProfit)}
                  </td>
                  <td className="py-3 px-5 text-xs font-mono tabular-nums text-right">{formatPct(r.marginPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function BusinessHealthView() {
  const { data } = useApp();
  const health = useMemo(() => {
    if (!data) return null;
    return computeBusinessHealth({
      accounts: data.accounts,
      entries: data.journalEntries,
      products: data.products,
      sales: data.sales,
      serviceOrders: data.serviceOrders,
      rentalOrders: data.rentalOrders,
      targetProfit: data.settings.initialProfitTarget,
    });
  }, [data]);

  if (!data || !health) return null;

  const tone =
    health.overallStatus === 'Sehat'
      ? 'emerald'
      : health.overallStatus === 'Perhatian'
      ? 'amber'
      : health.overallStatus === 'Kritis'
      ? 'red'
      : 'slate';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Health Monitor"
        subtitle="FR-12: Penilaian kesehatan usaha berdasarkan likuiditas, profitabilitas, perputaran stok, target, dan disiplin jurnal. Tidak memberikan skor jika data belum memadai."
      />

      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">Status Kesehatan Usaha</div>
          <div className="mt-1 text-2xl font-semibold text-[#142B46]">{health.overallStatus}</div>
          <p className="mt-1 text-xs text-slate-600">
            {health.score === null
              ? 'Skor belum dihitung karena belum ada cukup transaksi aktual pada database.'
              : 'Dihitung otomatis dari data buku besar dan transaksi riil MPOS Kasir.'}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xs text-slate-500">Indeks Gabungan</div>
          <div className={`text-3xl font-mono font-semibold tabular-nums ${tone === 'emerald' ? 'text-[#16A36A]' : tone === 'amber' ? 'text-amber-700' : tone === 'red' ? 'text-red-700' : 'text-slate-400'}`}>
            {health.score === null ? '—' : `${health.score}/100`}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {health.indicators.map((ind) => (
          <Card key={ind.key} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-[#142B46]">{ind.label}</div>
              <StatusText
                text={ind.status}
                tone={ind.status === 'Sehat' ? 'emerald' : ind.status === 'Perhatian' ? 'amber' : ind.status === 'Kritis' ? 'red' : 'slate'}
              />
            </div>
            <div className="mt-2 text-lg font-mono font-semibold text-[#142B46] tabular-nums">{ind.valueText}</div>
            <p className="mt-1.5 text-xs text-slate-600">{ind.detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function MarginBepView() {
  const { data } = useApp();
  const [fixedCostOverride, setFixedCostOverride] = useState('');
  const [contribRatioPct, setContribRatioPct] = useState('35');

  const pnl = useMemo(() => (data ? computeIncomeStatement(data.accounts, data.journalEntries) : null), [data]);
  if (!data || !pnl) return null;

  const actualFixed = pnl.totalOperatingExpense;
  const fixedCost = fixedCostOverride !== '' ? Math.max(0, Number(fixedCostOverride) || 0) : actualFixed;
  const ratio = pnl.totalRevenue > 0 && fixedCostOverride === '' ? pnl.grossMarginPct / 100 : Math.min(99, Math.max(1, Number(contribRatioPct) || 35)) / 100;
  const bepRevenue = ratio > 0 ? fixedCost / ratio : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisis Margin & Break-Even Point (BEP)"
        subtitle="Rumus PRD Bab 9: BEP = Biaya Tetap ÷ Rasio Margin Kontribusi."
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Biaya Tetap Operasional" value={formatIDR(fixedCost)} sub="Aktual atau simulasi" />
        <StatCard label="Rasio Margin Kontribusi" value={formatPct(ratio * 100)} sub="Laba kotor ÷ Omzet" />
        <StatCard label="Titik Impas (BEP Omzet)" value={formatIDR(bepRevenue)} sub="Minimal omzet agar tidak rugi" tone="emerald" />
      </div>

      <Card className="p-6">
        <h2 className="text-sm font-semibold text-[#142B46] mb-4">Simulasi BEP</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Simulasi Biaya Tetap / Bulan (Rp)</span>
            <MoneyInput placeholder={`Aktual: ${formatNumber(actualFixed)}`} value={fixedCostOverride} onValueChange={setFixedCostOverride} />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Asumsi Margin Kontribusi (%)</span>
            <input type="number" min={1} max={99} className={inputCls} value={contribRatioPct} onChange={(e) => setContribRatioPct(e.target.value)} />
          </label>
        </div>
      </Card>
    </div>
  );
}

export function ReportsView() {
  const { data, toast, unitLabels } = useApp();
  const today = getJakartaToday();
  const [start, setStart] = useState(`${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(today);

  if (!data) return null;

  const periodEntries = filterEntriesByDate(data.journalEntries, start, end);
  const pnl = computeIncomeStatement(data.accounts, periodEntries);
  const bs = computeBalanceSheet(data.accounts, filterEntriesByDate(data.journalEntries, undefined, end));
  const tb = computeTrialBalance(data.accounts, periodEntries);
  const pc = computeProfitCenter(periodEntries, data.settings.allocationMethod).map((r) => ({
    ...r,
    unitName: unitLabels[r.unitCode] || r.unitName,
  }));
  const salesInRange = data.sales.filter((s) => s.saleDate >= start && s.saleDate <= end);
  const periodLabel = `Periode ${formatDateID(start)} s/d ${formatDateID(end)}`;

  const buildPnlPdfRows = () => {
    const rows: (string | number)[][] = [];
    const boldIndices: number[] = [];
    for (const r of pnl.revenues) rows.push([r.code, r.name, formatIDR(r.amount)]);
    boldIndices.push(rows.length);
    rows.push(['', 'Total Pendapatan (Omzet)', formatIDR(pnl.totalRevenue)]);
    for (const r of pnl.directCosts) rows.push([r.code, r.name, `(${formatIDR(r.amount)})`]);
    boldIndices.push(rows.length);
    rows.push(['', `Laba Kotor (Margin ${formatPct(pnl.grossMarginPct)})`, formatIDR(pnl.grossProfit)]);
    for (const r of pnl.operatingExpenses) rows.push([r.code, r.name, `(${formatIDR(r.amount)})`]);
    boldIndices.push(rows.length);
    rows.push(['', 'Total Beban Operasional', `(${formatIDR(pnl.totalOperatingExpense)})`]);
    boldIndices.push(rows.length);
    rows.push(['', `Laba Bersih Operasional (Margin ${formatPct(pnl.netMarginPct)})`, formatIDR(pnl.netProfit)]);
    return { rows, boldIndices };
  };

  const buildBalanceSheetPdfRows = () => {
    const rows: (string | number)[][] = [];
    const boldIndices: number[] = [];
    for (const a of bs.assets) rows.push(['Aset', a.code, a.name, formatIDR(a.amount)]);
    boldIndices.push(rows.length);
    rows.push(['Aset', '', 'Total Aset', formatIDR(bs.totalAssets)]);
    for (const l of bs.liabilities) rows.push(['Kewajiban', l.code, l.name, formatIDR(l.amount)]);
    boldIndices.push(rows.length);
    rows.push(['Kewajiban', '', 'Total Kewajiban', formatIDR(bs.totalLiabilities)]);
    for (const eq of bs.equity) rows.push(['Ekuitas', eq.code, eq.name, formatIDR(eq.amount)]);
    rows.push(['Ekuitas', '', 'Laba / (Rugi) Periode Berjalan', formatIDR(bs.retainedEarnings)]);
    boldIndices.push(rows.length);
    rows.push(['Pasiva', '', 'Total Kewajiban & Ekuitas', formatIDR(bs.totalLiabilities + bs.totalEquity)]);
    return { rows, boldIndices };
  };

  const handleExportPnlXLSX = () => {
    exportRowsToXLSX(
      [
        {
          name: 'Laba Rugi',
          headers: ['Kelompok', 'Kode', 'Pos Akun', 'Jumlah (IDR)'],
          rows: [
            ...pnl.revenues.map((r) => ['Pendapatan', r.code, r.name, r.amount]),
            ['Subtotal', '', 'Total Pendapatan', pnl.totalRevenue],
            ...pnl.directCosts.map((r) => ['HPP / Biaya Langsung', r.code, r.name, -r.amount]),
            ['Subtotal', '', 'Total HPP & Biaya Langsung', -pnl.totalDirectCost],
            ['Subtotal', '', `Laba Kotor (${formatPct(pnl.grossMarginPct)})`, pnl.grossProfit],
            ...pnl.operatingExpenses.map((r) => ['Beban Operasional', r.code, r.name, -r.amount]),
            ['Subtotal', '', 'Total Beban Operasional', -pnl.totalOperatingExpense],
            ['Hasil', '', `Laba Bersih (${formatPct(pnl.netMarginPct)})`, pnl.netProfit],
          ],
        },
      ],
      `Laba-Rugi-${start}_sd_${end}.xlsx`
    );
    toast('Laporan Laba Rugi Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportPnlPDF = () => {
    const { rows, boldIndices } = buildPnlPdfRows();
    exportTableToPDF({
      title: `Laporan Laba Rugi — ${data.settings.businessName}`,
      subtitle: `${periodLabel} · Metode Akrual`,
      headers: ['Kode', 'Pos Akun', 'Jumlah (IDR)'],
      rows,
      rightAlignCols: [2],
      boldRowIndices: boldIndices,
      filename: `Laba-Rugi-${start}-${end}.pdf`,
    });
    toast('Laporan Laba Rugi PDF berhasil diunduh.');
  };

  const handleExportAllXLSX = () => {
    exportRowsToXLSX(
      [
        {
          name: 'Laba Rugi',
          headers: ['Kelompok', 'Kode', 'Pos Akun', 'Jumlah (IDR)'],
          rows: [
            ...pnl.revenues.map((r) => ['Pendapatan', r.code, r.name, r.amount]),
            ['Subtotal', '', 'Total Pendapatan', pnl.totalRevenue],
            ...pnl.directCosts.map((r) => ['HPP / Biaya Langsung', r.code, r.name, -r.amount]),
            ['Subtotal', '', 'Laba Kotor', pnl.grossProfit],
            ...pnl.operatingExpenses.map((r) => ['Beban Operasional', r.code, r.name, -r.amount]),
            ['Hasil', '', 'Laba Bersih', pnl.netProfit],
          ],
        },
        {
          name: 'Neraca',
          headers: ['Kelompok', 'Kode', 'Akun', 'Saldo (IDR)'],
          rows: [
            ...bs.assets.map((a) => ['Aset', a.code, a.name, a.amount]),
            ['Subtotal', '', 'Total Aset', bs.totalAssets],
            ...bs.liabilities.map((l) => ['Kewajiban', l.code, l.name, l.amount]),
            ['Subtotal', '', 'Total Kewajiban', bs.totalLiabilities],
            ...bs.equity.map((eq) => ['Ekuitas', eq.code, eq.name, eq.amount]),
            ['Ekuitas', '', 'Laba Berjalan', bs.retainedEarnings],
            ['Total', '', 'Total Kewajiban & Ekuitas', bs.totalLiabilities + bs.totalEquity],
          ],
        },
        {
          name: 'Neraca Saldo',
          headers: ['Kode', 'Akun', 'Kelompok', 'Debit', 'Kredit', 'Saldo'],
          rows: tb.map((r) => [r.code, r.name, r.group, r.debitTotal, r.creditTotal, r.balance]),
        },
        {
          name: 'Profit Center',
          headers: ['Unit', 'Pendapatan', 'Biaya Langsung', 'Laba Kotor', 'Alokasi Ops', 'Laba Operasional'],
          rows: pc.map((r) => [r.unitName, r.revenue, r.directCost, r.grossProfit, r.allocatedSharedCost, r.operatingProfit]),
        },
        {
          name: 'Jurnal Umum',
          headers: ['Tanggal', 'No Jurnal', 'Unit', 'Keterangan', 'Total Debit', 'Total Kredit', 'Status'],
          rows: periodEntries.map((e) => [e.entryDate, e.entryNumber, unitLabels[e.unitCode] || e.unitCode, e.description, e.totalDebit, e.totalCredit, e.status]),
        },
      ],
      `Laporan-Keuangan-Ruang-Enter-${start}_sd_${end}.xlsx`
    );
    toast('Paket Laporan Keuangan Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportAllPDF = () => {
    const pnlSpec = buildPnlPdfRows();
    const bsSpec = buildBalanceSheetPdfRows();
    const tbRows = tb.map((r) => [r.code, r.name, r.group, formatIDR(r.debitTotal), formatIDR(r.creditTotal), formatIDR(r.balance)]);
    const pcRows = pc.map((r) => [r.unitName, formatIDR(r.revenue), formatIDR(r.directCost), formatIDR(r.grossProfit), formatIDR(r.allocatedSharedCost), formatIDR(r.operatingProfit)]);

    exportMultiSectionPDF({
      title: `Laporan Keuangan Lengkap — ${data.settings.businessName}`,
      subtitle: `${periodLabel} · Metode Akrual · IDR`,
      sections: [
        {
          heading: '1. Laporan Laba Rugi',
          headers: ['Kode', 'Pos Akun', 'Jumlah (IDR)'],
          rows: pnlSpec.rows,
          rightAlignCols: [2],
          boldRowIndices: pnlSpec.boldIndices,
        },
        {
          heading: `2. Neraca (per ${formatDateID(end)})`,
          headers: ['Kelompok', 'Kode', 'Akun', 'Saldo (IDR)'],
          rows: bsSpec.rows,
          rightAlignCols: [3],
          boldRowIndices: bsSpec.boldIndices,
        },
        {
          heading: '3. Profit Center per Unit Bisnis',
          headers: ['Unit', 'Pendapatan', 'Biaya Langsung', 'Laba Kotor', 'Alokasi Ops', 'Laba Ops'],
          rows: pcRows,
          rightAlignCols: [1, 2, 3, 4, 5],
        },
        {
          heading: '4. Neraca Saldo (Trial Balance)',
          headers: ['Kode', 'Akun', 'Kelompok', 'Debit', 'Kredit', 'Saldo'],
          rows: tbRows,
          rightAlignCols: [3, 4, 5],
        },
      ],
      filename: `Laporan-Keuangan-Lengkap-${start}-${end}.pdf`,
    });
    toast('Laporan Keuangan Lengkap PDF berhasil diunduh.');
  };

  const handleExportBalanceSheetXLSX = () => {
    exportRowsToXLSX(
      [
        {
          name: 'Neraca',
          headers: ['Kelompok', 'Kode', 'Akun', 'Saldo (IDR)'],
          rows: [
            ...bs.assets.map((a) => ['Aset', a.code, a.name, a.amount]),
            ['Subtotal', '', 'Total Aset', bs.totalAssets],
            ...bs.liabilities.map((l) => ['Kewajiban', l.code, l.name, l.amount]),
            ['Subtotal', '', 'Total Kewajiban', bs.totalLiabilities],
            ...bs.equity.map((eq) => ['Ekuitas', eq.code, eq.name, eq.amount]),
            ['Ekuitas', '', 'Laba / (Rugi) Berjalan', bs.retainedEarnings],
            ['Total', '', 'Total Kewajiban & Ekuitas', bs.totalLiabilities + bs.totalEquity],
          ],
        },
      ],
      `Neraca-${end}.xlsx`
    );
    toast('Laporan Neraca Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportBalanceSheetPDF = () => {
    const { rows, boldIndices } = buildBalanceSheetPdfRows();
    exportTableToPDF({
      title: `Laporan Neraca — ${data.settings.businessName}`,
      subtitle: `Posisi per ${formatDateID(end)} · ${bs.isBalanced ? 'Seimbang' : 'Selisih ' + formatIDR(bs.difference)}`,
      headers: ['Kelompok', 'Kode', 'Akun', 'Saldo (IDR)'],
      rows,
      rightAlignCols: [3],
      boldRowIndices: boldIndices,
      filename: `Neraca-${end}.pdf`,
    });
    toast('Laporan Neraca PDF berhasil diunduh.');
  };

  const handleExportSalesXLSX = () => {
    exportRowsToXLSX(
      [
        {
          name: 'Penjualan POS',
          headers: ['Tanggal', 'No. Nota', 'Pelanggan', 'Metode', 'Subtotal', 'Diskon', 'Total', 'HPP', 'Piutang', 'Status'],
          rows: salesInRange.map((s) => [
            s.saleDate,
            s.invoiceNumber,
            s.customerName || '-',
            s.paymentMethod,
            s.subtotal,
            s.discount,
            s.total,
            s.hppTotal,
            s.remainingReceivable,
            s.status,
          ]),
        },
      ],
      `Penjualan-POS-${start}_sd_${end}.xlsx`
    );
    toast('Laporan Penjualan Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportSalesPDF = () => {
    exportTableToPDF({
      title: `Laporan Penjualan POS — ${data.settings.businessName}`,
      subtitle: periodLabel,
      headers: ['Tanggal', 'No. Nota', 'Pelanggan', 'Metode', 'Total', 'Piutang', 'Status'],
      rows: salesInRange.map((s) => [
        s.saleDate,
        s.invoiceNumber,
        s.customerName || '-',
        s.paymentMethod,
        formatIDR(s.total),
        formatIDR(s.remainingReceivable),
        s.status,
      ]),
      rightAlignCols: [4, 5],
      filename: `Penjualan-POS-${start}-${end}.pdf`,
    });
    toast('Laporan Penjualan PDF berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan & Export PDF / Excel"
        subtitle="FR-13: Ekspor laporan laba rugi, neraca, keuangan lengkap, dan penjualan POS ke format PDF & Excel (.xlsx)."
      />

      <Card className="p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block text-xs">
            <span className="block text-slate-600 mb-1">Tanggal Mulai</span>
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block text-xs">
            <span className="block text-slate-600 mb-1">Tanggal Selesai</span>
            <input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <div className="text-xs text-slate-500">
          {periodEntries.length} jurnal · {salesInRange.length} nota POS dalam rentang
        </div>
      </Card>

      {/* Live Preview Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Omzet Periode" value={formatIDR(pnl.totalRevenue)} />
        <StatCard label="Laba Kotor" value={formatIDR(pnl.grossProfit)} sub={`Margin ${formatPct(pnl.grossMarginPct)}`} tone={pnl.grossProfit > 0 ? 'emerald' : 'default'} />
        <StatCard label="Laba Bersih" value={formatIDR(pnl.netProfit)} sub={`Margin ${formatPct(pnl.netMarginPct)}`} tone={pnl.netProfit < 0 ? 'red' : pnl.netProfit > 0 ? 'emerald' : 'default'} />
        <StatCard label="Total Aset (s/d akhir)" value={formatIDR(bs.totalAssets)} sub={bs.isBalanced ? 'Neraca seimbang' : `Selisih ${formatIDR(bs.difference)}`} />
      </div>

      {/* Export Cards (PDF + Excel for every report) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Laporan Laba Rugi</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pendapatan, HPP &amp; biaya langsung, laba kotor, beban operasional, dan laba bersih berbasis akrual.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleExportPnlPDF} className={btnPrimary}>
              <FileDown className="w-4 h-4" />
              Unduh PDF
            </button>
            <button onClick={handleExportPnlXLSX} className={btnEmerald}>
              <FileSpreadsheet className="w-4 h-4" />
              Unduh Excel
            </button>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Laporan Keuangan Lengkap</h2>
            <p className="mt-1 text-xs text-slate-600">
              Gabungan Laba Rugi, Neraca, Profit Center 5 unit, Neraca Saldo, dan Jurnal Umum dalam satu file.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleExportAllPDF} className={btnPrimary}>
              <FileDown className="w-4 h-4" />
              Unduh PDF
            </button>
            <button onClick={handleExportAllXLSX} className={btnEmerald}>
              <FileSpreadsheet className="w-4 h-4" />
              Unduh Excel
            </button>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Laporan Neraca (Balance Sheet)</h2>
            <p className="mt-1 text-xs text-slate-600">
              Posisi aset, kewajiban (termasuk deposit rental), ekuitas pemilik, dan laba periode berjalan per {formatDateID(end)}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleExportBalanceSheetPDF} className={btnSecondary}>
              <FileDown className="w-4 h-4" />
              Unduh PDF
            </button>
            <button onClick={handleExportBalanceSheetXLSX} className={btnSecondary}>
              <FileSpreadsheet className="w-4 h-4" />
              Unduh Excel
            </button>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Laporan Penjualan POS</h2>
            <p className="mt-1 text-xs text-slate-600">
              Rekap seluruh nota transaksi kasir, metode pembayaran, diskon, HPP, sisa piutang, dan status nota.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleExportSalesPDF} className={btnSecondary}>
              <FileDown className="w-4 h-4" />
              Unduh PDF
            </button>
            <button onClick={handleExportSalesXLSX} className={btnSecondary}>
              <FileSpreadsheet className="w-4 h-4" />
              Unduh Excel
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
