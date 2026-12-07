import api from './api';

export type TrendGranularity = 'daily' | 'monthly';

export interface DashboardDateRange {
  fromDate?: string;
  toDate?: string;
}

export interface SalesTrendDto {
  month: string;
  sales: number;
}

export interface CashFlowTrendDto {
  month: string;
  cashIn: number;
  cashOut: number;
}

export interface ExpenseCategoryDto {
  category: string;
  value: number;
}

export interface RecentExpenseDto {
  id: string;
  category: string;
  date: string;
  amount: number;
}

export interface StockStatusDto {
  code?: string;
  name: string;
  qty: number;
  value: number;
  status: string;
  lowStockQty?: number;
  lowStockAlert?: boolean;
}

export interface RecentPaymentDto {
  id: string;
  date: string;
  party: string;
  type: string;
  amount: number;
  status: string;
}

export interface DashboardStatsDto {
  totalSalesMTD: number;
  cashInMTD: number;
  cashOutMTD: number;
  totalStockValue: number;
}

export const dashboardService = {
  async getStats(range?: DashboardDateRange) {
    const response = await api.get('/api/dashboards/stats', { params: range });
    return response.data.body as DashboardStatsDto;
  },

  async getSalesTrend(range?: DashboardDateRange, granularity: TrendGranularity = 'monthly') {
    const response = await api.get('/api/dashboards/sales-trend', {
      params: { ...range, granularity },
    });
    return response.data.body as SalesTrendDto[];
  },

  async getCashFlowTrend(range?: DashboardDateRange, granularity: TrendGranularity = 'monthly') {
    const response = await api.get('/api/dashboards/cash-flow-trend', {
      params: { ...range, granularity },
    });
    return response.data.body as CashFlowTrendDto[];
  },

  async getExpensesByCategory(range?: DashboardDateRange) {
    const response = await api.get('/api/dashboards/expenses-by-category', { params: range });
    return response.data.body as ExpenseCategoryDto[];
  },

  async getRecentExpenses(range?: DashboardDateRange) {
    const response = await api.get('/api/dashboards/recent-expenses', { params: range });
    return response.data.body as RecentExpenseDto[];
  },

  async getStockStatus(toDate?: string) {
    const response = await api.get('/api/dashboards/stock-status', {
      params: toDate ? { toDate } : undefined,
    });
    return response.data.body as StockStatusDto[];
  },

  async getRecentPayments(range?: DashboardDateRange) {
    const response = await api.get('/api/dashboards/recent-payments', { params: range });
    return response.data.body as RecentPaymentDto[];
  },
};
