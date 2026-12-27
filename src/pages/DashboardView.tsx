import React, { useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MeasuredChartContainer } from '../components/MeasuredChartContainer.tsx';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Landmark,
  LayoutGrid,
  Pencil,
  Search,
  Shirt,
  ShoppingCart,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { NavRoute } from '../types.ts';
import {
  computeIncomeStatement,
  computeProfitCenter,
  computeTrialBalance,
  filterEntriesByDate,
} from '../lib/accounting.ts';
import { formatDateID, formatIDR, formatPct, formatShortIDR, getJakartaToday } from '../lib/format.ts';
import { MobileDashboardView } from '../components/MobileDashboardView.tsx';
import { PosAccrualTrendChart } from '../components/PosAccrualTrendChart.tsx';
import { btnEmerald, btnPrimary, btnSecondary, EmptyState, StatusText } from '../components/ui.tsx';
import { useIsDesktop } from '../hooks/useIsDesktop.ts';
import { useRealtimeSales } from '../hooks/useRealtimeSales.ts';

type RangeKey = 'today' | '7d' | 'month' | 'prev_month' | 'year' | 'custom';
type UnitFilter = 'ALL' | 'STORE' | 'CASH' | 'LEGAL' | 'COSTUME' | 'DIGITAL';

function getDateRange(key: RangeKey, customStart: string, customEnd: string): { start: string; end: string } {
  const today = getJakartaToday();
  const [y, m] = today.split('-').map(Number);
  if (key === 'today') return { start: today, end: today };
  if (key === '7d') {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 6);
    return { start: d.toISOString().slice(0, 10), end: today };
  }
  if (key === 'month') {
    return { start: `${String(y)}-${String(m).padStart(2, '0')}-01`, end: today };
  }
  if (key === 'prev_month') {
    const pm = m === 1 ? 12 : m - 1;
    const py = m === 1 ? y - 1 : y;
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return {
      start: `${py}-${String(pm).padStart(2, '0')}-01`,
      end: `${py}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (key === 'year') {
    return { start: `${y}-01-01`, end: today };
  }
  return { start: customStart || `${y}-01-01`, end: customEnd || today };
}

const UNIT_META: { code: UnitFilter; icon: React.ComponentType<{ className?: string }>; route: NavRoute }[] = [
  { code: 'ALL', icon: LayoutGrid, route: 'dashboard' },
  { code: 'STORE', icon: ShoppingCart, route: 'pos' },
  { code: 'CASH', icon: ArrowLeftRight, route: 'cash' },
  { code: 'LEGAL', icon: FileText, route: 'legal' },
  { code: 'COSTUME', icon: Shirt, route: 'costume' },
  { code: 'DIGITAL', icon: FileSpreadsheet, route: 'digital' },
];

export function DashboardView() {
  const { user, authReady, data, setRoute, unitLabels, getUnitLabel } = useApp();
  const isDesktop = useIsDesktop();
  const today = getJakartaToday();
  const [range, setRange] = useState<RangeKey>('month');
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [customStart, setCustomStart] = useState(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const {
    sales: liveSales,
    isLive: salesLive,
    lastSyncedAt: salesSyncedAt,
    syncError: salesSyncError,
  } = useRealtimeSales({
    ownerId: user?.uid,
    enabled: Boolean(authReady && user?.emailVerified),
    fallbackSales: data?.sales || [],
    maxRows: 150,
  });

  const handleRangeChange = (next: RangeKey) => {
    setRange(next);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !gridRef.current) return;

    const cards = gridRef.current.querySelectorAll<HTMLElement>('[data-glass-card]');
    if (!cards.length) return;
    gsap.fromTo(
      cards,
      { scale: 0.97, opacity: 0.8 },
      {
        scale: 1,
        opacity: 1,
        duration: 0.34,
        stagger: { amount: 0.08, from: 'start' },
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      }
    );
  };

  const { start, end } = getDateRange(range, customStart, customEnd);

  const metrics = useMemo(() => {
    if (!data) return null;
    const periodEntries = filterEntriesByDate(data.journalEntries, start, end);
    const allTb = computeTrialBalance(data.accounts, data.journalEntries);
    const pnl = computeIncomeStatement(data.accounts, periodEntries);
    const pc = computeProfitCenter(periodEntries, data.settings.allocationMethod).map((row) => ({
      ...row,
      unitName: unitLabels[row.unitCode] || row.unitName,
    }));

    const cashBalance = allTb
      .filter((r) => ['1001', '1002', '1003'].includes(r.code))
      .reduce((s, r) => s + r.balance, 0);
    const inventoryValue = allTb.find((r) => r.code === '1101')?.balance || 0;
    const receivables = allTb.find((r) => r.code === '1004')?.balance || 0;
    const depositLiability = allTb.find((r) => r.code === '2002')?.balance || 0;

    // Daily revenue chart data inside range
    const filteredForChart =
      unitFilter === 'ALL' ? periodEntries : periodEntries.filter((e) => e.unitCode === unitFilter);
    const dailyMap = new Map<string, number>();
    for (const e of filteredForChart) {
      let dayRev = 0;
      for (const l of e.lines) {
        if (l.accountCode.startsWith('4')) dayRev += (l.credit || 0) - (l.debit || 0);
      }
      if (dayRev !== 0) {
        dailyMap.set(e.entryDate, (dailyMap.get(e.entryDate) || 0) + dayRev);
      }
    }
    const dailySeries = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, revenue]) => ({ date: formatDateID(date).slice(0, 6), revenue }));

    const target = data.settings.initialProfitTarget || 5_000_000;
    const targetPct = target > 0 ? Math.min(200, (pnl.netProfit / target) * 100) : 0;

    const lowStock = data.products.filter((p) => p.status === 'ACTIVE' && p.stock <= p.minStock);
    const unpaidSales = liveSales.filter((s) => s.status === 'COMPLETED' && s.remainingReceivable > 0);
    const unpaidServices = data.serviceOrders.filter((o) => o.status !== 'Dibatalkan' && o.remainingReceivable > 0);
    const lateRentals = data.rentalOrders.filter(
      (r) => r.status !== 'Dikembalikan' && r.status !== 'Dibatalkan' && r.endDate < today
    );
    const activeLegal = data.serviceOrders.filter(
      (o) => o.unitCode === 'LEGAL' && !['Diserahkan', 'Dibatalkan'].includes(o.status)
    );

    // Filter recent journals by selected unit tile and live search query
    const q = searchQuery.trim().toLowerCase();
    const recentJournals = data.journalEntries
      .filter((j) => (unitFilter === 'ALL' ? true : j.unitCode === unitFilter))
      .filter((j) => {
        if (!q) return true;
        return (
          j.description.toLowerCase().includes(q) ||
          j.entryNumber.toLowerCase().includes(q) ||
          getUnitLabel(j.unitCode).toLowerCase().includes(q)
        );
      })
      .slice(0, 8);

    const txCountByUnit: Record<string, number> = { ALL: periodEntries.length };
    for (const e of periodEntries) {
      txCountByUnit[e.unitCode] = (txCountByUnit[e.unitCode] || 0) + 1;
    }

    return {
      pnl,
      pc,
      cashBalance,
      inventoryValue,
      receivables,
      depositLiability,
      dailySeries,
      target,
      targetPct,
      lowStock,
      unpaidCount: unpaidSales.length + unpaidServices.length,
      lateRentals,
      activeLegal,
      recentJournals,
      txCountByUnit,
    };
  }, [data, liveSales, start, end, today, unitLabels, unitFilter, searchQuery, getUnitLabel]);

  if (!data || !metrics) return null;

  const hasTransactions = data.journalEntries.length > 0;
  const barColors = ['#0D9A3D', '#16A36A', '#1F7A4C', '#34D399', '#0F5132'];
  const chartTooltipStyle = {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    boxShadow: '0 8px 20px -10px rgba(15, 42, 31, 0.2)',
    color: '#0F2A1F',
  };

  const rangeLabelText =
    range === 'today'
      ? 'Hari ini'
      : range === '7d'
      ? '7 hari'
      : range === 'prev_month'
      ? 'Bulan lalu'
      : range === 'year'
      ? 'Tahun ini'
      : range === 'custom'
      ? 'Kustom'
      : 'Bulan ini';

  if (!isDesktop) {
    return (
      <MobileDashboardView
        range={range === '7d' || range === 'year' ? range : 'month'}
        onRangeChange={(next) => handleRangeChange(next)}
        totalRevenue={metrics.pnl.totalRevenue}
        grossProfit={metrics.pnl.grossProfit}
        netProfit={metrics.pnl.netProfit}
        netMarginPct={metrics.pnl.netMarginPct}
        cashBalance={metrics.cashBalance}
        inventoryValue={metrics.inventoryValue}
        receivables={metrics.receivables}
        target={metrics.target}
        targetPct={metrics.targetPct}
        dailySeries={metrics.dailySeries}
        pc={metrics.pc}
        lowStockCount={metrics.lowStock.length}
        unpaidCount={metrics.unpaidCount}
        lateRentalsCount={metrics.lateRentals.length}
        activeLegalCount={metrics.activeLegal.length}
        recentJournals={metrics.recentJournals}
        getUnitLabel={getUnitLabel}
        onNavigate={setRoute}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-6 items-start">
        {/* CENTER WORKSPACE COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* Top Search & Period Filter Row */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari transaksi, nomor jurnal, atau unit usaha..."
                className="w-full h-11 pl-11 pr-4 rounded-full bg-white border border-slate-200/80 text-sm text-slate-800 placeholder:text-slate-400 shadow-[0_6px_18px_-12px_rgba(15,42,31,0.12)] focus:outline-none focus:border-[#0D9A3D] focus:ring-2 focus:ring-[#0D9A3D]/15"
              />
            </div>

            {range === 'custom' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-11 rounded-full border border-slate-200 bg-white px-3 text-slate-800"
                />
                <span className="text-slate-400">s/d</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-11 rounded-full border border-slate-200 bg-white px-3 text-slate-800"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => handleRangeChange(range === 'custom' ? 'month' : 'custom')}
              className="h-11 px-4 rounded-full bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:border-[#0D9A3D] hover:text-[#0D9A3D] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {range === 'custom' ? 'Tutup Filter' : 'Rentang Tanggal'}
            </button>
          </div>

          {/* Horizontal Business Unit Category Tiles (signature row from reference) */}
          <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
            {UNIT_META.map((u) => {
              const Icon = u.icon;
              const active = unitFilter === u.code;
              const label = u.code === 'ALL' ? 'Semua Unit' : unitLabels[u.code] || u.code;
              const count = metrics.txCountByUnit[u.code] || 0;
              return (
                <button
                  key={u.code}
                  type="button"
                  data-glass-card=""
                  onClick={() => setUnitFilter(u.code)}
                  className={`p-3.5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-all ${
                    active ? 'admin-card-active' : 'admin-card hover:border-emerald-300'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      active ? 'bg-[#0D9A3D] text-white' : 'bg-[#EFF5F1] text-[#0D9A3D]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold truncate ${active ? 'text-[#0F2A1F]' : 'text-slate-800'}`}>
                      {label}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {count} jurnal
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Onboarding Banner when no journal entries exist */}
          {!hasTransactions && (
            <div data-glass-card="" className="admin-card p-5">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#0F2A1F]">
                    Mulai dengan Setoran Modal Awal &amp; Master Data
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                    Seluruh angka dimulai dari Rp0 hingga Anda menginput modal awal dan transaksi nyata. Gunakan alokasi perencanaan modal Rp15.000.000 atau sesuaikan nominal aktual.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setRoute('finance_tx')} className={btnPrimary}>
                    Input Modal Awal
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button onClick={() => setRoute('products')} className={btnSecondary}>
                    Tambah Produk
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* KPI Metric Cards Grid (clean white rounded cards matching reference product card spacing) */}
          <div ref={gridRef} className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div data-glass-card="" className="admin-card p-4 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-500">Omzet / Pendapatan</span>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#0F2A1F]">
                  {formatIDR(metrics.pnl.totalRevenue)}
                </div>
                <span className="mt-2 inline-flex items-center justify-center w-full py-1.5 rounded-lg bg-[#E8F6EE] text-[11px] font-semibold text-[#0D9A3D]">
                  {rangeLabelText}
                </span>
              </div>

              <div data-glass-card="" className="admin-card p-4 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-500">Laba Kotor</span>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#0D9A3D]">
                  {formatIDR(metrics.pnl.grossProfit)}
                </div>
                <span className="mt-2 text-[11px] font-medium text-slate-500 font-mono tabular-nums">
                  Margin kotor {formatPct(metrics.pnl.grossMarginPct)}
                </span>
              </div>

              <div
                data-glass-card=""
                className="admin-card p-4 flex flex-col justify-between ring-1 ring-[#0D9A3D]/40"
              >
                <span className="text-xs font-medium text-slate-500">Laba Bersih</span>
                <div
                  className={`mt-1.5 text-lg font-bold font-mono tabular-nums ${
                    metrics.pnl.netProfit < 0 ? 'text-red-600' : 'text-[#0D9A3D]'
                  }`}
                >
                  {formatIDR(metrics.pnl.netProfit)}
                </div>
                <span className="mt-2 text-[11px] font-medium text-slate-500 font-mono tabular-nums">
                  Margin bersih {formatPct(metrics.pnl.netMarginPct)}
                </span>
              </div>

              <div data-glass-card="" className="admin-card p-4 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-500">Saldo Kas &amp; Bank</span>
                <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#0F2A1F]">
                  {formatIDR(metrics.cashBalance)}
                </div>
                <span className="mt-2 text-[11px] font-medium text-slate-500 font-mono tabular-nums">
                  Deposit: {formatShortIDR(metrics.depositLiability)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div data-glass-card="" className="admin-card p-4">
                <span className="text-xs font-medium text-slate-500">Total Biaya (HPP + Ops)</span>
                <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#0F2A1F]">
                  {formatIDR(metrics.pnl.totalDirectCost + metrics.pnl.totalOperatingExpense)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  Ops: {formatShortIDR(metrics.pnl.totalOperatingExpense)}
                </div>
              </div>

              <div data-glass-card="" className="admin-card p-4">
                <span className="text-xs font-medium text-slate-500">Nilai Persediaan</span>
                <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#0F2A1F]">
                  {formatIDR(metrics.inventoryValue)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Akun 1101 Persediaan</div>
              </div>

              <div data-glass-card="" className="admin-card p-4">
                <span className="text-xs font-medium text-slate-500">Piutang Usaha</span>
                <div
                  className={`mt-1.5 text-base font-bold font-mono tabular-nums ${
                    metrics.receivables > 0 ? 'text-amber-700' : 'text-[#0F2A1F]'
                  }`}
                >
                  {formatIDR(metrics.receivables)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{metrics.unpaidCount} tagihan belum lunas</div>
              </div>

              <div data-glass-card="" className="admin-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Target Laba</span>
                  <span className="text-[11px] font-mono font-bold text-[#0D9A3D] tabular-nums">
                    {formatPct(Math.max(0, metrics.targetPct), 0)}
                  </span>
                </div>
                <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#0F2A1F]">
                  {formatIDR(metrics.target)}
                </div>
                <div className="mt-2 h-1.5 w-full bg-[#E8F6EE] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0D9A3D] rounded-full transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, metrics.targetPct))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Real-time POS Accrual Revenue Trend Chart (Recharts + Firestore onSnapshot) */}
            <PosAccrualTrendChart
              sales={liveSales}
              start={start}
              end={end}
              unitFilter={unitFilter}
              unitLabel={unitFilter === 'ALL' ? 'Semua Unit' : unitLabels[unitFilter] || unitFilter}
              isLive={salesLive}
              lastSyncedAt={salesSyncedAt}
              syncError={salesSyncError}
              onOpenPos={() => setRoute('pos')}
            />

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div data-glass-card="" className="admin-card p-5 min-w-0">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0F2A1F]">Pendapatan Harian</h2>
                    <p className="text-xs text-slate-500">
                      {unitFilter === 'ALL'
                        ? 'Seluruh unit pada periode aktif'
                        : `Filter: ${unitLabels[unitFilter] || unitFilter}`}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                    {formatDateID(start)} – {formatDateID(end)}
                  </span>
                </div>
                {metrics.dailySeries.length === 0 ? (
                  <EmptyState
                    title="Belum ada pendapatan"
                    description={`Grafik akan terisi otomatis saat transaksi ${unitLabels.STORE}, ${unitLabels.CASH}, ${unitLabels.LEGAL}, ${unitLabels.COSTUME}, atau ${unitLabels.DIGITAL} dicatat.`}
                  />
                ) : (
                  <MeasuredChartContainer height={224}>
                      <BarChart data={metrics.dailySeries} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={(v) => formatShortIDR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={64} />
                        <Tooltip contentStyle={chartTooltipStyle} formatter={(val) => [formatIDR(Number(val)), 'Pendapatan']} />
                        <Bar dataKey="revenue" fill="#0D9A3D" radius={[6, 6, 0, 0]} />
                      </BarChart>
                  </MeasuredChartContainer>
                )}
              </div>

              <div data-glass-card="" className="admin-card p-5 min-w-0">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0F2A1F]">Kontribusi per Unit Bisnis</h2>
                    <p className="text-xs text-slate-500">Perbandingan omzet lima unit pada periode terpilih</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoute('profit_center')}
                    className="text-xs font-semibold text-[#0D9A3D] hover:underline cursor-pointer"
                  >
                    Profit Center
                  </button>
                </div>
                <MeasuredChartContainer height={224}>
                    <BarChart data={metrics.pc} margin={{ top: 6, right: 6, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="unitName" interval={0} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => formatShortIDR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={64} />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        formatter={(val) => [formatIDR(Number(val)), 'Pendapatan']}
                        labelFormatter={(label) => String(label)}
                      />
                      <Bar dataKey="revenue" radius={[6, 6, 0, 0]}>
                        {metrics.pc.map((_, idx) => (
                          <Cell key={idx} fill={barColors[idx % barColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                </MeasuredChartContainer>
              </div>
            </div>

            {/* Recent Journals Table */}
            <div data-glass-card="" className="admin-card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#0F2A1F]">Transaksi &amp; Jurnal Terbaru</h2>
                  <p className="text-xs text-slate-500">Sumber kebenaran tunggal akuntansi akrual</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRoute('journal')}
                  className="text-xs font-semibold text-[#0D9A3D] hover:underline cursor-pointer"
                >
                  Semua Jurnal
                </button>
              </div>
              {metrics.recentJournals.length === 0 ? (
                <EmptyState
                  title="Belum ada jurnal sesuai filter"
                  description="Setiap penjualan, arus kas, modal, biaya, atau booking rental otomatis menghasilkan jurnal seimbang di sini."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                        <th className="py-2.5 px-5 font-medium">Tanggal</th>
                        <th className="py-2.5 px-3 font-medium">Nomor</th>
                        <th className="py-2.5 px-3 font-medium">Unit</th>
                        <th className="py-2.5 px-3 font-medium">Keterangan</th>
                        <th className="py-2.5 px-5 font-medium text-right">Nilai</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {metrics.recentJournals.map((j) => (
                        <tr key={j.id} className="hover:bg-[#F6FAF7] transition-colors">
                          <td className="py-2.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                            {formatDateID(j.entryDate)}
                          </td>
                          <td className="py-2.5 px-3 text-xs font-mono text-[#0F2A1F] whitespace-nowrap">
                            {j.entryNumber}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                            {getUnitLabel(j.unitCode)}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-800 max-w-[260px] truncate">
                            {j.description}
                          </td>
                          <td className="py-2.5 px-5 text-xs font-mono tabular-nums text-right font-semibold text-[#0F2A1F] whitespace-nowrap">
                            {formatIDR(j.totalDebit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Bottom Horizontal Active Transaction Strip (mirroring T1/T2/T3 strip from reference) */}
            {metrics.recentJournals.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {metrics.recentJournals.slice(0, 3).map((j, idx) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setRoute('journal')}
                    className="admin-card px-3.5 py-2.5 flex items-center gap-3 text-left hover:border-emerald-300 transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-900'
                          : idx === 1
                          ? 'bg-[#DFF3E6] text-[#0D9A3D]'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      T{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#0F2A1F] truncate">{j.description}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {getUnitLabel(j.unitCode)} · {formatShortIDR(j.totalDebit)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT STICKY SUMMARY & QUICK ACTION PANEL (exact 3-column signature of reference) */}
        <aside data-glass-card="" className="admin-card p-5 xl:sticky xl:top-20 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F2A1F]">Ringkasan Aktif</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatDateID(start)} – {formatDateID(end)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('settings')}
              title="Pengaturan profil & target"
              className="w-9 h-9 rounded-xl bg-[#F2F6F3] hover:bg-[#DFF3E6] text-slate-600 hover:text-[#0D9A3D] flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>

          {/* Segmented Date Range Switcher (mirroring Dine in | Take Away | Delivery) */}
          <div className="grid grid-cols-3 p-1 rounded-full bg-[#F2F6F3]">
            {([
              ['today', 'Hari ini'],
              ['month', 'Bulan ini'],
              ['year', 'Tahun ini'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleRangeChange(key)}
                className={`py-2 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  range === key ? 'bg-white text-[#0F2A1F] shadow-xs' : 'text-slate-500 hover:text-[#0F2A1F]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Unit Revenue List (mirroring right cart item cards) */}
          <div className="space-y-2.5">
            {metrics.pc.map((row) => (
              <div
                key={row.unitCode}
                className="rounded-2xl border border-slate-100 bg-[#FAFCFB] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F2A1F] truncate">{row.unitName}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {metrics.txCountByUnit[row.unitCode] || 0} transaksi
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-[#0F2A1F] tabular-nums whitespace-nowrap shrink-0">
                  {formatShortIDR(row.revenue)}
                </span>
              </div>
            ))}
          </div>

          {/* Operational Alerts */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-[#0F2A1F]">Peringatan</span>
              <button
                type="button"
                onClick={() => setRoute('notifications')}
                className="text-[11px] font-semibold text-[#0D9A3D] hover:underline cursor-pointer"
              >
                Detail
              </button>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Stok Minimum</span>
              <StatusText text={`${metrics.lowStock.length} produk`} tone={metrics.lowStock.length > 0 ? 'amber' : 'emerald'} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Tagihan Belum Lunas</span>
              <StatusText text={`${metrics.unpaidCount} nota`} tone={metrics.unpaidCount > 0 ? 'amber' : 'emerald'} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Rental Terlambat</span>
              <StatusText text={`${metrics.lateRentals.length} order`} tone={metrics.lateRentals.length > 0 ? 'red' : 'emerald'} />
            </div>
          </div>

          {/* Subtotal / Total Block */}
          <div className="border-t border-slate-100 pt-3.5 space-y-1.5 text-xs tabular-nums">
            <div className="flex items-center justify-between text-slate-600">
              <span>Pendapatan</span>
              <span className="font-mono font-medium text-[#0F2A1F]">{formatIDR(metrics.pnl.totalRevenue)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Total Biaya</span>
              <span className="font-mono font-medium text-[#0F2A1F]">
                {formatIDR(metrics.pnl.totalDirectCost + metrics.pnl.totalOperatingExpense)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 text-sm font-bold text-[#0F2A1F]">
              <span>Laba Bersih</span>
              <span className={`font-mono ${metrics.pnl.netProfit < 0 ? 'text-red-600' : 'text-[#0D9A3D]'}`}>
                {formatIDR(metrics.pnl.netProfit)}
              </span>
            </div>
          </div>

          {/* 3 Quick Action Tiles (mirroring Cash | Credit/Debit | QR Code row) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setRoute('pos')}
              className="rounded-xl border border-slate-200 bg-white hover:bg-[#EFF5F1] hover:border-[#0D9A3D] py-2.5 flex flex-col items-center gap-1 text-[11px] font-medium text-slate-700 cursor-pointer transition-colors"
            >
              <ShoppingCart className="w-4 h-4 text-[#0F2A1F]" />
              <span>POS</span>
            </button>
            <button
              type="button"
              onClick={() => setRoute('finance_tx')}
              className="rounded-xl border border-slate-200 bg-white hover:bg-[#EFF5F1] hover:border-[#0D9A3D] py-2.5 flex flex-col items-center gap-1 text-[11px] font-medium text-slate-700 cursor-pointer transition-colors"
            >
              <Landmark className="w-4 h-4 text-[#0F2A1F]" />
              <span>Arus Kas</span>
            </button>
            <button
              type="button"
              onClick={() => setRoute('journal')}
              className="rounded-xl border border-[#BFE7CE] bg-[#DFF3E6] hover:bg-[#d1edd9] py-2.5 flex flex-col items-center gap-1 text-[11px] font-semibold text-[#0D9A3D] cursor-pointer transition-colors"
            >
              <BookOpen className="w-4 h-4 text-[#0D9A3D]" />
              <span>Jurnal</span>
            </button>
          </div>

          {/* Full-width Primary Emerald Pill CTA (mirroring "Place Order") */}
          <button
            type="button"
            onClick={() => setRoute('pos')}
            className={`${btnEmerald} w-full !rounded-full !py-3 !bg-[#0D9A3D] hover:!bg-[#0b8333] font-semibold shadow-[0_10px_22px_-8px_rgba(13,154,61,0.5)]`}
          >
            Transaksi Baru (POS)
          </button>
        </aside>
    </div>
  );
}
