import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { Sale } from '../types.ts';
import { formatDateID, formatIDR, formatShortIDR } from '../lib/format.ts';
import { MeasuredChartContainer } from './MeasuredChartContainer.tsx';
import { EmptyState } from './ui.tsx';

type ChartMode = 'daily' | 'cumulative';

interface PosAccrualPoint {
  rawDate: string;
  label: string;
  accrualRevenue: number;
  cashCollected: number;
  receivable: number;
  grossProfit: number;
  cumulativeRevenue: number;
  txCount: number;
}

interface PosAccrualTrendChartProps {
  sales: Sale[];
  start: string;
  end: string;
  unitFilter: string;
  unitLabel: string;
  isLive: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  onOpenPos: () => void;
}

/**
 * Grafik Recharts tren pendapatan akrual real-time yang dihitung langsung dari
 * tabel/koleksi transaksi POS (`sales`).
 *
 * Basis Akrual:
 * - Hanya menghitung penjualan berstatus `COMPLETED` (mengabaikan `VOIDED` & `RETURNED`).
 * - Pendapatan diakui sebesar `sale.total` (kas diterima + piutang usaha) pada tanggal transaksi.
 * - Menampilkan perbandingan Kas Diterima, Piutang Usaha, dan Laba Kotor (Total - HPP).
 */
