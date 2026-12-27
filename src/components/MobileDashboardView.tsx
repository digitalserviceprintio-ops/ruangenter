import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  Tooltip,
} from 'recharts';
import { MeasuredChartContainer } from './MeasuredChartContainer.tsx';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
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

const UNIT_VISUALS: Record<
  string,
  {
    softBg: string;
    iconColor: string;
    solid: string;
    route: NavRoute;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  STORE: {
    softBg: '#E2F8F2',
    iconColor: '#1EB894',
    solid: '#2FD0A7',
    route: 'pos',
    icon: ShoppingCart,
  },
  CASH: {
    softBg: '#ECEBFF',
    iconColor: '#7B6EF6',
    solid: '#7B6EF6',
    route: 'cash',
    icon: ArrowLeftRight,
  },
  LEGAL: {
    softBg: '#FFEBE7',
    iconColor: '#F2745F',
    solid: '#FF8A71',
    route: 'legal',
    icon: FileText,
  },
  COSTUME: {
    softBg: '#FFF4DA',
    iconColor: '#E59B00',
    solid: '#F5B82E',
    route: 'costume',
    icon: Shirt,
  },
  DIGITAL: {
    softBg: '#E6F4FE',
    iconColor: '#2B95D6',
    solid: '#38A3E8',
    route: 'digital',
    icon: FileSpreadsheet,
  },
};

const DONUT_COLORS = ['#2FD0A7', '#7B6EF6', '#FF8A71', '#F5B82E', '#38A3E8'];

