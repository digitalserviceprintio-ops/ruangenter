import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeIncomeStatement,
  computeProfitCenter,
  computeTrialBalance,
  filterEntriesByDate,
} from '../lib/accounting.ts';
import { formatDateID, formatIDR, formatPct, formatShortIDR, getJakartaToday } from '../lib/format.ts';
import { btnEmerald, btnPrimary, btnSecondary, Card, EmptyState, StatCard, StatusText } from '../components/ui.tsx';

type RangeKey = 'today' | '7d' | 'month' | 'prev_month' | 'year' | 'custom';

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

export function DashboardView() {
  const { data, setRoute, unitLabels, getUnitLabel } = useApp();
  const today = getJakartaToday();
  const [range, setRange] = useState<RangeKey>('month');
  const [customStart, setCustomStart] = useState(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);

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

    // Daily revenue chart data inside range (from journal entries)
    const dailyMap = new Map<string, number>();
    for (const e of periodEntries) {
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
    const unpaidSales = data.sales.filter((s) => s.status === 'COMPLETED' && s.remainingReceivable > 0);
    const unpaidServices = data.serviceOrders.filter((o) => o.status !== 'Dibatalkan' && o.remainingReceivable > 0);
    const lateRentals = data.rentalOrders.filter((r) => r.status !== 'Dikembalikan' && r.status !== 'Dibatalkan' && r.endDate < today);
    const activeLegal = data.serviceOrders.filter((o) => o.unitCode === 'LEGAL' && !['Diserahkan', 'Dibatalkan'].includes(o.status));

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
      recentJournals: data.journalEntries.slice(0, 8),
    };
  }, [data, start, end, today, unitLabels]);

  if (!data || !metrics) return null;

  const hasTransactions = data.journalEntries.length > 0;
  const barColors = ['#142B46', '#16A36A', '#2B5B84', '#0F766E', '#475569'];

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#142B46] text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <img
            src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
            alt="Ruang Enter"
            className="h-12 sm:h-14 w-auto object-contain mix-blend-screen shrink-0 self-start sm:self-center"
          />
          <div className="sm:border-l sm:border-white/15 sm:pl-4 min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight">Dashboard Pengendalian Usaha</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
              Ringkasan kinerja akrual {formatDateID(start)} – {formatDateID(end)} · Zona waktu Asia/Jakarta
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button onClick={() => setRoute('pos')} className={btnEmerald}>
            <Plus className="w-4 h-4" />
            Transaksi POS
          </button>
          <button
            onClick={() => setRoute('finance_tx')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Catat Arus Kas
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {([
            ['today', 'Hari ini'],
            ['7d', '7 hari'],
            ['month', 'Bulan ini'],
            ['prev_month', 'Bulan lalu'],
            ['year', 'Tahun ini'],
            ['custom', 'Kustom'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRange(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                range === key ? 'bg-[#142B46] text-white' : 'text-slate-600 hover:text-[#142B46]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
        )}
      </div>

      {/* Onboarding Banner when no journal entries exist (Zero fake data per PRD Section 22) */}
      {!hasTransactions && (
        <Card className="p-6 bg-white">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#142B46]">
                Mulai dengan Setoran Modal Awal &amp; Master Data
              </h2>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Sesuai kebijakan data bersih, seluruh angka dimulai dari Rp0 hingga Anda menginput modal awal dan transaksi nyata. Gunakan alokasi perencanaan modal Rp15.000.000 atau sesuaikan nominal aktual.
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
        </Card>
      )}

      {/* KPI Grid (8 core metrics from FR-02) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Omzet / Pendapatan" value={formatIDR(metrics.pnl.totalRevenue)} sub="Akrual periode terpilih" />
        <StatCard
          label="Laba Kotor"
          value={formatIDR(metrics.pnl.grossProfit)}
          sub={`Margin kotor ${formatPct(metrics.pnl.grossMarginPct)}`}
          tone={metrics.pnl.grossProfit > 0 ? 'emerald' : 'default'}
        />
        <StatCard
          label="Laba Bersih"
          value={formatIDR(metrics.pnl.netProfit)}
          sub={`Margin bersih ${formatPct(metrics.pnl.netMarginPct)}`}
          tone={metrics.pnl.netProfit > 0 ? 'emerald' : metrics.pnl.netProfit < 0 ? 'red' : 'default'}
        />
        <StatCard
          label="Total Biaya (HPP + Ops)"
          value={formatIDR(metrics.pnl.totalDirectCost + metrics.pnl.totalOperatingExpense)}
          sub={`Ops: ${formatShortIDR(metrics.pnl.totalOperatingExpense)}`}
        />
        <StatCard
          label="Saldo Kas & Bank"
          value={formatIDR(metrics.cashBalance)}
          sub={`Deposit dititip: ${formatShortIDR(metrics.depositLiability)}`}
        />
        <StatCard label="Nilai Persediaan" value={formatIDR(metrics.inventoryValue)} sub="Akun 1101 Persediaan Barang" />
        <StatCard
          label="Piutang Usaha"
          value={formatIDR(metrics.receivables)}
          sub={`${metrics.unpaidCount} tagihan belum lunas`}
          tone={metrics.receivables > 0 ? 'amber' : 'default'}
        />
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Target Laba Bulanan</span>
            <span className="text-xs font-mono font-semibold text-[#142B46] tabular-nums">
              {formatPct(Math.max(0, metrics.targetPct), 0)}
            </span>
          </div>
          <div className="mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums text-[#142B46]">
            {formatIDR(metrics.target)}
          </div>
          <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#16A36A] transition-all"
              style={{ width: `${Math.max(0, Math.min(100, metrics.targetPct))}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#142B46]">Pendapatan Harian</h2>
            <p className="text-xs text-slate-500 mt-0.5">Diakui dari seluruh jurnal pendapatan pada rentang aktif</p>
          </div>
          {metrics.dailySeries.length === 0 ? (
            <EmptyState
              title="Belum ada pendapatan di periode ini"
              description={`Grafik akan terisi otomatis begitu transaksi ${unitLabels.STORE}, ${unitLabels.CASH}, ${unitLabels.LEGAL}, ${unitLabels.COSTUME}, atau ${unitLabels.DIGITAL} dicatat.`}
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatShortIDR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={66} />
                  <Tooltip formatter={(val) => [formatIDR(Number(val)), 'Pendapatan']} />
                  <Bar dataKey="revenue" fill="#142B46" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#142B46]">Kontribusi per Unit Bisnis</h2>
              <p className="text-xs text-slate-500 mt-0.5">Perbandingan omzet lima unit pada periode terpilih</p>
            </div>
            <button onClick={() => setRoute('profit_center')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">
              Lihat Profit Center
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.pc} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="unitName" interval={0} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatShortIDR(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={66} />
                <Tooltip
                  formatter={(val) => [formatIDR(Number(val)), 'Pendapatan']}
                  labelFormatter={(label) => String(label)}
                />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                  {metrics.pc.map((_, idx) => (
                    <Cell key={idx} fill={barColors[idx % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Split: Recent Transactions & Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#142B46]">Transaksi &amp; Jurnal Terbaru</h2>
              <p className="text-xs text-slate-500">Sumber kebenaran tunggal akuntansi akrual</p>
            </div>
            <button onClick={() => setRoute('journal')} className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer">
              Semua Jurnal
            </button>
          </div>
          {metrics.recentJournals.length === 0 ? (
            <EmptyState
              title="Belum ada jurnal tercatat"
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
                    <tr key={j.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-5 text-xs text-slate-600 whitespace-nowrap">{formatDateID(j.entryDate)}</td>
                      <td className="py-2.5 px-3 text-xs font-mono text-[#142B46] whitespace-nowrap">{j.entryNumber}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">{getUnitLabel(j.unitCode)}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-700 max-w-[260px] truncate">{j.description}</td>
                      <td className="py-2.5 px-5 text-xs font-mono tabular-nums text-right text-[#142B46] whitespace-nowrap">
                        {formatIDR(j.totalDebit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#142B46]">Peringatan Operasional</h2>
            <button onClick={() => setRoute('notifications')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">
              Detail
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-900">Stok Minimum</div>
                <div className="text-[11px] text-slate-500">Produk perlu restock</div>
              </div>
              <StatusText text={`${metrics.lowStock.length} produk`} tone={metrics.lowStock.length > 0 ? 'amber' : 'emerald'} />
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-900">Tagihan Belum Lunas</div>
                <div className="text-[11px] text-slate-500">Piutang POS &amp; jasa</div>
              </div>
              <StatusText text={`${metrics.unpaidCount} nota`} tone={metrics.unpaidCount > 0 ? 'amber' : 'emerald'} />
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-900">Rental Terlambat</div>
                <div className="text-[11px] text-slate-500">Melewati tanggal kembali</div>
              </div>
              <StatusText text={`${metrics.lateRentals.length} order`} tone={metrics.lateRentals.length > 0 ? 'red' : 'emerald'} />
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-900">Pesanan Jasa Aktif</div>
                <div className="text-[11px] text-slate-500">Sedang berjalan / dokumen</div>
              </div>
              <StatusText text={`${metrics.activeLegal.length} order`} tone={metrics.activeLegal.length > 0 ? 'navy' : 'slate'} />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
