import React, { useMemo, useEffect } from 'react';
import { Card, Tabs, Result, Typography, Space } from 'antd';
import { UserOutlined, TagsOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { CustomerList } from './CustomerList';
import { CustomerCategoryList } from './CustomerCategoryList';
import { usePermissions, AppAction, AppResource } from '../../hooks/usePermissions';

const { Title, Text } = Typography;

export type CustomerTabKey = 'customers' | 'categories';

interface CustomerSetupPageProps {
  defaultTab?: CustomerTabKey;
}

export const CustomerSetupPage: React.FC<CustomerSetupPageProps> = ({ defaultTab }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();

  const canViewCustomers = hasPermission(AppAction.View, AppResource.Customers);
  const canViewCategories = hasPermission(AppAction.View, AppResource.CustomerCategories);

  const tabItems = useMemo(() => {
    const items: Array<{
      key: CustomerTabKey;
      label: React.ReactNode;
      children: React.ReactNode;
    }> = [];

    if (canViewCustomers) {
      items.push({
        key: 'customers',
        label: (
          <span>
            <UserOutlined style={{ marginRight: 6 }} />
            Customers
          </span>
        ),
        children: <CustomerList embedded />,
      });
    }

    if (canViewCategories) {
      items.push({
        key: 'categories',
        label: (
          <span>
            <TagsOutlined style={{ marginRight: 6 }} />
            Categories
          </span>
        ),
        children: <CustomerCategoryList embedded />,
      });
    }

    return items;
  }, [canViewCustomers, canViewCategories]);

  const requestedTab = (searchParams.get('tab') as CustomerTabKey | null) || defaultTab;

  const activeKey: CustomerTabKey | undefined = useMemo(() => {
    if (tabItems.length === 0) return undefined;
    if (requestedTab && tabItems.some((t) => t.key === requestedTab)) {
      return requestedTab;
    }
    return tabItems[0].key;
  }, [tabItems, requestedTab]);

  useEffect(() => {
    if (activeKey && searchParams.get('tab') && searchParams.get('tab') !== activeKey) {
      const next = new URLSearchParams(searchParams);
      next.set('tab', activeKey);
      setSearchParams(next, { replace: true });
    }
  }, [activeKey, searchParams, setSearchParams]);

  const handleTabChange = (key: string) => {
    const next = new URLSearchParams();
    next.set('tab', key);
    setSearchParams(next, { replace: true });
  };

  if (tabItems.length === 0) {
    return (
      <Card className="shadow-sm border-gray-100 rounded-xl">
        <Result
          status="403"
          title="Access Denied"
          subTitle="You do not have permission to view Customers or Customer Categories."
        />
      </Card>
    );
  }

  return (
    <Card className="shadow-sm border-gray-100 rounded-xl">
      <div style={{ marginBottom: 12 }}>
        <Space align="center">
          <UserOutlined style={{ fontSize: 22, color: '#1677ff' }} />
          <div>
            <Title level={4} style={{ margin: 0 }}>Customers</Title>
            <Text type="secondary">Manage customers, contact information, and customer categories</Text>
          </div>
        </Space>
      </div>

      <Tabs
        activeKey={activeKey}
        onChange={handleTabChange}
        items={tabItems}
        destroyInactiveTabPane
      />
    </Card>
  );
};
