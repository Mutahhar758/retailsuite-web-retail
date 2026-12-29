import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Card, Row, Col, Typography, Tag, Button, Space, Steps, Table, Progress,
  Timeline, Modal, Form, Select, Input, InputNumber, DatePicker, Switch,
  Popconfirm, message, Statistic, Divider, Empty
} from 'antd';
import {
  ArrowLeftOutlined, CheckOutlined, EditOutlined, ShoppingCartOutlined,
  InboxOutlined, SyncOutlined, PrinterOutlined, FileTextOutlined
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  jobOrderService,
  getJobStatusMeta,
  getJobPriorityMeta,
  normalizeJobStatus,
  type JobOrderDetail as JobOrderDetailType
} from '../../services/jobOrderService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { useAuthStore } from '../../stores/useAuthStore';
import {
  useSettingsStore,
  JOB_ORDER_LABEL_KEY,
  JOB_ORDER_LABEL_DEFAULT,
  JOB_ORDER_STAGES_KEY,
  DEFAULT_JOB_ORDER_STAGES
} from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';
import { getVoucherRoute } from '../../utils/voucherNavigation';

const { Title, Text } = Typography;

export const JobOrderDetail: React.FC = () => {
  const { voucherNo } = useParams<{ voucherNo: string }>();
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
      return DEFAULT_JOB_ORDER_STAGES;
    }
  }, [stagesRaw]);

  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<JobOrderDetailType | null>(null);
  const [vendors, setVendors] = useState<ChartOfAccountHeadDto[]>([]);

  // Stage update modal
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [stageForm] = Form.useForm();
  const [updatingStage, setUpdatingStage] = useState(false);

  // Raise PO modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poVendorId, setPoVendorId] = useState<string | undefined>(undefined);
  const [poDate, setPoDate] = useState(dayjs());
  const [poExpectedDate, setPoExpectedDate] = useState<dayjs.Dayjs | null>(null);
  const [poAutoApprove, setPoAutoApprove] = useState(true);
  const [poLines, setPoLines] = useState<{ itemId: string; itemName: string; unitId?: string; pendingQty: number; qty: number; rate: number }[]>([]);
  const [creatingPo, setCreatingPo] = useState(false);

  // Deliver / Convert to Sale modal
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [saleDate, setSaleDate] = useState(dayjs());
  const [saleCashReceipt, setSaleCashReceipt] = useState<number>(0);
  const [saleLines, setSaleLines] = useState<{ seq: number; itemId: string; itemName: string; pendingQty: number; qty: number; rate: number }[]>([]);
  const [creatingSale, setCreatingSale] = useState(false);

  const canApprove = user?.isOwner || permissions.includes('Permissions.JobOrders.Approve');
  const statusStr = detail ? normalizeJobStatus(detail.status) : 'Draft';

  const loadDetail = useCallback(async () => {
    if (!voucherNo) return;
    setLoading(true);
    try {
      const [res, supps] = await Promise.all([
        jobOrderService.getDetail(voucherNo),
        chartOfAccountService.getSupplierAccounts(),
      ]);
      setDetail(res);
      setVendors(supps || []);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to load ${jobLabel}`));
    } finally {
      setLoading(false);
    }
  }, [voucherNo, jobLabel]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleApprove = async () => {
    if (!voucherNo) return;
    try {
      await jobOrderService.approve(voucherNo);
      message.success(`${jobLabel} JO-${voucherNo} approved`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Approval failed'));
    }
  };

  const openStageModal = (presetStage?: string) => {
    if (!detail) return;
    const targetStage = presetStage || detail.currentStage;
    const stageIndex = stages.indexOf(targetStage);
    const suggestedPct = stageIndex >= 0
      ? Math.round(((stageIndex + 1) / stages.length) * 100)
      : detail.progressPercent;

    stageForm.setFieldsValue({
      stage: targetStage,
      progressPercent: presetStage ? suggestedPct : detail.progressPercent,
      status: normalizeJobStatus(detail.status),
      remarks: '',
    });
    setStageModalOpen(true);
  };

  const handleUpdateStage = async () => {
    if (!voucherNo) return;
    try {
      const vals = await stageForm.validateFields();
      setUpdatingStage(true);
      await jobOrderService.updateStage(voucherNo, {
        stage: vals.stage,
        progressPercent: vals.progressPercent,
        status: vals.status,
        remarks: vals.remarks,
      });
      message.success('Progress updated');
      setStageModalOpen(false);
      loadDetail();
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getApiErrorMessage(err, 'Update failed'));
    } finally {
      setUpdatingStage(false);
    }
  };

  const openRaisePoModal = () => {
    if (!detail) return;
    setPoLines(
      detail.items.map(i => ({
        itemId: i.itemId,
        itemName: i.itemName || i.itemId,
        unitId: i.unitId,
        pendingQty: i.pendingProcurementQty,
        qty: i.pendingProcurementQty > 0 ? i.pendingProcurementQty : 0,
        rate: i.estimatedCostRate || 0,
      }))
    );
    setPoVendorId(undefined);
    setPoDate(dayjs());
    setPoExpectedDate(null);
    setPoModalOpen(true);
  };

  const handleCreatePo = async () => {
    if (!voucherNo) return;
    if (!poVendorId) {
      message.error('Please select a vendor');
      return;
    }
    const linesToOrder = poLines.filter(l => l.qty > 0);
    if (linesToOrder.length === 0) {
      message.error('Enter quantity > 0 for at least one item');
      return;
    }
    setCreatingPo(true);
    try {
      const poVNo = await jobOrderService.createPurchaseOrder(voucherNo, {
        date: poDate.format('YYYY-MM-DD'),
        vendorAccountId: poVendorId,
        expectedDate: poExpectedDate ? poExpectedDate.format('YYYY-MM-DD') : undefined,
        autoApprove: poAutoApprove,
        lines: linesToOrder.map(l => ({
          itemId: l.itemId,
          unitId: l.unitId,
          qty: l.qty,
          rate: l.rate,
        })),
      });
      message.success(`Purchase Order PO-${poVNo} created and linked to JO-${voucherNo}`);
      setPoModalOpen(false);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to raise PO'));
    } finally {
      setCreatingPo(false);
    }
  };

  const openDeliverModal = () => {
    if (!detail) return;
    setSaleLines(
      detail.items
        .filter(i => i.pendingDeliveryQty > 0)
        .map(i => ({
          seq: i.seq,
          itemId: i.itemId,
          itemName: i.itemName || i.itemId,
          pendingQty: i.pendingDeliveryQty,
          qty: i.pendingDeliveryQty,
          rate: i.saleRate || 0,
        }))
    );
    setSaleDate(dayjs());
    setSaleCashReceipt(0);
    setSaleModalOpen(true);
  };

  const handleDeliverSale = async () => {
    if (!voucherNo) return;
    const linesToDeliver = saleLines.filter(l => l.qty > 0);
    if (linesToDeliver.length === 0) {
      message.error('Enter delivery quantity > 0 for at least one item');
      return;
    }
    setCreatingSale(true);
    try {
      const saleVNo = await jobOrderService.convertToSale(voucherNo, {
        date: saleDate.format('YYYY-MM-DD'),
        cashReceipt: saleCashReceipt || 0,
        cashBack: 0,
        lines: linesToDeliver.map(l => ({
          seq: l.seq,
          itemId: l.itemId,
          qty: l.qty,
          rate: l.rate,
        })),
      });
      message.success(`Sale SL-${saleVNo} created & delivery progress updated`);
      setSaleModalOpen(false);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Delivery conversion failed'));
    } finally {
      setCreatingSale(false);
    }
  };

  if (!detail && !loading) {
    return <Card><Empty description={`${jobLabel} not found`} /></Card>;
  }

  const currentStageIndex = detail ? Math.max(0, stages.indexOf(detail.currentStage)) : 0;
  const statusMeta = getJobStatusMeta(detail?.status);
  const priorityMeta = getJobPriorityMeta(detail?.priority);
  const estProfit = (detail?.estimatedRevenue || 0) - (detail?.estimatedCost || 0) - (detail?.totalExpenses || 0);
  const isActive = statusStr === 'Approved' || statusStr === 'InProgress' || statusStr === 'OnHold';

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {/* Header & Actions */}
      <Card loading={loading}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <Space align="start">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/orders/job-orders')} />
            <div>
              <Space wrap>
                <Title level={4} style={{ margin: 0 }}>{jobLabel} JO-{detail?.voucherNo}</Title>
                <Tag color={statusMeta.color}>{statusMeta.label}</Tag>
                <Tag color={priorityMeta.color}>{priorityMeta.label} Priority</Tag>
                {detail?.saleOrderVNo && (
                  <Tag color="blue" style={{ cursor: 'pointer' }} onClick={() => navigate(`/orders/sale-orders/${detail.saleOrderVNo}`)}>
                    Source: SO-{detail.saleOrderVNo}
                  </Tag>
                )}
              </Space>
              <div style={{ marginTop: 4 }}>
                <Text strong style={{ fontSize: 15 }}>{detail?.title}</Text>
              </div>
              <Space split="|" style={{ marginTop: 4, fontSize: 12 }}>
                <Text type="secondary">Customer: <strong>{detail?.customerName || 'N/A'}</strong></Text>
                <Text type="secondary">Lead: <strong>{detail?.assignedToName || 'Unassigned'}</strong></Text>
                <Text type="secondary">Target Delivery: <strong>{detail?.targetDeliveryDate ? dayjs(detail.targetDeliveryDate).format('DD-MMM-YYYY') : 'Not set'}</strong></Text>
              </Space>
            </div>
          </Space>

          <Space wrap>
            <Button icon={<PrinterOutlined />} onClick={() => window.print()}>Print Job Card</Button>
            {statusStr !== 'Cancelled' && statusStr !== 'Closed' && (
              <Button icon={<EditOutlined />} onClick={() => navigate(`/orders/job-orders/${voucherNo}/edit`)}>Edit</Button>
            )}
            {statusStr === 'Draft' && canApprove && (
              <Popconfirm title={`Approve ${jobLabel} JO-${voucherNo}?`} onConfirm={handleApprove}>
                <Button type="primary" icon={<CheckOutlined />}>Approve</Button>
              </Popconfirm>
            )}
            {isActive && (
              <>
                <Button icon={<SyncOutlined />} onClick={() => openStageModal()}>Update Progress</Button>
                <Button icon={<InboxOutlined />} onClick={openRaisePoModal}>Raise PO</Button>
                <Button type="primary" icon={<ShoppingCartOutlined />} onClick={openDeliverModal}>Deliver / Create Sale</Button>
              </>
            )}
          </Space>
        </div>

        <Divider style={{ margin: '16px 0' }} />

        {/* Interactive Stage Stepper */}
        <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong>Execution & Delivery Pipeline (click any stage to update)</Text>
          <Progress percent={detail?.progressPercent || 0} style={{ width: 220, margin: 0 }} />
        </div>
        <Steps
          size="small"
          current={currentStageIndex}
          onChange={idx => {
            if (isActive) openStageModal(stages[idx]);
          }}
          items={stages.map(s => ({ title: s }))}
        />
      </Card>

      {/* KPIs */}
      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Ordered Qty" value={detail?.totalOrderedQty || 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Procured (PO) / Received (PU)" value={`${detail?.totalProcuredQty || 0} / ${detail?.totalReceivedQty || 0}`} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Delivered (SL)" value={`${detail?.totalDeliveredQty || 0} / ${detail?.totalOrderedQty || 0}`} valueStyle={{ color: '#3f8600' }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Est. Margin (Rev - Cost - Exp)"
              value={estProfit}
              precision={2}
              valueStyle={{ color: estProfit >= 0 ? '#3f8600' : '#cf1322' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Fulfillment Matrix + Linked Docs & Timeline */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}>
          <Card title="Item Fulfillment Matrix (Order → PO → Purchase → Sale)" size="small">
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={detail?.items || []}
              scroll={{ x: 650 }}
              columns={[
                { title: 'Item', dataIndex: 'itemName', render: (v: string, r: any) => <div><Text strong>{v}</Text>{r.itemCode && <div><Text type="secondary" style={{ fontSize: 11 }}>{r.itemCode}</Text></div>}</div> },
                { title: 'Ordered', dataIndex: 'orderedQty', align: 'right' as const, width: 80 },
                { title: 'PO Qty', dataIndex: 'procuredQty', align: 'right' as const, width: 80 },
                {
                  title: 'Received',
                  dataIndex: 'receivedQty',
                  align: 'right' as const,
                  width: 90,
                  render: (v: number, r: any) => <Tag color={v >= r.orderedQty ? 'green' : v > 0 ? 'orange' : 'default'}>{v}</Tag>,
                },
                {
                  title: 'Delivered',
                  dataIndex: 'deliveredQty',
                  align: 'right' as const,
                  width: 90,
                  render: (v: number, r: any) => <Tag color={v >= r.orderedQty ? 'green' : v > 0 ? 'blue' : 'default'}>{v}</Tag>,
                },
                {
                  title: 'Pending',
                  dataIndex: 'pendingDeliveryQty',
                  align: 'right' as const,
                  width: 80,
                  render: (v: number) => <Text type={v > 0 ? 'warning' : 'success'} strong>{v}</Text>,
                },
              ]}
            />
          </Card>

          <Card title="Linked Orders & Vouchers" size="small" style={{ marginTop: 16 }}>
            <Row gutter={[12, 12]}>
              <Col xs={24} md={8}>
                <Text strong><FileTextOutlined /> Purchase Orders ({detail?.linkedPurchaseOrders.length || 0})</Text>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detail?.linkedPurchaseOrders.length ? detail.linkedPurchaseOrders.map(po => (
                    <Card key={po.vNo} size="small" hoverable onClick={() => navigate(`/orders/purchase-orders/${po.vNo}`)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Text strong>PO-{po.vNo}</Text>
                        <Tag style={{ margin: 0 }}>{po.status}</Tag>
                      </div>
                      <Text type="secondary" style={{ fontSize: 12 }}>{po.accountTitle}</Text>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>{po.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                    </Card>
                  )) : <Text type="secondary" style={{ fontSize: 12 }}>No POs linked yet</Text>}
                </div>
              </Col>

              <Col xs={24} md={8}>
                <Text strong><InboxOutlined /> Purchases Received ({detail?.linkedPurchases.length || 0})</Text>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detail?.linkedPurchases.length ? detail.linkedPurchases.map(pu => (
                    <Card key={pu.vNo} size="small" hoverable onClick={() => navigate(`/daily-entries/purchase/${pu.vNo}`)}>
                      <Text strong>PU-{pu.vNo}</Text>
                      <div style={{ fontSize: 12 }}>{dayjs(pu.date).format('DD-MMM-YYYY')}</div>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>{pu.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                    </Card>
                  )) : <Text type="secondary" style={{ fontSize: 12 }}>No receipts yet</Text>}
                </div>
              </Col>

              <Col xs={24} md={8}>
                <Text strong><ShoppingCartOutlined /> Sales Delivered ({detail?.linkedSales.length || 0})</Text>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detail?.linkedSales.length ? detail.linkedSales.map(sl => (
                    <Card key={sl.vNo} size="small" hoverable onClick={() => navigate(`/daily-entries/sale/${sl.vNo}`)}>
                      <Text strong>SL-{sl.vNo}</Text>
                      <div style={{ fontSize: 12 }}>{dayjs(sl.date).format('DD-MMM-YYYY')}</div>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>{sl.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                    </Card>
                  )) : <Text type="secondary" style={{ fontSize: 12 }}>No deliveries yet</Text>}
                </div>
              </Col>
            </Row>
          </Card>
        </Col>

        {/* Progress Timeline */}
        <Col xs={24} lg={9}>
          <Card
            title="Progress & Activity Timeline"
            size="small"
            extra={isActive && <Button size="small" type="link" onClick={() => openStageModal()}>+ Log Update</Button>}
          >
            {detail?.progressLogs.length ? (
              <Timeline
                items={detail.progressLogs.map(log => ({
                  color: log.eventType.includes('Reversed') ? 'red' : log.eventType === 'SaleDelivered' ? 'green' : 'blue',
                  children: (
                    <div>
                      <Space size="small" wrap>
                        <Tag color="geekblue" style={{ margin: 0 }}>{log.stage}</Tag>
                        <Text type="secondary" style={{ fontSize: 11 }}>{log.progressPercent}%</Text>
                        {log.linkedVType && log.linkedVNo && (() => {
                          const route = getVoucherRoute(`${log.linkedVType}-${log.linkedVNo}`);
                          return (
                            <Tag
                              color="cyan"
                              style={{ margin: 0, cursor: route ? 'pointer' : undefined }}
                              onClick={route ? () => navigate(route) : undefined}
                            >
                              {log.linkedVType}-{log.linkedVNo}
                            </Tag>
                          );
                        })()}
                      </Space>
                      {log.remarks && <div style={{ marginTop: 4 }}>{log.remarks}</div>}
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {dayjs(log.logDate).format('DD-MMM-YYYY HH:mm')} by {log.loggedBy}
                      </Text>
                    </div>
                  ),
                }))}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No progress updates yet" />
            )}
          </Card>
        </Col>
      </Row>

      {/* Update Stage / Progress Modal */}
      <Modal
        title={`Update ${jobLabel} Progress`}
        open={stageModalOpen}
        onCancel={() => setStageModalOpen(false)}
        onOk={handleUpdateStage}
        confirmLoading={updatingStage}
      >
        <Form form={stageForm} layout="vertical">
          <Form.Item name="stage" label="Stage" rules={[{ required: true }]}>
            <Select options={stages.map(s => ({ label: s, value: s }))} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="progressPercent" label="Progress (%)">
                <InputNumber min={0} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Status">
                <Select
                  options={[
                    { label: 'Approved', value: 'Approved' },
                    { label: 'In Progress', value: 'InProgress' },
                    { label: 'On Hold', value: 'OnHold' },
                    { label: 'Completed', value: 'Completed' },
                    { label: 'Closed', value: 'Closed' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="remarks" label="Progress Note / Remarks">
            <Input.TextArea rows={3} placeholder="Describe work completed, dispatch details, or blockers..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Raise PO Modal */}
      <Modal
        title={`Raise Purchase Order for JO-${voucherNo}`}
        open={poModalOpen}
        onCancel={() => setPoModalOpen(false)}
        onOk={handleCreatePo}
        confirmLoading={creatingPo}
        width={760}
        okText="Create Purchase Order"
      >
        <Row gutter={12} style={{ marginBottom: 16 }}>
          <Col span={10}>
            <Text type="secondary">Vendor *</Text>
            <Select
              showSearch
              value={poVendorId}
              onChange={setPoVendorId}
              placeholder="Select vendor"
              style={{ width: '100%' }}
              optionFilterProp="label"
              options={vendors.map(v => ({ label: `${v.title} (${v.account})`, value: v.account }))}
            />
          </Col>
          <Col span={5}>
            <Text type="secondary">PO Date</Text>
            <DatePicker value={poDate} onChange={d => d && setPoDate(d)} style={{ width: '100%' }} />
          </Col>
          <Col span={5}>
            <Text type="secondary">Expected Date</Text>
            <DatePicker value={poExpectedDate} onChange={setPoExpectedDate} style={{ width: '100%' }} />
          </Col>
          <Col span={4}>
            <Text type="secondary">Auto-Approve</Text><br />
            <Switch checked={poAutoApprove} onChange={setPoAutoApprove} style={{ marginTop: 4 }} />
          </Col>
        </Row>
        <Table
          rowKey="itemId"
          size="small"
          pagination={false}
          dataSource={poLines}
          columns={[
            { title: 'Item', dataIndex: 'itemName' },
            { title: 'Unprocured Qty', dataIndex: 'pendingQty', width: 120 },
            {
              title: 'Order Qty',
              dataIndex: 'qty',
              width: 120,
              render: (v: number, r: any) => (
                <InputNumber min={0} value={v} onChange={val => setPoLines(prev => prev.map(x => x.itemId === r.itemId ? { ...x, qty: Number(val || 0) } : x))} />
              ),
            },
            {
              title: 'Purchase Rate',
              dataIndex: 'rate',
              width: 130,
              render: (v: number, r: any) => (
                <InputNumber min={0} value={v} onChange={val => setPoLines(prev => prev.map(x => x.itemId === r.itemId ? { ...x, rate: Number(val || 0) } : x))} />
              ),
            },
          ]}
        />
      </Modal>

      {/* Deliver / Convert to Sale Modal */}
      <Modal
        title={`Deliver & Create Sale from JO-${voucherNo}`}
        open={saleModalOpen}
        onCancel={() => setSaleModalOpen(false)}
        onOk={handleDeliverSale}
        confirmLoading={creatingSale}
        width={760}
        okText="Post Sale & Update Delivery"
      >
        <Space style={{ marginBottom: 16 }} wrap>
          <div>
            <Text type="secondary">Sale Date</Text><br />
            <DatePicker value={saleDate} onChange={d => d && setSaleDate(d)} />
          </div>
          <div>
            <Text type="secondary">Cash Received (Optional)</Text><br />
            <InputNumber min={0} value={saleCashReceipt} onChange={v => setSaleCashReceipt(Number(v || 0))} style={{ width: 160 }} />
          </div>
        </Space>
        <Table
          rowKey="seq"
          size="small"
          pagination={false}
          dataSource={saleLines}
          columns={[
            { title: 'Item', dataIndex: 'itemName' },
            { title: 'Pending Delivery', dataIndex: 'pendingQty', width: 130 },
            {
              title: 'Deliver Qty',
              dataIndex: 'qty',
              width: 120,
              render: (v: number, r: any) => (
                <InputNumber min={0} max={r.pendingQty} value={v} onChange={val => setSaleLines(prev => prev.map(x => x.seq === r.seq ? { ...x, qty: Number(val || 0) } : x))} />
              ),
            },
            {
              title: 'Sale Rate',
              dataIndex: 'rate',
              width: 130,
              render: (v: number, r: any) => (
                <InputNumber min={0} value={v} onChange={val => setSaleLines(prev => prev.map(x => x.seq === r.seq ? { ...x, rate: Number(val || 0) } : x))} />
              ),
            },
          ]}
        />
      </Modal>
    </Space>
  );
};
