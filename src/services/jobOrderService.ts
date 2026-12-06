import api from './api';
import type { LinkedVoucherSummary } from './saleOrderService';

export type JobOrderStatus =
  | 'Draft'
  | 'Approved'
  | 'InProgress'
  | 'OnHold'
  | 'Completed'
  | 'Closed'
  | 'Cancelled'
  | 0 | 1 | 2 | 3 | 4 | 5 | 6
  | string;

export type JobOrderPriority = 'Low' | 'Normal' | 'High' | 'Urgent' | 0 | 1 | 2 | 3 | string;

export const normalizeJobStatus = (status?: JobOrderStatus): string => {
  const map: Record<string, string> = {
    '0': 'Draft',
    '1': 'Approved',
    '2': 'InProgress',
    '3': 'OnHold',
    '4': 'Completed',
    '5': 'Closed',
    '6': 'Cancelled',
  };
  if (status === undefined || status === null) return 'Draft';
  return map[String(status)] || String(status);
};

export const getJobStatusMeta = (status?: JobOrderStatus) => {
  const s = normalizeJobStatus(status);
  const cfg: Record<string, { label: string; color: string }> = {
    Draft: { label: 'Draft', color: 'default' },
    Approved: { label: 'Approved', color: 'blue' },
    InProgress: { label: 'In Progress', color: 'processing' },
    OnHold: { label: 'On Hold', color: 'warning' },
    Completed: { label: 'Completed', color: 'success' },
    Closed: { label: 'Closed', color: 'purple' },
    Cancelled: { label: 'Cancelled', color: 'error' },
  };
  return cfg[s] || { label: s, color: 'default' };
};

export const getJobPriorityMeta = (priority?: JobOrderPriority) => {
  const map: Record<string, string> = { '0': 'Low', '1': 'Normal', '2': 'High', '3': 'Urgent' };
  const p = priority !== undefined && priority !== null ? (map[String(priority)] || String(priority)) : 'Normal';
  const cfg: Record<string, { label: string; color: string }> = {
    Low: { label: 'Low', color: 'default' },
    Normal: { label: 'Normal', color: 'blue' },
    High: { label: 'High', color: 'orange' },
    Urgent: { label: 'Urgent', color: 'red' },
  };
  return cfg[p] || { label: p, color: 'blue' };
};

export interface JobOrderListItem {
  id: number;
  date: string;
  voucherNo: string;
  title: string;
  customerAccountId?: string;
  customerName?: string;
  saleOrderVNo?: string;
  assignedToHrId?: string;
  assignedToName?: string;
  priority: JobOrderPriority;
  startDate?: string;
  targetDeliveryDate?: string;
  actualDeliveryDate?: string;
  status: JobOrderStatus;
  currentStage: string;
  progressPercent: number;
  totalOrderedQty: number;
  totalProcuredQty: number;
  totalReceivedQty: number;
  totalDeliveredQty: number;
  estimatedRevenue: number;
  estimatedCost: number;
  totalExpenses: number;
  approvedBy?: string;
  approvedOn?: string;
  createdBy?: string;
  createdOn: string;
}

export interface JobOrderItem {
  id: number;
  seq: number;
  itemId: string;
  itemName?: string;
  itemCode?: string;
  unitId?: string;
  unitTitle?: string;
  orderedQty: number;
  procuredQty: number;
  receivedQty: number;
  deliveredQty: number;
  pendingDeliveryQty: number;
  pendingProcurementQty: number;
  saleRate: number;
  estimatedCostRate: number;
  remarks?: string;
}

export interface JobOrderProgressLog {
  id: number;
  logDate: string;
  stage: string;
  progressPercent: number;
  eventType: string;
  linkedVType?: string;
  linkedVNo?: string;
  remarks?: string;
  loggedBy: string;
}

export interface JobOrderExpense {
  id: number;
  seq: number;
  title: string;
  expenseAccountId?: string;
  expenseAccountTitle?: string;
  amount: number;
  voucherNo?: string;
  remarks?: string;
}

export interface JobOrderDetail extends JobOrderListItem {
  remarks?: string;
  items: JobOrderItem[];
  progressLogs: JobOrderProgressLog[];
  expenses: JobOrderExpense[];
  linkedPurchaseOrders: LinkedVoucherSummary[];
  linkedPurchases: LinkedVoucherSummary[];
  linkedSales: LinkedVoucherSummary[];
}

