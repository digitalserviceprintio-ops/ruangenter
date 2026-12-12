import type {
  Account,
  JournalEntry,
  JournalLine,
  Product,
  RentalOrder,
  ServiceOrder,
  Sale,
  UnitCode,
} from '../types.ts';
import { formatIDR, roundMoney } from './format.ts';

export interface AccountBalanceRow {
  code: string;
  name: string;
  group: Account['group'];
  normalBalance: Account['normalBalance'];
  debitTotal: number;
  creditTotal: number;
  balance: number; // In normal balance direction
}

export interface LedgerRow {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  unitCode: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  status: 'POSTED' | 'REVERSED';
}

export interface IncomeStatementSummary {
  revenues: { code: string; name: string; amount: number }[];
  directCosts: { code: string; name: string; amount: number }[];
  operatingExpenses: { code: string; name: string; amount: number }[];
  totalRevenue: number;
  totalDirectCost: number;
  grossProfit: number;
  totalOperatingExpense: number;
  operatingProfit: number;
  netProfit: number;
  grossMarginPct: number;
  netMarginPct: number;
}

export interface BalanceSheetSummary {
  assets: { code: string; name: string; amount: number }[];
  liabilities: { code: string; name: string; amount: number }[];
  equity: { code: string; name: string; amount: number }[];
  retainedEarnings: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  isBalanced: boolean;
  difference: number;
}

export interface ProfitCenterRow {
  unitCode: UnitCode;
  unitName: string;
  revenue: number;
  directCost: number;
  grossProfit: number;
  allocatedSharedCost: number;
  operatingProfit: number;
  marginPct: number;
}

export interface HealthIndicator {
  key: string;
  label: string;
  valueText: string;
  status: 'Sehat' | 'Perhatian' | 'Kritis' | 'Belum Cukup Data';
  detail: string;
}

export interface PriceCalcResult {
  unitModal: number;
  marginPrice: number;
  markupPrice: number;
  grossProfitMargin: number;
  grossProfitMarkup: number;
  actualMarginFromMarkup: number;
  minimumPrice: number;
  discountedPrice: number;
  discountedProfit: number;
  discountedMarginPct: number;
}

/**
 * BR-013: Validate that a journal entry is strictly balanced (totalDebit == totalCredit > 0)
 */
export function validateJournalLines(lines: JournalLine[]): {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
} {
  if (!lines || lines.length < 2) {
    return { valid: false, totalDebit: 0, totalCredit: 0, error: 'Jurnal minimal memiliki 2 baris (debit & kredit).' };
  }
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines) {
    if (line.debit < 0 || line.credit < 0) {
      return { valid: false, totalDebit, totalCredit, error: 'Nominal debit/kredit tidak boleh negatif.' };
    }
    totalDebit += roundMoney(line.debit);
    totalCredit += roundMoney(line.credit);
  }
  totalDebit = roundMoney(totalDebit);
  totalCredit = roundMoney(totalCredit);
  if (totalDebit <= 0) {
    return { valid: false, totalDebit, totalCredit, error: 'Total jurnal harus lebih besar dari Rp0.' };
  }
  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: `Jurnal tidak seimbang: Debit ${formatIDR(totalDebit)} ≠ Kredit ${formatIDR(totalCredit)}.`,
    };
  }
  return { valid: true, totalDebit, totalCredit };
}

/**
 * Filter entries by date range (inclusive YYYY-MM-DD)
 */
export function filterEntriesByDate(
  entries: JournalEntry[],
  startDate?: string,
  endDate?: string
): JournalEntry[] {
  return entries.filter((e) => {
    if (startDate && e.entryDate < startDate) return false;
    if (endDate && e.entryDate > endDate) return false;
    return true;
  });
}

/**
 * Reconstruct account balances strictly from journal_entries (BR-017)
 */
