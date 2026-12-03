import api from './api';
import type { LinkedVoucherSummary, OrderStatus, RecordOrderAdvanceRequest } from './saleOrderService';

export interface PurchaseOrderListItem {
  id: number;
  date: string;
  voucherNo: string;
  accountId?: string;
  accountTitle?: string;
  expectedDate?: string;
  referenceNo?: string;
  jobOrderVNo?: string;
  amount: number;
  discount: number;
  netAmount: number;
  advanceAmount: number;
  advanceVoucherNo?: string;
  status: OrderStatus;
  totalQty: number;
  receivedQty: number;
  fulfillmentPercent: number;
  approvedBy?: string;
  approvedOn?: string;
  createdBy?: string;
  createdOn: string;
}

export interface PurchaseOrderLine {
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
  receivedQty: number;
  remainingQty: number;
  rate: number;
  addLess: number;
  amount: number;
  remarks?: string;
}

export interface PurchaseOrderDetail extends PurchaseOrderListItem {
  descr?: string;
  narrationId?: string;
  narrationTitle?: string;
  remarks?: string;
  lines: PurchaseOrderLine[];
  linkedPurchases: LinkedVoucherSummary[];
}

export interface PurchaseOrderCreateOrUpdateRequest {
  date: string;
  accountId: string;
  expectedDate?: string;
  referenceNo?: string;
  jobOrderVNo?: string;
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
    rate: number;
    addLess: number;
    remarks?: string;
  }[];
}

export interface ConvertPurchaseOrderToPurchaseRequest {
  date: string;
  description?: string;
  narration?: string;
  cashPaid: number;
  cashBack: number;
  lines: {
    seq: number;
    itemId: string;
    qty: number;
    rate?: number;
    addLess?: number;
  }[];
}

export interface PurchaseOrderFilter {
  fromDate?: string;
  toDate?: string;
  accountId?: string;
  voucherNo?: string;
  jobOrderVNo?: string;
  status?: string;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}

export const purchaseOrderService = {
  async getPagedList(filter?: PurchaseOrderFilter) {
    const response = await api.get('/api/purchaseorders/paged', { params: filter });
    const body = response.data.body;
    return {
      data: (body?.data ?? []) as PurchaseOrderListItem[],
      totalCount: (body?.metadata?.totalCount ?? 0) as number,
      currentPage: (body?.metadata?.currentPage ?? 1) as number,
      pageSize: (body?.metadata?.pageSize ?? filter?.pageSize ?? 20) as number,
    };
  },

  async getDetail(voucherNo: string) {
    const response = await api.get(`/api/purchaseorders/${voucherNo}`);
    return (response.data.body || response.data) as PurchaseOrderDetail;
  },

  async create(request: PurchaseOrderCreateOrUpdateRequest) {
    const response = await api.post('/api/purchaseorders', request);
    return (response.data.body || response.data) as string;
  },

  async update(voucherNo: string, request: PurchaseOrderCreateOrUpdateRequest) {
    const response = await api.put(`/api/purchaseorders/${voucherNo}`, request);
    return response.data.body || response.data;
  },

  async delete(voucherNo: string) {
    const response = await api.delete(`/api/purchaseorders/${voucherNo}`);
    return response.data.body || response.data;
  },

  async approve(voucherNo: string) {
    const response = await api.post(`/api/purchaseorders/${voucherNo}/approve`);
    return response.data.body || response.data;
  },

  async cancel(voucherNo: string, reason?: string) {
    const response = await api.post(`/api/purchaseorders/${voucherNo}/cancel`, null, { params: { reason } });
    return response.data.body || response.data;
  },

  async close(voucherNo: string, reason?: string) {
    const response = await api.post(`/api/purchaseorders/${voucherNo}/close`, null, { params: { reason } });
    return response.data.body || response.data;
  },

  async convertToPurchase(voucherNo: string, request: ConvertPurchaseOrderToPurchaseRequest) {
    const response = await api.post(`/api/purchaseorders/${voucherNo}/convert-to-purchase`, request);
    return (response.data.body || response.data) as string;
  },

  async recordAdvance(voucherNo: string, request: RecordOrderAdvanceRequest) {
    const response = await api.post(`/api/purchaseorders/${voucherNo}/advance`, request);
    return (response.data.body || response.data) as string;
  },
};