export interface JobOrderCreateOrUpdateRequest {
  date: string;
  title: string;
  customerAccountId?: string;
  saleOrderVNo?: string;
  assignedToHrId?: string;
  priority: JobOrderPriority;
  startDate?: string;
  targetDeliveryDate?: string;
  currentStage?: string;
  remarks?: string;
  items: {
    seq: number;
    itemId: string;
    unitId?: string;
    orderedQty: number;
    saleRate: number;
    estimatedCostRate: number;
    remarks?: string;
  }[];
  expenses: {
    seq: number;
    title: string;
    expenseAccountId?: string;
    amount: number;
    voucherNo?: string;
    remarks?: string;
  }[];
}

export interface JobOrderStageUpdateRequest {
  stage: string;
  progressPercent?: number;
  status?: JobOrderStatus;
  remarks?: string;
}

export interface CreatePoFromJobOrderRequest {
  date: string;
  vendorAccountId: string;
  expectedDate?: string;
  referenceNo?: string;
  remarks?: string;
  autoApprove: boolean;
  lines: {
    itemId: string;
    unitId?: string;
    qty: number;
    rate: number;
    remarks?: string;
  }[];
}

export interface ConvertJobOrderToSaleRequest {
  date: string;
  customerAccountId?: string;
  description?: string;
  narration?: string;
  cashReceipt: number;
  cashBack: number;
  lines: {
    seq: number;
    itemId: string;
    qty: number;
    rate?: number;
    discount?: number;
    carriage?: number;
  }[];
}

export interface JobOrderFilter {
  fromDate?: string;
  toDate?: string;
  customerAccountId?: string;
  assignedToHrId?: string;
  saleOrderVNo?: string;
  currentStage?: string;
  status?: string;
  priority?: string;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}

export const jobOrderService = {
  async getPagedList(filter?: JobOrderFilter) {
    const response = await api.get('/api/joborders/paged', { params: filter });
    const body = response.data.body;
    return {
      data: (body?.data ?? []) as JobOrderListItem[],
      totalCount: (body?.metadata?.totalCount ?? 0) as number,
      currentPage: (body?.metadata?.currentPage ?? 1) as number,
      pageSize: (body?.metadata?.pageSize ?? filter?.pageSize ?? 20) as number,
    };
  },

  async getDetail(voucherNo: string) {
    const response = await api.get(`/api/joborders/${voucherNo}`);
    return (response.data.body || response.data) as JobOrderDetail;
  },

  async create(request: JobOrderCreateOrUpdateRequest) {
    const response = await api.post('/api/joborders', request);
    return (response.data.body || response.data) as string;
  },

  async createFromSaleOrder(saleOrderVNo: string, request?: {
    title?: string;
    assignedToHrId?: string;
    priority?: JobOrderPriority;
    startDate?: string;
    targetDeliveryDate?: string;
    remarks?: string;
  }) {
    const response = await api.post(`/api/joborders/from-sale-order/${saleOrderVNo}`, request || {});
    return (response.data.body || response.data) as string;
  },

  async createFromPurchaseOrder(purchaseOrderVNo: string, request?: {
    title?: string;
    customerAccountId?: string;
    assignedToHrId?: string;
    priority?: JobOrderPriority;
    startDate?: string;
    targetDeliveryDate?: string;
    remarks?: string;
  }) {
    const response = await api.post(`/api/joborders/from-purchase-order/${purchaseOrderVNo}`, request || {});
    return (response.data.body || response.data) as string;
  },

  async update(voucherNo: string, request: JobOrderCreateOrUpdateRequest) {
    const response = await api.put(`/api/joborders/${voucherNo}`, request);
    return response.data.body || response.data;
  },

  async delete(voucherNo: string) {
    const response = await api.delete(`/api/joborders/${voucherNo}`);
    return response.data.body || response.data;
  },

  async approve(voucherNo: string) {
    const response = await api.post(`/api/joborders/${voucherNo}/approve`);
    return response.data.body || response.data;
  },

  async updateStage(voucherNo: string, request: JobOrderStageUpdateRequest) {
    const response = await api.patch(`/api/joborders/${voucherNo}/stage`, request);
    return response.data.body || response.data;
  },

  async createPurchaseOrder(voucherNo: string, request: CreatePoFromJobOrderRequest) {
    const response = await api.post(`/api/joborders/${voucherNo}/create-purchase-order`, request);
    return (response.data.body || response.data) as string;
  },

  async convertToSale(voucherNo: string, request: ConvertJobOrderToSaleRequest) {
    const response = await api.post(`/api/joborders/${voucherNo}/convert-to-sale`, request);
    return (response.data.body || response.data) as string;
  },
};
