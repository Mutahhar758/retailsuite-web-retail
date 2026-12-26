import React, { useState, useEffect, useCallback } from 'react';
import { 
  Table, Card, Button, Space, Typography, Tag, message, 
  Modal, Form, Input, Popconfirm, Tooltip, Switch 
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  ReloadOutlined, TagsOutlined, PrinterOutlined 
} from '@ant-design/icons';
import { 
  customerCategoryService, 
  type CustomerCategoryResponse 
} from '../../services/customerCategoryService';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { PrintRuleEditor } from '../../components/PrintRuleEditor';
import {
  DEFAULT_PRINT_RULE,
  type PrintRuleConfig,
  getCategoryPrintRuleKey,
  parsePrintRule,
  serializePrintRule,
  formatPrintRuleSummary,
} from '../../utils/printRuleUtils';
import { usePermissions, AppAction, AppResource } from '../../hooks/usePermissions';

const { Title, Text } = Typography;

export const CustomerCategoryList: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission(AppAction.Create, AppResource.CustomerCategories);
  const canUpdate = hasPermission(AppAction.Update, AppResource.CustomerCategories);
  const canDelete = hasPermission(AppAction.Delete, AppResource.CustomerCategories);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CustomerCategoryResponse[]>([]);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CustomerCategoryResponse | null>(null);
  const [form] = Form.useForm();
  const [overridePrintRule, setOverridePrintRule] = useState(false);
  const [printRuleConfig, setPrintRuleConfig] = useState<PrintRuleConfig>(DEFAULT_PRINT_RULE);

  const { settings, initialized, fetchSettings, updateSetting } = useSettingsStore();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await customerCategoryService.getAll();
      setData(result);
    } catch (error) {
      message.error('Failed to fetch customer categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    if (!initialized) {
      fetchSettings();
    }
  }, [fetchData, initialized, fetchSettings]);

  const handleAdd = () => {
    setEditingRecord(null);
    form.resetFields();
    form.setFieldsValue({ active: true });
    setOverridePrintRule(false);
    setPrintRuleConfig({ ...DEFAULT_PRINT_RULE });
    setIsModalVisible(true);
  };

  const handleEdit = (record: CustomerCategoryResponse) => {
    setEditingRecord(record);
    form.setFieldsValue({ 
      title: record.title,
      description: record.description,
      active: record.active 
    });
    const existingRule = parsePrintRule(settings[getCategoryPrintRuleKey(record.code)]);
    if (existingRule) {
      setOverridePrintRule(true);
      setPrintRuleConfig(existingRule);
    } else {
      setOverridePrintRule(false);
      setPrintRuleConfig({ ...DEFAULT_PRINT_RULE });
    }
    setIsModalVisible(true);
  };

  const handleDelete = async (code: string) => {
    try {
      await customerCategoryService.delete(code);
      message.success('Customer category deleted successfully');
      fetchData();
    } catch (error) {
      message.error('Failed to delete customer category');
    }
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      let targetCode = editingRecord?.code;
      if (editingRecord) {
        await customerCategoryService.update(editingRecord.code, {
          title: values.title,
          description: values.description,
          active: values.active !== false
        });
        message.success('Customer category updated successfully');
      } else {
        targetCode = await customerCategoryService.create({
          title: values.title,
          description: values.description,
          active: values.active !== false
        });
        message.success('Customer category created successfully');
      }

      if (targetCode) {
        const ruleKey = getCategoryPrintRuleKey(targetCode);
        if (overridePrintRule) {
          await updateSetting(
            ruleKey,
            serializePrintRule(printRuleConfig),
            `Print default rule override for customer category ${values.title}`,
            'Bill'
          );
        } else if (settings[ruleKey]) {
          await updateSetting(
            ruleKey,
            '',
            `Print default rule override for customer category ${values.title}`,
            'Bill'
          );
        }
      }

      setIsModalVisible(false);
      fetchData();
    } catch (error) {
      console.error('Validation failed:', error);
    }
  };

  const columns = [
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
      width: '120px',
      render: (text: string) => <Tag color="blue">{text}</Tag>,
    },
    {
      title: 'Category Title',
      dataIndex: 'title',
      key: 'title',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: 'Description',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (text?: string) => text ? <Text>{text}</Text> : <Text type="secondary" italic>-</Text>,
    },
    {
      title: 'Default Print Rule',
      key: 'printRule',
      width: '260px',
      render: (_: any, record: CustomerCategoryResponse) => {
        const rule = parsePrintRule(settings[getCategoryPrintRuleKey(record.code)]);
        return rule ? (
          <Tag color="geekblue" icon={<PrinterOutlined />}>
            {formatPrintRuleSummary(rule)}
          </Tag>
        ) : (
          <Tag color="default">Inherits Global</Tag>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'active',
      key: 'active',
      width: '100px',
      render: (active: boolean) => (
        <Tag color={active ? 'success' : 'error'}>
          {active ? 'Active' : 'Inactive'}
        </Tag>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: '120px',
      render: (_: any, record: CustomerCategoryResponse) => (
        <Space size="small">
          {canUpdate && (
            <Tooltip title="Edit">
              <Button 
                type="text" 
                icon={<EditOutlined style={{ color: '#1677ff' }} />} 
                size="small"
                onClick={() => handleEdit(record)} 
              />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm
              title="Delete Customer Category"
              description="Are you sure you want to delete this customer category?"
              onConfirm={() => handleDelete(record.code)}
              okText="Yes"
              cancelText="No"
              okButtonProps={{ danger: true }}
            >
              <Tooltip title="Delete">
                <Button 
                  type="text" 
                  danger 
                  icon={<DeleteOutlined />} 
                  size="small" 
                />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const content = (
    <>
      <div className={embedded ? 'flex justify-between items-center mb-4 flex-wrap gap-3' : 'flex justify-between items-center mb-6'}>
        {embedded ? (
          <Text type="secondary">Categorize customers and configure tier-based product rates</Text>
        ) : (
          <Space align="center">
            <TagsOutlined style={{ fontSize: 24, color: '#1677ff' }} />
            <div>
              <Title level={4} style={{ margin: 0 }}>Customer Categories</Title>
              <Text type="secondary">Categorize customers and configure tier-based product rates</Text>
            </div>
          </Space>
        )}
        <Space>
          <Button 
            icon={<ReloadOutlined />} 
            onClick={fetchData} 
            loading={loading}
          >
            Refresh
          </Button>
          {canCreate && (
            <Button 
              type="primary" 
              icon={<PlusOutlined />} 
              onClick={handleAdd}
              style={{ backgroundColor: '#1677ff', borderColor: '#1677ff' }}
            >
              Add Category
            </Button>
          )}
        </Space>
      </div>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="code"
        loading={loading}
        pagination={{ pageSize: 15 }}
      />

      <Modal
        title={editingRecord ? 'Edit Customer Category' : 'Add Customer Category'}
        open={isModalVisible}
        onOk={handleModalOk}
        onCancel={() => setIsModalVisible(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Form.Item
            name="title"
            label="Category Title"
            rules={[{ required: true, message: 'Please enter category title' }]}
          >
            <Input placeholder="e.g. Wholesale, VIP, Retail, Dealer" />
          </Form.Item>
          <Form.Item
            name="description"
            label="Description"
          >
            <Input.TextArea rows={3} placeholder="Optional category description or notes" />
          </Form.Item>
          <Form.Item
            name="active"
            label="Active"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <div
            style={{
              marginTop: 12,
              padding: 14,
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              backgroundColor: '#fafafa',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: overridePrintRule ? 12 : 0 }}>
              <Space>
                <PrinterOutlined style={{ color: '#1677ff' }} />
                <Text strong>Override Global Print Rule</Text>
              </Space>
              <Switch
                checked={overridePrintRule}
                onChange={setOverridePrintRule}
                checkedChildren="Custom"
                unCheckedChildren="Global"
              />
            </div>
            {overridePrintRule ? (
              <PrintRuleEditor value={printRuleConfig} onChange={setPrintRuleConfig} />
            ) : (
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                Uses the global print rule configured in Settings → Bill &amp; Receipt.
              </Text>
            )}
          </div>
        </Form>
      </Modal>
    </>
  );

  if (embedded) {
    return content;
  }

  return (
    <Card className="shadow-sm border-gray-100 rounded-xl">
      {content}
    </Card>
  );
};
