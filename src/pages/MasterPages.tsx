import React, { useMemo, useState } from 'react';
import { Archive, ArrowUpRight, Image as ImageIcon, Pencil, Plus, RefreshCw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { calculatePricing } from '../lib/accounting.ts';
import {
  deleteBusinessUnit,
  deleteCategory,
  deleteCustomer,
  deleteProduct,
  deleteServiceItem,
  deleteSupplier,
  saveCategory,
  saveCustomer,
  saveProduct,
  saveServiceItem,
  saveSupplier,
  seedKonterSampleCatalog,
  updateBusinessUnit,
} from '../lib/dataStore.ts';
import { formatIDR, formatPct, safeImageUrl } from '../lib/format.ts';
import { DEFAULT_INITIAL_ALLOCATION, KONTER_IMAGE_PRESETS } from '../lib/seedData.ts';
import type { BusinessUnit, NavRoute, Product, ServiceItem, UnitCode } from '../types.ts';
import { btnDanger, btnEmerald, btnPrimary, btnSecondary, Card, EmptyState, Field, inputCls, MoneyInput, PageHeader, StatusText } from '../components/ui.tsx';

function generateNextCode(existingCodes: string[], prefix: string): string {
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  for (const raw of existingCodes) {
    const match = raw.trim().match(regex);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let next = maxNum + 1;
  let candidate = `${prefix}-${String(next).padStart(3, '0')}`;
  while (used.has(candidate.toUpperCase())) {
    next += 1;
    candidate = `${prefix}-${String(next).padStart(3, '0')}`;
  }
  return candidate;
}

const UNIT_TO_ROUTE: Record<UnitCode, NavRoute> = {
  STORE: 'pos',
  CASH: 'cash',
  LEGAL: 'legal',
  COSTUME: 'costume',
  DIGITAL: 'digital',
};

export function BusinessUnitsView() {
  const { data, user, unitLabels, getUnitLabel, applyBusinessUnitLocal, refreshData, setRoute, toast } = useApp();
  const [editing, setEditing] = useState<BusinessUnit | null>(null);
  const [editName, setEditName] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editCapital, setEditCapital] = useState('0');
  const [editTarget, setEditTarget] = useState('0');
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<BusinessUnit | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!data || !user) return null;

  const getUnitUsageCount = (code: UnitCode) => {
    const journals = data.journalEntries.filter((j) => j.unitCode === code).length;
    const prods = data.products.filter((p) => p.unitCode === code).length;
    const srvs = data.services.filter((s) => s.unitCode === code).length;
    const orders = data.serviceOrders.filter((o) => o.unitCode === code).length;
    const rentals = code === 'COSTUME' ? data.rentalItems.length + data.rentalOrders.length : 0;
    const cashTx = code === 'CASH' ? data.cashTransactions.length : 0;
    return journals + prods + srvs + orders + rentals + cashTx;
  };

  const handleDeleteUnit = async () => {
    if (!confirmDelete) return;
    const usage = getUnitUsageCount(confirmDelete.code);
    if (usage > 0) {
      toast(
        `Unit "${getUnitLabel(confirmDelete.code)}" memiliki ${usage} data/transaksi terkait. Ubah status ke Nonaktif untuk menjaga keutuhan laporan.`,
        'error'
      );
      setConfirmDelete(null);
      return;
    }
    setDeleting(true);
    try {
      await deleteBusinessUnit(user.uid, confirmDelete);
      const removedName = getUnitLabel(confirmDelete.code);
      setConfirmDelete(null);
      await refreshData();
      toast(`Unit usaha "${removedName}" berhasil dihapus.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus unit usaha.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openEdit = (u: BusinessUnit) => {
    setEditing(u);
    setEditName(getUnitLabel(u.code));
    setEditModel(u.revenueModel);
    setEditCapital(String(u.plannedCapital || 0));
    setEditTarget(String(u.monthlyTarget || 0));
    setEditActive(Boolean(u.active));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const trimmedName = editName.trim();
    const trimmedModel = editModel.trim();
    if (!trimmedName) {
      toast('Nama unit usaha wajib diisi.', 'error');
      return;
    }
    if (!trimmedModel) {
      toast('Deskripsi / model pendapatan wajib diisi.', 'error');
      return;
    }
    const updated: BusinessUnit = {
      ...editing,
      name: trimmedName,
      revenueModel: trimmedModel,
      plannedCapital: Math.max(0, Number(editCapital) || 0),
      monthlyTarget: Math.max(0, Number(editTarget) || 0),
      active: editActive,
    };
    const prevName = getUnitLabel(editing.code);
    setSaving(true);
    try {
      await updateBusinessUnit(
        user.uid,
        updated,
        `Unit usaha ${editing.code} diperbarui: "${prevName}" → "${trimmedName}" (Status: ${editActive ? 'Aktif' : 'Nonaktif'})`
      );
      applyBusinessUnitLocal(updated);
      setEditing(null);
      await refreshData();
      toast(`Unit usaha "${trimmedName}" berhasil diperbarui & tersinkron ke menu Operasional.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memperbarui unit usaha.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lima Unit Bisnis MPOS Kasir"
        subtitle="Ubah nama, deskripsi, modal rencana, target bulanan, atau status unit usaha. Perubahan langsung tersinkron otomatis ke menu Operasional, Dashboard, dan Laporan."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.businessUnits.map((u) => {
          const displayName = getUnitLabel(u.code);
          const opRoute = UNIT_TO_ROUTE[u.code];
          return (
            <Card key={u.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-500">{u.code}</span>
                      <StatusText text={u.active ? 'Aktif' : 'Nonaktif'} tone={u.active ? 'emerald' : 'amber'} />
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-[#142B46]">{displayName}</h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#142B46] transition-colors cursor-pointer"
                      title={`Edit ${displayName}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(u)}
                      className="inline-flex items-center justify-center p-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title={`Hapus ${displayName}`}
                      aria-label={`Hapus ${displayName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{u.revenueModel}</p>
              </div>

              <div className="space-y-3">
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <div className="text-slate-500">Modal Rencana</div>
                    <div className="font-mono font-semibold text-[#142B46] tabular-nums mt-0.5">{formatIDR(u.plannedCapital)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Target Bulanan</div>
                    <div className="font-mono font-semibold text-[#16A36A] tabular-nums mt-0.5">{formatIDR(u.monthlyTarget)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRoute(opRoute)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-50 text-[#142B46] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Buka Menu {displayName}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !saving && setEditing(null)}
        >
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
          <Card className="w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-slate-500">Kode Unit: {editing.code}</div>
                <h2 className="text-base font-semibold text-[#142B46] mt-0.5">Edit Unit Usaha</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nama &amp; status akan langsung diperbarui di menu Operasional, Dashboard, Profit Center, dan Laporan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={saving}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <Field label="Nama Unit Usaha">
                <input
                  className={inputCls}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={80}
                  required
                  placeholder="Contoh: Konter & Printing"
                />
              </Field>
              <Field label="Deskripsi / Model Pendapatan">
                <textarea
                  className={inputCls}
                  rows={3}
                  value={editModel}
                  onChange={(e) => setEditModel(e.target.value)}
                  maxLength={300}
                  required
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Modal Rencana (Rp)">
                  <MoneyInput value={editCapital} onValueChange={setEditCapital} />
                </Field>
                <Field label="Target Bulanan (Rp)">
                  <MoneyInput value={editTarget} onValueChange={setEditTarget} />
                </Field>
              </div>
              <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-[#142B46]">Status Unit Operasional</div>
                  <div className="text-[11px] text-slate-500">
                    Unit nonaktif tetap dapat dilihat riwayatnya namun ditandai &quot;Off&quot; di menu Operasional.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 accent-[#16A36A] shrink-0"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={saving}
                  className={btnSecondary}
                >
                  Batal
                </button>
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving ? 'Menyimpan...' : 'Simpan & Sinkronkan'}
                </button>
              </div>
            </form>
          </Card>
          </div>
        </div>
      )}

      {confirmDelete && (() => {
        const usageCount = getUnitUsageCount(confirmDelete.code);
        const delName = getUnitLabel(confirmDelete.code);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={() => !deleting && setConfirmDelete(null)}
          >
            <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <Card className="w-full p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-red-600">Hapus Unit Usaha</div>
                    <h2 className="text-base font-semibold text-[#142B46] mt-0.5">
                      Hapus &quot;{delName}&quot;?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    disabled={deleting}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Tutup"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {usageCount > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
                    Unit <strong>{delName}</strong> memiliki <strong>{usageCount} data/transaksi</strong> terkait (jurnal, produk, jasa, atau order). Demi keamanan akuntansi, unit ini tidak dapat dihapus — silakan ubah statusnya menjadi <strong>Nonaktif</strong> melalui tombol Edit.
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Unit usaha <strong>{delName} ({confirmDelete.code})</strong> belum memiliki transaksi terkait dan akan dihapus permanen dari daftar unit Anda.
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(null)}
                    disabled={deleting}
                    className={btnSecondary}
                  >
                    Batal
                  </button>
                  {usageCount === 0 && (
                    <button
                      type="button"
                      onClick={handleDeleteUnit}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      {deleting ? 'Menghapus...' : 'Ya, Hapus Unit'}
                    </button>
                  )}
                </div>
              </Card>
            </div>
          </div>
        );
      })()}

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-[#142B46]">Strategi Alokasi Modal Awal (Rp15.000.000)</h2>
          <p className="text-xs text-slate-500 mt-0.5">Pembelian stok dicatat sebagai persediaan, aset dicatat sebagai aset, modal tarik tunai dipisahkan dari omzet.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                <th className="py-2.5 px-5 font-medium">Pos Alokasi</th>
                <th className="py-2.5 px-3 font-medium">Akun Tujuan</th>
                <th className="py-2.5 px-3 font-medium">Unit</th>
                <th className="py-2.5 px-5 font-medium text-right">Anggaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DEFAULT_INITIAL_ALLOCATION.map((a) => (
                <tr key={a.key}>
                  <td className="py-2.5 px-5 text-slate-800">{a.label}</td>
                  <td className="py-2.5 px-3 text-xs font-mono text-slate-600">{a.debitAccount} · {a.debitName}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{unitLabels[a.unit] || a.unit}</td>
                  <td className="py-2.5 px-5 font-mono tabular-nums text-right text-[#142B46]">{formatIDR(a.amount)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="py-2.5 px-5 text-[#142B46]" colSpan={3}>Total Perencanaan Modal Awal</td>
                <td className="py-2.5 px-5 font-mono tabular-nums text-right text-[#142B46]">{formatIDR(15_000_000)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function ProductsServicesView() {
  const { data, user, refreshData, toast, unitLabels } = useApp();
  const [tab, setTab] = useState<'products' | 'services'>('products');
  const [search, setSearch] = useState('');
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [showProdForm, setShowProdForm] = useState(false);

  const [pSku, setPSku] = useState('');
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCat, setPCat] = useState('Aksesoris HP');
  const [pSup, setPSup] = useState('');
  const [pBuy, setPBuy] = useState('0');
  const [pShip, setPShip] = useState('0');
  const [pExtra, setPExtra] = useState('0');
  const [pSell, setPSell] = useState('0');
  const [pMargin, setPMargin] = useState('35');
  const [pStock, setPStock] = useState('0');
  const [pMin, setPMin] = useState('3');
  const [pUnit, setPUnit] = useState('pcs');
  const [pImageUrl, setPImageUrl] = useState('');
  const [autoPrice, setAutoPrice] = useState(true);
  const [seedingKonter, setSeedingKonter] = useState(false);

  const [showSrvForm, setShowSrvForm] = useState(false);
  const [editingSrv, setEditingSrv] = useState<ServiceItem | null>(null);
  const [sCode, setSCode] = useState('');
  const [sName, setSName] = useState('');
  const [sUnit, setSUnit] = useState<'LEGAL' | 'DIGITAL'>('LEGAL');
  const [sRate, setSRate] = useState('0');
  const [sCost, setSCost] = useState('0');
  const [sTime, setSTime] = useState('');
  const [sLabel, setSLabel] = useState('paket');
  const [sImageUrl, setSImageUrl] = useState('');

  if (!data || !user) return null;

  const prodCalc = calculatePricing({
    purchasePrice: Math.max(0, Number(pBuy) || 0),
    shippingCost: Math.max(0, Number(pShip) || 0),
    extraCost: Math.max(0, Number(pExtra) || 0),
    targetMarginPct: Math.min(95, Math.max(0, Number(pMargin) || 0)),
    markupPct: 0,
    discountPct: 0,
  });

  const recalcSellPrice = (buyStr: string, shipStr: string, extraStr: string, marginStr: string) => {
    const res = calculatePricing({
      purchasePrice: Math.max(0, Number(buyStr) || 0),
      shippingCost: Math.max(0, Number(shipStr) || 0),
      extraCost: Math.max(0, Number(extraStr) || 0),
      targetMarginPct: Math.min(95, Math.max(0, Number(marginStr) || 0)),
      markupPct: 0,
      discountPct: 0,
    });
    setPSell(String(Math.round(res.marginPrice)));
  };

  const handleProdCostChange = (
    field: 'buy' | 'ship' | 'extra' | 'margin',
    value: string
  ) => {
    const nextBuy = field === 'buy' ? value : pBuy;
    const nextShip = field === 'ship' ? value : pShip;
    const nextExtra = field === 'extra' ? value : pExtra;
    const nextMargin = field === 'margin' ? value : pMargin;

    if (field === 'buy') setPBuy(value);
    if (field === 'ship') setPShip(value);
    if (field === 'extra') setPExtra(value);
    if (field === 'margin') setPMargin(value);

    if (autoPrice) {
      recalcSellPrice(nextBuy, nextShip, nextExtra, nextMargin);
    }
  };

  const openNewProd = () => {
    setEditingProd(null);
    setPSku(generateNextCode(data.products.map((p) => p.sku), 'SKU'));
    setPName('');
    setPBrand('');
    setPCat(data.categories.find((c) => c.kind === 'PRODUCT')?.name || 'Aksesoris HP');
    setPSup(data.suppliers[0]?.name || '');
    setPBuy('0');
    setPShip('0');
    setPExtra('0');
    setPSell('0');
    setPMargin('35');
    setPStock('0');
    setPMin('3');
    setPUnit('pcs');
    setPImageUrl('');
    setAutoPrice(true);
    setShowProdForm(true);
  };

  const openEditProd = (p: Product) => {
    setEditingProd(p);
    setPSku(p.sku);
    setPName(p.name);
    setPBrand(p.brand || '');
    setPCat(p.categoryName || '');
    setPSup(p.supplierName || '');
    setPBuy(String(p.purchasePrice));
    setPShip(String(p.shippingCost || 0));
    setPExtra(String(p.extraCost || 0));
    setPSell(String(p.sellPrice));
    setPMargin(String(p.targetMarginPct ?? 35));
    setPStock(String(p.stock));
    setPMin(String(p.minStock));
    setPUnit(p.unitLabel || 'pcs');
    setPImageUrl(p.imageUrl || '');
    setAutoPrice(true);
    setShowProdForm(true);
  };

  const handleSaveProd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      toast('Nama produk wajib diisi.', 'error');
      return;
    }
    const finalSku = pSku.trim() || generateNextCode(data.products.map((p) => p.sku), 'SKU');
    const buy = Math.max(0, Number(pBuy) || 0);
    const ship = Math.max(0, Number(pShip) || 0);
    const extra = Math.max(0, Number(pExtra) || 0);
    const unitModal = buy + ship + extra;
    const computedSell = autoPrice ? Math.round(prodCalc.marginPrice) : Math.max(0, Number(pSell) || 0);
    try {
      await saveProduct(
        user.uid,
        {
          sku: finalSku,
          name: pName.trim(),
          brand: pBrand.trim(),
          categoryName: pCat,
          supplierName: pSup,
          unitCode:
            editingProd?.unitCode ||
            (pCat === 'Pulsa & Paket Data' || pCat === 'PPOB & Tagihan' ? 'DIGITAL' : 'STORE'),
          purchasePrice: buy,
          shippingCost: ship,
          extraCost: extra,
          avgCost: editingProd ? editingProd.avgCost : unitModal,
          sellPrice: computedSell,
          targetMarginPct: Math.min(95, Math.max(0, Number(pMargin) || 0)),
          stock: editingProd ? editingProd.stock : Math.max(0, Number(pStock) || 0),
          minStock: Math.max(0, Number(pMin) || 0),
          unitLabel: pUnit || 'pcs',
          status: editingProd?.status || 'ACTIVE',
          usedInTransactions: editingProd?.usedInTransactions || false,
          ...(pImageUrl.trim() ? { imageUrl: pImageUrl.trim().slice(0, 300) } : {}),
        },
        editingProd || undefined
      );
      setShowProdForm(false);
      await refreshData();
      toast('Produk berhasil disimpan.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan produk.', 'error');
    }
  };

  const handleApproveSupplierPrice = async (p: Product) => {
    if (!p.pendingSupplierCost) return;
    const nextBuy = p.pendingSupplierCost;
    await saveProduct(
      user.uid,
      {
        ...p,
        purchasePrice: nextBuy,
        pendingSupplierCost: undefined,
      },
      p
    );
    await refreshData();
    toast(`Harga beli dasar ${p.name} disetujui ke ${formatIDR(nextBuy)}.`);
  };

  const handleArchiveProd = async (p: Product) => {
    await saveProduct(user.uid, { ...p, status: p.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE' }, p);
    await refreshData();
    toast(`Produk ${p.name} diperbarui.`);
  };

  const handleDeleteProd = async (p: Product) => {
    try {
      await deleteProduct(p);
      await refreshData();
      toast(`Produk ${p.name} dihapus.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus produk.', 'error');
    }
  };

  const openNewSrv = () => {
    setEditingSrv(null);
    setSCode(generateNextCode(data.services.map((s) => s.code), 'JSA'));
    setSName('');
    setSUnit('LEGAL');
    setSRate('0');
    setSCost('0');
    setSTime('1-3 hari');
    setSLabel('paket');
    setSImageUrl('');
    setShowSrvForm(true);
  };

  const openEditSrv = (s: ServiceItem) => {
    setEditingSrv(s);
    setSCode(s.code);
    setSName(s.name);
    setSUnit(s.unitCode);
    setSRate(String(s.standardRate));
    setSCost(String(s.directCostEstimate));
    setSTime(s.estimatedTime || '');
    setSLabel(s.unitLabel || 'paket');
    setSImageUrl(s.imageUrl || '');
    setShowSrvForm(true);
  };

  const handleSaveSrv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    const prefix = sUnit === 'LEGAL' ? 'JSA' : 'KNT';
    const finalCode = sCode.trim() || generateNextCode(data.services.map((s) => s.code), prefix);
    await saveServiceItem(
      user.uid,
      {
        code: finalCode,
        name: sName.trim(),
        unitCode: sUnit,
        standardRate: Math.max(0, Number(sRate) || 0),
        directCostEstimate: Math.max(0, Number(sCost) || 0),
        estimatedTime: sTime.trim(),
        unitLabel: sLabel.trim(),
        ...(sImageUrl.trim() ? { imageUrl: sImageUrl.trim().slice(0, 300) } : {}),
        status: 'ACTIVE',
      },
      editingSrv?.id
    );
    setShowSrvForm(false);
    await refreshData();
    toast('Katalog jasa berhasil disimpan.');
  };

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
        toast('Semua contoh produk & jasa Konter beserta gambarnya sudah tersinkron.');
      } else {
        toast(`Berhasil sinkron Konter: +${res.addedProducts} produk, +${res.addedServices} jasa, ${res.updatedImages} gambar.`);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memuat contoh produk Konter.', 'error');
    } finally {
      setSeedingKonter(false);
    }
  };

  const q = search.toLowerCase();
  const filteredProds = data.products.filter(
    (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
  );
  const filteredSrvs = data.services.filter(
    (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Produk & Jasa"
        subtitle={`Kelola barang dagang ${unitLabels.STORE} serta katalog tarif ${unitLabels.LEGAL} & ${unitLabels.DIGITAL}.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSeedKonter}
              disabled={seedingKonter}
              className={btnSecondary}
            >
              <Sparkles className="w-4 h-4 text-[#0D9A3D]" />
              {seedingKonter ? 'Menyinkronkan...' : 'Muat Contoh Konter'}
            </button>
            {tab === 'products' ? (
              <button onClick={openNewProd} className={btnEmerald}>
                <Plus className="w-4 h-4" />
                Tambah Produk
              </button>
            ) : (
              <button onClick={openNewSrv} className={btnEmerald}>
                <Plus className="w-4 h-4" />
                Tambah Jasa
              </button>
            )}
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg">
          <button
            onClick={() => setTab('products')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'products' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
          >
            Produk Barang ({data.products.length})
          </button>
          <button
            onClick={() => setTab('services')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'services' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
          >
            Katalog Jasa ({data.services.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Cari nama atau kode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pl-9`}
          />
        </div>
      </div>

      {showProdForm && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#142B46]">
              {editingProd ? 'Ubah Produk' : 'Tambah Produk Baru'}
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E8F6EE] text-[#0D9A3D] text-[11px] font-semibold">
              SKU &amp; Harga Jual Otomatis (Rumus Kalkulator Harga)
            </span>
          </div>
          <form onSubmit={handleSaveProd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="SKU (Generate Otomatis)">
              <div className="flex gap-1.5">
                <input
                  className={`${inputCls} font-mono`}
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  placeholder="Otomatis..."
                  required
                />
                <button
                  type="button"
                  onClick={() => setPSku(generateNextCode(data.products.map((p) => p.sku), 'SKU'))}
                  title="Generate SKU baru otomatis"
                  aria-label="Generate SKU baru otomatis"
                  className="px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </Field>
            <Field label="Nama Produk"><input className={inputCls} value={pName} onChange={(e) => setPName(e.target.value)} required /></Field>
            <Field label="Merek"><input className={inputCls} value={pBrand} onChange={(e) => setPBrand(e.target.value)} /></Field>
            <Field label="Kategori">
              <select className={inputCls} value={pCat} onChange={(e) => setPCat(e.target.value)}>
                {data.categories.filter((c) => c.kind === 'PRODUCT').map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Harga Beli (Rp)">
              <MoneyInput value={pBuy} onValueChange={(v) => handleProdCostChange('buy', v)} />
            </Field>
            <Field label="Ongkir / Unit (Rp)" hint="Menyesuaikan modal per unit">
              <MoneyInput value={pShip} onValueChange={(v) => handleProdCostChange('ship', v)} />
            </Field>
            <Field label="Biaya Tambahan (Rp)" hint="Kemasan, admin, dll.">
              <MoneyInput value={pExtra} onValueChange={(v) => handleProdCostChange('extra', v)} />
            </Field>
            <Field label="Target Margin (%)">
              <input
                type="number"
                min={0}
                max={95}
                className={inputCls}
                value={pMargin}
                onChange={(e) => handleProdCostChange('margin', e.target.value)}
              />
            </Field>
            <Field
              label={autoPrice ? 'Harga Jual Otomatis (Rp)' : 'Harga Jual Manual (Rp)'}
              hint={
                autoPrice
                  ? 'Terhitung otomatis: Modal ÷ (1 − Margin%)'
                  : 'Mode manual aktif — klik Hitung Ulang untuk sinkronkan'
              }
            >
              <div className="flex gap-1.5">
                <MoneyInput
                  value={pSell}
                  onValueChange={(v) => {
                    setAutoPrice(false);
                    setPSell(v);
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setAutoPrice(true);
                    recalcSellPrice(pBuy, pShip, pExtra, pMargin);
                  }}
                  title="Hitung ulang otomatis sesuai kalkulator harga"
                  className={`px-2.5 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                    autoPrice
                      ? 'border-[#BFE7CE] bg-[#DFF3E6] text-[#0D9A3D]'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Auto
                </button>
              </div>
            </Field>
            {!editingProd && <Field label="Stok Awal (Qty)" hint="Untuk menambah stok bernilai persediaan gunakan Pembelian Stok"><input type="number" min={0} className={inputCls} value={pStock} onChange={(e) => setPStock(e.target.value)} /></Field>}
            <Field label="Stok Minimum"><input type="number" min={0} className={inputCls} value={pMin} onChange={(e) => setPMin(e.target.value)} /></Field>
            <Field label="Satuan"><input className={inputCls} value={pUnit} onChange={(e) => setPUnit(e.target.value)} /></Field>

            {/* Live Pricing Summary Strip synced with Price Calculator */}
            <div className="sm:col-span-2 lg:col-span-4 rounded-xl bg-[#F6FAF7] border border-[#DFF3E6] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Total Modal / Unit</div>
                <div className="font-mono font-bold text-[#0F2A1F] tabular-nums mt-0.5">
                  {formatIDR(prodCalc.unitModal)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Harga Jual Rekomendasi</div>
                <div className="font-mono font-bold text-[#0D9A3D] tabular-nums mt-0.5">
                  {formatIDR(prodCalc.marginPrice)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Est. Laba Kotor / Unit</div>
                <div className="font-mono font-bold text-[#0D9A3D] tabular-nums mt-0.5">
                  {formatIDR((Number(pSell) || 0) - prodCalc.unitModal)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Harga Minimum (+5%)</div>
                <div className="font-mono font-semibold text-slate-700 tabular-nums mt-0.5">
                  {formatIDR(prodCalc.minimumPrice)}
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#142B46]">
                  <ImageIcon className="w-4 h-4 text-[#0D9A3D]" />
                  <span>Gambar Produk (tersinkron ke Konter &amp; POS)</span>
                </div>
                {pImageUrl && (
                  <button
                    type="button"
                    onClick={() => setPImageUrl('')}
                    className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    Hapus gambar
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {KONTER_IMAGE_PRESETS.map((preset) => {
                  const selected = pImageUrl === preset.url;
                  return (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setPImageUrl(preset.url)}
                      title={preset.label}
                      className={`group flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-[11px] cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#16A36A] bg-[#DFF3E6] text-[#0D9A3D] font-semibold'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      <img src={preset.url} alt={preset.label} className="w-6 h-6 rounded object-cover" />
                      <span className="hidden sm:inline">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                className={`${inputCls} text-xs`}
                placeholder="Atau tempel URL gambar (/assets/konter/... atau https://...)"
                value={pImageUrl}
                onChange={(e) => setPImageUrl(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowProdForm(false)} className={btnSecondary}>Batal</button>
              <button type="submit" className={btnPrimary}>Simpan Produk</button>
            </div>
          </form>
        </Card>
      )}

      {showSrvForm && (
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[#142B46] mb-4">{editingSrv ? 'Ubah Jasa' : 'Tambah Jasa Baru'}</h2>
          <form onSubmit={handleSaveSrv} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Kode Jasa (Generate Otomatis)">
              <div className="flex gap-1.5">
                <input
                  className={`${inputCls} font-mono`}
                  value={sCode}
                  onChange={(e) => setSCode(e.target.value)}
                  placeholder="Otomatis..."
                  required
                />
                <button
                  type="button"
                  onClick={() =>
                    setSCode(
                      generateNextCode(
                        data.services.map((s) => s.code),
                        sUnit === 'LEGAL' ? 'JSA' : 'KNT'
                      )
                    )
                  }
                  title="Generate kode jasa baru otomatis"
                  aria-label="Generate kode jasa baru otomatis"
                  className="px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </Field>
            <Field label="Nama Layanan"><input className={inputCls} value={sName} onChange={(e) => setSName(e.target.value)} required /></Field>
            <Field label="Unit Usaha">
              <select
                className={inputCls}
                value={sUnit}
                onChange={(e) => {
                  const nextUnit = e.target.value as 'LEGAL' | 'DIGITAL';
                  setSUnit(nextUnit);
                  if (!editingSrv) {
                    setSCode(
                      generateNextCode(
                        data.services.map((s) => s.code),
                        nextUnit === 'LEGAL' ? 'JSA' : 'KNT'
                      )
                    );
                  }
                }}
              >
                <option value="LEGAL">Jasa</option>
                <option value="DIGITAL">Konter</option>
              </select>
            </Field>
            <Field label="Tarif Standar (Rp)"><MoneyInput value={sRate} onValueChange={setSRate} /></Field>
            <Field label="Estimasi Biaya Langsung (Rp)"><MoneyInput value={sCost} onValueChange={setSCost} /></Field>
            <Field label="Estimasi Waktu / Satuan">
              <div className="flex gap-2">
                <input className={inputCls} placeholder="1-3 hari" value={sTime} onChange={(e) => setSTime(e.target.value)} />
                <input className={`${inputCls} w-28`} placeholder="lembar" value={sLabel} onChange={(e) => setSLabel(e.target.value)} />
              </div>
            </Field>
            <div className="sm:col-span-2 lg:col-span-3 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#142B46]">
                  <ImageIcon className="w-4 h-4 text-[#0D9A3D]" />
                  <span>Gambar Layanan (tersinkron ke Konter)</span>
                </div>
                {sImageUrl && (
                  <button
                    type="button"
                    onClick={() => setSImageUrl('')}
                    className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    Hapus gambar
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {KONTER_IMAGE_PRESETS.map((preset) => {
                  const selected = sImageUrl === preset.url;
                  return (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setSImageUrl(preset.url)}
                      title={preset.label}
                      className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-[11px] cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#16A36A] bg-[#DFF3E6] text-[#0D9A3D] font-semibold'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      <img src={preset.url} alt={preset.label} className="w-6 h-6 rounded object-cover" />
                      <span className="hidden sm:inline">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                className={`${inputCls} text-xs`}
                placeholder="Atau tempel URL gambar (/assets/konter/... atau https://...)"
                value={sImageUrl}
                onChange={(e) => setSImageUrl(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSrvForm(false)} className={btnSecondary}>Batal</button>
              <button type="submit" className={btnPrimary}>Simpan Jasa</button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'products' ? (
        <Card className="overflow-hidden">
          {filteredProds.length === 0 ? (
            <EmptyState title="Belum ada produk terdaftar" description="Tambahkan produk aksesoris HP/komputer untuk mulai bertransaksi di Integrated POS." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">SKU / Produk</th>
                    <th className="py-2.5 px-3 font-medium">Kategori</th>
                    <th className="py-2.5 px-3 font-medium text-right">HPP Rata²</th>
                    <th className="py-2.5 px-3 font-medium text-right">Harga Jual</th>
                    <th className="py-2.5 px-3 font-medium text-right">Margin</th>
                    <th className="py-2.5 px-3 font-medium text-right">Stok</th>
                    <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProds.map((p) => {
                    const actualMargin = p.sellPrice > 0 ? ((p.sellPrice - p.avgCost) / p.sellPrice) * 100 : 0;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3">
                            {safeImageUrl(p.imageUrl) ? (
                              <img
                                src={safeImageUrl(p.imageUrl)}
                                alt={p.name}
                                className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900">{p.name}</div>
                              <div className="text-[11px] font-mono text-slate-500">{p.sku}{p.brand ? ` · ${p.brand}` : ''}{p.status === 'ARCHIVED' ? ' · Diarsipkan' : ''}</div>
                              {p.pendingSupplierCost ? (
                                <div className="mt-1 flex items-center gap-2 text-[11px] text-amber-700">
                                  <span>Modal supplier baru: {formatIDR(p.pendingSupplierCost)}</span>
                                  <button onClick={() => handleApproveSupplierPrice(p)} className="underline font-semibold cursor-pointer">Setujui</button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">{p.categoryName || '-'}</td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(p.avgCost)}</td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold text-[#142B46]">{formatIDR(p.sellPrice)}</td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatPct(actualMargin)}</td>
                        <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">
                          <StatusText text={`${p.stock} ${p.unitLabel || 'pcs'}`} tone={p.stock <= p.minStock ? 'amber' : 'navy'} />
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                          <button onClick={() => openEditProd(p)} className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer">Ubah</button>
                          <button onClick={() => handleArchiveProd(p)} className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer" title="Arsipkan">
                            <Archive className="w-3.5 h-3.5 inline" />
                          </button>
                          {!p.usedInTransactions && (
                            <button onClick={() => handleDeleteProd(p)} className="text-xs text-red-600 hover:text-red-800 cursor-pointer" title="Hapus">
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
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
          {filteredSrvs.length === 0 ? (
            <EmptyState title="Belum ada katalog jasa" description="Tambahkan tarif standar Jasa (NPWP/Coretax, NIB OSS) dan Konter (print, scan, ketik)." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">Kode / Layanan</th>
                    <th className="py-2.5 px-3 font-medium">Unit</th>
                    <th className="py-2.5 px-3 font-medium text-right">Tarif Standar</th>
                    <th className="py-2.5 px-3 font-medium text-right">Est. Biaya</th>
                    <th className="py-2.5 px-3 font-medium">Waktu</th>
                    <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSrvs.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          {safeImageUrl(s.imageUrl) ? (
                            <img
                              src={safeImageUrl(s.imageUrl)}
                              alt={s.name}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900">{s.name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{s.code} · per {s.unitLabel || 'paket'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">{s.unitCode === 'LEGAL' ? 'Jasa' : 'Konter'}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold text-[#142B46]">{formatIDR(s.standardRate)}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(s.directCostEstimate)}</td>
                      <td className="py-3 px-3 text-xs text-slate-600">{s.estimatedTime || '-'}</td>
                      <td className="py-3 px-5 text-right space-x-2 whitespace-nowrap">
                        <button onClick={() => openEditSrv(s)} className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer">Ubah</button>
                        <button onClick={async () => { await deleteServiceItem(s.id); await refreshData(); toast('Jasa dihapus.'); }} className={btnDanger}>Hapus</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export function PartnersCategoriesView() {
  const { data, user, refreshData, toast } = useApp();
  const [tab, setTab] = useState<'customers' | 'suppliers' | 'categories'>('customers');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [catKind, setCatKind] = useState<'PRODUCT' | 'SERVICE' | 'EXPENSE' | 'COSTUME'>('PRODUCT');

  if (!data || !user) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (tab === 'customers') {
      await saveCustomer(user.uid, { name: name.trim(), phone: phone.trim(), address: address.trim() });
    } else if (tab === 'suppliers') {
      await saveSupplier(user.uid, { name: name.trim(), phone: phone.trim(), address: address.trim() });
    } else {
      await saveCategory(user.uid, { name: name.trim(), kind: catKind });
    }
    setName('');
    setPhone('');
    setAddress('');
    await refreshData();
    toast('Data berhasil ditambahkan.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Kategori, Supplier & Pelanggan" subtitle="Data mitra privat yang hanya dapat diakses oleh akun pemilik." />

      <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg">
        {([
          ['customers', `Pelanggan (${data.customers.length})`],
          ['suppliers', `Supplier (${data.suppliers.length})`],
          ['categories', `Kategori (${data.categories.length})`],
        ] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === k ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
          >
            {l}
          </button>
        ))}
      </div>

      <Card className="p-5">
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <Field label={tab === 'categories' ? 'Nama Kategori' : 'Nama'}>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          {tab !== 'categories' ? (
            <>
              <Field label="No. HP / WhatsApp"><input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
              <Field label="Alamat"><input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
            </>
          ) : (
            <Field label="Jenis">
              <select className={inputCls} value={catKind} onChange={(e) => setCatKind(e.target.value as typeof catKind)}>
                <option value="PRODUCT">Produk Barang</option>
                <option value="SERVICE">Jasa</option>
                <option value="COSTUME">Kostum / Rental</option>
                <option value="EXPENSE">Beban Operasional</option>
              </select>
            </Field>
          )}
          <button type="submit" className={btnPrimary}>Tambah</button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        {tab === 'customers' && (
          data.customers.length === 0 ? <EmptyState title="Belum ada pelanggan" description="Tambahkan kontak pelanggan untuk mempercepat pencatatan piutang, legalitas, dan rental." /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-100"><th className="py-2.5 px-5">Nama</th><th className="py-2.5 px-3">Telepon</th><th className="py-2.5 px-3">Alamat</th><th className="py-2.5 px-5 text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.customers.map((c) => (
                  <tr key={c.id}><td className="py-2.5 px-5 font-medium">{c.name}</td><td className="py-2.5 px-3 font-mono text-xs">{c.phone || '-'}</td><td className="py-2.5 px-3 text-xs text-slate-600">{c.address || '-'}</td><td className="py-2.5 px-5 text-right"><button onClick={async () => { await deleteCustomer(c.id); await refreshData(); }} className={btnDanger}>Hapus</button></td></tr>
                ))}
              </tbody>
            </table>
          )
        )}
        {tab === 'suppliers' && (
          data.suppliers.length === 0 ? <EmptyState title="Belum ada supplier" description="Simpan daftar pemasok barang aksesoris dan perlengkapan." /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-100"><th className="py-2.5 px-5">Nama</th><th className="py-2.5 px-3">Telepon</th><th className="py-2.5 px-3">Alamat</th><th className="py-2.5 px-5 text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.suppliers.map((s) => (
                  <tr key={s.id}><td className="py-2.5 px-5 font-medium">{s.name}</td><td className="py-2.5 px-3 font-mono text-xs">{s.phone || '-'}</td><td className="py-2.5 px-3 text-xs text-slate-600">{s.address || '-'}</td><td className="py-2.5 px-5 text-right"><button onClick={async () => { await deleteSupplier(s.id); await refreshData(); }} className={btnDanger}>Hapus</button></td></tr>
                ))}
              </tbody>
            </table>
          )
        )}
        {tab === 'categories' && (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-100"><th className="py-2.5 px-5">Nama Kategori</th><th className="py-2.5 px-3">Jenis</th><th className="py-2.5 px-5 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.categories.map((c) => (
                <tr key={c.id}><td className="py-2.5 px-5 font-medium">{c.name}</td><td className="py-2.5 px-3 text-xs text-slate-600">{c.kind}</td><td className="py-2.5 px-5 text-right"><button onClick={async () => { await deleteCategory(c.id); await refreshData(); }} className={btnDanger}>Hapus</button></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

export function PriceCalculatorView() {
  const { data, user, refreshData, toast } = useApp();
  const [buy, setBuy] = useState('40000');
  const [ship, setShip] = useState('2500');
  const [extra, setExtra] = useState('1500');
  const [marginPct, setMarginPct] = useState('35');
  const [markupPct, setMarkupPct] = useState('35');
  const [discPct, setDiscPct] = useState('10');
  const [selectedProdId, setSelectedProdId] = useState('');

  const res = useMemo(
    () =>
      calculatePricing({
        purchasePrice: Math.max(0, Number(buy) || 0),
        shippingCost: Math.max(0, Number(ship) || 0),
        extraCost: Math.max(0, Number(extra) || 0),
        targetMarginPct: Math.min(95, Math.max(0, Number(marginPct) || 0)),
        markupPct: Math.max(0, Number(markupPct) || 0),
        discountPct: Math.min(90, Math.max(0, Number(discPct) || 0)),
      }),
    [buy, ship, extra, marginPct, markupPct, discPct]
  );

  const handleApplyToProduct = async () => {
    if (!data || !user || !selectedProdId) return;
    const prod = data.products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    await saveProduct(
      user.uid,
      {
        ...prod,
        purchasePrice: Number(buy) || prod.purchasePrice,
        shippingCost: Number(ship) || 0,
        extraCost: Number(extra) || 0,
        sellPrice: Math.round(res.marginPrice),
        targetMarginPct: Number(marginPct) || 0,
      },
      prod
    );
    await refreshData();
    toast(`Harga jual ${prod.name} diperbarui ke ${formatIDR(res.marginPrice)}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Harga Jual (Margin vs Markup)"
        subtitle="FR-04: Hitung harga jual optimal berbasis modal unit, bandingkan metode margin & markup, serta simulasi diskon."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#142B46]">Input Komponen Modal</h2>
          <Field label="Harga Beli / Unit (Rp)"><MoneyInput value={buy} onValueChange={setBuy} /></Field>
          <Field label="Ongkir / Unit (Rp)"><MoneyInput value={ship} onValueChange={setShip} /></Field>
          <Field label="Biaya Tambahan / Unit (Rp)"><MoneyInput value={extra} onValueChange={setExtra} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Target Margin (%)"><input type="number" min={0} max={95} className={inputCls} value={marginPct} onChange={(e) => setMarginPct(e.target.value)} /></Field>
            <Field label="Markup (%)"><input type="number" min={0} max={500} className={inputCls} value={markupPct} onChange={(e) => setMarkupPct(e.target.value)} /></Field>
          </div>
          <Field label="Simulasi Diskon (%)"><input type="number" min={0} max={90} className={inputCls} value={discPct} onChange={(e) => setDiscPct(e.target.value)} /></Field>
        </Card>

        <div className="lg:col-span-7 space-y-6">
          <Card className="p-6">
            <div className="text-xs font-medium text-slate-500">Total Modal per Unit</div>
            <div className="mt-1 text-3xl font-mono font-semibold text-[#142B46] tabular-nums">{formatIDR(res.unitModal)}</div>
            <p className="mt-1 text-xs text-slate-500">Harga beli + ongkir per unit + biaya tambahan per unit</p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Harga Berbasis Margin ({marginPct}%)</div>
                <div className="mt-1 text-xl font-mono font-semibold text-[#16A36A] tabular-nums">{formatIDR(res.marginPrice)}</div>
                <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">Laba kotor: {formatIDR(res.grossProfitMargin)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Harga Berbasis Markup ({markupPct}%)</div>
                <div className="mt-1 text-xl font-mono font-semibold text-[#142B46] tabular-nums">{formatIDR(res.markupPrice)}</div>
                <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                  Laba: {formatIDR(res.grossProfitMarkup)} (Margin aktual {formatPct(res.actualMarginFromMarkup)})
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Harga Minimum (Modal + 5%)</div>
                <div className="mt-1 text-base font-mono font-semibold text-slate-800 tabular-nums">{formatIDR(res.minimumPrice)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Setelah Diskon {discPct}%</div>
                <div className={`mt-1 text-base font-mono font-semibold tabular-nums ${res.discountedProfit < 0 ? 'text-red-700' : 'text-[#142B46]'}`}>
                  {formatIDR(res.discountedPrice)}
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums">
                  Laba: {formatIDR(res.discountedProfit)} ({formatPct(res.discountedMarginPct)})
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#142B46]">Perbedaan Margin vs Markup</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Margin</strong> dihitung terhadap <em>harga jual</em>: Modal ÷ (1 − Margin%). Contoh: modal Rp100.000 dengan target margin 30% menghasilkan harga jual Rp142.857.
              <br />
              <strong>Markup</strong> dihitung terhadap <em>harga modal</em>: Modal × (1 + Markup%). Modal Rp100.000 dengan markup 30% menghasilkan harga jual Rp130.000 (margin aktual hanya 23,1%).
            </p>
            {data && data.products.length > 0 && (
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                <select className={inputCls} value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)}>
                  <option value="">Terapkan harga margin ke produk...</option>
                  {data.products.filter((p) => p.status === 'ACTIVE').map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} · {p.name} (Saat ini {formatIDR(p.sellPrice)})</option>
                  ))}
                </select>
                <button type="button" onClick={handleApplyToProduct} disabled={!selectedProdId} className={btnEmerald}>
                  Terapkan
                </button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
