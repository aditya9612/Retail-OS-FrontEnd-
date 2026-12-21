/**
 * Common reusable currency formatting utilities for RetailOS.
 * Preserves underlying numeric values for calculations, API requests, and exports;
 * formats amounts cleanly for UI tables, KPI cards, and dashboards.
 */

const toFiniteNumber = (value) => {
    if (value === null || value === undefined || value === '') return 0;
    const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : 0;
};

export const formatCompactDashboardValue = (value, isCurrency = true) => {
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
    const num = Number(value);
    if (num === 0) return isCurrency ? '₹0' : '0';
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    const prefix = isCurrency ? '₹' : '';
    if (abs >= 10000000) return `${sign}${prefix}${Number((abs / 10000000).toFixed(2))}Cr`;
    if (abs >= 100000) return `${sign}${prefix}${Number((abs / 100000).toFixed(2))}L`;
    if (abs >= 1000) return `${sign}${prefix}${Number((abs / 1000).toFixed(1))}K`;
    return `${sign}${prefix}${Math.round(abs).toLocaleString('en-IN')}`;
};

/**
 * Format currency in compact Indian notation matching the Dashboard:
 *   ₹1,18,000   -> ₹1.18L
 *   ₹15,500     -> ₹15.5K
 *   ₹950        -> ₹950
 *   ₹1,25,00,000 -> ₹1.25Cr
 * Invalid/null values render as '—', matching Dashboard behaviour.
 */
export const formatCompactCurrency = (value) => {
    if (value === null || value === undefined || value === '') return '—';
    const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
    if (!Number.isFinite(num)) return '—';
    if (num === 0) return '₹0';
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);

    if (abs >= 10000000) {
        const crStr = Number((abs / 10000000).toFixed(2)).toString();
        return `${sign}₹${crStr}Cr`;
    }
    if (abs >= 100000) {
        const lStr = Number((abs / 100000).toFixed(2)).toString();
        return `${sign}₹${lStr}L`;
    }
    if (abs >= 1000) {
        const kStr = Number((abs / 1000).toFixed(1)).toString();
        return `${sign}₹${kStr}K`;
    }

    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
};

/**
 * Compact formatting for plain (non-currency) counts, matching Dashboard
 * formatCompactValue: 1,500 -> 1.5K, 2,40,000 -> 2.4L, 1,20,00,000 -> 1.2Cr.
 */
export const formatCompactValue = (value, isCurrency = true) => {
    if (value === null || value === undefined || value === '') return '—';
    const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
    if (!Number.isFinite(num)) return '—';
    if (num === 0) return isCurrency ? '₹0' : '0';
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    const prefix = isCurrency ? '₹' : '';

    if (abs >= 10000000) {
        const crStr = Number((abs / 10000000).toFixed(2)).toString();
        return `${sign}${prefix}${crStr}Cr`;
    }
    if (abs >= 100000) {
        const lStr = Number((abs / 100000).toFixed(2)).toString();
        return `${sign}${prefix}${lStr}L`;
    }
    if (abs >= 1000) {
        const kStr = Number((abs / 1000).toFixed(1)).toString();
        return `${sign}${prefix}${kStr}K`;
    }

    return `${sign}${prefix}${Math.round(abs).toLocaleString('en-IN')}`;
};

/**
 * Format exact currency in standard Indian locale (e.g. ₹1,18,000.00)
 * for tooltips, exports, receipts, invoices, and validation messages.
 */
export const formatExactCurrency = (
    value,
    { minimumFractionDigits = 2, maximumFractionDigits = 2 } = {}
) => {
    const num = toFiniteNumber(value);
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    return `${sign}₹${abs.toLocaleString('en-IN', {
        minimumFractionDigits,
        maximumFractionDigits,
    })}`;
};

/**
 * Shared style props for fixed-width right-aligned amount table columns.
 */
export const COMPACT_AMOUNT_CELL_STYLE = {
    textAlign: 'right',
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums',
};
