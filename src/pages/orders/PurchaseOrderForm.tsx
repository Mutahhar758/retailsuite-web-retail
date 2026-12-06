import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Form, Input, Select, DatePicker, InputNumber, Button, Space, Table,
  Row, Col, Typography, Tag, Divider, Modal, message, Progress, Popconfirm, Alert
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SaveOutlined, ArrowLeftOutlined,
  CheckOutlined, InboxOutlined, DollarOutlined, ProjectOutlined, PrinterOutlined, StopOutlined
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  purchaseOrderService,
  type PurchaseOrderDetail
} from '../../services/purchaseOrderService';
import { getOrderStatusMeta, normalizeOrderStatus } from '../../services/saleOrderService';
import { jobOrderService } from '../../services/jobOrderService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { inventoryService, type Item } from '../../services/inventoryService';
import { useAuthStore } from '../../stores/useAuthStore';
import { useSettingsStore, JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT } from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;

interface EditableLine {
  key: string;
  seq: number;
  itemId: string;
  itemName?: string;
  unitId?: string;
  qty: number;
  receivedQty: number;
  rate: number;
  addLess: number;
  remarks?: string;
}

export const PurchaseOrderForm: React.FC = () => {
  const { voucherNo } = useParams<{ voucherNo?: string }>();
  const isNew = !voucherNo;
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const { permissions, user } = useAuthStore();
  const jobLabel = useSettingsStore(s => s.getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT)) || JOB_ORDER_LABEL_DEFAULT;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<PurchaseOrderDetail | null>(null);
  const [vendors, setVendors] = useState<ChartOfAccountHeadDto[]>([]);
  const [cashBanks, setCashBanks] = useState<ChartOfAccountHeadDto[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [headerDiscount, setHeaderDiscount] = useState<number>(0);

  // Convert to Purchase modal
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [receiveDate, setReceiveDate] = useState(dayjs());
  const [receiveCashPaid, setReceiveCashPaid] = useState<number>(0);
  const [receiveLines, setReceiveLines] = useState<{ seq: number; itemId: string; itemName: string; remainingQty: number; qty: number; rate: number; addLess: number }[]>([]);
  const [receiving, setReceiving] = useState(false);

  // Advance Payment modal
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceForm] = Form.useForm();
  const [recordingAdvance, setRecordingAdvance] = useState(false);

  const canApprove = user?.isOwner || permissions.includes('Permissions.PurchaseOrders.Approve');
  const statusStr = detail ? normalizeOrderStatus(detail.status) : 'Draft';
  const canEdit = isNew || ((statusStr === 'Draft' || statusStr === 'Approved') && (detail?.receivedQty ?? 0) === 0);

  const loadLookups = useCallback(async () => {
    try {
      const [supps, inv, cb] = await Promise.all([
        chartOfAccountService.getSupplierAccounts(),
        inventoryService.getItemsLookup(undefined, true),
        chartOfAccountService.getCashBankAccounts(),
      ]);
      setVendors(supps || []);
      setItems(inv || []);
      setCashBanks(cb || []);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadDetail = useCallback(async () => {
    if (!voucherNo) {
      form.setFieldsValue({ date: dayjs(), discount: 0 });
      setLines([{ key: '1', seq: 1, itemId: '', qty: 1, receivedQty: 0, rate: 0, addLess: 0 }]);
      return;
    }
    setLoading(true);
    try {
      const res = await purchaseOrderService.getDetail(voucherNo);
      setDetail(res);
      setHeaderDiscount(res.discount || 0);
      form.setFieldsValue({
        date: dayjs(res.date),
        accountId: res.accountId,
        expectedDate: res.expectedDate ? dayjs(res.expectedDate) : null,
        referenceNo: res.referenceNo,
        jobOrderVNo: res.jobOrderVNo,
        descr: res.descr,
        discount: res.discount || 0,
        remarks: res.remarks,
      });
      setLines(
        res.lines.map(l => ({
          key: String(l.seq),
          seq: l.seq,
          itemId: l.itemId,
          itemName: l.itemName,
          unitId: l.unitId,
          qty: l.qty,
          receivedQty: l.receivedQty,
          rate: l.rate,
          addLess: l.addLess,
          remarks: l.remarks,
        }))
      );
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to load Purchase Order'));
    } finally {
      setLoading(false);
    }
  }, [voucherNo, form]);

  useEffect(() => {
    loadLookups();
    loadDetail();
  }, [loadLookups, loadDetail]);

  const handleAddLine = () => {
    const nextSeq = lines.length > 0 ? Math.max(...lines.map(l => l.seq)) + 1 : 1;
    setLines([...lines, { key: String(Date.now()), seq: nextSeq, itemId: '', qty: 1, receivedQty: 0, rate: 0, addLess: 0 }]);
  };

  const handleRemoveLine = (key: string) => {
    setLines(lines.filter(l => l.key !== key));
  };

  const updateLine = (key: string, patch: Partial<EditableLine>) => {
    setLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleItemChange = (key: string, itemId: string) => {
    const found = items.find(i => i.id === itemId);
    updateLine(key, {
      itemId,
      itemName: found?.title,
      unitId: found?.defaultUnit || found?.primaryUnit,
      rate: found?.lastPurchaseRate || found?.costRate || found?.opnRate || 0,
    });
  };

  const grossTotal = lines.reduce((sum, l) => sum + (l.qty * l.rate) + (l.addLess || 0), 0);
  const netTotal = grossTotal - (headerDiscount || 0);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const validLines = lines.filter(l => l.itemId && l.qty > 0);
      if (validLines.length === 0) {
        message.error('Please add at least one valid line item');
        return;
      }
      setSaving(true);
      const payload = {
        date: values.date.format('YYYY-MM-DD'),
        accountId: values.accountId,
        expectedDate: values.expectedDate ? values.expectedDate.format('YYYY-MM-DD') : undefined,
        referenceNo: values.referenceNo,
        jobOrderVNo: values.jobOrderVNo || undefined,
        descr: values.descr,
        discount: headerDiscount || 0,
        remarks: values.remarks,
        lines: validLines.map((l, idx) => ({
          seq: idx + 1,
          itemId: l.itemId,
          unitId: l.unitId,
          qty: l.qty,
          rate: l.rate,
          addLess: l.addLess || 0,
          remarks: l.remarks,
        })),
      };

      if (isNew) {
        const createdVNo = await purchaseOrderService.create(payload);
        message.success(`Purchase Order PO-${createdVNo} created`);
        navigate(`/orders/purchase-orders/${createdVNo}`, { replace: true });
      } else {
        await purchaseOrderService.update(voucherNo!, payload);
        message.success(`Purchase Order PO-${voucherNo} updated`);
        loadDetail();
      }
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getApiErrorMessage(err, 'Failed to save Purchase Order'));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!voucherNo) return;
    try {
      await purchaseOrderService.approve(voucherNo);
      message.success(`Purchase Order PO-${voucherNo} approved`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Approval failed'));
    }
  };

  const handleCancel = async () => {
    if (!voucherNo) return;
    try {
      await purchaseOrderService.cancel(voucherNo);
      message.success(`Purchase Order PO-${voucherNo} cancelled`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Cancel failed'));
    }
  };

  const handleClose = async () => {
    if (!voucherNo) return;
    try {
      await purchaseOrderService.close(voucherNo);
      message.success(`Purchase Order PO-${voucherNo} closed`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Close failed'));
    }
  };

  const openReceiveModal = () => {
    if (!detail) return;
    const pending = detail.lines
      .filter(l => l.remainingQty > 0)
      .map(l => ({
        seq: l.seq,
        itemId: l.itemId,
        itemName: l.itemName || l.itemId,
        remainingQty: l.remainingQty,
        qty: l.remainingQty,
        rate: l.rate,
        addLess: l.addLess,
      }));
    setReceiveLines(pending);
    setReceiveDate(dayjs());
    setReceiveCashPaid(0);
    setReceiveModalOpen(true);
  };

  const handleConvertToPurchase = async () => {
    if (!voucherNo) return;
    const toReceive = receiveLines.filter(l => l.qty > 0);
    if (toReceive.length === 0) {
      message.error('Enter at least one quantity > 0');
      return;
    }
    setReceiving(true);
    try {
      const puVNo = await purchaseOrderService.convertToPurchase(voucherNo, {
        date: receiveDate.format('YYYY-MM-DD'),
        cashPaid: receiveCashPaid || 0,
        cashBack: 0,
        lines: toReceive.map(l => ({
          seq: l.seq,
          itemId: l.itemId,
          qty: l.qty,
          rate: l.rate,
          addLess: l.addLess,
        })),
      });
      message.success(`Purchase PU-${puVNo} created from PO-${voucherNo}`);
      setReceiveModalOpen(false);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Goods receipt failed'));
    } finally {
      setReceiving(false);
    }
  };

  const handleRecordAdvance = async () => {
    if (!voucherNo) return;
    try {
      const vals = await advanceForm.validateFields();
      setRecordingAdvance(true);
      const pvNo = await purchaseOrderService.recordAdvance(voucherNo, {
        date: vals.date.format('YYYY-MM-DD'),
        cashBankAccount: vals.cashBankAccount,
        amount: vals.amount,
        remarks: vals.remarks,
      });
      message.success(`Advance Payment PV-${pvNo} recorded`);
      setAdvanceModalOpen(false);
      advanceForm.resetFields();
      loadDetail();
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getApiErrorMessage(err, 'Failed to record advance'));
    } finally {
      setRecordingAdvance(false);
    }
  };

  const handleCreateJobOrder = async () => {
    if (!voucherNo) return;
    try {
      const joVNo = await jobOrderService.createFromPurchaseOrder(voucherNo);
      message.success(`${jobLabel} JO-${joVNo} created`);
      navigate(`/orders/job-orders/${joVNo}`);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to create ${jobLabel}`));
    }
  };

  const lineColumns = [
    { title: '#', width: 45, render: (_: any, __: any, idx: number) => idx + 1 },
    {
      title: 'Item',
      dataIndex: 'itemId',
      width: 280,
      render: (val: string, record: EditableLine) => (
        <Select
          showSearch
          disabled={!canEdit}
          value={val || undefined}
          placeholder="Select item"
          style={{ width: '100%' }}
          optionFilterProp="label"
          onChange={v => handleItemChange(record.key, v)}
          options={items.map(i => ({ label: `${i.title}${i.itemKey ? ` (${i.itemKey})` : ''}`, value: i.id }))}
        />
      ),
    },
    {
      title: 'Order Qty',
      dataIndex: 'qty',
      width: 110,
      render: (val: number, record: EditableLine) => (
        <InputNumber min={0.01} disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { qty: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    ...(!isNew ? [{
      title: 'Received',
      dataIndex: 'receivedQty',
      width: 105,
      render: (val: number, record: EditableLine) => (
        <Tag color={val >= record.qty ? 'green' : val > 0 ? 'orange' : 'default'}>
          {val} / {record.qty}
        </Tag>
      ),
    }] : []),
    {
      title: 'Rate',
      dataIndex: 'rate',
      width: 120,
      render: (val: number, record: EditableLine) => (
        <InputNumber min={0} disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { rate: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    {
      title: 'Add / Less',
      dataIndex: 'addLess',
      width: 110,
      render: (val: number, record: EditableLine) => (
        <InputNumber disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { addLess: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    {
      title: 'Line Total',
      width: 125,
      align: 'right' as const,
      render: (_: any, record: EditableLine) => (
        <Text strong>{((record.qty * record.rate) + (record.addLess || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
      ),
    },
    ...(canEdit ? [{
      title: '',
      width: 50,
      render: (_: any, record: EditableLine) => (
        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleRemoveLine(record.key)} />
      ),
    }] : []),
  ];

  const statusMeta = getOrderStatusMeta(detail?.status);

  return (
    <Card loading={loading}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/orders/purchase-orders')} />
          <div>
            <Space>
              <Title level={4} style={{ margin: 0 }}>
                {isNew ? 'New Purchase Order' : `Purchase Order PO-${voucherNo}`}
              </Title>
              {!isNew && <Tag color={statusMeta.color}>{statusMeta.label}</Tag>}
              {detail?.jobOrderVNo && (
                <Tag color="geekblue" style={{ cursor: 'pointer' }} onClick={() => navigate(`/orders/job-orders/${detail.jobOrderVNo}`)}>
                  {jobLabel}: JO-{detail.jobOrderVNo}
                </Tag>
              )}
            </Space>
            {detail?.approvedBy && (
              <div><Text type="secondary" style={{ fontSize: 12 }}>Approved by {detail.approvedBy} on {dayjs(detail.approvedOn).format('DD-MMM-YYYY HH:mm')}</Text></div>
            )}
          </div>
        </Space>

        <Space wrap>
          {!isNew && <Button icon={<PrinterOutlined />} onClick={() => window.print()}>Print</Button>}
          {!isNew && statusStr === 'Draft' && canApprove && (
            <Popconfirm title="Approve this Purchase Order?" onConfirm={handleApprove}>
              <Button type="primary" icon={<CheckOutlined />}>Approve</Button>
            </Popconfirm>
          )}
          {!isNew && (statusStr === 'Approved' || statusStr === 'PartiallyFulfilled') && (
            <Button type="primary" icon={<InboxOutlined />} onClick={openReceiveModal}>
              Receive Goods (Create Purchase)
            </Button>
          )}
          {!isNew && !detail?.jobOrderVNo && statusStr !== 'Cancelled' && (
            <Button icon={<ProjectOutlined />} onClick={handleCreateJobOrder}>
              Create {jobLabel}
            </Button>
          )}
          {!isNew && statusStr !== 'Cancelled' && statusStr !== 'Closed' && (
            <Button icon={<DollarOutlined />} onClick={() => { advanceForm.setFieldsValue({ date: dayjs() }); setAdvanceModalOpen(true); }}>
              Record Advance
            </Button>
          )}
          {!isNew && statusStr === 'PartiallyFulfilled' && (
            <Popconfirm title="Close remaining quantities?" onConfirm={handleClose}>
              <Button>Close PO</Button>
            </Popconfirm>
          )}
          {!isNew && (statusStr === 'Draft' || statusStr === 'Approved') && (detail?.receivedQty ?? 0) === 0 && (
            <Popconfirm title="Cancel this Purchase Order?" onConfirm={handleCancel}>
              <Button danger icon={<StopOutlined />}>Cancel</Button>
            </Popconfirm>
          )}
          {canEdit && (
            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
              Save
            </Button>
          )}
        </Space>
      </div>

      {!isNew && detail && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            <Space size="large" wrap>
              <span>Goods Received: <strong>{detail.receivedQty} / {detail.totalQty}</strong> ({detail.fulfillmentPercent}%)</span>
              <div style={{ width: 160 }}><Progress percent={detail.fulfillmentPercent} size="small" style={{ margin: 0 }} /></div>
              {detail.advanceAmount > 0 && (
                <span>Advance Paid: <strong>{detail.advanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (PV: {detail.advanceVoucherNo})</span>
              )}
            </Space>
          }
        />
      )}

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="date" label="PO Date" rules={[{ required: true }]}>
              <DatePicker disabled={!canEdit} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16} md={8}>
            <Form.Item name="accountId" label="Vendor" rules={[{ required: true, message: 'Select a vendor' }]}>
              <Select
                showSearch
                disabled={!canEdit}
                placeholder="Select vendor"
                optionFilterProp="label"
                options={vendors.map(v => ({ label: `${v.title} (${v.account})`, value: v.account }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="expectedDate" label="Expected Receipt">
              <DatePicker disabled={!canEdit} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16} md={6}>
            <Form.Item name="referenceNo" label="Vendor Quote / Ref #">
              <Input disabled={!canEdit} placeholder="Optional reference" />
            </Form.Item>
          </Col>
        </Row>

        <Table
          rowKey="key"
          dataSource={lines}
          columns={lineColumns}
          pagination={false}
          size="small"
          scroll={{ x: 850 }}
        />

        {canEdit && (
          <Button type="dashed" icon={<PlusOutlined />} onClick={handleAddLine} style={{ marginTop: 12 }}>
            Add Item Line
          </Button>
        )}

        <Divider />

        <Row gutter={16}>
          <Col xs={24} md={14}>
            <Form.Item name="remarks" label="Remarks / Terms">
              <Input.TextArea rows={3} disabled={!canEdit} placeholder="Supplier terms, shipping notes..." />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Card size="small" style={{ background: 'rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text>Gross Total:</Text>
                <Text strong>{grossTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text>Discount:</Text>
                <InputNumber
                  min={0}
                  disabled={!canEdit}
                  value={headerDiscount}
                  onChange={v => setHeaderDiscount(Number(v || 0))}
                  style={{ width: 130 }}
                />
              </div>
              <Divider style={{ margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <Title level={5} style={{ margin: 0 }}>Net PO Amount:</Title>
                <Title level={5} style={{ margin: 0 }}>{netTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Title>
              </div>
            </Card>
          </Col>
        </Row>
      </Form>

      {!isNew && detail && detail.linkedPurchases.length > 0 && (
        <>
          <Divider titlePlacement="start">Goods Received (Purchases)</Divider>
          <Table
            rowKey="vNo"
            size="small"
            pagination={false}
            dataSource={detail.linkedPurchases}
            columns={[
              { title: 'Purchase Voucher', dataIndex: 'vNo', render: (v: string) => <Button type="link" style={{ padding: 0 }} onClick={() => navigate(`/daily-entries/purchase/${v}`)}>PU-{v}</Button> },
              { title: 'Date', dataIndex: 'date', render: (d: string) => dayjs(d).format('DD-MMM-YYYY') },
              { title: 'Amount', dataIndex: 'amount', align: 'right' as const, render: (a: number) => a.toLocaleString(undefined, { minimumFractionDigits: 2 }) },
            ]}
          />
        </>
      )}

      {/* Receive Goods Modal */}
      <Modal
        title={`Receive Goods from PO-${voucherNo} (Partial or Full)`}
        open={receiveModalOpen}
        onCancel={() => setReceiveModalOpen(false)}
        onOk={handleConvertToPurchase}
        confirmLoading={receiving}
        width={760}
        okText="Post Purchase Voucher"
      >
        <Space style={{ marginBottom: 16 }} wrap>
          <div>
            <Text type="secondary">Purchase Date</Text><br />
            <DatePicker value={receiveDate} onChange={d => d && setReceiveDate(d)} />
          </div>
          <div>
            <Text type="secondary">Cash Paid (Optional)</Text><br />
            <InputNumber min={0} value={receiveCashPaid} onChange={v => setReceiveCashPaid(Number(v || 0))} style={{ width: 160 }} />
          </div>
        </Space>
        <Table
          rowKey="seq"
          size="small"
          pagination={false}
          dataSource={receiveLines}
          columns={[
            { title: 'Item', dataIndex: 'itemName' },
            { title: 'Remaining', dataIndex: 'remainingQty', width: 100 },
            {
              title: 'Receive Qty',
              dataIndex: 'qty',
              width: 130,
              render: (val: number, rec: any) => (
                <InputNumber
                  min={0}
                  max={rec.remainingQty}
                  value={val}
                  onChange={v => setReceiveLines(prev => prev.map(l => l.seq === rec.seq ? { ...l, qty: Number(v || 0) } : l))}
                />
              ),
            },
            {
              title: 'Rate',
              dataIndex: 'rate',
              width: 120,
              render: (val: number, rec: any) => (
                <InputNumber
                  min={0}
                  value={val}
                  onChange={v => setReceiveLines(prev => prev.map(l => l.seq === rec.seq ? { ...l, rate: Number(v || 0) } : l))}
                />
              ),
            },
          ]}
        />
      </Modal>

      {/* Record Advance Payment Modal */}
      <Modal
        title={`Record Advance Payment for PO-${voucherNo}`}
        open={advanceModalOpen}
        onCancel={() => setAdvanceModalOpen(false)}
        onOk={handleRecordAdvance}
        confirmLoading={recordingAdvance}
        okText="Post Payment Voucher"
      >
        <Form form={advanceForm} layout="vertical">
          <Form.Item name="date" label="Date" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="cashBankAccount" label="Cash / Bank Account" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={cashBanks.map(a => ({ label: `${a.title} (${a.account})`, value: a.account }))}
            />
          </Form.Item>
          <Form.Item name="amount" label="Advance Amount" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remarks" label="Remarks">
            <Input placeholder={`Advance against PO-${voucherNo}`} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};
