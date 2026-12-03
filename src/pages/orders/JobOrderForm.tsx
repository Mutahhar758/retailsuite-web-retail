import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Card, Form, Input, Select, DatePicker, InputNumber, Button, Space, Table,
  Row, Col, Typography, Divider, message
} from 'antd';
import { PlusOutlined, DeleteOutlined, SaveOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { jobOrderService } from '../../services/jobOrderService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { inventoryService, type Item } from '../../services/inventoryService';
import { hrInfoService, type HRInfoResponse } from '../../services/hrInfoService';
import {
  useSettingsStore,
  JOB_ORDER_LABEL_KEY,
  JOB_ORDER_LABEL_DEFAULT,
  JOB_ORDER_STAGES_KEY,
  DEFAULT_JOB_ORDER_STAGES
} from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;

interface EditableItem {
  key: string;
  seq: number;
  itemId: string;
  unitId?: string;
  orderedQty: number;
  saleRate: number;
  estimatedCostRate: number;
  remarks?: string;
}

interface EditableExpense {
  key: string;
  seq: number;
  title: string;
  expenseAccountId?: string;
  amount: number;
  voucherNo?: string;
  remarks?: string;
}

export const JobOrderForm: React.FC = () => {
  const { voucherNo } = useParams<{ voucherNo?: string }>();
  const isNew = !voucherNo;
  const navigate = useNavigate();
  const [form] = Form.useForm();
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
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState<ChartOfAccountHeadDto[]>([]);
  const [detailAccounts, setDetailAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [employees, setEmployees] = useState<HRInfoResponse[]>([]);
  const [inventoryItems, setInventoryItems] = useState<Item[]>([]);
  const [items, setItems] = useState<EditableItem[]>([]);
  const [expenses, setExpenses] = useState<EditableExpense[]>([]);

  const loadLookups = useCallback(async () => {
    try {
      const [custs, inv, hrs, accs] = await Promise.all([
        chartOfAccountService.getCustomerAccounts(),
        inventoryService.getItemsLookup(undefined, true),
        hrInfoService.getHRInfos(),
        chartOfAccountService.getDetailAccounts(),
      ]);
      setCustomers(custs || []);
      setInventoryItems(inv || []);
      setEmployees(hrs || []);
      setDetailAccounts(accs || []);
    } catch {
      // handled
    }
  }, []);

  const loadDetail = useCallback(async () => {
    if (!voucherNo) {
      form.setFieldsValue({
        date: dayjs(),
        startDate: dayjs(),
        priority: 'Normal',
        currentStage: stages[0] || 'Order Confirmed',
      });
      setItems([{ key: '1', seq: 1, itemId: '', orderedQty: 1, saleRate: 0, estimatedCostRate: 0 }]);
      setExpenses([]);
      return;
    }
    setLoading(true);
    try {
      const res = await jobOrderService.getDetail(voucherNo);
      form.setFieldsValue({
        date: dayjs(res.date),
        title: res.title,
        customerAccountId: res.customerAccountId,
        saleOrderVNo: res.saleOrderVNo,
        assignedToHrId: res.assignedToHrId,
        priority: String(res.priority),
        startDate: res.startDate ? dayjs(res.startDate) : null,
        targetDeliveryDate: res.targetDeliveryDate ? dayjs(res.targetDeliveryDate) : null,
        currentStage: res.currentStage,
        remarks: res.remarks,
      });
      setItems(
        res.items.map(i => ({
          key: String(i.seq),
          seq: i.seq,
          itemId: i.itemId,
          unitId: i.unitId,
          orderedQty: i.orderedQty,
          saleRate: i.saleRate,
          estimatedCostRate: i.estimatedCostRate,
          remarks: i.remarks,
        }))
      );
      setExpenses(
        res.expenses.map(e => ({
          key: String(e.seq),
          seq: e.seq,
          title: e.title,
          expenseAccountId: e.expenseAccountId,
          amount: e.amount,
          voucherNo: e.voucherNo,
          remarks: e.remarks,
        }))
      );
    } catch (err: any) {
      message.error(getApiErrorMessage(err, `Failed to load ${jobLabel}`));
    } finally {
      setLoading(false);
    }
  }, [voucherNo, form, stages, jobLabel]);

  useEffect(() => {
    loadLookups();
    loadDetail();
  }, [loadLookups, loadDetail]);

  const handleItemSelect = (key: string, itemId: string) => {
    const found = inventoryItems.find(i => i.id === itemId);
    setItems(prev => prev.map(l => l.key === key ? {
      ...l,
      itemId,
      unitId: found?.defaultUnit || found?.primaryUnit,
      saleRate: found?.priRate || 0,
      estimatedCostRate: found?.lastPurchaseRate || found?.costRate || 0,
    } : l));
  };

  const handleSave = async () => {
    try {
      const vals = await form.validateFields();
      const validItems = items.filter(i => i.itemId && i.orderedQty > 0);
      setSaving(true);
      const payload = {
        date: vals.date.format('YYYY-MM-DD'),
        title: vals.title,
        customerAccountId: vals.customerAccountId,
        saleOrderVNo: vals.saleOrderVNo || undefined,
        assignedToHrId: vals.assignedToHrId,
        priority: vals.priority || 'Normal',
        startDate: vals.startDate ? vals.startDate.format('YYYY-MM-DD') : undefined,
        targetDeliveryDate: vals.targetDeliveryDate ? vals.targetDeliveryDate.format('YYYY-MM-DD') : undefined,
        currentStage: vals.currentStage,
        remarks: vals.remarks,
        items: validItems.map((i, idx) => ({
          seq: idx + 1,
          itemId: i.itemId,
          unitId: i.unitId,
          orderedQty: i.orderedQty,
          saleRate: i.saleRate,
          estimatedCostRate: i.estimatedCostRate,
          remarks: i.remarks,
        })),
        expenses: expenses.filter(e => e.title && e.amount > 0).map((e, idx) => ({
          seq: idx + 1,
          title: e.title,
          expenseAccountId: e.expenseAccountId,
          amount: e.amount,
          voucherNo: e.voucherNo,
          remarks: e.remarks,
        })),
      };

      if (isNew) {
        const createdVNo = await jobOrderService.create(payload);
        message.success(`${jobLabel} JO-${createdVNo} created`);
        navigate(`/orders/job-orders/${createdVNo}`, { replace: true });
      } else {
        await jobOrderService.update(voucherNo!, payload);
        message.success(`${jobLabel} JO-${voucherNo} updated`);
        navigate(`/orders/job-orders/${voucherNo}`, { replace: true });
      }
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getApiErrorMessage(err, `Failed to save ${jobLabel}`));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card loading={loading}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/orders/job-orders' : `/orders/job-orders/${voucherNo}`)} />
          <Title level={4} style={{ margin: 0 }}>
            {isNew ? `New ${jobLabel}` : `Edit ${jobLabel} JO-${voucherNo}`}
          </Title>
        </Space>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
          Save {jobLabel}
        </Button>
      </div>

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col xs={24} md={10}>
            <Form.Item name="title" label="Job Title / Description" rules={[{ required: true, message: 'Enter job title' }]}>
              <Input placeholder="e.g., Custom Order Fulfillment for Acme Corp" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={7}>
            <Form.Item name="customerAccountId" label="Customer">
              <Select
                showSearch
                allowClear
                placeholder="Select customer"
                optionFilterProp="label"
                options={customers.map(c => ({ label: `${c.title} (${c.account})`, value: c.account }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={7}>
            <Form.Item name="assignedToHrId" label="Assigned Staff / Lead">
              <Select
                showSearch
                allowClear
                placeholder="Select employee"
                optionFilterProp="label"
                options={employees.map(e => ({ label: `${e.name}${e.designation ? ` (${e.designation})` : ''}`, value: e.id }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="date" label="Job Date" rules={[{ required: true }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} md={5}>
            <Form.Item name="targetDeliveryDate" label="Target Delivery Date">
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} md={4}>
            <Form.Item name="priority" label="Priority">
              <Select
                options={[
                  { label: 'Low', value: 'Low' },
                  { label: 'Normal', value: 'Normal' },
                  { label: 'High', value: 'High' },
                  { label: 'Urgent', value: 'Urgent' },
                ]}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={5}>
            <Form.Item name="currentStage" label="Initial Stage">
              <Select options={stages.map(s => ({ label: s, value: s }))} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={5}>
            <Form.Item name="saleOrderVNo" label="Linked Sale Order #">
              <Input placeholder="Optional SO #" disabled={!isNew} />
            </Form.Item>
          </Col>
        </Row>

        <Divider titlePlacement="start">Items to Fulfill</Divider>
        <Table
          rowKey="key"
          size="small"
          pagination={false}
          dataSource={items}
          columns={[
            { title: '#', width: 45, render: (_: any, __: any, i: number) => i + 1 },
            {
              title: 'Item',
              dataIndex: 'itemId',
              width: 280,
              render: (val: string, rec: EditableItem) => (
                <Select
                  showSearch
                  value={val || undefined}
                  placeholder="Select item"
                  style={{ width: '100%' }}
                  optionFilterProp="label"
                  onChange={v => handleItemSelect(rec.key, v)}
                  options={inventoryItems.map(i => ({ label: `${i.title}${i.itemKey ? ` (${i.itemKey})` : ''}`, value: i.id }))}
                />
              ),
            },
            {
              title: 'Ordered Qty',
              dataIndex: 'orderedQty',
              width: 115,
              render: (val: number, rec: EditableItem) => (
                <InputNumber min={0.01} value={val} onChange={v => setItems(prev => prev.map(l => l.key === rec.key ? { ...l, orderedQty: Number(v || 0) } : l))} style={{ width: '100%' }} />
              ),
            },
            {
              title: 'Sale Rate',
              dataIndex: 'saleRate',
              width: 120,
              render: (val: number, rec: EditableItem) => (
                <InputNumber min={0} value={val} onChange={v => setItems(prev => prev.map(l => l.key === rec.key ? { ...l, saleRate: Number(v || 0) } : l))} style={{ width: '100%' }} />
              ),
            },
            {
              title: 'Est. Cost Rate',
              dataIndex: 'estimatedCostRate',
              width: 125,
              render: (val: number, rec: EditableItem) => (
                <InputNumber min={0} value={val} onChange={v => setItems(prev => prev.map(l => l.key === rec.key ? { ...l, estimatedCostRate: Number(v || 0) } : l))} style={{ width: '100%' }} />
              ),
            },
            {
              title: 'Remarks',
              dataIndex: 'remarks',
              render: (val: string, rec: EditableItem) => (
                <Input value={val} onChange={e => setItems(prev => prev.map(l => l.key === rec.key ? { ...l, remarks: e.target.value } : l))} />
              ),
            },
            {
              title: '',
              width: 45,
              render: (_: any, rec: EditableItem) => (
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => setItems(prev => prev.filter(l => l.key !== rec.key))} />
              ),
            },
          ]}
        />
        <Button
          type="dashed"
          icon={<PlusOutlined />}
          style={{ marginTop: 10 }}
          onClick={() => setItems([...items, { key: String(Date.now()), seq: items.length + 1, itemId: '', orderedQty: 1, saleRate: 0, estimatedCostRate: 0 }])}
        >
          Add Item
        </Button>

        <Divider titlePlacement="start">Job Expenses / Services (Optional)</Divider>
        <Table
          rowKey="key"
          size="small"
          pagination={false}
          dataSource={expenses}
          locale={{ emptyText: <Text type="secondary">No additional job expenses (freight, labor, handling, etc.)</Text> }}
          columns={[
            {
              title: 'Expense / Service Title',
              dataIndex: 'title',
              render: (val: string, rec: EditableExpense) => (
                <Input value={val} placeholder="e.g., Freight, Packaging, Labor" onChange={e => setExpenses(prev => prev.map(x => x.key === rec.key ? { ...x, title: e.target.value } : x))} />
              ),
            },
            {
              title: 'Expense Account',
              dataIndex: 'expenseAccountId',
              width: 240,
              render: (val: string, rec: EditableExpense) => (
                <Select
                  showSearch
                  allowClear
                  value={val || undefined}
                  style={{ width: '100%' }}
                  optionFilterProp="label"
                  onChange={v => setExpenses(prev => prev.map(x => x.key === rec.key ? { ...x, expenseAccountId: v } : x))}
                  options={detailAccounts.map(a => ({ label: `${a.title} (${a.account})`, value: a.account }))}
                />
              ),
            },
            {
              title: 'Amount',
              dataIndex: 'amount',
              width: 130,
              render: (val: number, rec: EditableExpense) => (
                <InputNumber min={0} value={val} style={{ width: '100%' }} onChange={v => setExpenses(prev => prev.map(x => x.key === rec.key ? { ...x, amount: Number(v || 0) } : x))} />
              ),
            },
            {
              title: '',
              width: 45,
              render: (_: any, rec: EditableExpense) => (
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => setExpenses(prev => prev.filter(x => x.key !== rec.key))} />
              ),
            },
          ]}
        />
        <Button
          type="dashed"
          icon={<PlusOutlined />}
          style={{ marginTop: 10 }}
          onClick={() => setExpenses([...expenses, { key: String(Date.now()), seq: expenses.length + 1, title: '', amount: 0 }])}
        >
          Add Expense / Service
        </Button>

        <Divider />
        <Form.Item name="remarks" label="Special Instructions / Notes">
          <Input.TextArea rows={3} placeholder="Internal execution notes, quality requirements, delivery instructions..." />
        </Form.Item>
      </Form>
    </Card>
  );
};
