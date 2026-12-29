import useFormShortcuts from '../../hooks/useFormShortcuts';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Table, Card, Button, Space, Typography, Tag, message, 
  Form, DatePicker, Select, Input 
} from 'antd';
import { 
  PlusOutlined, EditOutlined, FileTextOutlined, 
  SearchOutlined, ReloadOutlined, BankOutlined 
} from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { receiptService, type ReceiptDto } from '../../services/receiptService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const DEFAULT_PAGE_SIZE = 20;
const DATE_FORMAT = 'YYYY-MM-DD';

/**
 * Filters + paging live in the URL query string (Jira-style), e.g.
 *   /daily-entries/receipt-vouchers?from=2026-10-01&to=2026-10-22&cashBank=1-01&voucher=15&page=2&size=20
 * so hard refresh, back/forward and shared links restore the exact same view.
 */
export const ReceiptVoucherList: React.FC = () => {
  const navigate = useNavigate();
  useFormShortcuts({
    onNew: () => navigate('/daily-entries/receipt-voucher/new'),
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReceiptDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [cashBankAccounts, setCashBankAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [form] = Form.useForm();

  // First visit without any query string: seed the URL with the default (current month) range.
  useEffect(() => {
    if (searchParams.toString() === '') {
      const next = new URLSearchParams();
      next.set('from', dayjs().startOf('month').format(DATE_FORMAT));
      next.set('to', dayjs().format(DATE_FORMAT));
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Parsed, validated filter state derived purely from the URL.
  const query = useMemo(() => {
    const from = searchParams.get('from') || searchParams.get('fromDate');
    const to = searchParams.get('to') || searchParams.get('toDate');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const size = parseInt(searchParams.get('size') || String(DEFAULT_PAGE_SIZE), 10);
    return {
      from: from && dayjs(from, DATE_FORMAT, true).isValid() ? from : undefined,
      to: to && dayjs(to, DATE_FORMAT, true).isValid() ? to : undefined,
      cashBank: searchParams.get('cashBank') || searchParams.get('cashBankAccount') || undefined,
      voucher: searchParams.get('voucher') || searchParams.get('voucherNo') || undefined,
      page: Number.isFinite(page) && page > 0 ? page : 1,
      size: Number.isFinite(size) && size > 0 ? Math.min(size, 200) : DEFAULT_PAGE_SIZE,
    };
  }, [searchParams]);

  // Keep the filter form in sync with the URL (refresh / back / forward).
  useEffect(() => {
    form.setFieldsValue({
      dateRange: query.from && query.to ? [dayjs(query.from), dayjs(query.to)] : undefined,
      cashBankAccount: query.cashBank,
      voucherNo: query.voucher,
    });
  }, [query.from, query.to, query.cashBank, query.voucher, form]);

  useEffect(() => {
    (async () => {
      try {
        setCashBankAccounts(await chartOfAccountService.getCashBankAccounts());
      } catch (error) {
        console.error('Failed to load lookups', error);
      }
    })();
  }, []);

  // Fetch whenever the URL-derived query changes.
  useEffect(() => {
    if (searchParams.toString() === '') return; // wait for default seeding
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const result = await receiptService.getList({
          fromDate: query.from,
          toDate: query.to,
          cashBankAccount: query.cashBank,
          voucherNo: query.voucher,
          pageNumber: query.page,
          pageSize: query.size,
        });
        if (cancelled) return;
        setData(result.data);
        setTotalCount(result.totalCount);
      } catch (error) {
        if (!cancelled) message.error('Failed to fetch receipt vouchers');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [query, searchParams]);

  const buildParams = (values: any, page: number, size: number) => {
    const next = new URLSearchParams();
    const range = values?.dateRange;
    if (range?.[0]) next.set('from', range[0].format(DATE_FORMAT));
    if (range?.[1]) next.set('to', range[1].format(DATE_FORMAT));
    if (values?.cashBankAccount) next.set('cashBank', values.cashBankAccount);
    if (values?.voucherNo) next.set('voucher', String(values.voucherNo).trim());
    if (page > 1) next.set('page', String(page));
    if (size !== DEFAULT_PAGE_SIZE) next.set('size', String(size));
    return next;
  };

  // Search: new filters, back to page 1. Pushed to history so Back restores the previous filters.
  const handleSearch = (values: any) => {
    const next = buildParams(values, 1, query.size);
    // Searching with empty filters would produce an empty URL which re-seeds defaults; mark it explicitly.
    if (next.toString() === '') next.set('range', 'all');
    setSearchParams(next);
  };

  const handleReset = () => {
    const next = new URLSearchParams();
    next.set('from', dayjs().startOf('month').format(DATE_FORMAT));
    next.set('to', dayjs().format(DATE_FORMAT));
    setSearchParams(next);
  };

  const handleTableChange = (page: number, size: number) => {
    const next = new URLSearchParams(searchParams);
    next.delete('range');
    if (size !== query.size) page = 1;
    if (page > 1) next.set('page', String(page)); else next.delete('page');
    if (size !== DEFAULT_PAGE_SIZE) next.set('size', String(size)); else next.delete('size');
    setSearchParams(next);
  };

  const columns = [
    {
      title: 'Date',
      dataIndex: 'date',
      key: 'date',
      width: 130,
      render: (text: string) => <span style={{ whiteSpace: 'nowrap' }}>{dayjs(text).format('DD-MMM-YYYY')}</span>,
    },
    {
      title: 'Voucher #',
      dataIndex: 'voucherNo',
      key: 'voucherNo',
      width: 120,
      render: (text: string) => (
        <Tag
          color="green"
          style={{ whiteSpace: 'nowrap', cursor: 'pointer' }}
          onClick={() => navigate(`/daily-entries/receipt-voucher/${encodeURIComponent(text)}`)}
        >
          RV-{text}
        </Tag>
      ),
    },
    {
      title: 'Received Into (Cash/Bank)',
      dataIndex: 'cashBankAccountTitle',
      key: 'cashBankAccountTitle',
      width: 190,
      render: (text: string, record: ReceiptDto) => {
        const title = text || record.cashBankAccountId;
        if (!title) return <Text type="secondary">—</Text>;
        return (
          <Space size={4} style={{ whiteSpace: 'nowrap' }}>
            <BankOutlined style={{ color: '#16a34a' }} />
            <Text strong style={{ fontSize: '13px' }}>{title}</Text>
          </Space>
        );
      },
    },
    {
      title: 'Received From (Account)',
      key: 'accounts',
      render: (_: any, record: ReceiptDto) => {
        const lines = record.accounts || [];
        if (lines.length === 0) {
          return <Text type="secondary">—</Text>;
        }

        const names = Array.from(new Set(lines.map(l => l.accountTitle || l.accountId).filter(Boolean)));
        if (names.length === 1) {
          return <Text strong style={{ fontSize: '13px' }}>{names[0]}</Text>;
        }

        return (
          <Space direction="vertical" size={1}>
            {names.map((name, i) => (
              <Text strong key={i} style={{ fontSize: '13px' }}>
                {name}
              </Text>
            ))}
          </Space>
        );
      },
    },
    {
      title: 'Narration',
      dataIndex: 'narration',
      key: 'narration',
      ellipsis: true,
      render: (text: string) => text || <Text type="secondary">—</Text>,
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right' as const,
      width: 130,
      render: (val: number) => (
        <Text strong type="success" style={{ whiteSpace: 'nowrap' }}>
          {val.toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </Text>
      ),
    },
    {
      title: 'Created By',
      dataIndex: 'createdBy',
      key: 'createdBy',
      width: 180,
      render: (text: string, record: any) => (
        <Space direction="vertical" size={0} style={{ whiteSpace: 'nowrap' }}>
          <Text strong style={{ fontSize: '13px' }}>{text}</Text>
          <Text type="secondary" style={{ fontSize: '11px', fontWeight: 500 }}>
            {dayjs(record.createdOn).format('DD-MMM-YYYY hh:mm A')}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Actions',
      key: 'action',
      width: 110,
      align: 'center' as const,
      render: (_: any, record: ReceiptDto) => (
        <Button 
          type="primary" 
          icon={<EditOutlined />} 
          size="small"
          style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
          onClick={() => navigate(`/daily-entries/receipt-voucher/${record.voucherNo}`)}
        >
          Edit
        </Button>
      ),
    },
  ];

  return (
    <Card className="shadow-sm border-gray-100 rounded-xl">
      <div className="flex justify-between items-center mb-6">
        <Space align="center">
          <FileTextOutlined style={{ fontSize: 24, color: '#16a34a' }} />
          <div>
            <Title level={4} style={{ margin: 0 }}>Receipt Vouchers</Title>
            <Text type="secondary">Manage incoming payments and bank receipts</Text>
          </div>
        </Space>
        <Button 
          type="primary" 
          icon={<PlusOutlined />} 
          onClick={() => navigate('/daily-entries/receipt-voucher/new')}
          style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
        >
          New Receipt (F1)
        </Button>
      </div>

      <Form
        form={form}
        layout="inline"
        className="mb-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg"
        onFinish={handleSearch}
      >
        <Form.Item name="dateRange" label="Date Range">
          <RangePicker format="DD-MMM-YYYY" />
        </Form.Item>
        <Form.Item name="cashBankAccount" label="Cash/Bank">
          <Select placeholder="All Accounts" style={{ width: 200 }} allowClear>
            {cashBankAccounts.map(acc => (
              <Select.Option key={acc.account} value={acc.account}>{acc.title}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item name="voucherNo" label="Voucher #">
          <Input placeholder="Search #" prefix={<SearchOutlined />} allowClear />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />} style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}>Search</Button>
            <Button icon={<ReloadOutlined />} onClick={handleReset}>Reset</Button>
          </Space>
        </Form.Item>
      </Form>

      <Table 
        columns={columns} 
        dataSource={data} 
        loading={loading}
        rowKey="voucherNo"
        scroll={{ x: 'max-content' }}
        pagination={{
          current: query.page,
          pageSize: query.size,
          total: totalCount,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
          onChange: handleTableChange,
        }}
        onRow={(record) => ({
          onDoubleClick: () => navigate(`/daily-entries/receipt-voucher/${record.voucherNo}`)
        })}
        className="border border-gray-100 rounded-lg overflow-hidden"
      />
    </Card>
  );
};
