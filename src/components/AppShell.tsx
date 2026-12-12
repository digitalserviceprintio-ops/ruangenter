import React, { useState } from 'react';
import {
  Activity,
  Archive,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Boxes,
  Calculator,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  HardDriveDownload,
  Info,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PieChart,
  Printer,
  Receipt,
  RefreshCw,
  Scale,
  Settings,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Target,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import type { NavRoute } from '../types.ts';
import { DigitalClock } from './DigitalClock.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { ReceiptModal } from './ReceiptModal.tsx';

interface NavGroup {
  label: string;
  items: { id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Umum',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'notifications', label: 'Notifikasi', icon: Bell },
      { id: 'targets', label: 'Target Bisnis', icon: Target },
    ],
  },
  {
    label: 'Master Data',
    items: [
      { id: 'units', label: 'Unit Usaha', icon: Layers },
      { id: 'products', label: 'Produk & Jasa', icon: Package },
      { id: 'master_partners', label: 'Kategori & Mitra', icon: Users },
      { id: 'price_calc', label: 'Kalkulator Harga', icon: Calculator },
    ],
  },
  {
    label: 'Operasional',
    items: [
      { id: 'pos', label: 'Penjualan / POS', icon: ShoppingCart },
      { id: 'cash', label: 'Tarik Tunai', icon: ArrowLeftRight },
      { id: 'legal', label: 'Jasa', icon: FileText },
      { id: 'costume', label: 'Sewa Baju', icon: Shirt },
      { id: 'digital', label: 'Konter', icon: FileSpreadsheet },
    ],
  },
  {
    label: 'Inventaris',
    items: [
      { id: 'inventory', label: 'Stok & Mutasi', icon: Boxes },
      { id: 'assets', label: 'Aset & Perawatan', icon: Archive },
    ],
  },
  {
    label: 'Keuangan',
    items: [
      { id: 'cash_accounts', label: 'Kas & Bank', icon: Wallet },
      { id: 'finance_tx', label: 'Arus Kas & Modal', icon: Landmark },
      { id: 'receivables', label: 'Piutang Usaha', icon: Receipt },
      { id: 'deposits', label: 'Deposit Rental', icon: ShieldCheck },
    ],
  },
  {
    label: 'Akuntansi',
    items: [
      { id: 'journal', label: 'Jurnal Umum', icon: BookOpen },
      { id: 'ledger', label: 'Buku Besar', icon: FileText },
      { id: 'trial_balance', label: 'Neraca Saldo', icon: Scale },
      { id: 'income_statement', label: 'Laba Rugi', icon: BarChart3 },
      { id: 'balance_sheet', label: 'Neraca', icon: FileBarChart2 },
    ],
  },
  {
    label: 'Analisis',
    items: [
      { id: 'profit_center', label: 'Profit Center', icon: PieChart },
      { id: 'health', label: 'Business Health', icon: Activity },
      { id: 'margin_bep', label: 'Margin & BEP', icon: Calculator },
    ],
  },
  {
    label: 'Laporan',
    items: [{ id: 'reports', label: 'Export PDF / Excel', icon: FileBarChart2 }],
  },
  {
    label: 'Pengaturan',
    items: [
      { id: 'settings', label: 'Profil & Target', icon: Settings },
      { id: 'printer', label: 'Nota Thermal', icon: Printer },
      { id: 'backup', label: 'Backup & Restore', icon: HardDriveDownload },
      { id: 'audit', label: 'Tutup Buku & Audit', icon: ShieldCheck },
    ],
  },
  {
    label: 'Bantuan & Info',
    items: [
      { id: 'guide', label: 'Panduan Aplikasi', icon: BookMarked },
      { id: 'about', label: 'Tentang Aplikasi', icon: Info },
    ],
  },
];

const UNIT_ROUTE_MAP: Partial<Record<NavRoute, string>> = {
  pos: 'STORE',
  cash: 'CASH',
  legal: 'LEGAL',
  costume: 'COSTUME',
  digital: 'DIGITAL',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    route,
    setRoute,
    refreshData,
    loadingData,
    logout,
    data,
    activeReceipt,
    setActiveReceipt,
    unitLabels,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isOnline = useOnlineStatus();

  const unitActiveMap = new Map((data?.businessUnits || []).map((u) => [u.code, u.active]));

  const navGroups: NavGroup[] = NAV_GROUPS.map((group) => {
    if (group.label !== 'Operasional') return group;
    return {
      ...group,
      items: group.items.map((item) => {
        const code = UNIT_ROUTE_MAP[item.id];
        if (!code) return item;
        return {
          ...item,
          label: unitLabels[code] || item.label,
        };
      }),
    };
  });

  const currentGroupAndItem = (() => {
    for (const g of navGroups) {
      const found = g.items.find((it) => it.id === route);
      if (found) return { group: g.label, item: found.label };
    }
    return { group: 'Umum', item: 'Dashboard' };
  })();

  const lowStockCount = (data?.products || []).filter((p) => p.status === 'ACTIVE' && p.stock <= p.minStock).length;
  const openReceivablesCount =
    (data?.sales || []).filter((s) => s.status === 'COMPLETED' && s.remainingReceivable > 0).length +
    (data?.serviceOrders || []).filter((o) => o.status !== 'Dibatalkan' && o.remainingReceivable > 0).length;
  const alertTotal = lowStockCount + openReceivablesCount;

  const handleNav = (id: NavRoute) => {
    setRoute(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#142B46] text-white select-none">
      <div className="px-4 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          onClick={() => handleNav('dashboard')}
          className="flex items-center text-left cursor-pointer focus:outline-none"
          aria-label="Ruang Enter — Kembali ke Dashboard"
        >
          <img
            src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
            alt="Ruang Enter"
            className="h-11 w-auto max-w-[178px] object-contain mix-blend-screen"
          />
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-slate-300 hover:text-white"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                const unitCode = UNIT_ROUTE_MAP[item.id];
                const isUnitInactive = unitCode ? unitActiveMap.get(unitCode as 'STORE' | 'CASH' | 'LEGAL' | 'COSTUME' | 'DIGITAL') === false : false;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#16A36A] text-white font-medium'
                        : isUnitInactive
                        ? 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0 opacity-90" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && alertTotal > 0 && (
                      <span className="text-[11px] font-mono tabular-nums opacity-90">
                        {alertTotal}
                      </span>
                    )}
                    {isUnitInactive && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
                        Off
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3.5 border-t border-white/10 shrink-0 space-y-2.5">
        <div className="px-1">
          <div className="text-xs font-medium text-white truncate">
            {user?.displayName || 'Pemilik Usaha'}
          </div>
          <div className="text-[11px] text-slate-400 truncate">{user?.email || ''}</div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-[260px] h-full shadow-xl">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#142B46] rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">{currentGroupAndItem.group}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-semibold text-[#142B46] truncate">{currentGroupAndItem.item}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <DigitalClock />
            <PWAInstallButton />
            <button
              onClick={refreshData}
              disabled={loadingData}
              title="Muat ulang data"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white no-print">
          <WifiOff className="w-3.5 h-3.5" />
          Mode offline — perubahan akan tertunda hingga koneksi kembali.
        </div>
      )}

      {/* Thermal Receipt Modal */}
      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
