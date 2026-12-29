import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Row, Col, Card, Typography, Table, Tag, Spin, message, Input, Tabs, Empty, Space, Button,
} from 'antd';
import {
  InboxOutlined,
  WarningOutlined,
  StopOutlined,
  CheckCircleOutlined,
  SwapOutlined,
  SearchOutlined,
  HistoryOutlined,
  PauseCircleOutlined,
} from '@ant-design/icons';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import dayjs, { Dayjs } from 'dayjs';
import {
  reportService,
  type StockBalanceLine,
} from '../../services/reportService';
import {
  AnalyticsDateBar,
  formatAxisValue,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  useAnalyticsTheme,
} from './analyticsShared';

const { Title, Text } = Typography;

interface EnrichedStockItem extends StockBalanceLine {
  stockValue: number;
  healthStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  abcClass: 'A' | 'B' | 'C';
  isDeadStock: boolean;
}

export const InventoryStockAnalytics: React.FC = () => {
  const navigate = useNavigate();
  const { token, gridStroke, axisTick, tooltipStyle, cardStyle } = useAnalyticsTheme();

  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [stockLines, setStockLines] = useState<StockBalanceLine[]>([]);

  const fromDate = dateRange[0].format('YYYY-MM-DD');
  const toDate = dateRange[1].format('YYYY-MM-DD');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportService.getStockBalance({
        fromDate,
        toDate,
        showStockValue: true,
        filter: 'All',
      });
      setStockLines(res ?? []);
    } catch {
      message.error('Failed to load inventory & stock analytics');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const enrichedItems = useMemo<EnrichedStockItem[]>(() => {
    const withValues = stockLines.map((line) => {
      const stockValue = Math.max(0, line.qtyBal * (line.rate || 0));
      let healthStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
      if (line.qtyBal <= 0) {
        healthStatus = 'Out of Stock';
      } else if (
        line.status === 'Low Stock' ||
        (line.lowStockAlert && typeof line.lowStockQty === 'number' && line.qtyBal <= line.lowStockQty)
      ) {
        healthStatus = 'Low Stock';
      }
      const isDeadStock = line.qtyBal > 0 && line.qtyOut <= 0;
      return { ...line, stockValue, healthStatus, abcClass: 'C' as 'A' | 'B' | 'C', isDeadStock };
    });

    // ABC Valuation Classification (A: top 80% value, B: next 15%, C: remaining 5%)
    const sorted = [...withValues].sort((a, b) => b.stockValue - a.stockValue);
    const totalVal = sorted.reduce((s, i) => s + i.stockValue, 0);
    let cumulative = 0;
    for (const item of sorted) {
      if (totalVal <= 0) {
        item.abcClass = 'C';
      } else {
        const shareBefore = (cumulative / totalVal) * 100;
        if (shareBefore < 80) item.abcClass = 'A';
        else if (shareBefore < 95) item.abcClass = 'B';
        else item.abcClass = 'C';
        cumulative += item.stockValue;
      }
    }
    return sorted;
  }, [stockLines]);

  const stats = useMemo(() => {
    const totalValue = enrichedItems.reduce((s, i) => s + i.stockValue, 0);
    const totalUnits = enrichedItems.reduce((s, i) => s + Math.max(0, i.qtyBal), 0);
    const totalIn = enrichedItems.reduce((s, i) => s + i.qtyIn, 0);
    const totalOut = enrichedItems.reduce((s, i) => s + i.qtyOut, 0);
    const healthyCount = enrichedItems.filter((i) => i.healthStatus === 'In Stock').length;
    const lowCount = enrichedItems.filter((i) => i.healthStatus === 'Low Stock').length;
    const outCount = enrichedItems.filter((i) => i.healthStatus === 'Out of Stock').length;
    const deadCount = enrichedItems.filter((i) => i.isDeadStock).length;
    const deadValue = enrichedItems.filter((i) => i.isDeadStock).reduce((s, i) => s + i.stockValue, 0);

    const classA = enrichedItems.filter((i) => i.abcClass === 'A');
    const classB = enrichedItems.filter((i) => i.abcClass === 'B');
    const classC = enrichedItems.filter((i) => i.abcClass === 'C');

    return {
      totalSkus: enrichedItems.length,
      totalValue,
      totalUnits,
      totalIn,
      totalOut,
      healthyCount,
      lowCount,
      outCount,
      deadCount,
      deadValue,
      abcSummary: [
        { name: 'Class A (Top 80% Value)', count: classA.length, value: classA.reduce((s, i) => s + i.stockValue, 0), color: '#2563eb' },
        { name: 'Class B (Next 15% Value)', count: classB.length, value: classB.reduce((s, i) => s + i.stockValue, 0), color: '#0ea5e9' },
        { name: 'Class C (Bottom 5% Value)', count: classC.length, value: classC.reduce((s, i) => s + i.stockValue, 0), color: '#94a3b8' },
      ],
    };
  }, [enrichedItems]);

  const topValuationChart = useMemo(() => {
    return enrichedItems.slice(0, 10).map((item) => ({
      name: item.item.length > 20 ? `${item.item.slice(0, 20)}…` : item.item,
      fullName: item.item,
      value: item.stockValue,
      qty: item.qtyBal,
    }));
  }, [enrichedItems]);

  const topMoversChart = useMemo(() => {
    return [...enrichedItems]
      .sort((a, b) => b.qtyOut + b.qtyIn - (a.qtyOut + a.qtyIn))
      .slice(0, 8)
      .map((item) => ({
        name: item.item.length > 16 ? `${item.item.slice(0, 16)}…` : item.item,
        fullName: item.item,
        qtyIn: item.qtyIn,
        qtyOut: item.qtyOut,
      }));
  }, [enrichedItems]);

  const healthBarPcts = useMemo(() => {
    const total = Math.max(1, stats.totalSkus);
    return {
      healthy: (stats.healthyCount / total) * 100,
      low: (stats.lowCount / total) * 100,
      out: (stats.outCount / total) * 100,
    };
  }, [stats]);

  const filterBySearch = useCallback(
    (list: EnrichedStockItem[]) => {
      if (!searchText.trim()) return list;
      const q = searchText.toLowerCase();
      return list.filter((i) => i.item.toLowerCase().includes(q) || (i.unit || '').toLowerCase().includes(q));
    },
    [searchText]
  );

  const restockItems = useMemo(
    () =>
      filterBySearch(
        enrichedItems
          .filter((i) => i.healthStatus === 'Out of Stock' || i.healthStatus === 'Low Stock')
          .sort((a, b) => a.qtyBal - b.qtyBal)
      ),
    [enrichedItems, filterBySearch]
  );

  const deadStockItems = useMemo(
    () => filterBySearch(enrichedItems.filter((i) => i.isDeadStock).sort((a, b) => b.stockValue - a.stockValue)),
    [enrichedItems, filterBySearch]
  );

  const allFilteredItems = useMemo(() => filterBySearch(enrichedItems), [enrichedItems, filterBySearch]);

  const stockColumns = [
    {
      title: 'Product',
      dataIndex: 'item',
      key: 'item',
      render: (t: string, r: EnrichedStockItem) => (
        <Space>
          <Tag
            color={r.abcClass === 'A' ? 'blue' : r.abcClass === 'B' ? 'cyan' : 'default'}
            style={{ margin: 0, fontWeight: 700 }}
          >
            {r.abcClass}
          </Tag>
          <div>
            <Text strong>{t}</Text>
            <div><Text type="secondary" style={{ fontSize: 11 }}>{r.unit}</Text></div>
          </div>
        </Space>
      ),
    },
    {
      title: 'In',
      dataIndex: 'qtyIn',
      key: 'qtyIn',
      align: 'right' as const,
      render: (v: number) => <Text style={{ color: '#10b981' }}>+{v.toLocaleString()}</Text>,
    },
    {
      title: 'Out',
      dataIndex: 'qtyOut',
      key: 'qtyOut',
      align: 'right' as const,
      render: (v: number) => <Text style={{ color: '#f97316' }}>-{v.toLocaleString()}</Text>,
    },
    {
      title: 'On Hand',
      dataIndex: 'qtyBal',
      key: 'qtyBal',
      align: 'right' as const,
      sorter: (a: EnrichedStockItem, b: EnrichedStockItem) => a.qtyBal - b.qtyBal,
      render: (v: number, r: EnrichedStockItem) => (
        <Text strong style={{ color: r.healthStatus === 'Out of Stock' ? '#ef4444' : r.healthStatus === 'Low Stock' ? '#f59e0b' : undefined }}>
          {v.toLocaleString()}
        </Text>
      ),
    },
    {
      title: 'Valuation',
      dataIndex: 'stockValue',
      key: 'stockValue',
      align: 'right' as const,
      sorter: (a: EnrichedStockItem, b: EnrichedStockItem) => a.stockValue - b.stockValue,
      render: (v: number) => formatCurrency(v, 0),
    },
    {
      title: 'Health',
      dataIndex: 'healthStatus',
      key: 'healthStatus',
      render: (s: string) => (
        <Tag color={s === 'In Stock' ? 'green' : s === 'Low Stock' ? 'orange' : 'red'} style={{ margin: 0 }}>
          {s}
        </Tag>
      ),
    },
    {
      title: 'Ledger',
      key: 'ledger',
      width: 80,
      align: 'center' as const,
      render: (_: any, r: EnrichedStockItem) =>
        r.itemId ? (
          <Button
            type="link"
            size="small"
            icon={<HistoryOutlined />}
            onClick={() =>
              navigate(
                `/reports/item-ledger?itemId=${encodeURIComponent(r.itemId!)}&fromDate=${fromDate}&toDate=${toDate}`
              )
            }
          >
            Log
          </Button>
        ) : null,
    },
  ];

  return (
    <div style={{ paddingBottom: 32 }}>
      <AnalyticsDateBar
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onRefresh={fetchData}
        loading={loading}
      />

      <Spin spinning={loading}>
        {/* Row 1: Operations Pulse Strip */}
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} xl={6}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
              <Space style={{ marginBottom: 4 }}>
                <InboxOutlined style={{ color: '#0d9488', fontSize: 16 }} />
                <Text type="secondary" strong>Total Stock Valuation</Text>
              </Space>
              <Title level={3} style={{ margin: '4px 0', color: '#0d9488' }}>
                {formatCompactCurrency(stats.totalValue)}
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {stats.totalSkus} SKUs · {stats.totalUnits.toLocaleString()} units on hand
              </Text>
            </Card>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
              <Space style={{ marginBottom: 4 }}>
                <SwapOutlined style={{ color: '#2563eb', fontSize: 16 }} />
                <Text type="secondary" strong>Period Movement</Text>
              </Space>
              <Title level={3} style={{ margin: '4px 0' }}>
                {stats.totalOut.toLocaleString()} Out
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {stats.totalIn.toLocaleString()} units received in period
              </Text>
            </Card>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
              <Space style={{ marginBottom: 4 }}>
                <WarningOutlined style={{ color: '#f59e0b', fontSize: 16 }} />
                <Text type="secondary" strong>Restock Alerts</Text>
              </Space>
              <Title level={3} style={{ margin: '4px 0', color: stats.lowCount + stats.outCount > 0 ? '#ef4444' : '#10b981' }}>
                {stats.lowCount + stats.outCount} SKUs
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {stats.outCount} out of stock · {stats.lowCount} low stock
              </Text>
            </Card>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
              <Space style={{ marginBottom: 4 }}>
                <PauseCircleOutlined style={{ color: '#8b5cf6', fontSize: 16 }} />
                <Text type="secondary" strong>Slow / Dead Stock</Text>
              </Space>
              <Title level={3} style={{ margin: '4px 0', color: '#8b5cf6' }}>
                {stats.deadCount} SKUs
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatCompactCurrency(stats.deadValue)} capital with 0 outflow
              </Text>
            </Card>
          </Col>
        </Row>

        {/* Row 2: Warehouse Health Bar */}
        <Card style={{ ...cardStyle, marginBottom: 18 }} styles={{ body: { padding: '16px 20px' } }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <Text strong>Warehouse Stock Health Pulse</Text>
            <Space size={16} wrap>
              <Space size={6}>
                <CheckCircleOutlined style={{ color: '#10b981' }} />
                <Text style={{ fontSize: 12 }}>Healthy: <strong>{stats.healthyCount}</strong> ({formatPercent(healthBarPcts.healthy)})</Text>
              </Space>
              <Space size={6}>
                <WarningOutlined style={{ color: '#f59e0b' }} />
                <Text style={{ fontSize: 12 }}>Low Stock: <strong>{stats.lowCount}</strong> ({formatPercent(healthBarPcts.low)})</Text>
              </Space>
              <Space size={6}>
                <StopOutlined style={{ color: '#ef4444' }} />
                <Text style={{ fontSize: 12 }}>Out of Stock: <strong>{stats.outCount}</strong> ({formatPercent(healthBarPcts.out)})</Text>
              </Space>
            </Space>
          </div>
          <div
            style={{
              height: 12,
              width: '100%',
              borderRadius: 999,
              overflow: 'hidden',
              display: 'flex',
              background: token.colorFillSecondary,
            }}
          >
            <div style={{ width: `${healthBarPcts.healthy}%`, background: '#10b981', transition: 'width 0.3s' }} />
            <div style={{ width: `${healthBarPcts.low}%`, background: '#f59e0b', transition: 'width 0.3s' }} />
            <div style={{ width: `${healthBarPcts.out}%`, background: '#ef4444', transition: 'width 0.3s' }} />
          </div>
        </Card>

        {/* Row 3: Capital Concentration + ABC Classification */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={15}>
            <Card title={<Text strong>Top 10 Items by Capital Tied Up</Text>} style={cardStyle}>
              {topValuationChart.length === 0 ? (
                <Empty description="No stock valuation data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topValuationChart} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                      <YAxis type="category" dataKey="name" width={145} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any) => [formatCurrency(Number(value), 0), 'Stock Value']}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                      />
                      <Bar dataKey="value" fill="#0d9488" radius={[0, 6, 6, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={9}>
            <Card
              title={<Text strong>ABC Inventory Valuation</Text>}
              extra={<Text type="secondary" style={{ fontSize: 12 }}>Pareto 80/15/5</Text>}
              style={cardStyle}
            >
              {stats.totalValue <= 0 ? (
                <Empty description="No valuation tiers" style={{ padding: '48px 0' }} />
              ) : (
                <>
                  <div style={{ height: 210, width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.abcSummary.filter((x) => x.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={78}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {stats.abcSummary.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          contentStyle={tooltipStyle}
                          formatter={(value: any) => formatCurrency(Number(value), 0)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                    {stats.abcSummary.map((tier) => (
                      <div key={tier.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                        <Space size={8}>
                          <span style={{ width: 10, height: 10, borderRadius: '50%', background: tier.color, display: 'inline-block' }} />
                          <span>{tier.name}</span>
                        </Space>
                        <Text strong>{tier.count} SKUs · {formatCompactCurrency(tier.value)}</Text>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </Col>
        </Row>

        {/* Row 4: Top Stock Movers (In vs Out) */}
        <Card title={<Text strong>Fastest-Moving Inventory (Qty In vs Qty Out)</Text>} style={{ ...cardStyle, marginBottom: 18 }}>
          {topMoversChart.length === 0 ? (
            <Empty description="No stock movement in period" style={{ padding: '36px 0' }} />
          ) : (
            <div style={{ height: 270, width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topMoversChart} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                  <YAxis width={50} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                  <RechartsTooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  />
                  <Legend iconType="circle" />
                  <Bar dataKey="qtyIn" name="Qty In" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="qtyOut" name="Qty Out" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Row 5: Actionable Watchlist Tabs */}
        <Card
          title={<Text strong>Inventory Action Watchlists</Text>}
          extra={
            <Input
              placeholder="Search SKU or unit..."
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              allowClear
              style={{ width: 220 }}
            />
          }
          style={cardStyle}
        >
          <Tabs
            items={[
              {
                key: 'restock',
                label: (
                  <Space size={6}>
                    <span>Restock Priority</span>
                    <Tag color="red" style={{ margin: 0 }}>{restockItems.length}</Tag>
                  </Space>
                ),
                children: (
                  <Table<EnrichedStockItem>
                    columns={stockColumns}
                    dataSource={restockItems}
                    rowKey={(r) => r.itemId || r.item}
                    size="small"
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 760 }}
                  />
                ),
              },
              {
                key: 'dead',
                label: (
                  <Space size={6}>
                    <span>Dead / Zero-Movement</span>
                    <Tag color="purple" style={{ margin: 0 }}>{deadStockItems.length}</Tag>
                  </Space>
                ),
                children: (
                  <Table<EnrichedStockItem>
                    columns={stockColumns}
                    dataSource={deadStockItems}
                    rowKey={(r) => r.itemId || r.item}
                    size="small"
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 760 }}
                  />
                ),
              },
              {
                key: 'all',
                label: (
                  <Space size={6}>
                    <span>All Stock Items</span>
                    <Tag style={{ margin: 0 }}>{allFilteredItems.length}</Tag>
                  </Space>
                ),
                children: (
                  <Table<EnrichedStockItem>
                    columns={stockColumns}
                    dataSource={allFilteredItems}
                    rowKey={(r) => r.itemId || r.item}
                    size="small"
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 760 }}
                  />
                ),
              },
            ]}
          />
        </Card>
      </Spin>
    </div>
  );
};
