import useFormShortcuts from '../../hooks/useFormShortcuts';
import KeyboardShortcutsBar from '../../components/common/KeyboardShortcutsBar';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Row, Col, Card, Typography, Form, DatePicker, Select, Input, Button,
  Table, Space, message, InputNumber, Popconfirm, Tag, Tooltip, Badge
} from 'antd';
import {
  PlusOutlined, SaveOutlined, DeleteOutlined, ArrowLeftOutlined,
  ShoppingCartOutlined, UserOutlined, FileTextOutlined, CopyOutlined, TagsOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { purchaseService } from '../../services/purchaseService';
import { inventoryService, type Item } from '../../services/inventoryService';
import { chartOfAccountService, type ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { narrationService, type NarrationDto } from '../../services/narrationService';
import { useAppStore } from '../../stores/useAppStore';
import { usePeriodLockStore } from '../../stores/usePeriodLockStore';
import { useSettingsStore, INVENTORY_ENABLE_SECONDARY_QTY_KEY, MOBILE_SHOP_ENABLE_KEY, PURCHASE_ALLOW_SALE_PRICE_UPDATE_KEY } from '../../stores/useSettingsStore';
import { round } from '../../utils/numberUtils';
import { getSelectablePrimaryUnits, toBasePrimaryQty, resolveDisplayQtyAndUnit } from '../../utils/unitConversion';
import { BarcodeFastScanBar } from '../../components/common/BarcodeFastScanBar';
import { useGridKeyboard, selectInputOnFocus } from '../../hooks/useGridKeyboard';
import { getItemSelectProps, type SelectableItemLike } from '../../utils/itemSelectOptions';
import { InlineMultiPaymentSection, type PaymentEntry } from '../../components/InlineMultiPaymentSection';
import { PurchaseSalePriceModal } from '../../components/purchases/PurchaseSalePriceModal';
import { VoucherAttachmentsDropper } from '../../components/common/VoucherAttachmentsDropper';
import { useVoucherAttachments } from '../../hooks/useVoucherAttachments';

const { Title, Text } = Typography;


interface ItemSelectCellProps {
  rowIdx: number;
  record: any;
  value: string;
  items: SelectableItemLike[];
  getCellRef: (rowIdx: number, colKey: string) => React.RefObject<any>;
  handleCellKeyDown: (rowIdx: number, colKey: string, e: React.KeyboardEvent) => void;
  updateRow: (key: number, field: string, val: any) => void;
  focusCell: (rowIdx: number, colKey: string) => void;
}

const ItemSelectCell: React.FC<ItemSelectCellProps> = ({
  rowIdx,
  record,
  value,
  items,
  getCellRef,
  handleCellKeyDown,
  updateRow,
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
        updateRow(record.key, 'itemId', val);
        queueMicrotask(() => focusCell(rowIdx, 'qty'));
      }}
      onChange={(val) => {
        updateRow(record.key, 'itemId', val);
        setOpen(false);
      }}
      onBlur={() => {
        setOpen(false);
      }}
      {...getItemSelectProps(items)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (open) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);

          if (record.itemId) {
            focusCell(rowIdx, 'qty');
          } else {
            const cashPaidInput = document.querySelector('.payment-record-amount input') as HTMLInputElement;
            if (cashPaidInput) {
              cashPaidInput.focus();
              cashPaidInput.select();
            }
          }
          return;
        }

        if (e.key === 'Tab') {
          setOpen(false);
          if (!record.itemId && !e.shiftKey) {
            e.preventDefault();
            const cashPaidInput = document.querySelector('.payment-record-amount input') as HTMLInputElement;
            if (cashPaidInput) {
              cashPaidInput.focus();
              cashPaidInput.select();
            }
          }
          return;
        }

        handleCellKeyDown(rowIdx, 'itemId', e);
      }}
    />
  );
};

