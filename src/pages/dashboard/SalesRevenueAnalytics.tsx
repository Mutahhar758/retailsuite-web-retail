import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Row, Col, Card, Typography, Table, Tag, Spin, message, Segmented, Progress, Empty, Space,
} from 'antd';
import {
  RiseOutlined,
  DollarOutlined,
  ShoppingOutlined,
  CreditCardOutlined,
  PercentageOutlined,
  RollbackOutlined,
  FileTextOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  BarChart,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import dayjs, { Dayjs } from 'dayjs';
import {
  reportService,
  type SaleSummaryResponse,
  type PurchaseSummaryResponse,
  type ProfitByItemResponse,
  type SaleSummaryLine,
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

interface GradientHeroCardProps {
  title: string;
  value: string;
  sublabel: string;
  badge?: string;
  gradient: string;
  icon: React.ReactNode;
}

const GradientHeroCard: React.FC<GradientHeroCardProps> = ({
  title,
  value,
  sublabel,
  badge,
  gradient,
  icon,
}) => (
  <div
    style={{
      background: gradient,
      borderRadius: 16,
      padding: '20px 22px',
      color: '#ffffff',
      position: 'relative',
      overflow: 'hidden',
      height: '100%',
      boxShadow: '0 8px 20px rgba(15, 23, 42, 0.12)',
    }}
  >
    <div
      style={{
        position: 'absolute',
        right: -18,
        top: -18,
        width: 96,
        height: 96,
        borderRadius: '50%',
        background: 'rgba(255,255,255,0.12)',
        pointerEvents: 'none',
      }}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.88, letterSpacing: 0.3, textTransform: 'uppercase' }}>
          {title}
        </div>
        <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8, lineHeight: 1.15, whiteSpace: 'nowrap' }}>
          {value}
        </div>
        <div style={{ fontSize: 12, opacity: 0.85, marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span>{sublabel}</span>
          {badge && (
            <span
              style={{
                background: 'rgba(255,255,255,0.2)',
                padding: '2px 8px',
                borderRadius: 999,
                fontWeight: 600,
                fontSize: 11,
              }}
            >
              {badge}
            </span>
          )}
        </div>
      </div>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          background: 'rgba(255,255,255,0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 20,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
    </div>
  </div>
);

export const SalesRevenueAnalytics: React.FC = () => {
  const { token, gridStroke, axisTick, tooltipStyle, cardStyle } = useAnalyticsTheme();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');
  const [loading, setLoading] = useState(true);

  const [saleSummary, setSaleSummary] = useState<SaleSummaryResponse | null>(null);
  const [purchaseSummary, setPurchaseSummary] = useState<PurchaseSummaryResponse | null>(null);
  const [itemProfit, setItemProfit] = useState<ProfitByItemResponse | null>(null);

  const fromDate = dateRange[0].format('YYYY-MM-DD');
  const toDate = dateRange[1].format('YYYY-MM-DD');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [salesRes, purchRes, itemsRes] = await Promise.all([
        reportService.getSaleSummary({ fromDate, toDate, groupBy }),
        reportService.getPurchaseSummary({ fromDate, toDate, groupBy }),
        reportService.getProfitByItem({ fromDate, toDate }),
      ]);
      setSaleSummary(salesRes);
      setPurchaseSummary(purchRes);
      setItemProfit(itemsRes);
    } catch {
      message.error('Failed to load sales & revenue analytics');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, groupBy]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const metrics = useMemo(() => {
    const netSales = saleSummary?.totalNetSales ?? 0;
    const grossSales = saleSummary?.totalGrossSales ?? 0;
    const cashReceived = saleSummary?.totalCashReceived ?? 0;
    const creditBalance = saleSummary?.totalCreditBalance ?? 0;
    const discount = saleSummary?.totalDiscount ?? 0;
    const returns = saleSummary?.totalReturnAmount ?? 0;
    const invoices = saleSummary?.totalInvoices ?? 0;
    const returnInvoices = saleSummary?.totalReturnInvoices ?? 0;
    const netPurchases = purchaseSummary?.totalNetPurchases ?? 0;

    const collectionRate = netSales > 0 ? Math.min(100, (cashReceived / netSales) * 100) : 0;
    const discountRate = grossSales > 0 ? (discount / grossSales) * 100 : 0;
    const returnRate = grossSales > 0 ? (returns / grossSales) * 100 : 0;
    const aov = invoices > 0 ? netSales / invoices : 0;
    const netTradeSurplus = netSales - netPurchases;

    return {
      netSales,
      grossSales,
      cashReceived,
      creditBalance,
      discount,
      returns,
      invoices,
      returnInvoices,
      netPurchases,
      collectionRate,
      discountRate,
      returnRate,
      aov,
      netTradeSurplus,
    };
  }, [saleSummary, purchaseSummary]);

  const salesVsPurchaseSeries = useMemo(() => {
    const map = new Map<string, { period: string; sales: number; purchases: number; cash: number; credit: number }>();
    for (const line of saleSummary?.lines ?? []) {
      map.set(line.periodKey, {
        period: line.periodLabel,
        sales: line.netSales,
        purchases: 0,
        cash: line.cashReceived,
        credit: line.creditBalance,
      });
    }
    for (const line of purchaseSummary?.lines ?? []) {
      const existing = map.get(line.periodKey);
      if (existing) {
        existing.purchases = line.netPurchases;
      } else {
        map.set(line.periodKey, {
          period: line.periodLabel,
          sales: 0,
          purchases: line.netPurchases,
          cash: 0,
          credit: 0,
        });
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [saleSummary, purchaseSummary]);

  const topRevenueItems = useMemo(() => {
    return [...(itemProfit?.lines ?? [])]
      .sort((a, b) => b.totalSales - a.totalSales)
      .slice(0, 8)
      .map((item) => ({
        name: item.itemTitle.length > 22 ? `${item.itemTitle.slice(0, 22)}…` : item.itemTitle,
        fullName: item.itemTitle,
        sales: item.totalSales,
        qty: item.totalQty,
      }));
  }, [itemProfit]);

  const paymentSplitData = useMemo(
    () => [
      { name: 'Cash Collected', value: Math.max(0, metrics.cashReceived), color: '#10b981' },
      { name: 'Credit / Receivable', value: Math.max(0, metrics.creditBalance), color: '#f59e0b' },
    ],
    [metrics.cashReceived, metrics.creditBalance]
  );

  const periodColumns = [
    { title: 'Period', dataIndex: 'periodLabel', key: 'periodLabel', render: (v: string) => <Text strong>{v}</Text> },
    { title: 'Invoices', dataIndex: 'invoiceCount', key: 'invoiceCount', align: 'right' as const },
    {
      title: 'Gross Sales',
      dataIndex: 'grossSales',
      key: 'grossSales',
      align: 'right' as const,
      render: (v: number) => formatCurrency(v, 0),
    },
    {
      title: 'Discounts',
      dataIndex: 'discount',
      key: 'discount',
      align: 'right' as const,
      render: (v: number) => <Text type="warning">{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Returns',
      dataIndex: 'returnAmount',
      key: 'returnAmount',
      align: 'right' as const,
      render: (v: number) => <Text type="danger">{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Net Sales',
      dataIndex: 'netSales',
      key: 'netSales',
      align: 'right' as const,
      render: (v: number) => <Text strong style={{ color: '#2563eb' }}>{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Cash Received',
      dataIndex: 'cashReceived',
      key: 'cashReceived',
      align: 'right' as const,
      render: (v: number) => <Text style={{ color: '#10b981', fontWeight: 600 }}>{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Credit',
      dataIndex: 'creditBalance',
      key: 'creditBalance',
      align: 'right' as const,
      render: (v: number) => (
        <Tag color={v > 0 ? 'orange' : 'green'} style={{ margin: 0 }}>
          {formatCurrency(v, 0)}
        </Tag>
      ),
    },
  ];

  return (
    <div style={{ paddingBottom: 32 }}>
      <AnalyticsDateBar
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onRefresh={fetchData}
        loading={loading}
        extra={
          <Segmented
            value={groupBy}
            onChange={(val) => setGroupBy(val as 'day' | 'month')}
            options={[
              { label: 'Daily View', value: 'day' },
              { label: 'Monthly View', value: 'month' },
            ]}
          />
        }
      />

      {/* Row 1: Vibrant Gradient Hero Cards */}
      <Spin spinning={loading}>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} xl={6}>
            <GradientHeroCard
              title="Net Sales Revenue"
              value={formatCompactCurrency(metrics.netSales)}
              sublabel={`Gross ${formatCompactCurrency(metrics.grossSales)}`}
              badge={`${metrics.invoices} invoices`}
              gradient="linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)"
              icon={<RiseOutlined />}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <GradientHeroCard
              title="Cash Collection"
              value={formatCompactCurrency(metrics.cashReceived)}
              sublabel={`Credit ${formatCompactCurrency(metrics.creditBalance)}`}
              badge={`${formatPercent(metrics.collectionRate)} collected`}
              gradient="linear-gradient(135deg, #059669 0%, #0d9488 100%)"
              icon={<DollarOutlined />}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <GradientHeroCard
              title="Average Invoice Value"
              value={formatCompactCurrency(metrics.aov)}
              sublabel={`${saleSummary?.netQty?.toLocaleString() ?? 0} net units sold`}
              badge={`${saleSummary?.periodCount ?? 0} active periods`}
              gradient="linear-gradient(135deg, #7c3aed 0%, #9333ea 100%)"
              icon={<FileTextOutlined />}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <GradientHeroCard
              title="Sales vs Purchases"
              value={formatCompactCurrency(metrics.netTradeSurplus)}
              sublabel={`Purchases ${formatCompactCurrency(metrics.netPurchases)}`}
              badge={metrics.netTradeSurplus >= 0 ? 'Net Surplus' : 'Net Stock Build'}
              gradient={
                metrics.netTradeSurplus >= 0
                  ? 'linear-gradient(135deg, #d97706 0%, #ea580c 100%)'
                  : 'linear-gradient(135deg, #dc2626 0%, #e11d48 100%)'
              }
              icon={<SwapOutlined />}
            />
          </Col>
        </Row>

        {/* Row 2: Secondary KPI Strip (Leakage & Efficiency) */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} md={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Space>
                  <CreditCardOutlined style={{ color: '#10b981', fontSize: 16 }} />
                  <Text strong>Cash Collection Efficiency</Text>
                </Space>
                <Tag color={metrics.collectionRate >= 70 ? 'green' : metrics.collectionRate >= 40 ? 'orange' : 'red'}>
                  {formatPercent(metrics.collectionRate)}
                </Tag>
              </div>
              <Progress
                percent={Number(metrics.collectionRate.toFixed(1))}
                strokeColor={{ '0%': '#10b981', '100%': '#0ea5e9' }}
                showInfo={false}
                size="small"
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatCurrency(metrics.cashReceived, 0)} collected upfront vs {formatCurrency(metrics.creditBalance, 0)} on credit
              </Text>
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Space>
                  <PercentageOutlined style={{ color: '#f59e0b', fontSize: 16 }} />
                  <Text strong>Discount Leakage</Text>
                </Space>
                <Tag color="gold">{formatPercent(metrics.discountRate)} of gross</Tag>
              </div>
              <Title level={4} style={{ margin: '2px 0 4px' }}>
                {formatCurrency(metrics.discount)}
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Total promotional & invoice discounts granted
              </Text>
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Space>
                  <RollbackOutlined style={{ color: '#ef4444', fontSize: 16 }} />
                  <Text strong>Sale Returns</Text>
                </Space>
                <Tag color={metrics.returnRate > 5 ? 'red' : 'blue'}>{formatPercent(metrics.returnRate)} return rate</Tag>
              </div>
              <Title level={4} style={{ margin: '2px 0 4px', color: metrics.returns > 0 ? '#ef4444' : undefined }}>
                {formatCurrency(metrics.returns)}
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {metrics.returnInvoices} return vouchers ({saleSummary?.totalReturnQty?.toLocaleString() ?? 0} units)
              </Text>
            </Card>
          </Col>
        </Row>

        {/* Row 3: Revenue Trajectory + Cash vs Credit Split */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={16}>
            <Card
              title={<Text strong>Revenue &amp; Collection Trajectory</Text>}
              extra={<Text type="secondary" style={{ fontSize: 12 }}>Net Sales vs Cash Collected &amp; Credit</Text>}
              style={cardStyle}
            >
              {salesVsPurchaseSeries.length === 0 ? (
                <Empty description="No sales data in selected period" style={{ padding: '60px 0' }} />
              ) : (
                <div style={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={salesVsPurchaseSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="netSalesArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} />
                      <YAxis width={56} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} tickFormatter={formatAxisValue} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                      />
                      <Legend iconType="circle" />
                      <Area type="monotone" dataKey="sales" name="Net Sales" stroke="#4f46e5" strokeWidth={2.5} fill="url(#netSalesArea)" />
                      <Bar dataKey="cash" name="Cash Collected" fill="#10b981" radius={[4, 4, 0, 0]} barSize={18} />
                      <Line type="monotone" dataKey="credit" name="Credit Balance" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={8}>
            <Card title={<Text strong>Cash vs Credit Mix</Text>} style={cardStyle}>
              {metrics.cashReceived + metrics.creditBalance <= 0 ? (
                <Empty description="No payment split data" style={{ padding: '60px 0' }} />
              ) : (
                <div style={{ height: 320, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentSplitData}
                        cx="50%"
                        cy="46%"
                        innerRadius={64}
                        outerRadius={98}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {paymentSplitData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any) => formatCurrency(Number(value), 0)}
                      />
                      <Legend iconType="circle" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>
        </Row>

        {/* Row 4: Sales vs Purchases Comparison + Top Revenue Products */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={12}>
            <Card
              title={
                <Space>
                  <ShoppingOutlined style={{ color: token.colorPrimary }} />
                  <Text strong>Sales vs Purchases Volume</Text>
                </Space>
              }
              style={cardStyle}
            >
              {salesVsPurchaseSeries.length === 0 ? (
                <Empty description="No comparison data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 300, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesVsPurchaseSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} />
                      <YAxis width={56} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} tickFormatter={formatAxisValue} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                      />
                      <Legend iconType="circle" />
                      <Bar dataKey="sales" name="Net Sales" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="purchases" name="Net Purchases" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title={<Text strong>Top Revenue-Generating Products</Text>} style={cardStyle}>
              {topRevenueItems.length === 0 ? (
                <Empty description="No product revenue data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 300, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topRevenueItems} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                      <YAxis type="category" dataKey="name" width={135} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any) => [formatCurrency(Number(value), 0), 'Sales Revenue']}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                      />
                      <Bar dataKey="sales" fill="#6366f1" radius={[0, 6, 6, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>
        </Row>

        {/* Row 5: Period Breakdown Table */}
        <Card title={<Text strong>Period-by-Period Sales Breakdown</Text>} style={cardStyle}>
          <Table<SaleSummaryLine>
            columns={periodColumns}
            dataSource={saleSummary?.lines ?? []}
            rowKey="periodKey"
            size="small"
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 760 }}
          />
        </Card>
      </Spin>
    </div>
  );
};
