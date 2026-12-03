import KeyboardShortcutsBar from '../../components/common/KeyboardShortcutsBar';
import { COA_ROOT_IDS } from '../../constants/chartOfAccountConstants';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Row, Col, Card, Typography, Form, DatePicker, Select, Input, Button,
  Table, Space, message, InputNumber, Popconfirm, Tag, Alert, Modal, Tooltip,
  Dropdown
} from 'antd';
import {
  PlusOutlined, SaveOutlined, DeleteOutlined, ArrowLeftOutlined,
  RocketOutlined, UserOutlined, FileTextOutlined, WifiOutlined, DisconnectOutlined,
  CopyOutlined, HistoryOutlined, WarningOutlined, PrinterOutlined, DownOutlined, EyeOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { saleService } from '../../services/saleService';
import { offlineCacheService, OfflineCacheMissError } from '../../services/offlineCacheService';
import type { ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import type { NarrationDto } from '../../services/narrationService';
import { inventoryService, type Item, type ItemCustomerCategoryPriceDto } from '../../services/inventoryService';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useAppStore } from '../../stores/useAppStore';
import { usePeriodLockStore } from '../../stores/usePeriodLockStore';
import {
  useSettingsStore,
  INVENTORY_ENABLE_SECONDARY_QTY_KEY,
  TRANSACTION_ENABLE_CARRIAGE_KEY,
  MOBILE_SHOP_ENABLE_KEY,
  BARCODE_FAST_SCAN_INCREMENT_KEY,
  SALE_DEFAULT_ACCOUNT_KEY,
  BILL_THANK_YOU_KEY,
  BILL_THANK_YOU_DEFAULT
} from '../../stores/useSettingsStore';
import { round } from '../../utils/numberUtils';
import { getSelectablePrimaryUnits, toBasePrimaryQty, resolveDisplayQtyAndUnit } from '../../utils/unitConversion';
import { BarcodeFastScanBar } from '../../components/common/BarcodeFastScanBar';
import { CustomerPriceHistoryModal } from '../../components/sale/CustomerPriceHistoryModal';
import { useGridKeyboard, closeOpenSelectDropdowns, selectInputOnFocus } from '../../hooks/useGridKeyboard';
import { getItemSelectProps, type SelectableItemLike } from '../../utils/itemSelectOptions';
import { SaleReceiptModal } from '../../components/SaleReceiptModal';
import { InlineMultiPaymentSection, type PaymentEntry } from '../../components/InlineMultiPaymentSection';
import { VoucherAttachmentsDropper } from '../../components/common/VoucherAttachmentsDropper';
import { useVoucherAttachments } from '../../hooks/useVoucherAttachments';
import {
  printSaleReceiptDirect,
  type SaleReceiptData,
  type SaleReceiptLineItem
} from '../../utils/saleReceiptPrint';
import { resolveDefaultPrintBehavior, type PrintAction } from '../../utils/printRuleUtils';

const { Title, Text } = Typography;

interface SaleTab {
  id: string;
  name: string;
  account: string | null;
  narration: string | null;
  description: string;
  cashReceipt: number;
  cashBack: number;
  date: any;
  saleLines: any[];
  splitPayments?: PaymentEntry[];
  isManualCash?: boolean;
}


interface ItemSelectCellProps {
  rowIdx: number;
  record: any;
  value: string;
  items: SelectableItemLike[];
  getCellRef: (rowIdx: number, colKey: string) => React.RefObject<any>;
  handleCellKeyDown: (rowIdx: number, colKey: string, e: React.KeyboardEvent) => void;
  updateLine: (key: number, field: string, val: any) => void;
  focusCell: (rowIdx: number, colKey: string) => void;
}

const ItemSelectCell: React.FC<ItemSelectCellProps> = ({
  rowIdx,
  record,
  value,
  items,
  getCellRef,
  handleCellKeyDown,
  updateLine,
  focusCell
}) => {
  const [open, setOpen] = useState(false);

  return (
    <Select
      ref={getCellRef(rowIdx, 'itemId')}
      className={`grid-select-itemId grid-select-row-${rowIdx}`}
      showSearch
      open={open}
      onOpenChange={setOpen}
      style={{ width: '100%' }}
      placeholder="Select Item"
      value={value}
      onSelect={(val) => {
        setOpen(false);
        updateLine(record.key, 'itemId', val);
        queueMicrotask(() => focusCell(rowIdx, 'qty'));
      }}
      onChange={(val) => {
        updateLine(record.key, 'itemId', val);
        setOpen(false);
      }}
      onBlur={() => {
        setOpen(false);
      }}
      {...getItemSelectProps(items)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          // If dropdown is open and user pressed enter, let Select's native handler choose the item via onSelect
          if (open) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);

          if (record.itemId) {
            // Item already selected -> go to qty
            focusCell(rowIdx, 'qty');
          } else {
            // No item selected -> go to cash tendered
            const cashReceiptInput = document.querySelector('.payment-record-amount input') as HTMLInputElement;
            if (cashReceiptInput) {
              cashReceiptInput.focus();
              cashReceiptInput.select();
            }
          }
          return;
        }

        if (e.key === 'Tab') {
          setOpen(false);
          if (!record.itemId && !e.shiftKey) {
            e.preventDefault();
            const cashReceiptInput = document.querySelector('.payment-record-amount input') as HTMLInputElement;
            if (cashReceiptInput) {
              cashReceiptInput.focus();
              cashReceiptInput.select();
            }
          }
          return;
        }

        handleCellKeyDown(rowIdx, 'itemId', e);
      }}
    />
  );
};