/**
 * Mobile dashboard layout styled after the attached mint-teal & lavender UI reference:
 * lavender promo-style revenue hero with smooth white/mint curve, circular pastel unit
 * category strip, 2-col white & mint KPI split, status checklist card, 2-col unit
 * performance grid, donut distribution chart, rounded transaction rows, and mint CTA.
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
  const { unitLabels } = useApp();

  const chartPoints = useMemo(() => {
    if (dailySeries.length >= 2) return dailySeries;
    if (dailySeries.length === 1) {
      return [{ date: 'Awal', revenue: 0 }, dailySeries[0]];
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

  const cashTargetRatio = Math.max(
    8,
    Math.min(100, target > 0 ? (cashBalance / (target * 3)) * 100 : 28)
  );
  const profitTargetRatio = Math.max(0, Math.min(100, targetPct));
  const rangeLabel = range === '7d' ? '7 hari' : range === 'year' ? 'Tahun ini' : 'Bulan ini';

  return (
    <div className="space-y-4 pt-1">
      {/* 1. Circular Pastel Unit Category Strip (matching top category icons in reference) */}
      <section>
        <div className="px-0.5 mb-2.5 flex items-center justify-between">
          <h2 className="text-[13px] font-bold text-[#1E2432]">Mau kelola apa hari ini?</h2>
          <button
            type="button"
            onClick={() => onNavigate('units')}
            className="text-[11px] font-semibold text-[#1EB894] cursor-pointer"
          >
            Semua
          </button>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {pc.slice(0, 5).map((unit) => {
            const vis = UNIT_VISUALS[unit.unitCode] || UNIT_VISUALS.STORE;
            const Icon = vis.icon;
            return (
              <button
                key={unit.unitCode}
                type="button"
                onClick={() => onNavigate(vis.route)}
                className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
              >
                <span
                  className="w-12 h-12 rounded-full flex items-center justify-center shadow-[0_6px_14px_-8px_rgba(30,36,50,0.18)]"
                  style={{ backgroundColor: vis.softBg, color: vis.iconColor }}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-semibold text-[#3C4658] leading-tight text-center truncate w-full">
                  {unitLabels[unit.unitCode] || unit.unitName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Lavender Gradient Revenue Hero Card (matching promo voucher card in reference) */}
      <section className="mobile-hero-lavender relative overflow-hidden p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 w-36 h-36 rounded-full bg-white/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -left-10 w-32 h-32 rounded-full bg-[#2FD0A7]/25"
        />

        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-indigo-100">
              Pendapatan · {rangeLabel}
            </span>
            <div className="inline-flex items-center rounded-full bg-white/18 p-0.5 backdrop-blur-sm">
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
                    range === key ? 'bg-white text-[#685BF0]' : 'text-indigo-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2.5 text-[28px] font-bold tracking-tight font-mono tabular-nums leading-none">
            {formatIDR(totalRevenue)}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded-full bg-[#2FD0A7] font-mono font-semibold text-white tabular-nums">
                {netMarginPct >= 0 ? '▲' : '▼'} {formatPct(Math.abs(netMarginPct), 1)}
              </span>
              <span className="text-indigo-100">margin bersih</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white text-[#685BF0] text-[11px] font-mono font-semibold tabular-nums">
              Target {formatShortIDR(target)}
            </span>
          </div>

          <MeasuredChartContainer height={80} className="mt-3.5">
              <AreaChart data={chartPoints} margin={{ top: 6, right: 6, left: 6, bottom: 2 }}>
                <defs>
                  <linearGradient id="mobMintGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Tooltip
                  contentStyle={{
                    background: '#1E2432',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '11px',
                    color: '#fff',
                  }}
                  formatter={(val) => [formatIDR(Number(val)), 'Omzet']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#FFFFFF"
                  strokeWidth={2.4}
                  fill="url(#mobMintGlow)"
                  dot={false}
                  activeDot={{ r: 4, fill: '#2FD0A7', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
          </MeasuredChartContainer>

          <div className="mt-1 flex items-center justify-between text-[10px] text-indigo-100 font-mono">
            <span>{dailySeries[0]?.date || 'Awal periode'}</span>
            <span>{dailySeries[dailySeries.length - 1]?.date || 'Hari ini'}</span>
          </div>
        </div>
      </section>

      {/* 3. Signature 2-Column KPI Split: White Cash Card + Mint Profit Card */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('cash_accounts')}
          className="mobile-card p-4 text-left flex flex-col justify-between min-h-[126px] cursor-pointer active:scale-[0.98] transition-transform"
        >
          <span className="text-xs font-medium text-[#7A869A]">Kas &amp; Bank</span>
          <div className="mt-1 text-lg font-bold text-[#1E2432] font-mono tabular-nums tracking-tight leading-tight">
            {formatShortIDR(cashBalance)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-[#EDF2F7] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2FD0A7]"
                style={{ width: `${cashTargetRatio}%` }}
              />
            </div>
            <span className="block text-[10px] text-[#7A869A] font-mono tabular-nums">
              Stok {formatShortIDR(inventoryValue)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('income_statement')}
          className="mobile-mint-card p-4 text-left text-white flex flex-col justify-between min-h-[126px] cursor-pointer active:scale-[0.98] transition-transform"
        >
          <span className="text-xs font-medium text-teal-50">Laba Bersih</span>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums tracking-tight leading-tight">
            {formatShortIDR(netProfit)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${profitTargetRatio}%` }}
              />
            </div>
            <span className="inline-block text-[10px] font-mono font-semibold text-white bg-white/20 px-2 py-0.5 rounded-full tabular-nums">
              {formatPct(Math.max(0, targetPct), 0)} target
            </span>
          </div>
        </button>
      </section>

      {/* 4. Status Hari Ini Card (clean rounded list rows with colored icons & lavender count pill) */}
      <section className="mobile-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#1E2432]">Status Hari Ini</h2>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="min-w-[26px] h-6 px-2 rounded-full bg-[#7B6EF6] text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center cursor-pointer"
          >
            {alertTotal}
          </button>
        </div>
        <div className="space-y-2.5 text-xs">
          {[
            {
              label: 'Stok Minimum',
              value: `${lowStockCount} produk`,
              route: 'inventory' as NavRoute,
              bg: '#FFEBE7',
              color: '#F2745F',
              icon: AlertCircle,
            },
            {
              label: 'Tagihan Belum Lunas',
              value: `${unpaidCount} nota`,
              route: 'receivables' as NavRoute,
              bg: '#FFF4DA',
              color: '#E59B00',
              icon: Receipt,
            },
            {
              label: 'Rental Terlambat',
              value: `${lateRentalsCount} order`,
              route: 'costume' as NavRoute,
              bg: '#ECEBFF',
              color: '#7B6EF6',
              icon: Clock,
            },
            {
              label: 'Jasa Aktif',
              value: `${activeLegalCount} order`,
              route: 'legal' as NavRoute,
              bg: '#E2F8F2',
              color: '#1EB894',
              icon: CheckCircle2,
            },
          ].map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.label}
                type="button"
                onClick={() => onNavigate(row.route)}
                className="w-full flex items-center justify-between gap-2.5 text-left py-1 cursor-pointer active:opacity-75"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: row.bg, color: row.color }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="font-medium text-[#3C4658] truncate">{row.label}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0 font-mono font-bold text-[#1E2432] tabular-nums">
                  <span>{row.value}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#A0AEC0]" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. 2-Column Unit Performance Grid (matching "Top performing products" cards) */}
      <section>
        <div className="px-0.5 mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1E2432]">Performa Unit</h2>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="text-xs font-semibold text-[#7B6EF6] cursor-pointer"
          >
            Lihat POS
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {pc.map((unit) => {
            const vis = UNIT_VISUALS[unit.unitCode] || UNIT_VISUALS.STORE;
            const Icon = vis.icon;
            const share =
              totalPcRev > 0 ? Math.max(6, Math.min(100, (unit.revenue / totalPcRev) * 100)) : 10;
            return (
              <div
                key={unit.unitCode}
                className="mobile-card p-3 flex flex-col justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(vis.route)}
                  className="text-left space-y-2.5 cursor-pointer"
                >
                  <div
                    className="w-full h-16 rounded-2xl flex items-center justify-center"
                    style={{ backgroundColor: vis.softBg, color: vis.iconColor }}
                  >
                    <Icon className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#1E2432] truncate">
                      {unitLabels[unit.unitCode] || unit.unitName}
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums mt-0.5" style={{ color: vis.iconColor }}>
                      {formatShortIDR(unit.revenue)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EDF2F7] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${share}%`, backgroundColor: vis.solid }}
                    />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(vis.route)}
                  className="w-full h-8 rounded-full bg-[#2FD0A7] hover:bg-[#23BE97] text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buka Unit</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Kontribusi Unit Donut Card (fresh mint/lavender/coral/amber/sky palette) */}
      <section className="mobile-card p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-sm font-bold text-[#1E2432]">Kontribusi Unit</h2>
            <p className="text-[11px] text-[#7A869A]">Distribusi omzet {rangeLabel.toLowerCase()}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profit_center')}
            className="text-[11px] font-semibold text-[#7B6EF6] cursor-pointer"
          >
            Detail
          </button>
        </div>

        <div className="relative h-48 w-full min-w-0">
          <MeasuredChartContainer height={192}>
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
          </MeasuredChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-[#1E2432] font-mono tabular-nums">
              {formatShortIDR(totalPcRev)}
            </span>
            <span className="text-[10px] text-[#7A869A]">total omzet</span>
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
                  <span className="text-[#3C4658] font-medium truncate">
                    {unitLabels[unit.unitCode] || unit.unitName}
                  </span>
                </span>
                <span className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  <span className="font-semibold text-[#1E2432]">{formatShortIDR(unit.revenue)}</span>
                  <span className="w-9 text-right text-[#7A869A] text-[11px]">{Math.round(pct)}%</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. Recent Transactions List (matching "Shopping cart" / "Confirm order" rounded rows) */}
      <section className="space-y-2.5">
        <div className="px-0.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1E2432]">Transaksi Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="text-xs font-semibold text-[#7B6EF6] cursor-pointer"
          >
            Semua
          </button>
        </div>

        {recentJournals.length === 0 ? (
          <div className="mobile-card p-6 text-center">
            <p className="text-xs font-semibold text-[#1E2432]">Belum ada transaksi</p>
            <p className="mt-1 text-[11px] text-[#7A869A]">
              Catat modal awal atau penjualan POS untuk melihat aktivitas di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentJournals.slice(0, 6).map((j, idx) => {
              const vis = UNIT_VISUALS[j.unitCode] || UNIT_VISUALS.STORE;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => onNavigate('journal')}
                  className="w-full mobile-card px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <span
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: vis.softBg, color: vis.iconColor }}
                  >
                    {idx % 2 === 0 ? (
                      <ArrowUpRight className="w-5 h-5" />
                    ) : (
                      <ArrowDownLeft className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-[#1E2432] truncate">
                      {j.description || getUnitLabel(j.unitCode)}
                    </div>
                    <div className="text-[11px] text-[#7A869A] truncate">
                      {getUnitLabel(j.unitCode)} · {formatDateID(j.entryDate)}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-bold text-[#1EB894] tabular-nums whitespace-nowrap shrink-0">
                    {formatShortIDR(j.totalDebit)}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Primary full-width mint-teal CTA matching bottom Checkout/Continue buttons in reference */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="w-full h-12 rounded-full bg-gradient-to-r from-[#2FD0A7] to-[#1EB894] text-white text-sm font-bold shadow-[0_12px_24px_-8px_rgba(31,185,150,0.55)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Transaksi Baru (POS)</span>
          </button>
        </div>
      </section>
    </div>
  );
}
