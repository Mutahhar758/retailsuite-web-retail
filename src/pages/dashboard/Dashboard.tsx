import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Row, Col, Card, Typography, Table, Tag, Spin, message, DatePicker, Segmented } from 'antd';
import {
  ShoppingCartOutlined,
  BankOutlined,
  WalletOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, BarChart, Bar
} from 'recharts';
import dayjs, { Dayjs } from 'dayjs';
import type {
  DashboardStatsDto,
  SalesTrendDto,
  CashFlowTrendDto,
  ExpenseCategoryDto,
  RecentExpenseDto,
  StockStatusDto,
  RecentPaymentDto,
  TrendGranularity,
} from '../../services/dashboardService';
import { dashboardService } from '../../services/dashboardService';
import { getVoucherRoute } from '../../utils/voucherNavigation';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const COLORS = ['#16a34a', '#1677ff', '#faad14', '#f5222d', '#722ed1'];

// Tables Columns Definitions
const buildPaymentColumns = (navigate: ReturnType<typeof useNavigate>) => [
  {
    title: 'Voucher',
    dataIndex: 'id',
    key: 'id',
    render: (t: string, r: RecentPaymentDto) => {
      const route = getVoucherRoute(t, r.type === 'In' ? 'RV' : 'PV');
      return route ? (
        <a
          className="text-blue-600 font-medium"
          onClick={(e) => {
            e.preventDefault();
            navigate(route);
          }}
        >
          #{t}
        </a>
      ) : (
        <span className="text-blue-600 font-medium">#{t}</span>
      );
    },
  },
  { title: 'Date', dataIndex: 'date', key: 'date' },
  { title: 'Party', dataIndex: 'party', key: 'party' },
  {
    title: 'Amount', dataIndex: 'amount', key: 'amount', render: (a: number, r: RecentPaymentDto) => (
      <span className={`font-semibold ${r.type === 'In' ? 'text-green-600' : 'text-red-600'}`}>
        {r.type === 'In' ? '+' : '-'}Rs. {a.toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </span>
    )
  },
  {
    title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => (
      <Tag color={s === 'Completed' ? 'green' : 'orange'} className="border-gray-200">{s.toUpperCase()}</Tag>
    )
  },
];

const buildExpenseColumns = (navigate: ReturnType<typeof useNavigate>) => [
  {
    title: 'Voucher',
    dataIndex: 'id',
    key: 'id',
    render: (t: string) => {
      const route = getVoucherRoute(t, 'PV');
      return route ? (
        <a
          className="text-purple-600 font-medium"
          onClick={(e) => {
            e.preventDefault();
            navigate(route);
          }}
        >
          #{t}
        </a>
      ) : (
        <span className="text-purple-600 font-medium">#{t}</span>
      );
    },
  },
  { title: 'Category', dataIndex: 'category', key: 'category' },
  { title: 'Date', dataIndex: 'date', key: 'date' },
  { title: 'Amount', dataIndex: 'amount', key: 'amount', render: (a: number) => <span className="text-red-600 font-medium">-Rs. {a.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span> },
];

const stockColumns = [
  { title: 'Code', dataIndex: 'code', key: 'code', render: (t: string) => <a className="text-gray-600 font-mono">{t}</a> },
  { title: 'Item Name', dataIndex: 'name', key: 'name' },
  {
    title: 'Quantity', dataIndex: 'qty', key: 'qty', render: (q: number, record: StockStatusDto) => (
      <span className={record.status === 'Low Stock' ? 'text-amber-600 font-bold' : (record.status === 'Out of Stock' ? 'text-red-600 font-bold' : 'text-green-600 font-semibold')}>
        {q.toLocaleString()}
      </span>
    )
  },
  { title: 'Value', dataIndex: 'value', key: 'value', render: (v: number) => `Rs. ${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}` },
  {
    title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => (
      <Tag color={s === 'In Stock' ? 'blue' : (s === 'Low Stock' ? 'orange' : 'red')}>{s}</Tag>
    )
  },
];

const formatCurrency = (val: number) =>
  `Rs. ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatAxisValue = (value: number) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${value}`;
};

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  prefix: React.ReactNode;
  iconColor: string;
  iconBg: string;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, subtitle, prefix, iconColor, iconBg }) => (
  <Card
    bordered={false}
    styles={{ body: { padding: '18px 20px' } }}
    style={{ borderRadius: 12, border: '1px solid #f0f0f0', height: '100%' }}
    className="shadow-sm hover:shadow-md transition-all"
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <Text type="secondary" style={{ fontSize: 13, fontWeight: 500, display: 'block' }}>{title}</Text>
        <Title
          level={3}
          style={{
            marginTop: 6,
            marginBottom: 0,
            fontFamily: 'Calibri, sans-serif',
            fontWeight: 700,
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
          }}
        >
          {value}
        </Title>
        {subtitle && (
          <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 6 }}>
            {subtitle}
          </Text>
        )}
      </div>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          backgroundColor: iconBg,
          color: iconColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 20,
          flexShrink: 0,
        }}
      >
        {prefix}
      </div>
    </div>
  </Card>
);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const paymentColumns = useMemo(() => buildPaymentColumns(navigate), [navigate]);
  const expenseColumns = useMemo(() => buildExpenseColumns(navigate), [navigate]);
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('month'), dayjs()]);
  const [salesGranularity, setSalesGranularity] = useState<TrendGranularity>('daily');
  const [cashFlowGranularity, setCashFlowGranularity] = useState<TrendGranularity>('monthly');

  const [stats, setStats] = useState<DashboardStatsDto | null>(null);
  const [salesTrend, setSalesTrend] = useState<SalesTrendDto[]>([]);
  const [cashFlowTrend, setCashFlowTrend] = useState<CashFlowTrendDto[]>([]);
  const [expensesByCategory, setExpensesByCategory] = useState<ExpenseCategoryDto[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<RecentExpenseDto[]>([]);
  const [stockStatus, setStockStatus] = useState<StockStatusDto[]>([]);
  const [recentPayments, setRecentPayments] = useState<RecentPaymentDto[]>([]);

  const [loading, setLoading] = useState({
    stats: true,
    salesTrend: true,
    cashFlowTrend: true,
    expenses: true,
    stock: true,
    payments: true,
  });

  const fromDateStr = dateRange[0].format('YYYY-MM-DD');
  const toDateStr = dateRange[1].format('YYYY-MM-DD');

  const periodLabel = useMemo(() => {
    if (fromDateStr === toDateStr) {
      return dateRange[0].format('DD MMM YYYY');
    }
    return `${dateRange[0].format('DD MMM')} - ${dateRange[1].format('DD MMM YYYY')}`;
  }, [dateRange, fromDateStr, toDateStr]);

  const rangePresets: { label: string; value: [Dayjs, Dayjs] }[] = useMemo(
    () => [
      { label: 'Today', value: [dayjs(), dayjs()] },
      { label: 'Yesterday', value: [dayjs().subtract(1, 'day'), dayjs().subtract(1, 'day')] },
      { label: 'Last 7 Days', value: [dayjs().subtract(6, 'day'), dayjs()] },
      { label: 'This Month', value: [dayjs().startOf('month'), dayjs()] },
      { label: 'Last 30 Days', value: [dayjs().subtract(29, 'day'), dayjs()] },
      { label: 'Last Month', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
      { label: 'This Year', value: [dayjs().startOf('year'), dayjs()] },
    ],
    []
  );

  const cardClass = 'shadow-sm border border-gray-200 h-full hover:shadow-md transition-shadow rounded-xl';

  // Fetch non-granularity widgets whenever date range changes
  useEffect(() => {
    const range = { fromDate: fromDateStr, toDate: toDateStr };
    setLoading(prev => ({
      ...prev,
      stats: true,
      expenses: true,
      stock: true,
      payments: true,
    }));

    dashboardService
      .getStats(range)
      .then(setStats)
      .catch(() => message.error('Failed to load stats'))
      .finally(() => setLoading(prev => ({ ...prev, stats: false })));

    dashboardService
      .getExpensesByCategory(range)
      .then(setExpensesByCategory)
      .catch(() => message.error('Failed to load expense categories'))
      .finally(() => setLoading(prev => ({ ...prev, expenses: false })));

    dashboardService
      .getRecentExpenses(range)
      .then(setRecentExpenses)
      .catch(() => message.error('Failed to load recent expenses'));

    dashboardService
      .getStockStatus(toDateStr)
      .then(setStockStatus)
      .catch(() => message.error('Failed to load stock status'))
      .finally(() => setLoading(prev => ({ ...prev, stock: false })));

    dashboardService
      .getRecentPayments(range)
      .then(setRecentPayments)
      .catch(() => message.error('Failed to load recent transactions'))
      .finally(() => setLoading(prev => ({ ...prev, payments: false })));
  }, [fromDateStr, toDateStr]);

  // Fetch sales trend when date range or sales granularity changes
  useEffect(() => {
    const range = { fromDate: fromDateStr, toDate: toDateStr };
    setLoading(prev => ({ ...prev, salesTrend: true }));

    dashboardService
      .getSalesTrend(range, salesGranularity)
      .then(setSalesTrend)
      .catch(() => message.error('Failed to load sales trend'))
      .finally(() => setLoading(prev => ({ ...prev, salesTrend: false })));
  }, [fromDateStr, toDateStr, salesGranularity]);

  // Fetch cash & bank flow trend when date range or cash flow granularity changes
  useEffect(() => {
    const range = { fromDate: fromDateStr, toDate: toDateStr };
    setLoading(prev => ({ ...prev, cashFlowTrend: true }));

    dashboardService
      .getCashFlowTrend(range, cashFlowGranularity)
      .then(setCashFlowTrend)
      .catch(() => message.error('Failed to load cash & bank flow trend'))
      .finally(() => setLoading(prev => ({ ...prev, cashFlowTrend: false })));
  }, [fromDateStr, toDateStr, cashFlowGranularity]);

  const handleRangeChange = (dates: null | [Dayjs | null, Dayjs | null]) => {
    if (dates && dates[0] && dates[1]) {
      setDateRange([dates[0], dates[1]]);
    }
  };

  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHeaderSlot(document.getElementById('page-header-extra'));
  }, []);

  const rangePickerNode = (
    <RangePicker
      value={dateRange}
      onChange={handleRangeChange}
      presets={rangePresets}
      format="DD MMM YYYY"
      allowClear={false}
      size="middle"
      style={{ borderRadius: 8, height: 36 }}
    />
  );

  return (
    <div style={{ paddingBottom: 32 }}>
      {headerSlot ? createPortal(rangePickerNode, headerSlot) : (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          {rangePickerNode}
        </div>
      )}

      {/* --- ROW 1: KEY STATS --- */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} lg={6}>
          <Spin spinning={loading.stats}>
            <StatCard
              title="Total Sales"
              value={stats ? formatCurrency(stats.totalSalesMTD) : 'Rs. 0.00'}
              subtitle={periodLabel}
              prefix={<ShoppingCartOutlined />}
              iconColor="#2563eb"
              iconBg="#eff6ff"
            />
          </Spin>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Spin spinning={loading.stats}>
            <StatCard
              title="Cash & Bank In"
              value={stats ? formatCurrency(stats.cashInMTD) : 'Rs. 0.00'}
              subtitle={periodLabel}
              prefix={<BankOutlined />}
              iconColor="#16a34a"
              iconBg="#f0fdf4"
            />
          </Spin>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Spin spinning={loading.stats}>
            <StatCard
              title="Cash & Bank Out"
              value={stats ? formatCurrency(stats.cashOutMTD) : 'Rs. 0.00'}
              subtitle={periodLabel}
              prefix={<WalletOutlined />}
              iconColor="#dc2626"
              iconBg="#fef2f2"
            />
          </Spin>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Spin spinning={loading.stats}>
            <StatCard
              title="Total Stock Value"
              value={stats ? formatCurrency(stats.totalStockValue) : 'Rs. 0.00'}
              subtitle={`As of ${dateRange[1].format('DD MMM YYYY')}`}
              prefix={<AppstoreOutlined />}
              iconColor="#0d9488"
              iconBg="#f0fdfa"
            />
          </Spin>
        </Col>
      </Row>

      {/* --- ROW 2: SALES & CASH/BANK FLOW GRAPHS --- */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} lg={12}>
          <Card
            title={<span style={{ fontWeight: 700, color: '#374151' }}>Sales Trend</span>}
            extra={
              <Segmented
                size="small"
                options={[
                  { label: 'Daily', value: 'daily' },
                  { label: 'Monthly', value: 'monthly' },
                ]}
                value={salesGranularity}
                onChange={(val) => setSalesGranularity(val as TrendGranularity)}
              />
            }
            bordered={true}
            className={cardClass}
          >
            <Spin spinning={loading.salesTrend}>
              <div style={{ height: 300, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1677ff" stopOpacity={0.12} />
                        <stop offset="95%" stopColor="#1677ff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8c8c8c', fontSize: 12 }} />
                    <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: '#8c8c8c', fontSize: 12 }} tickFormatter={formatAxisValue} />
                    <RechartsTooltip
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      formatter={(value: any) => [`Rs. ${Number(value).toLocaleString()}`, 'Sales']}
                    />
                    <Area type="monotone" dataKey="sales" stroke="#1677ff" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Spin>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title={<span style={{ fontWeight: 700, color: '#374151' }}>Cash &amp; Bank In vs Out</span>}
            extra={
              <Segmented
                size="small"
                options={[
                  { label: 'Daily', value: 'daily' },
                  { label: 'Monthly', value: 'monthly' },
                ]}
                value={cashFlowGranularity}
                onChange={(val) => setCashFlowGranularity(val as TrendGranularity)}
              />
            }
            bordered={true}
            className={cardClass}
          >
            <Spin spinning={loading.cashFlowTrend}>
              <div style={{ height: 300, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashFlowTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8c8c8c', fontSize: 12 }} />
                    <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: '#8c8c8c', fontSize: 12 }} tickFormatter={formatAxisValue} />
                    <RechartsTooltip
                      cursor={{ fill: '#f5f5f5' }}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      formatter={(value: any) => [`Rs. ${Number(value).toLocaleString()}`]}
                    />
                    <Legend iconType="circle" />
                    <Bar dataKey="cashIn" name="Cash & Bank In" fill="#16a34a" radius={[4, 4, 0, 0]} barSize={24} />
                    <Bar dataKey="cashOut" name="Cash & Bank Out" fill="#f5222d" radius={[4, 4, 0, 0]} barSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Spin>
          </Card>
        </Col>
      </Row>

      {/* --- ROW 3: EXPENSES --- */}
      <Row gutter={[16, 16]} className="mb-6">
        <Col xs={24} lg={8}>
          <Card title={<span className="font-bold text-gray-700">Expenses by Category</span>} bordered={true} className={cardClass}>
            <Spin spinning={loading.expenses}>
              <div style={{ height: 280, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expensesByCategory}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                      nameKey="category"
                    >
                      {expensesByCategory.map((_, i) => <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <RechartsTooltip formatter={(value: any) => `Rs. ${Number(value).toLocaleString()}`} />
                    <Legend iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Spin>
          </Card>
        </Col>
        <Col xs={24} lg={16}>
          <Card title={<span className="font-bold text-gray-700">Recent Expenses</span>} bordered={true} className={cardClass}>
            <Table columns={expenseColumns} dataSource={recentExpenses} pagination={false} size="small" rowKey="id" loading={loading.expenses} />
          </Card>
        </Col>
      </Row>

      {/* --- ROW 4: STOCKS & PAYMENTS TABLES --- */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title={<span className="font-bold text-gray-700">Stock Inventory (Top Items)</span>} bordered={true} className={cardClass}>
            <Table columns={stockColumns} dataSource={stockStatus} pagination={false} size="small" rowKey={(record: StockStatusDto) => record.code || record.name} loading={loading.stock} />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title={<span className="font-bold text-gray-700">Recent Cash &amp; Bank Transactions</span>} bordered={true} className={cardClass}>
            <Table columns={paymentColumns} dataSource={recentPayments} pagination={false} size="small" rowKey="id" loading={loading.payments} />
          </Card>
        </Col>
      </Row>
    </div>
  );
};
