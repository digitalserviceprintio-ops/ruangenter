import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { computeTrialBalance } from '../lib/accounting.ts';
import {
  postManualJournalTransaction,
  postOpeningCapitalAllocation,
  settleReceivable,
} from '../lib/dataStore.ts';
import { CASH_ACCOUNT_OPTIONS, formatDateID, formatIDR, getJakartaToday } from '../lib/format.ts';
import { DEFAULT_INITIAL_ALLOCATION } from '../lib/seedData.ts';
import type { ExtendedUnitCode } from '../types.ts';
import { btnEmerald, btnPrimary, Card, EmptyState, Field, inputCls, MoneyInput, PageHeader, StatCard, StatusText } from '../components/ui.tsx';

export function CashAccountsView() {
  const { data, unitLabels } = useApp();
  const balances = useMemo(() => {
    if (!data) return [];
    const tb = computeTrialBalance(data.accounts, data.journalEntries);
    return ['1001', '1002', '1003'].map((code) => {
      const row = tb.find((r) => r.code === code);
      return { code, name: code === '1002' ? `Kas ${unitLabels.CASH}` : row?.name || code, balance: row?.balance || 0 };
    });
  }, [data, unitLabels]);

  if (!data) return null;
  const totalCash = balances.reduce((s, b) => s + b.balance, 0);
  const tb = computeTrialBalance(data.accounts, data.journalEntries);
  const depositHeld = tb.find((r) => r.code === '2002')?.balance || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saldo Kas & Bank"
        subtitle="BR-017: Seluruh saldo direkonstruksi langsung dari jurnal umum yang telah diposting (tidak ada saldo fiktif)."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {balances.map((b) => (
          <StatCard key={b.code} label={`${b.code} · ${b.name}`} value={formatIDR(b.balance)} />
        ))}
        <StatCard
          label="Total Kas Bebas"
          value={formatIDR(totalCash - depositHeld)}
          sub={`Total kas ${formatIDR(totalCash)} − deposit ${formatIDR(depositHeld)}`}
          tone="emerald"
        />
      </div>
    </div>
  );
}

