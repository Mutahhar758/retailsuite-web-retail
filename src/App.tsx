import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { MainLayout } from './layouts/MainLayout';
import { Login } from './pages/auth/Login';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { Dashboard } from './pages/dashboard/Dashboard';
import { SalesRevenueAnalytics } from './pages/dashboard/SalesRevenueAnalytics';
import { ProfitabilityAnalytics } from './pages/dashboard/ProfitabilityAnalytics';
import { FinancialCashFlowAnalytics } from './pages/dashboard/FinancialCashFlowAnalytics';
import { CustomerRecoveryAnalytics } from './pages/dashboard/CustomerRecoveryAnalytics';
import { InventoryStockAnalytics } from './pages/dashboard/InventoryStockAnalytics';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { PaymentVoucherList } from './pages/daily-entries/PaymentVoucherList';
import { PaymentVoucherForm } from './pages/daily-entries/PaymentVoucherForm';
import { ReceiptVoucherList } from './pages/daily-entries/ReceiptVoucherList';
import { ReceiptVoucherForm } from './pages/daily-entries/ReceiptVoucherForm';
import { JournalVoucherList } from './pages/daily-entries/JournalVoucherList';
import { JournalVoucherForm } from './pages/daily-entries/JournalVoucherForm';
import { PurchaseList } from './pages/daily-entries/PurchaseList';
import { NormalPurchaseForm } from './pages/daily-entries/NormalPurchaseForm';
import { WandaPurchaseForm } from './pages/daily-entries/WandaPurchaseForm';
import { SaleList } from './pages/daily-entries/SaleList';
import { NormalSaleForm } from './pages/daily-entries/NormalSaleForm';
import { WandaSaleForm } from './pages/daily-entries/WandaSaleForm';
import { POSSaleForm } from './pages/daily-entries/POSSaleForm';
import { SaleSupplyList } from './pages/daily-entries/SaleSupplyList';
import { NormalSaleSupplyForm } from './pages/daily-entries/NormalSaleSupplyForm';
import { WandaSaleSupplyForm } from './pages/daily-entries/WandaSaleSupplyForm';
import { NormalSupplyRegister } from './pages/daily-entries/NormalSupplyRegister';
import { WandaSupplyRegister } from './pages/daily-entries/WandaSupplyRegister';
import { SupplyOrderList } from './pages/daily-entries/SupplyOrderList';
import { SupplyOrderForm } from './pages/daily-entries/SupplyOrderForm';
import { SaleReturnList } from './pages/daily-entries/SaleReturnList';
import { NormalSaleReturnForm } from './pages/daily-entries/NormalSaleReturnForm';
import { WandaSaleReturnForm } from './pages/daily-entries/WandaSaleReturnForm';
import { PurchaseReturnList } from './pages/daily-entries/PurchaseReturnList';
import { NormalPurchaseReturnForm } from './pages/daily-entries/NormalPurchaseReturnForm';
import { WandaPurchaseReturnForm } from './pages/daily-entries/WandaPurchaseReturnForm';
import { StockAdjustmentList } from './pages/daily-entries/StockAdjustmentList';
import { NormalStockAdjustmentForm } from './pages/daily-entries/NormalStockAdjustmentForm';
import { WandaStockAdjustmentForm } from './pages/daily-entries/WandaStockAdjustmentForm';
import { BankReconciliation } from './pages/daily-entries/BankReconciliation';
import { KitchenDisplay } from './pages/daily-entries/KitchenDisplay';
import { RecurringVoucherList } from './pages/daily-entries/RecurringVoucherList';
import { ExpenseManagement } from './pages/daily-entries/ExpenseManagement';
import { AccountStatement } from './pages/reports/AccountStatement';
import { AccountStatementWithDue } from './pages/reports/AccountStatementWithDue';
import { TrialBalanceReport } from './pages/reports/TrialBalanceReport';
import { AccountBalanceReport } from './pages/reports/AccountBalanceReport';
import { StockBalance } from './pages/reports/StockBalance';
import { ItemLedger } from './pages/reports/ItemLedger';
import { IncomeSummary } from './pages/reports/IncomeSummary';
import { BalanceSheet } from './pages/reports/BalanceSheet';
import { NormalCustomerBill } from './pages/reports/NormalCustomerBill';
import { WandaCustomerBill } from './pages/reports/WandaCustomerBill';
import { PurchaseSupplyComparisonReport } from './pages/reports/PurchaseSupplyComparisonReport';
import { CustomerBalanceRecoveryReport } from './pages/reports/CustomerBalanceRecoveryReport';
import { ProfitByCustomer } from './pages/reports/ProfitByCustomer';
import { ProfitByItem } from './pages/reports/ProfitByItem';
import { SaleSummary } from './pages/reports/SaleSummary';
import { PurchaseSummary } from './pages/reports/PurchaseSummary';
import { BarcodePrint } from './pages/reports/BarcodePrint';
import { NarrationList } from './pages/setup/NarrationList';
import { ProductSetupPage } from './pages/setup/ProductSetupPage';


