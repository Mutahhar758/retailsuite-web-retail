import useFormShortcuts from '../../hooks/useFormShortcuts';
import KeyboardShortcutsBar from '../../components/common/KeyboardShortcutsBar';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Row, Col, Card, Typography, Form, DatePicker, Select, Input, Button,
  Table, Space, message, InputNumber, Popconfirm, Alert
} from 'antd';
import {
  PlusOutlined, SaveOutlined, DeleteOutlined, ArrowLeftOutlined,
  FileTextOutlined, BankOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { receiptService, type ReceiptLineRequest } from '../../services/receiptService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { narrationService, type NarrationDto } from '../../services/narrationService';
import { useGridKeyboard, selectInputOnFocus } from '../../hooks/useGridKeyboard';
import { usePeriodLockStore } from '../../stores/usePeriodLockStore';
import { VoucherAttachmentsDropper } from '../../components/common/VoucherAttachmentsDropper';
import { useVoucherAttachments } from '../../hooks/useVoucherAttachments';

const { Title, Text } = Typography;

interface AccountSelectOption {
  value: string;
  label: string;
  title: string;
  account: string;
}

const getAccountSelectProps = (accounts: ChartOfAccountHeadDto[]) => {
  const options: AccountSelectOption[] = accounts.map(acc => ({
    value: acc.account,
    label: `${acc.title} (${acc.account})`,
    title: acc.title,
    account: acc.account,
  }));

  return {
    optionFilterProp: 'label' as const,
    options,
    filterOption: (input: string, option?: AccountSelectOption) => {
      const q = (input || '').trim().toLowerCase();
      if (!q) return true;
      const haystack = `${option?.title || ''} ${option?.account || ''} ${option?.label || ''}`.toLowerCase();
      return q.split(/\s+/).every(token => haystack.includes(token));
    },
    optionRender: (oriOption: any) => {
      const data = oriOption.data as AccountSelectOption | undefined;
      if (!data?.account) {
        return oriOption.label;
      }
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>
            {data.title}
          </span>
          <span style={{
            fontSize: 11,
            lineHeight: '16px',
            color: '#64748b',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            padding: '1px 6px',
            borderRadius: 4,
            fontFamily: 'monospace',
            flexShrink: 0
          }}>
            {data.account}
          </span>
        </div>
      );
    }
  };
};

interface AccountSelectCellProps {
  rowIdx: number;
  record: any;
  value: string;
  accounts: ChartOfAccountHeadDto[];
  getCellRef: (rowIdx: number, colKey: string) => React.RefObject<any>;
  handleCellKeyDown: (rowIdx: number, colKey: string, e: React.KeyboardEvent) => void;
  updateRow: (key: any, field: string, value: any) => void;
  handleAccountChange: (accountId: string) => void;
  focusCell: (rowIdx: number, colKey: string) => void;
}

const AccountSelectCell: React.FC<AccountSelectCellProps> = ({
  rowIdx,
  record,
  value,
  accounts,
  getCellRef,
  handleCellKeyDown,
  updateRow,
  handleAccountChange,
  focusCell,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <Select
      id={`voucher-account-${rowIdx}`}
      ref={getCellRef(rowIdx, 'account')}
      className={`grid-select-account grid-select-row-${rowIdx}`}
      showSearch
      defaultActiveFirstOption
      open={open}
      onOpenChange={setOpen}
      style={{ width: '100%' }}
      placeholder="Select Account"
      value={value || undefined}
      onSelect={(val) => {
        setOpen(false);
        updateRow(record.key, 'account', val);
        handleAccountChange(val);
        queueMicrotask(() => focusCell(rowIdx, 'amount'));
      }}
      onChange={(val) => {
        if (val) {
          updateRow(record.key, 'account', val);
          handleAccountChange(val);
        }
      }}
      onBlur={() => {
        setOpen(false);
      }}
      {...getAccountSelectProps(accounts)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (e.repeat) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (!open) {
            e.preventDefault();
            e.stopPropagation();
            focusCell(rowIdx, 'amount');
          }
          return;
        }

        if (e.key === 'Tab') {
          setOpen(false);
          return;
        }

        handleCellKeyDown(rowIdx, 'account', e);
      }}
    />
  );
};

