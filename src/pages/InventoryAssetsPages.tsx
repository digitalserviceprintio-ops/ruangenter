import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { recordStockAdjustment, recordStockPurchase, saveFixedAsset } from '../lib/dataStore.ts';
import { CASH_ACCOUNT_OPTIONS, formatDateID, formatIDR, getJakartaToday } from '../lib/format.ts';
import type { ExtendedUnitCode } from '../types.ts';
import { btnEmerald, btnPrimary, Card, EmptyState, Field, inputCls, MoneyInput, PageHeader, StatusText } from '../components/ui.tsx';

export function InventoryView() {
  const { data, user, refreshData, toast } = useApp();
  const [mode, setMode] = useState<'purchase' | 'adjust'>('purchase');
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('10');
  const [unitCost, setUnitCost] = useState('0');
  const [date, setDate] = useState(getJakartaToday());
  const [payType, setPayType] = useState<'CASH' | 'CREDIT'>('CASH');
  const [cashAccount, setCashAccount] = useState('1001');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!data || !user) return null;

  const selectedProduct = data.products.find((p) => p.id === productId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) {
      toast('Pilih produk terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'purchase') {
        await recordStockPurchase({
          ownerId: user.uid,
          accounts: data.accounts,
          settings: data.settings,
          product: selectedProduct,
          qty: Number(qty) || 0,
          unitCost: Number(unitCost) || 0,
          date,
          paymentType: payType,
          cashAccountCode: cashAccount,
          notes: notes.trim(),
        });
        toast('Pembelian stok dicatat sebagai Persediaan Barang dengan HPP Moving Weighted Average.');
      } else {
        await recordStockAdjustment({
          ownerId: user.uid,
          accounts: data.accounts,
          settings: data.settings,
          product: selectedProduct,
          qtyDelta: Number(qty) || 0,
          date,
          notes: notes.trim() || 'Stok opname',
        });
        toast('Penyesuaian stok berhasil dicatat.');
      }
      setNotes('');
      await refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memperbarui stok.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stok Barang & Mutasi Persediaan"
        subtitle="BR-006: Pembelian stok menambah Persediaan Barang (1101) — bukan beban langsung — dan memperbarui HPP Moving Weighted Average."
      />

      <Card className="p-6 space-y-4">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg">
          <button onClick={() => setMode('purchase')} className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${mode === 'purchase' ? 'bg-white text-[#142B46] shadow-xs' : 'text-slate-600'}`}>Pembelian Stok</button>
          <button onClick={() => setMode('adjust')} className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${mode === 'adjust' ? 'bg-white text-[#142B46] shadow-xs' : 'text-slate-600'}`}>Penyesuaian / Opname</button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Field label="Produk">
            <select
              className={inputCls}
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                const p = data.products.find((x) => x.id === e.target.value);
                if (p) setUnitCost(String(p.purchasePrice));
              }}
              required
            >
              <option value="">-- Pilih produk --</option>
              {data.products.filter((p) => p.status === 'ACTIVE').map((p) => (
                <option key={p.id} value={p.id}>{p.sku} · {p.name} (Stok {p.stock})</option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={mode === 'purchase' ? 'Qty Beli' : 'Perubahan Qty (+/-)'}>
            <input type="number" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} required />
          </Field>
          {mode === 'purchase' && (
            <Field label="Harga Beli / Unit (Rp)">
              <MoneyInput value={unitCost} onValueChange={setUnitCost} required />
            </Field>
          )}
          {mode === 'purchase' && (
            <>
              <Field label="Metode Pembayaran">
                <select className={inputCls} value={payType} onChange={(e) => setPayType(e.target.value as 'CASH' | 'CREDIT')}>
                  <option value="CASH">Tunai / Bank</option>
                  <option value="CREDIT">Utang Usaha (2001)</option>
                </select>
              </Field>
              {payType === 'CASH' && (
                <Field label="Akun Pembayaran">
                  <select className={inputCls} value={cashAccount} onChange={(e) => setCashAccount(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
              )}
            </>
          )}
          <div className="sm:col-span-2">
            <Field label="Catatan"><input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contoh: Restock supplier A" /></Field>
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button type="submit" disabled={submitting} className={btnEmerald}>
              {mode === 'purchase' ? 'Simpan Pembelian Stok' : 'Simpan Penyesuaian'}
            </button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-[#142B46]">Riwayat Mutasi Persediaan</h2>
        </div>
        {data.stockMovements.length === 0 ? (
          <EmptyState title="Belum ada mutasi stok" description="Seluruh pembelian, penjualan POS, retur, dan opname stok akan tercatat di sini." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">Tanggal</th>
                  <th className="py-2.5 px-3 font-medium">Produk</th>
                  <th className="py-2.5 px-3 font-medium">Jenis</th>
                  <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                  <th className="py-2.5 px-3 font-medium text-right">Biaya/Unit</th>
                  <th className="py-2.5 px-3 font-medium text-right">Stok Akhir</th>
                  <th className="py-2.5 px-5 font-medium">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-5 text-xs text-slate-600 whitespace-nowrap">{formatDateID(m.movementDate)}</td>
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-900">{m.productName}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{m.type}</td>
                    <td className={`py-2.5 px-3 text-xs font-mono tabular-nums text-right font-semibold ${m.qtyDelta > 0 ? 'text-[#16A36A]' : 'text-red-700'}`}>
                      {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(m.unitCost)}</td>
                    <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{m.stockAfter}</td>
                    <td className="py-2.5 px-5 text-xs text-slate-500">{m.notes}</td>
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

export function AssetsView() {
  const { data, user, refreshData, toast, unitLabels } = useApp();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [unitCode, setUnitCode] = useState<ExtendedUnitCode>('STORE');
  const [cost, setCost] = useState('1500000');
  const [lifeMonths, setLifeMonths] = useState('36');
  const [note, setNote] = useState('');

  if (!data || !user) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveFixedAsset(user.uid, {
      code: code.trim() || `AST-${data.fixedAssets.length + 1}`,
      name: name.trim(),
      unitCode,
      accountCode: unitCode === 'COSTUME' ? '1202' : '1201',
      acquisitionDate: getJakartaToday(),
      acquisitionCost: Math.max(0, Number(cost) || 0),
      usefulLifeMonths: Math.max(1, Number(lifeMonths) || 36),
      accumulatedDepreciation: 0,
      maintenanceNote: note.trim(),
      status: 'ACTIVE',
    });
    setCode('');
    setName('');
    setNote('');
    await refreshData();
    toast('Aset usaha berhasil dicatat.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Aset Usaha & Perawatan" subtitle="Daftar peralatan toko, printer, etalase, dan inventaris baju adat beserta estimasi penyusutan garis lurus." />

      <Card className="p-6">
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <Field label="Kode"><input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="AST-001" /></Field>
          <Field label="Nama Aset"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required placeholder="Printer Thermal 58mm" /></Field>
          <Field label="Unit">
            <select className={inputCls} value={unitCode} onChange={(e) => setUnitCode(e.target.value as ExtendedUnitCode)}>
              <option value="STORE">{unitLabels.STORE}</option>
              <option value="DIGITAL">{unitLabels.DIGITAL}</option>
              <option value="COSTUME">{unitLabels.COSTUME}</option>
              <option value="GENERAL">{unitLabels.GENERAL}</option>
            </select>
          </Field>
          <Field label="Nilai Perolehan (Rp)"><MoneyInput value={cost} onValueChange={setCost} /></Field>
          <Field label="Umur Manfaat (Bln)"><input type="number" min={1} className={inputCls} value={lifeMonths} onChange={(e) => setLifeMonths(e.target.value)} /></Field>
          <div className="sm:col-span-3 lg:col-span-4"><Field label="Catatan Perawatan"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
          <button type="submit" className={btnPrimary}><Plus className="w-4 h-4" />Tambah Aset</button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        {data.fixedAssets.length === 0 ? (
          <EmptyState title="Belum ada aset terdaftar" description="Catat peralatan toko, perangkat cetak, atau inventaris kostum untuk memantau penyusutan dan jadwal perawatan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">Kode / Nama Aset</th>
                  <th className="py-2.5 px-3 font-medium">Unit</th>
                  <th className="py-2.5 px-3 font-medium text-right">Nilai Perolehan</th>
                  <th className="py-2.5 px-3 font-medium text-right">Susut / Bulan</th>
                  <th className="py-2.5 px-3 font-medium">Perawatan</th>
                  <th className="py-2.5 px-5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.fixedAssets.map((a) => {
                  const monthlyDep = a.usefulLifeMonths > 0 ? a.acquisitionCost / a.usefulLifeMonths : 0;
                  return (
                    <tr key={a.id}>
                      <td className="py-3 px-5"><div className="text-xs font-medium text-slate-900">{a.name}</div><div className="text-[11px] font-mono text-slate-500">{a.code}</div></td>
                      <td className="py-3 px-3 text-xs text-slate-600">{a.unitCode}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(a.acquisitionCost)}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(monthlyDep)}</td>
                      <td className="py-3 px-3 text-xs text-slate-500">{a.maintenanceNote || '-'}</td>
                      <td className="py-3 px-5"><StatusText text={a.status === 'ACTIVE' ? 'Aktif' : a.status === 'MAINTENANCE' ? 'Perawatan' : 'Dilepas'} tone={a.status === 'ACTIVE' ? 'emerald' : 'amber'} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
