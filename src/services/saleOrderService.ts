import api from './api';

export type OrderStatus =
  | 'Draft'
  | 'Approved'
  | 'PartiallyFulfilled'
  | 'Completed'
  | 'Closed'
  | 'Cancelled'
  | 0 | 1 | 2 | 3 | 4 | 5
  | string;

export const OrderStatusConfig: Record<string | number, { label: string; color: string }> = {
  Draft: { label: 'Draft', color: 'default' },
  Approved: { label: 'Approved', color: 'blue' },
  PartiallyFulfilled: { label: 'Partially Fulfilled', color: 'orange' },
  Completed: { label: 'Completed', color: 'green' },
  Closed: { label: 'Closed', color: 'purple' },
  Cancelled: { label: 'Cancelled', color: 'red' },
  0: { label: 'Draft', color: 'default' },
  1: { label: 'Approved', color: 'blue' },
  2: { label: 'Partially Fulfilled', color: 'orange' },
  3: { label: 'Completed', color: 'green' },
  4: { label: 'Closed', color: 'purple' },
  5: { label: 'Cancelled', color: 'red' },
};

export const normalizeOrderStatus = (status?: OrderStatus): string => {
  const map: Record<string, string> = {
    '0': 'Draft',
    '1': 'Approved',
    '2': 'PartiallyFulfilled',
    '3': 'Completed',
    '4': 'Closed',
    '5': 'Cancelled',
  };
  if (status === undefined || status === null) return 'Draft';
  const s = String(status);
  return map[s] || s;
};

export const getOrderStatusMeta = (status?: OrderStatus) => {
  const normalized = normalizeOrderStatus(status);
  return OrderStatusConfig[normalized] || { label: normalized, color: 'default' };
};

export interface LinkedVoucherSummary {
  vType: string;
  vNo: string;
  date: string;
  accountTitle?: string;
  amount: number;
  status?: string;
}

export interface SaleOrderListItem {
  id: number;
  date: string;
  voucherNo: string;
  accountId?: string;
  accountTitle?: string;
  expectedDeliveryDate?: string;
  referenceNo?: string;
  amount: number;
  discount: number;
  netAmount: number;
  advanceAmount: number;
  advanceVoucherNo?: string;
  status: OrderStatus;
  totalQty: number;
  fulfilledQty: number;
  fulfillmentPercent: number;
  linkedJobOrderVNo?: string;
  approvedBy?: string;
  approvedOn?: string;
  createdBy?: string;
  createdOn: string;
}

export interface SaleOrderLine {
  id?: number;
  seq: number;
  itemId: string;
  itemName?: string;
  itemCode?: string;
  unitId?: string;
  unitTitle?: string;
  qtyInPack?: number;
  packing?: number;
  qty: number;
  fulfilledQty: number;
  remainingQty: number;
  grossRate: number;
  discount: number;
  carriage: number;
  amount: number;
  secUnitId?: string;
  secQty?: number;
  secRate?: number;
  remarks?: string;
}

export interface SaleOrderDetail extends SaleOrderListItem {
  descr?: string;
  narrationId?: string;
  narrationTitle?: string;
  remarks?: string;
  lines: SaleOrderLine[];
  linkedSales: LinkedVoucherSummary[];
}

export interface SaleOrderCreateOrUpdateRequest {
  date: string;
  accountId: string;
  expectedDeliveryDate?: string;
  referenceNo?: string;
  descr?: string;
  narrationId?: string;
  discount: number;
  remarks?: string;
  lines: {
    seq: number;
    itemId: string;
    unitId?: string;
    qtyInPack?: number;
    packing?: number;
    qty: number;
    grossRate: number;
    discount: number;
    carriage: number;
    remarks?: string;
  }[];
}

export interface ConvertSaleOrderToSaleRequest {
  date: string;
  description?: string;
  narration?: string;
  cashReceipt: number;
  cashBack: number;
  jobOrderVNo?: string;
  lines: {
    seq: number;
    itemId: string;
    qty: number;
    rate?: number;
    discount?: number;
    carriage?: number;
  }[];
}

export interface RecordOrderAdvanceRequest {
  date: string;
  cashBankAccount: string;
  amount: number;
  remarks?: string;
  checkNum?: string;
  checkDate?: string;
}

export interface SaleOrderFilter {
  fromDate?: string;
  toDate?: string;
  accountId?: string;
  voucherNo?: string;
  status?: string;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}

export const saleOrderService = {
  async getPagedList(filter?: SaleOrderFilter) {
    const response = await api.get('/api/saleorders/paged', { params: filter });
    const body = response.data.body;
    return {
      data: (body?.data ?? []) as SaleOrderListItem[],
      totalCount: (body?.metadata?.totalCount ?? 0) as number,
      currentPage: (body?.metadata?.currentPage ?? 1) as number,
      pageSize: (body?.metadata?.pageSize ?? filter?.pageSize ?? 20) as number,
    };
  },

  async getDetail(voucherNo: string) {
    const response = await api.get(`/api/saleorders/${voucherNo}`);
    return (response.data.body || response.data) as SaleOrderDetail;
  },

  async create(request: SaleOrderCreateOrUpdateRequest) {
    const response = await api.post('/api/saleorders', request);
    return (response.data.body || response.data) as string;
  },

  async update(voucherNo: string, request: SaleOrderCreateOrUpdateRequest) {
    const response = await api.put(`/api/saleorders/${voucherNo}`, request);
    return response.data.body || response.data;
  },

  async delete(voucherNo: string) {
    const response = await api.delete(`/api/saleorders/${voucherNo}`);
    return response.data.body || response.data;
  },

  async approve(voucherNo: string) {
    const response = await api.post(`/api/saleorders/${voucherNo}/approve`);
    return response.data.body || response.data;
  },

  async cancel(voucherNo: string, reason?: string) {
    const response = await api.post(`/api/saleorders/${voucherNo}/cancel`, null, { params: { reason } });
    return response.data.body || response.data;
  },

  async close(voucherNo: string, reason?: string) {
    const response = await api.post(`/api/saleorders/${voucherNo}/close`, null, { params: { reason } });
    return response.data.body || response.data;
  },

  async convertToSale(voucherNo: string, request: ConvertSaleOrderToSaleRequest) {
    const response = await api.post(`/api/saleorders/${voucherNo}/convert-to-sale`, request);
    return (response.data.body || response.data) as string;
  },

  async recordAdvance(voucherNo: string, request: RecordOrderAdvanceRequest) {
    const response = await api.post(`/api/saleorders/${voucherNo}/advance`, request);
    return (response.data.body || response.data) as string;
  },
};
