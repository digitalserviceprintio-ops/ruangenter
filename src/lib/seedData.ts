import type { Account, AppSettings, BusinessUnit, Category } from '../types.ts';

export const DEFAULT_INITIAL_ALLOCATION = [
  { key: 'stock', label: 'Stok aksesoris', amount: 4_000_000, debitAccount: '1101', debitName: 'Persediaan Barang', unit: 'STORE' as const },
  { key: 'cash_modal', label: 'Modal transaksi Tarik Tunai', amount: 3_000_000, debitAccount: '1002', debitName: 'Kas Tarik Tunai', unit: 'CASH' as const },
  { key: 'legal_digital', label: 'Persiapan Jasa/Konter', amount: 500_000, debitAccount: '1201', debitName: 'Peralatan', unit: 'DIGITAL' as const },
  { key: 'costume_inv', label: 'Inventaris baju adat', amount: 3_000_000, debitAccount: '1202', debitName: 'Inventaris Baju Adat', unit: 'COSTUME' as const },
  { key: 'equipment', label: 'Perlengkapan toko', amount: 1_500_000, debitAccount: '1201', debitName: 'Peralatan', unit: 'STORE' as const },
  { key: 'ops_cash', label: 'Kas operasional', amount: 2_000_000, debitAccount: '1001', debitName: 'Kas Toko', unit: 'GENERAL' as const },
  { key: 'reserve', label: 'Dana cadangan', amount: 1_000_000, debitAccount: '1003', debitName: 'Bank', unit: 'GENERAL' as const },
];

