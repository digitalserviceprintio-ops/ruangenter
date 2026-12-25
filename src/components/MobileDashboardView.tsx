import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  FileSpreadsheet,
  FileText,
  Shirt,
  ShoppingCart,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { NavRoute } from '../types.ts';
import { formatDateID, formatIDR, formatPct, formatShortIDR } from '../lib/format.ts';

type MobileRange = '7d' | 'month' | 'year';

interface UnitRow {
  unitCode: string;
  unitName: string;
  revenue: number;
}

interface JournalRow {
  id: string;
  entryDate: string;
  entryNumber: string;
  unitCode: string;
  description: string;
  totalDebit: number;
}

interface MobileDashboardProps {
  range: MobileRange;
  onRangeChange: (next: MobileRange) => void;
  totalRevenue: number;
  grossProfit: number;
  netProfit: number;
  netMarginPct: number;
  cashBalance: number;
  inventoryValue: number;
  receivables: number;
  target: number;
  targetPct: number;
  dailySeries: { date: string; revenue: number }[];
  pc: UnitRow[];
  lowStockCount: number;
  unpaidCount: number;
  lateRentalsCount: number;
  activeLegalCount: number;
  recentJournals: JournalRow[];
  getUnitLabel: (code: string) => string;
  onNavigate: (route: NavRoute) => void;
}

const UNIT_VISUALS: Record<string, { bg: string; bar: string; route: NavRoute; icon: React.ComponentType<{ className?: string }> }> = {
  STORE: { bg: '#141414', bar: '#141414', route: 'pos', icon: ShoppingCart },
  CASH: { bg: '#9E0F1C', bar: '#9E0F1C', route: 'cash', icon: ArrowLeftRight },
  LEGAL: { bg: '#E87C86', bar: '#E87C86', route: 'legal', icon: FileText },
  COSTUME: { bg: '#F5A623', bar: '#F5A623', route: 'costume', icon: Shirt },
  DIGITAL: { bg: '#52525B', bar: '#52525B', route: 'digital', icon: FileSpreadsheet },
};

const DONUT_COLORS = ['#141414', '#9E0F1C', '#E87C86', '#F5A623', '#71717A'];

/**
 * Mobile dashboard layout styled directly after the user's attached reference:
 * dark charcoal revenue hero with rose line chart, 2-col white & diagonal-hatched
 * crimson KPI split, Today alerts card, 2x2 unit tile grid, Insights donut card,
 * and recent transaction list rows.
 */