export const NormalSaleForm: React.FC = () => {
  const { licenses, currentTenantIdentifier } = useAppStore();
  const currentOrg = licenses.find(l => l.tenantIdentifier === currentTenantIdentifier);
  const { getSetting, fetchSettings, settings } = useSettingsStore();
  const settingSecQty = getSetting(INVENTORY_ENABLE_SECONDARY_QTY_KEY, '');
  const hasSecondaryQty = settingSecQty !== '' ? settingSecQty === 'true' : (currentOrg?.hasSecondaryQty ?? false);
  const settingMobile = getSetting(MOBILE_SHOP_ENABLE_KEY, '');
  const hasMobileShopFeature = settingMobile !== '' ? settingMobile === 'true' : (currentOrg?.hasMobileShopFeature ?? false);
  const enableCarriage = getSetting(TRANSACTION_ENABLE_CARRIAGE_KEY, 'false') === 'true';

  const { voucherNo } = useParams<{ voucherNo: string }>();
  const isEdit = !!voucherNo && voucherNo !== 'new';
  const {
    attachments,
    setAttachments,
    attachmentsLoading,
    handleRemoveSaved,
    syncAttachments,
    resetAttachments,
  } = useVoucherAttachments('Sales', voucherNo, isEdit);
  const navigate = useNavigate();
  const isDateLocked = usePeriodLockStore((s) => s.isDateLocked);
  const location = useLocation();
  const [form] = Form.useForm();

  // Keyboard navigation & Focus management
  const pendingFocusRef = useRef<{ rowIdx: number; colKey: string } | null>(null);
  const datePickerRef = useRef<any>(null);
  const customerSelectRef = useRef<any>(null);
  const narrationSelectRef = useRef<any>(null);
  const [loading, setLoading] = useState(false);
  const isSavingRef = useRef(false);
  const { isOnline } = useNetworkStatus();

  const [customers, setCustomers] = useState<ChartOfAccountHeadDto[]>([]);
  const configuredDefaultSaleAccountId = getSetting(SALE_DEFAULT_ACCOUNT_KEY, '');
  const resolvedDefaultSaleAccountId = useMemo(() => {
    if (!configuredDefaultSaleAccountId) return null;
    return customers.some(c => c.account === configuredDefaultSaleAccountId)
      ? configuredDefaultSaleAccountId
      : null;
  }, [configuredDefaultSaleAccountId, customers]);
  const [narrations, setNarrations] = useState<NarrationDto[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<{ code: string; title: string; shortTitle?: string | null }[]>([]);
  const [categoryPrices, setCategoryPrices] = useState<ItemCustomerCategoryPriceDto[]>([]);
  const [saleLines, setSaleLines] = useState<any[]>([]);
  const [cacheMissError, setCacheMissError] = useState<string | null>(null);
  const manualCashTabsRef = useRef<Record<string, boolean>>({});
  const originalAccountIdRef = useRef<string | null>(null);

  // Price history modal state
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyTargetLineKey, setHistoryTargetLineKey] = useState<number | null>(null);
  const [historyTargetItemId, setHistoryTargetItemId] = useState<string | null>(null);

  // Sale Receipt modal state
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [activeReceiptData, setActiveReceiptData] = useState<SaleReceiptData | null>(null);

  // Multi-Payment / Split Tender state
  const [splitPayments, setSplitPayments] = useState<PaymentEntry[]>([]);
  const [resetCounter, setResetCounter] = useState(0);

  const getResolvedUnitTitle = (unitCodeOrTitle?: string | null, item?: Item | null, selectedUnitId?: string | null): string => {
    const code = selectedUnitId || unitCodeOrTitle;
    if (!code && !item) return '';

    const matched = units.find(u =>
      u.code?.toLowerCase() === String(code || '').toLowerCase() ||
      u.title?.toLowerCase() === String(code || '').toLowerCase()
    );
    if (matched) {
      return (matched.shortTitle && matched.shortTitle.trim()) || matched.title;
    }

    if (item) {
      if (code && item.defaultUnit && item.defaultUnit.toLowerCase() === String(code).toLowerCase() && (item as any).defaultUnitTitle) {
        return (item as any).defaultUnitTitle;
      }
      if (code && item.primaryUnit && item.primaryUnit.toLowerCase() === String(code).toLowerCase() && item.primaryUnitTitle) {
        return item.primaryUnitTitle;
      }
      if (code && item.secondaryUnit && item.secondaryUnit.toLowerCase() === String(code).toLowerCase() && item.secondaryUnitTitle) {
        return item.secondaryUnitTitle;
      }
      if (!code && (item.primaryUnitTitle || (item as any).defaultUnitTitle)) {
        return (item as any).defaultUnitTitle || item.primaryUnitTitle;
      }
    }

    return code || '';
  };

  const buildReceiptData = (overrideVoucherNo?: string, isReprint: boolean = false): SaleReceiptData | null => {
    const values = form.getFieldsValue();
    const validLines = saleLines.filter(l => l.itemId && l.qty > 0);
    if (validLines.length === 0) return null;

    const currentAcc = customers.find(a => a.account === values.account);
    const currentNarr = narrations.find(n => n.code === values.narration);

    const receiptLines: SaleReceiptLineItem[] = validLines.map((l, idx) => {
      const item = items.find(i => String(i.id) === String(l.itemId));
      const amount = (l.qty * l.rate) - (l.discount || 0);
      const isSubUnit = !!(l.selectedUnitFactor && l.selectedUnitFactor > 1);
      const displayQty = isSubUnit && l.displayQty ? l.displayQty : l.qty;
      const displayUnit = item?.itemType === 'Service' ? '' : getResolvedUnitTitle(l.unit, item, l.selectedUnitId);

      return {
        seq: idx + 1,
        itemTitle: item?.title || 'Item',
        unit: displayUnit,
        qty: displayQty,
        rate: l.rate,
        discount: l.discount || 0,
        amount,
        imei: l.imei
      };
    });

    const grossTotal = validLines.reduce((acc, l) => acc + (l.qty * l.rate), 0);
    const totalDiscount = validLines.reduce((acc, l) => acc + (l.discount || 0), 0);
    const cashReceiptVal = values.cashReceipt || 0;
    const cashBackVal = values.cashBack || 0;
    const netAmount = totalAmount;

    return {
      voucherNo: overrideVoucherNo || (isEdit ? `SL-${voucherNo}` : 'DRAFT'),
      date: values.date || dayjs(),
      customerName: currentAcc?.title || 'Walk-in Customer',
      customerPhone: (currentAcc as any)?.phone || undefined,
      narration: currentNarr?.title,
      description: values.description,
      lines: receiptLines,
      grossTotal,
      totalDiscount,
      netAmount,
      cashReceived: cashReceiptVal,
      cashBack: cashBackVal,
      balance: Math.max(0, netAmount - cashReceiptVal),
      orgName: currentOrg?.name,
      orgAddress: (currentOrg as any)?.address,
      orgPhone: (currentOrg as any)?.phone,
      thankYouMessage: getSetting(BILL_THANK_YOU_KEY, BILL_THANK_YOU_DEFAULT),
      isDuplicate: isReprint || isEdit
    };
  };

  const handleOpenPreview = () => {
    const data = buildReceiptData();
    if (!data) {
      message.error('Please add at least one item before previewing the receipt');
      return;
    }
    setActiveReceiptData(data);
    setReceiptModalVisible(true);
  };

  // Multi-tab state management for rapid checkout drafts
  const [tabs, setTabs] = useState<SaleTab[]>(() => {
    const initialId = Date.now().toString();
    return [{
      id: initialId,
      name: 'Tab 1',
      account: null,
      narration: null,
      description: '',
      cashReceipt: 0,
      cashBack: 0,
      date: dayjs(),
      saleLines: [{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }],
      splitPayments: [],
      isManualCash: false
    }];
  });
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  // Sync saleLines and splitPayments to current active tab state whenever they update
  useEffect(() => {
    if (activeTabId && !isEdit) {
      setTabs(prev => prev.map(t => {
        if (t.id === activeTabId) {
          return { ...t, saleLines, splitPayments };
        }
        return t;
      }));
    }
  }, [saleLines, splitPayments, activeTabId, isEdit]);

  // Pre-select configured default sale account on new sale when reference data and settings are ready
  useEffect(() => {
    if (isEdit || (location.state as any)?.copyFrom || !resolvedDefaultSaleAccountId) return;
    if (!form.getFieldValue('account')) {
      form.setFieldsValue({ account: resolvedDefaultSaleAccountId });
      setTabs(prev => prev.map(t => (t.id === activeTabId && !t.account) ? { ...t, account: resolvedDefaultSaleAccountId } : t));
    }
  }, [resolvedDefaultSaleAccountId, isEdit, location.state, activeTabId, form]);

  const handleFormValuesChange = (changedValues: any, allValues: any) => {
    if (isEdit) {
      if (changedValues.cashReceipt !== undefined) {
        const receipt = (changedValues.cashReceipt !== null && changedValues.cashReceipt !== undefined) ? Number(changedValues.cashReceipt) : 0;
        form.setFieldValue('cashBack', Math.max(0, receipt - totalAmount));
      }
      return;
    }

    const isCashReceiptChanged = changedValues.cashReceipt !== undefined;
    if (isCashReceiptChanged) {
      manualCashTabsRef.current[activeTabId] = true;
    }

    const currentReceipt = (allValues.cashReceipt !== null && allValues.cashReceipt !== undefined) ? Number(allValues.cashReceipt) : 0;
    const currentCashBack = isCashReceiptChanged
      ? Math.max(0, currentReceipt - totalAmount)
      : (allValues.cashBack || 0);

    if (isCashReceiptChanged) {
      form.setFieldValue('cashBack', currentCashBack);
    }

    setTabs(prev => prev.map(t => {
      if (t.id === activeTabId) {
        return {
          ...t,
          account: allValues.account || null,
          narration: allValues.narration || null,
          description: allValues.description || '',
          cashReceipt: currentReceipt,
          cashBack: currentCashBack,
          date: allValues.date || dayjs(),
          isManualCash: isCashReceiptChanged ? true : t.isManualCash
        };
      }
      return t;
    }));
  };

  const handleSwitchTab = (targetId: string) => {
    if (targetId === activeTabId) return;

    const currentValues = form.getFieldsValue();
    const currentCashReceipt = (currentValues.cashReceipt !== undefined && currentValues.cashReceipt !== null) ? Number(currentValues.cashReceipt) : 0;
    setTabs(prev => prev.map(t => {
      if (t.id === activeTabId) {
        return {
          ...t,
          account: currentValues.account || null,
          narration: currentValues.narration || null,
          description: currentValues.description || '',
          cashReceipt: currentCashReceipt,
          cashBack: currentValues.cashBack || 0,
          date: currentValues.date || dayjs(),
          saleLines: saleLines,
          splitPayments: splitPayments,
          isManualCash: manualCashTabsRef.current[activeTabId] ?? false
        };
      }
      return t;
    }));

    setActiveTabId(targetId);

    const targetTab = tabs.find(t => t.id === targetId);
    if (targetTab) {
      manualCashTabsRef.current[targetId] = targetTab.isManualCash ?? false;
      form.setFieldsValue({
        date: targetTab.date,
        account: targetTab.account,
        narration: targetTab.narration,
        description: targetTab.description,
        cashReceipt: targetTab.cashReceipt,
        cashBack: targetTab.cashBack
      });
      setSaleLines(targetTab.saleLines);
      setSplitPayments(targetTab.splitPayments || []);
      focusCustomerSelect();
    }
  };

  const handleAddTab = () => {
    if (isEdit) {
      setSplitPayments([]);
      setResetCounter(c => c + 1);
      navigate('/daily-entries/sale/new');
      return;
    }

    const currentValues = form.getFieldsValue();
    const currentCashReceipt = (currentValues.cashReceipt !== undefined && currentValues.cashReceipt !== null) ? Number(currentValues.cashReceipt) : 0;
    setTabs(prev => prev.map(t => {
      if (t.id === activeTabId) {
        return {
          ...t,
          account: currentValues.account || null,
          narration: currentValues.narration || null,
          description: currentValues.description || '',
          cashReceipt: currentCashReceipt,
          cashBack: currentValues.cashBack || 0,
          date: currentValues.date || dayjs(),
          saleLines: saleLines,
          splitPayments: splitPayments,
          isManualCash: manualCashTabsRef.current[activeTabId] ?? false
        };
      }
      return t;
    }));

    const nextNum = tabs.length > 0 ? Math.max(...tabs.map(t => {
      const match = t.name.match(/Tab\s+(\d+)/);
      return match ? parseInt(match[1]) : 0;
    })) + 1 : 1;

    const newTabId = Date.now().toString();
    manualCashTabsRef.current[newTabId] = false;
    const newTab: SaleTab = {
      id: newTabId,
      name: `Tab ${nextNum}`,
      account: resolvedDefaultSaleAccountId,
      narration: null,
      description: '',
      cashReceipt: 0,
      cashBack: 0,
      date: dayjs(),
      saleLines: [{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, amount: 0, secQty: 0, secRate: 0 }],
      splitPayments: [],
      isManualCash: false
    };

    setTabs(prev => [...prev, newTab]);
    setActiveTabId(newTabId);

    form.resetFields();
    form.setFieldsValue({ date: dayjs(), account: resolvedDefaultSaleAccountId, cashReceipt: 0, cashBack: 0 });
    setSaleLines(newTab.saleLines);
    setSplitPayments([]);
    setResetCounter(c => c + 1);
    message.success(`Created Tab ${nextNum}`);
    focusCustomerSelect();
  };

  const handleCloseTab = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const targetTab = tabs.find(t => t.id === id);
    if (!targetTab) return;

    if (tabs.length === 1) {
      message.warning("At least one tab must remain open");
      return;
    }

    const performClose = () => {
      const tabToCloseIndex = tabs.findIndex(t => t.id === id);
      delete manualCashTabsRef.current[id];
      const newTabs = tabs.filter(t => t.id !== id);
      setTabs(newTabs);

      if (activeTabId === id) {
        const nextActiveIndex = Math.min(tabToCloseIndex, newTabs.length - 1);
        const nextTab = newTabs[nextActiveIndex];
        manualCashTabsRef.current[nextTab.id] = nextTab.isManualCash ?? false;
        setActiveTabId(nextTab.id);

        form.setFieldsValue({
          date: nextTab.date,
          account: nextTab.account,
          narration: nextTab.narration,
          description: nextTab.description,
          cashReceipt: nextTab.cashReceipt,
          cashBack: nextTab.cashBack
        });
        setSaleLines(nextTab.saleLines);
        setSplitPayments(nextTab.splitPayments || []);
      }
      message.info(`Closed ${targetTab.name}`);
    };

    const hasItems = targetTab.saleLines.some(l => l.itemId && (l.qty > 0 || l.rate > 0));
    if (hasItems) {
      Modal.confirm({
        title: 'Discard Draft Sale?',
        content: `"${targetTab.name}" has details filled. Are you sure you want to discard this draft?`,
        okText: 'Yes, Discard',
        okType: 'danger',
        cancelText: 'Cancel',
        onOk() {
          performClose();
        }
      });
    } else {
      performClose();
    }
  };

  const handleCloseActiveTabAfterSave = () => {
    const tabToCloseId = activeTabId;
    if (tabs.length === 1) {
      form.resetFields();
      form.setFieldsValue({ date: dayjs(), account: resolvedDefaultSaleAccountId, cashReceipt: 0, cashBack: 0 });
      setSaleLines([{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }]);
      setSplitPayments([]);
      setResetCounter(c => c + 1);
      manualCashTabsRef.current[activeTabId] = false;
      setTabs(prev => prev.map(t => t.id === activeTabId ? {
        ...t,
        account: resolvedDefaultSaleAccountId,
        narration: null,
        description: '',
        cashReceipt: 0,
        cashBack: 0,
        date: dayjs(),
        saleLines: [{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }],
        splitPayments: [],
        isManualCash: false
      } : t));
      focusCustomerSelect();
    } else {
      const tabToCloseIndex = tabs.findIndex(t => t.id === tabToCloseId);
      delete manualCashTabsRef.current[tabToCloseId];
      const newTabs = tabs.filter(t => t.id !== tabToCloseId);
      setTabs(newTabs);

      const nextActiveIndex = Math.min(tabToCloseIndex, newTabs.length - 1);
      const nextTab = newTabs[nextActiveIndex];
      manualCashTabsRef.current[nextTab.id] = nextTab.isManualCash ?? false;
      setActiveTabId(nextTab.id);

      form.setFieldsValue({
        date: nextTab.date,
        account: nextTab.account,
        narration: nextTab.narration,
        description: nextTab.description,
        cashReceipt: nextTab.cashReceipt,
        cashBack: nextTab.cashBack
      });
      setSaleLines(nextTab.saleLines);
      setSplitPayments(nextTab.splitPayments || []);
      message.info("Closed completed sale tab");
      focusCustomerSelect();
    }
  };

  const focusCustomerSelect = () => {
    const doFocus = () => {
      if (customerSelectRef.current) {
        try {
          customerSelectRef.current.focus();
        } catch {}
      }
      const customerInput = document.querySelector<HTMLInputElement>(
        '.pos-customer-select .ant-select-selection-search-input, .pos-customer-select input, [name="account"] input'
      );
      if (customerInput) {
        customerInput.focus();
        customerInput.select?.();
      }
    };

    doFocus();
    requestAnimationFrame(doFocus);
    setTimeout(doFocus, 50);
    setTimeout(doFocus, 150);
    setTimeout(doFocus, 300);
  };

  const focusBarcodeInput = () => {
    const doFocus = () => {
      const barcodeInput = document.querySelector<HTMLInputElement>(
        '.barcode-fast-scan-bar input, input[placeholder*="barcode" i], input[placeholder*="scan" i]'
      );
      if (barcodeInput) {
        barcodeInput.focus();
        barcodeInput.select?.();
        return true;
      }
      return false;
    };

    if (!doFocus()) {
      setTimeout(() => {
        if (!doFocus()) {
          focusCell(0, 'itemId');
        }
      }, 50);
    }
  };

  useEffect(() => {
    focusCustomerSelect();
  }, [activeTabId]);

  useEffect(() => {
    loadReferenceData();

    if (isEdit) {
      fetchDetail();
    } else {
      const copyFrom = (location.state as any)?.copyFrom;
      if (copyFrom) {
        if (copyFrom.cashReceipt !== undefined) {
          manualCashTabsRef.current[activeTabId] = true;
        }
        form.setFieldsValue({
          date: dayjs(),
          account: copyFrom.account,
          narration: copyFrom.narration,
          description: copyFrom.description,
          cashReceipt: copyFrom.cashReceipt,
          cashBack: copyFrom.cashBack
        });
        const initialLines = (copyFrom.lines || []).map((l: any, idx: number) => ({
          ...l,
          key: Date.now() + idx,
          seq: idx + 1,
          carriage: l.carriage || 0,
          secQty: l.secQty || 0,
          secRate: l.secRate || 0,
          secUnit: l.secUnit || null
        }));
        setSplitPayments([]);
        setResetCounter(c => c + 1);
        setSaleLines(initialLines.length > 0 ? initialLines : [{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }]);
        setTabs(prev => prev.map((t, idx) => idx === 0 ? {
          ...t,
          account: copyFrom.account,
          narration: copyFrom.narration,
          description: copyFrom.description,
          cashReceipt: copyFrom.cashReceipt,
          cashBack: copyFrom.cashBack,
          date: dayjs(),
          saleLines: initialLines.length > 0 ? initialLines : t.saleLines,
          splitPayments: []
        } : t));
      } else {
        originalAccountIdRef.current = null;
        setSplitPayments([]);
        setResetCounter(c => c + 1);
        setSaleLines([{ key: Date.now(), seq: 1, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }]);
        form.setFieldsValue({ date: dayjs(), account: resolvedDefaultSaleAccountId, cashReceipt: 0, cashBack: 0 });
      }
    }
    focusCustomerSelect();
  }, [isEdit, voucherNo, location.state]);

  const loadReferenceData = async () => {
    try {
      const [customers, narrations, items, unitsList] = await Promise.all([
        offlineCacheService.getCustomers(),
        offlineCacheService.getNarrations(),
        offlineCacheService.getItems(),
        offlineCacheService.getUnits().catch(() => []),
      ]);
      fetchSettings();
      setCustomers(customers);
      setNarrations(narrations);
      setItems(items);
      setUnits(unitsList || []);
      inventoryService.getCustomerCategoryPrices().then(setCategoryPrices).catch(() => []);
      setCacheMissError(null);
      focusCustomerSelect();
    } catch (err) {
      if (err instanceof OfflineCacheMissError) {
        setCacheMissError(err.message);
      } else {
        message.error('Failed to load reference data');
      }
    }
  };

  const resolveItemRates = (itemId: string, customerAccountId?: string | null) => {
    const item = items.find(i => String(i.id) === String(itemId));
    if (!item) return { rate: 0, secRate: 0 };

    const pSize = Number(item.qtyInPack || (item as any).QtyInPack || (item as any).qty_in_pack || 0);
    let priRate = Number(item.priRate) || 0;
    let secRate = item.secRate != null ? Number(item.secRate) : (priRate * (pSize > 0 ? pSize : 1));

    if (customerAccountId) {
      const cust = customers.find(c => c.account === customerAccountId);
      if (cust?.customerCategoryId) {
        const catPrice = categoryPrices.find(cp => cp.itemId === itemId && cp.customerCategoryId === cust.customerCategoryId);
        if (catPrice) {
          if (catPrice.priRate > 0) {
            priRate = Number(catPrice.priRate);
          }
          if (catPrice.secRate != null && catPrice.secRate > 0) {
            secRate = Number(catPrice.secRate);
          }
        }
      }
    }

    return { rate: priRate, secRate };
  };

  const handleCustomerChange = (newAccount: string) => {
    form.setFieldValue('account', newAccount);
    const isOriginal = originalAccountIdRef.current && String(newAccount) === String(originalAccountIdRef.current);
    setSaleLines(prev => prev.map(l => {
      if (!l.itemId) return l;
      let newPriRate: number;
      let newSecRate: number;
      if (isOriginal && (l as any).savedRate !== undefined) {
        newPriRate = (l as any).savedRate;
        newSecRate = (l as any).savedSecRate ?? 0;
      } else {
        const { rate, secRate } = resolveItemRates(l.itemId, newAccount);
        newPriRate = rate;
        newSecRate = secRate;
      }
      const qty = l.qty || 1;
      const secQty = l.secQty || 0;
      const disc = l.discount || 0;
      const carriage = l.carriage || 0;
      const amount = round(((qty * newPriRate) + (secQty * newSecRate)) - disc + carriage, 2);
      return {
        ...l,
        rate: newPriRate,
        secRate: newSecRate,
        amount
      };
    }));
    setTimeout(() => {
      focusBarcodeInput();
    }, 40);
  };

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const [details, payments] = await Promise.all([
        saleService.getDetail(voucherNo!),
        saleService.getPayments(voucherNo!).catch(() => [])
      ]);
      if (payments && payments.length > 0) {
        setSplitPayments(payments.map(p => ({
          key: String(p.seq),
          accountId: p.accountId,
          accountTitle: p.accountTitle,
          amount: p.amount,
          reference: p.reference,
          checkNum: p.checkNum,
          checkDate: p.checkDate
        })));
      } else {
        setSplitPayments([]);
      }
      if (details.length > 0) {
        const first = details[0];
        originalAccountIdRef.current = first.accountId ? String(first.accountId) : null;
        form.setFieldsValue({
          date: dayjs(first.date),
          account: first.accountId,
          narration: first.narrationId,
          description: first.description,
          cashReceipt: first.cashReceipt,
          cashBack: first.cashBack
        });

        setSaleLines(details.map((d, idx) => ({
          ...d,
          key: d.seq || (idx + 1),
          seq: idx + 1,
          rate: d.rate,
          savedRate: d.rate,
          discount: d.discount,
          carriage: d.carriage || 0,
          amount: d.amount,
          secUnit: d.secUnit,
          secQty: d.secQty,
          secRate: d.secRate,
          savedSecRate: d.secRate ?? 0,
          imei: d.imei || '',
          imei2: d.imei2 || '',
          ptaStatus: d.ptaStatus || undefined,
          warrantyMonths: d.warrantyMonths || undefined,
          batteryHealth: d.batteryHealth || undefined,
          conditionNote: d.conditionNote || ''
        })));
      }
    } catch {
      message.error('Failed to fetch sale details');
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        handleAddTab();
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        e.stopPropagation();
        focusCustomerSelect();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        handleSave({ shouldPrint: false });
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        handleSave({ shouldPrint: true });
        return;
      }
      if (e.key === 'Insert') {
        e.preventDefault();
        if (pendingFocusRef) {
          pendingFocusRef.current = { rowIdx: saleLines.length, colKey: 'itemId' };
        }
        handleAddRow();
        return;
      }
      if (e.altKey && e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        const tabIndex = parseInt(e.key) - 1;
        if (tabIndex < tabs.length) {
          handleSwitchTab(tabs[tabIndex].id);
        }
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleAddTab();
        return;
      }

      if (e.altKey && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'q')) {
        e.preventDefault();
        handleCloseTab(activeTabId, e as any);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleSave({ shouldPrint: true });
        return;
      }

      if ((e.altKey && e.key.toLowerCase() === 's') || e.key === 'F8') {
        e.preventDefault();
        handleSave({ shouldPrint: false });
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleAddRow();
        return;
      }
    };

    const handleHelp = (e: Event) => {
      e.preventDefault();
      return false;
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('help', handleHelp, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('help', handleHelp, { capture: true });
    };
  }, [tabs, activeTabId, saleLines, items, form]);



  const enterCols = [
    'itemId',
    'qty',
    ...(hasSecondaryQty ? ['secQty'] : [])
  ];

  const arrowCols = [
    'itemId',
    'qty',
    'rate',
    ...(hasSecondaryQty ? ['secQty', 'secRate'] : []),
    'discount',
    ...(enableCarriage ? ['carriage'] : []),
    'amount'
  ];

  const handleAddRow = () => {
    setSaleLines(prev => {
      const newSeq = prev.length > 0 ? Math.max(...prev.map(l => l.seq)) + 1 : 1;
      return [...prev, { key: Date.now(), seq: newSeq, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }];
    });
  };

  const { getCellRef, handleCellKeyDown, focusCell } = useGridKeyboard({
    rowCount: saleLines.length,
    enterCols,
    arrowCols,
    firstColKey: 'itemId',
    onAddRow: handleAddRow,
    pendingFocusRef,
    isRowValid: (idx) => !!saleLines[idx]?.itemId,
    onSave: () => handleSave(),
  });

  const handleRemoveRow = async (key: number, seq: number) => {
    if (isEdit && typeof key === 'number' && key < 1000000000) {
      try {
        await saleService.deleteLine(voucherNo!, seq);
      } catch {
        message.error('Failed to delete line from server');
        return;
      }
    }
    setSaleLines(prev => {
      const remaining = prev.filter(l => l.key !== key);
      return remaining.map((line, idx) => ({ ...line, seq: idx + 1 }));
    });
  };

  const updateLine = (key: number, field: string, value: any) => {
    setSaleLines(prev => {
      const newLines = prev.map(l => {
        if (l.key === key) {
          const updated = { ...l, [field]: value };
          const targetItemId = field === 'itemId' ? value : updated.itemId;
          const item = items.find(i => String(i.id) === String(targetItemId));

          if (field === 'itemId') {
            if (item) {
              const currentCust = form.getFieldValue('account');
              const { rate: resolvedRate, secRate: resolvedSecRate } = resolveItemRates(item.id, currentCust);
              updated.unit = item.defaultUnit || item.primaryUnit;
              updated.rate = resolvedRate;
              updated.secUnit = item.secondaryUnit;
              updated.secRate = resolvedSecRate;
              updated.secQty = 0;
              updated.selectedUnitId = item.primaryUnit;
              updated.selectedUnitFactor = 1;
              updated.displayQty = updated.qty || 1;
            }
          }

          const cleanVal = typeof value === 'string' ? value.replace(/,/g, '') : value;
          const numVal = (cleanVal !== null && cleanVal !== undefined && cleanVal !== '' && !isNaN(Number(cleanVal))) ? Number(cleanVal) : 0;

          if (field === 'selectedUnitId') {
            const selectable = getSelectablePrimaryUnits(item, units as any);
            const selectedOpt = selectable.find(u => u.unitId === value);
            const factor = selectedOpt?.factor || 1;
            const currentDisplayQty = l.displayQty !== undefined
              ? l.displayQty
              : resolveDisplayQtyAndUnit(l.qty || 0, item, units as any).displayQty;
            updated.selectedUnitId = value;
            updated.selectedUnitFactor = factor;
            updated.displayQty = currentDisplayQty;
            updated.qty = toBasePrimaryQty(currentDisplayQty, factor);
          }

          if (field === 'qty') {
            const resolved = l.selectedUnitId
              ? { factor: l.selectedUnitFactor || 1, selectedUnitId: l.selectedUnitId }
              : resolveDisplayQtyAndUnit(l.qty || 0, item, units as any);
            updated.selectedUnitId = resolved.selectedUnitId;
            updated.selectedUnitFactor = resolved.factor;
            updated.displayQty = numVal;
            updated.qty = toBasePrimaryQty(numVal, resolved.factor);
          }
          if (field === 'rate') {
            updated.rate = numVal;
            const currentCust = form.getFieldValue('account');
            if (originalAccountIdRef.current && String(currentCust) === String(originalAccountIdRef.current)) {
              updated.savedRate = numVal;
            }
          }
          if (field === 'secQty') updated.secQty = numVal;
          if (field === 'secRate') {
            updated.secRate = numVal;
            const currentCust = form.getFieldValue('account');
            if (originalAccountIdRef.current && String(currentCust) === String(originalAccountIdRef.current)) {
              updated.savedSecRate = numVal;
            }
          }
          if (field === 'discount') updated.discount = numVal;
          if (field === 'carriage') updated.carriage = numVal;

          const qty = updated.qty || 0;
          const rate = updated.rate || 0;
          const disc = updated.discount || 0;
          const carriage = updated.carriage || 0;
          const secQty = updated.secQty || 0;
          const secRate = updated.secRate || 0;
          if (field === 'amount') {
            updated.amount = numVal;
            updated.secQty = 0;
            const primaryGross = numVal - carriage + disc;
            if (rate > 0) {
              const baseQty = Math.max(0, primaryGross / rate);
              const factor = updated.selectedUnitFactor || (
                updated.selectedUnitId
                  ? (getSelectablePrimaryUnits(item, units as any).find(u => u.unitId === updated.selectedUnitId)?.factor || 1)
                  : (resolveDisplayQtyAndUnit(updated.qty || 0, item, units as any).factor || 1)
              );
              const displayQty = round(baseQty * factor, 4);
              updated.selectedUnitFactor = factor;
              updated.displayQty = displayQty;
              updated.qty = toBasePrimaryQty(displayQty, factor);
            }
          } else {
            updated.amount = round(((qty * rate) + (secQty * secRate)) - disc + carriage, 2);
          }
          return updated;
        }
        return l;
      });

      const lastRow = newLines[newLines.length - 1];
      if (lastRow.key === key && lastRow.itemId) {
        const newSeq = newLines.length > 0 ? Math.max(...newLines.map(l => l.seq)) + 1 : 1;
        return [...newLines, { key: Date.now() + 1, seq: newSeq, qty: 1, rate: 0, discount: 0, carriage: 0, amount: 0, secQty: 0, secRate: 0 }];
      }

      return newLines;
    });
  };

  const handleOpenPriceHistory = (lineKey: number, itemId: string) => {
    const currentCust = form.getFieldValue('account');
    if (!currentCust) {
      message.warning('Please select a customer first.');
      return;
    }
    if (!itemId) {
      message.warning('Please select an item first.');
      return;
    }
    setHistoryTargetLineKey(lineKey);
    setHistoryTargetItemId(itemId);
    setHistoryModalVisible(true);
  };

  const handleApplyHistoricalRate = (rate: number, secRate?: number) => {
    if (historyTargetLineKey !== null) {
      setSaleLines(prev => {
        return prev.map(l => {
          if (l.key === historyTargetLineKey) {
            const updated = { ...l, rate };
            if (hasSecondaryQty && secRate !== undefined) {
              updated.secRate = secRate;
            }
            const qty = updated.qty || 0;
            const r = updated.rate || 0;
            const disc = updated.discount || 0;
            const carriage = updated.carriage || 0;
            const secQty = updated.secQty || 0;
            const sr = updated.secRate || 0;
            updated.amount = round(((qty * r) + (secQty * sr)) - disc + carriage, 2);
            return updated;
          }
          return l;
        });
      });
      message.success(`Applied historical rate: ₨ ${rate}`);
    }
  };

  const handleBarcodeScanned = (
    scannedItem: Item,
    scanQty: number = 1,
    customRate?: number,
    customAmount?: number,
    _isVariableWeight?: boolean
  ) => {
    const autoIncrement = getSetting(BARCODE_FAST_SCAN_INCREMENT_KEY, 'true') !== 'false';
    const currentCust = form.getFieldValue('account');
    const { rate: resolvedRate, secRate: resolvedSecRate } = resolveItemRates(scannedItem.id, currentCust);
    const effectiveRate = (_isVariableWeight && customRate !== undefined)
      ? customRate
      : (customRate !== undefined ? customRate : resolvedRate);

    setSaleLines(prev => {
      // If same record with SAME price exists, increment quantity; otherwise add new row
      let existingIndex = prev.findIndex(
        l => String(l.itemId) === String(scannedItem.id) && Math.abs((l.rate || 0) - effectiveRate) < 0.001
      );
      if (existingIndex < 0 && !_isVariableWeight) {
        // Fallback: if user manually added this item (even if custom/edited rate exists), still increment that row
        existingIndex = prev.findIndex(l => String(l.itemId) === String(scannedItem.id));
      }

      if (autoIncrement && existingIndex >= 0) {
        const updatedLines = [...prev];
        const existing = updatedLines[existingIndex];
        const newQty = (existing.qty || 0) + scanQty;
        const rate = existing.rate || 0;
        const disc = existing.discount || 0;
        const carriage = existing.carriage || 0;
        const secQty = existing.secQty || 0;
        const secRate = existing.secRate || 0;
        const amount = customAmount !== undefined
          ? round((existing.amount || 0) + customAmount, 2)
          : round(((newQty * rate) + (secQty * secRate)) - disc + carriage, 2);

        const factor = existing.selectedUnitFactor || 1;
        const newDisplayQty = Number((newQty * factor).toFixed(4));

        updatedLines[existingIndex] = {
          ...existing,
          qty: newQty,
          displayQty: newDisplayQty,
          selectedUnitId: existing.selectedUnitId || scannedItem.primaryUnit,
          selectedUnitFactor: factor,
          amount
        };
        return updatedLines;
      }

      const emptyRowIndex = prev.findIndex(l => !l.itemId);
      const rate = effectiveRate;
      const secRate = resolvedSecRate;
      const amount = customAmount !== undefined ? customAmount : round(scanQty * rate, 2);
      const resolvedUnit = resolveDisplayQtyAndUnit(scanQty, scannedItem, units as any);

      if (emptyRowIndex >= 0) {
        const updatedLines = [...prev];
        updatedLines[emptyRowIndex] = {
          ...updatedLines[emptyRowIndex],
          itemId: scannedItem.id,
          unit: resolvedUnit.unitLabel || scannedItem.defaultUnit || scannedItem.primaryUnit,
          selectedUnitId: resolvedUnit.selectedUnitId,
          selectedUnitFactor: resolvedUnit.factor,
          displayQty: resolvedUnit.displayQty,
          rate,
          secUnit: scannedItem.secondaryUnit,
          secRate,
          secQty: 0,
          qty: scanQty,
          discount: 0,
          carriage: 0,
          amount
        };

        if (emptyRowIndex === updatedLines.length - 1) {
          const nextSeq = Math.max(...updatedLines.map(l => l.seq || 0)) + 1;
          updatedLines.push({
            key: Date.now() + 1,
            seq: nextSeq,
            qty: 1,
            rate: 0,
            discount: 0,
            carriage: 0,
            amount: 0,
            secQty: 0,
            secRate: 0
          });
        }
        return updatedLines;
      } else {
        const nextSeq = Math.max(...prev.map(l => l.seq || 0), 0) + 1;
        return [
          ...prev,
          {
            key: Date.now(),
            seq: nextSeq,
            itemId: scannedItem.id,
            unit: resolvedUnit.unitLabel || scannedItem.defaultUnit || scannedItem.primaryUnit,
            selectedUnitId: resolvedUnit.selectedUnitId,
            selectedUnitFactor: resolvedUnit.factor,
            displayQty: resolvedUnit.displayQty,
            rate,
            secUnit: scannedItem.secondaryUnit,
            secRate,
            secQty: 0,
            qty: scanQty,
            discount: 0,
            carriage: 0,
            amount
          },
          {
            key: Date.now() + 1,
            seq: nextSeq + 1,
            qty: 1,
            rate: 0,
            discount: 0,
            carriage: 0,
            amount: 0,
            secQty: 0,
            secRate: 0
          }
        ];
      }
    });
  };

  const totalAmount = saleLines.reduce((sum, l) => sum + (l.amount || 0), 0);
  const selectedAccount = Form.useWatch('account', form);
  const resolvedPrintRule = useMemo(() => {
    const cust = customers.find(c => c.account === selectedAccount);
    return resolveDefaultPrintBehavior(settings, cust?.customerCategoryId, totalAmount);
  }, [settings, customers, selectedAccount, totalAmount]);
  const cashReceipt = Form.useWatch('cashReceipt', form) || 0;
  const cashBack = Form.useWatch('cashBack', form) || 0;
  const balance = totalAmount - cashReceipt + cashBack;

  useEffect(() => {
    if (!isEdit) {
      const isManual = manualCashTabsRef.current[activeTabId];

      if (!isManual) {
        form.setFieldsValue({
          cashReceipt: totalAmount,
          cashBack: 0
        });
        setTabs(prev => prev.map(t => t.id === activeTabId ? { ...t, cashReceipt: totalAmount, cashBack: 0 } : t));
      } else {
        const currentReceipt = form.getFieldValue('cashReceipt');
        const receiptVal = (currentReceipt !== undefined && currentReceipt !== null) ? Number(currentReceipt) : 0;
        const newCashBack = Math.max(0, receiptVal - totalAmount);
        form.setFieldValue('cashBack', newCashBack);
        setTabs(prev => prev.map(t => t.id === activeTabId ? { ...t, cashBack: newCashBack } : t));
      }
    } else if (isEdit && loading === false) {
      const currentReceipt = form.getFieldValue('cashReceipt');
      const receiptVal = (currentReceipt !== undefined && currentReceipt !== null) ? Number(currentReceipt) : 0;
      form.setFieldValue('cashBack', Math.max(0, receiptVal - totalAmount));
    }
  }, [totalAmount, isEdit, loading, activeTabId]);

  const handleSave = async (options: { shouldPrint?: boolean; saveMode?: PrintAction } = {}) => {
    if (isSavingRef.current) return;
    const saveMode: PrintAction =
      options.saveMode ??
      (options.shouldPrint === true
        ? 'save_and_print'
        : options.shouldPrint === false
        ? 'save_only'
        : resolvedPrintRule.action);
    const shouldPrint = saveMode === 'save_and_print';
    const shouldPreview = saveMode === 'save_and_preview';
    if (isEdit && !isOnline) {
      message.error('Editing existing vouchers requires an internet connection.');
      return;
    }

    isSavingRef.current = true;
    try {
      const values = await form.validateFields();
      const validLines = saleLines.filter(l => l.itemId && l.qty > 0);

      if (validLines.length === 0) {
        message.error('Please add at least one item');
        return;
      }

      for (const line of validLines) {
        const item = items.find(i => i.id === line.itemId);
        if (item?.requireImei && (!line.imei || !line.imei.trim())) {
          message.error(`Item "${item.title}" requires an IMEI / Serial number.`);
          return;
        }
      }

      for (const p of splitPayments) {
        if ((Number(p.amount) || 0) > 0) {
          if (!p.accountId) {
            message.error('Please select a settlement account or transfer party for every non-zero payment line.');
            return;
          }
          if (p.accountId === values.account) {
            message.error('Direct party transfer cannot target the same customer as the sale invoice.');
            return;
          }
        }
      }

      const receiptDraft = buildReceiptData();
      setLoading(true);
      const request = {
        ...values,
        date: values.date.format('YYYY-MM-DD'),
        cashReceipt: values.cashReceipt || 0,
        cashBack: values.cashBack || 0,
        payments: splitPayments.map((p, idx) => ({
          seq: idx + 1,
          accountId: p.accountId,
          amount: p.amount,
          reference: p.reference,
          checkNum: p.checkNum,
          checkDate: p.checkDate
        })),
        lines: validLines.map((l, idx) => {
          const item = items.find(i => i.id === l.itemId);
          return {
            seq: idx + 1,
            itemId: l.itemId,
            unit: item?.itemType === 'Service' ? null : (l.unit || null),
            qty: l.qty,
            rate: l.rate,
            discount: l.discount,
            carriage: l.carriage || 0,
            secUnit: l.secUnit || null,
            secQty: l.secQty || 0,
            secRate: l.secRate || 0,
            imei: l.imei || null,
            imei2: l.imei2 || null,
            ptaStatus: l.ptaStatus || null,
            warrantyMonths: l.warrantyMonths || null,
            batteryHealth: l.batteryHealth || null,
            conditionNote: l.conditionNote || null
          };
        })
      };

      if (isEdit) {
        await saleService.update(voucherNo!, request);
        await syncAttachments(voucherNo!, true);
        message.success('Sale updated successfully');
        if (shouldPrint && receiptDraft) {
          receiptDraft.voucherNo = `SL-${voucherNo}`;
          receiptDraft.isDuplicate = true;
          await printSaleReceiptDirect(receiptDraft);
        } else if (shouldPreview && receiptDraft) {
          receiptDraft.voucherNo = `SL-${voucherNo}`;
          receiptDraft.isDuplicate = true;
          setActiveReceiptData(receiptDraft);
          setReceiptModalVisible(true);
        }
      } else {
        const newVno = await saleService.create(request, { offlineFallback: true });
        const isOfflineResult = newVno.includes('-') && newVno.length <= 10;

        if (isOfflineResult) {
          message.warning({
            content: `Sale saved offline as ${newVno}. Review & sync when you reconnect.`,
            duration: 8,
          });
        } else {
          await syncAttachments(newVno, false);
          message.success(`Sale created successfully. Voucher: SL-${newVno}`);
        }

        // In offline mode, never direct-print by default — always save and preview
        if (isOfflineResult && (shouldPrint || shouldPreview) && receiptDraft) {
          receiptDraft.voucherNo = `SL-${newVno}`;
          receiptDraft.isOffline = true;
          setActiveReceiptData(receiptDraft);
          setReceiptModalVisible(true);
        } else if (shouldPrint && receiptDraft) {
          receiptDraft.voucherNo = `SL-${newVno}`;
          await printSaleReceiptDirect(receiptDraft);
        } else if (shouldPreview && receiptDraft) {
          receiptDraft.voucherNo = `SL-${newVno}`;
          setActiveReceiptData(receiptDraft);
          setReceiptModalVisible(true);
        }

        resetAttachments();
        handleCloseActiveTabAfterSave();
      }
    } catch (error) {
      console.error(error);
      if (error instanceof Error && error.message.includes('internet')) {
        message.error(error.message);
      } else {
        message.error('Failed to save sale');
      }
    } finally {
      isSavingRef.current = false;
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    setLoading(true);
    try {
      await saleService.delete(voucherNo!);
      message.success('Sale deleted successfully');
      navigate('/daily-entries/sale');
    } catch {
      message.error('Failed to delete sale');
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      title: 'Seq',
      dataIndex: 'seq',
      key: 'seq',
      width: 50,
      render: (_val: any, _record: any, index: number) => index + 1,
    },
    {
      title: 'Item Description',
      dataIndex: 'itemId',
      key: 'itemId',
      render: (text: string, record: any, rowIdx: number) => (
        <ItemSelectCell
          rowIdx={rowIdx}
          record={record}
          value={text}
          items={items}
          getCellRef={getCellRef}
          handleCellKeyDown={handleCellKeyDown}
          updateLine={updateLine}
          focusCell={focusCell}
        />
      )
    },
    ...(hasMobileShopFeature ? [
      {
        title: 'IMEI / Serial',
        dataIndex: 'imei',
        key: 'imei',
        width: 160,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="Scan/Type IMEI"
            onChange={(e) => updateLine(record.key, 'imei', e.target.value)}
          />
        )
      },
      {
        title: 'IMEI 2',
        dataIndex: 'imei2',
        key: 'imei2',
        width: 130,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="IMEI 2"
            onChange={(e) => updateLine(record.key, 'imei2', e.target.value)}
          />
        )
      },
      {
        title: 'PTA Status',
        dataIndex: 'ptaStatus',
        key: 'ptaStatus',
        width: 130,
        render: (text: string, record: any) => (
          <Select
            value={text}
            placeholder="PTA"
            style={{ width: '100%' }}
            allowClear
            onChange={(val) => updateLine(record.key, 'ptaStatus', val)}
            options={[
              { value: 'Official PTA', label: 'Official PTA' },
              { value: 'Non-PTA', label: 'Non-PTA' },
              { value: 'CPID', label: 'CPID' },
              { value: 'Patched', label: 'Patched' },
              { value: 'JV', label: 'JV' },
            ]}
          />
        )
      },
      {
        title: 'Warr (Mo)',
        dataIndex: 'warrantyMonths',
        key: 'warrantyMonths',
        width: 95,
        render: (val: number, record: any) => (
          <InputNumber
            value={val}
            placeholder="Mo"
            min={0}
            max={60}
            controls={false}
            keyboard={false}
            style={{ width: '100%' }}
            onChange={(v) => updateLine(record.key, 'warrantyMonths', v)}
          />
        )
      },
      {
        title: 'Bat %',
        dataIndex: 'batteryHealth',
        key: 'batteryHealth',
        width: 80,
        render: (val: number, record: any) => (
          <InputNumber
            value={val}
            placeholder="%"
            min={0}
            max={100}
            controls={false}
            keyboard={false}
            style={{ width: '100%' }}
            onChange={(v) => updateLine(record.key, 'batteryHealth', v)}
          />
        )
      },
      {
        title: 'Condition / Note',
        dataIndex: 'conditionNote',
        key: 'conditionNote',
        width: 140,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="Condition/Note"
            onChange={(e) => updateLine(record.key, 'conditionNote', e.target.value)}
          />
        )
      }
    ] : []),
    {
      title: hasSecondaryQty ? 'Single Qty' : 'Qty',
      dataIndex: 'qty',
      key: 'qty',
      width: 145,
      render: (val: number, record: any, rowIdx: number) => {
        const item = items.find(i => String(i.id) === String(record.itemId));
        const selectableUnits = getSelectablePrimaryUnits(item, units as any);
        const factor = record.selectedUnitFactor || 1;
        const isDisplayQtySynced = record.displayQty !== undefined &&
          record.displayQty !== null &&
          Math.abs(toBasePrimaryQty(record.displayQty, factor) - (val || 0)) < 0.0001;

        const resolved = record.selectedUnitId
          ? {
              displayQty: isDisplayQtySynced
                ? record.displayQty
                : (factor > 1 ? Number(((val || 0) * factor).toFixed(4)) : (val || 0)),
              selectedUnitId: record.selectedUnitId,
              factor
            }
          : resolveDisplayQtyAndUnit(val || 0, item, units as any);

        return (
          <InputNumber
            ref={getCellRef(rowIdx, 'qty')}
            style={{ width: '100%' }}
            value={resolved.displayQty}
            min={0}
            controls={false}
            keyboard={false}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateLine(record.key, 'qty', v)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'qty', e)}
            addonAfter={
              selectableUnits.length > 1 ? (
                <Select
                  value={resolved.selectedUnitId}
                  onChange={(unitId) => updateLine(record.key, 'selectedUnitId', unitId)}
                  style={{ width: 62 }}
                  popupMatchSelectWidth={false}
                >
                  {selectableUnits.map(u => (
                    <Select.Option key={u.unitId} value={u.unitId}>
                      {u.label}
                    </Select.Option>
                  ))}
                </Select>
              ) : undefined
            }
          />
        );
      }
    },
    {
      title: hasSecondaryQty ? 'Single Rate' : 'Rate',
      dataIndex: 'rate',
      key: 'rate',
      width: 165,
      render: (val: number, record: any, rowIdx: number) => {
        const minPrice = Number(items.find(i => String(i.id) === String(record.itemId))?.minSalePrice ?? 0);
        const atMinPrice = !!record.itemId && minPrice > 0 && Number(val || 0) <= minPrice;
        return (
        <Space.Compact style={{ width: '100%' }}>
          <InputNumber
            status={atMinPrice ? 'warning' : undefined}
            ref={getCellRef(rowIdx, 'rate')}
            style={{ width: '100%' }}
            value={val}
            min={0}
            controls={false}
            keyboard={false}
            precision={4}
            step={0.01}
            formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={value => value?.replace(/[^0-9.]/g, '') as any}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateLine(record.key, 'rate', v)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'rate', e)}
            tabIndex={-1}
          />
          <Tooltip title="View last sale price & history">
            <Button
              icon={<HistoryOutlined style={{ color: record.itemId ? '#1677ff' : undefined }} />}
              disabled={!record.itemId}
              onClick={() => handleOpenPriceHistory(record.key, record.itemId)}
              tabIndex={-1}
            />
          </Tooltip>
        {atMinPrice && (
          <Tooltip title={`Price is at the minimum sale price (Rs. ${minPrice.toLocaleString()})`}>
            <Button icon={<WarningOutlined style={{ color: '#faad14' }} />} style={{ borderColor: '#faad14' }} tabIndex={-1} />
          </Tooltip>
        )}
        </Space.Compact>
      );
      }
    },
    ...(hasSecondaryQty ? [
      {
        title: 'Pack Qty',
        dataIndex: 'secQty',
        key: 'secQty',
        width: 90,
        render: (val: number, record: any, rowIdx: number) => (
          <InputNumber
            ref={getCellRef(rowIdx, 'secQty')}
            style={{ width: '100%' }}
            value={val}
            min={0}
            controls={false}
            keyboard={false}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateLine(record.key, 'secQty', v)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'secQty', e)}
          />
        )
      },
      {
        title: 'Pack Rate',
        dataIndex: 'secRate',
        key: 'secRate',
        width: 100,
        render: (val: number, record: any, rowIdx: number) => (
          <InputNumber
            ref={getCellRef(rowIdx, 'secRate')}
            style={{ width: '100%' }}
            value={val}
            min={0}
            controls={false}
            keyboard={false}
            precision={4}
            step={0.01}
            formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={value => value?.replace(/[^0-9.]/g, '') as any}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateLine(record.key, 'secRate', v)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'secRate', e)}
            tabIndex={-1}
          />
        )
      }
    ] : []),
    {
      title: 'Disc',
      dataIndex: 'discount',
      key: 'discount',
      width: 90,
      render: (val: number, record: any, rowIdx: number) => (
        <InputNumber
          ref={getCellRef(rowIdx, 'discount')}
          style={{ width: '100%' }}
          value={val}
          min={0}
          controls={false}
          keyboard={false}
          onFocus={selectInputOnFocus}
          onChange={(v) => updateLine(record.key, 'discount', v)}
          onKeyDown={(e) => handleCellKeyDown(rowIdx, 'discount', e)}
          tabIndex={-1}
        />
      )
    },
    ...(enableCarriage ? [
      {
        title: 'Carriage',
        dataIndex: 'carriage',
        key: 'carriage',
        width: 90,
        render: (val: number, record: any) => (
          <InputNumber
            style={{ width: '100%' }}
            value={val}
            min={0}
            precision={2}
            step={1}
            formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={value => value?.replace(/[^0-9.]/g, '') as any}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateLine(record.key, 'carriage', v)}
            tabIndex={-1}
          />
        )
      }
    ] : []),
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 120,
      align: 'right' as const,
      render: (val: number, record: any, rowIdx: number) => (
        <InputNumber
          ref={getCellRef(rowIdx, 'amount')}
          className={`grid-input-amount grid-input-row-${rowIdx}`}
          style={{ width: '100%', fontWeight: 'bold' }}
          value={val}
          min={0}
          controls={false}
          keyboard={false}
          precision={2}
          step={1}
          formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          parser={value => value?.replace(/[^0-9.]/g, '') as any}
          onFocus={selectInputOnFocus}
          onChange={(v) => updateLine(record.key, 'amount', v)}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey) {
              e.preventDefault();
              if (rowIdx < saleLines.length - 1) {
                focusCell(rowIdx + 1, 'itemId');
              } else if (record.itemId) {
                handleAddRow();
                if (pendingFocusRef) {
                  pendingFocusRef.current = { rowIdx: rowIdx + 1, colKey: 'itemId' };
                }
              } else {
                const cashReceiptInput = document.querySelector('.payment-record-amount input') as HTMLInputElement;
                if (cashReceiptInput) {
                  cashReceiptInput.focus();
                  cashReceiptInput.select();
                }
              }
              return;
            }
            handleCellKeyDown(rowIdx, 'amount', e);
          }}
        />
      )
    },
    {
      title: '',
      key: 'actions',
      width: 60,
      render: (_: any, record: any) => (
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          onClick={() => handleRemoveRow(record.key, record.seq)}
          disabled={saleLines.length === 1}
          tabIndex={-1}
        />
      )
    }
  ];

  return (
    <Card className="shadow-sm border-gray-100 rounded-xl">
      <style>{`
        .pos-tab-container {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 16px;
          padding-bottom: 6px;
          overflow-x: auto;
          flex-shrink: 0;
          border-bottom: 1px solid #f1f5f9;
        }
        .pos-tab-item {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 0 12px;
          height: 36px;
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 700;
          font-size: 13px;
          color: #475569;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
          user-select: none;
          white-space: nowrap;
        }
        .pos-tab-item:hover {
          border-color: #94a3b8;
          background: #f8fafc;
          color: #0f172a;
        }
        .pos-tab-item.active {
          background: #0ea5e9;
          border-color: #0ea5e9;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(14, 165, 233, 0.15);
        }
        .pos-tab-item.active:hover {
          background: #0284c7;
          border-color: #0284c7;
          color: #ffffff;
        }
        .pos-tab-close-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          font-size: 8px;
          color: inherit;
          opacity: 0.6;
          transition: all 0.2s;
          margin-left: 6px;
        }
        .pos-tab-close-btn:hover {
          background: rgba(15, 23, 42, 0.1);
          opacity: 1;
        }
        .pos-tab-item.active .pos-tab-close-btn:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        .pos-tab-add-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 36px;
          padding: 0 12px;
          background: #f0f9ff;
          border: 1px dashed #0ea5e9 !important;
          color: #0ea5e9;
          border-radius: 6px;
          font-weight: 700;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .pos-tab-add-btn:hover {
          background: #e0f2fe;
        }
      `}</style>

      {!isEdit && (
        <div className="pos-tab-container">
          {tabs.map(tab => {
            const isActive = tab.id === activeTabId;
            const amount = tab.saleLines.reduce((sum, l) => sum + (l.amount || 0), 0);
            const qtyCount = tab.saleLines.filter(l => l.itemId).reduce((sum, l) => sum + (l.qty || 0), 0);
            const customerObj = customers.find(c => c.account === tab.account);
            const customerTitle = customerObj?.title || 'Walk-in Customer';

            return (
              <div
                key={tab.id}
                className={`pos-tab-item ${isActive ? 'active' : ''}`}
                onClick={() => handleSwitchTab(tab.id)}
              >
                <FileTextOutlined style={{ fontSize: 13 }} />
                <span>
                  <strong style={{ fontWeight: 700 }}>{customerTitle}</strong>
                  <span style={{ fontSize: 11, opacity: isActive ? 0.9 : 0.65, marginLeft: 6, fontWeight: 500 }}>
                    ({qtyCount} {qtyCount === 1 ? 'item' : 'items'} • Rs. {amount.toLocaleString(undefined, { minimumFractionDigits: 2 })})
                  </span>
                </span>

                {tabs.length > 1 && (
                  <span
                    className="pos-tab-close-btn"
                    onClick={(e) => handleCloseTab(tab.id, e)}
                  >
                    ✕
                  </span>
                )}
              </div>
            );
          })}

          <button className="pos-tab-add-btn" onClick={handleAddTab}>
            <PlusOutlined /> New Sale Tab
          </button>
        </div>
      )}

      {cacheMissError && (
        <Alert
          type="warning"
          message="Offline Data Not Available"
          description={cacheMissError}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <div className="flex justify-between items-center mb-6">
        <Space align="center">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/daily-entries/sale')} type="text" />
          <RocketOutlined style={{ fontSize: 24, color: '#0ea5e9' }} />
          <div>
            <Title level={4} style={{ margin: 0 }}>
              {isEdit ? `Edit Sale: SL-${voucherNo}` : 'Sale Invoice'}
            </Title>
            <Text type="secondary">
              {isEdit ? 'Modify recorded sale transaction' : 'Direct Retail Billing & Quick Checkout'}
            </Text>
          </div>
          {isOnline ? (
            <Tag icon={<WifiOutlined />} color="success">Online</Tag>
          ) : (
            <Tag icon={<DisconnectOutlined />} color="warning">Offline Mode</Tag>
          )}
        </Space>
        <Space>
          {isEdit && (
            <Popconfirm title="Delete this sale?" onConfirm={handleDelete}>
              <Button danger icon={<DeleteOutlined />}>Delete</Button>
            </Popconfirm>
          )}
          {isEdit && (
            <Button
              icon={<PrinterOutlined />}
              onClick={() => {
                const receiptData = buildReceiptData(`SL-${voucherNo}`, true);
                if (receiptData) {
                  setActiveReceiptData(receiptData);
                  setReceiptModalVisible(true);
                } else {
                  message.error('No items found to generate receipt');
                }
              }}
            >
              Print Receipt
            </Button>
          )}
          {isEdit && (
            <Button
              icon={<CopyOutlined />}
              onClick={() => {
                const values = form.getFieldsValue();
                navigate('/daily-entries/sale/new', {
                  state: {
                    copyFrom: {
                      account: values.account,
                      narration: values.narration,
                      description: values.description,
                      cashReceipt: values.cashReceipt,
                      cashBack: values.cashBack,
                      lines: saleLines
                    }
                  }
                });
              }}
            >
              Copy as New
            </Button>
          )}
          <Dropdown.Button
            type="primary"
            icon={<DownOutlined />}
            data-action="save"
            className="pos-save-btn form-save-btn"
            onClick={() => handleSave({ saveMode: resolvedPrintRule.action })}
            loading={loading}
            menu={{
              items: [
                ...(resolvedPrintRule.action !== 'save_and_print'
                  ? [{
                      key: 'save-and-print',
                      icon: <PrinterOutlined />,
                      label: isEdit ? 'Update & Print (Alt+P)' : 'Save & Print (Alt+P)',
                      onClick: () => handleSave({ saveMode: 'save_and_print' })
                    }]
                  : []),
                ...(resolvedPrintRule.action !== 'save_and_preview'
                  ? [{
                      key: 'save-and-preview',
                      icon: <EyeOutlined />,
                      label: isEdit ? 'Update & Preview' : 'Save & Preview',
                      onClick: () => handleSave({ saveMode: 'save_and_preview' })
                    }]
                  : []),
                ...(resolvedPrintRule.action !== 'save_only'
                  ? [{
                      key: 'save-only',
                      icon: <SaveOutlined />,
                      label: 'Save Only (Alt+S / F5)',
                      onClick: () => handleSave({ saveMode: 'save_only' })
                    }]
                  : []),
                {
                  key: 'preview-receipt',
                  icon: <EyeOutlined />,
                  label: 'Preview Receipt (Before Save)',
                  onClick: handleOpenPreview
                }
              ]
            }}
            style={{
              height: 38,
              boxShadow: '0 2px 4px rgba(14, 165, 233, 0.2)'
            }}
          >
            {resolvedPrintRule.action === 'save_and_print' ? (
              <>
                <PrinterOutlined style={{ marginRight: 6 }} />
                {isEdit ? 'Update & Print (Alt+P)' : 'Save & Print (Alt+P)'}
              </>
            ) : resolvedPrintRule.action === 'save_and_preview' ? (
              <>
                <EyeOutlined style={{ marginRight: 6 }} />
                {isEdit ? 'Update & Preview' : 'Save & Preview'}
              </>
            ) : (
              <>
                <SaveOutlined style={{ marginRight: 6 }} />
                {isEdit ? 'Update Only (Alt+S)' : 'Save Only (Alt+S)'}
              </>
            )}
          </Dropdown.Button>
        </Space>
      </div>

      <Form
        form={form}
        layout="vertical"
        onValuesChange={handleFormValuesChange}
        initialValues={{
          cashReceipt: 0,
          cashBack: 0,
          date: dayjs()
        }}
      >
        <Row gutter={16}>
          <Col xs={24} sm={8} lg={4}>
            <Form.Item label="Voucher #">
              <Input value={isEdit ? `SL-${voucherNo}` : ''} readOnly style={{ backgroundColor: '#f5f5f5' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} lg={4}>
            <Form.Item label="Date" name="date" rules={[{ required: true }]}>
              <DatePicker
                ref={datePickerRef}
                style={{ width: '100%' }}
                format="DD-MMM-YYYY"
                disabledDate={isDateLocked}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    focusCustomerSelect();
                  }
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8} lg={6}>
            <div
              onKeyDownCapture={(e) => {
                if (e.key === 'Enter') {
                  const isDropdownOpen = !!e.currentTarget.querySelector('.ant-select-open');
                  if (!isDropdownOpen && form.getFieldValue('account')) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeOpenSelectDropdowns();
                    focusBarcodeInput();
                  }
                }
              }}
            >
              <Form.Item label="Customer" name="account" rules={[{ required: true }]}>
                <Select
                  ref={customerSelectRef}
                  showSearch
                  placeholder="Walk-in Customer"
                  optionFilterProp="children"
                  className="pos-customer-select"
                  prefix={<UserOutlined />}
                  onChange={handleCustomerChange}
                  onSelect={(val) => {
                    handleCustomerChange(val);
                    closeOpenSelectDropdowns();
                    setTimeout(() => {
                      focusBarcodeInput();
                    }, 40);
                  }}
                  onBlur={() => {
                    closeOpenSelectDropdowns();
                  }}
                  filterOption={(input, option) =>
                    (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
                  }
                  options={customers.map(c => ({ value: c.account, label: `${c.title} (${c.accountType || (c.account.startsWith(COA_ROOT_IDS.LIABILITIES) ? 'Vendor' : 'Customer')})` }))}
                />
              </Form.Item>
            </div>
          </Col>
          <Col xs={24} sm={12} lg={5}>
            <Form.Item label="Narration" name="narration">
              <Select
                ref={narrationSelectRef}
                showSearch
                placeholder="Select Narration"
                optionFilterProp="children"
                allowClear
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    focusCell(0, 'itemId');
                  }
                }}
                filterOption={(input, option) =>
                  (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
                }
                options={narrations.map(n => ({ value: n.code, label: `${n.title}` }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} lg={5}>
            <Form.Item label="Description" name="description">
              <Input placeholder="Additional Notes" />
            </Form.Item>
          </Col>
        </Row>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Space>
            <Text strong style={{ fontSize: 16 }}>Items Details</Text>
          </Space>
          <Button type="dashed" onClick={handleAddRow} icon={<PlusOutlined />}>
            Add Line (Alt+R)
          </Button>
        </div>

        <BarcodeFastScanBar
          items={items}
          onScanItem={handleBarcodeScanned}
          onEmptyEnter={() => {
            const emptyIdx = saleLines.findIndex(l => !l.itemId);
            const targetRow = emptyIdx >= 0 ? emptyIdx : Math.max(0, saleLines.length - 1);
            focusCell(targetRow, 'itemId');
          }}
        />

        <Table
          dataSource={saleLines}
          columns={columns}
          pagination={false}
          rowKey="key"
          size="small"
          bordered
        />
        <KeyboardShortcutsBar shortcuts={[{ key: 'F1', label: 'New Tab' }, { key: 'F2', label: 'Customer' }, { key: 'F3', label: 'Barcode' }, { key: 'Alt+P / F12', label: 'Save & Print' }, { key: 'Alt+S / F5', label: 'Save Only' }, { key: 'Ins', label: 'Add Row' }, { key: 'Enter', label: 'Next Field' }, { key: '↑↓←→', label: 'Navigate' }, { key: 'Esc', label: 'Cancel Edit' }]} />

        {/* Inline Multi-Account & Partial Payment Settlement */}
        <InlineMultiPaymentSection
          type="sale"
          netAmount={totalAmount}
          partyName={customers.find(c => c.account === form.getFieldValue('account'))?.title}
          invoicePartyAccountId={form.getFieldValue('account')}
          payments={splitPayments}
          isEdit={isEdit}
          resetKey={isEdit ? `edit-${voucherNo}-${resetCounter}` : `tab-${activeTabId}-${resetCounter}`}
          onSave={handleSave}
          onChange={(updatedPayments, totalPaid, remBalance) => {
            setSplitPayments(updatedPayments);
            manualCashTabsRef.current[activeTabId] = true;
            const newCashBack = remBalance < 0 ? Math.abs(remBalance) : 0;
            form.setFieldsValue({
              cashReceipt: totalPaid,
              cashBack: newCashBack
            });
            if (!isEdit && activeTabId) {
              setTabs(prev => prev.map(t => t.id === activeTabId ? {
                ...t,
                splitPayments: updatedPayments,
                cashReceipt: totalPaid,
                cashBack: newCashBack
              } : t));
            }
          }}
        />

        <div style={{ marginTop: 16, padding: '12px 16px', backgroundColor: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
          {/* Hidden Form Items to preserve form submission values */}
          <Form.Item name="cashReceipt" hidden><InputNumber /></Form.Item>
          <Form.Item name="cashBack" hidden><InputNumber /></Form.Item>

          <Row gutter={24} align="middle">
            <Col xs={12}>
              <div style={{ textAlign: 'left' }}>
                <Text type="secondary">Total Lines:</Text>
                <Title level={4} style={{ margin: 0 }}>
                  {saleLines.filter(l => l.itemId).length} items
                </Title>
              </div>
            </Col>
            <Col xs={12}>
              <div style={{ textAlign: 'right' }}>
                <Text type="secondary">Net Total Bill</Text>
                <Title level={2} style={{ margin: 0, color: '#0ea5e9' }}>
                  Rs. {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </Title>
                {balance !== 0 && (
                  <Text type="danger" style={{ fontSize: 13, fontWeight: 'bold' }}>
                    {balance > 0
                      ? `Pending Balance: Rs. ${balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                      : `Overpaid: Rs. ${Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                  </Text>
                )}
              </div>
            </Col>
          </Row>
        </div>
        <VoucherAttachmentsDropper
          value={attachments}
          onChange={setAttachments}
          onRemoveSaved={handleRemoveSaved}
          maxFiles={2}
          disabled={loading}
          loading={attachmentsLoading}
        />
      </Form>

      <CustomerPriceHistoryModal
        visible={historyModalVisible}
        onClose={() => setHistoryModalVisible(false)}
        accountId={form.getFieldValue('account')}
        customerName={
          customers.find(c => c.account === form.getFieldValue('account'))?.title
        }
        itemId={historyTargetItemId}
        itemTitle={items.find(i => String(i.id) === String(historyTargetItemId))?.title}
        hasSecondaryQty={hasSecondaryQty}
        onApplyRate={handleApplyHistoricalRate}
      />

      <SaleReceiptModal
        visible={receiptModalVisible}
        receiptData={activeReceiptData}
        onClose={() => setReceiptModalVisible(false)}
        afterClose={focusCustomerSelect}
      />
    </Card>
  );
};
