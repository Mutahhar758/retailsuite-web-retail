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
  saleOrderService,
  getOrderStatusMeta,
  normalizeOrderStatus,
  type SaleOrderListItem
} from '../../services/saleOrderService';
import { jobOrderService } from '../../services/jobOrderService';
import { useAuthStore } from '../../stores/useAuthStore';
import { useSettingsStore, JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT } from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export const SaleOrderList: React.FC = () => {
  const navigate = useNavigate();
  const { permissions, user } = useAuthStore();
  const jobLabel = useSettingsStore(s => s.getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT)) || JOB_ORDER_LABEL_DEFAULT;

  const [data, setData] = useState<SaleOrderListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const canApprove = user?.isOwner || permissions.includes('Permissions.SaleOrders.Approve');
  const canCreate = user?.isOwner || permissions.includes('Permissions.SaleOrders.Create');
  const canDelete = user?.isOwner || permissions.includes('Permissions.SaleOrders.Delete');

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await saleOrderService.getPagedList({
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
      message.error(getApiErrorMessage(err, 'Failed to load sale orders'));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, status, dateRange]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleApprove = async (voucherNo: string) => {
    try {
      await saleOrderService.approve(voucherNo);
      message.success(`Sale Order SO-${voucherNo} approved`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to approve'));
    }
  };

  const handleDelete = async (voucherNo: string) => {
    try {
      await saleOrderService.delete(voucherNo);
      message.success(`Sale Order SO-${voucherNo} deleted`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to delete'));
    }
  };

  const handleCreateJob = async (voucherNo: string) => {
    try {
      const joVNo = await jobOrderService.createFromSaleOrder(voucherNo);
      message.success(`${jobLabel} JO-${joVNo} created`);
      navigate(`/orders/job-orders/${joVNo}`);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to create ${jobLabel}`));
    }
  };

  const columns = [
    {
      title: 'SO #',
      dataIndex: 'voucherNo',
      key: 'voucherNo',
      width: 110,
      render: (vNo: string) => (
        <Button type="link" style={{ padding: 0, fontWeight: 600 }} onClick={() => navigate(`/orders/sale-orders/${vNo}`)}>
          SO-{vNo}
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
      title: 'Customer',
      dataIndex: 'accountTitle',
      key: 'accountTitle',
      render: (val: string, record: SaleOrderListItem) => (
        <div>
          <div style={{ fontWeight: 500 }}>{val || record.accountId}</div>
          {record.referenceNo && <Text type="secondary" style={{ fontSize: 12 }}>Ref: {record.referenceNo}</Text>}
        </div>
      ),
    },
    {
      title: 'Expected Delivery',
      dataIndex: 'expectedDeliveryDate',
      key: 'expectedDeliveryDate',
      width: 130,
      render: (d?: string) => (d ? dayjs(d).format('DD-MMM-YYYY') : '-'),
    },
    {
      title: 'Net Amount',
      dataIndex: 'netAmount',
      key: 'netAmount',
      align: 'right' as const,
      width: 130,
      render: (val: number, record: SaleOrderListItem) => (
        <div>
          <div style={{ fontWeight: 600 }}>{Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
          {record.advanceAmount > 0 && (
            <Text type="success" style={{ fontSize: 11 }}>Adv: {Number(record.advanceAmount).toLocaleString()}</Text>
          )}
        </div>
      ),
    },
    {
      title: 'Fulfillment',
      key: 'fulfillment',
      width: 150,
      render: (_: any, record: SaleOrderListItem) => (
        <div>
          <Progress percent={record.fulfillmentPercent} size="small" />
          <Text type="secondary" style={{ fontSize: 11 }}>
            {record.fulfilledQty} / {record.totalQty} qty
          </Text>
        </div>
      ),
    },
    {
      title: jobLabel,
      dataIndex: 'linkedJobOrderVNo',
      key: 'linkedJobOrderVNo',
      width: 120,
      render: (joVNo?: string, record?: SaleOrderListItem) =>
        joVNo ? (
          <Tag
            color="geekblue"
            style={{ cursor: 'pointer' }}
            onClick={() => navigate(`/orders/job-orders/${joVNo}`)}
          >
            JO-{joVNo}
          </Tag>
        ) : record && normalizeOrderStatus(record.status) !== 'Cancelled' ? (
          <Tooltip title={`Create ${jobLabel} from this SO`}>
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
      width: 150,
      render: (_: any, record: SaleOrderListItem) => {
        const st = normalizeOrderStatus(record.status);
        return (
          <Space size="small">
            <Tooltip title="View / Manage">
              <Button size="small" icon={<EyeOutlined />} onClick={() => navigate(`/orders/sale-orders/${record.voucherNo}`)} />
            </Tooltip>
            {st === 'Draft' && canApprove && (
              <Popconfirm title={`Approve SO-${record.voucherNo}?`} onConfirm={() => handleApprove(record.voucherNo)}>
                <Tooltip title="Approve">
                  <Button size="small" type="primary" icon={<CheckOutlined />} />
                </Tooltip>
              </Popconfirm>
            )}
            {record.fulfilledQty === 0 && !record.linkedJobOrderVNo && canDelete && (
              <Popconfirm title={`Delete SO-${record.voucherNo}?`} onConfirm={() => handleDelete(record.voucherNo)}>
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
          <Title level={4} style={{ margin: 0 }}>Sale Orders</Title>
          <Text type="secondary">Manage customer orders, approvals, advances, and partial/full deliveries</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchList}>Refresh</Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/sale-orders/new')}>
              New Sale Order
            </Button>
          )}
        </Space>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Input
          placeholder="Search SO #, customer, ref..."
          prefix={<SearchOutlined />}
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          style={{ width: 240 }}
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
