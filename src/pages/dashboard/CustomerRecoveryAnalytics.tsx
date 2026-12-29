import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Row, Col, Card, Typography, Table, Tag, Spin, message, Progress, Input, Segmented, Empty, Space, Button,
} from 'antd';
import {
  TeamOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  SearchOutlined,
  FileSearchOutlined,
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
  type CustomerBalanceRecoveryResponse,
  type CustomerBalanceRecoveryLine,
  type ProfitByCustomerResponse,
} from '../../services/reportService';
import {
  AnalyticsDateBar,
  formatAxisValue,
  formatCompactCurrency,
  formatCurrency,
  useAnalyticsTheme,
} from './analyticsShared';

const { Title, Text } = Typography;

const STATUS_COLORS: Record<string, string> = {
  Cleared: '#10b981',
  Partial: '#f59e0b',
  Unpaid: '#ef4444',
  Advance: '#3b82f6',
};

export const CustomerRecoveryAnalytics: React.FC = () => {
  const navigate = useNavigate();
  const { token, gridStroke, axisTick, tooltipStyle, cardStyle } = useAnalyticsTheme();

  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchText, setSearchText] = useState('');

  const [recovery, setRecovery] = useState<CustomerBalanceRecoveryResponse | null>(null);
  const [customerProfit, setCustomerProfit] = useState<ProfitByCustomerResponse | null>(null);

  const fromDate = dateRange[0].format('YYYY-MM-DD');
  const toDate = dateRange[1].format('YYYY-MM-DD');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, profRes] = await Promise.all([
        reportService.getCustomerBalanceRecovery({ fromDate, toDate, balanceFilter: 'All' }),
        reportService.getProfitByCustomer({ fromDate, toDate }).catch(() => null),
      ]);
      setRecovery(recRes);
      setCustomerProfit(profRes);
    } catch {
      message.error('Failed to load customer & recovery analytics');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const lines = recovery?.lines ?? [];
  const summary = recovery?.summary;

  const statusDistribution = useMemo(() => {
    const counts: Record<string, number> = { Cleared: 0, Partial: 0, Unpaid: 0, Advance: 0 };
    for (const line of lines) {
      const key = counts[line.status] !== undefined ? line.status : 'Partial';
      counts[key] += 1;
    }
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([name, value]) => ({
        name,
        value,
        color: STATUS_COLORS[name] ?? '#64748b',
      }));
  }, [lines]);

  const topDebtors = useMemo(() => {
    return [...lines]
      .filter((l) => l.closingBalance > 0)
      .sort((a, b) => b.closingBalance - a.closingBalance)
      .slice(0, 8)
      .map((l) => ({
        name: l.customerTitle.length > 20 ? `${l.customerTitle.slice(0, 20)}…` : l.customerTitle,
        fullName: l.customerTitle,
        balance: l.closingBalance,
        recovered: l.recoveryAmount,
      }));
  }, [lines]);

  const topValueCustomers = useMemo(() => {
    return [...(customerProfit?.lines ?? [])]
      .sort((a, b) => b.totalSales - a.totalSales)
      .slice(0, 8)
      .map((c) => ({
        name: c.accountTitle.length > 18 ? `${c.accountTitle.slice(0, 18)}…` : c.accountTitle,
        fullName: c.accountTitle,
        sales: c.totalSales,
        profit: c.grossProfit,
      }));
  }, [customerProfit]);

  const unpaidCount = useMemo(() => lines.filter((l) => l.status === 'Unpaid').length, [lines]);
  const avgRevenuePerCustomer = useMemo(() => {
    const count = customerProfit?.customerCount ?? 0;
    return count > 0 ? (customerProfit?.totalSales ?? 0) / count : 0;
  }, [customerProfit]);

  const filteredLines = useMemo(() => {
    return lines
      .filter((l) => {
        if (statusFilter !== 'All' && l.status !== statusFilter) return false;
        if (searchText.trim()) {
          const q = searchText.toLowerCase();
          return (
            l.customerTitle.toLowerCase().includes(q) ||
            (l.phone || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.closingBalance - a.closingBalance);
  }, [lines, statusFilter, searchText]);

  const columns = [
    {
      title: 'Customer',
      dataIndex: 'customerTitle',
      key: 'customerTitle',
      render: (t: string, r: CustomerBalanceRecoveryLine) => (
        <div>
          <Text strong>{t}</Text>
          {r.phone && <div><Text type="secondary" style={{ fontSize: 11 }}>{r.phone}</Text></div>}
        </div>
      ),
    },
    {
      title: 'Prev. Balance',
      dataIndex: 'previousBalance',
      key: 'previousBalance',
      align: 'right' as const,
      render: (v: number) => formatCurrency(v, 0),
    },
    {
      title: 'Period Billing',
      dataIndex: 'currentBilling',
      key: 'currentBilling',
      align: 'right' as const,
      render: (v: number) => formatCurrency(v, 0),
    },
    {
      title: 'Recovered',
      dataIndex: 'recoveryAmount',
      key: 'recoveryAmount',
      align: 'right' as const,
      render: (v: number) => <Text style={{ color: '#10b981', fontWeight: 600 }}>{formatCurrency(v, 0)}</Text>,
    },
    {
      title: 'Closing Due',
      dataIndex: 'closingBalance',
      key: 'closingBalance',
      align: 'right' as const,
      sorter: (a: CustomerBalanceRecoveryLine, b: CustomerBalanceRecoveryLine) => a.closingBalance - b.closingBalance,
      render: (v: number) => (
        <Text strong style={{ color: v > 0 ? '#ef4444' : '#10b981' }}>
          {formatCurrency(v, 0)}
        </Text>
      ),
    },
    {
      title: 'Recovery %',
      dataIndex: 'recoveryPercentage',
      key: 'recoveryPercentage',
      width: 130,
      render: (pct: number) => (
        <Progress
          percent={Math.min(100, Math.max(0, Number(pct.toFixed(0))))}
          size="small"
          strokeColor={pct >= 80 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#ef4444'}
        />
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s: string) => {
        const color = s === 'Cleared' ? 'green' : s === 'Partial' ? 'orange' : s === 'Advance' ? 'blue' : 'red';
        return <Tag color={color} style={{ margin: 0 }}>{s}</Tag>;
      },
    },
    {
      title: 'Ledger',
      key: 'action',
      width: 80,
      align: 'center' as const,
      render: (_: any, r: CustomerBalanceRecoveryLine) => (
        <Button
          type="link"
          size="small"
          icon={<FileSearchOutlined />}
          onClick={() =>
            navigate(
              `/reports/account-statement?account=${encodeURIComponent(r.customerAccountId)}&fromDate=${fromDate}&toDate=${toDate}`
            )
          }
        >
          View
        </Button>
      ),
    },
  ];

  const overallRate = Number((summary?.overallRecoveryRate ?? 0).toFixed(1));

  return (
    <div style={{ paddingBottom: 32 }}>
      <AnalyticsDateBar
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onRefresh={fetchData}
        loading={loading}
      />

      <Spin spinning={loading}>
        {/* Row 1: CRM Bento Grid — Recovery Gauge + Receivable KPIs */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={8}>
            <Card
              style={{
                ...cardStyle,
                background: token.colorBgContainer,
              }}
              styles={{ body: { padding: '20px 22px', display: 'flex', alignItems: 'center', gap: 20, height: '100%' } }}
            >
              <Progress
                type="dashboard"
                percent={Math.min(100, Math.max(0, overallRate))}
                size={112}
                strokeWidth={10}
                strokeColor={{ '0%': '#0ea5e9', '100%': '#10b981' }}
                format={(p) => (
                  <div style={{ lineHeight: 1.1 }}>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{p}%</div>
                    <div style={{ fontSize: 10, color: token.colorTextSecondary }}>Recovered</div>
                  </div>
                )}
              />
              <div style={{ minWidth: 0 }}>
                <Text type="secondary" style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase' }}>
                  Collection Performance
                </Text>
                <Title level={4} style={{ margin: '4px 0' }}>
                  {formatCompactCurrency(summary?.totalRecovery ?? 0)}
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Collected out of {formatCompactCurrency(summary?.totalDue ?? 0)} total due
                </Text>
              </div>
            </Card>
          </Col>

          <Col xs={24} lg={16}>
            <Row gutter={[16, 16]} style={{ height: '100%' }}>
              <Col xs={24} sm={12}>
                <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
                  <Space style={{ marginBottom: 4 }}>
                    <ClockCircleOutlined style={{ color: '#ef4444' }} />
                    <Text type="secondary" strong>Closing Receivables</Text>
                  </Space>
                  <Title level={3} style={{ margin: '4px 0', color: '#ef4444' }}>
                    {formatCompactCurrency(summary?.totalClosingBalance ?? 0)}
                  </Title>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Prev: {formatCompactCurrency(summary?.totalPreviousBalance ?? 0)} · New Billing: {formatCompactCurrency(summary?.totalCurrentBilling ?? 0)}
                  </Text>
                </Card>
              </Col>
              <Col xs={24} sm={12}>
                <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
                  <Space style={{ marginBottom: 4 }}>
                    <TeamOutlined style={{ color: '#2563eb' }} />
                    <Text type="secondary" strong>Active Customer Portfolio</Text>
                  </Space>
                  <Title level={3} style={{ margin: '4px 0' }}>
                    {(summary?.totalCustomers ?? 0).toLocaleString()} Accounts
                  </Title>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Avg Sales / Customer: {formatCompactCurrency(avgRevenuePerCustomer)}
                  </Text>
                </Card>
              </Col>
              <Col xs={24} sm={12}>
                <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
                  <Space style={{ marginBottom: 4 }}>
                    <ExclamationCircleOutlined style={{ color: '#f59e0b' }} />
                    <Text type="secondary" strong>Unpaid / Attention Accounts</Text>
                  </Space>
                  <Title level={3} style={{ margin: '4px 0', color: unpaidCount > 0 ? '#f59e0b' : '#10b981' }}>
                    {unpaidCount} Customers
                  </Title>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Zero recovery recorded in selected period
                  </Text>
                </Card>
              </Col>
              <Col xs={24} sm={12}>
                <Card style={cardStyle} styles={{ body: { padding: '16px 18px' } }}>
                  <Space style={{ marginBottom: 4 }}>
                    <CheckCircleOutlined style={{ color: '#10b981' }} />
                    <Text type="secondary" strong>Recovery Discounts</Text>
                  </Space>
                  <Title level={3} style={{ margin: '4px 0' }}>
                    {formatCompactCurrency(summary?.totalDiscount ?? 0)}
                  </Title>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Settlement discounts allowed during collections
                  </Text>
                </Card>
              </Col>
            </Row>
          </Col>
        </Row>

        {/* Row 2: Top Debtors + Status Breakdown */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={15}>
            <Card title={<Text strong>Top Outstanding Customer Balances</Text>} style={cardStyle}>
              {topDebtors.length === 0 ? (
                <Empty description="No outstanding receivables" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 300, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topDebtors} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                      <YAxis type="category" dataKey="name" width={140} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                      />
                      <Legend iconType="circle" />
                      <Bar dataKey="balance" name="Closing Due" fill="#ef4444" radius={[0, 5, 5, 0]} barSize={14} />
                      <Bar dataKey="recovered" name="Recovered" fill="#10b981" radius={[0, 5, 5, 0]} barSize={14} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={9}>
            <Card title={<Text strong>Account Recovery Status Mix</Text>} style={cardStyle}>
              {statusDistribution.length === 0 ? (
                <Empty description="No customer status data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 300, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        cx="50%"
                        cy="46%"
                        innerRadius={60}
                        outerRadius={92}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {statusDistribution.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [`${value} accounts`, name]}
                      />
                      <Legend iconType="circle" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>
        </Row>

        {/* Row 3: Top Customers by Sales & Profit */}
        <Card title={<Text strong>Highest-Value Customers (Sales vs Gross Profit)</Text>} style={{ ...cardStyle, marginBottom: 18 }}>
          {topValueCustomers.length === 0 ? (
            <Empty description="No customer sales data" style={{ padding: '36px 0' }} />
          ) : (
            <div style={{ height: 270, width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topValueCustomers} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                  <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                  <RechartsTooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  />
                  <Legend iconType="circle" />
                  <Bar dataKey="sales" name="Total Sales" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="profit" name="Gross Profit" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Row 4: Interactive Collections Watchlist */}
        <Card
          title={<Text strong>Customer Collections Watchlist</Text>}
          extra={
            <Space wrap>
              <Input
                placeholder="Search customer or phone..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                allowClear
                style={{ width: 220 }}
              />
              <Segmented
                size="small"
                value={statusFilter}
                onChange={(val) => setStatusFilter(String(val))}
                options={['All', 'Unpaid', 'Partial', 'Cleared', 'Advance']}
              />
            </Space>
          }
          style={cardStyle}
        >
          <Table<CustomerBalanceRecoveryLine>
            columns={columns}
            dataSource={filteredLines}
            rowKey="customerAccountId"
            size="small"
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 860 }}
          />
        </Card>
      </Spin>
    </div>
  );
};
