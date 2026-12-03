import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Space,
  Typography,
  Table,
  Select,
  InputNumber,
  Input,
  DatePicker,
  Card,
  Row,
  Col,
  Tag,
  Button,
  Tooltip,
  Alert,
  message
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  BankOutlined,
  WalletOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  DollarOutlined,
  SwapOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { type ChartOfAccountHeadDto } from '../services/chartOfAccountService';
import { offlineCacheService } from '../services/offlineCacheService';

const { Text } = Typography;

export interface PaymentEntry {
  key: string;
  accountId: string;
  accountTitle?: string;
  amount: number;
  reference?: string;
  checkNum?: string;
  checkDate?: string;
  paymentMode?: 'cash_bank' | 'party_transfer';
}

interface InlineMultiPaymentSectionProps {
  type: 'sale' | 'purchase';
  netAmount: number;
  partyName?: string;
  invoicePartyAccountId?: string;
  payments: PaymentEntry[];
  onChange: (payments: PaymentEntry[], totalPaid: number, balance: number) => void;
  onSave?: () => void;
  isEdit?: boolean;
  resetKey?: string | number;
}

export const InlineMultiPaymentSection: React.FC<InlineMultiPaymentSectionProps> = ({
  type,
  netAmount,
  partyName,
  invoicePartyAccountId,
  payments,
  onChange,
  onSave,
  isEdit = false,
  resetKey
}) => {
  const [accounts, setAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [partyAccounts, setPartyAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [accountsError, setAccountsError] = useState(false);

  // Track previous netAmount and whether user manually customized payment amounts or cleared all lines
  const prevNetAmountRef = useRef<number>(netAmount);
  const isManualAmountRef = useRef<boolean>(false);
  const userClearedAllRef = useRef<boolean>(false);
  const initializedEditRef = useRef<boolean>(false);

  // Reset tracking refs when switching tabs, starting a new voucher, or switching vouchers
  useEffect(() => {
    prevNetAmountRef.current = netAmount;
    isManualAmountRef.current = false;
    userClearedAllRef.current = false;
    initializedEditRef.current = false;
  }, [resetKey]);

  // Helper to distinguish Bank vs Cash
  const isBankAccount = (accountTitle: string = '') => {
    const lower = accountTitle.toLowerCase();
    return (
      lower.includes('bank') ||
      lower.includes('hbl') ||
      lower.includes('meezan') ||
      lower.includes('mcb') ||
      lower.includes('alfalah') ||
      lower.includes('ubl') ||
      lower.includes('allied') ||
      lower.includes('habib')
    );
  };

  // Fetch Cash & Bank accounts and Party accounts (Customers + Suppliers) from Chart of Accounts
  const loadAccounts = React.useCallback(async (isMountedCheck?: () => boolean) => {
    setLoadingAccounts(true);
    setAccountsError(false);
    try {
      const [cbRes, partyRes] = await Promise.all([
        offlineCacheService.getCashBankAccounts(),
        offlineCacheService.getCustomers().catch(() => [] as ChartOfAccountHeadDto[])
      ]);
      if (!isMountedCheck || isMountedCheck()) {
        setAccounts(cbRes || []);
        setPartyAccounts(partyRes || []);
      }
    } catch {
      if (!isMountedCheck || isMountedCheck()) {
        setAccounts([]);
        setAccountsError(true);
        message.error('Failed to load cash & bank accounts');
      }
    } finally {
      if (!isMountedCheck || isMountedCheck()) {
        setLoadingAccounts(false);
      }
    }
  }, []);

  const cashBankIdSet = useMemo(() => new Set(accounts.map(a => a.account)), [accounts]);

  // Resolve effective invoice party (parent if sub-customer) to prevent self-transfer
  const excludedPartyAccountIds = useMemo(() => {
    const excluded = new Set<string>();
    if (!invoicePartyAccountId) return excluded;
    excluded.add(invoicePartyAccountId);
    const invParty = partyAccounts.find(p => p.account === invoicePartyAccountId);
    const rootId = invParty?.parentCustomerAccountId || invoicePartyAccountId;
    excluded.add(rootId);
    partyAccounts.forEach(p => {
      if (p.parentCustomerAccountId === rootId) {
        excluded.add(p.account);
      }
    });
    return excluded;
  }, [invoicePartyAccountId, partyAccounts]);

  const selectablePartyAccounts = useMemo(
    () => partyAccounts.filter(p => !excludedPartyAccountIds.has(p.account)),
    [partyAccounts, excludedPartyAccountIds]
  );

  const isRowPartyTransfer = (record: PaymentEntry): boolean => {
    if (record.paymentMode) return record.paymentMode === 'party_transfer';
    if (record.accountId && accounts.length > 0 && !cashBankIdSet.has(record.accountId)) {
      return true;
    }
    return false;
  };

  const hasSelfTransferConflict = useMemo(
    () =>
      payments.some(
        p => p.accountId && (Number(p.amount) || 0) > 0 && excludedPartyAccountIds.has(p.accountId)
      ),
    [payments, excludedPartyAccountIds]
  );

  useEffect(() => {
    let isMounted = true;
    loadAccounts(() => isMounted);
    return () => {
      isMounted = false;
    };
  }, [loadAccounts]);

  // Find the default cash account
  const defaultCashAccount = useMemo(() => {
    if (accounts.length === 0) return null;
    return (
      accounts.find(a => a.title.toLowerCase() === 'cash') ||
      accounts.find(a => a.title.toLowerCase().includes('main cash')) ||
      accounts.find(a => a.title.toLowerCase().includes('cash in hand')) ||
      accounts.find(a => !isBankAccount(a.title)) ||
      accounts[0]
    );
  }, [accounts]);

  // Automatically select default cash account and keep single payment synced with netAmount when items are added/modified/removed
  useEffect(() => {
    const prevNet = prevNetAmountRef.current;
    const netChanged = Math.abs(netAmount - prevNet) >= 0.005;
    prevNetAmountRef.current = netAmount;

    // 1. If netAmount dropped to 0 (e.g. all item records removed or form reset to new)
    if (netAmount <= 0) {
      isManualAmountRef.current = false;
      userClearedAllRef.current = false;
      if (payments.length > 0) {
        onChange([], 0, 0);
      }
      return;
    }

    // Handle initial load of an existing voucher in Edit mode
    if (isEdit && !initializedEditRef.current && netAmount > 0) {
      initializedEditRef.current = true;
      if (payments.length === 0) {
        userClearedAllRef.current = true;
        return;
      }
      if (payments.length === 1) {
        const currentAmt = Number(payments[0].amount) || 0;
        if (Math.abs(currentAmt - netAmount) >= 0.01) {
          isManualAmountRef.current = true;
        }
        return;
      }
      if (payments.length > 1) {
        isManualAmountRef.current = true;
        return;
      }
    }

    // 2. netAmount > 0 and no payment rows yet
    if (payments.length === 0) {
      if (!userClearedAllRef.current && defaultCashAccount) {
        const initialLine: PaymentEntry = {
          key: 'default-cash-1',
          accountId: defaultCashAccount.account,
          accountTitle: defaultCashAccount.title,
          amount: netAmount
        };
        onChange([initialLine], netAmount, 0);
      } else if (netChanged) {
        onChange([], 0, netAmount);
      }
      return;
    }

    // 3. netAmount > 0 and 1 payment row exists
    if (payments.length === 1 && netChanged) {
      const singleLine = payments[0];
      const currentAmt = Number(singleLine.amount) || 0;
      const matchedPrevNet = Math.abs(currentAmt - prevNet) < 0.01;

      if (!isManualAmountRef.current || matchedPrevNet) {
        const updatedLine: PaymentEntry = {
          ...singleLine,
          amount: netAmount
        };
        onChange([updatedLine], netAmount, 0);
      } else {
        const bal = Number((netAmount - currentAmt).toFixed(2));
        onChange(payments, currentAmt, bal);
      }
      return;
    }

    // 4. netAmount > 0 and multiple payment rows exist
    if (payments.length > 1 && netChanged) {
      const sum = payments.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      const bal = Number((netAmount - sum).toFixed(2));
      onChange(payments, sum, bal);
    }
  }, [defaultCashAccount, netAmount, payments.length, isEdit]);

  const totalPaid = useMemo(() => {
    return payments.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  }, [payments]);

  const balance = useMemo(() => {
    return Number((netAmount - totalPaid).toFixed(2));
  }, [netAmount, totalPaid]);

  const notifyChange = (updatedLines: PaymentEntry[]) => {
    const sum = updatedLines.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
    const bal = Number((netAmount - sum).toFixed(2));
    onChange(updatedLines, sum, bal);
  };

  const handleAddLine = (
    customRemainder?: number,
    customPayments?: PaymentEntry[],
    mode: 'cash_bank' | 'party_transfer' = 'cash_bank'
  ) => {
    isManualAmountRef.current = true;
    userClearedAllRef.current = false;
    const basePayments = customPayments || payments;
    const usedAccIds = new Set(basePayments.map(l => l.accountId));
    const remainder = customRemainder !== undefined ? customRemainder : Math.max(0, balance);

    let nextAcc: ChartOfAccountHeadDto | undefined;
    if (mode === 'cash_bank') {
      nextAcc = accounts.find(a => !usedAccIds.has(a.account)) || defaultCashAccount || accounts[0];
    }

    const newLine: PaymentEntry = {
      key: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      accountId: nextAcc?.account || '',
      accountTitle: nextAcc?.title || '',
      amount: remainder,
      paymentMode: mode
    };

    const nextPayments = [...basePayments, newLine];
    notifyChange(nextPayments);

    // Auto-focus the new row's account selector or amount input
    setTimeout(() => {
      const newIdx = nextPayments.length - 1;
      const accSelectInput = document.querySelector<HTMLInputElement>(
        `.payment-account-select-${newIdx} input, .payment-account-select-${newIdx} .ant-select-selection-search-input`
      );
      if (accSelectInput) {
        accSelectInput.focus();
      } else {
        const amtInput = document.querySelector<HTMLInputElement>(`.payment-amount-input-${newIdx} input`);
        if (amtInput) {
          amtInput.focus();
          amtInput.select?.();
        }
      }
    }, 60);

    return newLine;
  };

  const handleRemoveLine = (key: string) => {
    const remaining = payments.filter(l => l.key !== key);
    if (remaining.length === 0) {
      userClearedAllRef.current = true;
      isManualAmountRef.current = true;
    }
    notifyChange(remaining);
  };

  const handleUpdateLine = (key: string, updates: Partial<PaymentEntry>) => {
    const updated = payments.map(line => {
      if (line.key === key) {
        const newLine = { ...line, ...updates };
        if (updates.accountId) {
          const accObj =
            accounts.find(a => a.account === updates.accountId) ||
            partyAccounts.find(a => a.account === updates.accountId);
          if (accObj) {
            newLine.accountTitle = accObj.title;
          }
        }
        if (updates.paymentMode) {
          if (updates.paymentMode === 'party_transfer') {
            if (!newLine.accountId || cashBankIdSet.has(newLine.accountId)) {
              newLine.accountId = '';
              newLine.accountTitle = '';
            }
            newLine.checkDate = undefined;
          } else {
            if (!newLine.accountId || !cashBankIdSet.has(newLine.accountId)) {
              newLine.accountId = defaultCashAccount?.account || accounts[0]?.account || '';
              newLine.accountTitle = defaultCashAccount?.title || accounts[0]?.title || '';
            }
          }
        }
        return newLine;
      }
      return line;
    });
    if (updates.amount !== undefined) {
      if (updated.length === 1 && Math.abs((Number(updates.amount) || 0) - netAmount) < 0.01) {
        isManualAmountRef.current = false;
      } else {
        isManualAmountRef.current = true;
      }
    }
    notifyChange(updated);
  };

  const handleFillRemainder = (key: string) => {
    const otherLinesSum = payments.filter(l => l.key !== key).reduce((acc, l) => acc + (Number(l.amount) || 0), 0);
    const rem = Math.max(0, Number((netAmount - otherLinesSum).toFixed(2)));
    handleUpdateLine(key, { amount: rem });
  };

  return (
    <Card
      size="small"
      style={{
        marginTop: 16,
        borderRadius: 10,
        border: '1px solid #cbd5e1',
        background: '#f8fafc',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
      }}
      bodyStyle={{ padding: '12px 16px' }}
    >
      {/* Top Bar: Section Title + Add Account Button */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 10,
          paddingBottom: 8,
          borderBottom: '1px solid #e2e8f0'
        }}
      >
        <Space align="center" size="small">
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              backgroundColor: type === 'sale' ? '#0284c7' : '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: 15
            }}
          >
            {type === 'sale' ? <WalletOutlined /> : <DollarOutlined />}
          </div>
          <Text strong style={{ fontSize: 14, color: '#1e293b' }}>
            {type === 'sale' ? 'Payment Settlement & Multi-Account Receipt' : 'Payment Settlement & Multi-Account Tender'}
          </Text>
          {partyName && (
            <Tag color="default" style={{ marginLeft: 4 }}>
              Party: {partyName}
            </Tag>
          )}
        </Space>

        <Space size="small" wrap>
          <Button
            size="small"
            icon={<SwapOutlined />}
            onClick={() => handleAddLine(undefined, undefined, 'party_transfer')}
            style={{
              fontWeight: 600,
              color: '#7c3aed',
              borderColor: '#c4b5fd',
              background: '#f5f3ff'
            }}
          >
            Party Transfer
          </Button>
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            onClick={() => handleAddLine(undefined, undefined, 'cash_bank')}
            style={{ fontWeight: 600 }}
          >
            Add Account
          </Button>
        </Space>
      </div>

      {/* Main Grid: Left = Payments Table, Right = Net Summary & Balance */}
      {hasSelfTransferConflict && (
        <Alert
          type="error"
          showIcon
          message="Direct Party Transfer cannot target the same party as the invoice. Please select a different party."
          style={{ marginBottom: 12 }}
        />
      )}
      {accountsError && (
        <Alert
          type="error"
          showIcon
          message="Could not load Cash & Bank accounts from the database."
          action={
            <Button size="small" type="primary" onClick={() => loadAccounts()}>
              Retry
            </Button>
          }
          style={{ marginBottom: 12 }}
        />
      )}
      <Row gutter={16} align="top">
        {/* Left Side: Payment Accounts Breakdown */}
        <Col xs={24} lg={17}>
          <div style={{ background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            <Table
              dataSource={payments}
              pagination={false}
              rowKey="key"
              size="small"
              locale={{
                emptyText: (
                  <div style={{ padding: '16px 0', textAlign: 'center' }}>
                    <Text type="secondary">
                      No payment accounts added. This transaction will be posted as{' '}
                      <Text strong style={{ color: '#d97706' }}>
                        100% Credit / Unpaid
                      </Text>{' '}
                      to party ledger.
                    </Text>
                    <div style={{ marginTop: 8 }}>
                      <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => handleAddLine()}>
                        Add Payment Line
                      </Button>
                    </div>
                  </div>
                )
              }}
              columns={[
                {
                  title: 'Mode',
                  key: 'paymentMode',
                  width: 146,
                  render: (_: any, record: PaymentEntry) => {
                    const isParty = isRowPartyTransfer(record);
                    return (
                      <Select
                        value={isParty ? 'party_transfer' : 'cash_bank'}
                        style={{ width: '100%' }}
                        onChange={val =>
                          handleUpdateLine(record.key, {
                            paymentMode: val as 'cash_bank' | 'party_transfer'
                          })
                        }
                        options={[
                          {
                            value: 'cash_bank',
                            label: (
                              <span style={{ color: '#0f766e', fontWeight: 500, fontSize: 12.5 }}>
                                <WalletOutlined style={{ marginRight: 5 }} />
                                Cash / Bank
                              </span>
                            )
                          },
                          {
                            value: 'party_transfer',
                            label: (
                              <span style={{ color: '#7c3aed', fontWeight: 500, fontSize: 12.5 }}>
                                <SwapOutlined style={{ marginRight: 5 }} />
                                Party Transfer
                              </span>
                            )
                          }
                        ]}
                      />
                    );
                  }
                },
                {
                  title: 'Account / Party',
                  dataIndex: 'accountId',
                  width: '34%',
                  render: (_: any, record: PaymentEntry, index: number) => {
                    const isParty = isRowPartyTransfer(record);
                    const isConflict =
                      Boolean(record.accountId) && excludedPartyAccountIds.has(record.accountId);

                    if (isParty) {
                      return (
                        <Select
                          showSearch
                          status={isConflict ? 'error' : undefined}
                          loading={loadingAccounts}
                          className={`payment-account-select payment-account-select-${index}`}
                          value={record.accountId || undefined}
                          placeholder={
                            type === 'sale'
                              ? 'Select receiving party...'
                              : 'Select paying party...'
                          }
                          style={{ width: '100%' }}
                          filterOption={(input, option) =>
                            String(option?.label || '')
                              .toLowerCase()
                              .includes(input.toLowerCase())
                          }
                          onChange={val => handleUpdateLine(record.key, { accountId: val })}
                          onInputKeyDown={e => {
                            if (e.key === 'Enter') {
                              setTimeout(() => {
                                const amtInput = document.querySelector<HTMLInputElement>(
                                  `.payment-amount-input-${index} input`
                                );
                                if (amtInput) {
                                  amtInput.focus();
                                  amtInput.select?.();
                                }
                              }, 50);
                            }
                          }}
                        >
                          {selectablePartyAccounts.map(acc => {
                            const isVendor = acc.accountType?.toLowerCase() === 'vendor';
                            return (
                              <Select.Option
                                key={acc.account}
                                value={acc.account}
                                label={`${acc.title} ${acc.account} ${acc.accountType || ''}`}
                              >
                                <Space size={6}>
                                  <Tag
                                    color={isVendor ? 'orange' : 'purple'}
                                    icon={<UserOutlined />}
                                    style={{ margin: 0 }}
                                  >
                                    {isVendor ? 'Vendor' : 'Customer'}
                                  </Tag>
                                  <span style={{ fontWeight: 500 }}>{acc.title}</span>
                                </Space>
                              </Select.Option>
                            );
                          })}
                        </Select>
                      );
                    }

                    return (
                      <Select
                        showSearch
                        loading={loadingAccounts}
                        className={`payment-account-select payment-account-select-${index}`}
                        value={record.accountId || undefined}
                        placeholder="Select Account"
                        style={{ width: '100%' }}
                        optionFilterProp="children"
                        onChange={val => handleUpdateLine(record.key, { accountId: val })}
                        onInputKeyDown={e => {
                          if (e.key === 'Enter') {
                            setTimeout(() => {
                              const amtInput = document.querySelector<HTMLInputElement>(
                                `.payment-amount-input-${index} input`
                              );
                              if (amtInput) {
                                amtInput.focus();
                                amtInput.select?.();
                              }
                            }, 50);
                          }
                        }}
                      >
                        {accounts.map(acc => {
                          const bank = isBankAccount(acc.title);
                          return (
                            <Select.Option key={acc.account} value={acc.account}>
                              <Space>
                                {bank ? (
                                  <Tag color="blue" icon={<BankOutlined />} style={{ margin: 0 }}>
                                    Bank
                                  </Tag>
                                ) : (
                                  <Tag color="green" icon={<WalletOutlined />} style={{ margin: 0 }}>
                                    Cash
                                  </Tag>
                                )}
                                <span style={{ fontWeight: 500 }}>{acc.title}</span>
                              </Space>
                            </Select.Option>
                          );
                        })}
                      </Select>
                    );
                  }
                },
                {
                  title: 'Amount (Rs.)',
                  dataIndex: 'amount',
                  width: '22%',
                  render: (_: any, record: PaymentEntry, index: number) => (
                    <Space size={4} style={{ width: '100%' }}>
                      <InputNumber
                        className={`payment-amount-input payment-amount-input-${index} ${index === 0 ? 'payment-record-amount' : ''}`}
                        min={0}
                        precision={2}
                        value={record.amount}
                        controls={false}
                        formatter={v => (v !== undefined && v !== null ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '')}
                        parser={v => Number(v?.replace(/,/g, '') || 0)}
                        style={{ width: 125, fontWeight: 'bold', fontSize: 14 }}
                        onChange={val => handleUpdateLine(record.key, { amount: Number(val) || 0 })}
                        onFocus={e => (e.target as HTMLInputElement)?.select?.()}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();

                            // Get the most up-to-date amount (even if typed just before pressing enter)
                            const inputElem = e.target as HTMLInputElement;
                            const rawText = inputElem?.value;
                            const currentVal = rawText !== undefined && rawText !== ''
                              ? Number(rawText.replace(/,/g, ''))
                              : (Number(record.amount) || 0);
                            const finalAmt = isNaN(currentVal) ? (Number(record.amount) || 0) : currentVal;

                            // Update this line with finalAmt
                            const updatedLines = payments.map(l => l.key === record.key ? { ...l, amount: finalAmt } : l);
                            notifyChange(updatedLines);

                            // 1. If amount is zero and entered -> goto save
                            if (finalAmt === 0) {
                              if (onSave) onSave();
                              return;
                            }

                            // Calculate total paid across all lines
                            const currentTotalPaid = updatedLines.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
                            const remainingBal = Number((netAmount - currentTotalPaid).toFixed(2));

                            // 2. If amount is less than total balance amount and entered -> auto add new row
                            if (remainingBal > 0) {
                              handleAddLine(remainingBal, updatedLines);
                            } else {
                              // Amount is >= total balance -> goto save
                              if (onSave) onSave();
                            }
                          }
                        }}
                      />
                      <Tooltip title="Auto-fill unpaid balance">
                        <Button
                          size="small"
                          type="text"
                          onClick={() => handleFillRemainder(record.key)}
                          style={{ padding: '0 4px', fontSize: 11, color: '#0284c7' }}
                        >
                          Fill
                        </Button>
                      </Tooltip>
                    </Space>
                  )
                },
                {
                  title: 'Reference / Cheque Details',
                  dataIndex: 'reference',
                  render: (_: any, record: PaymentEntry) => {
                    const isParty = isRowPartyTransfer(record);
                    const accObj = !isParty ? accounts.find(a => a.account === record.accountId) : undefined;
                    const isBank = accObj ? isBankAccount(accObj.title) : false;

                    return (
                      <Space direction="vertical" size={2} style={{ width: '100%' }}>
                        <Input
                          placeholder={
                            isParty
                              ? 'Transfer note / slip # (optional)'
                              : isBank
                                ? 'Trx ID / Cheque #'
                                : 'Slip # / Note'
                          }
                          value={record.reference || record.checkNum}
                          onChange={e => {
                            handleUpdateLine(record.key, {
                              reference: e.target.value,
                              checkNum: e.target.value
                            });
                          }}
                        />
                        {isBank && !isParty && (
                          <DatePicker
                            size="small"
                            placeholder="Cheque / Trx Date"
                            style={{ width: '100%' }}
                            value={record.checkDate ? dayjs(record.checkDate) : undefined}
                            onChange={date =>
                              handleUpdateLine(record.key, {
                                checkDate: date ? date.format('YYYY-MM-DD') : undefined
                              })
                            }
                          />
                        )}
                      </Space>
                    );
                  }
                },
                {
                  title: '',
                  key: 'action',
                  width: 36,
                  render: (_: any, record: PaymentEntry) => (
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => handleRemoveLine(record.key)}
                    />
                  )
                }
              ]}
            />
          </div>
        </Col>

        {/* Right Side: Visual Accounting Breakdown Cards */}
        <Col xs={24} lg={7}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Net Bill Card */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                Net Invoice:
              </Text>
              <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                Rs. {netAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </Text>
            </div>

            {/* Total Paid Card */}
            <div
              style={{
                background: totalPaid > 0 ? '#f0fdf4' : '#ffffff',
                border: `1px solid ${totalPaid > 0 ? '#bbf7d0' : '#e2e8f0'}`,
                borderRadius: 8,
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                Total Paid ({payments.length} Acc):
              </Text>
              <Text strong style={{ fontSize: 15, color: totalPaid > 0 ? '#16a34a' : '#64748b' }}>
                Rs. {totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </Text>
            </div>

            {/* Balance / Status Card */}
            <div
              style={{
                background: balance > 0 ? '#fffbeb' : balance < 0 ? '#eff6ff' : '#f0fdf4',
                border: `1px solid ${balance > 0 ? '#fde68a' : balance < 0 ? '#bfdbfe' : '#bbf7d0'}`,
                borderRadius: 8,
                padding: '10px 12px',
                textAlign: 'center'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 2 }}>
                {balance > 0 ? (
                  <ExclamationCircleOutlined style={{ color: '#d97706', fontSize: 14 }} />
                ) : (
                  <CheckCircleOutlined style={{ color: '#16a34a', fontSize: 14 }} />
                )}
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: balance > 0 ? '#d97706' : balance < 0 ? '#2563eb' : '#16a34a'
                  }}
                >
                  {balance > 0 ? 'Partial Payment (Unpaid Due)' : balance < 0 ? 'Change Due to Customer' : 'Fully Settled (Rs. 0)'}
                </Text>
              </div>

              <div
                style={{
                  fontSize: 20,
                  fontWeight: 900,
                  color: balance > 0 ? '#b45309' : balance < 0 ? '#1d4ed8' : '#15803d'
                }}
              >
                Rs. {Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>

              {balance > 0 && (
                <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 4, lineHeight: 1.3 }}>
                  Remaining balance stays on {type === 'sale' ? 'customer' : 'supplier'} ledger. Recover anytime via{' '}
                  {type === 'sale' ? 'Receipt Voucher (RV)' : 'Payment Voucher (PV)'}.
                </Text>
              )}
            </div>
          </div>
        </Col>
      </Row>
    </Card>
  );
};