import { SettingsPage } from './pages/setup/SettingsPage';
import { CompanyInfoPage } from './pages/setup/CompanyInfoPage';
import { ChartOfAccountList } from './pages/setup/ChartOfAccountList';
import { DetailAccountList } from './pages/setup/DetailAccountList';
import { FixedAssetList } from './pages/setup/FixedAssetList';
import { BankAccountList } from './pages/setup/BankAccountList';

import { InventoryItemForm } from './pages/setup/InventoryItemForm';
import { CustomerSetupPage } from './pages/setup/CustomerSetupPage';

import { CustomerForm } from './pages/setup/CustomerForm';
import { VendorList } from './pages/setup/VendorList';
import { VendorForm } from './pages/setup/VendorForm';
import { HRInfoList } from './pages/setup/HRInfoList';
import { HRInfoForm } from './pages/setup/HRInfoForm';
import { UserList } from './pages/setup/UserList';
import { UserForm } from './pages/setup/UserForm';
import { RoleList } from './pages/setup/RoleList';
import { RoleForm } from './pages/setup/RoleForm';
import { OpeningBalance } from './pages/setup/OpeningBalance';
import { PeriodClosingPage } from './pages/setup/PeriodClosingPage';
import { DiningTableList } from './pages/setup/DiningTableList';