export function computeTrialBalance(
  accounts: Account[],
  entries: JournalEntry[]
): AccountBalanceRow[] {
  const map = new Map<string, AccountBalanceRow>();
  for (const acc of accounts) {
    map.set(acc.code, {
      code: acc.code,
      name: acc.name,
      group: acc.group,
      normalBalance: acc.normalBalance,
      debitTotal: 0,
      creditTotal: 0,
      balance: 0,
    });
  }

  for (const entry of entries) {
    for (const line of entry.lines) {
      let row = map.get(line.accountCode);
      if (!row) {
        row = {
          code: line.accountCode,
          name: line.accountName,
          group: 'Beban',
          normalBalance: 'DEBIT',
          debitTotal: 0,
          creditTotal: 0,
          balance: 0,
        };
        map.set(line.accountCode, row);
      }
      row.debitTotal = roundMoney(row.debitTotal + (line.debit || 0));
      row.creditTotal = roundMoney(row.creditTotal + (line.credit || 0));
    }
  }

  for (const row of map.values()) {
    row.balance =
      row.normalBalance === 'DEBIT'
        ? roundMoney(row.debitTotal - row.creditTotal)
        : roundMoney(row.creditTotal - row.debitTotal);
  }

  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export function computeLedgerForAccount(
  account: Account,
  entries: JournalEntry[]
): LedgerRow[] {
  const sorted = [...entries].sort((a, b) => {
    const dc = a.entryDate.localeCompare(b.entryDate);
    if (dc !== 0) return dc;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  let running = 0;
  const rows: LedgerRow[] = [];
  for (const e of sorted) {
    for (const line of e.lines) {
      if (line.accountCode !== account.code) continue;
      const d = roundMoney(line.debit || 0);
      const c = roundMoney(line.credit || 0);
      running =
        account.normalBalance === 'DEBIT'
          ? roundMoney(running + d - c)
          : roundMoney(running + c - d);
      rows.push({
        entryId: e.id,
        entryNumber: e.entryNumber,
        entryDate: e.entryDate,
        unitCode: e.unitCode,
        description: line.memo ? `${e.description} — ${line.memo}` : e.description,
        debit: d,
        credit: c,
        runningBalance: running,
        status: e.status,
      });
    }
  }
  return rows;
}

export function computeIncomeStatement(
  accounts: Account[],
  entries: JournalEntry[]
): IncomeStatementSummary {
  const tb = computeTrialBalance(accounts, entries);
  const revenues = tb
    .filter((r) => r.group === 'Pendapatan')
    .map((r) => ({ code: r.code, name: r.name, amount: r.balance }));
  const directCosts = tb
    .filter((r) => r.group === 'Beban' && r.code.startsWith('5'))
    .map((r) => ({ code: r.code, name: r.name, amount: r.balance }));
  const operatingExpenses = tb
    .filter((r) => r.group === 'Beban' && r.code.startsWith('6'))
    .map((r) => ({ code: r.code, name: r.name, amount: r.balance }));

  const totalRevenue = roundMoney(revenues.reduce((s, x) => s + x.amount, 0));
  const totalDirectCost = roundMoney(directCosts.reduce((s, x) => s + x.amount, 0));
  const grossProfit = roundMoney(totalRevenue - totalDirectCost);
  const totalOperatingExpense = roundMoney(operatingExpenses.reduce((s, x) => s + x.amount, 0));
  const operatingProfit = roundMoney(grossProfit - totalOperatingExpense);
  const netProfit = operatingProfit;
  const grossMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
  const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  return {
    revenues,
    directCosts,
    operatingExpenses,
    totalRevenue,
    totalDirectCost,
    grossProfit,
    totalOperatingExpense,
    operatingProfit,
    netProfit,
    grossMarginPct,
    netMarginPct,
  };
}

export function computeBalanceSheet(
  accounts: Account[],
  entriesUpToDate: JournalEntry[]
): BalanceSheetSummary {
  const tb = computeTrialBalance(accounts, entriesUpToDate);
  const pnl = computeIncomeStatement(accounts, entriesUpToDate);

  const assets = tb
    .filter((r) => r.group === 'Aset')
    .map((r) => ({ code: r.code, name: r.name, amount: r.balance }));
  const liabilities = tb
    .filter((r) => r.group === 'Kewajiban')
    .map((r) => ({ code: r.code, name: r.name, amount: r.balance }));
  const equity = tb
    .filter((r) => r.group === 'Ekuitas' || r.group === 'Pengurang Ekuitas')
    .map((r) => ({
      code: r.code,
      name: r.name,
      amount: r.group === 'Pengurang Ekuitas' ? -r.balance : r.balance,
    }));

  const retainedEarnings = pnl.netProfit;
  const totalAssets = roundMoney(assets.reduce((s, x) => s + x.amount, 0));
  const totalLiabilities = roundMoney(liabilities.reduce((s, x) => s + x.amount, 0));
  const baseEquity = roundMoney(equity.reduce((s, x) => s + x.amount, 0));
  const totalEquity = roundMoney(baseEquity + retainedEarnings);
  const difference = roundMoney(totalAssets - (totalLiabilities + totalEquity));

  return {
    assets,
    liabilities,
    equity,
    retainedEarnings,
    totalAssets,
    totalLiabilities,
    totalEquity,
    isBalanced: Math.abs(difference) <= 1,
    difference,
  };
}

/**
 * FR-11 & BR-015: Profit Center allocation across 5 business units
 */
export function computeProfitCenter(
  entries: JournalEntry[],
  allocationMethod: 'revenue' | 'equal'
): ProfitCenterRow[] {
  const units: { code: UnitCode; name: string }[] = [
    { code: 'STORE', name: 'Enter Store' },
    { code: 'CASH', name: 'Tarik Tunai' },
    { code: 'LEGAL', name: 'Jasa' },
    { code: 'COSTUME', name: 'Sewa Baju' },
    { code: 'DIGITAL', name: 'Konter' },
  ];

  const stats = new Map<UnitCode, { rev: number; direct: number; ownOpex: number }>();
  for (const u of units) {
    stats.set(u.code, { rev: 0, direct: 0, ownOpex: 0 });
  }

  let sharedOpex = 0;

  for (const e of entries) {
    for (const line of e.lines) {
      const code = line.accountCode;
      const netCredit = roundMoney((line.credit || 0) - (line.debit || 0));
      const netDebit = roundMoney((line.debit || 0) - (line.credit || 0));

      if (code.startsWith('4')) {
        let target: UnitCode =
          e.unitCode !== 'GENERAL' && stats.has(e.unitCode as UnitCode)
            ? (e.unitCode as UnitCode)
            : 'STORE';
        if (e.unitCode === 'GENERAL') {
          if (code === '4001') target = 'STORE';
          else if (code === '4002') target = 'CASH';
          else if (code === '4003') target = 'LEGAL';
          else if (code === '4004') target = 'COSTUME';
          else if (code === '4005') target = 'DIGITAL';
        }
        const cur = stats.get(target)!;
        cur.rev = roundMoney(cur.rev + netCredit);
      } else if (code.startsWith('5')) {
        let target: UnitCode =
          e.unitCode !== 'GENERAL' && stats.has(e.unitCode as UnitCode)
            ? (e.unitCode as UnitCode)
            : 'STORE';
        if (e.unitCode === 'GENERAL') {
          if (code === '5001') target = 'STORE';
          else if (code === '5002') target = 'CASH';
        }
        const cur = stats.get(target)!;
        cur.direct = roundMoney(cur.direct + netDebit);
      } else if (code.startsWith('6')) {
        if (e.unitCode !== 'GENERAL' && stats.has(e.unitCode as UnitCode)) {
          const cur = stats.get(e.unitCode as UnitCode)!;
          cur.ownOpex = roundMoney(cur.ownOpex + netDebit);
        } else {
          sharedOpex = roundMoney(sharedOpex + netDebit);
        }
      }
    }
  }

  const totalRev = Array.from(stats.values()).reduce((s, v) => s + Math.max(0, v.rev), 0);

  return units.map((u) => {
    const s = stats.get(u.code)!;
    const grossProfit = roundMoney(s.rev - s.direct);
    let allocated = 0;
    if (sharedOpex > 0) {
      if (allocationMethod === 'revenue' && totalRev > 0) {
        allocated = roundMoney((Math.max(0, s.rev) / totalRev) * sharedOpex);
      } else {
        allocated = roundMoney(sharedOpex / units.length);
      }
    }
    const totalAlloc = roundMoney(s.ownOpex + allocated);
    const operatingProfit = roundMoney(grossProfit - totalAlloc);
    const marginPct = s.rev > 0 ? (operatingProfit / s.rev) * 100 : 0;

    return {
      unitCode: u.code,
      unitName: u.name,
      revenue: s.rev,
      directCost: s.direct,
      grossProfit,
      allocatedSharedCost: totalAlloc,
      operatingProfit,
      marginPct,
    };
  });
}

/**
 * BR-006: Moving Weighted Average cost calculation
 */
export function calculateMovingWeightedAverage(
  oldStock: number,
  oldAvgCost: number,
  qtyPurchased: number,
  newUnitCost: number
): number {
  const safeOldStock = Math.max(0, oldStock);
  const totalQty = safeOldStock + qtyPurchased;
  if (totalQty <= 0) return roundMoney(newUnitCost);
  const totalVal = safeOldStock * oldAvgCost + qtyPurchased * newUnitCost;
  return roundMoney(totalVal / totalQty);
}

/**
 * FR-04: Price calculator (Margin vs Markup)
 */
export function calculatePricing(params: {
  purchasePrice: number;
  shippingCost: number;
  extraCost: number;
  targetMarginPct: number;
  markupPct: number;
  discountPct: number;
}): PriceCalcResult {
  const unitModal = roundMoney(params.purchasePrice + params.shippingCost + params.extraCost);
  const safeMargin = Math.min(95, Math.max(0, params.targetMarginPct)) / 100;
  const safeMarkup = Math.max(0, params.markupPct) / 100;
  const safeDisc = Math.min(90, Math.max(0, params.discountPct)) / 100;

  const marginPrice = safeMargin < 1 ? roundMoney(unitModal / (1 - safeMargin)) : unitModal;
  const markupPrice = roundMoney(unitModal * (1 + safeMarkup));
  const grossProfitMargin = roundMoney(marginPrice - unitModal);
  const grossProfitMarkup = roundMoney(markupPrice - unitModal);
  const actualMarginFromMarkup = markupPrice > 0 ? (grossProfitMarkup / markupPrice) * 100 : 0;
  const minimumPrice = roundMoney(unitModal * 1.05);
  const discountedPrice = roundMoney(marginPrice * (1 - safeDisc));
  const discountedProfit = roundMoney(discountedPrice - unitModal);
  const discountedMarginPct = discountedPrice > 0 ? (discountedProfit / discountedPrice) * 100 : 0;

  return {
    unitModal,
    marginPrice,
    markupPrice,
    grossProfitMargin,
    grossProfitMarkup,
    actualMarginFromMarkup,
    minimumPrice,
    discountedPrice,
    discountedProfit,
    discountedMarginPct,
  };
}

/**
 * BR-016: Rental date overlap detection
 */
export function hasBookingConflict(
  existingOrders: RentalOrder[],
  rentalItemId: string,
  startDate: string,
  endDate: string,
  excludeOrderId?: string
): RentalOrder | null {
  for (const order of existingOrders) {
    if (order.id === excludeOrderId) continue;
    if (order.rentalItemId !== rentalItemId) continue;
    if (order.status === 'Dikembalikan' || order.status === 'Dibatalkan') continue;
    if (startDate <= order.endDate && endDate >= order.startDate) {
      return order;
    }
  }
  return null;
}

/**
 * FR-12: Business Health Monitor (never fabricate score when insufficient data)
 */
export function computeBusinessHealth(params: {
  accounts: Account[];
  entries: JournalEntry[];
  products: Product[];
  sales: Sale[];
  serviceOrders: ServiceOrder[];
  rentalOrders: RentalOrder[];
  targetProfit: number;
}): {
  overallStatus: 'Sehat' | 'Perhatian' | 'Kritis' | 'Belum Cukup Data';
  score: number | null;
  indicators: HealthIndicator[];
} {
  const { accounts, entries, products, targetProfit } = params;
  const hasAnyTx = entries.length > 0;
  const tb = computeTrialBalance(accounts, entries);
  const pnl = computeIncomeStatement(accounts, entries);

  const cashBalance = tb
    .filter((r) => ['1001', '1002', '1003'].includes(r.code))
    .reduce((s, r) => s + r.balance, 0);
  const depositLiability = tb.find((r) => r.code === '2002')?.balance || 0;
  const inventoryVal = tb.find((r) => r.code === '1101')?.balance || 0;
  const hppVal = tb.find((r) => r.code === '5001')?.balance || 0;

  if (!hasAnyTx || (pnl.totalRevenue === 0 && cashBalance === 0)) {
    return {
      overallStatus: 'Belum Cukup Data',
      score: null,
      indicators: [
        { key: 'liq', label: 'Likuiditas & Kas', valueText: 'Belum Cukup Data', status: 'Belum Cukup Data', detail: 'Masukkan modal awal dan transaksi untuk menghitung rasio kas terhadap kewajiban.' },
        { key: 'prof', label: 'Profitabilitas (Margin Bersih)', valueText: 'Belum Cukup Data', status: 'Belum Cukup Data', detail: 'Belum ada pendapatan tercatat pada periode ini.' },
        { key: 'inv', label: 'Perputaran Stok', valueText: 'Belum Cukup Data', status: 'Belum Cukup Data', detail: 'Memerlukan data HPP penjualan dan nilai persediaan.' },
        { key: 'target', label: 'Pencapaian Target Laba', valueText: 'Belum Cukup Data', status: 'Belum Cukup Data', detail: 'Target bulanan dibandingkan dengan laba bersih aktual.' },
        { key: 'disc', label: 'Disiplin Pencatatan', valueText: `${entries.length} jurnal`, status: 'Belum Cukup Data', detail: 'Menilai keseimbangan jurnal dan kelengkapan pencatatan.' },
      ],
    };
  }

  const indicators: HealthIndicator[] = [];
  let points = 0;
  let maxPoints = 0;

  // 1. Liquidity
  maxPoints += 25;
  const freeCash = cashBalance - depositLiability;
  const liqStatus: HealthIndicator['status'] =
    freeCash >= 2_000_000 ? 'Sehat' : freeCash >= 500_000 ? 'Perhatian' : 'Kritis';
  if (liqStatus === 'Sehat') points += 25;
  else if (liqStatus === 'Perhatian') points += 15;
  else points += 5;
  indicators.push({
    key: 'liq',
    label: 'Likuiditas & Kas Bebas',
    valueText: formatIDR(freeCash),
    status: liqStatus,
    detail: `Saldo kas/bank dikurangi titipan deposit rental (${formatIDR(depositLiability)}).`,
  });

  // 2. Profitability
  maxPoints += 25;
  const profStatus: HealthIndicator['status'] =
    pnl.totalRevenue === 0
      ? 'Belum Cukup Data'
      : pnl.netMarginPct >= 20
      ? 'Sehat'
      : pnl.netMarginPct >= 5
      ? 'Perhatian'
      : 'Kritis';
  if (profStatus === 'Sehat') points += 25;
  else if (profStatus === 'Perhatian') points += 15;
  else if (profStatus === 'Kritis') points += 5;
  else maxPoints -= 25;
  indicators.push({
    key: 'prof',
    label: 'Margin Laba Bersih',
    valueText: pnl.totalRevenue > 0 ? `${pnl.netMarginPct.toFixed(1)}%` : 'Belum Cukup Data',
    status: profStatus,
    detail: `Laba bersih ${formatIDR(pnl.netProfit)} dari omzet ${formatIDR(pnl.totalRevenue)}.`,
  });

  // 3. Inventory turnover
  maxPoints += 15;
  if (inventoryVal > 0 && hppVal > 0) {
    const turnover = hppVal / inventoryVal;
    const invStatus: HealthIndicator['status'] =
      turnover >= 0.5 ? 'Sehat' : turnover >= 0.2 ? 'Perhatian' : 'Kritis';
    if (invStatus === 'Sehat') points += 15;
    else if (invStatus === 'Perhatian') points += 9;
    else points += 4;
    indicators.push({
      key: 'inv',
      label: 'Perputaran Persediaan',
      valueText: `${turnover.toFixed(2)}x`,
      status: invStatus,
      detail: 'Rasio HPP dibandingkan nilai persediaan saat ini.',
    });
  } else {
    maxPoints -= 15;
    indicators.push({
      key: 'inv',
      label: 'Perputaran Persediaan',
      valueText: 'Belum Cukup Data',
      status: 'Belum Cukup Data',
      detail: `${products.filter((p) => p.status === 'ACTIVE').length} produk aktif; belum ada cukup transaksi HPP.`,
    });
  }

  // 4. Target achievement
  maxPoints += 20;
  const pct = targetProfit > 0 ? (pnl.netProfit / targetProfit) * 100 : 0;
  const targetStatus: HealthIndicator['status'] =
    pct >= 80 ? 'Sehat' : pct >= 40 ? 'Perhatian' : 'Kritis';
  if (targetStatus === 'Sehat') points += 20;
  else if (targetStatus === 'Perhatian') points += 12;
  else points += 4;
  indicators.push({
    key: 'target',
    label: 'Pencapaian Target Laba',
    valueText: `${pct.toFixed(1)}%`,
    status: targetStatus,
    detail: `Dibandingkan target laba awal ${formatIDR(targetProfit)}/bulan.`,
  });

  // 5. Discipline
  maxPoints += 15;
  const balancedCount = entries.filter((e) => Math.abs(e.totalDebit - e.totalCredit) <= 0.01).length;
  const discStatus: HealthIndicator['status'] =
    balancedCount === entries.length ? 'Sehat' : 'Kritis';
  if (discStatus === 'Sehat') points += 15;
  indicators.push({
    key: 'disc',
    label: 'Disiplin & Keseimbangan Jurnal',
    valueText: `${balancedCount}/${entries.length} seimbang`,
    status: discStatus,
    detail: 'Seluruh jurnal yang terposting wajib seimbang (Debit = Kredit).',
  });

  const score = maxPoints > 0 ? Math.round((points / maxPoints) * 100) : null;
  const overallStatus: 'Sehat' | 'Perhatian' | 'Kritis' | 'Belum Cukup Data' =
    score === null ? 'Belum Cukup Data' : score >= 75 ? 'Sehat' : score >= 45 ? 'Perhatian' : 'Kritis';

  return { overallStatus, score, indicators };
}

/**
 * PRD Page 12 Mandatory Financial Test Case Verifier
 */
export function runMandatoryFinancialTestCase(): {
  passed: boolean;
  checks: { label: string; expected: number; actual: number; ok: boolean }[];
} {
  const testAccounts: Account[] = [
    { id: '1', ownerId: 't', code: '1001', name: 'Kas Toko', group: 'Aset', normalBalance: 'DEBIT', isCashAccount: true, active: true },
    { id: '2', ownerId: 't', code: '1101', name: 'Persediaan Barang', group: 'Aset', normalBalance: 'DEBIT', isCashAccount: false, active: true },
    { id: '3', ownerId: 't', code: '3001', name: 'Modal Pemilik', group: 'Ekuitas', normalBalance: 'CREDIT', isCashAccount: false, active: true },
    { id: '4', ownerId: 't', code: '4001', name: 'Penjualan Barang', group: 'Pendapatan', normalBalance: 'CREDIT', isCashAccount: false, active: true },
    { id: '5', ownerId: 't', code: '5001', name: 'HPP Barang', group: 'Beban', normalBalance: 'DEBIT', isCashAccount: false, active: true },
    { id: '6', ownerId: 't', code: '6001', name: 'Listrik dan Internet', group: 'Beban', normalBalance: 'DEBIT', isCashAccount: false, active: true },
  ];

  const testEntries: JournalEntry[] = [
    {
      id: 'j1', ownerId: 't', entryNumber: 'TEST-1', entryDate: '2026-01-01', unitCode: 'GENERAL', refType: 'CAPITAL', description: 'Modal awal',
      lines: [
        { accountCode: '1001', accountName: 'Kas Toko', debit: 1_000_000, credit: 0 },
        { accountCode: '1101', accountName: 'Persediaan Barang', debit: 200_000, credit: 0 },
        { accountCode: '3001', accountName: 'Modal Pemilik', debit: 0, credit: 1_200_000 },
      ],
      totalDebit: 1_200_000, totalCredit: 1_200_000, status: 'POSTED',
    },
    {
      id: 'j2', ownerId: 't', entryNumber: 'TEST-2', entryDate: '2026-01-02', unitCode: 'STORE', refType: 'POS', description: 'Penjualan tunai',
      lines: [
        { accountCode: '1001', accountName: 'Kas Toko', debit: 100_000, credit: 0 },
        { accountCode: '4001', accountName: 'Penjualan Barang', debit: 0, credit: 100_000 },
        { accountCode: '5001', accountName: 'HPP Barang', debit: 60_000, credit: 0 },
        { accountCode: '1101', accountName: 'Persediaan Barang', debit: 0, credit: 60_000 },
      ],
      totalDebit: 160_000, totalCredit: 160_000, status: 'POSTED',
    },
    {
      id: 'j3', ownerId: 't', entryNumber: 'TEST-3', entryDate: '2026-01-03', unitCode: 'GENERAL', refType: 'EXPENSE', description: 'Listrik',
      lines: [
        { accountCode: '6001', accountName: 'Listrik dan Internet', debit: 50_000, credit: 0 },
        { accountCode: '1001', accountName: 'Kas Toko', debit: 0, credit: 50_000 },
      ],
      totalDebit: 50_000, totalCredit: 50_000, status: 'POSTED',
    },
  ];

  const tb = computeTrialBalance(testAccounts, testEntries);
  const pnl = computeIncomeStatement(testAccounts, testEntries);
  const cashFinal = tb.find((r) => r.code === '1001')?.balance || 0;
  const invDelta = (tb.find((r) => r.code === '1101')?.balance || 0) - 200_000;

  const checks = [
    { label: 'Saldo kas akhir', expected: 1_050_000, actual: cashFinal, ok: cashFinal === 1_050_000 },
    { label: 'Laba kotor', expected: 40_000, actual: pnl.grossProfit, ok: pnl.grossProfit === 40_000 },
    { label: 'Laba operasional', expected: -10_000, actual: pnl.operatingProfit, ok: pnl.operatingProfit === -10_000 },
    { label: 'Perubahan persediaan', expected: -60_000, actual: invDelta, ok: invDelta === -60_000 },
  ];

  return { passed: checks.every((c) => c.ok), checks };
}