export const ReceiptVoucherForm: React.FC = () => {
  const { voucherNo } = useParams<{ voucherNo: string }>();
  const navigate = useNavigate();
  const isDateLocked = usePeriodLockStore((s) => s.isDateLocked);
  const location = useLocation();
  const draftData = (location.state as any)?.draftData;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const isSavingRef = useRef(false);
  const [detailAccounts, setDetailAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [narrations, setNarrations] = useState<NarrationDto[]>([]);
  const [voucherLines, setVoucherLines] = useState<any[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});

  const isEdit = !!voucherNo && voucherNo !== 'new';
  const {
    attachments,
    setAttachments,
    attachmentsLoading,
    handleRemoveSaved,
    syncAttachments,
    resetAttachments,
  } = useVoucherAttachments('Receipts', voucherNo, isEdit);

  // Keyboard navigation & Focus management
  const pendingFocusRef = useRef<{ rowIdx: number; colKey: string } | null>(null);
  const datePickerRef = useRef<any>(null);
  const cashBankSelectRef = useRef<any>(null);
  const narrationSelectRef = useRef<any>(null);

  const addRow = useCallback(() => {
    setVoucherLines(prev => {
      const maxSeq = prev.reduce((max, row) => Math.max(max, row.seq || 0), 0);
      return [
        ...prev,
        {
          key: Date.now(),
          seq: maxSeq + 1,
          account: undefined,
          amount: 0,
          checkNum: '',
          checkDate: null,
          remarks: ''
        }
      ];
    });
  }, []);

  const gridCols = ['account', 'amount'];

  const { getCellRef, handleCellKeyDown, focusCell } = useGridKeyboard({
    rowCount: voucherLines.length,
    enterCols: gridCols,
    arrowCols: gridCols,
    firstColKey: 'account',
    onAddRow: addRow,
    pendingFocusRef,
    isRowValid: (idx) => !!voucherLines[idx]?.account,
    onSave: () => handleSave(),
  });

  const handleNew = useCallback(() => {
    if (isEdit) {
      navigate('/daily-entries/receipt-voucher/new');
      return;
    }
    form.resetFields();
    form.setFieldsValue({ date: dayjs() });
    setVoucherLines([{
      key: Date.now(),
      seq: 1,
      account: undefined,
      amount: 0,
      checkNum: '',
      checkDate: null,
      remarks: ''
    }]);
    setBalances({});
    resetAttachments();
    setTimeout(() => datePickerRef.current?.focus(), 50);
  }, [form, isEdit, navigate, resetAttachments]);

  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const [detailAccs, cbAccs, narrs] = await Promise.all([
          chartOfAccountService.getDetailAccounts(),
          chartOfAccountService.getCashBankAccounts(),
          narrationService.getActiveNarrationsLookup()
        ]);
        setDetailAccounts(detailAccs);
        setCashBankAccounts(cbAccs);
        setNarrations(narrs);
      } catch (error) {
        message.error('Failed to load lookups');
      }
    };
    fetchLookups();
  }, []);

  useEffect(() => {
    if (isEdit) {
      const loadVoucher = async () => {
        try {
          setLoading(true);
          const details = await receiptService.getDetail(voucherNo!);
          if (details && details.length > 0) {
            const first = details[0];
            form.setFieldsValue({
              date: dayjs(first.date),
              clearingDate: first.clearingDate ? dayjs(first.clearingDate) : null,
              cashBankAccount: first.cashBankAccountId,
              narration: first.narrationId
            });
            setVoucherLines(details.map((d, i) => ({
              key: i,
              seq: d.seq,
              account: d.accountId,
              amount: d.amount,
              checkNum: d.checkNum,
              checkDate: d.checkDate ? dayjs(d.checkDate) : null,
              remarks: d.remarks
            })));
          }
        } catch (error) {
          message.error('Failed to load voucher details');
          navigate('/daily-entries/receipt-voucher');
        } finally {
          setLoading(false);
        }
      };
      loadVoucher();
    } else {
      form.setFieldsValue({
        date: dayjs(),
        cashBankAccount: draftData?.cashBankAccountId || undefined,
        narration: draftData?.remarks || undefined
      });
      setVoucherLines([{
        key: Date.now(),
        seq: 1,
        account: draftData?.customerId || draftData?.accountId || undefined,
        amount: Number(draftData?.amount) || 0,
        checkNum: '',
        checkDate: null,
        remarks: draftData?.remarks || ''
      }]);
    }
  }, [isEdit, voucherNo, form, navigate, draftData]);

  const handleAccountChange = async (accountId: string) => {
    if (!accountId) return;
    try {
      const balance = await receiptService.getAccountBalance(accountId);
      setBalances(prev => ({ ...prev, [accountId]: balance }));
    } catch (error) {
      console.error('Failed to fetch balance', error);
    }
  };

  const removeRow = async (record: any) => {
    if (isEdit && record.seq) {
      try {
        await receiptService.deleteLine(voucherNo!, record.seq);
        message.success('Row deleted from database');
      } catch (error) {
        message.error('Failed to delete row from database');
        return;
      }
    }
    setVoucherLines(voucherLines.filter(row => row.key !== record.key));
  };

  const updateRow = (key: any, field: string, value: any) => {
    setVoucherLines(prev => prev.map(row => row.key === key ? { ...row, [field]: value } : row));
  };

  const handleSave = async () => {
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    try {
      const values = await form.validateFields();
      const validLines = voucherLines.filter(l => l.account && l.amount > 0);
      
      if (validLines.length === 0) {
        message.warning('Please add at least one valid line with account and amount');
        return;
      }

      setLoading(true);
      const lines: ReceiptLineRequest[] = validLines.map(l => ({
        seq: l.seq,
        account: l.account,
        amount: l.amount,
        checkNum: l.checkNum || undefined,
        checkDate: l.checkDate ? l.checkDate.format('YYYY-MM-DD') : undefined,
        remarks: l.remarks || undefined
      }));

      const request = {
        date: values.date.format('YYYY-MM-DD'),
        clearingDate: values.clearingDate ? values.clearingDate.format('YYYY-MM-DD') : undefined,
        cashBankAccount: values.cashBankAccount,
        narration: values.narration,
        lines
      };

      if (isEdit) {
        await receiptService.update(voucherNo!, request);
        await syncAttachments(voucherNo!, true);
        message.success('Voucher updated successfully');
      } else {
        const newVNo = await receiptService.create(request);
        await syncAttachments(newVNo, false);
        message.success('Voucher created successfully: ' + newVNo);
        handleNew();
      }
    } catch (error: any) {
      message.error(error.response?.data?.message || 'Failed to save voucher');
    } finally {
      isSavingRef.current = false;
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      setLoading(true);
      await receiptService.delete(voucherNo!);
      message.success('Voucher deleted successfully');
      navigate('/daily-entries/receipt-voucher');
    } catch (error) {
      message.error('Failed to delete voucher');
    } finally {
      setLoading(false);
    }
  };

  // Global form shortcut keys
  useFormShortcuts({
    onNew: handleNew,
    onFocusSearch: () => cashBankSelectRef.current?.focus(),
    onSave: handleSave,
    onAddRow: () => {
      pendingFocusRef.current = { rowIdx: voucherLines.length, colKey: 'account' };
      addRow();
    },
  });

  const handleDatePickerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTimeout(() => cashBankSelectRef.current?.focus(), 50);
    }
  };

  const handleCashBankKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTimeout(() => focusCell(0, 'account'), 50);
    }
  };

  const handleNarrationKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTimeout(() => focusCell(0, 'account'), 50);
    }
  };

  const columns = [
    {
      title: 'Account',
      dataIndex: 'account',
      render: (text: string, record: any, rowIdx: number) => (
        <AccountSelectCell
          rowIdx={rowIdx}
          record={record}
          value={text}
          accounts={detailAccounts}
          getCellRef={getCellRef}
          handleCellKeyDown={handleCellKeyDown}
          updateRow={updateRow}
          handleAccountChange={handleAccountChange}
          focusCell={focusCell}
        />
      )
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      width: 170,
      render: (text: number, record: any, rowIdx: number) => (
        <InputNumber
          id={`voucher-amount-${rowIdx}`}
          ref={getCellRef(rowIdx, 'amount')}
          className={`col-amount grid-amount-row-${rowIdx}`}
          data-col="amount"
          value={text}
          style={{ width: '100%' }}
          controls={false}
          keyboard={false}
          formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          parser={value => Number(value!.replace(/Rs\.?\s?|(,*)/g, ''))}
          onFocus={selectInputOnFocus}
          onChange={(val) => updateRow(record.key, 'amount', val)}
          onKeyDown={(e) => handleCellKeyDown(rowIdx, 'amount', e)}
        />
      )
    },
    {
      title: 'Check #',
      dataIndex: 'checkNum',
      width: 130,
      render: (text: string, record: any) => (
        <Input
          tabIndex={-1}
          value={text}
          onChange={(e) => updateRow(record.key, 'checkNum', e.target.value)}
        />
      )
    },
    {
      title: 'Check Date',
      dataIndex: 'checkDate',
      width: 150,
      render: (text: any, record: any) => (
        <DatePicker tabIndex={-1} value={text} onChange={(date) => updateRow(record.key, 'checkDate', date)} />
      )
    },
    {
      title: 'Remarks',
      dataIndex: 'remarks',
      render: (text: string, record: any) => (
        <Input
          tabIndex={-1}
          value={text}
          onChange={(e) => updateRow(record.key, 'remarks', e.target.value)}
        />
      )
    },
    {
      title: 'Actions',
      width: 80,
      render: (_: any, record: any) => (
        <Button 
          type="text" 
          danger 
          icon={<DeleteOutlined />} 
          onClick={() => removeRow(record)} 
          disabled={voucherLines.length === 1}
        />
      )
    }
  ];

  return (
    <div tabIndex={-1} style={{ outline: 'none' }}>
      {draftData && (
        <Alert
          message="AI Assistant Draft"
          description={`Pre-filled receipt voucher details for ${draftData.customerName || draftData.accountName || 'account'} (Amount: ${draftData.amount || 0}). Please review and save.`}
          type="info"
          showIcon
          closable
          style={{ marginBottom: 16 }}
        />
      )}
      <Card className="shadow-sm border-gray-100 rounded-xl">
        <div className="flex justify-between items-center mb-6">
          <Space align="center">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/daily-entries/receipt-voucher')} />
            <FileTextOutlined style={{ fontSize: 24, color: '#2563eb' }} />
            <div>
              <Title level={4} style={{ margin: 0 }}>
                {isEdit ? `Edit Receipt Voucher: RV-${voucherNo}` : 'New Receipt Voucher'}
              </Title>
              <Text type="secondary">{isEdit ? 'Modify existing receipt voucher' : 'Record cash or bank receipts from customers or other accounts'}</Text>
            </div>
          </Space>
          <Space>
            <Button 
              type="primary" 
              icon={<SaveOutlined />} 
              data-action="save" className="form-save-btn" onClick={handleSave} 
              loading={loading}
              disabled={loading}
              style={{ backgroundColor: '#2563eb', borderColor: '#2563eb' }}
            >
              Save Voucher (F5)
            </Button>
            {isEdit && (
              <Popconfirm title="Delete this voucher?" onConfirm={handleDelete}>
                <Button type="primary" danger icon={<DeleteOutlined />} loading={loading}>Delete</Button>
              </Popconfirm>
            )}
          </Space>
        </div>

        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col xs={24} sm={8} lg={3}>
              <Form.Item label="Voucher #">
                <Input readOnly value={isEdit ? `RV-${voucherNo}` : ''} style={{ backgroundColor: '#f5f5f5' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8} lg={4}>
              <Form.Item label="Date" name="date" rules={[{ required: true }]}>
                <DatePicker
                  ref={datePickerRef}
                  style={{ width: '100%' }}
                  format="DD-MMM-YYYY"
                  disabledDate={isDateLocked}
                  onKeyDown={handleDatePickerKeyDown}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8} lg={4}>
              <Form.Item label="Clearing Date" name="clearingDate">
                <DatePicker style={{ width: '100%' }} format="DD-MMM-YYYY" tabIndex={-1} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Form.Item label="Cash / Bank Account" name="cashBankAccount" rules={[{ required: true }]}>
                <Select
                  ref={cashBankSelectRef}
                  showSearch
                  placeholder="Select Cash / Bank Account"
                  optionFilterProp="children"
                  onKeyDown={handleCashBankKeyDown}
                >
                  {cashBankAccounts.map(acc => (
                    <Select.Option key={acc.account} value={acc.account}>
                      {acc.title}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={7}>
              <Form.Item label="Narration" name="narration">
                <Select
                  ref={narrationSelectRef}
                  showSearch
                  placeholder="Select or enter narration"
                  tabIndex={-1}
                  onKeyDown={handleNarrationKeyDown}
                >
                  {narrations.map(n => (
                    <Select.Option key={n.code} value={n.code}>
                      {n.title}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <div className="flex justify-between items-center mb-4 mt-2">
            <Title level={5} style={{ margin: 0 }}>Receipt Details</Title>
            <Button type="dashed" icon={<PlusOutlined />} onClick={addRow}>Add Row (Ins)</Button>
          </div>

          <Table
            dataSource={voucherLines}
            columns={columns}
            pagination={false}
            size="small"
            bordered
            className="mb-4"
            summary={pageData => {
              let totalAmount = 0;
              pageData.forEach(({ amount }) => {
                totalAmount += amount || 0;
              });
              return (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0} align="right"><b>Total Amount</b></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}>
                      <Text strong style={{ color: '#2563eb' }}>{totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} colSpan={4}></Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              );
            }}
          />
          <KeyboardShortcutsBar shortcuts={[{ key: 'F1', label: 'New' }, { key: 'F2', label: 'Cash / Bank' }, { key: 'F5', label: 'Save' }, { key: 'Ins', label: 'Add Row' }, { key: 'Enter', label: 'Next Field' }, { key: '↑↓←→', label: 'Navigate' }, { key: 'Esc', label: 'Cancel Edit' }]} />

          {Object.keys(balances).length > 0 && (
            <div className="mt-8 pt-6 border-t border-gray-100">
              <Text strong className="text-gray-500 uppercase text-xs tracking-wider mb-3 block">Current Balances</Text>
              <div className="flex flex-wrap gap-4">
                {Object.entries(balances).map(([acc, bal]) => {
                  const account = detailAccounts.find(a => a.account === acc);
                  const isPositive = bal >= 0;
                  return (
                    <div 
                      key={acc} 
                      className={`flex items-center gap-4 px-8 py-4 rounded-2xl border transition-all shadow-sm ${
                        isPositive 
                          ? 'bg-green-50/50 border-green-100 dark:bg-green-900/10 dark:border-green-800' 
                          : 'bg-red-50/50 border-red-100 dark:bg-red-900/10 dark:border-red-800'
                      }`}
                      style={{ minWidth: '200px', width: 'max-content' }}
                    >
                      <div className={`w-12 h-12 rounded-full flex-shrink-0 flex items-center justify-center ${
                        isPositive ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
                      }`}>
                        <BankOutlined style={{ fontSize: 20 }} />
                      </div>
                      <div className="flex flex-col">
                        <div className="text-[11px] font-bold text-gray-400 uppercase tracking-widest leading-none mb-1.5">
                          {account?.title || acc}
                        </div>
                        <div className={`text-[18px] font-bold leading-none whitespace-nowrap ${isPositive ? 'text-green-700' : 'text-red-700'}`}>
                          <span className="text-[12px] mr-1 opacity-60">Rs.</span>
                          {Math.abs(bal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          <span className="text-[12px] ml-2 font-bold opacity-90">{isPositive ? 'Dr' : 'Cr'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <VoucherAttachmentsDropper
            value={attachments}
            onChange={setAttachments}
            onRemoveSaved={handleRemoveSaved}
            maxFiles={2}
            disabled={loading}
            loading={attachmentsLoading}
          />
        </Form>
      </Card>
    </div>
  );
};
