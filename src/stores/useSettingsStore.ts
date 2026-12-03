import { create } from 'zustand';
import { settingService, type SettingItem } from '../services/settingService';

// Ensure any stale legacy persisted settings from previous multi-tenant runs are cleaned up
try {
  localStorage.removeItem('retail_app_settings');
} catch {
  // Ignore in SSR/restricted environments
}

interface SettingsState {
  settings: Record<string, string>;
  items: SettingItem[];
  loading: boolean;
  initialized: boolean;
  fetchSettings: (category?: string) => Promise<void>;
  resetSettings: () => void;
  getSetting: (key: string, fallback?: string) => string;
  updateSetting: (key: string, value: string, description?: string, category?: string) => Promise<void>;
}

export const BILL_THANK_YOU_KEY = 'Bill.ThankYouMessage';
export const BILL_THANK_YOU_DEFAULT = 'Thank you for shopping with us!';
export const BILL_DEFAULT_FORMAT_KEY = 'Bill.DefaultFormat';
export { BILL_PRINT_RULE_GLOBAL_KEY, getCategoryPrintRuleKey } from '../utils/printRuleUtils';

// QR Payment setting keys (per-tenant, stored in Settings table)
export const BILL_QR_ENABLED_KEY    = 'Bill.QrPayment.Enabled';
export const BILL_QR_ACCOUNT_TITLE  = 'Bill.QrPayment.AccountTitle';
export const BILL_QR_ACCOUNT_NUMBER = 'Bill.QrPayment.AccountNumber';
export const BILL_QR_BANK_NAME      = 'Bill.QrPayment.BankName';
export const BILL_QR_INCLUDE_AMOUNT = 'Bill.QrPayment.IncludeAmount';

// Inventory setting keys
export const INVENTORY_ENABLE_SECONDARY_QTY_KEY = 'Inventory.EnableSecondaryQty';

// Restaurant & KOT setting keys
export const RESTAURANT_ENABLE_KOT_KEY = 'Restaurant.EnableKot';
export const RESTAURANT_ENABLE_DINE_IN_KEY = 'Restaurant.EnableDineIn';
export const RESTAURANT_ENABLE_KDS_KEY = 'Restaurant.EnableKds';
export const RESTAURANT_ENABLE_VOICE_CALLOUT_KEY = 'Restaurant.EnableVoiceCallout';
export const RESTAURANT_VOICE_CALLOUT_SPEED_KEY = 'Restaurant.VoiceCalloutSpeed';
export const RESTAURANT_VOICE_CALLOUT_ACCENT_KEY = 'Restaurant.VoiceCalloutAccent';

// Supply setting keys
export const SUPPLY_ENABLE_KEY = 'Supply.EnableSupply';

// Mobile Shop setting keys
export const MOBILE_SHOP_ENABLE_KEY = 'MobileShop.EnableMobileShop';

// Manufacturing setting keys
export const MANUFACTURING_ENABLE_KEY = 'Manufacturing.EnableManufacturing';

// Orders & Job Order setting keys
export const ORDERS_ENABLE_KEY = 'Orders.EnableOrders';
export const JOB_ORDERS_ENABLE_KEY = 'Orders.EnableJobOrders';
export const JOB_ORDER_LABEL_KEY = 'Orders.JobOrderLabel';
export const JOB_ORDER_LABEL_DEFAULT = 'Job Order';
export const JOB_ORDER_STAGES_KEY = 'Orders.JobOrderStages';
export const DEFAULT_JOB_ORDER_STAGES = [
  'Order Confirmed',
  'Procurement / PO Raised',
  'Goods Received',
  'In Processing / QA',
  'Ready for Delivery',
  'Delivered',
];

// Transaction setting keys
export const TRANSACTION_ENABLE_CARRIAGE_KEY = 'Transaction.EnableCarriage';
export const PURCHASE_ALLOW_SALE_PRICE_UPDATE_KEY = 'Purchase.AllowSalePriceUpdate';
export const SALE_DEFAULT_ACCOUNT_KEY = 'Sale.DefaultAccountId';

// Barcode Fast Scan setting keys
export const BARCODE_FAST_SCAN_ENABLED_KEY   = 'Barcode.FastScanEnabled';
export const BARCODE_FAST_SCAN_INCREMENT_KEY = 'Barcode.FastScanIncrementQty';
export const BARCODE_FAST_SCAN_SOUND_KEY     = 'Barcode.FastScanSound';
export const BARCODE_FAST_SCAN_AUTOFOCUS_KEY = 'Barcode.FastScanAutoFocus';

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: {
    [BILL_THANK_YOU_KEY]: BILL_THANK_YOU_DEFAULT,
  },
  items: [],
  loading: false,
  initialized: false,

  resetSettings: () => {
    set({
      settings: {
        [BILL_THANK_YOU_KEY]: BILL_THANK_YOU_DEFAULT,
      },
      items: [],
      loading: false,
      initialized: false,
    });
  },

  fetchSettings: async (category?: string) => {
    set({ loading: true });
    try {
      const list = await settingService.getSettings(category);
      // When fetching all settings (no category filter), start with a clean map to prevent cross-tenant state bleed
      const map: Record<string, string> = category ? { ...get().settings } : {};
      
      list.forEach(item => {
        if (item.key && item.value !== undefined && item.value !== null) {
          map[item.key] = item.value;
        }
      });

      // Ensure default if missing
      if (!map[BILL_THANK_YOU_KEY]) {
        map[BILL_THANK_YOU_KEY] = BILL_THANK_YOU_DEFAULT;
      }

      set({ settings: map, items: list, loading: false, initialized: true });
    } catch (error) {
      console.error('Failed to load settings from server', error);
      set({ loading: false });
    }
  },

  getSetting: (key: string, fallback: string = ''): string => {
    const val = get().settings[key];
    if (val !== undefined && val !== null && val !== '') {
      return val;
    }
    if (key === BILL_THANK_YOU_KEY) {
      return BILL_THANK_YOU_DEFAULT;
    }
    return fallback;
  },

  updateSetting: async (key: string, value: string, description?: string, category?: string) => {
    // Optimistic update
    set((state) => ({
      settings: {
        ...state.settings,
        [key]: value,
      },
    }));

    try {
      const saved = await settingService.saveSetting({ key, value, description, category });
      // Update in items array
      set((state) => {
        const index = state.items.findIndex(i => i.key === key);
        const nextItems = [...state.items];
        if (index >= 0) {
          nextItems[index] = saved;
        } else {
          nextItems.push(saved);
        }
        return {
          items: nextItems,
          settings: {
            ...state.settings,
            [key]: saved.value ?? value,
          },
        };
      });
    } catch (error) {
      console.error(`Failed to save setting ${key}`, error);
      throw error;
    }
  },
}));
