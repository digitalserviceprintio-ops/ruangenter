import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeBalanceSheet,
  computeIncomeStatement,
  computeLedgerForAccount,
  computeTrialBalance,
  filterEntriesByDate,
  runMandatoryFinancialTestCase,
} from '../lib/accounting.ts';
import { postManualJournalTransaction, reverseJournalEntry } from '../lib/dataStore.ts';
import { formatDateID, formatIDR, formatPct, getJakartaToday } from '../lib/format.ts';
import type { ExtendedUnitCode, JournalEntry } from '../types.ts';
import { btnDanger, btnPrimary, btnSecondary, Card, EmptyState, Field, inputCls, MoneyInput, PageHeader, StatusText } from '../components/ui.tsx';

export function JournalView() {
  const { data, user, refreshData, toast, unitLabels, getUnitLabel } = useApp();
  const [showManual, setShowManual] = useState(false);
  const [date, setDate] = useState(getJakartaToday());
  const [unitCode, setUnitCode] = useState<ExtendedUnitCode>('GENERAL');
  const [desc, setDesc] = useState('');
  const [debitCode, setDebitCode] = useState('6001');
  const [creditCode, setCreditCode] = useState('1001');
  const [amount, setAmount] = useState('0');
  const [revTarget, setRevTarget] = useState<JournalEntry | null>(null);
  const [revReason, setRevReason] = useState('');

  const testResult = useMemo(() => runMandatoryFinancialTestCase(), []);

  if (!data || !user) return null;
  const getAccName = (c: string) => data.accounts.find((a) => a.code === c)?.name || c;

  const handleManualPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Number(amount) || 0);
    if (val <= 0 || debitCode === creditCode) {
      toast('Nominal harus > Rp0 dan akun debit/kredit berbeda.', 'error');
      return;
    }
    try {
      await postManualJournalTransaction({
        ownerId: user.uid,
        settings: data.settings,
        entryDate: date,
        unitCode,
        refType: 'MANUAL_ADJUST',
        description: desc.trim() || 'Jurnal penyesuaian manual',
        lines: [
          { accountCode: debitCode, accountName: getAccName(debitCode), debit: val, credit: 0 },
          { accountCode: creditCode, accountName: getAccName(creditCode), debit: 0, credit: val },
        ],
      });
      setShowManual(false);
      setDesc('');
      await refreshData();
      toast('Jurnal penyesuaian berhasil diposting.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memposting jurnal.', 'error');
    }
  };

  const handleReverse = async () => {
    if (!revTarget || !revReason.trim()) return;
    try {
      await reverseJournalEntry(user.uid, data.settings, revTarget, revReason.trim());
      setRevTarget(null);
      setRevReason('');
      await refreshData();
      toast('Jurnal pembalik berhasil dibuat.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membalik jurnal.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jurnal Umum (Akuntansi Akrual)"
        subtitle="BR-003 & BR-004: Jurnal terposting bersifat immutable. Koreksi dilakukan melalui jurnal pembalik atau penyesuaian."
        action={
          <button onClick={() => setShowManual((v) => !v)} className={btnPrimary}>
            {showManual ? 'Tutup Form' : 'Jurnal Penyesuaian'}
          </button>
        }
      />

      {showManual && (
        <Card className="p-6">
          <form onSubmit={handleManualPost} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Tanggal"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Unit Usaha">
              <select className={inputCls} value={unitCode} onChange={(e) => setUnitCode(e.target.value as ExtendedUnitCode)}>
                {Object.entries(unitLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Nominal (Rp)"><MoneyInput value={amount} onValueChange={setAmount} /></Field>
            <Field label="Akun Debit">
              <select className={inputCls} value={debitCode} onChange={(e) => setDebitCode(e.target.value)}>
                {data.accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
              </select>
            </Field>
            <Field label="Akun Kredit">
              <select className={inputCls} value={creditCode} onChange={(e) => setCreditCode(e.target.value)}>
                {data.accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
              </select>
            </Field>
            <Field label="Keterangan"><input className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} required /></Field>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button type="submit" className={btnPrimary}>Posting Jurnal Seimbang</button>
            </div>
          </form>
        </Card>
      )}

      {/* Mandatory PRD Test Case Verification */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-[#142B46]">Verifikasi Kasus Uji Keuangan Wajib (PRD Hal. 12)</h2>
            <p className="text-xs text-slate-500">Modal kas Rp1jt → penjualan tunai Rp100rb (HPP Rp60rb) → beban listrik Rp50rb</p>
          </div>
          <StatusText text={testResult.passed ? 'Semua Lulus' : 'Ada Selisih'} tone={testResult.passed ? 'emerald' : 'red'} />
        </div>
        <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {testResult.checks.map((c) => (
            <div key={c.label}>
              <div className="text-slate-500">{c.label}</div>
              <div className="font-mono font-semibold text-[#142B46] tabular-nums mt-0.5">{formatIDR(c.actual)}</div>
              <div className="text-[11px] text-slate-500">Target: {formatIDR(c.expected)}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {data.journalEntries.length === 0 ? (
          <EmptyState title="Belum ada jurnal umum" description="Posting modal awal atau buat transaksi operasional untuk menghasilkan jurnal seimbang." />
        ) : (
          <div className="divide-y divide-slate-200">
            {data.journalEntries.map((e) => (
              <div key={e.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#142B46]">{e.entryNumber}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{formatDateID(e.entryDate)}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{getUnitLabel(e.unitCode)}</span>
                    <span className="text-slate-300">·</span>
                    <StatusText text={e.status === 'POSTED' ? 'Terposting' : 'Dibalik'} tone={e.status === 'POSTED' ? 'emerald' : 'amber'} />
                  </div>
                  {e.status === 'POSTED' && e.refType !== 'REVERSAL' && (
                    <button onClick={() => setRevTarget(e)} className="text-xs text-red-600 hover:underline cursor-pointer">
                      <RotateCcw className="w-3 h-3 inline mr-1" />Buat Pembalik
                    </button>
                  )}
                </div>
                <div className="text-sm text-slate-800">{e.description}</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-100">
                        <th className="py-1.5 font-medium">Akun</th>
                        <th className="py-1.5 font-medium text-right w-36">Debit</th>
                        <th className="py-1.5 font-medium text-right w-36">Kredit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {e.lines.map((l, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 text-slate-700">
                            <span className="font-mono text-slate-500 mr-2">{l.accountCode}</span>
                            {l.accountName}
                            {l.memo ? <span className="text-slate-400"> · {l.memo}</span> : null}
                          </td>
                          <td className="py-1.5 font-mono tabular-nums text-right">{l.debit > 0 ? formatIDR(l.debit) : '—'}</td>
                          <td className="py-1.5 font-mono tabular-nums text-right">{l.credit > 0 ? formatIDR(l.credit) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {revTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#142B46]">Buat Jurnal Pembalik ({revTarget.entryNumber})</h3>
            <Field label="Alasan koreksi"><textarea rows={3} className={inputCls} value={revReason} onChange={(e) => setRevReason(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRevTarget(null)} className={btnSecondary}>Batal</button>
              <button onClick={handleReverse} className={btnDanger}>Posting Pembalik</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function LedgerView() {
  const { data } = useApp();
  const [accountCode, setAccountCode] = useState('1001');

  const account = data?.accounts.find((a) => a.code === accountCode) || data?.accounts[0];
  const rows = useMemo(() => {
    if (!data || !account) return [];
    return computeLedgerForAccount(account, data.journalEntries);
  }, [data, account]);

  if (!data || !account) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buku Besar"
        subtitle="Rincian mutasi debit, kredit, dan saldo berjalan per akun Chart of Accounts."
        action={
          <select className={`${inputCls} w-64`} value={accountCode} onChange={(e) => setAccountCode(e.target.value)}>
            {data.accounts.map((a) => (
              <option key={a.code} value={a.code}>{a.code} · {a.name}</option>
            ))}
          </select>
        }
      />

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="Belum ada mutasi pada akun ini" description={`Akun ${account.code} · ${account.name} belum memiliki transaksi tercatat.`} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 px-5 font-medium">Tanggal</th>
                  <th className="py-2.5 px-3 font-medium">No. Jurnal</th>
                  <th className="py-2.5 px-3 font-medium">Keterangan</th>
                  <th className="py-2.5 px-3 font-medium text-right">Debit</th>
                  <th className="py-2.5 px-3 font-medium text-right">Kredit</th>
                  <th className="py-2.5 px-5 font-medium text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, i) => (
                  <tr key={`${r.entryId}_${i}`}>
                    <td className="py-2.5 px-5 text-xs text-slate-600 whitespace-nowrap">{formatDateID(r.entryDate)}</td>
                    <td className="py-2.5 px-3 text-xs font-mono text-[#142B46] whitespace-nowrap">{r.entryNumber}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">{r.description}</td>
                    <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{r.debit > 0 ? formatIDR(r.debit) : '—'}</td>
                    <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{r.credit > 0 ? formatIDR(r.credit) : '—'}</td>
                    <td className="py-2.5 px-5 text-xs font-mono tabular-nums text-right font-semibold text-[#142B46]">{formatIDR(r.runningBalance)}</td>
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

export function TrialBalanceView() {
  const { data } = useApp();
  const rows = useMemo(() => (data ? computeTrialBalance(data.accounts, data.journalEntries) : []), [data]);
  if (!data) return null;

  const totalDebit = rows.reduce((s, r) => s + r.debitTotal, 0);
  const totalCredit = rows.reduce((s, r) => s + r.creditTotal, 0);
  const balanced = Math.abs(totalDebit - totalCredit) <= 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Neraca Saldo (Trial Balance)"
        subtitle="Seluruh saldo debit dan kredit berdasarkan jurnal umum."
        action={<StatusText text={balanced ? 'Seimbang (Debit = Kredit)' : 'Tidak Seimbang'} tone={balanced ? 'emerald' : 'red'} />}
      />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                <th className="py-2.5 px-5 font-medium">Kode</th>
                <th className="py-2.5 px-3 font-medium">Nama Akun</th>
                <th className="py-2.5 px-3 font-medium">Kelompok</th>
                <th className="py-2.5 px-3 font-medium text-right">Total Debit</th>
                <th className="py-2.5 px-3 font-medium text-right">Total Kredit</th>
                <th className="py-2.5 px-5 font-medium text-right">Saldo Normal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className="py-2.5 px-5 text-xs font-mono text-slate-600">{r.code}</td>
                  <td className="py-2.5 px-3 text-xs font-medium text-slate-900">{r.name}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">{r.group}</td>
                  <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.debitTotal)}</td>
                  <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(r.creditTotal)}</td>
                  <td className="py-2.5 px-5 text-xs font-mono tabular-nums text-right font-semibold text-[#142B46]">{formatIDR(r.balance)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="py-3 px-5 text-xs text-[#142B46]" colSpan={3}>Total Keseluruhan</td>
                <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(totalDebit)}</td>
                <td className="py-3 px-3 text-xs font-mono tabular-nums text-right">{formatIDR(totalCredit)}</td>
                <td className="py-3 px-5 text-xs text-right">{balanced ? 'Seimbang' : 'Cek selisih'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function IncomeStatementView() {
  const { data } = useApp();
  const today = getJakartaToday();
  const [start, setStart] = useState(`${today.slice(0, 7)}-01`);
  const [end, setEnd] = useState(today);

  const pnl = useMemo(() => {
    if (!data) return null;
    return computeIncomeStatement(data.accounts, filterEntriesByDate(data.journalEntries, start, end));
  }, [data, start, end]);

  if (!data || !pnl) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan Laba Rugi (Akrual)"
        subtitle="Pendapatan dikurangi HPP/biaya langsung menghasilkan laba kotor; dikurangi biaya operasional menghasilkan laba bersih."
        action={
          <div className="flex items-center gap-2 text-xs">
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
            <span className="text-slate-400">s/d</span>
            <input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        }
      />

      <Card className="p-6 max-w-3xl space-y-5">
        <section>
          <h2 className="text-xs font-semibold text-slate-500 pb-2 border-b border-slate-100">Pendapatan</h2>
          <div className="divide-y divide-slate-50">
            {pnl.revenues.map((r) => (
              <div key={r.code} className="py-2 flex justify-between text-sm">
                <span><span className="font-mono text-xs text-slate-400 mr-2">{r.code}</span>{r.name}</span>
                <span className="font-mono tabular-nums">{formatIDR(r.amount)}</span>
              </div>
            ))}
            <div className="py-2.5 flex justify-between text-sm font-semibold text-[#142B46]">
              <span>Total Pendapatan (Omzet)</span>
              <span className="font-mono tabular-nums">{formatIDR(pnl.totalRevenue)}</span>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-xs font-semibold text-slate-500 pb-2 border-b border-slate-100">HPP &amp; Biaya Langsung</h2>
          <div className="divide-y divide-slate-50">
            {pnl.directCosts.map((r) => (
              <div key={r.code} className="py-2 flex justify-between text-sm">
                <span><span className="font-mono text-xs text-slate-400 mr-2">{r.code}</span>{r.name}</span>
                <span className="font-mono tabular-nums">{formatIDR(r.amount)}</span>
              </div>
            ))}
            <div className="py-2.5 flex justify-between text-sm font-semibold text-[#142B46]">
              <span>Laba Kotor (Margin {formatPct(pnl.grossMarginPct)})</span>
              <span className="font-mono tabular-nums text-[#16A36A]">{formatIDR(pnl.grossProfit)}</span>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-xs font-semibold text-slate-500 pb-2 border-b border-slate-100">Beban Operasional</h2>
          <div className="divide-y divide-slate-50">
            {pnl.operatingExpenses.map((r) => (
              <div key={r.code} className="py-2 flex justify-between text-sm">
                <span><span className="font-mono text-xs text-slate-400 mr-2">{r.code}</span>{r.name}</span>
                <span className="font-mono tabular-nums">{formatIDR(r.amount)}</span>
              </div>
            ))}
            <div className="py-2.5 flex justify-between text-sm font-medium text-slate-800">
              <span>Total Beban Operasional</span>
              <span className="font-mono tabular-nums">{formatIDR(pnl.totalOperatingExpense)}</span>
            </div>
          </div>
        </section>

        <div className="pt-4 border-t-2 border-[#142B46] flex justify-between items-baseline">
          <div>
            <div className="text-base font-semibold text-[#142B46]">Laba Bersih Operasional</div>
            <div className="text-xs text-slate-500">Margin bersih {formatPct(pnl.netMarginPct)}</div>
          </div>
          <div className={`text-xl font-mono font-semibold tabular-nums ${pnl.netProfit < 0 ? 'text-red-700' : 'text-[#16A36A]'}`}>
            {formatIDR(pnl.netProfit)}
          </div>
        </div>
      </Card>
    </div>
  );
}

export function BalanceSheetView() {
  const { data } = useApp();
  const bs = useMemo(() => (data ? computeBalanceSheet(data.accounts, data.journalEntries) : null), [data]);
  if (!data || !bs) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Neraca (Balance Sheet)"
        subtitle="Posisi keuangan: Total Aset = Total Kewajiban + Total Ekuitas (termasuk laba berjalan)."
        action={<StatusText text={bs.isBalanced ? 'Neraca Seimbang' : `Selisih ${formatIDR(bs.difference)}`} tone={bs.isBalanced ? 'emerald' : 'red'} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-3">
          <h2 className="text-sm font-semibold text-[#142B46] pb-2 border-b border-slate-100">Aset</h2>
          {bs.assets.map((a) => (
            <div key={a.code} className="flex justify-between text-sm">
              <span><span className="font-mono text-xs text-slate-400 mr-2">{a.code}</span>{a.name}</span>
              <span className="font-mono tabular-nums">{formatIDR(a.amount)}</span>
            </div>
          ))}
          <div className="pt-3 border-t-2 border-[#142B46] flex justify-between font-semibold text-[#142B46]">
            <span>Total Aset</span>
            <span className="font-mono tabular-nums">{formatIDR(bs.totalAssets)}</span>
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#142B46] pb-2 border-b border-slate-100">Kewajiban</h2>
            {bs.liabilities.map((l) => (
              <div key={l.code} className="flex justify-between text-sm">
                <span><span className="font-mono text-xs text-slate-400 mr-2">{l.code}</span>{l.name}</span>
                <span className="font-mono tabular-nums">{formatIDR(l.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm font-semibold text-slate-800 pt-1">
              <span>Total Kewajiban</span>
              <span className="font-mono tabular-nums">{formatIDR(bs.totalLiabilities)}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#142B46] pb-2 border-b border-slate-100">Ekuitas</h2>
            {bs.equity.map((eq) => (
              <div key={eq.code} className="flex justify-between text-sm">
                <span><span className="font-mono text-xs text-slate-400 mr-2">{eq.code}</span>{eq.name}</span>
                <span className="font-mono tabular-nums">{formatIDR(eq.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm">
              <span>Laba / (Rugi) Periode Berjalan</span>
              <span className="font-mono tabular-nums">{formatIDR(bs.retainedEarnings)}</span>
            </div>
            <div className="pt-3 border-t-2 border-[#142B46] flex justify-between font-semibold text-[#142B46]">
              <span>Total Kewajiban &amp; Ekuitas</span>
              <span className="font-mono tabular-nums">{formatIDR(bs.totalLiabilities + bs.totalEquity)}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
