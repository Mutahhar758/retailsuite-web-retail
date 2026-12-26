import React, { useMemo, useEffect } from 'react';
import { Card, Tabs, Result, Typography, Space } from 'antd';
import {
  ShoppingOutlined,
  AppstoreOutlined,
  TagOutlined,
  ColumnHeightOutlined,
} from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { InventoryItemList } from './InventoryItemList';
import { ItemCategoryList } from './ItemCategoryList';
import { BrandList } from './BrandList';
import { UnitList } from './UnitList';
import { usePermissions, AppAction, AppResource } from '../../hooks/usePermissions';

const { Title, Text } = Typography;

export type ProductTabKey = 'products' | 'categories' | 'brands' | 'units';

interface ProductSetupPageProps {
  defaultTab?: ProductTabKey;
}

export const ProductSetupPage: React.FC<ProductSetupPageProps> = ({ defaultTab }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermissions();

  const canViewProducts = hasPermission(AppAction.View, AppResource.InventoryItems);
  const canViewCategories = hasPermission(AppAction.View, AppResource.ItemCategories);
  const canViewBrands = hasPermission(AppAction.View, AppResource.Brands);
  const canViewUnits = hasPermission(AppAction.View, AppResource.Units);

  const tabItems = useMemo(() => {
    const items: Array<{
      key: ProductTabKey;
      label: React.ReactNode;
      children: React.ReactNode;
    }> = [];

    if (canViewProducts) {
      items.push({
        key: 'products',
        label: (
          <span>
            <ShoppingOutlined style={{ marginRight: 6 }} />
            Products
          </span>
        ),
        children: <InventoryItemList embedded />,
      });
    }

    if (canViewCategories) {
      items.push({
        key: 'categories',
        label: (
          <span>
            <AppstoreOutlined style={{ marginRight: 6 }} />
            Categories
          </span>
        ),
        children: <ItemCategoryList embedded />,
      });
    }

    if (canViewBrands) {
      items.push({
        key: 'brands',
        label: (
          <span>
            <TagOutlined style={{ marginRight: 6 }} />
            Brands
          </span>
        ),
        children: <BrandList embedded />,
      });
    }

    if (canViewUnits) {
      items.push({
        key: 'units',
        label: (
          <span>
            <ColumnHeightOutlined style={{ marginRight: 6 }} />
            Units
          </span>
        ),
        children: <UnitList embedded />,
      });
    }

    return items;
  }, [canViewProducts, canViewCategories, canViewBrands, canViewUnits]);

  const requestedTab = (searchParams.get('tab') as ProductTabKey | null) || defaultTab;

  const activeKey: ProductTabKey | undefined = useMemo(() => {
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
          subTitle="You do not have permission to view Products, Categories, Brands, or Units."
        />
      </Card>
    );
  }

  return (
    <Card className="shadow-sm border-gray-100 rounded-xl">
      <div style={{ marginBottom: 12 }}>
        <Space align="center">
          <ShoppingOutlined style={{ fontSize: 22, color: '#1677ff' }} />
          <div>
            <Title level={4} style={{ margin: 0 }}>Products</Title>
            <Text type="secondary">Manage products, categories, brands, and units</Text>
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
