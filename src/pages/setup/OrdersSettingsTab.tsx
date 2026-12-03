import React, { useEffect, useState } from 'react';
import { Card, Switch, Input, Button, Space, Typography, Divider, Tag, message, Row, Col } from 'antd';
import { SaveOutlined, PlusOutlined } from '@ant-design/icons';
import {
  useSettingsStore,
  ORDERS_ENABLE_KEY,
  JOB_ORDERS_ENABLE_KEY,
  JOB_ORDER_LABEL_KEY,
  JOB_ORDER_LABEL_DEFAULT,
  JOB_ORDER_STAGES_KEY,
  DEFAULT_JOB_ORDER_STAGES
} from '../../stores/useSettingsStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

const { Title, Text } = Typography;

export const OrdersSettingsTab: React.FC = () => {
  const { getSetting, updateSetting } = useSettingsStore();

  const [enableOrders, setEnableOrders] = useState(true);
  const [enableJobOrders, setEnableJobOrders] = useState(true);
  const [jobLabel, setJobLabel] = useState(JOB_ORDER_LABEL_DEFAULT);
  const [stages, setStages] = useState<string[]>(DEFAULT_JOB_ORDER_STAGES);
  const [newStage, setNewStage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const o = getSetting(ORDERS_ENABLE_KEY, 'true');
    const j = getSetting(JOB_ORDERS_ENABLE_KEY, 'true');
    const lbl = getSetting(JOB_ORDER_LABEL_KEY, JOB_ORDER_LABEL_DEFAULT);
    const st = getSetting(JOB_ORDER_STAGES_KEY, '');

    setEnableOrders(o !== 'false');
    setEnableJobOrders(j !== 'false');
    setJobLabel(lbl || JOB_ORDER_LABEL_DEFAULT);
    if (st) {
      try {
        const parsed = JSON.parse(st);
        if (Array.isArray(parsed) && parsed.length > 0) setStages(parsed);
      } catch {
        setStages(DEFAULT_JOB_ORDER_STAGES);
      }
    }
  }, [getSetting]);

  const handleAddStage = () => {
    const trimmed = newStage.trim();
    if (!trimmed) return;
    if (stages.includes(trimmed)) {
      message.warning('Stage already exists');
      return;
    }
    setStages([...stages, trimmed]);
    setNewStage('');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateSetting(ORDERS_ENABLE_KEY, String(enableOrders), 'Enable Sale Orders & Purchase Orders module', 'Orders'),
        updateSetting(JOB_ORDERS_ENABLE_KEY, String(enableJobOrders), 'Enable Job Orders / Fulfillment Tracker', 'Orders'),
        updateSetting(JOB_ORDER_LABEL_KEY, jobLabel.trim() || JOB_ORDER_LABEL_DEFAULT, 'Enterprise display label for Job Orders', 'Orders'),
        updateSetting(JOB_ORDER_STAGES_KEY, JSON.stringify(stages), 'Pipeline stages for Job Order progress tracking', 'Orders'),
      ]);
      message.success('Orders & Job Tracking settings saved');
    } catch (err: any) {
      message.error(getApiErrorMessage(err, 'Failed to save settings'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} lg={14}>
        <Card title="Orders & Job Fulfillment Tracking">
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <Text strong>Enable Sale Orders & Purchase Orders</Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Show Sale Orders (SO) and Purchase Orders (PO) in the sidebar</Text></div>
              </div>
              <Switch checked={enableOrders} onChange={setEnableOrders} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <Text strong>Enable Job Order / Fulfillment Tracking</Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>Track progress between Sale/Purchase Orders and final delivery</Text></div>
              </div>
              <Switch checked={enableJobOrders} onChange={setEnableJobOrders} />
            </div>

            <Divider style={{ margin: '8px 0' }} />

            <div>
              <Title level={5} style={{ marginBottom: 4 }}>Enterprise Terminology Label</Title>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                Customize how Job Orders are named across menus, pages, and printouts (e.g. "Job Order", "Job Card", "Work Order", "Fulfillment Order").
              </Text>
              <Input
                value={jobLabel}
                onChange={e => setJobLabel(e.target.value)}
                placeholder="Job Order"
                style={{ maxWidth: 320 }}
              />
            </div>

            <Divider style={{ margin: '8px 0' }} />

            <div>
              <Title level={5} style={{ marginBottom: 4 }}>Fulfillment Pipeline Stages</Title>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                Stages shown on the Job Order Stepper and Stage Board.
              </Text>
              <Space wrap style={{ marginBottom: 12 }}>
                {stages.map(s => (
                  <Tag
                    key={s}
                    closable={stages.length > 1}
                    color="blue"
                    onClose={() => setStages(prev => prev.filter(x => x !== s))}
                  >
                    {s}
                  </Tag>
                ))}
              </Space>
              <Space>
                <Input
                  value={newStage}
                  onChange={e => setNewStage(e.target.value)}
                  onPressEnter={handleAddStage}
                  placeholder="Add stage name..."
                  style={{ width: 220 }}
                />
                <Button icon={<PlusOutlined />} onClick={handleAddStage}>Add Stage</Button>
                <Button onClick={() => setStages(DEFAULT_JOB_ORDER_STAGES)}>Reset Defaults</Button>
              </Space>
            </div>

            <Divider style={{ margin: '8px 0' }} />

            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
              Save Orders Settings
            </Button>
          </Space>
        </Card>
      </Col>
    </Row>
  );
};
