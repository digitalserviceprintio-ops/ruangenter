import React, { useMemo, useState } from 'react';
import { Minus, Plus, Printer, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { recordPOSSale, voidOrReturnPOSSale } from '../lib/dataStore.ts';
import {
  CASH_ACCOUNT_OPTIONS,
  formatDateID,
  formatIDR,
  generateSafeId,
  getJakartaToday,
  safeImageUrl,
} from '../lib/format.ts';
import type { Sale } from '../types.ts';
import {
  btnDanger,
  btnEmerald,
  btnSecondary,
  Card,
  EmptyState,
  Field,
  inputCls,
  MoneyInput,
  PageHeader,
  StatusText,
} from '../components/ui.tsx';

export function POSView() {
  const { data, user, refreshData, toast, setActiveReceipt, unitLabels } = useApp();
  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<{ productId: string; qty: number }[]>([]);
  const [customerName, setCustomerName] = useState('Pelanggan Umum');
  const [saleDate, setSaleDate] = useState(getJakartaToday());
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<'TUNAI' | 'TRANSFER' | 'QRIS'>('TUNAI');
  const [cashAccountCode, setCashAccountCode] = useState('1001');
  const [paidInput, setPaidInput] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('idem'));
  const [submitting, setSubmitting] = useState(false);

  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [voidMode, setVoidMode] = useState<'VOIDED' | 'RETURNED'>('VOIDED');
  const [voidReason, setVoidReason] = useState('');

  const activeProducts = useMemo(
    () => (data?.products || []).filter((p) => p.status === 'ACTIVE'),
    [data]
  );

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase();
    return activeProducts.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [activeProducts, search]);

  const cartTotals = useMemo(() => {
    let subtotal = 0;
    let hpp = 0;
    const rows = cart
      .map((c) => {
        const p = activeProducts.find((x) => x.id === c.productId);
        if (!p) return null;
        const lineTotal = p.sellPrice * c.qty;
        subtotal += lineTotal;
        hpp += p.avgCost * c.qty;
        return { product: p, qty: c.qty, lineTotal };
      })
      .filter(Boolean) as { product: (typeof activeProducts)[number]; qty: number; lineTotal: number }[];
    const disc = Math.min(subtotal, Math.max(0, Number(discount) || 0));
    const total = subtotal - disc;
    const paidNum = paidInput === '' ? total : Math.max(0, Number(paidInput) || 0);
    const change = paidNum > total ? paidNum - total : 0;
    const remaining = paidNum < total ? total - paidNum : 0;
    return { rows, subtotal, disc, total, hpp, paidNum, change, remaining };
  }, [cart, activeProducts, discount, paidInput]);

  if (!data || !user) return null;

  const addToCart = (productId: string) => {
    const p = activeProducts.find((x) => x.id === productId);
    if (!p || p.stock <= 0) {
      toast('Stok produk habis.', 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === productId);
      if (idx >= 0) {
        if (prev[idx].qty >= p.stock) {
          toast(`Stok maksimal ${p.name} hanya ${p.stock}.`, 'error');
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { productId, qty: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    const p = activeProducts.find((x) => x.id === productId);
    if (!p) return;
    setCart((prev) =>
      prev
        .map((it) =>
          it.productId === productId ? { ...it, qty: Math.min(p.stock, it.qty + delta) } : it
        )
        .filter((it) => it.qty > 0)
    );
  };

  const openReceiptForSale = (s: Sale) => {
    setActiveReceipt({
      businessName: data.settings.businessName,
      address: data.settings.address,
      phone: data.settings.phone,
      footer: data.settings.receiptFooter,
      paperWidth: data.settings.thermalPaperWidth,
      receiptNumber: s.invoiceNumber,
      date: formatDateID(s.saleDate),
      unitName: unitLabels.STORE,
      customerName: s.customerName,
      paymentMethod: s.paymentMethod,
      items: s.items.map((it) => ({
        name: it.name,
        qty: it.qty,
        price: it.sellPrice,
        total: it.lineTotal,
      })),
      subtotal: s.subtotal,
      discount: s.discount,
      total: s.total,
      paidAmount: s.paidAmount,
      changeAmount: s.changeAmount || 0,
      remainingReceivable: s.remainingReceivable,
    });
  };

  const handleCheckout = async () => {
    if (cartTotals.rows.length === 0) return;
    setSubmitting(true);
    try {
      const sale = await recordPOSSale({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        products: data.products,
        existingSales: data.sales,
        saleDate,
        customerName: customerName.trim() || 'Pelanggan Umum',
        cart,
        discount: cartTotals.disc,
        paymentMethod,
        cashAccountCode,
        paidAmount: cartTotals.paidNum,
        idempotencyKey,
      });
      setCart([]);
      setDiscount('0');
      setPaidInput('');
      setIdempotencyKey(generateSafeId('idem'));
      await refreshData();
      toast(`Penjualan ${sale.invoiceNumber} berhasil dicatat.`);
      openReceiptForSale(sale);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses penjualan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget || !voidReason.trim()) {
      toast('Alasan pembatalan/retur wajib diisi.', 'error');
      return;
    }
    try {
      await voidOrReturnPOSSale({
        ownerId: user.uid,
        settings: data.settings,
        sale: voidTarget,
        products: data.products,
        journalEntries: data.journalEntries,
        mode: voidMode,
        reason: voidReason.trim(),
      });
      setVoidTarget(null);
      setVoidReason('');
      await refreshData();
      toast(`Transaksi berhasil di-${voidMode === 'RETURNED' ? 'retur' : 'batalkan'} dengan jurnal pembalik.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membatalkan transaksi.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Integrated POS — ${unitLabels.STORE}`}
        subtitle="FR-05: Penjualan atomik yang langsung memperbarui stok, HPP, piutang, jurnal umum, dan nota thermal."
      />

      <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg">
        <button
          onClick={() => setTab('pos')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'pos' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
        >
          Kasir POS
        </button>
        <button
          onClick={() => setTab('history')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'history' ? 'bg-[#142B46] text-white' : 'text-slate-600'}`}
        >
          Riwayat Transaksi ({data.sales.length})
        </button>
      </div>

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Product Grid */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari produk atau SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>

            {filteredProducts.length === 0 ? (
              <Card>
                <EmptyState
                  title="Belum ada produk siap jual"
                  description="Tambahkan produk di menu Master Produk & Jasa dan pastikan stok > 0 melalui menu Stok & Mutasi."
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p.id)}
                    disabled={p.stock <= 0}
                    className="text-left bg-white border border-slate-200 rounded-xl p-3.5 hover:border-[#142B46] transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-3"
                  >
                    {safeImageUrl(p.imageUrl) && (
                      <img
                        src={safeImageUrl(p.imageUrl)}
                        alt={p.name}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-100 shrink-0 bg-slate-50"
                        loading="lazy"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#142B46] truncate">{p.name}</div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">{p.sku} · {p.categoryName || 'Barang'}</div>
                        </div>
                        <StatusText text={`Stok ${p.stock}`} tone={p.stock <= 0 ? 'red' : p.stock <= p.minStock ? 'amber' : 'emerald'} />
                      </div>
                      <div className="mt-2.5 flex items-baseline justify-between">
                        <span className="text-base font-mono font-semibold text-[#142B46] tabular-nums">{formatIDR(p.sellPrice)}</span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">HPP {formatIDR(p.avgCost)}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Cart & Checkout */}
          <Card className="lg:col-span-5 p-5 space-y-4 lg:sticky lg:top-20">
            <h2 className="text-sm font-semibold text-[#142B46]">Keranjang Transaksi</h2>
            {cartTotals.rows.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center border-y border-slate-100">
                Klik produk di sebelah kiri untuk menambahkan ke keranjang.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border-y border-slate-100 max-h-64 overflow-y-auto">
                {cartTotals.rows.map(({ product, qty, lineTotal }) => (
                  <div key={product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">{product.name}</div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">{formatIDR(product.sellPrice)}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => updateQty(product.id, -1)} className="p-1 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer" aria-label="Kurang">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-mono tabular-nums">{qty}</span>
                      <button onClick={() => updateQty(product.id, 1)} className="p-1 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer" aria-label="Tambah">
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="w-20 text-right text-xs font-mono tabular-nums font-semibold text-[#142B46]">{formatIDR(lineTotal)}</span>
                      <button onClick={() => setCart((p) => p.filter((x) => x.productId !== product.id))} className="p-1 text-red-500 hover:text-red-700 cursor-pointer" aria-label="Hapus">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal"><input type="date" className={inputCls} value={saleDate} onChange={(e) => setSaleDate(e.target.value)} /></Field>
              <Field label="Pelanggan"><input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></Field>
            </div>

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
                  {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Diskon (Rp)"><MoneyInput value={discount} onValueChange={setDiscount} /></Field>
              <Field label="Jumlah Bayar (Rp)" hint="Kosong = Lunas penuh">
                <MoneyInput placeholder={String(cartTotals.total)} value={paidInput} onValueChange={setPaidInput} />
              </Field>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600"><span>Subtotal</span><span className="font-mono">{formatIDR(cartTotals.subtotal)}</span></div>
              <div className="flex justify-between text-slate-600"><span>Estimasi HPP</span><span className="font-mono">{formatIDR(cartTotals.hpp)}</span></div>
              <div className="flex justify-between text-base font-semibold text-[#142B46] pt-1"><span>Total Tagihan</span><span className="font-mono">{formatIDR(cartTotals.total)}</span></div>
              {cartTotals.change > 0 && <div className="flex justify-between text-[#16A36A] font-medium"><span>Kembalian</span><span className="font-mono">{formatIDR(cartTotals.change)}</span></div>}
              {cartTotals.remaining > 0 && <div className="flex justify-between text-amber-700 font-medium"><span>Menjadi Piutang Usaha</span><span className="font-mono">{formatIDR(cartTotals.remaining)}</span></div>}
            </div>

            <button
              onClick={handleCheckout}
              disabled={submitting || cartTotals.rows.length === 0}
              className={`${btnEmerald} w-full py-2.5`}
            >
              {submitting ? 'Memproses...' : 'Konfirmasi & Cetak Nota'}
            </button>
          </Card>
        </div>
      ) : (
        <Card className="overflow-hidden">
          {data.sales.length === 0 ? (
            <EmptyState title="Belum ada riwayat transaksi POS" description="Seluruh nota penjualan akan tersimpan di sini beserta fitur cetak ulang, retur, dan pembatalan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                    <th className="py-2.5 px-5 font-medium">Nota / Tgl</th>
                    <th className="py-2.5 px-3 font-medium">Pelanggan</th>
                    <th className="py-2.5 px-3 font-medium">Metode</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total</th>
                    <th className="py-2.5 px-3 font-medium text-right">Piutang</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="text-xs font-mono font-semibold text-[#142B46]">{s.invoiceNumber}</div>
                        <div className="text-[11px] text-slate-500">{formatDateID(s.saleDate)}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700">{s.customerName}</td>
                      <td className="py-3 px-3 text-xs text-slate-600">{s.paymentMethod}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold">{formatIDR(s.total)}</td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(s.remainingReceivable)}</td>
                      <td className="py-3 px-3">
                        <StatusText
                          text={s.status === 'COMPLETED' ? 'Selesai' : s.status === 'RETURNED' ? 'Retur' : 'Batal'}
                          tone={s.status === 'COMPLETED' ? 'emerald' : 'red'}
                        />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                        <button onClick={() => openReceiptForSale(s)} className="text-xs font-medium text-[#142B46] hover:underline cursor-pointer">
                          <Printer className="w-3.5 h-3.5 inline mr-1" />Nota
                        </button>
                        {s.status === 'COMPLETED' && (
                          <button
                            onClick={() => {
                              setVoidTarget(s);
                              setVoidMode('VOIDED');
                            }}
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 inline mr-1" />Batal/Retur
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#142B46]">Batalkan / Retur {voidTarget.invoiceNumber}</h3>
            <p className="text-xs text-slate-600">
              Sesuai aturan BR-004, transaksi tidak dihapus permanen melainkan dibuatkan jurnal pembalik dan stok dikembalikan.
            </p>
            <div className="flex gap-2">
              {(['VOIDED', 'RETURNED'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setVoidMode(m)}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    voidMode === m ? 'border-[#142B46] bg-[#142B46] text-white' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  {m === 'VOIDED' ? 'Pembatalan' : 'Retur Barang'}
                </button>
              ))}
            </div>
            <Field label="Alasan wajib diisi">
              <textarea rows={3} className={inputCls} value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Contoh: salah input jumlah / barang ditukar pelanggan" />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setVoidTarget(null)} className={btnSecondary}>Tutup</button>
              <button onClick={handleConfirmVoid} className={btnDanger}>Konfirmasi Pembalikan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
