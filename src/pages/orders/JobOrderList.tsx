import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Card, Table, Button, Space, Tag, Input, Select, Progress, Popconfirm,
  message, Typography, Tooltip, Segmented, Row, Col, Badge
} from 'antd';
import {
  PlusOutlined, SearchOutlined, CheckOutlined, DeleteOutlined,
  EyeOutlined, ReloadOutlined, UnorderedListOutlined, AppstoreOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  jobOrderService,
  getJobStatusMeta,
  getJobPriorityMeta,
  normalizeJobStatus,
  type JobOrderListItem
} from '../../services/jobOrderService';
import { useAuthStore } from '../../stores/useAuthStore';
import {
  useSettingsStore,
  JOB_ORDER_LABEL_KEY,
  JOB_ORDER_LABEL_DEFAULT,
  JOB_ORDER_STAGES_KEY,
  DEFAULT_JOB_ORDER_STAGES
} from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;

export const JobOrderList: React.FC = () => {
  const navigate = useNavigate();
  const { permissions, user } = useAuthStore();
  const jobLabel = useSettingsStore(s => s.getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT)) || JOB_ORDER_LABEL_DEFAULT;
  const stagesRaw = useSettingsStore(s => s.getSetting(JOB_ORDER_STAGES_KEY, ''));

  const stages = useMemo(() => {
    if (!stagesRaw) return DEFAULT_JOB_ORDER_STAGES;
    try {
      const parsed = JSON.parse(stagesRaw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_JOB_ORDER_STAGES;
    } catch {
      return stagesRaw.split(',').map(s => s.trim()).filter(Boolean);
    }
  }, [stagesRaw]);

  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [data, setData] = useState<JobOrderListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [stageFilter, setStageFilter] = useState<string | undefined>(undefined);

  const canApprove = user?.isOwner || permissions.includes('Permissions.JobOrders.Approve');
  const canCreate = user?.isOwner || permissions.includes('Permissions.JobOrders.Create');
  const canDelete = user?.isOwner || permissions.includes('Permissions.JobOrders.Delete');

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await jobOrderService.getPagedList({
        pageNumber: viewMode === 'board' ? 1 : page,
        pageSize: viewMode === 'board' ? 100 : pageSize,
        search: search || undefined,
        status: status || undefined,
        currentStage: stageFilter || undefined,
      });
      setData(res.data);
      setTotalCount(res.totalCount);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to load ${jobLabel}s`));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, status, stageFilter, viewMode, jobLabel]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleApprove = async (voucherNo: string) => {
    try {
      await jobOrderService.approve(voucherNo);
      message.success(`${jobLabel} JO-${voucherNo} approved`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Approval failed'));
    }
  };

  const handleDelete = async (voucherNo: string) => {
    try {
      await jobOrderService.delete(voucherNo);
      message.success(`${jobLabel} JO-${voucherNo} deleted`);
      fetchList();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Delete failed'));
    }
  };

  const isOverdue = (record: JobOrderListItem) => {
    const st = normalizeJobStatus(record.status);
    if (st === 'Completed' || st === 'Closed' || st === 'Cancelled' || !record.targetDeliveryDate) return false;
    return dayjs(record.targetDeliveryDate).isBefore(dayjs(), 'day');
  };

  const columns = [
    {
      title: 'Job #',
      dataIndex: 'voucherNo',
      width: 110,
      render: (vNo: string) => (
        <Button type="link" style={{ padding: 0, fontWeight: 600 }} onClick={() => navigate(`/orders/job-orders/${vNo}`)}>
          JO-{vNo}
        </Button>
      ),
    },
    {
      title: 'Title / Customer',
      dataIndex: 'title',
      render: (title: string, record: JobOrderListItem) => (
        <div>
          <div style={{ fontWeight: 600 }}>{title}</div>
          <Space size="small">
            {record.customerName && <Text type="secondary" style={{ fontSize: 12 }}>{record.customerName}</Text>}
            {record.saleOrderVNo && (
              <Tag color="blue" style={{ cursor: 'pointer', fontSize: 11 }} onClick={() => navigate(`/orders/sale-orders/${record.saleOrderVNo}`)}>
                SO-{record.saleOrderVNo}
              </Tag>
            )}
          </Space>
        </div>
      ),
    },
    {
      title: 'Priority',
      dataIndex: 'priority',
      width: 90,
      render: (p: any) => {
        const meta = getJobPriorityMeta(p);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Current Stage',
      dataIndex: 'currentStage',
      width: 165,
      render: (stage: string) => <Tag color="geekblue">{stage}</Tag>,
    },
    {
      title: 'Progress',
      key: 'progress',
      width: 170,
      render: (_: any, record: JobOrderListItem) => (
        <div>
          <Progress percent={record.progressPercent} size="small" />
          <Text type="secondary" style={{ fontSize: 11 }}>
            Rcvd: {record.totalReceivedQty}/{record.totalOrderedQty} | Deliv: {record.totalDeliveredQty}/{record.totalOrderedQty}
          </Text>
        </div>
      ),
    },
    {
      title: 'Target Delivery',
      dataIndex: 'targetDeliveryDate',
      width: 130,
      render: (d: string | undefined, record: JobOrderListItem) => {
        if (!d) return '-';
        const overdue = isOverdue(record);
        return (
          <Space size={4}>
            <Text type={overdue ? 'danger' : undefined} strong={overdue}>
              {dayjs(d).format('DD-MMM-YYYY')}
            </Text>
            {overdue && <Tooltip title="Overdue"><ClockCircleOutlined style={{ color: '#ff4d4f' }} /></Tooltip>}
          </Space>
        );
      },
    },
    {
      title: 'Assigned To',
      dataIndex: 'assignedToName',
      width: 130,
      render: (v?: string) => v || <Text type="secondary">Unassigned</Text>,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 115,
      render: (st: any) => {
        const meta = getJobStatusMeta(st);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 135,
      render: (_: any, record: JobOrderListItem) => {
        const st = normalizeJobStatus(record.status);
        return (
          <Space size="small">
            <Tooltip title="Open Command Center">
              <Button size="small" type="primary" ghost icon={<EyeOutlined />} onClick={() => navigate(`/orders/job-orders/${record.voucherNo}`)} />
            </Tooltip>
            {st === 'Draft' && canApprove && (
              <Popconfirm title={`Approve JO-${record.voucherNo}?`} onConfirm={() => handleApprove(record.voucherNo)}>
                <Button size="small" type="primary" icon={<CheckOutlined />} />
              </Popconfirm>
            )}
            {record.totalReceivedQty === 0 && record.totalDeliveredQty === 0 && canDelete && (
              <Popconfirm title={`Delete JO-${record.voucherNo}?`} onConfirm={() => handleDelete(record.voucherNo)}>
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
          <Title level={4} style={{ margin: 0 }}>{jobLabel}s</Title>
          <Text type="secondary">Track end-to-end progress from Sale & Purchase Orders through procurement, preparation, and delivery</Text>
        </div>
        <Space wrap>
          <Segmented
            value={viewMode}
            onChange={v => setViewMode(v as 'table' | 'board')}
            options={[
              { label: 'Table', value: 'table', icon: <UnorderedListOutlined /> },
              { label: 'Stage Board', value: 'board', icon: <AppstoreOutlined /> },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={fetchList}>Refresh</Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/job-orders/new')}>
              New {jobLabel}
            </Button>
          )}
        </Space>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Input
          placeholder="Search JO #, title, customer, SO #..."
          prefix={<SearchOutlined />}
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          style={{ width: 260 }}
          allowClear
        />
        <Select
          placeholder="Stage"
          allowClear
          value={stageFilter}
          onChange={v => { setStageFilter(v); setPage(1); }}
          style={{ width: 200 }}
          options={stages.map(s => ({ label: s, value: s }))}
        />
        <Select
          placeholder="Status"
          allowClear
          value={status}
          onChange={v => { setStatus(v); setPage(1); }}
          style={{ width: 150 }}
          options={[
            { label: 'Draft', value: 'Draft' },
            { label: 'Approved', value: 'Approved' },
            { label: 'In Progress', value: 'InProgress' },
            { label: 'On Hold', value: 'OnHold' },
            { label: 'Completed', value: 'Completed' },
            { label: 'Closed', value: 'Closed' },
            { label: 'Cancelled', value: 'Cancelled' },
          ]}
        />
      </Space>

      {viewMode === 'table' ? (
        <Table
          rowKey="voucherNo"
          loading={loading}
          dataSource={data}
          columns={columns}
          size="middle"
          scroll={{ x: 1150 }}
          pagination={{
            current: page,
            pageSize,
            total: totalCount,
            showSizeChanger: true,
            onChange: (p, ps) => { setPage(p); setPageSize(ps); },
          }}
        />
      ) : (
        <Row gutter={[12, 12]} style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 8 }}>
          {stages.map(stage => {
            const stageJobs = data.filter(j => j.currentStage === stage && normalizeJobStatus(j.status) !== 'Cancelled');
            return (
              <Col key={stage} style={{ minWidth: 270, maxWidth: 300 }}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <Text strong style={{ fontSize: 13 }}>{stage}</Text>
                      <Badge count={stageJobs.length} showZero color="#1677ff" />
                    </Space>
                  }
                  style={{ background: 'rgba(0,0,0,0.02)', height: '100%' }}
                  styles={{ body: { padding: 8, display: 'flex', flexDirection: 'column', gap: 8 } }}
                >
                  {stageJobs.length === 0 ? (
                    <Text type="secondary" style={{ fontSize: 12, textAlign: 'center', padding: '16px 0' }}>No jobs in this stage</Text>
                  ) : (
                    stageJobs.map(job => {
                      const pMeta = getJobPriorityMeta(job.priority);
                      const overdue = isOverdue(job);
                      return (
                        <Card
                          key={job.voucherNo}
                          size="small"
                          hoverable
                          onClick={() => navigate(`/orders/job-orders/${job.voucherNo}`)}
                          style={{ borderLeft: overdue ? '3px solid #ff4d4f' : '3px solid #1677ff' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <Text strong>JO-{job.voucherNo}</Text>
                            <Tag color={pMeta.color} style={{ margin: 0, fontSize: 11 }}>{pMeta.label}</Tag>
                          </div>
                          <div style={{ fontWeight: 500, marginBottom: 4 }}>{job.title}</div>
                          {job.customerName && <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>{job.customerName}</Text>}
                          <Progress percent={job.progressPercent} size="small" style={{ marginTop: 6, marginBottom: 4 }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                            <Text type="secondary">Deliv: {job.totalDeliveredQty}/{job.totalOrderedQty}</Text>
                            {job.targetDeliveryDate && (
                              <Text type={overdue ? 'danger' : 'secondary'}>Due {dayjs(job.targetDeliveryDate).format('DD-MMM')}</Text>
                            )}
                          </div>
                        </Card>
                      );
                    })
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </Card>
  );
};