export function MobileDashboardView({
  range,
  onRangeChange,
  totalRevenue,
  netProfit,
  netMarginPct,
  cashBalance,
  inventoryValue,
  target,
  targetPct,
  dailySeries,
  pc,
  lowStockCount,
  unpaidCount,
  lateRentalsCount,
  activeLegalCount,
  recentJournals,
  getUnitLabel,
  onNavigate,
}: MobileDashboardProps) {
  const alertTotal = lowStockCount + unpaidCount + lateRentalsCount;

  const chartPoints = useMemo(() => {
    if (dailySeries.length >= 2) return dailySeries;
    if (dailySeries.length === 1) {
      return [
        { date: 'Awal', revenue: 0 },
        dailySeries[0],
      ];
    }
    return [
      { date: '1', revenue: 0 },
      { date: '2', revenue: 0 },
    ];
  }, [dailySeries]);

  const totalPcRev = pc.reduce((s, r) => s + Math.max(0, r.revenue), 0);
  const donutData =
    totalPcRev > 0
      ? pc.filter((r) => r.revenue > 0).map((r) => ({ name: r.unitName, value: r.revenue }))
      : pc.map((r) => ({ name: r.unitName, value: 1 }));

  const cashTargetRatio = Math.max(6, Math.min(100, target > 0 ? (cashBalance / (target * 3)) * 100 : 25));
  const profitTargetRatio = Math.max(0, Math.min(100, targetPct));

  const rangeLabel = range === '7d' ? '7 hari' : range === 'year' ? 'Tahun ini' : 'Bulan ini';
  const { unitLabels } = useApp();

  return (
    <div className="space-y-4">
      {/* 1. Dark Charcoal Hero Revenue Card (matching Screen 1 reference) */}
      <section className="mobile-hero-dark p-5 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-neutral-300">
            Pendapatan · {rangeLabel}
          </span>
          <div className="inline-flex items-center rounded-full bg-white/10 p-0.5">
            {([
              ['7d', '7h'],
              ['month', '30h'],
              ['year', '1th'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onRangeChange(key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                  range === key ? 'bg-white text-[#141414]' : 'text-neutral-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 text-[30px] font-bold tracking-tight font-mono tabular-nums leading-none">
          {formatIDR(totalRevenue)}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded-full bg-white/15 font-mono font-semibold text-white tabular-nums">
              {netMarginPct >= 0 ? '▲' : '▼'} {formatPct(Math.abs(netMarginPct), 1)}
            </span>
            <span className="text-neutral-400">margin bersih</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white text-[#141414] text-[11px] font-mono font-semibold tabular-nums">
            Target {formatShortIDR(target)}
          </span>
        </div>

        {/* Glowing rose smooth curve inside dark hero */}
        <div className="mt-4 h-24 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartPoints} margin={{ top: 6, right: 6, left: 6, bottom: 2 }}>
              <defs>
                <linearGradient id="mobRoseGlow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E87C86" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="#E87C86" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                contentStyle={{
                  background: '#1c1c1e',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '11px',
                  color: '#fff',
                }}
                formatter={(val) => [formatIDR(Number(val)), 'Omzet']}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#F08A95"
                strokeWidth={2.5}
                fill="url(#mobRoseGlow)"
                dot={false}
                activeDot={{ r: 4, fill: '#fff', stroke: '#F08A95', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-1 flex items-center justify-between text-[10px] text-neutral-400 font-mono">
          <span>{dailySeries[0]?.date || 'Awal periode'}</span>
          <span>{dailySeries[dailySeries.length - 1]?.date || 'Hari ini'}</span>
        </div>
      </section>

      {/* 2. Signature 2-Column Split: White Cash Card + Hatched Crimson Profit Card */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('cash_accounts')}
          className="mobile-card p-4 text-left flex flex-col justify-between min-h-[132px] cursor-pointer active:scale-[0.98] transition-transform"
        >
          <span className="text-xs font-medium text-neutral-500">Kas &amp; Bank</span>
          <div className="mt-1 text-lg font-bold text-[#141414] font-mono tabular-nums tracking-tight leading-tight">
            {formatShortIDR(cashBalance)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
              <div className="h-full rounded-full bg-[#141414]" style={{ width: `${cashTargetRatio}%` }} />
            </div>
            <span className="block text-[10px] text-neutral-500 font-mono tabular-nums">
              Stok {formatShortIDR(inventoryValue)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('income_statement')}
          className="mobile-crimson-hatch p-4 text-left text-white flex flex-col justify-between min-h-[132px] cursor-pointer active:scale-[0.98] transition-transform"
        >
          <span className="text-xs font-medium text-rose-100">Laba Bersih</span>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums tracking-tight leading-tight">
            {formatShortIDR(netProfit)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-black/25 overflow-hidden">
              <div className="h-full rounded-full bg-white" style={{ width: `${profitTargetRatio}%` }} />
            </div>
            <span className="inline-block text-[10px] font-mono font-semibold text-white bg-black/25 px-2 py-0.5 rounded-full tabular-nums">
              {formatPct(Math.max(0, targetPct), 0)} target
            </span>
          </div>
        </button>
      </section>

      {/* 3. Today / Operational Alerts Card (matching bottom card of Screen 1) */}
      <section className="mobile-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#141414]">Hari ini</h2>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="min-w-[24px] h-6 px-2 rounded-full bg-[#F5A623] text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center cursor-pointer"
          >
            {alertTotal}
          </button>
        </div>
        <div className="space-y-2.5 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-neutral-600">
              <span className="w-2 h-2 rounded-full bg-[#9E0F1C]" />
              <span>Stok Minimum</span>
            </span>
            <span className="font-semibold text-[#141414] font-mono tabular-nums">{lowStockCount} produk</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('receivables')}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-neutral-600">
              <span className="w-2 h-2 rounded-full bg-[#F5A623]" />
              <span>Tagihan Belum Lunas</span>
            </span>
            <span className="font-semibold text-[#141414] font-mono tabular-nums">{unpaidCount} nota</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('costume')}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-neutral-600">
              <span className="w-2 h-2 rounded-full bg-[#E87C86]" />
              <span>Rental Terlambat</span>
            </span>
            <span className="font-semibold text-[#141414] font-mono tabular-nums">{lateRentalsCount} order</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('legal')}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-neutral-600">
              <span className="w-2 h-2 rounded-full bg-[#141414]" />
              <span>Jasa Aktif</span>
            </span>
            <span className="font-semibold text-[#141414] font-mono tabular-nums">{activeLegalCount} order</span>
          </button>
        </div>
      </section>

      {/* 4. 2x2 Unit Bisnis Grid (matching Screen 2 "Fleet" tile grid) */}
      <section>
        <div className="px-1 mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#141414]">Unit Usaha</h2>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="text-xs font-semibold text-[#9E0F1C] cursor-pointer"
          >
            + Transaksi
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {pc.map((unit) => {
            const vis = UNIT_VISUALS[unit.unitCode] || UNIT_VISUALS.STORE;
            const Icon = vis.icon;
            const share = totalPcRev > 0 ? Math.max(4, Math.min(100, (unit.revenue / totalPcRev) * 100)) : 8;
            return (
              <button
                key={unit.unitCode}
                type="button"
                onClick={() => onNavigate(vis.route)}
                className="mobile-card p-3.5 text-left flex flex-col gap-2.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: vis.bg }}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-500 truncate">
                    {unitLabels[unit.unitCode] || unit.unitName}
                  </div>
                  <div className="text-[15px] font-bold text-[#141414] font-mono tabular-nums leading-tight mt-0.5">
                    {formatShortIDR(unit.revenue)}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${share}%`, backgroundColor: vis.bar }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Insights Donut Card (matching Screen 3 "Insights") */}
      <section className="mobile-card p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-sm font-bold text-[#141414]">Kontribusi Unit</h2>
            <p className="text-[11px] text-neutral-500">Distribusi omzet {rangeLabel.toLowerCase()}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profit_center')}
            className="text-[11px] font-semibold text-[#9E0F1C] cursor-pointer"
          >
            Detail
          </button>
        </div>

        <div className="relative h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={donutData}
                dataKey="value"
                nameKey="name"
                innerRadius={56}
                outerRadius={78}
                paddingAngle={3}
                stroke="none"
              >
                {donutData.map((_, idx) => (
                  <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val) =>
                  totalPcRev > 0 ? formatIDR(Number(val)) : 'Belum ada transaksi'
                }
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-[#141414] font-mono tabular-nums">
              {formatShortIDR(totalPcRev)}
            </span>
            <span className="text-[10px] text-neutral-500">total omzet</span>
          </div>
        </div>

        <div className="mt-2 space-y-2 text-xs">
          {pc.map((unit, idx) => {
            const pct = totalPcRev > 0 ? (unit.revenue / totalPcRev) * 100 : 0;
            return (
              <div key={unit.unitCode} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                  />
                  <span className="text-neutral-700 font-medium truncate">
                    {unitLabels[unit.unitCode] || unit.unitName}
                  </span>
                </span>
                <span className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  <span className="font-semibold text-[#141414]">{formatShortIDR(unit.revenue)}</span>
                  <span className="w-9 text-right text-neutral-400 text-[11px]">{Math.round(pct)}%</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Recent Transactions List (matching Screen 4 "Bookings") */}
      <section className="space-y-2.5">
        <div className="px-1 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#141414]">Transaksi Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="text-xs font-semibold text-[#9E0F1C] cursor-pointer"
          >
            Semua
          </button>
        </div>

        {recentJournals.length === 0 ? (
          <div className="mobile-card p-6 text-center">
            <p className="text-xs font-semibold text-[#141414]">Belum ada transaksi</p>
            <p className="mt-1 text-[11px] text-neutral-500">
              Catat modal awal atau penjualan POS untuk melihat aktivitas di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentJournals.slice(0, 6).map((j, idx) => {
              const isAccent = idx === 0;
              const isDark = idx === 1;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => onNavigate('journal')}
                  className="w-full mobile-card px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isAccent
                        ? 'bg-[#9E0F1C] text-white'
                        : isDark
                        ? 'bg-[#141414] text-white'
                        : 'bg-[#FDECEF] text-[#9E0F1C]'
                    }`}
                  >
                    {idx % 2 === 0 ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownLeft className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-[#141414] truncate">
                      {j.description || getUnitLabel(j.unitCode)}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {getUnitLabel(j.unitCode)} · {formatDateID(j.entryDate)}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-bold text-[#9E0F1C] tabular-nums whitespace-nowrap shrink-0">
                    {formatShortIDR(j.totalDebit)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
