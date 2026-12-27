import React from 'react';
import { AppInstallPrompt } from './components/AppInstallPrompt.tsx';
import { AppShell } from './components/AppShell.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { EmailVerificationScreen, LoginScreen } from './components/LoginScreen.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import {
  BalanceSheetView,
  IncomeStatementView,
  JournalView,
  LedgerView,
  TrialBalanceView,
} from './pages/AccountingPages.tsx';
import {
  BusinessHealthView,
  MarginBepView,
  ProfitCenterView,
  ReportsView,
} from './pages/AnalyticsReportsPages.tsx';
import { DashboardView } from './pages/DashboardView.tsx';
import {
  CashAccountsView,
  DepositsView,
  FinanceTxView,
  ReceivablesView,
} from './pages/FinancePages.tsx';
import { NotificationsView, TargetsView } from './pages/GeneralPages.tsx';
import { AboutView, GuideView } from './pages/InfoPages.tsx';
import { AssetsView, InventoryView } from './pages/InventoryAssetsPages.tsx';
import {
  BusinessUnitsView,
  PartnersCategoriesView,
  PriceCalculatorView,
  ProductsServicesView,
} from './pages/MasterPages.tsx';
import {
  EnterCashView,
  EnterCostumeView,
  EnterServiceView,
} from './pages/OperationsPages.tsx';
import { POSView } from './pages/POSView.tsx';
import {
  AuditAndCloseView,
  BackupView,
  PrinterSettingsView,
  SettingsView,
} from './pages/SettingsPages.tsx';

function WorkspaceRouter() {
  const { authReady, user, loadingData, dataError, data, route, refreshData } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Memuat MPOS Kasir...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (!user.emailVerified) {
    return <EmailVerificationScreen />;
  }

  if (dataError && !data) {
    return (
      <AppShell>
        <div className="bg-white border border-red-200 rounded-xl p-6 max-w-lg mx-auto mt-12">
          <h2 className="text-base font-semibold text-red-800">Gagal Memuat Data</h2>
          <p className="mt-2 text-sm text-slate-600">{dataError}</p>
          <button
            onClick={refreshData}
            className="mt-4 px-4 py-2 text-xs font-medium bg-[#142B46] text-white rounded-lg cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      </AppShell>
    );
  }

  if (!data && loadingData) {
    return (
      <AppShell>
        <div className="space-y-4">
          <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardView />;
      case 'notifications':
        return <NotificationsView />;
      case 'targets':
        return <TargetsView />;
      case 'units':
        return <BusinessUnitsView />;
      case 'products':
        return <ProductsServicesView />;
      case 'master_partners':
        return <PartnersCategoriesView />;
      case 'price_calc':
        return <PriceCalculatorView />;
      case 'pos':
        return <POSView />;
      case 'cash':
        return <EnterCashView />;
      case 'legal':
        return <EnterServiceView unitCode="LEGAL" />;
      case 'costume':
        return <EnterCostumeView />;
      case 'digital':
        return <EnterServiceView unitCode="DIGITAL" />;
      case 'inventory':
        return <InventoryView />;
      case 'assets':
        return <AssetsView />;
      case 'cash_accounts':
        return <CashAccountsView />;
      case 'finance_tx':
        return <FinanceTxView />;
      case 'receivables':
        return <ReceivablesView />;
      case 'deposits':
        return <DepositsView />;
      case 'journal':
        return <JournalView />;
      case 'ledger':
        return <LedgerView />;
      case 'trial_balance':
        return <TrialBalanceView />;
      case 'income_statement':
        return <IncomeStatementView />;
      case 'balance_sheet':
        return <BalanceSheetView />;
      case 'profit_center':
        return <ProfitCenterView />;
      case 'health':
        return <BusinessHealthView />;
      case 'margin_bep':
        return <MarginBepView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      case 'printer':
        return <PrinterSettingsView />;
      case 'backup':
        return <BackupView />;
      case 'audit':
        return <AuditAndCloseView />;
      case 'guide':
        return <GuideView />;
      case 'about':
        return <AboutView />;
      default:
        return <DashboardView />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WorkspaceRouter />
        <AppInstallPrompt />
      </AppProvider>
    </ErrorBoundary>
  );
}