export const NormalPurchaseForm: React.FC = () => {
  const { licenses, currentTenantIdentifier } = useAppStore();
  const currentOrg = licenses.find(l => l.tenantIdentifier === currentTenantIdentifier);
  const { getSetting, fetchSettings } = useSettingsStore();
  const settingSecQty = getSetting(INVENTORY_ENABLE_SECONDARY_QTY_KEY, '');
  const hasSecondaryQty = settingSecQty !== '' ? settingSecQty === 'true' : (currentOrg?.hasSecondaryQty ?? false);
  const settingMobile = getSetting(MOBILE_SHOP_ENABLE_KEY, '');
  const hasMobileShopFeature = settingMobile !== '' ? settingMobile === 'true' : (currentOrg?.hasMobileShopFeature ?? false);
  const allowSalePriceUpdate = getSetting(PURCHASE_ALLOW_SALE_PRICE_UPDATE_KEY, 'false') === 'true';

  const { voucherNo } = useParams<{ voucherNo: string }>();
  const navigate = useNavigate();
  const isDateLocked = usePeriodLockStore((s) => s.isDateLocked);
  const location = useLocation();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const isSavingRef = useRef(false);
  const [items, setItems] = useState<Item[]>([]);
  const [vendors, setVendors] = useState<ChartOfAccountHeadDto[]>([]);
  const [narrations, setNarrations] = useState<NarrationDto[]>([]);
  const [purchaseLines, setPurchaseLines] = useState<any[]>([]);

  // Multi-Payment / Split Tender state
  const [splitPayments, setSplitPayments] = useState<PaymentEntry[]>([]);
  const [resetCounter, setResetCounter] = useState(0);
  const [priceModalRowKey, setPriceModalRowKey] = useState<any>(null);

  const isEdit = !!voucherNo && voucherNo !== 'new' && voucherNo !== '[object Object]';
  const {
    attachments,
    setAttachments,
    attachmentsLoading,
    handleRemoveSaved,
    syncAttachments,
    resetAttachments,
  } = useVoucherAttachments('Purchases', voucherNo, isEdit);

  // Keyboard navigation refs
  const pendingFocusRef = useRef<{ rowIdx: number; colKey: string } | null>(null);
  const datePickerRef = useRef<any>(null);
  const vendorSelectRef = useRef<any>(null);
  const narrationSelectRef = useRef<any>(null);

  const handleAddRow = useCallback(() => {
    setPurchaseLines(prev => {
      const maxSeq = prev.reduce((max, row) => Math.max(max, row.seq || 0), 0);
      return [
        ...prev,
        {
          key: Date.now(),
          seq: maxSeq + 1,
          itemId: undefined,
          unit: undefined,
          qty: 1,
          rate: 0,
          addLess: 0,
          imei: '',
          imei2: '',
          ptaStatus: undefined,
          batteryHealth: undefined,
          conditionNote: '',
          amount: 0,
          secQty: 0,
          secRate: 0
        }
      ];
    });
  }, []);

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
    'addLess'
  ];

  const { getCellRef, handleCellKeyDown, focusCell } = useGridKeyboard({
    rowCount: purchaseLines.length,
    enterCols,
    arrowCols,
    firstColKey: 'itemId',
    onAddRow: handleAddRow,
    pendingFocusRef,
    isRowValid: (idx) => !!purchaseLines[idx]?.itemId,
    onSave: () => handleSave(),
  });

  
  const focusVendorSelect = () => {
    const doFocus = () => {
      if (vendorSelectRef.current) {
        try {
          vendorSelectRef.current.focus();
        } catch {}
      }
      const vendorInput = document.querySelector<HTMLInputElement>(
        '.purchase-vendor-select .ant-select-selection-search-input, .purchase-vendor-select input, [name="account"] input'
      );
      if (vendorInput) {
        vendorInput.focus();
        vendorInput.select?.();
      }
    };

    doFocus();
    requestAnimationFrame(doFocus);
    setTimeout(doFocus, 50);
    setTimeout(doFocus, 150);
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
    focusVendorSelect();
  }, []);

  const handleNew = useCallback(() => {
    if (isEdit) {
      setSplitPayments([]);
      setResetCounter(c => c + 1);
      navigate('/daily-entries/purchase/new');
      return;
    }
    form.resetFields();
    form.setFieldsValue({ date: dayjs(), cashPaid: 0, cashBack: 0 });
    setSplitPayments([]);
    resetAttachments();
    setResetCounter(c => c + 1);
    setPurchaseLines([{
      key: Date.now(),
      seq: 1,
      itemId: undefined,
      unit: undefined,
      qty: 1,
      rate: 0,
      addLess: 0,
      amount: 0,
      secQty: 0,
      secRate: 0
    }]);
    setTimeout(() => datePickerRef.current?.focus(), 50);
  }, [form, isEdit, navigate]);

  useEffect(() => {
    const fetchLookups = async () => {
      try {
        fetchSettings();
        const [itemsRes, vendorsRes, narrsRes] = await Promise.all([
          inventoryService.getItemsLookup(undefined, true),
          chartOfAccountService.getDetailAccounts(),
          narrationService.getActiveNarrationsLookup()
        ]);
        setItems(itemsRes);
        setVendors(vendorsRes);
        setNarrations(narrsRes);
      } catch {
        message.error('Failed to load lookups');
      }
    };
    fetchLookups();
  }, [fetchSettings]);

  useEffect(() => {
    if (isEdit) {
      const loadPurchase = async () => {
        try {
          setLoading(true);
          const [details, payments] = await Promise.all([
            purchaseService.getDetail(voucherNo!),
            purchaseService.getPayments(voucherNo!).catch(() => [])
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
          if (details && details.length > 0) {
            const first = details[0];
            form.setFieldsValue({
              date: dayjs(first.date),
              account: first.accountId,
              narration: first.narrationId,
              description: first.description,
              cashPaid: (first as any).cashPaid ?? 0,
              cashBack: (first as any).cashBack ?? 0,
              sellerCnic: (first as any).sellerCnic || '',
              sellerContact: (first as any).sellerContact || ''
            });
            setPurchaseLines(details.map((d, i) => ({
              key: i,
              seq: d.seq,
              isSaved: true,
              itemId: d.itemId,
              unit: d.unit,
              qty: d.qty,
              rate: d.rate,
              addLess: d.addLess,
              imei: (d as any).imei || '',
              imei2: (d as any).imei2 || '',
              ptaStatus: (d as any).ptaStatus || undefined,
              batteryHealth: (d as any).batteryHealth || undefined,
              conditionNote: (d as any).conditionNote || '',
              amount: d.amount,
              secQty: d.secQty,
              secRate: d.secRate,
              secUnit: d.secUnit
            })));
          }
        } catch {
          message.error('Failed to load purchase details');
          navigate('/daily-entries/purchase');
        } finally {
          setLoading(false);
        }
      };
      loadPurchase();
    } else {
      const copyFrom = (location.state as any)?.copyFrom;
      if (copyFrom) {
        form.setFieldsValue({
          date: dayjs(),
          account: copyFrom.account,
          narration: copyFrom.narration,
          description: copyFrom.description,
          cashPaid: copyFrom.cashPaid,
          cashBack: copyFrom.cashBack,
          sellerCnic: copyFrom.sellerCnic || '',
          sellerContact: copyFrom.sellerContact || ''
        });
        const initialLines = (copyFrom.lines || []).map((l: any, idx: number) => ({
          ...l,
          key: Date.now() + idx,
          seq: idx + 1,
          isSaved: false,
          imei: l.imei || '',
          imei2: l.imei2 || '',
          ptaStatus: l.ptaStatus || undefined,
          batteryHealth: l.batteryHealth || undefined,
          conditionNote: l.conditionNote || '',
          secQty: l.secQty || 0,
          secRate: l.secRate || 0,
          secUnit: l.secUnit || null
        }));
        setSplitPayments([]);
        setResetCounter(c => c + 1);
        setPurchaseLines(initialLines.length > 0 ? initialLines : [{
          key: Date.now(),
          seq: 1,
          itemId: undefined,
          unit: undefined,
          qty: 1,
          rate: 0,
          addLess: 0,
          amount: 0,
          secQty: 0,
          secRate: 0
        }]);
      } else {
        form.resetFields();
        form.setFieldsValue({ date: dayjs(), cashPaid: 0, cashBack: 0 });
        setSplitPayments([]);
        setResetCounter(c => c + 1);
        setPurchaseLines([{
          key: Date.now(),
          seq: 1,
          itemId: undefined,
          unit: undefined,
          qty: 1,
          rate: 0,
          addLess: 0,
          amount: 0,
          secQty: 0,
          secRate: 0
        }]);
      }
    }
  }, [isEdit, voucherNo, form, navigate, location.state]);

  const removeRow = async (record: any) => {
    if (isEdit && record.isSaved && record.seq) {
      try {
        await purchaseService.deleteLine(voucherNo!, record.seq);
        message.success('Row deleted from database');
      } catch {
        message.error('Failed to delete row from database');
        return;
      }
    }
    setPurchaseLines(prev => {
      const remaining = prev.filter(row => row.key !== record.key);
      return remaining.map((line, idx) => ({ ...line, seq: idx + 1 }));
    });
  };

  const updateRow = (key: any, field: string, value: any) => {
    setPurchaseLines(prev => prev.map(row => {
      if (row.key === key) {
        const updated = { ...row, [field]: value };
        const cleanVal = typeof value === 'string' ? value.replace(/,/g, '') : value;
        const numVal = (cleanVal !== null && cleanVal !== undefined && cleanVal !== '' && !isNaN(Number(cleanVal))) ? Number(cleanVal) : 0;
        const currentItem = items.find(i => String(i.id) === String(field === 'itemId' ? value : row.itemId));

        if (field === 'itemId') {
          if (currentItem) {
            const hasSec = !!(currentItem.secondaryUnit && currentItem.secondaryUnit.trim());
            const isSec = hasSec && !!(currentItem.defaultUnit && currentItem.defaultUnit.trim().toLowerCase() === currentItem.secondaryUnit?.trim().toLowerCase());
            const baseRate = currentItem.lastPurchaseRate ?? ((isSec && (currentItem.secCostRate || 0) > 0) ? (currentItem.secCostRate || 0) : (currentItem.costRate || 0));
            const pSize = Number(currentItem.qtyInPack || (currentItem as any)?.QtyInPack || (currentItem as any)?.qty_in_pack || 0);
            const baseSecRate = currentItem.lastPurchaseSecRate ?? (currentItem.secCostRate || ((currentItem.costRate || 0) * (pSize > 0 ? pSize : 1)));

            updated.unit = currentItem.defaultUnit || currentItem.primaryUnit || '';
            updated.rate = baseRate;
            updated.secUnit = currentItem.secondaryUnit || '';
            updated.secRate = baseSecRate;
            updated.salePrice = currentItem.priRate ?? 0;
            updated.secSalePrice = currentItem.secRate ?? 0;
            updated.minSalePrice = currentItem.minSalePrice ?? null;
            updated.customerCategoryPrices = undefined;
            updated.selectedUnitId = undefined;
            updated.selectedUnitFactor = 1;
            updated.displayQty = row.qty || 1;
          }
        }

        if (field === 'selectedUnitId') {
          const selectable = getSelectablePrimaryUnits(currentItem);
          const selectedOpt = selectable.find(u => u.unitId === value);
          const factor = selectedOpt?.factor || 1;
          const currentDisplayQty = row.displayQty !== undefined
            ? row.displayQty
            : resolveDisplayQtyAndUnit(row.qty || 0, currentItem).displayQty;
          updated.selectedUnitId = value;
          updated.selectedUnitFactor = factor;
          updated.displayQty = currentDisplayQty;
          updated.qty = toBasePrimaryQty(currentDisplayQty, factor);
        }

        if (field === 'qty') {
          const resolved = row.selectedUnitId
            ? { factor: row.selectedUnitFactor || 1, selectedUnitId: row.selectedUnitId }
            : resolveDisplayQtyAndUnit(row.qty || 0, currentItem);
          updated.selectedUnitId = resolved.selectedUnitId;
          updated.selectedUnitFactor = resolved.factor;
          updated.displayQty = numVal;
          updated.qty = toBasePrimaryQty(numVal, resolved.factor);
        }

        const qty = Number(updated.qty) || 0;
        const rate = Number(updated.rate) || 0;
        const secQty = Number(updated.secQty) || 0;
        const secRate = Number(updated.secRate) || 0;
        const addLess = Number(updated.addLess) || 0;
        updated.amount = round((qty * rate) + addLess + (secQty * secRate), 2);

        return updated;
      }
      return row;
    }));
  };

  const handleBarcodeScanned = (
    scannedItem: Item,
    scanQty: number = 1,
    customRate?: number,
    customAmount?: number,
    _isVariableWeight?: boolean
  ) => {
    setPurchaseLines(prev => {
      const existingIndex = prev.findIndex(l => String(l.itemId) === String(scannedItem.id));
      const effectiveRate = customRate !== undefined
        ? customRate
        : (scannedItem.lastPurchaseRate ?? (scannedItem.costRate !== undefined && scannedItem.costRate !== null ? scannedItem.costRate : 0));

      if (existingIndex >= 0) {
        const updatedLines = [...prev];
        const existingLine = updatedLines[existingIndex];
        const newQty = (existingLine.qty || 0) + scanQty;
        const pSize = Number(scannedItem.qtyInPack || (scannedItem as any).QtyInPack || (scannedItem as any).qty_in_pack || 0);
        const rate = effectiveRate;
        const secRate = scannedItem.secRate || (rate * (pSize > 0 ? pSize : 1));
        const amount = customAmount !== undefined
          ? round((existingLine.amount || 0) + customAmount, 2)
          : round((newQty * rate) + ((existingLine.secQty || 0) * (existingLine.secRate || secRate)) + (existingLine.addLess || 0), 2);

        const factor = existingLine.selectedUnitFactor || 1;
        const newDisplayQty = Number((newQty * factor).toFixed(4));

        updatedLines[existingIndex] = {
          ...existingLine,
          qty: newQty,
          displayQty: newDisplayQty,
          selectedUnitId: existingLine.selectedUnitId || scannedItem.primaryUnit,
          selectedUnitFactor: factor,
          rate,
          secRate: existingLine.secRate || secRate,
          amount
        };
        return updatedLines;
      }

      const emptyRowIndex = prev.findIndex(l => !l.itemId);
      const pSize = Number(scannedItem.qtyInPack || (scannedItem as any).QtyInPack || (scannedItem as any).qty_in_pack || 0);
      const rate = effectiveRate;
      const secRate = scannedItem.secRate || (rate * (pSize > 0 ? pSize : 1));
      const amount = customAmount !== undefined ? customAmount : round(scanQty * rate, 2);
      const resolvedUnit = resolveDisplayQtyAndUnit(scanQty, scannedItem);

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
          salePrice: scannedItem.priRate ?? 0,
          secSalePrice: scannedItem.secRate ?? 0,
          minSalePrice: scannedItem.minSalePrice ?? null,
          secQty: 0,
          qty: scanQty,
          addLess: 0,
          amount
        };

        if (emptyRowIndex === updatedLines.length - 1) {
          const maxSeq = updatedLines.reduce((max, row) => Math.max(max, row.seq || 0), 0);
          updatedLines.push({
            key: Date.now() + 1,
            seq: maxSeq + 1,
            itemId: undefined,
            unit: undefined,
            qty: 1,
            rate: 0,
            addLess: 0,
            amount: 0,
            secQty: 0,
            secRate: 0
          });
        }
        return updatedLines;
      } else {
        const maxSeq = prev.reduce((max, row) => Math.max(max, row.seq || 0), 0);
        return [
          ...prev,
          {
            key: Date.now(),
            seq: maxSeq + 1,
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
            addLess: 0,
            amount,
          },
          {
            key: Date.now() + 1,
            seq: maxSeq + 2,
            itemId: undefined,
            unit: undefined,
            qty: 1,
            rate: 0,
            addLess: 0,
            amount: 0,
            secQty: 0,
            secRate: 0
          }
        ];
      }
    });
  };

  const handleDelete = async () => {
    try {
      setLoading(true);
      await purchaseService.delete(voucherNo!);
      message.success('Purchase deleted successfully');
      navigate('/daily-entries/purchase');
    } catch {
      message.error('Failed to delete purchase');
    } finally {
      setLoading(false);
    }
  };

  const totalAmount = purchaseLines.reduce((sum, l) => sum + (l.amount || 0), 0);
  const cashPaid = Form.useWatch('cashPaid', form) || 0;
  const cashBack = Form.useWatch('cashBack', form) || 0;
  const balance = totalAmount - cashPaid + cashBack;

  const handleSave = async () => {
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    try {
      const values = await form.validateFields();
      const validLines = purchaseLines.filter(l => l.itemId && l.qty > 0);

      if (validLines.length === 0) {
        message.error('Please add at least one valid item');
        return;
      }

      for (const line of validLines) {
        const item = items.find(i => String(i.id) === String(line.itemId));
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
            message.error('Direct party transfer cannot target the same supplier as the purchase bill.');
            return;
          }
        }
      }

      setLoading(true);
      const request = {
        ...values,
        date: values.date.format('YYYY-MM-DD'),
        cashPaid: values.cashPaid || 0,
        cashBack: values.cashBack || 0,
        sellerCnic: values.sellerCnic || null,
        sellerContact: values.sellerContact || null,
        payments: splitPayments.map((p, idx) => ({
          seq: idx + 1,
          accountId: p.accountId,
          amount: p.amount,
          reference: p.reference,
          checkNum: p.checkNum,
          checkDate: p.checkDate
        })),
        lines: validLines.map((l, idx) => ({
          seq: idx + 1,
          itemId: l.itemId,
          unit: l.unit || null,
          qty: l.qty,
          rate: l.rate,
          addLess: l.addLess || 0,
          imei: l.imei || null,
          imei2: l.imei2 || null,
          ptaStatus: l.ptaStatus || null,
          batteryHealth: l.batteryHealth || null,
          conditionNote: l.conditionNote || null,
          secUnit: l.secUnit || null,
          secQty: l.secQty || 0,
          secRate: l.secRate || 0,
          ...(allowSalePriceUpdate ? {
            salePrice: l.salePrice ?? null,
            secSalePrice: l.secSalePrice ?? null,
            minSalePrice: l.minSalePrice ?? null,
            customerCategoryPrices: l.customerCategoryPrices
          } : {})
        }))
      };

      if (isEdit) {
        await purchaseService.update(voucherNo!, request);
        await syncAttachments(voucherNo!, true);
        message.success('Purchase updated successfully');
      } else {
        const res = await purchaseService.create(request);
        const newVNo = (typeof res === 'object' && res !== null) ? ((res as any).body || (res as any).voucherNo || String(res)) : String(res);
        await syncAttachments(newVNo, false);
        message.success('Purchase created successfully: ' + newVNo);
        handleNew();
      }
      inventoryService.getItemsLookup(undefined, true).then(setItems).catch(() => {});
    } catch {
      message.error('Failed to save purchase');
    } finally {
      isSavingRef.current = false;
      setLoading(false);
    }
  };

  // Form shortcut keys
  useFormShortcuts({
    onNew: handleNew,
    onFocusSearch: () => vendorSelectRef.current?.focus(),
    onSave: handleSave,
    onAddRow: () => {
      pendingFocusRef.current = { rowIdx: purchaseLines.length, colKey: 'itemId' };
      handleAddRow();
    },
  });

  const handleDatePickerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTimeout(() => vendorSelectRef.current?.focus(), 50);
    }
  };

  const handleVendorKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      focusBarcodeInput();
    }
  };

  const handleNarrationKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTimeout(() => focusCell(0, 'itemId'), 50);
    }
  };

  const columns = [
    {
      title: 'Seq',
      dataIndex: 'seq',
      width: 60,
      render: (_val: any, _record: any, index: number) => index + 1,
    },
    {
      title: 'Item Description',
      dataIndex: 'itemId',
      render: (text: string, record: any, rowIdx: number) => (
        <ItemSelectCell
          rowIdx={rowIdx}
          record={record}
          value={text}
          items={items}
          getCellRef={getCellRef}
          handleCellKeyDown={handleCellKeyDown}
          updateRow={updateRow}
          focusCell={focusCell}
        />
      )
    },
    ...(hasMobileShopFeature ? [
      {
        title: 'IMEI / Serial',
        dataIndex: 'imei',
        width: 160,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="Scan/Type IMEI"
            onChange={(e) => updateRow(record.key, 'imei', e.target.value)}
          />
        )
      },
      {
        title: 'IMEI 2',
        dataIndex: 'imei2',
        width: 130,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="IMEI 2"
            onChange={(e) => updateRow(record.key, 'imei2', e.target.value)}
          />
        )
      },
      {
        title: 'PTA Status',
        dataIndex: 'ptaStatus',
        width: 130,
        render: (text: string, record: any) => (
          <Select
            value={text}
            placeholder="PTA"
            style={{ width: '100%' }}
            allowClear
            onChange={(val) => updateRow(record.key, 'ptaStatus', val)}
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
        title: 'Bat %',
        dataIndex: 'batteryHealth',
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
            onChange={(v) => updateRow(record.key, 'batteryHealth', v)}
          />
        )
      },
      {
        title: 'Condition / Note',
        dataIndex: 'conditionNote',
        width: 140,
        render: (text: string, record: any) => (
          <Input
            value={text}
            placeholder="Condition/Note"
            onChange={(e) => updateRow(record.key, 'conditionNote', e.target.value)}
          />
        )
      }
    ] : []),
    {
      title: hasSecondaryQty ? 'Single Qty' : 'Qty',
      dataIndex: 'qty',
      width: 145,
      render: (text: number, record: any, rowIdx: number) => {
        const item = items.find(i => String(i.id) === String(record.itemId));
        const selectableUnits = getSelectablePrimaryUnits(item);
        const factor = record.selectedUnitFactor || 1;
        const isDisplayQtySynced = record.displayQty !== undefined &&
          record.displayQty !== null &&
          Math.abs(toBasePrimaryQty(record.displayQty, factor) - (text || 0)) < 0.0001;

        const resolved = record.selectedUnitId
          ? {
              displayQty: isDisplayQtySynced
                ? record.displayQty
                : (factor > 1 ? Number(((text || 0) * factor).toFixed(4)) : (text || 0)),
              selectedUnitId: record.selectedUnitId,
              factor
            }
          : resolveDisplayQtyAndUnit(text || 0, item);

        return (
          <InputNumber
            ref={getCellRef(rowIdx, 'qty')}
            value={resolved.displayQty}
            style={{ width: '100%' }}
            onFocus={selectInputOnFocus}
            onChange={(val) => updateRow(record.key, 'qty', val)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'qty', e)}
            min={0}
            controls={false}
            keyboard={false}
            addonAfter={
              selectableUnits.length > 1 ? (
                <Select
                  value={resolved.selectedUnitId}
                  onChange={(unitId) => updateRow(record.key, 'selectedUnitId', unitId)}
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
      width: 120,
      render: (text: number, record: any, rowIdx: number) => (
        <InputNumber
          ref={getCellRef(rowIdx, 'rate')}
          tabIndex={-1}
          value={text}
          style={{ width: '100%' }}
          onFocus={selectInputOnFocus}
          onChange={(val) => updateRow(record.key, 'rate', val)}
          onKeyDown={(e) => handleCellKeyDown(rowIdx, 'rate', e)}
          min={0}
          controls={false}
          keyboard={false}
          precision={4}
          step={0.01}
          formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          parser={value => value?.replace(/\$\s?|(,*)/g, '') as any}
        />
      )
    },
    ...(hasSecondaryQty ? [
      {
        title: 'Pack Qty',
        dataIndex: 'secQty',
        width: 100,
        render: (text: number, record: any, rowIdx: number) => (
          <InputNumber
            ref={getCellRef(rowIdx, 'secQty')}
            value={text}
            style={{ width: '100%' }}
            onFocus={selectInputOnFocus}
            onChange={(val) => updateRow(record.key, 'secQty', val)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'secQty', e)}
            controls={false}
            keyboard={false}
            min={0}
          />
        )
      },
      {
        title: 'Pack Rate',
        dataIndex: 'secRate',
        width: 120,
        render: (text: number, record: any, rowIdx: number) => (
          <InputNumber
            ref={getCellRef(rowIdx, 'secRate')}
            value={text}
            style={{ width: '100%' }}
            onFocus={selectInputOnFocus}
            tabIndex={-1}
            onChange={(val) => updateRow(record.key, 'secRate', val)}
            onKeyDown={(e) => handleCellKeyDown(rowIdx, 'secRate', e)}
            min={0}
            controls={false}
            keyboard={false}
            precision={4}
            step={0.01}
            formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={value => value?.replace(/\$\s?|(,*)/g, '') as any}
          />
        )
      }
    ] : []),
    {
      title: 'Add/Less',
      dataIndex: 'addLess',
      width: 100,
      render: (text: number, record: any, rowIdx: number) => (
        <InputNumber
          ref={getCellRef(rowIdx, 'addLess')}
          value={text}
          style={{ width: '100%' }}
          onFocus={selectInputOnFocus}
          tabIndex={-1}
          controls={false}
          keyboard={false}
          onChange={(val) => updateRow(record.key, 'addLess', val)}
          onKeyDown={(e) => handleCellKeyDown(rowIdx, 'addLess', e)}
        />
      )
    },
    ...(allowSalePriceUpdate ? [{
      title: 'Sale Price',
      dataIndex: 'salePrice',
      width: 120,
      render: (val: number | undefined, record: any) => {
        const item = items.find(i => String(i.id) === String(record.itemId));
        const displayVal = val ?? item?.priRate;
        return (
          <InputNumber
            value={displayVal}
            disabled={!record.itemId}
            tabIndex={-1}
            style={{ width: '100%' }}
            onFocus={selectInputOnFocus}
            onChange={(v) => updateRow(record.key, 'salePrice', v != null ? Number(v) : 0)}
            min={0}
            controls={false}
            keyboard={false}
            precision={4}
            step={0.01}
            formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={v => v?.replace(/\$\s?|(,*)/g, '') as any}
          />
        );
      }
    }] : []),
    {
      title: 'Amount',
      dataIndex: 'amount',
      width: 150,
      align: 'right' as const,
      render: (text: number) => <Text strong>{text.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
    },
    {
      title: '',
      width: allowSalePriceUpdate ? 90 : 60,
      render: (_: any, record: any) => (
        <Space size={2}>
          {allowSalePriceUpdate && (
            <Tooltip title="Edit Sale Prices & Category Rates">
              <Badge dot={!!record.customerCategoryPrices} offset={[-4, 4]}>
                <Button
                  type="text"
                  icon={<TagsOutlined />}
                  disabled={!record.itemId}
                  onClick={() => setPriceModalRowKey(record.key)}
                />
              </Badge>
            </Tooltip>
          )}
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            onClick={() => removeRow(record)}
            disabled={purchaseLines.length === 1}
          />
        </Space>
      )
    }
  ];

  return (
    <div tabIndex={-1} style={{ outline: 'none' }}>
      <Card className="shadow-sm border-gray-100 rounded-xl">
        <div className="flex justify-between items-center mb-6">
          <Space align="center">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/daily-entries/purchase')} type="text" />
            <ShoppingCartOutlined style={{ fontSize: 24, color: '#16a34a' }} />
            <div>
              <Title level={4} style={{ margin: 0 }}>
                {isEdit ? `Edit Purchase: PU-${voucherNo}` : 'New Purchase'}
              </Title>
              <Text type="secondary">{isEdit ? 'Modify existing purchase record' : 'Record a new inventory purchase'}</Text>
            </div>
          </Space>
          <Space>
            <Button
              icon={<PlusOutlined />}
              onClick={handleNew}
            >
              New (F1)
            </Button>
            {isEdit && (
              <Popconfirm title="Delete this purchase?" onConfirm={handleDelete}>
                <Button danger icon={<DeleteOutlined />}>Delete</Button>
              </Popconfirm>
            )}
            {isEdit && (
              <Button
                icon={<CopyOutlined />}
                onClick={() => {
                  const values = form.getFieldsValue();
                  navigate('/daily-entries/purchase/new', {
                    state: {
                      copyFrom: {
                        account: values.account,
                        narration: values.narration,
                        description: values.description,
                        cashPaid: values.cashPaid,
                        cashBack: values.cashBack,
                        sellerCnic: values.sellerCnic,
                        sellerContact: values.sellerContact,
                        lines: purchaseLines
                      }
                    }
                  });
                }}
              >
                Copy as New
              </Button>
            )}
            <Button 
              type="primary" 
              icon={<SaveOutlined />} 
              data-action="save" className="purchase-save-btn form-save-btn" onClick={handleSave} 
              loading={loading}
              style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
            >
              Save Purchase (F5)
            </Button>
          </Space>
        </div>

        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col xs={24} sm={8} lg={4}>
              <Form.Item label="Voucher #">
                <Input value={isEdit ? `PU-${voucherNo}` : ''} readOnly style={{ backgroundColor: '#f5f5f5' }} />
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
            <Col xs={24} sm={8} lg={8}>
              <Form.Item label="Vendor / Supplier" name="account" rules={[{ required: true }]}>
                <Select
                  ref={vendorSelectRef}
                  className="purchase-vendor-select"
                  showSearch
                  placeholder="Select Vendor"
                  prefix={<UserOutlined />}
                  optionFilterProp="children"
                  onSelect={() => {
                    setTimeout(() => {
                      focusBarcodeInput();
                    }, 40);
                  }}
                  onKeyDown={handleVendorKeyDown}
                >
                  {vendors.map(v => (
                    <Select.Option key={v.account} value={v.account}>{v.title}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col xs={24} sm={24} lg={8}>
              <Form.Item label="Narration" name="narration">
                <Select
                  ref={narrationSelectRef}
                  showSearch
                  placeholder="Select narration"
                  prefix={<FileTextOutlined />}
                  allowClear
                  onKeyDown={handleNarrationKeyDown}
                >
                  {narrations.map(n => (
                    <Select.Option key={n.code} value={n.code}>{n.title}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} lg={hasMobileShopFeature ? 12 : 24}>
              <Form.Item label="Description" name="description">
                <Input placeholder="Additional purchase details..." />
              </Form.Item>
            </Col>
            {hasMobileShopFeature && (
              <>
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item label="Seller CNIC" name="sellerCnic">
                    <Input placeholder="e.g. 35202-xxxxxxx-x" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item label="Seller Contact / Phone" name="sellerContact">
                    <Input placeholder="e.g. 0300-1234567" />
                  </Form.Item>
                </Col>
              </>
            )}
          </Row>

          <div className="flex justify-between items-center mb-4 mt-2">
            <Title level={5} style={{ margin: 0 }}>Purchase Items</Title>
            <Button type="dashed" icon={<PlusOutlined />} onClick={handleAddRow}>Add Row (Ins)</Button>
          </div>

          <BarcodeFastScanBar
            items={items}
            onScanItem={handleBarcodeScanned}
            onEmptyEnter={() => {
              const emptyIdx = purchaseLines.findIndex(l => !l.itemId);
              const targetRow = emptyIdx >= 0 ? emptyIdx : Math.max(0, purchaseLines.length - 1);
              focusCell(targetRow, 'itemId');
            }}
          />

          <Table
            dataSource={purchaseLines}
            columns={columns}
            pagination={false}
            size="small"
            bordered
            className="mb-4"
            summary={pageData => {
              let totalQty = 0;
              let totalAmount = 0;
              pageData.forEach(({ qty, amount }) => {
                totalQty += qty || 0;
                totalAmount += amount || 0;
              });
              return (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0} colSpan={2} align="right"><b>Totals</b></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><b>{totalQty}</b></Table.Summary.Cell>
                    <Table.Summary.Cell index={2} colSpan={hasSecondaryQty ? 4 : 2} align="right"><b>Net Total</b></Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      <Text strong style={{ color: '#16a34a' }}>Rs. {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4}></Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              );
            }}
          />
        <KeyboardShortcutsBar shortcuts={[{ key: 'F1', label: 'New' }, { key: 'F2', label: 'Vendor' }, { key: 'F3', label: 'Barcode' }, { key: 'F5', label: 'Save' }, { key: 'Ins', label: 'Add Row' }, { key: 'Enter', label: 'Next Field' }, { key: '↑↓←→', label: 'Navigate' }, { key: 'Esc', label: 'Cancel Edit' }]} />

        {/* Inline Multi-Account & Partial Payment Settlement */}
        <InlineMultiPaymentSection
          type="purchase"
          netAmount={totalAmount}
          partyName={vendors.find(v => v.account === form.getFieldValue('account'))?.title}
          invoicePartyAccountId={form.getFieldValue('account')}
          payments={splitPayments}
          isEdit={isEdit}
          resetKey={isEdit ? `edit-${voucherNo}-${resetCounter}` : `new-${resetCounter}`}
          onSave={() => handleSave()}
          onChange={(updatedPayments, totalPaid, remBalance) => {
            setSplitPayments(updatedPayments);
            form.setFieldsValue({
              cashPaid: totalPaid,
              cashBack: remBalance < 0 ? Math.abs(remBalance) : 0
            });
          }}
        />

          <div className="mt-4 pt-4 border-t border-gray-100">
            {/* Hidden Form Items to preserve form submission values */}
            <Form.Item name="cashPaid" hidden><InputNumber /></Form.Item>
            <Form.Item name="cashBack" hidden><InputNumber /></Form.Item>

            <Row gutter={24} align="middle">
              <Col xs={24} sm={12}>
                <Text type="secondary">Total Lines:</Text>
                <div className="text-xl font-bold text-gray-800">
                  {purchaseLines.filter(l => l.itemId).length} items
                </div>
              </Col>
              <Col xs={24} sm={12}>
                <div className="text-right pb-6">
                  <Text type="secondary" className="uppercase text-xs tracking-widest block mb-1">Net Balance</Text>
                  <div className="flex items-center justify-end gap-3">
                    <Tag color={balance > 0 ? 'red' : balance < 0 ? 'green' : 'blue'} className="px-3 py-0.5 rounded-full border-none font-bold uppercase text-[10px]">
                      {balance > 0 ? 'Payable' : balance < 0 ? 'Change' : 'Settled'}
                    </Tag>
                    <div className={`text-4xl font-bold tracking-tight ${balance > 0 ? 'text-red-500' : 'text-green-600'}`}>
                      <span className="text-xl mr-1 font-medium opacity-50">Rs.</span>
                      {Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                  </div>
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
      </Card>

      {(() => {
        const modalRow = purchaseLines.find(r => r.key === priceModalRowKey);
        const modalItem = modalRow ? items.find(i => String(i.id) === String(modalRow.itemId)) : undefined;
        return (
          <PurchaseSalePriceModal
            open={priceModalRowKey !== null && !!modalItem}
            item={modalItem}
            initialSalePrice={modalRow?.salePrice}
            initialSecSalePrice={modalRow?.secSalePrice}
            initialMinSalePrice={modalRow?.minSalePrice}
            initialCategoryPrices={modalRow?.customerCategoryPrices}
            showSecondaryRate={hasSecondaryQty}
            onCancel={() => setPriceModalRowKey(null)}
            onApply={(vals) => {
              setPurchaseLines(prev =>
                prev.map(r =>
                  r.key === priceModalRowKey
                    ? {
                        ...r,
                        salePrice: vals.salePrice,
                        secSalePrice: vals.secSalePrice,
                        minSalePrice: vals.minSalePrice,
                        customerCategoryPrices: vals.customerCategoryPrices,
                      }
                    : r
                )
              );
              setPriceModalRowKey(null);
            }}
          />
        );
      })()}
    </div>
  );
};