export function buildDefaultSettings(ownerId: string, email?: string | null, ownerName?: string | null): AppSettings {
  return {
    ownerId,
    businessName: 'Ruang Enter',
    ownerName: ownerName || 'Pemilik Ruang Enter',
    address: '',
    phone: '',
    email: email || '',
    planningCapital: 15_000_000,
    initialProfitTarget: 5_000_000,
    growthProfitTarget: 10_000_000,
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
    accountingMethod: 'Akrual',
    costingMethod: 'Moving Weighted Average',
    thermalPaperWidth: '58mm',
    receiptFooter: 'Terima kasih telah bertransaksi di Ruang Enter.',
    allocationMethod: 'revenue',
    closedPeriods: [],
    masterSeeded: true,
    allowPartialPayment: true,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultBusinessUnits(ownerId: string): BusinessUnit[] {
  return [
    {
      id: `${ownerId}_unit_STORE`,
      ownerId,
      code: 'STORE',
      name: 'Enter Store',
      revenueModel: 'Penjualan aksesoris komputer dan HP; pendapatan penjualan dikurangi HPP dan biaya terkait.',
      plannedCapital: 5_500_000,
      monthlyTarget: 2_000_000,
      active: true,
    },
    {
      id: `${ownerId}_unit_CASH`,
      ownerId,
      code: 'CASH',
      name: 'Tarik Tunai',
      revenueModel: 'Tarik tunai/layanan transaksi; pendapatan berupa fee bersih setelah biaya penyedia.',
      plannedCapital: 3_000_000,
      monthlyTarget: 1_000_000,
      active: true,
    },
    {
      id: `${ownerId}_unit_LEGAL`,
      ownerId,
      code: 'LEGAL',
      name: 'Jasa',
      revenueModel: 'Jasa pendampingan NPWP/Coretax, NIB OSS, dan administrasi legalitas.',
      plannedCapital: 250_000,
      monthlyTarget: 1_000_000,
      active: true,
    },
    {
      id: `${ownerId}_unit_COSTUME`,
      ownerId,
      code: 'COSTUME',
      name: 'Sewa Baju',
      revenueModel: 'Penyewaan baju adat anak-anak dan perlengkapan acara dengan sistem deposit.',
      plannedCapital: 3_000_000,
      monthlyTarget: 600_000,
      active: true,
    },
    {
      id: `${ownerId}_unit_DIGITAL`,
      ownerId,
      code: 'DIGITAL',
      name: 'Konter',
      revenueModel: 'Print, scan, pengetikan, fotokopi jika tersedia, dan jasa digital.',
      plannedCapital: 250_000,
      monthlyTarget: 400_000,
      active: true,
    },
  ];
}

export function buildDefaultAccounts(ownerId: string): Account[] {
  const defs: Array<[string, string, Account['group'], Account['normalBalance'], boolean]> = [
    ['1001', 'Kas Toko', 'Aset', 'DEBIT', true],
    ['1002', 'Kas Tarik Tunai', 'Aset', 'DEBIT', true],
    ['1003', 'Bank', 'Aset', 'DEBIT', true],
    ['1004', 'Piutang Usaha', 'Aset', 'DEBIT', false],
    ['1101', 'Persediaan Barang', 'Aset', 'DEBIT', false],
    ['1201', 'Peralatan', 'Aset', 'DEBIT', false],
    ['1202', 'Inventaris Baju Adat', 'Aset', 'DEBIT', false],
    ['2001', 'Utang Usaha', 'Kewajiban', 'CREDIT', false],
    ['2002', 'Deposit Rental', 'Kewajiban', 'CREDIT', false],
    ['3001', 'Modal Pemilik', 'Ekuitas', 'CREDIT', false],
    ['3002', 'Prive Pemilik', 'Pengurang Ekuitas', 'DEBIT', false],
    ['4001', 'Penjualan Barang', 'Pendapatan', 'CREDIT', false],
    ['4002', 'Fee Transaksi', 'Pendapatan', 'CREDIT', false],
    ['4003', 'Jasa Legalitas', 'Pendapatan', 'CREDIT', false],
    ['4004', 'Pendapatan Sewa', 'Pendapatan', 'CREDIT', false],
    ['4005', 'Jasa Digital', 'Pendapatan', 'CREDIT', false],
    ['5001', 'HPP Barang', 'Beban', 'DEBIT', false],
    ['5002', 'Biaya Provider', 'Beban', 'DEBIT', false],
    ['5003', 'Biaya Langsung Jasa', 'Beban', 'DEBIT', false],
    ['6001', 'Listrik dan Internet', 'Beban', 'DEBIT', false],
    ['6002', 'Promosi', 'Beban', 'DEBIT', false],
    ['6003', 'Transportasi', 'Beban', 'DEBIT', false],
    ['6004', 'Perawatan', 'Beban', 'DEBIT', false],
    ['6005', 'Penyusutan', 'Beban', 'DEBIT', false],
    ['6006', 'Beban Operasional Lain', 'Beban', 'DEBIT', false],
  ];

  return defs.map(([code, name, group, normalBalance, isCashAccount]) => ({
    id: `${ownerId}_acc_${code}`,
    ownerId,
    code,
    name,
    group,
    normalBalance,
    isCashAccount,
    active: true,
  }));
}

export function buildDefaultCategories(ownerId: string): Category[] {
  const items: Array<[string, Category['kind'], string]> = [
    ['Aksesoris HP', 'PRODUCT', 'STORE'],
    ['Aksesoris Komputer', 'PRODUCT', 'STORE'],
    ['Kabel & Charger', 'PRODUCT', 'STORE'],
    ['Legalitas Pajak', 'SERVICE', 'LEGAL'],
    ['Perizinan OSS', 'SERVICE', 'LEGAL'],
    ['Print & Scan', 'SERVICE', 'DIGITAL'],
    ['Pengetikan & Desain', 'SERVICE', 'DIGITAL'],
    ['Baju Adat Anak', 'COSTUME', 'COSTUME'],
    ['Perlengkapan Acara', 'COSTUME', 'COSTUME'],
    ['Listrik & Internet', 'EXPENSE', 'GENERAL'],
    ['Promosi', 'EXPENSE', 'GENERAL'],
    ['Transportasi', 'EXPENSE', 'GENERAL'],
    ['Perawatan', 'EXPENSE', 'GENERAL'],
    ['Operasional Lain', 'EXPENSE', 'GENERAL'],
  ];

  return items.map(([name, kind, unitCode], i) => ({
    id: `${ownerId}_cat_${i + 1}`,
    ownerId,
    name,
    kind,
    unitCode,
  }));
}