import { RepairJobList } from './pages/devices-repairs/RepairJobList';
import { RepairJobForm } from './pages/devices-repairs/RepairJobForm';
import { ImeiStockList } from './pages/devices-repairs/ImeiStockList';
import { ImeiHistoryView } from './pages/devices-repairs/ImeiHistoryView';
import { Profile } from './pages/auth/Profile';
import { BomList } from './pages/setup/BomList';
import { BomForm } from './pages/setup/BomForm';
import { ManufacturingList } from './pages/daily-entries/ManufacturingList';
import { ManufacturingForm } from './pages/daily-entries/ManufacturingForm';
import { DailyStockClosingList } from './pages/daily-entries/DailyStockClosingList';
import { DailyStockClosingForm } from './pages/daily-entries/DailyStockClosingForm';
import { ManufacturingReport } from './pages/reports/ManufacturingReport';
import { PayrollRunList } from './pages/payroll/PayrollRunList';
import { PayrollRunWorkspace } from './pages/payroll/PayrollRunWorkspace';
import { EmployeeLoanList } from './pages/payroll/EmployeeLoanList';
import { SalaryStructureList } from './pages/payroll/SalaryStructureList';
import { PayrollComponentList } from './pages/payroll/PayrollComponentList';
import { SaleOrderList } from './pages/orders/SaleOrderList';
import { SaleOrderForm } from './pages/orders/SaleOrderForm';
import { PurchaseOrderList } from './pages/orders/PurchaseOrderList';
import { PurchaseOrderForm } from './pages/orders/PurchaseOrderForm';
import { JobOrderList } from './pages/orders/JobOrderList';
import { JobOrderForm } from './pages/orders/JobOrderForm';
import { JobOrderDetail } from './pages/orders/JobOrderDetail';
import { useAppStore } from './stores/useAppStore';
import { useAuthStore } from './stores/useAuthStore';
import { useOfflineStore } from './stores/useOfflineStore';
import { lightTheme, darkTheme } from './theme/themeConfig';
import { getOrCreateDeviceId } from './services/offlineDb';
import { offlineCacheService } from './services/offlineCacheService';
import { offlineSyncService } from './services/offlineSyncService';
import { saleService } from './services/saleService';
import { AppUpdateNotifier } from './components/AppUpdateNotifier';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  const { theme, currentTenantIdentifier, licenses } = useAppStore();
  const { accessToken } = useAuthStore();
  const { setDeviceId, setPendingCount } = useOfflineStore();

  const currentOrg = licenses.find(l => l.tenantIdentifier === currentTenantIdentifier);
  const IsWandaFeature = currentOrg?.hasVariablePackFeature ?? false;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Reactive pending count update on tenant change
  useEffect(() => {
    saleService.getOfflinePendingCount(currentTenantIdentifier).then(n => setPendingCount(n));
    if (navigator.onLine && accessToken && currentTenantIdentifier) {
      saleService.registerTerminal(currentTenantIdentifier).then(id => setDeviceId(id)).catch(console.error);
    } else {
      getOrCreateDeviceId(currentTenantIdentifier).then(id => setDeviceId(id));
    }
  }, [currentTenantIdentifier, accessToken, setPendingCount, setDeviceId]);

  // Offline system bootstrap (runs once on app load)
  useEffect(() => {
    // 1. Establish device identity
    getOrCreateDeviceId().then(id => setDeviceId(id));

    // 2. Warm reference data cache if we're online
    if (navigator.onLine) {
      offlineCacheService.warmCache().catch(console.error);
    }

    // 3. Register the 'online' event listener for auto-sync
    offlineSyncService.startListening();

    return () => {
      offlineSyncService.stopListening();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ConfigProvider theme={theme === 'light' ? lightTheme : darkTheme}>
      <AppUpdateNotifier />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          
          <Route path="/" element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }>
            <Route index element={<Dashboard />} />
            <Route path="analytics/sales-revenue" element={<SalesRevenueAnalytics />} />
            <Route path="analytics/profitability" element={<ProfitabilityAnalytics />} />
            <Route path="analytics/cash-finance" element={<FinancialCashFlowAnalytics />} />
            <Route path="analytics/customers-receivables" element={<CustomerRecoveryAnalytics />} />
            <Route path="analytics/inventory-stock" element={<InventoryStockAnalytics />} />
            
            {/* Daily Entries */}
            <Route path="daily-entries/expenses" element={<ExpenseManagement />} />
            <Route path="daily-entries/payment-voucher" element={<PaymentVoucherList />} />
            <Route path="daily-entries/payment-voucher/new" element={<PaymentVoucherForm />} />
            <Route path="daily-entries/payment-voucher/:voucherNo" element={<PaymentVoucherForm />} />
            
            <Route path="daily-entries/receipt-voucher" element={<ReceiptVoucherList />} />
            <Route path="daily-entries/receipt-voucher/new" element={<ReceiptVoucherForm />} />
            <Route path="daily-entries/receipt-voucher/:voucherNo" element={<ReceiptVoucherForm />} />
            
            <Route path="daily-entries/journal-voucher" element={<JournalVoucherList />} />
            <Route path="daily-entries/journal-voucher/new" element={<JournalVoucherForm />} />
            <Route path="daily-entries/journal-voucher/:voucherNo" element={<JournalVoucherForm />} />
            
            <Route path="daily-entries/purchase" element={<PurchaseList />} />
            <Route path="daily-entries/purchase/new" element={IsWandaFeature ? <WandaPurchaseForm /> : <NormalPurchaseForm />} />
            <Route path="daily-entries/purchase/:voucherNo" element={IsWandaFeature ? <WandaPurchaseForm /> : <NormalPurchaseForm />} />
            
            <Route path="daily-entries/sale" element={<SaleList />} />
            <Route path="daily-entries/sale/new" element={IsWandaFeature ? <WandaSaleForm /> : <NormalSaleForm />} />
            <Route path="daily-entries/sale/:voucherNo" element={IsWandaFeature ? <WandaSaleForm /> : <NormalSaleForm />} />
            <Route path="daily-entries/pos-sale" element={<POSSaleForm />} />

             <Route path="daily-entries/sale-supply" element={<SaleSupplyList />} />
             <Route path="daily-entries/sale-supply/new" element={IsWandaFeature ? <WandaSaleSupplyForm /> : <NormalSaleSupplyForm />} />
             <Route path="daily-entries/sale-supply/:voucherNo" element={IsWandaFeature ? <WandaSaleSupplyForm /> : <NormalSaleSupplyForm />} />
             <Route path="daily-entries/customer-supply" element={IsWandaFeature ? <WandaSupplyRegister /> : <NormalSupplyRegister />} />

            <Route path="daily-entries/sale-return" element={<SaleReturnList />} />
            <Route path="daily-entries/sale-return/new" element={IsWandaFeature ? <WandaSaleReturnForm /> : <NormalSaleReturnForm />} />
            <Route path="daily-entries/sale-return/:voucherNo" element={IsWandaFeature ? <WandaSaleReturnForm /> : <NormalSaleReturnForm />} />

            <Route path="daily-entries/purchase-return" element={<PurchaseReturnList />} />
            <Route path="daily-entries/purchase-return/new" element={IsWandaFeature ? <WandaPurchaseReturnForm /> : <NormalPurchaseReturnForm />} />
            <Route path="daily-entries/purchase-return/:voucherNo" element={IsWandaFeature ? <WandaPurchaseReturnForm /> : <NormalPurchaseReturnForm />} />

            <Route path="daily-entries/stock-adjustment" element={<StockAdjustmentList />} />
            <Route path="daily-entries/stock-adjustment/new" element={IsWandaFeature ? <WandaStockAdjustmentForm /> : <NormalStockAdjustmentForm />} />
            <Route path="daily-entries/stock-adjustment/:voucherNo" element={IsWandaFeature ? <WandaStockAdjustmentForm /> : <NormalStockAdjustmentForm />} />
            
            <Route path="daily-entries/bank-reconciliation" element={<BankReconciliation />} />
            <Route path="daily-entries/kitchen-display" element={<KitchenDisplay />} />
            <Route path="daily-entries/recurring-vouchers" element={<RecurringVoucherList />} />
            <Route path="daily-entries/manufacturing" element={<ManufacturingList />} />
            <Route path="daily-entries/manufacturing/new" element={<ManufacturingForm />} />
            <Route path="daily-entries/manufacturing/:voucherNo" element={<ManufacturingForm />} />
            <Route path="daily-entries/daily-stock-closing" element={<DailyStockClosingList />} />
            <Route path="daily-entries/daily-stock-closing/new" element={<DailyStockClosingForm />} />
            <Route path="daily-entries/daily-stock-closing/:closingDate" element={<DailyStockClosingForm />} />
            <Route path="daily-entries/payroll" element={<Navigate to="/payroll/runs" replace />} />

            {/* Enterprise Payroll */}
            <Route path="payroll/runs" element={<PayrollRunList />} />
            <Route path="payroll/runs/:id" element={<PayrollRunWorkspace />} />
            <Route path="payroll/loans" element={<EmployeeLoanList />} />
            <Route path="payroll/structures" element={<SalaryStructureList />} />
            <Route path="payroll/components" element={<PayrollComponentList />} />

            {/* Orders & Job Tracking */}
            <Route path="orders/sale-orders" element={<SaleOrderList />} />
            <Route path="orders/sale-orders/new" element={<SaleOrderForm />} />
            <Route path="orders/sale-orders/:voucherNo" element={<SaleOrderForm />} />
            <Route path="orders/purchase-orders" element={<PurchaseOrderList />} />
            <Route path="orders/purchase-orders/new" element={<PurchaseOrderForm />} />
            <Route path="orders/purchase-orders/:voucherNo" element={<PurchaseOrderForm />} />
            <Route path="orders/job-orders" element={<JobOrderList />} />
            <Route path="orders/job-orders/new" element={<JobOrderForm />} />
            <Route path="orders/job-orders/:voucherNo" element={<JobOrderDetail />} />
            <Route path="orders/job-orders/:voucherNo/edit" element={<JobOrderForm />} />
            
            {/* Reports */}
            <Route path="reports/account-statement" element={<AccountStatement />} />
            <Route path="reports/account-statement-with-due" element={<AccountStatementWithDue />} />
            <Route path="reports/account-balance" element={<AccountBalanceReport />} />
            <Route path="reports/trial-balance" element={<TrialBalanceReport />} />
            <Route path="reports/stock-balance" element={<StockBalance />} />
            <Route path="reports/item-ledger" element={<ItemLedger />} />
            <Route path="reports/income-summary" element={<IncomeSummary />} />
            <Route path="reports/balance-sheet" element={<BalanceSheet />} />
            <Route path="reports/customer-bill" element={IsWandaFeature ? <WandaCustomerBill /> : <NormalCustomerBill />} />
            <Route path="reports/purchase-supply-comparison" element={<PurchaseSupplyComparisonReport />} />
            <Route path="reports/milk-comparison" element={<PurchaseSupplyComparisonReport />} />
            <Route path="reports/customer-balance-recovery" element={<CustomerBalanceRecoveryReport />} />
            <Route path="reports/profit-by-customer" element={<ProfitByCustomer />} />
            <Route path="reports/profit-by-item" element={<ProfitByItem />} />
            <Route path="reports/sale-summary" element={<SaleSummary />} />
            <Route path="reports/purchase-summary" element={<PurchaseSummary />} />
            <Route path="reports/barcode-print" element={<BarcodePrint />} />
            <Route path="reports/manufacturing" element={<ManufacturingReport />} />
            <Route path="profile" element={<Profile />} />
            
            {/* Setup */}
            <Route path="setup/bom" element={<BomList />} />
            <Route path="setup/bom/new" element={<BomForm />} />
            <Route path="setup/bom/:id" element={<BomForm />} />
            <Route path="setup/brands" element={<Navigate to="/setup/item-details?tab=brands" replace />} />
            <Route path="setup/narrations" element={<NarrationList />} />
            <Route path="setup/units" element={<Navigate to="/setup/item-details?tab=units" replace />} />
            <Route path="setup/item-categories" element={<Navigate to="/setup/item-details?tab=categories" replace />} />
            <Route path="setup/chart-of-accounts" element={<ChartOfAccountList />} />
            <Route path="setup/detail-accounts" element={<DetailAccountList />} />
            <Route path="setup/fixed-assets" element={<FixedAssetList />} />
            <Route path="setup/bank-accounts" element={<BankAccountList />} />
            <Route path="setup/item-details" element={<ProductSetupPage />} />
            <Route path="setup/item-details/new" element={<InventoryItemForm />} />
            <Route path="setup/item-details/:id" element={<InventoryItemForm />} />
            
            <Route path="setup/customers" element={<CustomerSetupPage />} />
            <Route path="setup/customer-categories" element={<Navigate to="/setup/customers?tab=categories" replace />} />
            <Route path="setup/customers/new" element={<CustomerForm />} />
            <Route path="setup/customers/:account" element={<CustomerForm />} />
            
            <Route path="setup/vendors" element={<VendorList />} />
            <Route path="setup/vendors/new" element={<VendorForm />} />
            <Route path="setup/vendors/:account" element={<VendorForm />} />
            
            <Route path="setup/hr-info" element={<HRInfoList />} />
            <Route path="setup/hr-info/new" element={<HRInfoForm />} />
            <Route path="setup/hr-info/:id" element={<HRInfoForm />} />
            
            <Route path="setup/users" element={<UserList />} />
            <Route path="setup/users/new" element={<UserForm />} />
            <Route path="setup/users/:id" element={<UserForm />} />
            
            <Route path="setup/roles" element={<RoleList />} />
            <Route path="setup/roles/new" element={<RoleForm />} />
            <Route path="setup/roles/:id" element={<RoleForm />} />
            
            <Route path="setup/supply-order" element={<SupplyOrderList />} />
            <Route path="setup/supply-order/new" element={<SupplyOrderForm />} />
            <Route path="setup/supply-order/:id" element={<SupplyOrderForm />} />
            <Route path="setup/company-info" element={<CompanyInfoPage />} />
            <Route path="setup/settings" element={<SettingsPage />} />
            <Route path="setup/printer-settings" element={<Navigate to="/setup/settings?tab=printer-settings" replace />} />
            <Route path="setup/opening-balance" element={<OpeningBalance />} />
            <Route path="setup/period-closing" element={<PeriodClosingPage />} />
            <Route path="setup/dining-tables" element={<DiningTableList />} />
            
            {/* Devices & Repairs */}
            <Route path="devices-repairs/repair-jobs" element={<RepairJobList />} />
            <Route path="devices-repairs/repair-jobs/new" element={<RepairJobForm />} />
            <Route path="devices-repairs/repair-jobs/:jobNo" element={<RepairJobForm />} />
            <Route path="devices-repairs/imei-stock" element={<ImeiStockList />} />
            <Route path="devices-repairs/imei-history" element={<ImeiHistoryView />} />
            
            {/* Other routes */}
            <Route path="setup/*" element={<PlaceholderPage />} />
            <Route path="daily-entries/*" element={<PlaceholderPage />} />
            <Route path="reports/*" element={<PlaceholderPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
