import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { computeIncomeStatement, filterEntriesByDate } from '../lib/accounting.ts';
import { saveSettings, updateBusinessUnit } from '../lib/dataStore.ts';
import { formatDateID, formatIDR, formatPct, getJakartaToday } from '../lib/format.ts';
import { btnPrimary, Card, EmptyState, Field, inputCls, MoneyInput, PageHeader, StatusText } from '../components/ui.tsx';

export function NotificationsView() {
  const { data, setRoute } = useApp();
  if (!data) return null;
  const today = getJakartaToday();

  const lowStock = data.products.filter((p) => p.status === 'ACTIVE' && p.stock <= p.minStock);
  const pricePending = data.products.filter((p) => p.pendingSupplierCost && p.pendingSupplierCost > 0 && p.pendingSupplierCost !== p.purchasePrice);
  const unpaidSales = data.sales.filter((s) => s.status === 'COMPLETED' && s.remainingReceivable > 0);
  const unpaidServices = data.serviceOrders.filter((o) => o.status !== 'Dibatalkan' && o.remainingReceivable > 0);
  const lateRentals = data.rentalOrders.filter((r) => !['Dikembalikan', 'Dibatalkan'].includes(r.status) && r.endDate < today);
  const legalPending = data.serviceOrders.filter((o) => o.unitCode === 'LEGAL' && ['Baru', 'Menunggu Dokumen', 'Diproses'].includes(o.status));

  const totalAlerts = lowStock.length + pricePending.length + unpaidSales.length + unpaidServices.length + lateRentals.length + legalPending.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifikasi & Peringatan Sistem"
        subtitle="Daftar tindakan prioritas berdasarkan kondisi stok, piutang, jadwal rental, dan pekerjaan jasa."
      />
      {totalAlerts === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada peringatan mendesak"
            description="Semua stok aman, tidak ada rental terlambat, dan tidak ada perubahan harga supplier yang menunggu persetujuan."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {lowStock.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#142B46]">Stok Minimum ({lowStock.length})</h2>
                <button onClick={() => setRoute('inventory')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">Buka Inventaris</button>
              </div>
              <div className="divide-y divide-slate-100">
                {lowStock.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{p.sku} · {p.name}</span>
                    <StatusText text={`Sisa ${p.stock} / min ${p.minStock}`} tone="amber" />
                  </div>
                ))}
              </div>
            </Card>
          )}

          {pricePending.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#142B46]">Perubahan Modal Supplier ({pricePending.length})</h2>
                <button onClick={() => setRoute('products')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">Tinjau Harga</button>
              </div>
              <div className="divide-y divide-slate-100">
                {pricePending.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{p.name}</span>
                    <span className="font-mono text-amber-700">{formatIDR(p.purchasePrice)} → {formatIDR(p.pendingSupplierCost || 0)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {lateRentals.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#142B46]">Rental Terlambat ({lateRentals.length})</h2>
                <button onClick={() => setRoute('costume')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">Kelola Rental</button>
              </div>
              <div className="divide-y divide-slate-100">
                {lateRentals.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{r.orderNumber} · {r.customerName}</span>
                    <StatusText text={`Batas ${formatDateID(r.endDate)}`} tone="red" />
                  </div>
                ))}
              </div>
            </Card>
          )}

          {(unpaidSales.length > 0 || unpaidServices.length > 0) && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#142B46]">Piutang Belum Lunas ({unpaidSales.length + unpaidServices.length})</h2>
                <button onClick={() => setRoute('receivables')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">Lihat Piutang</button>
              </div>
              <div className="divide-y divide-slate-100">
                {unpaidSales.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{s.invoiceNumber} · {s.customerName}</span>
                    <span className="font-mono text-amber-700">{formatIDR(s.remainingReceivable)}</span>
                  </div>
                ))}
                {unpaidServices.map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{o.orderNumber} · {o.customerName}</span>
                    <span className="font-mono text-amber-700">{formatIDR(o.remainingReceivable)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {legalPending.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#142B46]">Pesanan Legalitas Berjalan ({legalPending.length})</h2>
                <button onClick={() => setRoute('legal')} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">Buka Jasa</button>
              </div>
              <div className="divide-y divide-slate-100">
                {legalPending.map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-800">{o.orderNumber} · {o.serviceName} ({o.customerName})</span>
                    <StatusText text={o.status} tone="navy" />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

export function TargetsView() {
  const { data, user, refreshData, toast, getUnitLabel } = useApp();
  const [initialTarget, setInitialTarget] = useState(String(data?.settings.initialProfitTarget || 5000000));
  const [growthTarget, setGrowthTarget] = useState(String(data?.settings.growthProfitTarget || 10000000));
  const [unitTargets, setUnitTargets] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const u of data?.businessUnits || []) map[u.id] = String(u.monthlyTarget);
    return map;
  });
  const [saving, setSaving] = useState(false);

  if (!data || !user) return null;

  const today = getJakartaToday();
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthPnl = computeIncomeStatement(data.accounts, filterEntriesByDate(data.journalEntries, monthStart, today));
  const pctInitial = data.settings.initialProfitTarget > 0 ? (monthPnl.netProfit / data.settings.initialProfitTarget) * 100 : 0;
  const pctGrowth = data.settings.growthProfitTarget > 0 ? (monthPnl.netProfit / data.settings.growthProfitTarget) * 100 : 0;

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSettings(
        user.uid,
        {
          ...data.settings,
          initialProfitTarget: Math.max(0, Number(initialTarget) || 0),
          growthProfitTarget: Math.max(0, Number(growthTarget) || 0),
        },
        'Pembaruan target laba bulanan'
      );
      for (const u of data.businessUnits) {
        const nextVal = Math.max(0, Number(unitTargets[u.id] ?? u.monthlyTarget) || 0);
        if (nextVal !== u.monthlyTarget) {
          await updateBusinessUnit(user.uid, { ...u, monthlyTarget: nextVal });
        }
      }
      await refreshData();
      toast('Target bisnis berhasil disimpan.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan target.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Target Bisnis & Sasaran Laba"
        subtitle="Sasaran perencanaan jangka menengah (bukan jaminan hasil) untuk memantau pencapaian laba bulanan."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Progres Target Laba Awal (Bulan Ini)</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold text-[#142B46] tabular-nums">{formatIDR(monthPnl.netProfit)}</span>
            <span className="text-xs font-mono text-slate-600">dari {formatIDR(data.settings.initialProfitTarget)} ({formatPct(Math.max(0, pctInitial))})</span>
          </div>
          <div className="mt-3 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#16A36A]" style={{ width: `${Math.max(0, Math.min(100, pctInitial))}%` }} />
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Progres Target Pengembangan (Bulan Ini)</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold text-[#142B46] tabular-nums">{formatIDR(monthPnl.netProfit)}</span>
            <span className="text-xs font-mono text-slate-600">dari {formatIDR(data.settings.growthProfitTarget)} ({formatPct(Math.max(0, pctGrowth))})</span>
          </div>
          <div className="mt-3 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#142B46]" style={{ width: `${Math.max(0, Math.min(100, pctGrowth))}%` }} />
          </div>
        </Card>
      </div>

      <Card className="p-6 space-y-5">
        <h2 className="text-sm font-semibold text-[#142B46]">Konfigurasi Target</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Target Laba Awal / Bulan (Rp)">
            <MoneyInput value={initialTarget} onValueChange={setInitialTarget} />
          </Field>
          <Field label="Target Laba Pengembangan / Bulan (Rp)">
            <MoneyInput value={growthTarget} onValueChange={setGrowthTarget} />
          </Field>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <h3 className="text-xs font-semibold text-slate-700 mb-3">Target Kontribusi per Unit Usaha / Bulan</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.businessUnits.map((u) => (
              <Field key={u.id} label={`${getUnitLabel(u.code)} (${u.code})`}>
                <MoneyInput
                  value={unitTargets[u.id] ?? String(u.monthlyTarget)}
                  onValueChange={(val) => setUnitTargets((prev) => ({ ...prev, [u.id]: val }))}
                />
              </Field>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button onClick={handleSave} disabled={saving} className={btnPrimary}>
            {saving ? 'Menyimpan...' : 'Simpan Target'}
          </button>
        </div>
      </Card>
    </div>
  );
}
