import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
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
  Home,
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
import lakeBackdrop from '../assets/images/alpine_lake_glass_backdrop_1798209412275.jpg';
import { DigitalClock } from './DigitalClock.tsx';
import { LiquidGlassFilters } from './LiquidGlassFilters.tsx';
import { MeltPageTransition } from './MeltPageTransition.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { ReceiptModal } from './ReceiptModal.tsx';
import {
  useAppVersionCheck,
  VersionHeaderBadge,
  VersionUpdateBanner,
} from './UpdateNotifier.tsx';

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
  const versionState = useAppVersionCheck();
  const lakeRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = lakeRef.current;
    if (!img) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const tl = gsap.to(img, {
      scale: 1.09,
      xPercent: 1.4,
      yPercent: -0.9,
      duration: 24,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    return () => {
      tl.kill();
    };
  }, []);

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

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  };
  const ownerDisplay = user?.displayName?.trim() || 'Pemilik Usaha';
  const ownerInitial = ownerDisplay.charAt(0).toUpperCase() || 'R';

  const MOBILE_TABS: { id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Beranda', icon: Home },
    { id: 'pos', label: 'POS', icon: ShoppingCart },
    { id: 'journal', label: 'Jurnal', icon: BookOpen },
    { id: 'profit_center', label: 'Analisis', icon: BarChart3 },
  ];

  const handleNav = (id: NavRoute) => {
    setRoute(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  };

  const SidebarContent = (
    <div className="flex flex-col h-full admin-sidebar select-none">
      {/* Brand Lockup matching clean white & emerald admin reference */}
      <div className="px-4 h-16 flex items-center justify-between border-b border-slate-100 shrink-0">
        <button
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none min-w-0"
          aria-label="MPOS Kasir — Kembali ke Dashboard"
        >
          <span className="w-9 h-9 rounded-full bg-[#E3F5EA] border border-[#BFE7CE] flex items-center justify-center p-1.5 shrink-0">
            <img
              src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
              alt="MPOS Kasir"
              className="w-full h-full object-contain"
              style={{
                filter:
                  'brightness(0) saturate(100%) invert(39%) sepia(93%) saturate(900%) hue-rotate(102deg) brightness(92%) contrast(94%)',
              }}
            />
          </span>
          <span className="font-bold text-sm tracking-tight text-[#0F2A1F] whitespace-nowrap truncate">
            MPOS Kasir
          </span>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-2 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
              {group.label}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                const unitCode = UNIT_ROUTE_MAP[item.id];
                const isUnitInactive = unitCode
                  ? unitActiveMap.get(unitCode as 'STORE' | 'CASH' | 'LEGAL' | 'COSTUME' | 'DIGITAL') === false
                  : false;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-full text-[13px] transition-all cursor-pointer focus:outline-none ${
                      active
                        ? 'admin-nav-active font-semibold'
                        : isUnitInactive
                        ? 'text-slate-400 hover:bg-slate-50'
                        : 'text-slate-600 hover:bg-[#EFF5F1] hover:text-[#0F2A1F] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && alertTotal > 0 && (
                      <span
                        className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-semibold tabular-nums flex items-center justify-center shrink-0 ${
                          active ? 'bg-white/25 text-white' : 'bg-[#DFF3E6] text-[#0D9A3D]'
                        }`}
                      >
                        {alertTotal}
                      </span>
                    )}
                    {isUnitInactive && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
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

      <div className="px-3.5 py-3.5 border-t border-slate-100 shrink-0 space-y-2.5">
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-full bg-[#F2F6F3]">
          <span className="w-8 h-8 rounded-full bg-[#DFF3E6] text-[#0D9A3D] text-xs font-bold flex items-center justify-center shrink-0">
            {ownerInitial}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F2A1F] truncate">{ownerDisplay}</div>
            <div className="text-[10px] text-slate-500 truncate">{user?.email || ''}</div>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-full text-[#0D9A3D] hover:bg-[#EFF5F1] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar
        </button>
        <div className="flex flex-col items-center gap-1.5 pt-1 text-center">
          <VersionHeaderBadge state={versionState} variant="light" />
          <div className="text-[10px] text-slate-400">
            @2026 Copyright Enter Tec
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen relative flex bg-[#F4F7FA] lg:bg-[#F2F6F3]">
      {/* Global SVG Optical Filter Bank kept for smooth transitions */}
      <LiquidGlassFilters />

      {/* Hidden lake ref kept harmless so no animation crashes */}
      <img
        ref={lakeRef}
        src={lakeBackdrop}
        alt=""
        className="hidden"
        aria-hidden="true"
      />

      {/* Desktop Clean White & Emerald Sidebar (matching attached admin reference) */}
      <aside className="hidden lg:block w-[240px] shrink-0 sticky top-0 h-screen z-20 no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer (full menu access to all 25+ modules) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-[268px] h-full shadow-2xl">{SidebarContent}</div>
          <div className="flex-1 bg-black/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Mobile Header (curved mint-teal banner matching attached reference UI) */}
        <header className="lg:hidden sticky top-0 z-30 mobile-header-mint rounded-b-[28px] px-4 pt-3.5 pb-4 no-print">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-white/25 ring-2 ring-white/60 text-white text-sm font-bold flex items-center justify-center shrink-0">
                {ownerInitial}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-medium text-teal-50/90 leading-tight">
                  {getGreeting()}
                </span>
                <span className="block text-[15px] font-bold text-white leading-tight truncate">
                  {route === 'dashboard' ? `Halo, ${ownerDisplay}` : currentGroupAndItem.item}
                </span>
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleNav('notifications')}
                aria-label="Notifikasi"
                className="relative w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <Bell className="w-4 h-4" />
                {alertTotal > 0 && (
                  <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#FF8A71] ring-2 ring-[#22C29D]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Integrated quick-jump pill bar matching search header in reference (dashboard home) */}
          {route === 'dashboard' && (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNav('products')}
                className="flex-1 h-10 px-3.5 rounded-full bg-white/25 backdrop-blur-sm text-left text-xs text-white/95 flex items-center gap-2 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <Package className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="truncate">Cari produk, jasa, atau unit...</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('pos')}
                aria-label="Buka Kasir POS"
                className="w-10 h-10 rounded-full bg-white text-[#1EB894] shadow-sm flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              >
                <ShoppingCart className="w-4 h-4" />
              </button>
            </div>
          )}
        </header>

        {/* Desktop Header (clean white top bar matching attached emerald admin reference) */}
        <header className="hidden lg:flex sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-100 px-6 items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap">{currentGroupAndItem.group}</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#0F2A1F] truncate">{currentGroupAndItem.item}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <DigitalClock />
            <PWAInstallButton />
            <button
              onClick={refreshData}
              disabled={loadingData}
              title="Muat ulang data"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white hover:bg-[#EFF5F1] rounded-full text-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0D9A3D] ${loadingData ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </header>

        {/* Automated PWA Version Check Notification Banner directly below AppShell header */}
        <VersionUpdateBanner state={versionState} />

        <main className="flex-1 px-4 pt-2 pb-6 sm:px-6 lg:p-6 max-w-[1460px] w-full mx-auto">
          <MeltPageTransition routeKey={route}>{children}</MeltPageTransition>
        </main>

        {/* Footer with copyright and clickable app version check button */}
        <footer className="no-print border-t border-slate-200/70 bg-white/60 px-4 sm:px-6 pt-3.5 pb-24 lg:py-3.5">
          <div className="max-w-[1460px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>@2026 Copyright Enter Tec</span>
            <VersionHeaderBadge state={versionState} variant="light" />
          </div>
        </footer>
      </div>

      {/* Mobile Floating Pill Bottom Navigation Bar (fresh mint-teal active pill matching reference) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="lg:hidden fixed bottom-3 left-4 right-4 z-40 h-16 rounded-full mobile-floating-nav px-2.5 flex items-center justify-around no-print"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNav(tab.id)}
              aria-label={tab.label}
              title={tab.label}
              className={`min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center transition-all cursor-pointer ${
                active
                  ? 'w-12 h-12 bg-gradient-to-br from-[#2FD0A7] to-[#1EB894] text-white shadow-[0_8px_18px_-4px_rgba(31,185,150,0.55)]'
                  : 'text-[#8B97A8] hover:text-[#1E2432]'
              }`}
            >
              <Icon className="w-5 h-5" />
            </button>
          );
        })}
      </nav>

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
