import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Form, Input, Select, DatePicker, InputNumber, Button, Space, Table,
  Row, Col, Typography, Tag, Divider, Modal, message, Progress, Popconfirm, Alert
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SaveOutlined, ArrowLeftOutlined,
  CheckOutlined, ShoppingCartOutlined, DollarOutlined, ProjectOutlined,
  PrinterOutlined, StopOutlined
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  saleOrderService,
  getOrderStatusMeta,
  normalizeOrderStatus,
  type SaleOrderDetail
} from '../../services/saleOrderService';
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
  fulfilledQty: number;
  grossRate: number;
  discount: number;
  carriage: number;
  remarks?: string;
}

export const SaleOrderForm: React.FC = () => {
  const { voucherNo } = useParams<{ voucherNo?: string }>();
  const isNew = !voucherNo;
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const { permissions, user } = useAuthStore();
  const jobLabel = useSettingsStore(s => s.getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT)) || JOB_ORDER_LABEL_DEFAULT;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<SaleOrderDetail | null>(null);
  const [customers, setCustomers] = useState<ChartOfAccountHeadDto[]>([]);
  const [cashBanks, setCashBanks] = useState<ChartOfAccountHeadDto[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [headerDiscount, setHeaderDiscount] = useState<number>(0);

  // Convert to Sale modal
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [convertDate, setConvertDate] = useState(dayjs());
  const [convertCashReceipt, setConvertCashReceipt] = useState<number>(0);
  const [convertLines, setConvertLines] = useState<{ seq: number; itemId: string; itemName: string; remainingQty: number; qty: number; rate: number; discount: number; carriage: number }[]>([]);
  const [converting, setConverting] = useState(false);

  // Advance Receipt modal
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceForm] = Form.useForm();
  const [recordingAdvance, setRecordingAdvance] = useState(false);

  const canApprove = user?.isOwner || permissions.includes('Permissions.SaleOrders.Approve');
  const statusStr = detail ? normalizeOrderStatus(detail.status) : 'Draft';
  const canEdit = isNew || ((statusStr === 'Draft' || statusStr === 'Approved') && (detail?.fulfilledQty ?? 0) === 0);

  const loadLookups = useCallback(async () => {
    try {
      const [custs, inv, cb] = await Promise.all([
        chartOfAccountService.getCustomerAccounts(),
        inventoryService.getItemsLookup(undefined, false),
        chartOfAccountService.getCashBankAccounts(),
      ]);
      setCustomers(custs || []);
      setItems(inv || []);
      setCashBanks(cb || []);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadDetail = useCallback(async () => {
    if (!voucherNo) {
      form.setFieldsValue({ date: dayjs(), discount: 0 });
      setLines([{ key: '1', seq: 1, itemId: '', qty: 1, fulfilledQty: 0, grossRate: 0, discount: 0, carriage: 0 }]);
      return;
    }
    setLoading(true);
    try {
      const res = await saleOrderService.getDetail(voucherNo);
      setDetail(res);
      setHeaderDiscount(res.discount || 0);
      form.setFieldsValue({
        date: dayjs(res.date),
        accountId: res.accountId,
        expectedDeliveryDate: res.expectedDeliveryDate ? dayjs(res.expectedDeliveryDate) : null,
        referenceNo: res.referenceNo,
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
          fulfilledQty: l.fulfilledQty,
          grossRate: l.grossRate,
          discount: l.discount,
          carriage: l.carriage,
          remarks: l.remarks,
        }))
      );
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to load Sale Order'));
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
    setLines([...lines, { key: String(Date.now()), seq: nextSeq, itemId: '', qty: 1, fulfilledQty: 0, grossRate: 0, discount: 0, carriage: 0 }]);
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
      grossRate: found?.priRate || 0,
    });
  };

  const grossTotal = lines.reduce((sum, l) => sum + (l.qty * l.grossRate) + (l.carriage || 0), 0);
  const lineDiscountTotal = lines.reduce((sum, l) => sum + (l.discount || 0), 0);
  const netTotal = grossTotal - lineDiscountTotal - (headerDiscount || 0);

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
        expectedDeliveryDate: values.expectedDeliveryDate ? values.expectedDeliveryDate.format('YYYY-MM-DD') : undefined,
        referenceNo: values.referenceNo,
        descr: values.descr,
        discount: headerDiscount || 0,
        remarks: values.remarks,
        lines: validLines.map((l, idx) => ({
          seq: idx + 1,
          itemId: l.itemId,
          unitId: l.unitId,
          qty: l.qty,
          grossRate: l.grossRate,
          discount: l.discount || 0,
          carriage: l.carriage || 0,
          remarks: l.remarks,
        })),
      };

      if (isNew) {
        const createdVNo = await saleOrderService.create(payload);
        message.success(`Sale Order SO-${createdVNo} created`);
        navigate(`/orders/sale-orders/${createdVNo}`, { replace: true });
      } else {
        await saleOrderService.update(voucherNo!, payload);
        message.success(`Sale Order SO-${voucherNo} updated`);
        loadDetail();
      }
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getApiErrorMessage(err, 'Failed to save Sale Order'));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!voucherNo) return;
    try {
      await saleOrderService.approve(voucherNo);
      message.success(`Sale Order SO-${voucherNo} approved`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Approval failed'));
    }
  };

  const handleCancel = async () => {
    if (!voucherNo) return;
    try {
      await saleOrderService.cancel(voucherNo);
      message.success(`Sale Order SO-${voucherNo} cancelled`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Cancel failed'));
    }
  };

  const handleClose = async () => {
    if (!voucherNo) return;
    try {
      await saleOrderService.close(voucherNo);
      message.success(`Sale Order SO-${voucherNo} closed`);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Close failed'));
    }
  };

  const openConvertModal = () => {
    if (!detail) return;
    const pending = detail.lines
      .filter(l => l.remainingQty > 0)
      .map(l => ({
        seq: l.seq,
        itemId: l.itemId,
        itemName: l.itemName || l.itemId,
        remainingQty: l.remainingQty,
        qty: l.remainingQty,
        rate: l.grossRate,
        discount: l.discount,
        carriage: l.carriage,
      }));
    setConvertLines(pending);
    setConvertDate(dayjs());
    setConvertCashReceipt(0);
    setConvertModalOpen(true);
  };

  const handleConvertToSale = async () => {
    if (!voucherNo) return;
    const toConvert = convertLines.filter(l => l.qty > 0);
    if (toConvert.length === 0) {
      message.error('Enter at least one quantity > 0');
      return;
    }
    setConverting(true);
    try {
      const saleVNo = await saleOrderService.convertToSale(voucherNo, {
        date: convertDate.format('YYYY-MM-DD'),
        cashReceipt: convertCashReceipt || 0,
        cashBack: 0,
        lines: toConvert.map(l => ({
          seq: l.seq,
          itemId: l.itemId,
          qty: l.qty,
          rate: l.rate,
          discount: l.discount,
          carriage: l.carriage,
        })),
      });
      message.success(`Sale SL-${saleVNo} created from SO-${voucherNo}`);
      setConvertModalOpen(false);
      loadDetail();
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Conversion failed'));
    } finally {
      setConverting(false);
    }
  };

  const handleRecordAdvance = async () => {
    if (!voucherNo) return;
    try {
      const vals = await advanceForm.validateFields();
      setRecordingAdvance(true);
      const rvNo = await saleOrderService.recordAdvance(voucherNo, {
        date: vals.date.format('YYYY-MM-DD'),
        cashBankAccount: vals.cashBankAccount,
        amount: vals.amount,
        remarks: vals.remarks,
      });
      message.success(`Advance Receipt RV-${rvNo} recorded`);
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
      const joVNo = await jobOrderService.createFromSaleOrder(voucherNo);
      message.success(`${jobLabel} JO-${joVNo} created`);
      navigate(`/orders/job-orders/${joVNo}`);
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to create ${jobLabel}`));
    }
  };

  const lineColumns = [
    {
      title: '#',
      width: 45,
      render: (_: any, __: any, idx: number) => idx + 1,
    },
    {
      title: 'Item',
      dataIndex: 'itemId',
      width: 260,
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
      title: 'Fulfilled',
      dataIndex: 'fulfilledQty',
      width: 100,
      render: (val: number, record: EditableLine) => (
        <Tag color={val >= record.qty ? 'green' : val > 0 ? 'orange' : 'default'}>
          {val} / {record.qty}
        </Tag>
      ),
    }] : []),
    {
      title: 'Rate',
      dataIndex: 'grossRate',
      width: 120,
      render: (val: number, record: EditableLine) => (
        <InputNumber min={0} disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { grossRate: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    {
      title: 'Discount',
      dataIndex: 'discount',
      width: 105,
      render: (val: number, record: EditableLine) => (
        <InputNumber min={0} disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { discount: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    {
      title: 'Carriage',
      dataIndex: 'carriage',
      width: 105,
      render: (val: number, record: EditableLine) => (
        <InputNumber min={0} disabled={!canEdit} value={val} onChange={v => updateLine(record.key, { carriage: Number(v || 0) })} style={{ width: '100%' }} />
      ),
    },
    {
      title: 'Line Total',
      width: 120,
      align: 'right' as const,
      render: (_: any, record: EditableLine) => (
        <Text strong>{((record.qty * record.grossRate) + (record.carriage || 0) - (record.discount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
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
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/orders/sale-orders')} />
          <div>
            <Space>
              <Title level={4} style={{ margin: 0 }}>
                {isNew ? 'New Sale Order' : `Sale Order SO-${voucherNo}`}
              </Title>
              {!isNew && <Tag color={statusMeta.color}>{statusMeta.label}</Tag>}
              {detail?.linkedJobOrderVNo && (
                <Tag color="geekblue" style={{ cursor: 'pointer' }} onClick={() => navigate(`/orders/job-orders/${detail.linkedJobOrderVNo}`)}>
                  {jobLabel}: JO-{detail.linkedJobOrderVNo}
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
            <Popconfirm title="Approve this Sale Order?" onConfirm={handleApprove}>
              <Button type="primary" icon={<CheckOutlined />}>Approve</Button>
            </Popconfirm>
          )}
          {!isNew && (statusStr === 'Approved' || statusStr === 'PartiallyFulfilled') && (
            <Button type="primary" icon={<ShoppingCartOutlined />} onClick={openConvertModal}>
              Convert to Sale
            </Button>
          )}
          {!isNew && !detail?.linkedJobOrderVNo && statusStr !== 'Cancelled' && (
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
              <Button>Close Order</Button>
            </Popconfirm>
          )}
          {!isNew && (statusStr === 'Draft' || statusStr === 'Approved') && (detail?.fulfilledQty ?? 0) === 0 && (
            <Popconfirm title="Cancel this Sale Order?" onConfirm={handleCancel}>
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
              <span>Fulfillment: <strong>{detail.fulfilledQty} / {detail.totalQty}</strong> ({detail.fulfillmentPercent}%)</span>
              <div style={{ width: 160 }}><Progress percent={detail.fulfillmentPercent} size="small" style={{ margin: 0 }} /></div>
              {detail.advanceAmount > 0 && (
                <span>Advance Received: <strong>{detail.advanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (RV: {detail.advanceVoucherNo})</span>
              )}
            </Space>
          }
        />
      )}

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="date" label="Order Date" rules={[{ required: true }]}>
              <DatePicker disabled={!canEdit} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16} md={8}>
            <Form.Item name="accountId" label="Customer" rules={[{ required: true, message: 'Select a customer' }]}>
              <Select
                showSearch
                disabled={!canEdit}
                placeholder="Select customer"
                optionFilterProp="label"
                options={customers.map(c => ({ label: `${c.title} (${c.account})`, value: c.account }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="expectedDeliveryDate" label="Expected Delivery">
              <DatePicker disabled={!canEdit} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16} md={6}>
            <Form.Item name="referenceNo" label="Customer PO / Ref #">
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
              <Input.TextArea rows={3} disabled={!canEdit} placeholder="Delivery instructions, payment terms, notes..." />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Card size="small" style={{ background: 'rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text>Gross Total:</Text>
                <Text strong>{grossTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text>Line Discounts:</Text>
                <Text>{lineDiscountTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text>Extra Discount:</Text>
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
                <Title level={5} style={{ margin: 0 }}>Net Order Amount:</Title>
                <Title level={5} style={{ margin: 0 }}>{netTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Title>
              </div>
            </Card>
          </Col>
        </Row>
      </Form>

      {!isNew && detail && detail.linkedSales.length > 0 && (
        <>
          <Divider titlePlacement="start">Converted Sales (Deliveries)</Divider>
          <Table
            rowKey="vNo"
            size="small"
            pagination={false}
            dataSource={detail.linkedSales}
            columns={[
              { title: 'Sale Voucher', dataIndex: 'vNo', render: (v: string) => <Button type="link" style={{ padding: 0 }} onClick={() => navigate(`/daily-entries/sale/${v}`)}>SL-{v}</Button> },
              { title: 'Date', dataIndex: 'date', render: (d: string) => dayjs(d).format('DD-MMM-YYYY') },
              { title: 'Amount', dataIndex: 'amount', align: 'right' as const, render: (a: number) => a.toLocaleString(undefined, { minimumFractionDigits: 2 }) },
            ]}
          />
        </>
      )}

      {/* Convert to Sale Modal */}
      <Modal
        title={`Convert SO-${voucherNo} to Sale (Partial or Full)`}
        open={convertModalOpen}
        onCancel={() => setConvertModalOpen(false)}
        onOk={handleConvertToSale}
        confirmLoading={converting}
        width={760}
        okText="Create Sale Voucher"
      >
        <Space style={{ marginBottom: 16 }} wrap>
          <div>
            <Text type="secondary">Sale Date</Text><br />
            <DatePicker value={convertDate} onChange={d => d && setConvertDate(d)} />
          </div>
          <div>
            <Text type="secondary">Cash Received (Optional)</Text><br />
            <InputNumber min={0} value={convertCashReceipt} onChange={v => setConvertCashReceipt(Number(v || 0))} style={{ width: 160 }} />
          </div>
        </Space>
        <Table
          rowKey="seq"
          size="small"
          pagination={false}
          dataSource={convertLines}
          columns={[
            { title: 'Item', dataIndex: 'itemName' },
            { title: 'Remaining', dataIndex: 'remainingQty', width: 100 },
            {
              title: 'Deliver Qty',
              dataIndex: 'qty',
              width: 130,
              render: (val: number, rec: any) => (
                <InputNumber
                  min={0}
                  max={rec.remainingQty}
                  value={val}
                  onChange={v => setConvertLines(prev => prev.map(l => l.seq === rec.seq ? { ...l, qty: Number(v || 0) } : l))}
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
                  onChange={v => setConvertLines(prev => prev.map(l => l.seq === rec.seq ? { ...l, rate: Number(v || 0) } : l))}
                />
              ),
            },
          ]}
        />
      </Modal>

      {/* Record Advance Receipt Modal */}
      <Modal
        title={`Record Advance Receipt for SO-${voucherNo}`}
        open={advanceModalOpen}
        onCancel={() => setAdvanceModalOpen(false)}
        onOk={handleRecordAdvance}
        confirmLoading={recordingAdvance}
        okText="Post Receipt Voucher"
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
            <Input placeholder={`Advance against SO-${voucherNo}`} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};
