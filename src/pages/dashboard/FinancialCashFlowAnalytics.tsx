import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Row, Col, Card, Typography, Table, Tag, Spin, message, Segmented, Progress, Empty, Space,
} from 'antd';
import {
  BankOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  SafetyCertificateOutlined,
  WalletOutlined,
  AuditOutlined,
} from '@ant-design/icons';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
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
  dashboardService,
  type DashboardStatsDto,
  type CashFlowTrendDto,
  type ExpenseCategoryDto,
  type RecentExpenseDto,
  type RecentPaymentDto,
  type TrendGranularity,
} from '../../services/dashboardService';
import {
  reportService,
  type IncomeSummaryLine,
  type BalanceSheetLine,
} from '../../services/reportService';
import { getVoucherRoute } from '../../utils/voucherNavigation';
import {
  AnalyticsDateBar,
  formatAxisValue,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  useAnalyticsTheme,
} from './analyticsShared';

const { Title, Text } = Typography;

const EXPENSE_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#8b5cf6', '#06b6d4'];

export const FinancialCashFlowAnalytics: React.FC = () => {
  const navigate = useNavigate();
  const { token, gridStroke, axisTick, tooltipStyle, cardStyle } = useAnalyticsTheme();

  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [granularity, setGranularity] = useState<TrendGranularity>('monthly');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState<DashboardStatsDto | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlowTrendDto[]>([]);
  const [expensesByCategory, setExpensesByCategory] = useState<ExpenseCategoryDto[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<RecentExpenseDto[]>([]);
  const [recentPayments, setRecentPayments] = useState<RecentPaymentDto[]>([]);
  const [incomeLines, setIncomeLines] = useState<IncomeSummaryLine[]>([]);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetLine[]>([]);

  const fromDate = dateRange[0].format('YYYY-MM-DD');
  const toDate = dateRange[1].format('YYYY-MM-DD');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const range = { fromDate, toDate };
      const [statsRes, cfRes, expCatRes, recExpRes, recPayRes, incRes, bsRes] = await Promise.all([
        dashboardService.getStats(range),
        dashboardService.getCashFlowTrend(range, granularity),
        dashboardService.getExpensesByCategory(range),
        dashboardService.getRecentExpenses(range),
        dashboardService.getRecentPayments(range),
        reportService.getIncomeSummary(range).catch(() => [] as IncomeSummaryLine[]),
        reportService.getBalanceSheet({ toDate }).catch(() => [] as BalanceSheetLine[]),
      ]);
      setStats(statsRes);
      setCashFlow(cfRes);
      setExpensesByCategory(expCatRes);
      setRecentExpenses(recExpRes);
      setRecentPayments(recPayRes);
      setIncomeLines(incRes);
      setBalanceSheet(bsRes);
    } catch {
      message.error('Failed to load financial & cash flow analytics');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, granularity]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const treasury = useMemo(() => {
    const cashIn = stats?.cashInMTD ?? 0;
    const cashOut = stats?.cashOutMTD ?? 0;
    const netCash = cashIn - cashOut;
    const coverageRatio = cashOut > 0 ? cashIn / cashOut : cashIn > 0 ? 10 : 0;

    const revenue = incomeLines
      .filter((x) => (x.vType || '').toLowerCase().includes('sale'))
      .reduce((s, x) => s + Math.abs(x.bal), 0);
    const cogs = incomeLines
      .filter((x) => (x.vType || '').toLowerCase().includes('cost'))
      .reduce((s, x) => s + Math.abs(x.bal), 0);
    const grossProfit = revenue - cogs;
    const opEx = incomeLines
      .filter((x) => (x.vType || '').toLowerCase().includes('expense'))
      .reduce((s, x) => s + Math.abs(x.bal), 0);
    const netIncome = grossProfit - opEx;
    const expenseRatio = revenue > 0 ? (opEx / revenue) * 100 : 0;
    const netMargin = revenue > 0 ? (netIncome / revenue) * 100 : 0;

    const totalAssets = balanceSheet
      .filter((x) => (x.lvl1 || '').toLowerCase().includes('asset'))
      .reduce((s, x) => s + Math.abs(x.curBal), 0);
    const totalLiabilities = balanceSheet
      .filter((x) => (x.lvl1 || '').toLowerCase().includes('liabilit'))
      .reduce((s, x) => s + Math.abs(x.curBal), 0);
    const totalEquity = balanceSheet
      .filter((x) => !(x.lvl1 || '').toLowerCase().includes('asset') && !(x.lvl1 || '').toLowerCase().includes('liabilit'))
      .reduce((s, x) => s + Math.abs(x.curBal), 0);
    const debtToAssetPct = totalAssets > 0 ? Math.min(100, (totalLiabilities / totalAssets) * 100) : 0;

    return {
      cashIn,
      cashOut,
      netCash,
      coverageRatio,
      revenue,
      cogs,
      grossProfit,
      opEx,
      netIncome,
      expenseRatio,
      netMargin,
      totalAssets,
      totalLiabilities,
      totalEquity,
      debtToAssetPct,
    };
  }, [stats, incomeLines, balanceSheet]);

  const cashFlowEnriched = useMemo(
    () =>
      cashFlow.map((row) => ({
        ...row,
        net: row.cashIn - row.cashOut,
      })),
    [cashFlow]
  );

  const pnlBridgeData = useMemo(
    () => [
      { stage: 'Revenue', amount: treasury.revenue, fill: '#2563eb' },
      { stage: 'COGS', amount: treasury.cogs, fill: '#94a3b8' },
      { stage: 'Gross Profit', amount: treasury.grossProfit, fill: '#0ea5e9' },
      { stage: 'Op. Expenses', amount: treasury.opEx, fill: '#f97316' },
      { stage: 'Net Income', amount: treasury.netIncome, fill: treasury.netIncome >= 0 ? '#10b981' : '#ef4444' },
    ],
    [treasury]
  );

  const balanceComposition = useMemo(
    () => [
      { name: 'Assets', value: Math.max(0, treasury.totalAssets), color: '#2563eb' },
      { name: 'Liabilities', value: Math.max(0, treasury.totalLiabilities), color: '#ef4444' },
      { name: 'Equity', value: Math.max(0, treasury.totalEquity), color: '#10b981' },
    ].filter((x) => x.value > 0),
    [treasury]
  );

  const paymentColumns = [
    {
      title: 'Voucher',
      dataIndex: 'id',
      key: 'id',
      render: (t: string, r: RecentPaymentDto) => {
        const route = getVoucherRoute(t, r.type === 'In' ? 'RV' : 'PV');
        return route ? (
          <a onClick={(e) => { e.preventDefault(); navigate(route); }}>#{t}</a>
        ) : (
          <Text strong>#{t}</Text>
        );
      },
    },
    { title: 'Date', dataIndex: 'date', key: 'date' },
    { title: 'Counterparty', dataIndex: 'party', key: 'party' },
    {
      title: 'Flow',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right' as const,
      render: (a: number, r: RecentPaymentDto) => (
        <Tag color={r.type === 'In' ? 'green' : 'red'} style={{ margin: 0, fontWeight: 600 }}>
          {r.type === 'In' ? '+' : '-'}{formatCurrency(a, 0)}
        </Tag>
      ),
    },
  ];

  const expenseColumns = [
    {
      title: 'Voucher',
      dataIndex: 'id',
      key: 'id',
      render: (t: string) => {
        const route = getVoucherRoute(t, 'PV');
        return route ? (
          <a onClick={(e) => { e.preventDefault(); navigate(route); }}>#{t}</a>
        ) : (
          <Text strong>#{t}</Text>
        );
      },
    },
    { title: 'Expense Head', dataIndex: 'category', key: 'category' },
    { title: 'Date', dataIndex: 'date', key: 'date' },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right' as const,
      render: (a: number) => <Text type="danger" strong>-{formatCurrency(a, 0)}</Text>,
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
            value={granularity}
            onChange={(val) => setGranularity(val as TrendGranularity)}
            options={[
              { label: 'Daily', value: 'daily' },
              { label: 'Monthly', value: 'monthly' },
            ]}
          />
        }
      />

      <Spin spinning={loading}>
        {/* Row 1: Fintech Dark Treasury Command Banner */}
        <div
          style={{
            background: 'linear-gradient(125deg, #0f172a 0%, #1e293b 55%, #0f766e 100%)',
            borderRadius: 18,
            padding: '24px 26px',
            color: '#f8fafc',
            marginBottom: 18,
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.22)',
          }}
        >
          <Row gutter={[24, 16]} align="middle">
            <Col xs={24} lg={9}>
              <Space align="center" style={{ marginBottom: 6 }}>
                <BankOutlined style={{ color: '#5eead4', fontSize: 18 }} />
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#94a3b8', fontWeight: 600 }}>
                  Net Treasury Cash Position
                </span>
              </Space>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, color: treasury.netCash >= 0 ? '#5eead4' : '#fca5a5' }}>
                {treasury.netCash >= 0 ? '+' : ''}{formatCurrency(treasury.netCash, 0)}
              </div>
              <div style={{ marginTop: 10, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: 8, fontSize: 12 }}>
                  Inflow Coverage: <strong>{treasury.coverageRatio.toFixed(2)}x</strong>
                </span>
                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: 8, fontSize: 12 }}>
                  Net P&amp;L Margin: <strong>{formatPercent(treasury.netMargin)}</strong>
                </span>
              </div>
            </Col>

            <Col xs={24} sm={8} lg={5}>
              <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ArrowUpOutlined style={{ color: '#34d399' }} /> Cash &amp; Bank In
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, color: '#34d399' }}>
                  {formatCompactCurrency(treasury.cashIn)}
                </div>
              </div>
            </Col>

            <Col xs={24} sm={8} lg={5}>
              <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ArrowDownOutlined style={{ color: '#fb7185' }} /> Cash &amp; Bank Out
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, color: '#fb7185' }}>
                  {formatCompactCurrency(treasury.cashOut)}
                </div>
              </div>
            </Col>

            <Col xs={24} sm={8} lg={5}>
              <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <WalletOutlined style={{ color: '#fbbf24' }} /> Operating Expenses
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, color: '#fbbf24' }}>
                  {formatCompactCurrency(treasury.opEx)}
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                  {formatPercent(treasury.expenseRatio)} of revenue
                </div>
              </div>
            </Col>
          </Row>
        </div>

        {/* Row 2: Balance Sheet Position Pills */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} sm={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <Space style={{ marginBottom: 6 }}>
                <SafetyCertificateOutlined style={{ color: '#2563eb' }} />
                <Text type="secondary" strong>Total Assets</Text>
              </Space>
              <Title level={3} style={{ margin: '2px 0' }}>{formatCompactCurrency(treasury.totalAssets)}</Title>
              <Text type="secondary" style={{ fontSize: 12 }}>As of {dateRange[1].format('DD MMM YYYY')}</Text>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Space>
                  <AuditOutlined style={{ color: '#ef4444' }} />
                  <Text type="secondary" strong>Total Liabilities</Text>
                </Space>
                <Tag color={treasury.debtToAssetPct > 60 ? 'red' : 'blue'}>{formatPercent(treasury.debtToAssetPct)} debt ratio</Tag>
              </div>
              <Title level={3} style={{ margin: '2px 0' }}>{formatCompactCurrency(treasury.totalLiabilities)}</Title>
              <Progress percent={Number(treasury.debtToAssetPct.toFixed(1))} size="small" showInfo={false} strokeColor="#ef4444" />
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card style={cardStyle} styles={{ body: { padding: '16px 20px' } }}>
              <Space style={{ marginBottom: 6 }}>
                <BankOutlined style={{ color: '#10b981' }} />
                <Text type="secondary" strong>Net Equity &amp; Retained Earnings</Text>
              </Space>
              <Title level={3} style={{ margin: '2px 0', color: '#10b981' }}>{formatCompactCurrency(treasury.totalEquity)}</Title>
              <Text type="secondary" style={{ fontSize: 12 }}>Period Net Income: {formatCompactCurrency(treasury.netIncome)}</Text>
            </Card>
          </Col>
        </Row>

        {/* Row 3: Cash Flow Composed Chart + P&L Bridge */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={14}>
            <Card
              title={<Text strong>Treasury Cash Flow &amp; Net Movement</Text>}
              extra={<Text type="secondary" style={{ fontSize: 12 }}>Inflow vs Outflow with Net Line</Text>}
              style={cardStyle}
            >
              {cashFlowEnriched.length === 0 ? (
                <Empty description="No cash flow data" style={{ padding: '48px 0' }} />
              ) : (
                <div style={{ height: 310, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={cashFlowEnriched} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} />
                      <YAxis width={56} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 12 }} tickFormatter={formatAxisValue} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any, name: any) => [formatCurrency(Number(value), 0), name]}
                      />
                      <Legend iconType="circle" />
                      <Bar dataKey="cashIn" name="Cash In" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="cashOut" name="Cash Out" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Line type="monotone" dataKey="net" name="Net Cash" stroke={token.colorPrimary} strokeWidth={2.5} dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <Card title={<Text strong>Profit &amp; Loss Summary Bridge</Text>} style={cardStyle}>
              <div style={{ height: 310, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pnlBridgeData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                    <XAxis dataKey="stage" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                    <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                    <RechartsTooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: any) => [formatCurrency(Number(value), 0), 'Amount']}
                    />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={38}>
                      {pnlBridgeData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Col>
        </Row>

        {/* Row 4: Expense Concentration + Balance Sheet Composition */}
        <Row gutter={[16, 16]} style={{ marginBottom: 18 }}>
          <Col xs={24} lg={12}>
            <Card title={<Text strong>Top Operating Expense Heads</Text>} style={cardStyle}>
              {expensesByCategory.length === 0 ? (
                <Empty description="No expenses recorded in period" style={{ padding: '40px 0' }} />
              ) : (
                <div style={{ height: 260, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={expensesByCategory} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} tickFormatter={formatAxisValue} />
                      <YAxis type="category" dataKey="category" width={135} axisLine={false} tickLine={false} tick={{ fill: axisTick, fontSize: 11 }} />
                      <RechartsTooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: any) => [formatCurrency(Number(value), 0), 'Expense']}
                      />
                      <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={20}>
                        {expensesByCategory.map((_, idx) => (
                          <Cell key={idx} fill={EXPENSE_COLORS[idx % EXPENSE_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title={<Text strong>Balance Sheet Structure</Text>} style={cardStyle}>
              {balanceComposition.length === 0 ? (
                <Empty description="No balance sheet data" style={{ padding: '40px 0' }} />
              ) : (
                <div style={{ height: 260, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={balanceComposition}
                        cx="50%"
                        cy="46%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {balanceComposition.map((entry, idx) => (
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

        {/* Row 5: Recent Treasury Activity & Expense Ledger */}
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card title={<Text strong>Recent Cash &amp; Bank Movements</Text>} style={cardStyle}>
              <Table
                columns={paymentColumns}
                dataSource={recentPayments}
                rowKey="id"
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title={<Text strong>Recent Operating Expenses</Text>} style={cardStyle}>
              <Table
                columns={expenseColumns}
                dataSource={recentExpenses}
                rowKey="id"
                size="small"
                pagination={false}
              />
            </Card>
          </Col>
        </Row>
      </Spin>
    </div>
  );
};
