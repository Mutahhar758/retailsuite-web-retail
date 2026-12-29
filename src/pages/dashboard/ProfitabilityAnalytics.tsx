import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Row, Col, Card, Typography, Table, Tag, Spin, message, Input, Segmented, Empty, Space, Progress,
} from 'antd';
import {
  TrophyOutlined,
  FundOutlined,
  FireOutlined,
  AlertOutlined,
  SearchOutlined,
  CrownOutlined,
} from '@ant-design/icons';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ScatterChart,
  Scatter,
  ZAxis,
  Cell,
  Legend,
} from 'recharts';
import dayjs, { Dayjs } from 'dayjs';
import {
  reportService,
  type ProfitByItemResponse,
  type ProfitByCustomerResponse,
  type ProfitByItemLine,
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

type MarginTier = 'all' | 'high' | 'healthy' | 'thin' | 'low';

interface AccentMetricCardProps {
  label: string;
  value: string;
  detail: string;
  accentColor: string;
  badge?: React.ReactNode;
}

const AccentMetricCard: React.FC<AccentMetricCardProps> = ({
  label,
  value,
  detail,
  accentColor,
  badge,
}) => {
  const { token } = useAnalyticsTheme();
  return (
    <div
      style={{
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderLeft: `4px solid ${accentColor}`,
        borderRadius: 12,
        padding: '16px 18px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text type="secondary" style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>
          {label}
        </Text>
        {badge}
      </div>
      <Title level={3} style={{ margin: '8px 0 4px', fontWeight: 800, color: accentColor }}>
        {value}
      </Title>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {detail}
      </Text>
    </div>
  );
};

export const ProfitabilityAnalytics: React.FC = () => {
  const { gridStroke, axisTick, tooltipStyle, cardStyle } = useAnalyticsTheme();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [loading, setLoading] = useState(true);
  const [tierFilter, setTierFilter] = useState<MarginTier>('all');
  const [searchText, setSearchText] = useState('');

  const [itemProfit, setItemProfit] = useState<ProfitByItemResponse | null>(null);
  const [customerProfit, setCustomerProfit] = useState<ProfitByCustomerResponse | null>(null);

  const fromDate = dateRange[0].format('YYYY-MM-DD');
  const toDate = dateRange[1].format('YYYY-MM-DD');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [itemsRes, custRes] = await Promise.all([
        reportService.getProfitByItem({ fromDate, toDate }),
        reportService.getProfitByCustomer({ fromDate, toDate }),
      ]);
      setItemProfit(itemsRes);
      setCustomerProfit(custRes);
    } catch {
      message.error('Failed to load profitability intelligence');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const items = itemProfit?.lines ?? [];
  const customers = customerProfit?.lines ?? [];

  const summary = useMemo(() => {
    const totalSales = itemProfit?.totalSales ?? 0;
    const totalCost = itemProfit?.totalCost ?? 0;
    const grossProfit = itemProfit?.grossProfit ?? 0;
    const grossMarginPct = itemProfit?.grossMarginPct ?? 0;
    const totalQty = itemProfit?.totalQtySold ?? 0;
    const profitPerUnit = totalQty > 0 ? grossProfit / totalQty : 0;
    const costMultiplier = totalCost > 0 ? totalSales / totalCost : 0;

    const highMargin = items.filter((i) => i.grossMarginPct >= 25);
    const healthyMargin = items.filter((i) => i.grossMarginPct >= 15 && i.grossMarginPct < 25);
    const thinMargin = items.filter((i) => i.grossMarginPct >= 5 && i.grossMarginPct < 15);
    const lowOrLoss = items.filter((i) => i.grossMarginPct < 5);

    const topItem = [...items].sort((a, b) => b.grossProfit - a.grossProfit)[0];
    const topCustomer = [...customers].sort((a, b) => b.grossProfit - a.grossProfit)[0];

    return {
      totalSales,
      totalCost,
      grossProfit,
      grossMarginPct,
      totalQty,
      profitPerUnit,
      costMultiplier,
      highCount: highMargin.length,
      healthyCount: healthyMargin.length,
      thinCount: thinMargin.length,
      lowCount: lowOrLoss.length,
      topItem,
      topCustomer,
    };
  }, [itemProfit, items, customers]);

  const categoryProfitData = useMemo(() => {
    const map = new Map<string, { category: string; sales: number; cost: number; profit: number }>();
    for (const line of items) {
      const key = line.category || 'Uncategorized';
      const cur = map.get(key) ?? { category: key, sales: 0, cost: 0, profit: 0 };
      cur.sales += line.totalSales;
      cur.cost += line.totalCost;
      cur.profit += line.grossProfit;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 8);
  }, [items]);

  const scatterData = useMemo(() => {
    return items.slice(0, 60).map((item) => ({
      name: item.itemTitle,
      sales: item.totalSales,
      margin: Number(item.grossMarginPct.toFixed(1)),
      profit: Math.max(1, Math.abs(item.grossProfit)),
      rawProfit: item.grossProfit,
      color:
        item.grossMarginPct >= 25
          ? '#10b981'
          : item.grossMarginPct >= 15
          ? '#3b82f6'
          : item.grossMarginPct >= 5
          ? '#f59e0b'
          : '#ef4444',
    }));
  }, [items]);

  const topCustomersChart = useMemo(() => {
    return [...customers]
      .sort((a, b) => b.grossProfit - a.grossProfit)
      .slice(0, 8)
      .map((c) => ({
        name: c.accountTitle.length > 20 ? `${c.accountTitle.slice(0, 20)}…` : c.accountTitle,
        fullName: c.accountTitle,
        profit: c.grossProfit,
        sales: c.totalSales,
        margin: c.grossMarginPct,
      }));
  }, [customers]);

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (tierFilter === 'high' && item.grossMarginPct < 25) return false;
        if (tierFilter === 'healthy' && (item.grossMarginPct < 15 || item.grossMarginPct >= 25)) return false;
        if (tierFilter === 'thin' && (item.grossMarginPct < 5 || item.grossMarginPct >= 15)) return false;
        if (tierFilter === 'low' && item.grossMarginPct >= 5) return false;
        if (searchText.trim()) {
          const q = searchText.toLowerCase();
          return (
            item.itemTitle.toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.grossProfit - a.grossProfit);
  }, [items, tierFilter, searchText]);

  const itemColumns = [
    {
      title: 'Product',
      dataIndex: 'itemTitle',
      key: 'itemTitle',
      render: (t: string, r: ProfitByItemLine) => (
        <div>
          <Text strong>{t}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>{r.category || 'General'} · {r.unit}</Text>
          </div>
        </div>
      ),
    },
    {
      title: 'Qty Sold',
      dataIndex: 'totalQty',
      key: 'totalQty',
      align: 'right' as const,
      render: (v: number) => v.toLocaleString(),
    },
    {
      title: 'Total Sales',
      dataIndex: 'totalSales',
      key: 'totalSales',
      align: 'right' as const,
      render: (v: number) => formatCurrency(v, 0),
    },
    {
      title: 'Total COGS',
      dataIndex: 'totalCost',
      key: 'totalCost',
      align: 'right' as const,
      render: (v: number) => <Text type="secondary">{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Gross Profit',
      dataIndex: 'grossProfit',
      key: 'grossProfit',
      align: 'right' as const,
      sorter: (a: ProfitByItemLine, b: ProfitByItemLine) => a.grossProfit - b.grossProfit,
      render: (v: number) => (
        <Text strong style={{ color: v >= 0 ? '#10b981' : '#ef4444' }}>
          {formatCurrency(v, 0)}
        </Text>
      ),
    },
    {
      title: 'Margin %',
      dataIndex: 'grossMarginPct',
      key: 'grossMarginPct',
      align: 'right' as const,
      sorter: (a: ProfitByItemLine, b: ProfitByItemLine) => a.grossMarginPct - b.grossMarginPct,
      render: (pct: number) => {
        const color = pct >= 25 ? 'green' : pct >= 15 ? 'blue' : pct >= 5 ? 'orange' : 'red';
        return <Tag color={color} style={{ margin: 0, fontWeight: 600 }}>{formatPercent(pct)}</Tag>;
      },
    },
  ];

  const totalItemsCount = Math.max(1, items.length);

  return (
    <div style={{ paddingBottom: 32 }}>
      <AnalyticsDateBar
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onRefresh={fetchData}
        loading={loading}
      />

      <Spin spinning={loading}>
        {/* Row 1: Left-Accented Studio KPI Tiles */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} sm={12} xl={6}>
            <AccentMetricCard
              label="Total Gross Profit"
              value={formatCompactCurrency(summary.grossProfit)}
              detail={`On ${formatCompactCurrency(summary.totalSales)} total sales`}
              accentColor="#10b981"
              badge={<Tag color="green" style={{ margin: 0 }}>{formatPercent(summary.grossMarginPct)} margin</Tag>}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <AccentMetricCard
              label="Cost of Goods Sold"
              value={formatCompactCurrency(summary.totalCost)}
              detail={`Revenue-to-Cost: ${summary.costMultiplier.toFixed(2)}x`}
              accentColor="#6366f1"
              badge={<FundOutlined style={{ color: '#6366f1', fontSize: 16 }} />}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <AccentMetricCard
              label="Top Profitable Product"
              value={summary.topItem ? formatCompactCurrency(summary.topItem.grossProfit) : 'Rs. 0'}
              detail={summary.topItem ? `${summary.topItem.itemTitle} (${formatPercent(summary.topItem.grossMarginPct)})` : 'No data'}
              accentColor="#f59e0b"
              badge={<TrophyOutlined style={{ color: '#f59e0b', fontSize: 16 }} />}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <AccentMetricCard
              label="Top Profitable Customer"
              value={summary.topCustomer ? formatCompactCurrency(summary.topCustomer.grossProfit) : 'Rs. 0'}
              detail={summary.topCustomer ? `${summary.topCustomer.accountTitle} (${formatPercent(summary.topCustomer.grossMarginPct)})` : 'No data'}
              accentColor="#ec4899"
              badge={<CrownOutlined style={{ color: '#ec4899', fontSize: 16 }} />}
            />
          </Col>
        </Row>

        {/* Row 2: Margin Tier Health Strip */}
        <Card style={{ ...cardStyle, marginBottom: 18 }} styles={{ body: { padding: '16px 20px' } }}>
          <Row gutter={[16, 12]} align="middle">
            <Col xs={24} md={6}>
              <Space>
                <FireOutlined style={{ color: '#10b981', fontSize: 18 }} />
                <div>
                  <Text strong>High Margin (≥ 25%)</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{summary.highCount} products</Text></div>
                </div>
              </Space>
              <Progress percent={Math.round((summary.highCount / totalItemsCount) * 100)} strokeColor="#10b981" size="small" />
            </Col>
            <Col xs={24} md={6}>
              <Space>
                <FundOutlined style={{ color: '#3b82f6', fontSize: 18 }} />
                <div>
                  <Text strong>Healthy (15% – 25%)</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{summary.healthyCount} products</Text></div>
                </div>
              </Space>
              <Progress percent={Math.round((summary.healthyCount / totalItemsCount) * 100)} strokeColor="#3b82f6" size="small" />
            </Col>
            <Col xs={24} md={6}>
              <Space>
                <AlertOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
                <div>
                  <Text strong>Thin Margin (5% – 15%)</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{summary.thinCount} products</Text></div>
                </div>
              </Space>
              <Progress percent={Math.round((summary.thinCount / totalItemsCount) * 100)} strokeColor="#f59e0b" size="small" />
            </Col>
            <Col xs={24} md={6}>
              <Space>
                <AlertOutlined style={{ color: '#ef4444', fontSize: 18 }} />
                <div>
                  <Text strong>Critical / Loss (&lt; 5%)</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{summary.lowCount} products need review</Text></div>
                </div>
              </Space>
              <Progress percent={Math.round((summary.lowCount / totalItemsCount) * 100)} strokeColor="#ef4444" size="small" />
            </Col>
          </Row>
        </Card>

        {/* Row 3: Scatter Matrix (Volume vs Margin) + Category Profitability */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={12}>
            <Card
              title={<Text strong>Product Margin vs Revenue Matrix</Text>}
              extra={<Text type="secondary" style={{ fontSize: 12 }}>Bubble size = Gross Profit</Text>}
              style={cardStyle}
            >
              {scatterData.length === 0 ? (
                <Empty description="No product margin data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        type="number"
                        dataKey="sales"
                        name="Sales"
                        tick={{ fill: axisTick, fontSize: 11 }}
                        tickFormatter={formatAxisValue}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="number"
                        dataKey="margin"
                        name="Margin"
                        unit="%"
                        width={48}
                        tick={{ fill: axisTick, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ZAxis type="number" dataKey="profit" range={[50, 420]} />
                      <RechartsTooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        contentStyle={tooltipStyle}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div style={{ ...tooltipStyle, padding: '10px 12px', fontSize: 12 }}>
                              <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.name}</div>
                              <div>Sales: {formatCurrency(d.sales, 0)}</div>
                              <div>Gross Profit: {formatCurrency(d.rawProfit, 0)}</div>
                              <div>Margin: {formatPercent(d.margin)}</div>
                            </div>
                          );
                        }}
                      />
                      <Scatter data={scatterData}>
                        {scatterData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} fillOpacity={0.78} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title={<Text strong>Profitability by Category</Text>} style={cardStyle}>
              {categoryProfitData.length === 0 ? (
                <Empty description="No category data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryProfitData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="category" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                      <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                      />
                      <Legend iconType="circle" />
                      <Bar dataKey="sales" name="Sales" fill="#93c5fd" radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="profit" name="Gross Profit" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>
        </Row>

        {/* Row 4: Top Profitable Customers */}
        <Card title={<Text strong>Top Customers by Gross Profit Contribution</Text>} style={{ ...cardStyle, marginBottom: 18 }}>
          {topCustomersChart.length === 0 ? (
            <Empty description="No customer profitability data" style={{ padding: '36px 0' }} />
          ) : (
            <div style={{ height: 280, width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topCustomersChart} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                  <YAxis type="category" dataKey="name" width={140} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                  <RechartsTooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  />
                  <Legend iconType="circle" />
                  <Bar dataKey="sales" name="Total Sales" fill="#cbd5e1" radius={[0, 4, 4, 0]} barSize={14} />
                  <Bar dataKey="profit" name="Gross Profit" fill="#8b5cf6" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Row 5: Interactive Product Margin Leaderboard */}
        <Card
          title={<Text strong>Product Margin Leaderboard</Text>}
          extra={
            <Space wrap>
              <Input
                placeholder="Search product or category..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                allowClear
                style={{ width: 220 }}
              />
              <Segmented
                size="small"
                value={tierFilter}
                onChange={(val) => setTierFilter(val as MarginTier)}
                options={[
                  { label: 'All', value: 'all' },
                  { label: 'High ≥25%', value: 'high' },
                  { label: 'Healthy', value: 'healthy' },
                  { label: 'Thin', value: 'thin' },
                  { label: 'Low <5%', value: 'low' },
                ]}
              />
            </Space>
          }
          style={cardStyle}
        >
          <Table<ProfitByItemLine>
            columns={itemColumns}
            dataSource={filteredItems}
            rowKey="itemId"
            size="small"
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 720 }}
          />
        </Card>
      </Spin>
    </div>
  );
};