export function PosAccrualTrendChart({
  sales,
  start,
  end,
  unitFilter,
  unitLabel,
  isLive,
  lastSyncedAt,
  syncError,
  onOpenPos,
}: PosAccrualTrendChartProps) {
  const [mode, setMode] = useState<ChartMode>('daily');

  const { series, totals } = useMemo(() => {
    const validSales = sales.filter((s) => {
      if (s.status !== 'COMPLETED') return false;
      if (unitFilter !== 'ALL' && s.unitCode !== unitFilter) return false;
      if (!s.saleDate) return false;
      return s.saleDate >= start && s.saleDate <= end;
    });

    const dailyMap = new Map<
      string,
      { accrualRevenue: number; cashCollected: number; receivable: number; grossProfit: number; txCount: number }
    >();

    let sumAccrual = 0;
    let sumCash = 0;
    let sumReceivable = 0;
    let sumGrossProfit = 0;

    for (const s of validSales) {
      const accrual = Math.max(0, Number(s.total) || 0);
      const receivable = Math.max(0, Number(s.remainingReceivable) || 0);
      const cash = Math.max(0, Math.min(accrual, Number(s.paidAmount) || 0));
      const hpp = Math.max(0, Number(s.hppTotal) || 0);
      const gross = accrual - hpp;

      sumAccrual += accrual;
      sumCash += cash;
      sumReceivable += receivable;
      sumGrossProfit += gross;

      const prev = dailyMap.get(s.saleDate) || {
        accrualRevenue: 0,
        cashCollected: 0,
        receivable: 0,
        grossProfit: 0,
        txCount: 0,
      };
      dailyMap.set(s.saleDate, {
        accrualRevenue: prev.accrualRevenue + accrual,
        cashCollected: prev.cashCollected + cash,
        receivable: prev.receivable + receivable,
        grossProfit: prev.grossProfit + gross,
        txCount: prev.txCount + 1,
      });
    }

    let runningTotal = 0;
    const points: PosAccrualPoint[] = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([rawDate, agg]) => {
        runningTotal += agg.accrualRevenue;
        return {
          rawDate,
          label: formatDateID(rawDate).slice(0, 6),
          accrualRevenue: agg.accrualRevenue,
          cashCollected: agg.cashCollected,
          receivable: agg.receivable,
          grossProfit: agg.grossProfit,
          cumulativeRevenue: runningTotal,
          txCount: agg.txCount,
        };
      });

    return {
      series: points,
      totals: {
        accrualRevenue: sumAccrual,
        cashCollected: sumCash,
        receivable: sumReceivable,
        grossProfit: sumGrossProfit,
        txCount: validSales.length,
      },
    };
  }, [sales, start, end, unitFilter]);

  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div data-glass-card="" className="admin-card p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-8 h-8 rounded-xl bg-[#DFF3E6] text-[#0D9A3D] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-semibold text-[#0F2A1F]">
              Tren Pendapatan Akrual POS
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                isLive
                  ? 'bg-[#DFF3E6] text-[#0D9A3D]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isLive ? 'bg-[#0D9A3D] animate-pulse' : 'bg-slate-400'
                }`}
              />
              {isLive ? 'Real-time' : 'Sinkronisasi'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Basis akrual dari transaksi POS berstatus selesai ·{' '}
            {unitFilter === 'ALL' ? 'Semua unit' : `Unit ${unitLabel}`} ({formatDateID(start)} –{' '}
            {formatDateID(end)})
            {syncedTimeLabel ? ` · Pembaruan ${syncedTimeLabel}` : ''}
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="inline-flex items-center p-1 rounded-full bg-[#F2F6F3] shrink-0">
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'daily'
                ? 'bg-white text-[#0F2A1F] shadow-xs'
                : 'text-slate-500 hover:text-[#0F2A1F]'
            }`}
          >
            Harian
          </button>
          <button
            type="button"
            onClick={() => setMode('cumulative')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'cumulative'
                ? 'bg-white text-[#0F2A1F] shadow-xs'
                : 'text-slate-500 hover:text-[#0F2A1F]'
            }`}
          >
            Kumulatif
          </button>
        </div>
      </div>

      {syncError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {syncError}
        </div>
      )}

      {/* Accrual Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#F6FAF7] border border-[#DFF3E6] px-3 py-2.5">
          <div className="text-[11px] text-slate-500">Pendapatan Akrual</div>
          <div className="mt-0.5 text-sm font-bold font-mono tabular-nums text-[#0F2A1F]">
            {formatIDR(totals.accrualRevenue)}
          </div>
          <div className="text-[10px] text-[#0D9A3D] font-mono tabular-nums">
            {totals.txCount} nota selesai
          </div>
        </div>

        <div className="rounded-xl bg-[#FAFCFB] border border-slate-100 px-3 py-2.5">
          <div className="text-[11px] text-slate-500">Kas Diterima</div>
          <div className="mt-0.5 text-sm font-bold font-mono tabular-nums text-[#0D9A3D]">
            {formatIDR(totals.cashCollected)}
          </div>
          <div className="text-[10px] text-slate-500">Tunai / Transfer / QRIS</div>
        </div>

        <div className="rounded-xl bg-[#FAFCFB] border border-slate-100 px-3 py-2.5">
          <div className="text-[11px] text-slate-500">Piutang Timbul</div>
          <div
            className={`mt-0.5 text-sm font-bold font-mono tabular-nums ${
              totals.receivable > 0 ? 'text-amber-700' : 'text-[#0F2A1F]'
            }`}
          >
            {formatIDR(totals.receivable)}
          </div>
          <div className="text-[10px] text-slate-500">Belum lunas dari POS</div>
        </div>

        <div className="rounded-xl bg-[#FAFCFB] border border-slate-100 px-3 py-2.5">
          <div className="text-[11px] text-slate-500">Laba Kotor POS</div>
          <div
            className={`mt-0.5 text-sm font-bold font-mono tabular-nums ${
              totals.grossProfit < 0 ? 'text-red-600' : 'text-[#0D9A3D]'
            }`}
          >
            {formatIDR(totals.grossProfit)}
          </div>
          <div className="text-[10px] text-slate-500">Akrual dikurangi HPP</div>
        </div>
      </div>

      {/* Chart Canvas */}
      {series.length === 0 ? (
        <div className="py-2">
          <EmptyState
            title="Belum ada transaksi POS pada periode ini"
            description="Catat penjualan melalui menu POS. Grafik tren pendapatan akrual akan otomatis diperbarui secara real-time."
            action={
              <button
                type="button"
                onClick={onOpenPos}
                className="px-4 py-2 rounded-full bg-[#0D9A3D] hover:bg-[#0b8333] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Buka Kasir POS
              </button>
            }
          />
        </div>
      ) : (
        <MeasuredChartContainer height={256}>
            <ComposedChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 2 }}>
              <defs>
                <linearGradient id="posAccrualGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0D9A3D" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0D9A3D" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatShortIDR(Number(v))}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip
                contentStyle={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  boxShadow: '0 10px 24px -10px rgba(15, 42, 31, 0.22)',
                  fontSize: '12px',
                  color: '#0F2A1F',
                }}
                labelFormatter={(_, payload) => {
                  const pt = payload?.[0]?.payload as PosAccrualPoint | undefined;
                  if (!pt) return '';
                  return `${formatDateID(pt.rawDate)} · ${pt.txCount} nota POS`;
                }}
                formatter={(val, name) => [formatIDR(Number(val)), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />

              {mode === 'daily' ? (
                <>
                  <Bar
                    dataKey="accrualRevenue"
                    name="Pendapatan Akrual"
                    fill="#0D9A3D"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <Bar
                    dataKey="cashCollected"
                    name="Kas Diterima"
                    fill="#86EFAC"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <Line
                    type="monotone"
                    dataKey="grossProfit"
                    name="Laba Kotor"
                    stroke="#0F5132"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#0F5132', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </>
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="cumulativeRevenue"
                    name="Akumulasi Akrual POS"
                    stroke="#0D9A3D"
                    strokeWidth={2.5}
                    fill="url(#posAccrualGrad)"
                    dot={{ r: 3.5, fill: '#0D9A3D', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="accrualRevenue"
                    name="Omzet Harian"
                    stroke="#0F5132"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </>
              )}
            </ComposedChart>
        </MeasuredChartContainer>
      )}
    </div>
  );
}