export function FinanceTxView() {
  const { data, user, refreshData, toast, unitLabels } = useApp();
  const [tab, setTab] = useState<'capital_preset' | 'expense' | 'income' | 'transfer' | 'equity'>('capital_preset');
  const [date, setDate] = useState(getJakartaToday());
  const [amount, setAmount] = useState('50000');
  const [unitCode, setUnitCode] = useState<ExtendedUnitCode>('GENERAL');
  const [accountCode, setAccountCode] = useState('6001');
  const [cashCode, setCashCode] = useState('1001');
  const [destCashCode, setDestCashCode] = useState('1003');
  const [equityMode, setEquityMode] = useState<'MODAL' | 'PRIVE'>('MODAL');
  const [desc, setDesc] = useState('');
  const [allocs, setAllocs] = useState(() =>
    DEFAULT_INITIAL_ALLOCATION.map((a) => ({ ...a, val: String(a.amount) }))
  );
  const [submitting, setSubmitting] = useState(false);

  if (!data || !user) return null;

  const getAccName = (c: string) => data.accounts.find((a) => a.code === c)?.name || c;
  const expenseAccounts = data.accounts.filter((a) => a.code.startsWith('6'));
  const incomeAccounts = data.accounts.filter((a) => a.code.startsWith('4'));

  const handleCapitalPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await postOpeningCapitalAllocation({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        date,
        allocations: allocs.map((a) => ({
          label: a.label,
          amount: Math.max(0, Number(a.val) || 0),
          debitAccount: a.debitAccount,
          unit: a.unit,
        })),
      });
      await refreshData();
      toast('Setoran & alokasi modal awal berhasil diposting ke jurnal.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memposting modal awal.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimpleTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Number(amount) || 0);
    if (val <= 0) {
      toast('Nominal harus > Rp0.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (tab === 'expense') {
        await postManualJournalTransaction({
          ownerId: user.uid,
          settings: data.settings,
          entryDate: date,
          unitCode,
          refType: 'EXPENSE',
          description: desc.trim() || `Pembayaran ${getAccName(accountCode)}`,
          lines: [
            { accountCode, accountName: getAccName(accountCode), debit: val, credit: 0 },
            { accountCode: cashCode, accountName: getAccName(cashCode), debit: 0, credit: val },
          ],
        });
      } else if (tab === 'income') {
        await postManualJournalTransaction({
          ownerId: user.uid,
          settings: data.settings,
          entryDate: date,
          unitCode,
          refType: 'INCOME',
          description: desc.trim() || `Penerimaan ${getAccName(accountCode)}`,
          lines: [
            { accountCode: cashCode, accountName: getAccName(cashCode), debit: val, credit: 0 },
            { accountCode, accountName: getAccName(accountCode), debit: 0, credit: val },
          ],
        });
      } else if (tab === 'transfer') {
        if (cashCode === destCashCode) throw new Error('Akun sumber dan tujuan tidak boleh sama.');
        await postManualJournalTransaction({
          ownerId: user.uid,
          settings: data.settings,
          entryDate: date,
          unitCode: 'GENERAL',
          refType: 'TRANSFER',
          description: desc.trim() || `Transfer internal ${getAccName(cashCode)} → ${getAccName(destCashCode)}`,
          lines: [
            { accountCode: destCashCode, accountName: getAccName(destCashCode), debit: val, credit: 0 },
            { accountCode: cashCode, accountName: getAccName(cashCode), debit: 0, credit: val },
          ],
        });
      } else if (tab === 'equity') {
        await postManualJournalTransaction({
          ownerId: user.uid,
          settings: data.settings,
          entryDate: date,
          unitCode: 'GENERAL',
          refType: equityMode,
          description: desc.trim() || (equityMode === 'MODAL' ? 'Tambahan modal pemilik' : 'Penarikan prive pemilik'),
          lines:
            equityMode === 'MODAL'
              ? [
                  { accountCode: cashCode, accountName: getAccName(cashCode), debit: val, credit: 0 },
                  { accountCode: '3001', accountName: getAccName('3001'), debit: 0, credit: val },
                ]
              : [
                  { accountCode: '3002', accountName: getAccName('3002'), debit: val, credit: 0 },
                  { accountCode: cashCode, accountName: getAccName(cashCode), debit: 0, credit: val },
                ],
        });
      }
      setDesc('');
      await refreshData();
      toast('Transaksi keuangan berhasil diposting ke jurnal seimbang.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPreset = allocs.reduce((s, a) => s + Math.max(0, Number(a.val) || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Arus Kas, Biaya, Transfer, Modal & Prive"
        subtitle="BR-009, BR-010, BR-011: Modal bukan omzet, prive bukan beban operasional, transfer internal tidak menambah pendapatan."
      />

      <div className="flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
        {([
          ['capital_preset', 'Modal Awal (7 Pos)'],
          ['expense', 'Kas Keluar / Beban'],
          ['income', 'Kas Masuk'],
          ['transfer', 'Transfer Internal'],
          ['equity', 'Modal / Prive'],
        ] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k);
              if (k === 'expense') setAccountCode('6001');
              if (k === 'income') setAccountCode('4001');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              tab === k ? 'bg-[#142B46] text-white' : 'text-slate-600'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === 'capital_preset' ? (
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[#142B46]">Alokasi Modal Awal Pemilik</h2>
          <p className="mt-1 text-xs text-slate-600">
            Sesuaikan nominal aktual yang benar-benar disetor. Pos bernilai Rp0 tidak akan diposting.
          </p>
          <form onSubmit={handleCapitalPreset} className="mt-4 space-y-4">
            <div className="max-w-xs">
              <Field label="Tanggal Setoran"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {allocs.map((a, idx) => (
                <Field key={a.key} label={`${a.label} (${a.debitAccount} · ${a.debitName})`}>
                  <MoneyInput
                    value={a.val}
                    onValueChange={(val) =>
                      setAllocs((prev) => prev.map((x, i) => (i === idx ? { ...x, val } : x)))
                    }
                  />
                </Field>
              ))}
            </div>
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm">
                Total Setoran Modal: <strong className="font-mono text-[#142B46] tabular-nums">{formatIDR(totalPreset)}</strong>
              </div>
              <button type="submit" disabled={submitting} className={btnEmerald}>
                Posting Modal Awal ke Jurnal
              </button>
            </div>
          </form>
        </Card>
      ) : (
        <Card className="p-6">
          <form onSubmit={handleSimpleTx} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Tanggal"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            <Field label="Nominal (Rp)"><MoneyInput value={amount} onValueChange={setAmount} required /></Field>

            {tab === 'expense' && (
              <>
                <Field label="Kategori Beban">
                  <select className={inputCls} value={accountCode} onChange={(e) => setAccountCode(e.target.value)}>
                    {expenseAccounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                  </select>
                </Field>
                <Field label="Unit Usaha">
                  <select className={inputCls} value={unitCode} onChange={(e) => setUnitCode(e.target.value as ExtendedUnitCode)}>
                    {Object.entries(unitLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Dibayar Dari">
                  <select className={inputCls} value={cashCode} onChange={(e) => setCashCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
              </>
            )}

            {tab === 'income' && (
              <>
                <Field label="Akun Pendapatan">
                  <select className={inputCls} value={accountCode} onChange={(e) => setAccountCode(e.target.value)}>
                    {incomeAccounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                  </select>
                </Field>
                <Field label="Unit Usaha">
                  <select className={inputCls} value={unitCode} onChange={(e) => setUnitCode(e.target.value as ExtendedUnitCode)}>
                    {Object.entries(unitLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Diterima Ke">
                  <select className={inputCls} value={cashCode} onChange={(e) => setCashCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
              </>
            )}

            {tab === 'transfer' && (
              <>
                <Field label="Dari Akun">
                  <select className={inputCls} value={cashCode} onChange={(e) => setCashCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
                <Field label="Ke Akun">
                  <select className={inputCls} value={destCashCode} onChange={(e) => setDestCashCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
              </>
            )}

            {tab === 'equity' && (
              <>
                <Field label="Jenis Transaksi Ekuitas">
                  <select className={inputCls} value={equityMode} onChange={(e) => setEquityMode(e.target.value as 'MODAL' | 'PRIVE')}>
                    <option value="MODAL">Tambah Modal Pemilik (3001)</option>
                    <option value="PRIVE">Prive / Tarik Pemilik (3002)</option>
                  </select>
                </Field>
                <Field label="Akun Kas / Bank">
                  <select className={inputCls} value={cashCode} onChange={(e) => setCashCode(e.target.value)}>
                    {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>{o.code} · {o.name}</option>)}
                  </select>
                </Field>
              </>
            )}

            <div className="sm:col-span-2 lg:col-span-3">
              <Field label="Keterangan"><input className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Contoh: Bayar listrik & internet bulan ini" /></Field>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button type="submit" disabled={submitting} className={btnPrimary}>Posting ke Jurnal</button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

export function ReceivablesView() {
  const { data, user, refreshData, toast } = useApp();
  const [cashAccount, setCashAccount] = useState('1001');

  if (!data || !user) return null;

  const rows = [
    ...data.sales
      .filter((s) => s.status === 'COMPLETED' && s.remainingReceivable > 0)
      .map((s) => ({
        kind: 'SALE' as const,
        id: s.id,
        docNumber: s.invoiceNumber,
        date: s.saleDate,
        unitCode: s.unitCode,
        customer: s.customerName || 'Pelanggan',
        total: s.total,
        paid: s.paidAmount,
        remaining: s.remainingReceivable,
      })),
    ...data.serviceOrders
      .filter((o) => o.status !== 'Dibatalkan' && o.remainingReceivable > 0)
      .map((o) => ({
        kind: 'SERVICE' as const,
        id: o.id,
        docNumber: o.orderNumber,
        date: o.orderDate,
        unitCode: o.unitCode,
        customer: o.customerName,
        total: o.totalFee,
        paid: o.paidAmount,
        remaining: o.remainingReceivable,
      })),
  ];

  const handlePayFull = async (r: (typeof rows)[number]) => {
    try {
      await settleReceivable({
        ownerId: user.uid,
        accounts: data.accounts,
        settings: data.settings,
        kind: r.kind,
        docId: r.id,
        docNumber: r.docNumber,
        unitCode: r.unitCode,
        currentPaid: r.paid,
        currentRemaining: r.remaining,
        paymentAmount: r.remaining,
        cashAccountCode: cashAccount,
        date: getJakartaToday(),
      });
      await refreshData();
      toast(`Piutang ${r.docNumber} berhasil dilunasi.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal melunasi piutang.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Piutang Usaha"
        subtitle="Daftar tagihan penjualan POS & order jasa yang belum dibayar lunas."
        action={
          <select className={`${inputCls} w-48`} value={cashAccount} onChange={(e) => setCashAccount(e.target.value)}>
            {CASH_ACCOUNT_OPTIONS.map((o) => <option key={o.code} value={o.code}>Terima ke: {o.name}</option>)}
          </select>
        }
      />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="Tidak ada piutang terbuka" description="Semua nota penjualan dan pesanan jasa telah dibayar lunas." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">No. Dokumen</th>
                  <th className="py-2.5 px-3 font-medium">Tanggal</th>
                  <th className="py-2.5 px-3 font-medium">Pelanggan</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total</th>
                  <th className="py-2.5 px-3 font-medium text-right">Terbayar</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sisa Piutang</th>
                  <th className="py-2.5 px-5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={`${r.kind}_${r.id}`}>
                    <td className="py-3 px-5 text-xs font-mono font-semibold text-[#142B46]">{r.docNumber}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{formatDateID(r.date)}</td>
                    <td className="py-3 px-3 text-xs">{r.customer}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.total)}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.paid)}</td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-right font-semibold text-amber-700">{formatIDR(r.remaining)}</td>
                    <td className="py-3 px-5 text-right">
                      <button onClick={() => handlePayFull(r)} className="text-xs font-medium text-[#16A36A] hover:underline cursor-pointer">
                        Lunasi
                      </button>
                    </td>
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

export function DepositsView() {
  const { data, unitLabels } = useApp();
  if (!data) return null;

  const held = data.rentalOrders.filter((r) => r.depositAmount > 0);
  const totalHeld = held.filter((r) => r.depositStatus === 'HELD').reduce((s, r) => s + r.depositAmount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposit Rental (Kewajiban 2002)"
        subtitle="BR-008: Deposit jaminan bukan pendapatan dan wajib dicatat sebagai kewajiban hingga dikembalikan atau diselesaikan."
      />
      <div className="max-w-sm">
        <StatCard label="Total Deposit Sedang Ditahan" value={formatIDR(totalHeld)} sub="Wajib tersedia saat pengembalian" tone="amber" />
      </div>
      <Card className="overflow-hidden">
        {held.length === 0 ? (
          <EmptyState title="Belum ada catatan deposit rental" description={`Deposit dari booking ${unitLabels.COSTUME} akan dipantau secara terpisah di sini.`} />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                <th className="py-2.5 px-5 font-medium">Order</th>
                <th className="py-2.5 px-3 font-medium">Penyewa</th>
                <th className="py-2.5 px-3 font-medium text-right">Nominal Deposit</th>
                <th className="py-2.5 px-5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {held.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-5 text-xs font-mono font-semibold text-[#142B46]">{r.orderNumber} · {r.rentalItemName}</td>
                  <td className="py-3 px-3 text-xs">{r.customerName}</td>
                  <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.depositAmount)}</td>
                  <td className="py-3 px-5">
                    <StatusText
                      text={r.depositStatus === 'HELD' ? 'Ditahan (Kewajiban)' : r.depositStatus === 'REFUNDED' ? 'Dikembalikan' : 'Dipotong Denda'}
                      tone={r.depositStatus === 'HELD' ? 'amber' : 'emerald'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
