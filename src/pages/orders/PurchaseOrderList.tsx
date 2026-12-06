import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Table, Button, Space, Tag, Input, Select, DatePicker, Progress,
  Popconfirm, message, Typography, Tooltip
} from 'antd';
import {
  PlusOutlined, SearchOutlined, CheckOutlined, DeleteOutlined,
  EyeOutlined, ProjectOutlined, ReloadOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs, { Dayjs } from 'dayjs';
import {
  purchaseOrderService,
  type PurchaseOrderListItem
} from '../../services/purchaseOrderService';
import { getOrderStatusMeta, normalizeOrderStatus } from '../../services/saleOrderService';
import { jobOrderService } from '../../services/jobOrderService';
import { useAuthStore } from '../../stores/useAuthStore';
import { useSettingsStore, JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT } from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export const PurchaseOrderList: React.FC = () => {
  const navigate = useNavigate();
  const { permissions, user } = useAuthStore();
  const jobLabel = useSettingsStore(s => s.getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT)) || JOB_ORDER_LABEL_DEFAULT;

  const [data, setData] = useState<PurchaseOrderListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const canApprove = user?.isOwner || permissions.includes('Permissions.PurchaseOrders.Approve');
  const canCreate = user?.isOwner || permissions.includes('Permissions.PurchaseOrders.Create');
  const canDelete = user?.isOwner || permissions.includes('Permissions.PurchaseOrders.Delete');

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await purchaseOrderService.getPagedList({
        pageNumber: page,
        pageSize,
        search: search || undefined,
        status: status || undefined,
        fromDate: dateRange?.[0]?.format('YYYY-MM-DD'),
        toDate: dateRange?.[1]?.format('YYYY-MM-DD'),
      });
      setData(res.data);
      setTotalCount(res.totalCount);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to load purchase orders'));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, status, dateRange]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleApprove = async (voucherNo: string) => {
    try {
      await purchaseOrderService.approve(voucherNo);
      message.success(`Purchase Order PO-${voucherNo} approved`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to approve'));
    }
  };

  const handleDelete = async (voucherNo: string) => {
    try {
      await purchaseOrderService.delete(voucherNo);
      message.success(`Purchase Order PO-${voucherNo} deleted`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to delete'));
    }
  };

  const handleCreateJob = async (voucherNo: string) => {
    try {
      const joVNo = await jobOrderService.createFromPurchaseOrder(voucherNo);
      message.success(`${jobLabel} JO-${joVNo} created`);
      navigate(`/orders/job-orders/${joVNo}`);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to create ${jobLabel}`));
    }
  };

  const columns = [
    {
      title: 'PO #',
      dataIndex: 'voucherNo',
      key: 'voucherNo',
      width: 110,
      render: (vNo: string) => (
        <Button type="link" style={{ padding: 0, fontWeight: 600 }} onClick={() => navigate(`/orders/purchase-orders/${vNo}`)}>
          PO-{vNo}
        </Button>
      ),
    },
    {
      title: 'Date',
      dataIndex: 'date',
      key: 'date',
      width: 110,
      render: (d: string) => (d ? dayjs(d).format('DD-MMM-YYYY') : '-'),
    },
    {
      title: 'Vendor',
      dataIndex: 'accountTitle',
      key: 'accountTitle',
      render: (val: string, record: PurchaseOrderListItem) => (
        <div>
          <div style={{ fontWeight: 500 }}>{val || record.accountId}</div>
          {record.referenceNo && <Text type="secondary" style={{ fontSize: 12 }}>Ref: {record.referenceNo}</Text>}
        </div>
      ),
    },
    {
      title: 'Expected Date',
      dataIndex: 'expectedDate',
      key: 'expectedDate',
      width: 125,
      render: (d?: string) => (d ? dayjs(d).format('DD-MMM-YYYY') : '-'),
    },
    {
      title: 'Net Amount',
      dataIndex: 'netAmount',
      key: 'netAmount',
      align: 'right' as const,
      width: 130,
      render: (val: number, record: PurchaseOrderListItem) => (
        <div>
          <div style={{ fontWeight: 600 }}>{Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
          {record.advanceAmount > 0 && (
            <Text type="warning" style={{ fontSize: 11 }}>Adv: {Number(record.advanceAmount).toLocaleString()}</Text>
          )}
        </div>
      ),
    },
    {
      title: 'Received',
      key: 'received',
      width: 150,
      render: (_: any, record: PurchaseOrderListItem) => (
        <div>
          <Progress percent={record.fulfillmentPercent} size="small" />
          <Text type="secondary" style={{ fontSize: 11 }}>
            {record.receivedQty} / {record.totalQty} qty
          </Text>
        </div>
      ),
    },
    {
      title: jobLabel,
      dataIndex: 'jobOrderVNo',
      key: 'jobOrderVNo',
      width: 120,
      render: (joVNo?: string, record?: PurchaseOrderListItem) =>
        joVNo ? (
          <Tag color="geekblue" style={{ cursor: 'pointer' }} onClick={() => navigate(`/orders/job-orders/${joVNo}`)}>
            JO-{joVNo}
          </Tag>
        ) : record && normalizeOrderStatus(record.status) !== 'Cancelled' ? (
          <Tooltip title={`Create ${jobLabel} from this PO`}>
            <Button size="small" icon={<ProjectOutlined />} onClick={() => handleCreateJob(record.voucherNo)}>
              Track
            </Button>
          </Tooltip>
        ) : '-',
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (st: any) => {
        const meta = getOrderStatusMeta(st);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 140,
      render: (_: any, record: PurchaseOrderListItem) => {
        const st = normalizeOrderStatus(record.status);
        return (
          <Space size="small">
            <Tooltip title="View / Receive">
              <Button size="small" icon={<EyeOutlined />} onClick={() => navigate(`/orders/purchase-orders/${record.voucherNo}`)} />
            </Tooltip>
            {st === 'Draft' && canApprove && (
              <Popconfirm title={`Approve PO-${record.voucherNo}?`} onConfirm={() => handleApprove(record.voucherNo)}>
                <Tooltip title="Approve">
                  <Button size="small" type="primary" icon={<CheckOutlined />} />
                </Tooltip>
              </Popconfirm>
            )}
            {record.receivedQty === 0 && canDelete && (
              <Popconfirm title={`Delete PO-${record.voucherNo}?`} onConfirm={() => handleDelete(record.voucherNo)}>
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Purchase Orders</Title>
          <Text type="secondary">Manage vendor procurement orders, approvals, advances, and partial/full goods receipts</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchList}>Refresh</Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/purchase-orders/new')}>
              New Purchase Order
            </Button>
          )}
        </Space>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Input
          placeholder="Search PO #, vendor, ref, JO #..."
          prefix={<SearchOutlined />}
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          style={{ width: 250 }}
          allowClear
        />
        <Select
          placeholder="Status"
          allowClear
          value={status}
          onChange={v => { setStatus(v); setPage(1); }}
          style={{ width: 170 }}
          options={[
            { label: 'Draft', value: 'Draft' },
            { label: 'Approved', value: 'Approved' },
            { label: 'Partially Fulfilled', value: 'PartiallyFulfilled' },
            { label: 'Completed', value: 'Completed' },
            { label: 'Closed', value: 'Closed' },
            { label: 'Cancelled', value: 'Cancelled' },
          ]}
        />
        <RangePicker
          value={dateRange}
          onChange={val => { setDateRange(val); setPage(1); }}
        />
      </Space>

      <Table
        rowKey="voucherNo"
        loading={loading}
        dataSource={data}
        columns={columns}
        size="middle"
        scroll={{ x: 1050 }}
        pagination={{
          current: page,
          pageSize,
          total: totalCount,
          showSizeChanger: true,
          onChange: (p, ps) => { setPage(p); setPageSize(ps); },
        }}
      />
    </Card>
  );
};
