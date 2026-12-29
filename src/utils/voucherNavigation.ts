/**
 * Resolves a formatted voucher number (e.g. "SL-101", "PU-25", "PV-12", "ADJ-5")
 * or a prefix + number pair into the corresponding RetailSuite web route.
 */
export function getVoucherRoute(rawVoucherNo?: string | null, fallbackPrefix?: string): string | null {
  if (!rawVoucherNo) return null;

  const trimmed = String(rawVoucherNo).trim();
  if (!trimmed || trimmed === '-') return null;

  let prefix = '';
  let cleanNo = trimmed;

  const dashIdx = trimmed.indexOf('-');
  if (dashIdx > 0) {
    prefix = trimmed.substring(0, dashIdx).toUpperCase();
    cleanNo = trimmed.substring(dashIdx + 1).trim();
  } else {
    const match = trimmed.match(/^([A-Za-z]+)(\d.*)$/);
    if (match) {
      prefix = match[1].toUpperCase();
      cleanNo = match[2].trim();
    } else if (fallbackPrefix) {
      prefix = fallbackPrefix.toUpperCase();
      cleanNo = trimmed;
    }
  }

  if (!cleanNo) return null;
  const encoded = encodeURIComponent(cleanNo);

  switch (prefix) {
    case 'PV':
    case 'CPV':
    case 'BPV':
      return `/daily-entries/payment-voucher/${encoded}`;
    case 'RV':
    case 'CRV':
    case 'BRV':
      return `/daily-entries/receipt-voucher/${encoded}`;
    case 'JV':
      return `/daily-entries/journal-voucher/${encoded}`;
    case 'SL':
    case 'SI':
      return `/daily-entries/sale/${encoded}`;
    case 'PU':
    case 'PI':
      return `/daily-entries/purchase/${encoded}`;
    case 'SR':
      return `/daily-entries/sale-return/${encoded}`;
    case 'PR':
      return `/daily-entries/purchase-return/${encoded}`;
    case 'SA':
    case 'ADJ':
      return `/daily-entries/stock-adjustment/${encoded}`;
    case 'SS':
    case 'SP':
      return `/daily-entries/sale-supply/${encoded}`;
    case 'MF':
      return `/daily-entries/manufacturing/${encoded}`;
    case 'SO':
      return `/orders/sale-orders/${encoded}`;
    case 'PO':
      return `/orders/purchase-orders/${encoded}`;
    case 'JO':
      return `/orders/job-orders/${encoded}`;
    default:
      return null;
  }
}
