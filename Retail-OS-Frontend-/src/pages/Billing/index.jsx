import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
    addCartItem,
    updateCartItem,
    removeCartItem,
    clearCart,
    getCart,
    applyDiscount,
    holdCart,
    getHeldCarts,
    getHeldCartById,
    recallHeldCart,
    cancelHeldCart,
    validateCartStock,
    scanCartItem,
    setCartCustomer,
    removeCartCustomer,
    searchCustomers,
    quickCreateCustomer,
    calculateTenderChange,
    previewBilling,
    getActiveStoreId,
    createPendingOrder,
    updatePendingOrder,
    getPendingOrderStatus,
    completePendingOrder,
    failPendingOrder,
} from '../../services/billingService';
import { createInvoice, downloadInvoicePdf, getInvoiceById, getInvoiceThermal, previewInvoicePdf } from '../../services/invoiceService';
import { getOrderById } from '../../services/orderService';
import { formatExactCurrency } from '../../utils/currencyFormat';
import { getEffectiveBranding, normalizeLogoUrl } from '../../services/documentSettingsService';
import { exportReport, getTopSellingProducts } from '../../services/reportService';
import { validateCreditNote, redeemCreditNote } from '../../services/creditNoteService';
import {
    createPayment,
    getPayments,
    getPaymentGateways,
    getQrPayload,
    getStorePaymentMethods,
    getStoreQrPreview,
    getUpiProviders,
    createUpiIntent,
    createUpiCollect,
    getUpiDeepLink,
    getUpiStatus,
    getLocalUpiStatus,
    getRealtimePaymentStatus,
    subscribePaymentStatusSse,
} from '../../services/paymentService';
import {
    getCustomerLoyalty,
    earnLoyalty,
    redeemLoyalty,
    sendCustomerWhatsapp
} from '../../services/customer';
import productService, { clearProductCache } from '../../services/product';
import { inventoryService, listInventory, clearInventoryCache } from '../../services/inventoryService';
import storeService from '../../services/storeService';
import { getAvailableStoresForTransfers } from '../../services/storeTransferService';
import { resolveProductImage, LOCAL_PRODUCT_IMAGES } from '../../utils/productImages';
import { useStore } from '../../context/StoreContext';
import {
    BsSearch,
    BsTrash,
    BsPlus,
    BsDash,
    BsUpcScan,
    BsCart3,
    BsCashCoin,
    BsQrCode,
    BsCreditCard2Front,
    BsPrinter,
    BsArrowCounterclockwise,
    BsCheckCircleFill,
    BsBoxSeam,
    BsPersonFill,
    BsReceiptCutoff,
    BsLightningChargeFill,
    BsShop,
    BsX,
    BsPercent,
    BsTagFill,
    BsPauseCircleFill,
    BsPlayCircleFill,
    BsClockHistory,
    BsCheckLg,
    BsTelephoneFill,
    BsCalculator,
    BsHash,
    BsDownload,
    BsExclamationTriangle,
} from 'react-icons/bs';
import '../../components/BillingGst/billingGst.css';

const MAX_QTY = 50; // Maximum quantity allowed per item in cart

// Dropdown sentinel for the "Select Category" placeholder option; the actual
// state value is null, this only lets the user re-select it from the list.
const SELECT_CATEGORY_VALUE = '__select_category__';

const PAYMENT_MODES = [
    { id: 'Cash', label: 'Cash', icon: <BsCashCoin size={15} /> },
    { id: 'UPI', label: 'UPI', icon: <BsQrCode size={15} /> },
    { id: 'Card', label: 'Card', icon: <BsCreditCard2Front size={15} /> },
];

export { resolveProductImage };

// ── Systematic Product Name Formatter ────────────────────────────────────
export const formatSystematicProductName = (name, fallbackId) => {
    if (!name || typeof name !== 'string') {
        return fallbackId ? `Product ${fallbackId}` : 'Unnamed Product';
    }
    const cleaned = name.trim().replace(/\s+/g, ' ');
    if (!cleaned) return fallbackId ? `Product ${fallbackId}` : 'Unnamed Product';

    // Title case with proper retail unit and acronym preservation
    return cleaned.split(' ').map(word => {
        if (/^(usb|led|pos|gst|ean|sku|hd|qc|rgb|mrp)$/i.test(word)) return word.toUpperCase();
        if (/^\d+(w|l|g|kg|ml|oz|cm|mm|m)$/i.test(word)) {
            const match = word.match(/^(\d+)([a-zA-Z]+)$/);
            if (match) {
                const unit = match[2].toLowerCase();
                const formattedUnit = (unit === 'w' || unit === 'l') ? unit.toUpperCase() : unit;
                return `${match[1]}${formattedUnit}`;
            }
        }
        if (/^parle-?g$/i.test(word)) return 'Parle-G';
        if (/^boat$/i.test(word)) return 'boAt';
        if (/^type-c$/i.test(word)) return 'Type-C';
        if (/^t-shirt$/i.test(word)) return 'T-Shirt';
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');
};

const isProductOutOfStock = (product) => {
    if (!product) return false;
    if (product.isActive === false) return true;
    if (product.isInStock === false && (product.stock <= 0)) return true;
    if (product.status === 'Out of Stock' || product.status === 'Inactive') return true;
    if (product.is_in_stock === false || product.in_stock === false) return true;
    return false;
};

// ── User-facing store wording (never expose internal store IDs in messages) ──
const formatStorePlace = (storeName) => (storeName ? `at ${storeName}` : 'in the selected store');

// Unwrap invoice API payloads that may be enveloped as { data: {...} } or { invoice: {...} }
const unwrapInvoicePayload = (res) => {
    if (!res || typeof res !== 'object') return res;
    const nested = res.data ?? res.invoice;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        return { ...res, ...nested };
    }
    return res;
};

const toReadableErrorText = (value, fallback = '') => {
    if (value == null) return fallback;
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
        const joined = value
            .map(item => toReadableErrorText(item, ''))
            .filter(Boolean)
            .join('; ');
        return joined || fallback;
    }
    if (typeof value === 'object') {
        const nested = value.message ?? value.msg ?? value.error ?? value.detail;
        if (nested !== undefined && nested !== value) {
            const text = toReadableErrorText(nested, '');
            if (text) return text;
        }
        return fallback;
    }
    return fallback;
};

const replaceStoreIdMentions = (message, storeName) => {
    const clean = toReadableErrorText(message, '');
    if (!clean) return '';
    const place = formatStorePlace(storeName);
    const plain = storeName || 'the selected store';
    return clean
        .replace(/\bin store with ID #?\d+/gi, place)
        .replace(/\bin store #\d+/gi, place)
        .replace(/\bin store ID #?\d+/gi, place)
        .replace(/\bin store \d+\b/gi, place)
        .replace(/\bstore with ID #?\d+/gi, plain)
        .replace(/\bstore #\d+/gi, plain)
        .replace(/\bstore ID #?\d+/gi, plain);
};

// ── Stock calculation helpers ───────────────────────────────────────────
const extractProductStock = (p) => {
    // 1. Direct stock or quantity properties
    if (p.stock !== undefined && p.stock !== null && p.stock !== '') {
        const val = Number(p.stock);
        if (!isNaN(val)) return Math.max(0, val);
    }
    if (p.quantity !== undefined && p.quantity !== null && p.quantity !== '') {
        const val = Number(p.quantity);
        if (!isNaN(val)) return Math.max(0, val);
    }
    if (p.current_stock !== undefined && p.current_stock !== null && p.current_stock !== '') {
        const val = Number(p.current_stock);
        if (!isNaN(val)) return Math.max(0, val);
    }
    if (p.inventory_quantity !== undefined && p.inventory_quantity !== null && p.inventory_quantity !== '') {
        const val = Number(p.inventory_quantity);
        if (!isNaN(val)) return Math.max(0, val);
    }
    if (p.available_stock !== undefined && p.available_stock !== null && p.available_stock !== '') {
        const val = Number(p.available_stock);
        if (!isNaN(val)) return Math.max(0, val);
    }
    if (p.stock_quantity !== undefined && p.stock_quantity !== null && p.stock_quantity !== '') {
        const val = Number(p.stock_quantity);
        if (!isNaN(val)) return Math.max(0, val);
    }
    // 2. Inventory object or array
    if (p.inventory && typeof p.inventory === 'object') {
        if (Array.isArray(p.inventory)) {
            const sum = p.inventory.reduce((tot, item) => {
                const q = item.stock ?? item.quantity ?? item.current_stock ?? item.inventory_quantity ?? 0;
                return tot + (Number(q) || 0);
            }, 0);
            if (sum > 0) return sum;
        } else {
            const q = p.inventory.stock ?? p.inventory.quantity ?? p.inventory.current_stock ?? p.inventory.inventory_quantity;
            if (q !== undefined && q !== null && q !== '') {
                const val = Number(q);
                if (!isNaN(val)) return Math.max(0, val);
            }
        }
    }
    // 3. Status or boolean flag checks: only return 0 when no stock field is present (never fabricate stock)
    if (p.is_in_stock === false || p.in_stock === false || p.status === 'Out of Stock' || p.status === 'Inactive' || p.is_active === false) {
        return 0;
    }
    return 0;
};

const isProductInStock = (p, stockCount) => {
    if (!p || p.is_active === false || p.active === false || p.isActive === false) return false;
    if (p.status === 'Out of Stock' || p.status === 'Inactive' || p.is_in_stock === false || p.in_stock === false) {
        return false;
    }
    return Number(stockCount) > 0;
};

const isNetworkUnavailableError = (err) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    if (!err || err.response || (err.status != null && Number(err.status) > 0)) return false;
    const msg = String(err.message || '');
    return (
        err.code === 'ERR_NETWORK' ||
        err.code === 'ECONNABORTED' ||
        /network error|failed to fetch|err_internet_disconnected|network request failed/i.test(msg)
    );
};

const extractArray = (res, extraKeys = []) => {
    const body = res?.data ?? res;
    if (Array.isArray(body)) return body;
    const keys = ['items', 'data', 'results', 'content', ...extraKeys];
    for (const key of keys) {
        if (Array.isArray(body?.[key])) return body[key];
        if (Array.isArray(res?.[key])) return res[key];
    }
    return [];
};

const getInventoryRowQty = (row) => {
    // Prioritize available stock over total quantity to match backend checkout validation
    const raw = row?.available_stock ?? row?.available_quantity ?? row?.current_stock ?? row?.stock ?? row?.quantity ?? row?.qty ?? 0;
    const val = Number(raw);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
};

/**
 * Custom downward filter dropdown matching BillingManagement (Invoices) store filter.
 */
const PosFilterDropdown = ({
    id,
    ariaLabel,
    value,
    label,
    options,
    isOpen,
    onToggle,
    onSelect,
    icon = null,
    disabled = false,
    minWidth = 165,
    maxWidth = 230,
    alignRight = false,
}) => (
    <div
        className={`pos-filter-dropdown-wrap${alignRight ? ' pos-filter-dropdown-wrap--align-right' : ''}`}
        style={{ position: 'relative', flexShrink: 0 }}
    >
        <button
            id={id}
            type="button"
            className="bgst-filter-select"
            aria-label={ariaLabel}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            disabled={disabled}
            onClick={onToggle}
            style={{
                minWidth,
                maxWidth,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                textAlign: 'left',
                fontWeight: 600,
                borderColor: isOpen ? '#4f46e5' : undefined,
                opacity: disabled ? 0.65 : 1,
                cursor: disabled ? 'not-allowed' : 'pointer',
            }}
        >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden', minWidth: 0 }}>
                {icon}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {label}
                </span>
            </span>
            <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                style={{
                    flexShrink: 0,
                    transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.15s ease',
                    color: '#64748b',
                }}
            >
                <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </button>
        {isOpen && (
            <div
                role="listbox"
                className="pos-filter-menu custom-scrollbar"
            >
                {options.map(opt => {
                    const isSelected = String(opt.value) === String(value);
                    return (
                        <button
                            key={opt.value}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            title={opt.label}
                            onClick={() => onSelect(opt.value)}
                            style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '7px 10px',
                                borderRadius: 7,
                                border: 'none',
                                background: isSelected ? '#eef2ff' : 'transparent',
                                color: isSelected ? '#4338ca' : '#334155',
                                fontSize: 13,
                                fontWeight: isSelected ? 700 : 500,
                                cursor: 'pointer',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                display: 'block',
                            }}
                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>
        )}
    </div>
);

const Billing = () => {
    const { selectedStoreId: globalStoreId, setSelectedStoreId: setGlobalStoreId, stores: globalStores, refreshStores } = useStore();
    const [customer, setCustomer] = useState({ name: '', phone: '', gstin: '' });
    const [cart, setCart] = useState([]);
    const [serverCart, setServerCart] = useState(null); // last server cart response
    const [cartLoading, setCartLoading] = useState(false);  // initial fetch
    const [offlineMode, setOfflineMode] = useState(() => typeof navigator !== 'undefined' ? !navigator.onLine : false);

    useEffect(() => {
        const handleOnline = () => setOfflineMode(false);
        const handleOffline = () => setOfflineMode(true);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);
    const [searchQuery, setSearchQuery] = useState('');
    const [stores, setStores] = useState([]);
    const [storesLoading, setStoresLoading] = useState(true);
    const [selectedStoreId, setSelectedStoreId] = useState(() => {
        const fromGlobal = Number(globalStoreId);
        if (Number.isInteger(fromGlobal) && fromGlobal > 0) return fromGlobal;
        return getActiveStoreId();
    });
    const [storeStockCounts, setStoreStockCounts] = useState({});
    const [selectedStoreDetails, setSelectedStoreDetails] = useState(null);
    const userSelectedStoreRef = useRef(false);
    const catalogRequestIdRef = useRef(0);
    const catalogInFlightKeyRef = useRef(null);
    /** After a store switch, skip getCart hydration so Current Order starts empty. */
    const skipCartHydrateRef = useRef(false);
    const storeSwitchInProgressRef = useRef(false);
    const POS_LAST_STORE_KEY = 'pos_billing_last_store_id';
    const POS_FORCE_EMPTY_CART_KEY = 'pos_billing_force_empty_cart';
    const [categories, setCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(null); // null = "Select Category" placeholder (initial view); 'all' only when explicitly chosen
    const [openToolbarDropdown, setOpenToolbarDropdown] = useState(null); // null | 'store' | 'category'

    useEffect(() => {
        if (!openToolbarDropdown) return;
        const handleOutside = (e) => {
            if (!e.target.closest('.pos-filter-dropdown-wrap')) {
                setOpenToolbarDropdown(null);
            }
        };
        const handleEscape = (e) => {
            if (e.key === 'Escape') setOpenToolbarDropdown(null);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [openToolbarDropdown]);
    const lastCatalogFetchRef = useRef(0);
    const [discountType, setDiscountType] = useState('percentage');
    const [billDiscount, setBillDiscount] = useState(0);
    const [billGstRate, setBillGstRate] = useState('auto');
    const [paymentMode, setPaymentMode] = useState('Cash');
    const [invoiceNo, setInvoiceNo] = useState(`INV-${Date.now().toString().slice(-6)}`);
    const [showInvoicePreviewModal, setShowInvoicePreviewModal] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [isOrderPanelOpen, setIsOrderPanelOpen] = useState(false);
    const [scannerValue, setScannerValue] = useState('');
    const [addingItemId, setAddingItemId] = useState(null);
    const [apiError, setApiError] = useState('');
    // ── Cash tendered & change calculation ─────────────────────────────────
    const [cashTendered, setCashTendered] = useState('');
    // Manual confirmation that UPI/Card payment has been received (QR/EDC cannot be auto-verified)
    const [paymentConfirmed, setPaymentConfirmed] = useState(false);
    const [tenderChangeResult, setTenderChangeResult] = useState(null);
    const [billingPreview, setBillingPreview] = useState(null);
    // ── UPI Dynamic QR state ───────────────────────────────────────────────
    const [qrData, setQrData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);
    const qrObjectUrlRef = useRef(null);
    const [qrError, setQrError] = useState('');
    const [showQrModal, setShowQrModal] = useState(false);
    // ── UPI Pending Order & Gateway Verification state ─────────────────────
    const [pendingOrder, setPendingOrder] = useState(null); // { order_id, order_number, payment_id, total_amount, upi_id, payee_name, qr_payload, qr_code_base64 }
    const [pendingOrderLoading, setPendingOrderLoading] = useState(false);
    const [pendingOrderIdempotencyKey, setPendingOrderIdempotencyKey] = useState(null);
    const [upiUtr, setUpiUtr] = useState('');
    const [upiGatewayStatus, setUpiGatewayStatus] = useState(null);
    const [upiStatusChecking, setUpiStatusChecking] = useState(false);
    const [storePaymentMethods, setStorePaymentMethods] = useState(null);
    const [storeMethodsStatus, setStoreMethodsStatus] = useState('idle'); // 'idle' | 'loading' | 'loaded' | 'error'
    const [upiProviders, setUpiProviders] = useState([]);
    const [selectedUpiProvider, setSelectedUpiProvider] = useState('');
    const [upiCustomerVpa, setUpiCustomerVpa] = useState('');
    const [upiCollectLoading, setUpiCollectLoading] = useState(false);
    const [upiIntentLoading, setUpiIntentLoading] = useState(false);
    const [upiActionInfo, setUpiActionInfo] = useState('');
    const [upiActionError, setUpiActionError] = useState(false);
    const [upiMerchantOrderId, setUpiMerchantOrderId] = useState('');
    const [upiDeepLinkUrl, setUpiDeepLinkUrl] = useState('');
    // ── Split-Tender state (Cash + UPI, Cash + Card, UPI + Card) ──────────
    const [splitTenderEnabled, setSplitTenderEnabled] = useState(false);
    const [splitLegs, setSplitLegs] = useState([
        { id: 'leg-1', mode: 'Cash', amount: '', ref: '' },
        { id: 'leg-2', mode: 'UPI', amount: '', ref: '' },
    ]);
    const [splitUpiQr, setSplitUpiQr] = useState(null);
    const [splitUpiQrLoading, setSplitUpiQrLoading] = useState(false);
    const [splitUpiQrError, setSplitUpiQrError] = useState('');
    const pendingOrderRef = useRef(null);
    const pendingOrderSignatureRef = useRef('');
    const pendingOrderBaseSigRef = useRef('');
    const qrDataRef = useRef(null);
    const qrRequestSeqRef = useRef(0);
    const saleInFlightRef = useRef(false);
    const autoCompletedUpiOrderRef = useRef(null);
    const upiStatusCheckInFlightRef = useRef(null);
    const upiSseConnectedRef = useRef(false);
    const upiMerchantOrderIdRef = useRef('');
    const selectedUpiProviderRef = useRef('');
    const isUpiStatusTerminalRef = useRef(false);
    // ── Card Payment & Gateway state (/api/v1/payments/payment-gateways) ───
    const [cardLast4, setCardLast4] = useState('');
    const [cardRrn, setCardRrn] = useState('');
    const [availableGateways, setAvailableGateways] = useState([]);
    const [selectedGatewayId, setSelectedGatewayId] = useState('');
    // ── POS Numeric Keypad state ───────────────────────────────────────────
    const [showNumpad, setShowNumpad] = useState(false);
    const [numpadTarget, setNumpadTarget] = useState('barcode'); // 'barcode' | 'cash' | 'discount'
    // ── Discount / coupon state ────────────────────────────────────────────
    const [couponCode, setCouponCode] = useState('');
    const [discountApplied, setDiscountApplied] = useState(false); // true = server confirmed
    const [discountLoading, setDiscountLoading] = useState(false);
    const [promoSectionOpen, setPromoSectionOpen] = useState(false);
    const [activePromoTab, setActivePromoTab] = useState('discount'); // 'discount' | 'coupon' | 'creditNote'
    // ── Barcode & Scanner state ────────────────────────────────────────────
    const [showBarcodeModal, setShowBarcodeModal] = useState(false);
    const [lastScanned, setLastScanned] = useState(null);
    const [manualBarcodeInput, setManualBarcodeInput] = useState('');
    // ── Quantity limit warning ─────────────────────────────────────────────
    const [qtyLimitWarning, setQtyLimitWarning] = useState('');
    const [stockWarning, setStockWarning] = useState('');
    const [stockValidation, setStockValidation] = useState({
        status: 'idle', // 'idle' | 'loading' | 'valid' | 'invalid' | 'error'
        message: '',
        shortages: [],
    });
    const showStockWarning = useCallback((productName, availableStock) => {
        if (typeof availableStock === 'number' && availableStock > 0) {
            setStockWarning(`Only ${availableStock} unit${availableStock === 1 ? '' : 's'} of "${productName}" available in stock.`);
        } else {
            setStockWarning(`"${productName}" is currently Out of Stock.`);
        }
        setTimeout(() => setStockWarning(''), 3000);
    }, []);

    const runValidateCartStock = useCallback(async (overrideStoreId = null, { autoClear = false } = {}) => {
        const targetStoreId = Number(overrideStoreId ?? selectedStoreId) || getActiveStoreId();
        const targetStoreName = stores.find(s => Number(s.id) === targetStoreId)?.name || null;
        const storePlace = formatStorePlace(targetStoreName);
        setStockValidation(prev => ({ ...prev, status: 'loading' }));
        try {
            const stockCheck = await validateCartStock(targetStoreId);
            const stockItems = stockCheck?.items || stockCheck?.cart_items || stockCheck?.products || [];
            const isShortageItem = (i) => {
                const inactive = i.is_active === false || i.active === false || i.isActive === false
                    || String(i.status || '').trim().toLowerCase() === 'inactive';
                const availRaw = i.available_quantity ?? i.available_stock ?? i.current_stock ?? i.stock ?? i.available;
                const reqRaw = i.requested_quantity ?? i.quantity ?? i.qty ?? i.required_quantity ?? i.cart_quantity;
                const avail = availRaw != null && availRaw !== '' ? Number(availRaw) : null;
                const req = reqRaw != null && reqRaw !== '' ? Number(reqRaw) : null;
                return inactive
                    || i.is_sufficient === false || i.isSufficient === false
                    || i.in_stock === false || i.is_in_stock === false || i.inStock === false
                    || String(i.status || '').trim().toLowerCase() === 'out of stock'
                    || (avail != null && req != null && Number.isFinite(avail) && Number.isFinite(req) && avail < req)
                    || (avail != null && Number.isFinite(avail) && avail <= 0);
            };
            const shortages = stockItems.filter(isShortageItem);
            if (stockCheck && (stockCheck.has_insufficient_stock || stockCheck.valid === false || stockCheck.is_valid === false || Number(stockCheck.insufficient_items_count || 0) > 0 || shortages.length > 0)) {
                const desc = shortages.length > 0
                    ? shortages.map(s => s.product_name || s.name || 'a product').join(', ')
                    : 'one or more cart items';
                const msg = `Insufficient stock ${storePlace} for: ${desc}. Please adjust quantities.`;
                setStockValidation({ status: 'invalid', message: msg, shortages });

                if (autoClear && shortages.length > 0) {
                    const shortageIds = new Set(shortages.map(s => s.product_id ?? s.id));
                    setCart(prev => prev.filter(item => !shortageIds.has(item.id)));

                    // Also remove out-of-stock items from server cart
                    try {
                        for (const shortage of shortages) {
                            const shortageProductId = shortage.product_id ?? shortage.id;
                            if (shortageProductId) {
                                await removeCartItem(shortageProductId, targetStoreId);
                            }
                        }
                    } catch (syncErr) {
                        console.warn('[Billing] Failed to sync server cart after auto-clear:', syncErr);
                    }
                    
                    setApiError(`Removed ${shortages.length} out-of-stock item${shortages.length > 1 ? 's' : ''} from cart.`);
                    setTimeout(() => setApiError(''), 3000);
                }
                return { valid: false, message: msg, shortages };
            }
            const okMsg = `All cart items verified in stock ${storePlace}`;
            setStockValidation({ status: 'valid', message: okMsg, shortages: [] });
            if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                setOfflineMode(false);
            }
            return { valid: true, message: okMsg, shortages: [] };
        } catch (err) {
            const errMsg = replaceStoreIdMentions(err?.message, targetStoreName) || 'Unable to validate stock with server';
            setStockValidation({ status: 'error', message: errMsg, shortages: [] });
            return { valid: null, message: errMsg, shortages: [] };
        }
    }, [selectedStoreId, stores]);

    // ── Hold & Recall (Parked Bills) State ─────────────────────────────────
    const [heldCarts, setHeldCarts] = useState([]);
    const [heldLoading, setHeldLoading] = useState(false);
    const [showHeldModal, setShowHeldModal] = useState(false);
    const [selectedHeldCart, setSelectedHeldCart] = useState(null);
    const [heldDetailLoadingId, setHeldDetailLoadingId] = useState(null);
    const [heldModalError, setHeldModalError] = useState('');

    // Load held carts on mount and when active store changes
    const loadHeldCarts = useCallback(async () => {
        setHeldLoading(true);
        try {
            const data = await getHeldCarts({ store_id: selectedStoreId });
            const list = Array.isArray(data) ? data : (data?.items || data?.data || []);
            const storeId = Number(selectedStoreId);
            setHeldCarts(storeId > 0 ? list.filter((h) => {
                const sid = h?.store_id ?? h?.storeId;
                return sid == null || Number(sid) === storeId;
            }) : list);
        } catch (_) {
            setHeldCarts([]);
        } finally {
            setHeldLoading(false);
        }
    }, [selectedStoreId]);

    useEffect(() => {
        loadHeldCarts();
    }, [loadHeldCarts]);

    const handleHoldBill = async () => {
        if (cart.length === 0) return;
        setApiError('');
        try {
            await holdCart({
                store_id: selectedStoreId,
                notes: `Parked at POS - Bill ${invoiceNo}`,
                customer_name: customer.name.trim() || selectedCustomer?.name || 'Walk-in Customer',
                customer_phone: customer.phone.trim() || selectedCustomer?.phone || null,
                customer_id: selectedCustomer?.id || null,
            });
            await handleReset();
            loadHeldCarts();
        } catch (err) {
            setApiError(err?.message || 'Failed to hold bill');
        }
    };

    const handleRecallBill = async (holdId) => {
        setApiError('');
        setHeldModalError('');
        try {
            const recalled = await recallHeldCart(holdId);
            if (recalled?.items && recalled.items.length > 0) {
                syncCartWithServer(recalled.items);
                if (recalled.customer_name || recalled.customer_phone) {
                    setCustomer({
                        name: recalled.customer_name || '',
                        phone: recalled.customer_phone || '',
                        gstin: '',
                    });
                }
            }
            setSelectedHeldCart(null);
            setShowHeldModal(false);
            loadHeldCarts();
        } catch (err) {
            const msg = err?.message || 'Failed to recall held bill';
            setHeldModalError(msg);
            setApiError(msg);
        }
    };

    const handleViewHeldBill = async (holdId) => {
        if (!holdId) return;
        if (selectedHeldCart && String(selectedHeldCart.id) === String(holdId)) {
            setSelectedHeldCart(null);
            return;
        }
        setHeldModalError('');
        setHeldDetailLoadingId(holdId);
        try {
            const detail = await getHeldCartById(holdId);
            setSelectedHeldCart(detail || { id: holdId, items: [] });
        } catch (err) {
            setHeldModalError(err?.message || 'Failed to load held bill details');
        } finally {
            setHeldDetailLoadingId(null);
        }
    };

    const handleCancelHeldBill = async (holdId) => {
        setHeldModalError('');
        try {
            await cancelHeldCart(holdId);
            if (selectedHeldCart && String(selectedHeldCart.id) === String(holdId)) {
                setSelectedHeldCart(null);
            }
            loadHeldCarts();
        } catch (err) {
            console.warn('[Billing] Cancel held cart error:', err);
            setHeldModalError(err?.message || 'Failed to cancel held bill');
        }
    };

    // ─────────────────────────────────────────────────────────────────────
    const scanInputRef = useRef(null);
    const barcodeInputRef = useRef(null);
    const scanProcessingRef = useRef(false);
    const scanQueueRef = useRef([]);
    const scanBufferRef = useRef('');
    const scanLastKeyTimeRef = useRef(0);

    // ── Live API States for Invoicing, Document Branding & Credit Notes ──
    const [saleLoading, setSaleLoading] = useState(false);
    const [effectiveBranding, setEffectiveBranding] = useState({
        store_name: '',
        tagline: '',
        gstin: '',
        address: '',
        phone: '',
        logo_url: null,
        footer_message: '',
    });
    const [completedInvoice, setCompletedInvoice] = useState(null);
    const [completedSale, setCompletedSale] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [customerLoyaltyPoints, setCustomerLoyaltyPoints] = useState(0);
    const [loyaltyRedeemApplied, setLoyaltyRedeemApplied] = useState(false);
    const [loyaltyPointsRedeemed, setLoyaltyPointsRedeemed] = useState(0);
    const [loyaltyLoading, setLoyaltyLoading] = useState(false);
    const [customerSuggestions, setCustomerSuggestions] = useState([]);
    const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
    const [showGstinField, setShowGstinField] = useState(false);
    const [customerLinkLoading, setCustomerLinkLoading] = useState(false);
    const [creditNoteInput, setCreditNoteInput] = useState('');
    const [creditNoteData, setCreditNoteData] = useState(null);
    const [creditNoteLoading, setCreditNoteLoading] = useState(false);
    const [creditNoteError, setCreditNoteError] = useState('');
    const [gstrExportLoading, setGstrExportLoading] = useState(false);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [thermalLoading, setThermalLoading] = useState(false);
    const [thermalError, setThermalError] = useState('');
    const [showThermalPreview, setShowThermalPreview] = useState(false);
    const [printDocTab, setPrintDocTab] = useState('thermal'); // 'thermal' | 'tax_invoice'
    const [thermalPaperWidth, setThermalPaperWidth] = useState('80mm'); // '80mm' | '58mm'
    const [thermalPdfUrl, setThermalPdfUrl] = useState(null);
    const [taxInvoicePdfUrl, setTaxInvoicePdfUrl] = useState(null);
    const [taxInvoicePrintPdfUrl, setTaxInvoicePrintPdfUrl] = useState(null);
    const [taxInvoiceMimeType, setTaxInvoiceMimeType] = useState('application/pdf');
    const [taxInvoiceLoading, setTaxInvoiceLoading] = useState(false);
    const [printingNow, setPrintingNow] = useState(false);
    const thermalPrintFrameRef = useRef(null);
    const thermalPdfCacheRef = useRef({});
    const clearThermalPdfCache = useCallback(() => {
        Object.values(thermalPdfCacheRef.current || {}).forEach((cachedUrl) => {
            if (cachedUrl) {
                try { window.URL.revokeObjectURL(cachedUrl); } catch (_) {}
            }
        });
        thermalPdfCacheRef.current = {};
    }, []);

    // Fetch live store branding and document settings for active store
    useEffect(() => {
        let isMounted = true;
        const loadSettings = async () => {
            try {
                const branding = await getEffectiveBranding(selectedStoreId);
                if (isMounted && branding) {
                    setEffectiveBranding({
                        ...branding,
                        store_name: branding.store_name || branding.business_name || '',
                        tagline: branding.tagline || '',
                        gstin: branding.gstin || '',
                        address: branding.address || '',
                        phone: branding.phone || '',
                        logo_url: normalizeLogoUrl(branding.logo_url) || null,
                        footer_message: branding.footer_message || branding.footer_text || '',
                    });
                }
            } catch (err) {
                console.warn('[Billing] Error loading document settings branding:', err);
            }
        };
        loadSettings();
        return () => { isMounted = false; };
    }, [selectedStoreId]);

    // Prevent background page scrolling while backend print modal is open
    useEffect(() => {
        if (showThermalPreview) {
            const originalOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            return () => {
                document.body.style.overflow = originalOverflow;
            };
        }
    }, [showThermalPreview]);

    // Live product catalog fetched directly from backend
    const [products, setProducts] = useState([]);
    const [productsLoading, setProductsLoading] = useState(true);
    const [productsError, setProductsError] = useState(null);

    // Fetch active backend stores + multi-store stock counts for Store selector dropdown
    useEffect(() => {
        let cancelled = false;
        const fetchStores = async () => {
            setStoresLoading(true);
            try {
                const [storesRes, allInvRes] = await Promise.allSettled([
                    // Reuse the store list StoreContext already fetched for this app
                    // session (same GET /stores endpoint + params) instead of hitting
                    // it again; fall back to the direct list call if context has none.
                    (async () => {
                        if (globalStores?.length) return globalStores;
                        const ctxStores = await refreshStores();
                        if (ctxStores?.length) return ctxStores;
                        return storeService.listStores({ include_inactive: false });
                    })().catch(() => getAvailableStoresForTransfers()),
                    inventoryService.getAll().catch(() => listInventory().catch(() => [])),
                ]);
                if (cancelled) return;

                let list = storesRes.status === 'fulfilled'
                    ? extractArray(storesRes.value, ['stores'])
                    : [];
                if (list.length === 0) {
                    const fallbackStores = await getAvailableStoresForTransfers().catch(() => []);
                    if (cancelled) return;
                    list = Array.isArray(fallbackStores) ? fallbackStores : [];
                }

                const storeMap = new Map();
                list.forEach(s => {
                    const rawId = s?.id ?? s?.store_id;
                    const id = Number(rawId);
                    if (s && Number.isFinite(id) && id > 0 && s.is_active !== false) {
                        storeMap.set(id, {
                            id,
                            name: s.name || s.store_name || `Store ${id}`,
                            is_main: Boolean(s.is_main),
                        });
                    }
                });

                // Count stocked products per store from /api/v1/inventory across all stores
                const storeProductQty = {};
                if (allInvRes.status === 'fulfilled') {
                    const allRows = extractArray(allInvRes.value, ['inventory', 'records', 'stocks']);
                    allRows.forEach(row => {
                        const sid = Number(row?.store_id ?? row?.storeId ?? row?.store?.id);
                        const pid = row?.product_id ?? row?.productId ?? row?.product?.id;
                        if (!Number.isFinite(sid) || sid <= 0 || pid == null) return;
                        if (!storeMap.has(sid)) {
                            storeMap.set(sid, {
                                id: sid,
                                name: row?.store_name || row?.store?.name || `Store ${sid}`,
                                is_main: false,
                            });
                        }
                        if (!storeProductQty[sid]) storeProductQty[sid] = {};
                        storeProductQty[sid][String(pid)] = (storeProductQty[sid][String(pid)] ?? 0) + getInventoryRowQty(row);
                    });
                }

                const counts = {};
                Object.entries(storeProductQty).forEach(([sid, pidMap]) => {
                    counts[Number(sid)] = Object.values(pidMap).filter(q => q > 0).length;
                });
                setStoreStockCounts(counts);

                const normalized = Array.from(storeMap.values());
                setStores(normalized);
                if (normalized.length > 0 && !userSelectedStoreRef.current) {
                    setSelectedStoreId(prev => {
                        const prevId = Number(prev);
                        const hasPrev = normalized.some(s => s.id === prevId);
                        if (hasPrev) return prevId;
                        const stockedStore = normalized.find(s => (counts[s.id] || 0) > 0);
                        if (stockedStore) return stockedStore.id;
                        const mainStore = normalized.find(s => s.is_main) || normalized[0];
                        return mainStore.id;
                    });
                }
            } catch (_) {
                if (!cancelled) setStores([]);
            } finally {
                if (!cancelled) setStoresLoading(false);
            }
        };
        fetchStores();
        return () => { cancelled = true; };
    }, []);

    // Fetch the selected store's details from GET /api/v1/stores/{store_id} whenever it changes
    useEffect(() => {
        const storeId = Number(selectedStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setSelectedStoreDetails(null);
            return;
        }
        let cancelled = false;
        storeService.getStore(storeId)
            .then((res) => {
                if (cancelled) return;
                const detail = res?.data ?? res ?? null;
                setSelectedStoreDetails(detail && detail.id != null ? detail : null);
            })
            .catch(() => {
                if (!cancelled) setSelectedStoreDetails(null);
            });
        return () => { cancelled = true; };
    }, [selectedStoreId]);

    const selectedStoreActualName = useMemo(() => {
        const matched = stores.find(s => Number(s.id) === Number(selectedStoreId));
        const detailName = selectedStoreDetails?.name || selectedStoreDetails?.store_name;
        return detailName || matched?.name || null;
    }, [stores, selectedStoreId, selectedStoreDetails]);

    const selectedStoreName = useMemo(() => {
        return selectedStoreActualName || `Store ${selectedStoreId}`;
    }, [selectedStoreActualName, selectedStoreId]);

    const selectedStorePlace = useMemo(
        () => formatStorePlace(selectedStoreActualName),
        [selectedStoreActualName]
    );

    /** Reset entire Current Order form UI (does not touch held bills). */
    const resetCurrentOrderFormState = useCallback(() => {
        setCart([]);
        setServerCart(null);
        setOfflineMode(false);
        setStockValidation({ status: 'idle', message: '', shortages: [] });
        setCustomer({ name: '', phone: '', gstin: '' });
        setSelectedCustomer(null);
        setCustomerSuggestions([]);
        setShowCustomerDropdown(false);
        setShowGstinField(false);
        setCustomerLoyaltyPoints(0);
        setLoyaltyRedeemApplied(false);
        setLoyaltyPointsRedeemed(0);
        setBillingPreview(null);
        setShowInvoicePreviewModal(false);
        setShowThermalPreview(false);
        setPrintDocTab('thermal');
        clearThermalPdfCache();
        setThermalPdfUrl(null);
        setTaxInvoicePdfUrl((prev) => { if (prev) window.URL.revokeObjectURL(prev); return null; });
        setTaxInvoicePrintPdfUrl((prev) => { if (prev) window.URL.revokeObjectURL(prev); return null; });
        setTaxInvoiceMimeType('application/pdf');
        setTaxInvoiceLoading(false);
        setPrintingNow(false);
        setThermalError('');
        setThermalLoading(false);
        setCompletedInvoice(null);
        setCompletedSale(null);
        setCashTendered('');
        setTenderChangeResult(null);
        qrRequestSeqRef.current += 1;
        setPaymentMode('Cash');
        setPaymentConfirmed(false);
        setQrData(null);
        qrDataRef.current = null;
        setQrLoading(false);
        setQrError('');
        setShowQrModal(false);
        setPendingOrder(null);
        pendingOrderRef.current = null;
        pendingOrderSignatureRef.current = '';
        pendingOrderBaseSigRef.current = '';
        setPendingOrderLoading(false);
        setPendingOrderIdempotencyKey(null);
        setUpiUtr('');
        setUpiGatewayStatus(null);
        setUpiStatusChecking(false);
        setUpiCustomerVpa('');
        setUpiActionInfo('');
        setUpiActionError(false);
        setUpiMerchantOrderId('');
        setUpiDeepLinkUrl('');
        setSplitTenderEnabled(false);
        setSplitLegs([
            { id: 'leg-1', mode: 'Cash', amount: '', ref: '' },
            { id: 'leg-2', mode: 'UPI', amount: '', ref: '' },
        ]);
        setSplitUpiQr(null);
        setSplitUpiQrError('');
        setSplitUpiQrLoading(false);
        setCardLast4('');
        setCardRrn('');
        setSelectedGatewayId('');
        setDiscountType('percentage');
        setBillDiscount(0);
        setBillGstRate('auto');
        setCouponCode('');
        setDiscountApplied(false);
        setPromoSectionOpen(false);
        setActivePromoTab('discount');
        setCreditNoteInput('');
        setCreditNoteData(null);
        setCreditNoteError('');
        setScannerValue('');
        setManualBarcodeInput('');
        setLastScanned(null);
        setAddingItemId(null);
        setApiError('');
        setStockWarning('');
        setQtyLimitWarning('');
        setIsOrderPanelOpen(false);
        autoCompletedUpiOrderRef.current = null;
        saleInFlightRef.current = false;
        upiStatusCheckInFlightRef.current = null;
        upiSseConnectedRef.current = false;
        setInvoiceNo(`INV-${Date.now().toString().slice(-6)}`);
    }, []);

    /**
     * Store-ID change only: clear previous/new store active carts on server,
     * wipe Current Order form, refresh catalog. Does NOT delete held bills.
     */
    const applyStoreSwitch = useCallback(async (nextId, previousId) => {
        const next = Number(nextId);
        const prev = previousId != null ? Number(previousId) : null;
        if (!Number.isFinite(next) || next <= 0) return;
        if (prev != null && Number.isFinite(prev) && prev === next) return;
        if (storeSwitchInProgressRef.current) return;
        storeSwitchInProgressRef.current = true;

        try {
            skipCartHydrateRef.current = true;
            catalogRequestIdRef.current += 1;
            catalogInFlightKeyRef.current = null;
            setProducts([]);
            setCategories([]);
            setProductsError(null);
            setProductsLoading(true);
            clearInventoryCache();
            clearProductCache();

            // Clear active cart for previous store (force cancels linked unpaid pending orders)
            let clearFailed = false;
            if (prev != null && Number.isFinite(prev) && prev > 0) {
                try { await clearCart(prev, { force: true }); } catch (err) {
                    console.warn('[Billing] clearCart(prev) failed on store switch:', err?.message);
                }
                try { await removeCartCustomer(prev, { force: true }); } catch (err) {
                    console.warn('[Billing] removeCartCustomer(prev) failed on store switch:', err?.message);
                }
            }
            // Ensure newly selected store also starts with an empty Current Order
            try { await clearCart(next, { force: true }); } catch (err) {
                console.warn('[Billing] clearCart(next) failed on store switch:', err?.message);
                clearFailed = true;
            }
            try { await removeCartCustomer(next, { force: true }); } catch (err) {
                console.warn('[Billing] removeCartCustomer(next) failed on store switch:', err?.message);
            }

            if (clearFailed) {
                setApiError('Previous store session switched, but server cart could not be cleared automatically.');
            }

            qrRequestSeqRef.current += 1;
            setPendingOrder(null);
            pendingOrderRef.current = null;
            pendingOrderSignatureRef.current = '';
            pendingOrderBaseSigRef.current = '';
            setPendingOrderIdempotencyKey(null);
            setQrData(null);
            qrDataRef.current = null;

            try {
                sessionStorage.setItem(POS_FORCE_EMPTY_CART_KEY, '1');
                sessionStorage.setItem(POS_LAST_STORE_KEY, String(next));
            } catch (_) { /* ignore */ }

            resetCurrentOrderFormState();
            setProducts([]);
            setSelectedStoreId(next);
        } finally {
            storeSwitchInProgressRef.current = false;
        }
    }, [resetCurrentOrderFormState, pendingOrder]);

    // Keep POS store in sync with global header store selection
    useEffect(() => {
        const nextId = Number(globalStoreId);
        if (!Number.isInteger(nextId) || nextId <= 0) return;
        if (nextId === Number(selectedStoreId)) return;
        userSelectedStoreRef.current = false;
        applyStoreSwitch(nextId, selectedStoreId);
    }, [globalStoreId]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleStoreChange = useCallback((nextValue) => {
        const nextId = Number(nextValue);
        if (!Number.isFinite(nextId) || nextId <= 0 || nextId === Number(selectedStoreId)) return;
        userSelectedStoreRef.current = true;
        applyStoreSwitch(nextId, selectedStoreId).then(() => {
            setGlobalStoreId(String(nextId));
        });
    }, [selectedStoreId, setGlobalStoreId, applyStoreSwitch]);

    const loadProducts = useCallback(async () => {
        const activeStoreId = Number(selectedStoreId) || getActiveStoreId();
        // Skip a concurrent load for the same store (e.g. mount + focus effects
        // firing together); sequential reloads after completion still run.
        const inFlightKey = String(activeStoreId || '');
        if (catalogInFlightKeyRef.current === inFlightKey) return;
        catalogInFlightKeyRef.current = inFlightKey;
        const requestId = ++catalogRequestIdRef.current;
        lastCatalogFetchRef.current = Date.now();
        setProductsLoading(true);
        setProductsError(null);
        try {
            // Fetch store inventory + categories; catalog is filtered to store inventory records only
            if (!activeStoreId) {
                setProducts([]);
                setProductsError('Select a store to load products for this location.');
                return;
            }
            const [prodRes, catRes, invRes] = await Promise.allSettled([
                // Strict backend store-scoped query with live available_stock & store_id
                productService.getAllPages(true, {
                    storeId: activeStoreId,
                    inStoreOnly: true,
                    bypassCache: true,
                }),
                productService.getCategories(activeStoreId, true),
                // Paginated store-filtered inventory (100/page) bypassing 3.5s cache for fresh DB stock
                inventoryService.getAllByStore(activeStoreId, { bypassCache: true }),
            ]);
            if (requestId !== catalogRequestIdRef.current) return;

            // Build dynamic categories state & lookup map (id -> name) from backend API
            const categoryMap = {};
            const normalizedCategories = [];
            const seenCatIds = new Set();
            if (catRes.status === 'fulfilled') {
                const catBody = catRes.value?.data ?? catRes.value;
                const catList = Array.isArray(catBody)
                    ? catBody
                    : Array.isArray(catBody?.items)
                        ? catBody.items
                        : Array.isArray(catBody?.data)
                            ? catBody.data
                            : [];
                catList.forEach(c => {
                    const rawId = c.id ?? c.category_id;
                    const rawName = c.name ?? c.category_name;
                    if (rawId != null && rawName) {
                        const cleanId = Number(rawId);
                        const cleanName = String(rawName).trim();
                        categoryMap[String(cleanId)] = cleanName;
                        if (!seenCatIds.has(cleanId)) {
                            seenCatIds.add(cleanId);
                            normalizedCategories.push({
                                id: cleanId,
                                name: cleanName,
                                parent_id: c.parent_id ?? null,
                            });
                        }
                    }
                });
            }
            setCategories(normalizedCategories);
            setSelectedCategory(prev => {
                // Preserve the "Select Category" placeholder (null) and an explicit
                // "All Categories" ('all') choice across catalog refreshes.
                if (prev == null || prev === 'all') return prev;
                return normalizedCategories.some(c => String(c.id) === String(prev)) ? prev : null;
            });

            // Build store inventory stock map (product_id -> summed quantity for active store)
            const inventoryMap = {};
            const populateInventoryMap = (rows) => {
                const seenRowIds = new Set();
                rows.forEach(row => {
                    const pid = row?.product_id ?? row?.productId ?? row?.product?.id;
                    const sid = row?.store_id ?? row?.storeId ?? row?.store?.id;
                    // Strict store match: InventoryResponse rows carry store_id, so a
                    // row without one (or for another store) must never be counted
                    // toward this store — that leaked other stores' products/stock in.
                    if (pid == null || sid == null || Number(sid) !== Number(activeStoreId)) return;
                    // Guard against duplicated pages inflating summed stock
                    const rowId = row?.id ?? row?.inventory_id;
                    if (rowId != null) {
                        if (seenRowIds.has(rowId)) return;
                        seenRowIds.add(rowId);
                    }
                    const qty = getInventoryRowQty(row);
                    inventoryMap[String(pid)] = (inventoryMap[String(pid)] ?? 0) + qty;
                });
            };

            let invLoaded = invRes.status === 'fulfilled';
            if (invLoaded) {
                const invList = extractArray(invRes.value, ['inventory', 'records', 'stocks']);
                populateInventoryMap(invList);
            }

            // Fallback only when the store-filtered fetch itself failed (!invLoaded):
            // never replace a valid empty store response with global inventory.
            if (!invLoaded) {
                try {
                    const allInv = await inventoryService.getAll();
                    const allRows = extractArray(allInv, ['inventory', 'records', 'stocks']);
                    const matchingRows = allRows.filter(row => {
                        const sid = row?.store_id ?? row?.storeId ?? row?.store?.id;
                        return sid != null && Number(sid) === Number(activeStoreId);
                    });
                    if (matchingRows.length > 0) {
                        Object.keys(inventoryMap).forEach(k => delete inventoryMap[k]);
                        populateInventoryMap(matchingRows);
                        invLoaded = true;
                    }
                } catch (_) { }
            }

            const inStockForStore = Object.values(inventoryMap).filter(q => q > 0).length;
            if (invLoaded) {
                setStoreStockCounts(prev => ({ ...prev, [activeStoreId]: inStockForStore }));
            }

            // Extract products array safely across all backend response shapes
            let rawList = [];
            if (prodRes.status === 'fulfilled') {
                const resVal = prodRes.value;
                const body = resVal?.data ?? resVal;
                const extracted = Array.isArray(body?.items)
                    ? body.items
                    : Array.isArray(body)
                        ? body
                        : Array.isArray(body?.data)
                            ? body.data
                            : Array.isArray(body?.products)
                                ? body.products
                                : Array.isArray(resVal?.items)
                                    ? resVal.items
                                    : [];
                rawList = extracted.map(item => ({ ...item, _fromStoreScopedQuery: true }));
            } else {
                throw prodRes.reason || new Error('Failed to connect to backend product catalog');
            }

            // Ensure any product stocked in this store that wasn't in the paged product list is also fetched
            // (including zero-stock/inactive store products, needed for the "All Categories" view)
            const rawIdSet = new Set(rawList.map(p => String(p?.id)));
            const missingStockedIds = Object.keys(inventoryMap)
                .filter(pid => !rawIdSet.has(String(pid)))
                .map(pid => Number(pid))
                .filter(pid => Number.isFinite(pid) && pid > 0);
            if (missingStockedIds.length > 0) {
                const fetchedMissing = await Promise.allSettled(
                    missingStockedIds.map(pid => productService.getById(pid))
                );
                fetchedMissing.forEach(res => {
                    if (res.status === 'fulfilled' && res.value) {
                        const prod = res.value?.data ?? res.value;
                        if (prod && prod.id != null && !rawIdSet.has(String(prod.id))) {
                            rawIdSet.add(String(prod.id));
                            rawList = [...rawList, { ...prod, _fromStoreScopedQuery: false }];
                        }
                    }
                });
            }

            if (rawList && rawList.length > 0) {
                const isProductActive = (p) => {
                    if (!p) return false;
                    if (p.is_active === false || p.active === false || p.isActive === false || p.status === false) return false;
                    const status = String(p.status || '').trim().toLowerCase();
                    if (status === 'inactive' || status === 'disabled' || status === 'archived') return false;
                    return true;
                };

                const mapped = rawList
                    .filter(p => {
                        if (p?.store_id != null && Number(p.store_id) !== Number(activeStoreId)) return false;
                        const pid = String(p?.id ?? p?.product_id ?? '');
                        return pid !== '' && Object.prototype.hasOwnProperty.call(inventoryMap, pid);
                    })
                    .map(p => {
                        const resolvedCatId = p.category_id != null
                            ? Number(p.category_id)
                            : (typeof p.category === 'object' && p.category?.id != null ? Number(p.category.id) : null);

                        let catName = '';
                        if (resolvedCatId != null && categoryMap[String(resolvedCatId)]) {
                            catName = categoryMap[String(resolvedCatId)];
                        } else if (p.category_name && typeof p.category_name === 'string') {
                            catName = p.category_name.trim();
                        } else if (typeof p.category === 'object' && p.category?.name) {
                            catName = String(p.category.name).trim();
                        } else if (typeof p.category === 'string' && !/^\d+$/.test(p.category.trim()) && p.category.trim()) {
                            catName = p.category.trim();
                        } else {
                            catName = 'Uncategorized';
                        }

                        const priceVal = Number(p.selling_price ?? p.sale_price ?? p.price ?? p.unit_price ?? 0);
                        const rawGst = p.gst_rate ?? p.tax_rate ?? p.gstRate ?? p.taxRate ?? p.variants?.gst_rate;
                        // Use product GST from backend when present; do not invent a rate
                        const gstVal = rawGst != null && rawGst !== '' ? Number(rawGst) : null;
                        const barcodeVal = p.barcode || p.barcode_number || p.barcodeNumber || p.sku || String(p.id);

                        const prodKey = String(p.id ?? p.product_id ?? '');
                        const hasStoreInv = prodKey !== '' && Object.prototype.hasOwnProperty.call(inventoryMap, prodKey);
                        const isActiveProduct = isProductActive(p);
                        const invQty = hasStoreInv ? inventoryMap[prodKey] : 0;
                        const isStoreScopedAvail = p._fromStoreScopedQuery || (p.store_id != null && Number(p.store_id) === Number(activeStoreId));
                        const backendAvail =
                            isStoreScopedAvail && p.available_stock != null && p.available_stock !== '' && Number.isFinite(Number(p.available_stock))
                                ? Math.max(0, Number(p.available_stock))
                                : null;
                        const statusIsOutOfStock = String(p.stock_status || '').trim().toLowerCase() === 'out_of_stock';
                        let stockVal = 0;
                        if (hasStoreInv && !statusIsOutOfStock) {
                            stockVal = backendAvail != null ? Math.min(invQty, backendAvail) : invQty;
                        }
                        const inStock = hasStoreInv && stockVal > 0 && isActiveProduct && !statusIsOutOfStock;
                        const formattedName = formatSystematicProductName(p.name || p.title || p.product_name, p.id);

                        return {
                            id: p.id,
                            store_id: Number(activeStoreId),
                            name: formattedName,
                            sku: p.sku || '',
                            price: isNaN(priceVal) ? 0 : priceVal,
                            hsn: p.hsn_code || p.hsnCode || p.hsn || '',
                            gstRate: gstVal != null && !isNaN(gstVal) ? gstVal : 0,
                            category_id: resolvedCatId,
                            category: catName,
                            barcode: String(barcodeVal),
                            image: resolveProductImage({
                                ...p,
                                name: formattedName,
                                category: catName,
                            }),
                            discount: Number(p.discount || p.discount_amount || 0),
                            stock: stockVal,
                            isInStock: inStock,
                            hasStoreInventory: hasStoreInv,
                            isActive: isActiveProduct,
                            status: !isActiveProduct ? 'Inactive' : (inStock ? 'In Stock' : 'Out of Stock'),
                        };
                    })
                    .filter(p => p.hasStoreInventory && Number(p.store_id) === Number(activeStoreId));

                if (requestId !== catalogRequestIdRef.current) return;
                console.info('[Billing Stock]', {
                    activeStoreId,
                    invLoaded,
                    inventoryMapInStock: inStockForStore,
                    mappedTotal: mapped.length,
                    mappedInStock: mapped.filter(m => m.isInStock).length,
                });
                if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                    setOfflineMode(false);
                }
                setProducts(mapped);
            } else {
                if (requestId !== catalogRequestIdRef.current) return;
                if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                    setOfflineMode(false);
                }
                setProducts([]);
            }
        } catch (err) {
            if (requestId !== catalogRequestIdRef.current) return;
            console.error('[Billing] Live products API error:', err);
            const status = err?.status ?? err?.response?.status;
            // 401 is handled globally by the axios interceptor (token refresh / redirect to login).
            // Do not surface a raw 401 banner to the user.
            if (status === 401) {
                setProductsError(null);
                setProducts([]);
                return;
            }
            const errMsg = toReadableErrorText(err?.response?.data?.detail)
                || toReadableErrorText(err?.response?.data?.message)
                || toReadableErrorText(err?.response?.data)
                || toReadableErrorText(err?.message)
                || 'Error connecting to live product catalog';
            setProductsError(errMsg);
            setProducts([]);
        } finally {
            if (catalogInFlightKeyRef.current === inFlightKey) {
                catalogInFlightKeyRef.current = null;
            }
            if (requestId === catalogRequestIdRef.current) {
                setProductsLoading(false);
            }
        }
    }, [selectedStoreId]);

    useEffect(() => {
        loadProducts();
    }, [loadProducts]);

    // Automatically reflect category and product changes from backend when window/tab regains focus
    useEffect(() => {
        const handleRefreshOnFocus = () => {
            if (document.visibilityState === 'visible' && Date.now() - lastCatalogFetchRef.current > 3000) {
                loadProducts();
            }
        };
        window.addEventListener('focus', handleRefreshOnFocus);
        document.addEventListener('visibilitychange', handleRefreshOnFocus);
        return () => {
            window.removeEventListener('focus', handleRefreshOnFocus);
            document.removeEventListener('visibilitychange', handleRefreshOnFocus);
        };
    }, [loadProducts]);

    const dynamicCategories = useMemo(() => {
        return [
            { id: SELECT_CATEGORY_VALUE, name: 'Active & In Stock' },
            { id: 'all', name: 'All Categories' },
            ...categories.map(c => ({ id: String(c.id), name: c.name })),
        ];
    }, [categories]);

    const filteredProducts = useMemo(() => {
        const activeStoreNum = Number(selectedStoreId) || Number(getActiveStoreId());
        if (!Number.isInteger(activeStoreNum) || activeStoreNum <= 0) return [];

        const query = (searchQuery || '').trim().toLowerCase();
        // 'all' or a specific category shows all products belonging to this store (inactive/out-of-stock rendered disabled);
        // null ("Select Category" default POS view) shows ONLY active + available_stock > 0 products in this store.
        const isAll = selectedCategory === 'all';
        const isAvailableProduct = (p) =>
            p &&
            Number(p.store_id) === activeStoreNum &&
            p.hasStoreInventory === true &&
            p.isActive === true &&
            p.isInStock === true &&
            Number(p.stock) > 0 &&
            !isProductOutOfStock(p);

        return products
            .filter(p => {
                const storeMatches =
                    Number(p?.store_id) === activeStoreNum &&
                    p?.hasStoreInventory === true;
                if (!storeMatches) return false;
                const catMatches = !selectedCategory || isAll || (p.category_id != null && Number(p.category_id) === Number(selectedCategory));
                const statusMatches = selectedCategory != null || isAvailableProduct(p);
                const nameMatches = p.name && p.name.toLowerCase().includes(query);
                const barcodeMatches = p.barcode && String(p.barcode).toLowerCase().includes(query);
                const skuMatches = p.sku && String(p.sku).toLowerCase().includes(query);
                const idMatches = p.id && String(p.id).includes(query);
                return catMatches && statusMatches && (!query || nameMatches || barcodeMatches || skuMatches || idMatches);
            })
            .sort((a, b) => {
                const aOut = isProductOutOfStock(a) || (a.stock != null && Number(a.stock) <= 0);
                const bOut = isProductOutOfStock(b) || (b.stock != null && Number(b.stock) <= 0);
                if (aOut === bOut) return 0;
                return aOut ? 1 : -1;
            });
    }, [products, selectedCategory, searchQuery, selectedStoreId]);

    const handleScanner = (e) => {
        setScannerValue(e.target.value);
    };

    const handleScanSubmit = async (codeToScan) => {
        const scanCode = codeToScan !== undefined ? codeToScan : scannerValue;
        if (scanProcessingRef.current) {
            // Queue rapid repeat scans instead of dropping them
            if (String(scanCode ?? '').trim()) scanQueueRef.current.push(scanCode);
            return;
        }
        scanProcessingRef.current = true;
        try {
        const rawBarcode = String(scanCode).trim();
        if (!rawBarcode) return;
        const val = rawBarcode.toLowerCase();
        setApiError('');

        // 1. Call backend POST /api/v1/billing/cart/scan first
        try {
            let serverRes;
            try {
                serverRes = await scanCartItem({
                    barcode: rawBarcode,
                    quantity: 1,
                    store_id: selectedStoreId,
                });
            } catch (scanErr) {
                if (isStoreCartMismatchError(scanErr)) {
                    await resyncLocalCartToStore(selectedStoreId, cart, selectedCustomer, scanErr);
                    serverRes = await scanCartItem({
                        barcode: rawBarcode,
                        quantity: 1,
                        store_id: selectedStoreId,
                    });
                } else {
                    throw scanErr;
                }
            }
            const serverItems = serverRes?.items || serverRes?.cart?.items || serverRes?.data?.items;
            if (Array.isArray(serverItems) && serverItems.length > 0) {
                // Only active + in-stock products belonging to this store (i.e. in the
                // store-scoped products list with positive stock) may be added via scan
                const validItems = serverItems.filter(it => {
                    const scannedProduct = products.find(p => String(p.id) === String(it.product_id || it.id));
                    return scannedProduct
                        && scannedProduct.isActive !== false
                        && Number(scannedProduct.stock) > 0
                        && !isProductOutOfStock(scannedProduct);
                });
                if (validItems.length > 0) {
                    syncCartWithServer(validItems);
                    setIsOrderPanelOpen(true);
                }
                setServerCart(serverRes?.cart || serverRes);
                setScannerValue('');
                setManualBarcodeInput('');
                const matchedItem = validItems.find(it =>
                    String(it?.barcode || '').toLowerCase() === val
                ) || validItems[validItems.length - 1] || serverItems[serverItems.length - 1];
                if (validItems.length > 0) {
                    setLastScanned({
                        barcode: rawBarcode,
                        name: matchedItem?.product_name || matchedItem?.name || rawBarcode,
                        success: true,
                    });
                } else {
                    setLastScanned({
                        barcode: rawBarcode,
                        name: matchedItem?.product_name || matchedItem?.name || rawBarcode,
                        success: false,
                        error: `Product is inactive or out of stock ${selectedStorePlace}.`,
                    });
                }
                return;
            }
            if (serverRes) {
                try {
                    const freshCart = await getCart(selectedStoreId);
                    if (freshCart?.items && freshCart.items.length > 0) {
                        syncCartWithServer(freshCart.items);
                        setServerCart(freshCart);
                    }
                } catch (_) { }
                setScannerValue('');
                setManualBarcodeInput('');
                setLastScanned({
                    barcode: rawBarcode,
                    name: serverRes?.product_name || serverRes?.name || rawBarcode,
                    success: true,
                });
                setIsOrderPanelOpen(true);
                return;
            }
        } catch (err) {
            const status = err?.status ?? err?.response?.status;
            // Surface backend business/validation errors (e.g., 400/409/422 out of stock or inactive)
            if (status && status !== 404 && status !== 405 && status !== 501) {
                setScannerValue('');
                setManualBarcodeInput('');
                setLastScanned({
                    barcode: rawBarcode,
                    error: replaceStoreIdMentions(err?.message, selectedStoreActualName) || 'Unable to scan barcode into cart',
                    success: false,
                });
                return;
            }
        }

        // 2. Fallback to local catalog resolution only when /billing/cart/scan is unavailable or 404
        const activeStoreNum = Number(selectedStoreId) || Number(getActiveStoreId());
        const product = products.find(p =>
            Number(p.store_id) === activeStoreNum &&
            p.hasStoreInventory === true &&
            (
                String(p.barcode).toLowerCase() === val ||
                String(p.sku || '').toLowerCase() === val ||
                String(p.id).toLowerCase() === val ||
                p.name.toLowerCase().includes(val)
            )
        );
        if (product) {
            const avail = product.stock != null ? Number(product.stock) : 0;
            if (product.isActive === false || isProductOutOfStock(product) || avail <= 0) {
                setScannerValue('');
                setManualBarcodeInput('');
                setLastScanned({
                    barcode: rawBarcode,
                    error: `"${product.name}" is ${product.isActive === false || product.status === 'Inactive' ? 'Inactive' : 'Out of Stock'} ${selectedStorePlace}`,
                    success: false,
                });
                return;
            }
            addToCart(product);
            setScannerValue('');
            setManualBarcodeInput('');
            setLastScanned({ barcode: product.barcode || rawBarcode, name: product.name, success: true });
        } else {
            setScannerValue('');
            setManualBarcodeInput('');
            setLastScanned({ barcode: rawBarcode, error: 'Product with this barcode not found in catalog', success: false });
        }
        } finally {
            scanProcessingRef.current = false;
            barcodeInputRef.current?.focus();
            const nextScan = scanQueueRef.current.shift();
            if (nextScan !== undefined) handleScanSubmit(nextScan);
        }
    };

    // Global HID scanner capture: USB scanners act as keyboards typing very fast
    // followed by Enter. The barcode input lives in a modal that is closed during
    // normal billing, so without this the keystrokes land on the page body/search
    // box and are lost (scanner works in Notepad because a text field has focus).
    // Capture rapid key bursts ending in Enter from anywhere outside form fields;
    // slow human typing does not accumulate (gap > 100ms resets the buffer).
    useEffect(() => {
        const onScanKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target;
            const tagName = target?.tagName;
            if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || target?.isContentEditable) return;

            const now = Date.now();
            if (now - scanLastKeyTimeRef.current > 100) scanBufferRef.current = '';
            scanLastKeyTimeRef.current = now;

            if (e.key === 'Enter') {
                const scannedCode = scanBufferRef.current.trim();
                scanBufferRef.current = '';
                if (scannedCode) {
                    e.preventDefault();
                    handleScanSubmit(scannedCode);
                }
                return;
            }
            if (e.key && e.key.length === 1) {
                scanBufferRef.current += e.key;
            }
        };
        document.addEventListener('keydown', onScanKeyDown);
        return () => document.removeEventListener('keydown', onScanKeyDown);
    });

    // Auto-dismiss scanned notice after 4 seconds
    useEffect(() => {
        if (lastScanned) {
            const timer = setTimeout(() => setLastScanned(null), 4000);
            return () => clearTimeout(timer);
        }
    }, [lastScanned]);

    const extractCartApiMessage = (err) => (
        toReadableErrorText(err?.response?.data?.detail)
        || toReadableErrorText(err?.response?.data?.message)
        || toReadableErrorText(err?.response?.data)
        || toReadableErrorText(err?.message)
        || ''
    );

    const isStoreCartMismatchError = useCallback((err) => {
        const msg = extractCartApiMessage(err);
        return /belongs to store\s*\d+|active cart.*store/i.test(msg);
    }, []);

    const forceClearServerCartForStore = useCallback(async (targetStoreId, errHint = null) => {
        const numericTarget = Number(targetStoreId);
        const msg = extractCartApiMessage(errHint);
        const conflictMatch = msg.match(/belongs to store\s*(\d+)/i);
        const conflictStoreId = conflictMatch ? Number(conflictMatch[1]) : null;

        let cleared = false;
        if (Number.isFinite(numericTarget) && numericTarget > 0) {
            try {
                await clearCart(numericTarget, { force: true });
                cleared = true;
            } catch (_) { /* try fallback below */ }
        }
        if (!cleared && Number.isFinite(conflictStoreId) && conflictStoreId > 0) {
            try {
                await clearCart(conflictStoreId, { force: true });
                cleared = true;
            } catch (_) { /* ignore */ }
        }
        if (Number.isFinite(numericTarget) && numericTarget > 0) {
            try {
                await removeCartCustomer(numericTarget, { force: true });
            } catch (_) { /* ignore */ }
        }
        return cleared;
    }, []);

    const resyncLocalCartToStore = useCallback(async (targetStoreId, itemsToSync = [], customerToSync = null, errHint = null) => {
        const numericTarget = Number(targetStoreId);
        if (!Number.isFinite(numericTarget) || numericTarget <= 0) return null;
        await forceClearServerCartForStore(numericTarget, errHint);
        let latestCart = null;
        for (const item of itemsToSync) {
            latestCart = await addCartItem({
                product_id: item.id,
                quantity: Number(item.qty) || 1,
                unit_price: Number(item.price) || 0,
                discount: Number(item.discountPerItem) || 0,
                store_id: numericTarget,
            });
        }
        const custId = customerToSync?.id || customerToSync?.backendId;
        if (custId && itemsToSync.length > 0) {
            try {
                latestCart = await setCartCustomer({ customer_id: custId, store_id: numericTarget });
            } catch (_) { /* non-blocking customer re-attach */ }
        }
        return latestCart;
    }, [forceClearServerCartForStore]);

    // ── Fetch cart from server on mount; skip hydrate after store switch ─────
    useEffect(() => {
        let cancelled = false;
        const fetchCart = async () => {
            const currentStore = selectedStoreId != null ? String(selectedStoreId) : '';
            let lastStore = '';
            let forceEmpty = false;
            try {
                lastStore = sessionStorage.getItem(POS_LAST_STORE_KEY) || '';
                forceEmpty = sessionStorage.getItem(POS_FORCE_EMPTY_CART_KEY) === '1';
                if (forceEmpty) sessionStorage.removeItem(POS_FORCE_EMPTY_CART_KEY);
            } catch (_) { /* ignore */ }

            // Detect store switch across remounts (header store change remounts Outlet)
            const storeChangedAcrossRemount = Boolean(
                currentStore
                && lastStore
                && lastStore !== currentStore
            );

            if (skipCartHydrateRef.current || forceEmpty || storeChangedAcrossRemount) {
                skipCartHydrateRef.current = false;
                if ((forceEmpty || storeChangedAcrossRemount) && currentStore) {
                    let clearOk = true;
                    try {
                        await clearCart(Number(currentStore), { force: true });
                    } catch (err) {
                        console.warn('[Billing] clearCart on remount failed:', err?.message);
                        clearOk = await forceClearServerCartForStore(Number(currentStore), err);
                    }
                    try {
                        await removeCartCustomer(Number(currentStore), { force: true });
                    } catch (err) {
                        console.warn('[Billing] removeCartCustomer on remount failed:', err?.message);
                    }
                    if (!clearOk) {
                        // Reconcile with backend instead of wiping
                        try {
                            const data = await getCart(Number(currentStore));
                            if (!cancelled) {
                                const cartStoreId = data?.store_id ?? data?.storeId ?? null;
                                if (cartStoreId != null && Number(cartStoreId) !== Number(currentStore)) {
                                    await forceClearServerCartForStore(Number(cartStoreId));
                                    resetCurrentOrderFormState();
                                } else {
                                    setServerCart(data);
                                    if (data?.items && data.items.length > 0) {
                                        syncCartWithServer(data.items);
                                    } else {
                                        setCart([]);
                                        setServerCart(data);
                                    }
                                }
                            }
                        } catch (err) {
                            console.warn('[Billing] getCart reconciliation failed:', err?.message);
                            if (!cancelled) setApiError(replaceStoreIdMentions(err?.message, selectedStoreActualName) || 'Failed to reconcile cart with backend');
                        }
                        storeSwitchInProgressRef.current = false;
                        return;
                    }
                    if (!cancelled) resetCurrentOrderFormState();
                }
                try {
                    if (currentStore) sessionStorage.setItem(POS_LAST_STORE_KEY, currentStore);
                } catch (_) { /* ignore */ }
                if (!cancelled) {
                    setCart([]);
                    setServerCart(null);
                    setCartLoading(false);
                }
                return;
            }

            setCartLoading(true);
            try {
                const data = await getCart(selectedStoreId);
                if (cancelled) return;
                const cartStoreId = data?.store_id ?? data?.storeId ?? null;
                if (cartStoreId != null && selectedStoreId && Number(cartStoreId) !== Number(selectedStoreId)) {
                    // Backend cart belongs to a different store than the active one — force-clear it so this store starts clean
                    await forceClearServerCartForStore(Number(selectedStoreId));
                    try { await clearCart(Number(cartStoreId), { force: true }); } catch (_) { /* ignore */ }
                    resetCurrentOrderFormState();
                    try {
                        if (currentStore) sessionStorage.setItem(POS_LAST_STORE_KEY, currentStore);
                    } catch (_) { /* ignore */ }
                    return;
                }
                setServerCart(data);
                setOfflineMode(false);
                if (Array.isArray(data?.items) && data.items.length > 0) {
                    syncCartWithServer(data.items);
                } else {
                    setCart([]);
                }
                // Restore existing pending UPI order from backend cart response (strictly matching active store)
                const resolvedCartStoreId = Number(selectedStoreId) || getActiveStoreId();
                const cartStoreMatches = data?.store_id == null || (resolvedCartStoreId && Number(data.store_id) === Number(resolvedCartStoreId));
                if (data?.pending_order_id && cartStoreMatches) {
                    const poId = Number(data.pending_order_id);
                    const restoredBase = {
                        order_id: poId,
                        order_number: data.pending_order_number || null,
                        store_id: data?.store_id != null ? Number(data.store_id) : resolvedCartStoreId,
                        payment_id: data.payment_id,
                    };
                    setPaymentMode('UPI');
                    pendingOrderRef.current = restoredBase;
                    setPendingOrder(restoredBase);
                    // Fetch actual QR data from payments API (backend does not guarantee qr fields in cart)
                    try {
                        const qrRes = await getQrPayload(poId, { mode: 'json' });
                        if (!cancelled && qrRes) {
                            const updatedPo = {
                                ...restoredBase,
                                total_amount: qrRes.amount ?? restoredBase?.total_amount,
                                upi_id: qrRes.upi_id ?? restoredBase?.upi_id,
                                qr_payload: qrRes.qr_payload,
                                qr_code_base64: qrRes.qr_code_base64,
                            };
                            const nextQr = {
                                order_id: poId,
                                upi_id: qrRes.upi_id,
                                amount: qrRes.amount,
                                qr_payload: qrRes.qr_payload,
                                qr_code_base64: qrRes.qr_code_base64,
                            };
                            pendingOrderRef.current = updatedPo;
                            qrDataRef.current = nextQr;
                            setPendingOrder(updatedPo);
                            setQrData(nextQr);
                        }
                    } catch (qrErr) {
                        console.warn('[Billing] Failed to restore UPI QR:', qrErr?.message);
                        if (!cancelled) setApiError(qrErr?.message || 'Failed to restore UPI QR code');
                    }
                }
                try {
                    if (currentStore) sessionStorage.setItem(POS_LAST_STORE_KEY, currentStore);
                } catch (_) { /* ignore */ }
            } catch (err) {
                if (cancelled) return;
                if (isStoreCartMismatchError(err) && selectedStoreId) {
                    await forceClearServerCartForStore(Number(selectedStoreId), err);
                    resetCurrentOrderFormState();
                    try {
                        if (currentStore) sessionStorage.setItem(POS_LAST_STORE_KEY, currentStore);
                    } catch (_) { /* ignore */ }
                    return;
                }
                console.warn('[Billing] getCart failed — retaining local cart:', err.message);
                setOfflineMode(isNetworkUnavailableError(err));
            } finally {
                if (!cancelled) setCartLoading(false);
            }
        };
        fetchCart();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedStoreId]);
    // ────────────────────────────────────────────────────────────────────────

    // ── Auto-validate server cart stock when cart items change or Current Order opens ──
    const cartValidationKey = useMemo(
        () => cart.map(i => `${i.id}:${i.qty}`).join(','),
        [cart]
    );

    useEffect(() => {
        if (cart.length === 0) {
            setStockValidation({ status: 'idle', message: '', shortages: [] });
            return;
        }
        if (cartLoading) return;
        const timer = setTimeout(() => {
            runValidateCartStock(selectedStoreId, { autoClear: true });
        }, 450);
        return () => clearTimeout(timer);
    }, [cartValidationKey, cart.length, cartLoading, selectedStoreId, isOrderPanelOpen, runValidateCartStock]);

    const syncCartWithServer = useCallback((responseItems) => {
        // Only merge if server provides valid item list; never clear cart on empty array
        if (!responseItems || responseItems.length === 0) return;
        setCart(prev => {
            return responseItems.map(serverItem => {
                const existing = prev.find(i => i.id === serverItem.product_id) ||
                    products.find(p => p.id === serverItem.product_id);
                const rawName = serverItem.product_name || existing?.name;
                const formattedName = formatSystematicProductName(rawName, serverItem.product_id);
                const resolvedImage = resolveProductImage(existing || { id: serverItem.product_id, name: formattedName, image: existing?.image });
                return {
                    id: serverItem.product_id,
                    name: formattedName,
                    sku: serverItem.sku || existing?.sku || '',
                    hsn: serverItem.hsn_code || existing?.hsn || '',
                    qty: parseInt(serverItem.quantity, 10),
                    price: parseFloat(serverItem.unit_price),
                    discountPerItem: parseFloat(serverItem.discount || 0),
                    gstRate: (serverItem.gst_rate ?? serverItem.tax_rate) != null
                        ? parseFloat(serverItem.gst_rate ?? serverItem.tax_rate)
                        : (existing?.gstRate != null ? Number(existing.gstRate) : 18),
                    gstAmount: parseFloat(serverItem.gst_amount || 0),
                    cgstAmount: parseFloat(serverItem.cgst_amount || 0),
                    sgstAmount: parseFloat(serverItem.sgst_amount || 0),
                    igstAmount: parseFloat(serverItem.igst_amount || 0),
                    totalAmount: parseFloat(serverItem.total_amount || 0),
                    image: resolvedImage,
                    category: existing?.category || 'Uncategorized',
                    stock: existing?.stock ?? 0,
                    isInStock: existing?.isInStock,
                };
            });
        });
    }, [products]);

    // Auto-dismiss quantity limit warning after 3 seconds
    const showQtyLimitWarning = useCallback((productName) => {
        setQtyLimitWarning(`"${productName}" has reached the maximum limit of ${MAX_QTY} units per item.`);
        setTimeout(() => setQtyLimitWarning(''), 3000);
    }, []);

    const addToCart = useCallback(async (product) => {
        setApiError(''); // Clear any previous error banner

        // ── Enforce strict store match, active status & backend stock limits ─
        const activeStoreNum = Number(selectedStoreId) || Number(getActiveStoreId());
        if (!product || !Number.isInteger(activeStoreNum) || activeStoreNum <= 0) {
            setApiError('Select a store before adding items to the cart.');
            return;
        }
        if (Number(product.store_id) !== activeStoreNum || product.hasStoreInventory !== true) {
            setApiError(`"${product.name || 'Product'}" is not stocked ${selectedStorePlace}.`);
            return;
        }
        const availableStock = product.stock != null ? Number(product.stock) : 0;
        if (product.isActive === false || product.is_active === false || product.status === 'Inactive') {
            setStockWarning(`"${product.name}" is currently Inactive ${selectedStorePlace} and cannot be billed.`);
            setTimeout(() => setStockWarning(''), 3000);
            return;
        }
        if (isProductOutOfStock(product) || availableStock <= 0) {
            showStockWarning(product.name, 0);
            return;
        }
        const existingItem = cart.find(i => i.id === product.id);
        const currentQty = existingItem?.qty ?? 0;
        if (currentQty >= availableStock) {
            showStockWarning(product.name, availableStock);
            return;
        }
        if (currentQty >= MAX_QTY) {
            showQtyLimitWarning(product.name);
            return; // Block add — already at limit
        }

        // Open Current Order panel only after product passes strict store & stock checks
        setIsOrderPanelOpen(true);
        // ─────────────────────────────────────────────────────────────────────

        const prevCartSnapshot = cart;
        const formattedName = formatSystematicProductName(product.name, product.id);
        const resolvedImg = resolveProductImage({ ...product, name: formattedName });
        const nextCartSnapshot = existingItem
            ? prevCartSnapshot.map(i => i.id === product.id ? { ...i, qty: i.qty + 1, stock: availableStock, unsynced: true } : i)
            : [...prevCartSnapshot, { ...product, name: formattedName, image: resolvedImg, qty: 1, stock: availableStock, discountPerItem: product.discount || 0, unsynced: true }];

        // Optimistic local update first — instant UI feedback regardless of API status
        setCart(nextCartSnapshot);

        setAddingItemId(product.id);

        // Always try the API — offlineMode doesn't block calls, it's just a display hint
        try {
            const payload = {
                product_id: product.id,
                quantity: currentQty + 1,
                unit_price: product.price,
                discount: product.discount || 0,
                store_id: selectedStoreId,
            };

            let response;
            if (existingItem) {
                response = await updateCartItem(payload);
            } else {
                response = await addCartItem(payload);
            }
            if (response) {
                setServerCart(response);
                setOfflineMode(false); // API works — go back online
                if (response?.items) syncCartWithServer(response.items);
            }
        } catch (err) {
            console.warn('[Billing] cart API error:', err.message);
            if (isStoreCartMismatchError(err)) {
                try {
                    const synced = await resyncLocalCartToStore(selectedStoreId, nextCartSnapshot, selectedCustomer, err);
                    if (synced) {
                        setServerCart(synced);
                        setOfflineMode(false);
                        if (synced?.items) syncCartWithServer(synced.items);
                    }
                } catch (syncErr) {
                    setCart(prevCartSnapshot);
                    setApiError(replaceStoreIdMentions(extractCartApiMessage(syncErr) || err?.message, selectedStoreActualName));
                }
            } else if (isNetworkUnavailableError(err)) {
                setOfflineMode(true);
            } else {
                setCart(prevCartSnapshot);
                const readableMsg = replaceStoreIdMentions(extractCartApiMessage(err), selectedStoreActualName) || 'Failed to update cart item';
                setApiError(readableMsg);
                if (/out of stock|insufficient stock|inactive/i.test(readableMsg)) {
                    clearInventoryCache();
                    clearProductCache();
                    loadProducts();
                }
            }
        }

        setAddingItemId(null);
    }, [cart, selectedStoreId, selectedCustomer, selectedStoreActualName, selectedStorePlace, syncCartWithServer, showQtyLimitWarning, showStockWarning, isStoreCartMismatchError, resyncLocalCartToStore, loadProducts]);

    const removeFromCart = useCallback(async (id) => {
        setApiError(''); // Clear error banner on cart modification
        const prevCartSnapshot = cart;
        const nextCartSnapshot = prevCartSnapshot.filter(i => i.id !== id);
        // Optimistic local removal — instant UI feedback
        setCart(nextCartSnapshot);

        // Always try the API
        try {
            const response = await removeCartItem(id, selectedStoreId);
            if (response) {
                setServerCart(response);
                setOfflineMode(false);
                if (response?.items) syncCartWithServer(response.items);
            }
        } catch (err) {
            console.warn('[Billing] removeCartItem API error:', err.message);
            if (isStoreCartMismatchError(err)) {
                try {
                    const synced = await resyncLocalCartToStore(selectedStoreId, nextCartSnapshot, selectedCustomer, err);
                    setServerCart(synced);
                    setOfflineMode(false);
                    if (synced?.items) syncCartWithServer(synced.items);
                } catch (syncErr) {
                    setCart(prevCartSnapshot);
                    setApiError(replaceStoreIdMentions(extractCartApiMessage(syncErr) || err?.message, selectedStoreActualName));
                }
            } else if (isNetworkUnavailableError(err)) {
                setOfflineMode(true);
            } else {
                setCart(prevCartSnapshot);
                setApiError(replaceStoreIdMentions(extractCartApiMessage(err), selectedStoreActualName) || 'Failed to remove item from cart');
            }
        }
    }, [cart, selectedStoreId, selectedCustomer, selectedStoreActualName, syncCartWithServer, isStoreCartMismatchError, resyncLocalCartToStore]);

    const updateQty = useCallback(async (id, delta) => {
        setApiError(''); // Clear error banner on quantity change
        const item = cart.find(i => i.id === id);
        if (!item) return;
        const newQty = item.qty + delta;
        if (newQty <= 0) {
            return removeFromCart(id);
        }

        // ── Enforce backend stock & per-item quantity limits on increment ────
        const catalogProduct = products.find(p => Number(p.id) === Number(id));
        const availableStock = catalogProduct?.stock != null
            ? Number(catalogProduct.stock)
            : (item.stock != null ? Number(item.stock) : 0);
        if (delta > 0) {
            if (availableStock <= 0 || (catalogProduct && (catalogProduct.isActive === false || isProductOutOfStock(catalogProduct)))) {
                showStockWarning(item.name, 0);
                return;
            }
            if (newQty > availableStock) {
                showStockWarning(item.name, availableStock);
                return;
            }
            if (newQty > MAX_QTY) {
                showQtyLimitWarning(item.name);
                return; // Block increment — already at limit
            }
        }
        // ─────────────────────────────────────────────────────────────────────

        const prevCartSnapshot = cart;
        const nextCartSnapshot = prevCartSnapshot.map(i => i.id === id ? { ...i, qty: newQty, stock: availableStock, unsynced: true } : i);
        // Optimistic local update
        setCart(nextCartSnapshot);

        // Always try the API
        try {
            const payload = {
                product_id: item.id,
                quantity: newQty,
                unit_price: item.price,
                discount: item.discountPerItem ?? 0,
                store_id: selectedStoreId,
            };

            const response = await updateCartItem(payload);
            if (response) {
                setServerCart(response);
                setOfflineMode(false);
                if (response?.items) syncCartWithServer(response.items);
            }
        } catch (err) {
            console.warn('[Billing] updateCartItem API error:', err.message);
            if (isStoreCartMismatchError(err)) {
                try {
                    const synced = await resyncLocalCartToStore(selectedStoreId, nextCartSnapshot, selectedCustomer, err);
                    if (synced) {
                        setServerCart(synced);
                        setOfflineMode(false);
                        if (synced?.items) syncCartWithServer(synced.items);
                    }
                } catch (syncErr) {
                    setCart(prevCartSnapshot);
                    setApiError(replaceStoreIdMentions(extractCartApiMessage(syncErr) || err?.message, selectedStoreActualName));
                }
            } else if (isNetworkUnavailableError(err)) {
                setOfflineMode(true);
            } else {
                setCart(prevCartSnapshot);
                const readableMsg = replaceStoreIdMentions(extractCartApiMessage(err), selectedStoreActualName) || 'Failed to update quantity';
                setApiError(readableMsg);
                if (/out of stock|insufficient stock|inactive/i.test(readableMsg)) {
                    clearInventoryCache();
                    clearProductCache();
                    loadProducts();
                }
            }
        }
    }, [cart, products, selectedStoreId, selectedCustomer, selectedStoreActualName, removeFromCart, syncCartWithServer, showQtyLimitWarning, showStockWarning, isStoreCartMismatchError, resyncLocalCartToStore, loadProducts]);

    const totals = useMemo(() => {
        // Compute subtotal from cart items directly (pure taxable amount, no GST added per item)
        let subtotal = 0;
        cart.forEach(item => {
            const base = (item.price - (item.discountPerItem || 0)) * item.qty;
            subtotal += base;
        });

        let discountAmount = 0;
        if (billDiscount > 0) {
            discountAmount = discountType === 'percentage'
                ? (subtotal * billDiscount) / 100
                : Number(billDiscount);
            discountAmount = Math.min(discountAmount, subtotal);
        }

        const discountedTaxable = Math.max(0, subtotal - discountAmount);

        // Loyalty points discount calculation (10 pts = ₹1.00 store discount)
        let loyaltyDiscountVal = 0;
        if (loyaltyRedeemApplied && loyaltyPointsRedeemed > 0) {
            loyaltyDiscountVal = Math.min(Math.round(loyaltyPointsRedeemed * 0.10 * 100) / 100, discountedTaxable);
        }
        const finalTaxable = Math.max(0, discountedTaxable - loyaltyDiscountVal);

        // Inter-State vs Intra-State detection based on store & customer GSTIN
        const storeGstin = String(effectiveBranding?.gstin || '').trim().toUpperCase();
        const custGstin = String(customer.gstin || selectedCustomer?.gstin || '').trim().toUpperCase();
        const isInterState = Boolean(
            storeGstin.length >= 2 &&
            custGstin.length >= 2 &&
            /^\d{2}/.test(storeGstin) &&
            /^\d{2}/.test(custGstin) &&
            storeGstin.slice(0, 2) !== custGstin.slice(0, 2)
        );

        // Statutory GST calculation:
        // Apportion bill-level discount proportionally across line items to obtain line taxable,
        // then calculate item statutory GST per line (or apply billGstRate override if manually set).
        const discountRatio = subtotal > 0 ? (finalTaxable / subtotal) : 1;
        let totalGST = 0;
        const lineTaxDetails = cart.map(item => {
            const lineBase = (item.price - (item.discountPerItem || 0)) * item.qty;
            const lineEffectiveTaxable = Math.round(lineBase * discountRatio * 100) / 100;
            const itemStatutoryRate = Number(item.gstRate ?? (item.tax_rate ?? (item.gst_rate ?? 18)));
            const appliedRate = (billGstRate !== null && billGstRate !== undefined && billGstRate !== 'auto')
                ? Number(billGstRate)
                : itemStatutoryRate;
            const lineGst = Math.round(((lineEffectiveTaxable * appliedRate) / 100) * 100) / 100;
            totalGST += lineGst;
            return {
                id: item.id,
                name: item.name,
                appliedRate,
                taxable: lineEffectiveTaxable,
                gst: lineGst,
            };
        });

        totalGST = Math.round(totalGST * 100) / 100;
        const cgstAmount = isInterState ? 0 : Math.round((totalGST / 2) * 100) / 100;
        const sgstAmount = isInterState ? 0 : Math.round((totalGST - cgstAmount) * 100) / 100;
        const igstAmount = isInterState ? totalGST : 0;

        const effectiveRate = finalTaxable > 0
            ? Math.round(((totalGST / finalTaxable) * 100) * 10) / 10
            : (billGstRate !== 'auto' && billGstRate != null ? Number(billGstRate) : 18);
        const grossTotal = Math.round((finalTaxable + totalGST) * 100) / 100;

        // Credit note tender (payment instrument - reduces amount payable without distorting GST)
        const creditNoteAmount = creditNoteData
            ? Math.min(Number(creditNoteData.applicable_amount || creditNoteData.amount || 0), grossTotal)
            : 0;
        const netPayable = Math.max(0, Math.round((grossTotal - creditNoteAmount) * 100) / 100);

        return {
            subtotal,
            taxable: finalTaxable,
            totalGST,
            cgstAmount,
            sgstAmount,
            igstAmount,
            isInterState,
            sameState: !isInterState,
            discountAmount,
            loyaltyDiscount: loyaltyDiscountVal,
            gstRate: effectiveRate,
            isItemWiseGst: billGstRate === null || billGstRate === 'auto' || billGstRate === undefined,
            grandTotal: grossTotal,
            creditNoteApplied: creditNoteAmount,
            netPayable,
            lineTaxDetails,
        };
    }, [cart, billDiscount, discountType, billGstRate, effectiveBranding?.gstin, customer.gstin, selectedCustomer?.gstin, loyaltyRedeemApplied, loyaltyPointsRedeemed, creditNoteData]);

    // ── Live Billing Preview (POST /api/v1/billing/preview) ─────────────────
    useEffect(() => {
        // Clear any stale preview from the previous cart state immediately so
        // summaryTotals & activePayableAmount never lag behind by 350ms.
        setBillingPreview(null);
        if (cart.length === 0) {
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await previewBilling({
                    store_id: selectedStoreId,
                    customer_id: selectedCustomer?.id || selectedCustomer?.backendId || null,
                    same_state: totals.sameState !== false,
                    discount_amount: totals.discountAmount || 0,
                    coupon_code: discountApplied && couponCode.trim() ? couponCode.trim() : null,
                    items: cart.map(item => ({
                        product_id: Number(item.id),
                        variant_id: item.variant_id || null,
                        quantity: Number(item.qty) || 1,
                        unit_price: Number(item.price) || 0,
                        discount: Number(item.discountPerItem || 0) * (Number(item.qty) || 1),
                    })),
                });
                if (!cancelled && res) {
                    setBillingPreview(res);
                }
            } catch (_) {
                if (!cancelled) setBillingPreview(null);
            }
        }, 350);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [
        cart,
        selectedStoreId,
        selectedCustomer?.id,
        selectedCustomer?.backendId,
        totals.sameState,
        totals.discountAmount,
        discountApplied,
        couponCode,
        isOrderPanelOpen,
    ]);

    const summaryTotals = useMemo(() => {
        if (billGstRate !== 'auto' || !billingPreview || loyaltyRedeemApplied || creditNoteData) {
            return totals;
        }
        const numOr = (val, fallback) => {
            const n = Number(val);
            return val != null && Number.isFinite(n) ? n : fallback;
        };
        const srvSubtotal = numOr(billingPreview.subtotal ?? billingPreview.sub_total, totals.subtotal);
        const srvDiscount = numOr(billingPreview.discount_amount ?? billingPreview.discount, totals.discountAmount);
        const srvTaxable = numOr(billingPreview.taxable_amount ?? billingPreview.taxable_value ?? billingPreview.taxable, totals.taxable);
        const srvCgst = numOr(billingPreview.cgst_amount ?? billingPreview.cgst, totals.cgstAmount);
        const srvSgst = numOr(billingPreview.sgst_amount ?? billingPreview.sgst, totals.sgstAmount);
        const srvIgst = numOr(billingPreview.igst_amount ?? billingPreview.igst, totals.igstAmount);
        const srvGst = numOr(
            billingPreview.total_gst ?? billingPreview.gst_amount ?? billingPreview.tax_amount ?? billingPreview.total_tax,
            totals.totalGST
        );
        const srvGrand = numOr(
            billingPreview.grand_total ?? billingPreview.total_amount ?? billingPreview.net_total ?? billingPreview.total,
            totals.grandTotal
        );
        return {
            ...totals,
            subtotal: srvSubtotal,
            discountAmount: srvDiscount,
            taxable: srvTaxable,
            cgstAmount: srvCgst,
            sgstAmount: srvSgst,
            igstAmount: srvIgst,
            totalGST: srvGst,
            grandTotal: srvGrand,
            netPayable: Math.max(0, Math.round((srvGrand - (totals.creditNoteApplied || 0)) * 100) / 100),
        };
    }, [billGstRate, billingPreview, loyaltyRedeemApplied, creditNoteData, totals]);

    // Single authoritative final payable amount used across Checkout Bar, Cash Tender, and UPI QR
    const activePayableAmount = useMemo(() => {
        const raw = summaryTotals.netPayable != null ? summaryTotals.netPayable : summaryTotals.grandTotal;
        return Math.max(0, Math.round((Number(raw) || 0) * 100) / 100);
    }, [summaryTotals.netPayable, summaryTotals.grandTotal]);

    // Canonical signatures to detect any cart, discount, tax, customer, or store changes for UPI QR sync
    const upiOrderBaseSignature = useMemo(() => {
        if (!cart || cart.length === 0) return '';
        return JSON.stringify({
            storeId: Number(selectedStoreId) || null,
            upiId: selectedStoreDetails?.upi_id || null,
            customerId: selectedCustomer?.id || selectedCustomer?.backendId || null,
            sameState: summaryTotals.sameState !== false,
            discountAmount: Number(totals.discountAmount || 0).toFixed(2),
            loyaltyDiscount: Number(totals.loyaltyDiscount || 0).toFixed(2),
            creditNoteApplied: Number(totals.creditNoteApplied || 0).toFixed(2),
            couponCode: discountApplied && couponCode.trim() ? couponCode.trim().toUpperCase() : null,
            billGstRate: billGstRate ?? 'auto',
            items: cart.map(item => ({
                id: Number(item.id),
                variant_id: item.variant_id || null,
                qty: Number(item.qty) || 1,
                price: Number(item.price) || 0,
                discount: Number(item.discountPerItem || 0),
            })),
        });
    }, [
        cart,
        selectedStoreId,
        selectedStoreDetails?.upi_id,
        selectedCustomer?.id,
        selectedCustomer?.backendId,
        summaryTotals.sameState,
        totals.discountAmount,
        totals.loyaltyDiscount,
        totals.creditNoteApplied,
        discountApplied,
        couponCode,
        billGstRate,
    ]);

    const upiOrderSignature = useMemo(() => {
        if (!upiOrderBaseSignature) return '';
        return `${upiOrderBaseSignature}|payable:${Number(activePayableAmount || 0).toFixed(2)}`;
    }, [upiOrderBaseSignature, activePayableAmount]);

    const isUpiQrSynced = useMemo(() => {
        const payable = Number(activePayableAmount) || 0;
        if (payable <= 0) return true;
        if (qrLoading || pendingOrderLoading || Boolean(qrError)) return false;
        if (!qrData || !pendingOrder?.order_id) return false;
        if (pendingOrderSignatureRef.current !== upiOrderSignature) return false;
        const qrAmt = Number(qrData.amount);
        return Number.isFinite(qrAmt) && Math.abs(qrAmt - payable) <= 0.01;
    }, [activePayableAmount, qrLoading, pendingOrderLoading, qrError, qrData, pendingOrder, upiOrderSignature]);

    const localChangeDue = useMemo(() => {
        const tendered = parseFloat(cashTendered);
        if (isNaN(tendered) || tendered <= 0) return 0;
        return Math.max(0, Math.round((tendered - activePayableAmount) * 100) / 100);
    }, [cashTendered, activePayableAmount]);

    useEffect(() => {
        const tendered = parseFloat(cashTendered);
        if (paymentMode !== 'Cash' || isNaN(tendered) || tendered <= 0 || activePayableAmount <= 0) {
            setTenderChangeResult(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await calculateTenderChange({
                    payable_amount: activePayableAmount,
                    tendered_amount: tendered,
                });
                if (!cancelled && res) {
                    setTenderChangeResult(res);
                }
            } catch (_) {
                if (!cancelled) setTenderChangeResult(null);
            }
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [paymentMode, cashTendered, activePayableAmount]);

    const changeDue = useMemo(() => {
        const tendered = parseFloat(cashTendered);
        if (
            tenderChangeResult &&
            Number(tenderChangeResult.tendered_amount) === tendered &&
            Number(tenderChangeResult.payable_amount) === Number(activePayableAmount)
        ) {
            return Number(tenderChangeResult.change_due ?? localChangeDue) || 0;
        }
        return localChangeDue;
    }, [tenderChangeResult, cashTendered, activePayableAmount, localChangeDue]);

    // Reset the manual payment confirmation whenever the payment mode changes
    useEffect(() => {
        setPaymentConfirmed(false);
        // If switching away from UPI while a pending order exists, cancel it
        if (paymentMode !== 'UPI' || splitTenderEnabled) {
            qrRequestSeqRef.current += 1;
            const prevPending = pendingOrderRef.current;
            if (prevPending && prevPending.order_id) {
                failPendingOrder(prevPending.order_id, {
                    payment_id: prevPending.payment_id,
                    reason: splitTenderEnabled ? 'Switched to split tender payment' : 'Payment method switched away from UPI',
                }).catch(() => {});
            }
            pendingOrderRef.current = null;
            pendingOrderSignatureRef.current = '';
            pendingOrderBaseSigRef.current = '';
            setPendingOrder(null);
            setPendingOrderIdempotencyKey(null);
            setPendingOrderLoading(false);
            qrDataRef.current = null;
            setQrData(null);
            setQrError('');
            setQrLoading(false);
            setUpiMerchantOrderId('');
            setUpiActionInfo('');
            setUpiActionError(false);
            setUpiDeepLinkUrl('');
        }
    }, [paymentMode, splitTenderEnabled]);

    // Derive store-specific POS payment modes from GET /api/v1/payments/methods,
    // /payments/upi/providers, /payments/payment-gateways and store UPI config.
    // Physical counter Cash stays enabled unless explicitly disabled by backend;
    // digital modes (UPI / Card) are never hardcoded on when absent.
    const enabledPaymentModes = useMemo(() => {
        const allowed = new Set();
        const explicitDisabled = new Set();

        const mapModeName = (rawKey) => {
            const norm = String(rawKey || '').trim().toLowerCase();
            if (!norm) return null;
            if (norm === 'cash' || norm === 'cash_enabled') return 'cash';
            if (norm === 'upi' || norm === 'qr' || norm === 'upi_enabled' || norm === 'qr_enabled') return 'upi';
            if (norm === 'card' || norm === 'edc' || norm === 'card_enabled' || norm === 'edc_enabled') return 'card';
            return null;
        };

        const parseSource = (src) => {
            if (!src || typeof src !== 'object') return;
            if (Array.isArray(src)) {
                src.forEach((entry) => {
                    if (typeof entry === 'string') {
                        const m = mapModeName(entry);
                        if (m) allowed.add(m);
                    } else if (entry && typeof entry === 'object') {
                        const disabled = entry.enabled === false
                            || entry.is_enabled === false
                            || entry.is_active === false
                            || entry.active === false
                            || entry.available === false
                            || ['INACTIVE', 'DISABLED'].includes(String(entry.status || '').trim().toUpperCase());
                        const rawKey = entry.method || entry.payment_method || entry.payment_mode || entry.mode || entry.code || entry.type || entry.id || entry.name || entry.label;
                        const m = mapModeName(rawKey);
                        if (m) {
                            if (disabled) explicitDisabled.add(m);
                            else allowed.add(m);
                        }
                    }
                });
                return;
            }

            // Inspect list keys
            const listKeys = [
                'methods', 'enabled_methods', 'payment_methods', 'available_methods',
                'payment_modes', 'modes', 'supported_methods', 'allowed_methods', 'items',
            ];
            listKeys.forEach((k) => {
                if (Array.isArray(src[k])) parseSource(src[k]);
                else if (src[k] && typeof src[k] === 'object') parseSource(src[k]);
            });

            // Inspect boolean / object flags
            ['cash', 'cash_enabled', 'upi', 'upi_enabled', 'qr', 'qr_enabled', 'card', 'card_enabled', 'edc', 'edc_enabled'].forEach((k) => {
                if (k in src) {
                    const v = src[k];
                    const mapped = mapModeName(k);
                    if (!mapped) return;
                    const isTrue = typeof v === 'boolean'
                        ? v
                        : (v && typeof v === 'object'
                            ? (v.enabled !== false && v.is_enabled !== false && v.is_active !== false && v.active !== false)
                            : Boolean(v));
                    if (isTrue) allowed.add(mapped);
                    else explicitDisabled.add(mapped);
                }
            });

            if (src.upi_id && String(src.upi_id).trim() && !explicitDisabled.has('upi')) {
                allowed.add('upi');
            }
            if (Array.isArray(src.gateways) && src.gateways.length > 0) {
                src.gateways.forEach((gw) => {
                    const active = (gw?.status || 'ACTIVE') === 'ACTIVE';
                    if (!active) return;
                    const gwName = String(gw?.gateway_name || gw?.name || gw?.provider || '').toLowerCase();
                    if (/phonepe|cashfree|paytm|bharatpe|upi|razorpay/.test(gwName) && !explicitDisabled.has('upi')) {
                        allowed.add('upi');
                    }
                    if (!/upi-only/i.test(gwName) && !explicitDisabled.has('card')) {
                        allowed.add('card');
                    }
                });
            }

            if (src.data && typeof src.data === 'object') parseSource(src.data);
            if (src.result && typeof src.result === 'object') parseSource(src.result);
        };

        if (storeMethodsStatus === 'loaded' && storePaymentMethods != null) {
            parseSource(storePaymentMethods);
        }

        // Counter Cash is available by default unless explicitly disabled by backend
        if (!explicitDisabled.has('cash')) {
            allowed.add('cash');
        }

        // Store-specific UPI signals (UPI providers or store UPI VPA)
        if (!explicitDisabled.has('upi') && (upiProviders.length > 0 || Boolean(selectedStoreDetails?.upi_id && String(selectedStoreDetails.upi_id).trim()))) {
            allowed.add('upi');
        }

        // Store-specific Card/EDC gateway signal
        if (!explicitDisabled.has('card') && availableGateways.some(g => String(g?.status || 'ACTIVE').toUpperCase() === 'ACTIVE')) {
            allowed.add('card');
        }

        return PAYMENT_MODES.filter(m => allowed.has(m.id.toLowerCase()) && !explicitDisabled.has(m.id.toLowerCase()));
    }, [storeMethodsStatus, storePaymentMethods, upiProviders, selectedStoreDetails?.upi_id, availableGateways]);

    // Auto-align selected payment mode & split legs with store's live enabled modes
    useEffect(() => {
        if (enabledPaymentModes.length === 0) {
            if (splitTenderEnabled) setSplitTenderEnabled(false);
            return;
        }
        const enabledIds = new Set(enabledPaymentModes.map(m => m.id));
        if (!splitTenderEnabled && !enabledIds.has(paymentMode)) {
            setPaymentMode(enabledPaymentModes[0].id);
        }
        if (enabledPaymentModes.length < 2 && splitTenderEnabled) {
            setSplitTenderEnabled(false);
        }
    }, [enabledPaymentModes, paymentMode, splitTenderEnabled]);

    const isPlaceholderClientRef = (val) => {
        const clean = String(val || '').trim();
        if (!clean) return false;
        return /^POS-(?:[A-Z0-9_-]*-)?(?:UPI|CARD|CASH)/i.test(clean);
    };

    const isUpiGatewayVerified = Boolean(
        upiGatewayStatus && (
            upiGatewayStatus.verified_by_webhook === true ||
            ['paid', 'success', 'completed'].includes(String(upiGatewayStatus.status || '').toLowerCase()) ||
            ['paid', 'success', 'completed'].includes(String(upiGatewayStatus.payment_status || '').toLowerCase())
        )
    );

    const isUpiGatewayFailedOrCancelled = Boolean(
        upiGatewayStatus && !isUpiGatewayVerified && (
            ['expired', 'failed', 'cancelled', 'canceled'].includes(String(upiGatewayStatus.status || '').toLowerCase()) ||
            ['expired', 'failed', 'cancelled', 'canceled'].includes(String(upiGatewayStatus.payment_status || '').toLowerCase())
        )
    );

    const isUpiStatusTerminal = isUpiGatewayVerified || isUpiGatewayFailedOrCancelled;

    useEffect(() => {
        upiMerchantOrderIdRef.current = upiMerchantOrderId;
    }, [upiMerchantOrderId]);

    useEffect(() => {
        selectedUpiProviderRef.current = selectedUpiProvider;
    }, [selectedUpiProvider]);

    useEffect(() => {
        isUpiStatusTerminalRef.current = isUpiStatusTerminal;
    }, [isUpiStatusTerminal]);

    const hasAuthenticUpiRef = upiUtr.trim().length >= 6 && !isPlaceholderClientRef(upiUtr);
    const hasAuthenticCardRef = cardRrn.trim().length >= 4 && !isPlaceholderClientRef(cardRrn);

    // Backend-connected UPI gateway feature capabilities (do not show unsupported options)
    const collectUpiProviders = useMemo(() => {
        return upiProviders.filter((prov) => {
            if (typeof prov === 'string') {
                return ['phonepe', 'cashfree'].includes(prov.trim().toLowerCase());
            }
            if (prov && typeof prov === 'object') {
                if (prov.supports_collect === true) return true;
                const code = String(prov.provider || prov.code || prov.name || '').trim().toLowerCase();
                return ['phonepe', 'cashfree'].includes(code);
            }
            return false;
        });
    }, [upiProviders]);

    const hasUpiCollectSupport = collectUpiProviders.length > 0;
    const hasUpiIntentSupport = upiProviders.length > 0;
    const hasUpiAppLinkSupport = Boolean(
        enabledPaymentModes.some(m => m.id === 'upi')
        && Number(selectedStoreId) > 0
        && Number(pendingOrder?.order_id) > 0
        && Number(activePayableAmount) > 0
    );

    const isValidUpiAppLink = (url) => {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return false;
        return /^((upi|phonepe|paytmmp|tez|gpay|bhim|https?):\/\/|upi:)/i.test(trimmed);
    };

    const splitValidation = useMemo(() => {
        const payable = Number(activePayableAmount) || 0;
        if (!splitTenderEnabled || payable <= 0) {
            return { valid: true, reason: '', total: payable };
        }
        const enabledIds = new Set(enabledPaymentModes.map(m => m.id));
        const activeLegs = splitLegs.filter(l => (Number(l.amount) || 0) > 0);
        if (activeLegs.length < 2) {
            return { valid: false, reason: 'Enter amounts for at least 2 payment modes in split tender.', total: 0 };
        }
        if (activeLegs.length > 5) {
            return { valid: false, reason: 'Maximum 5 split tender rows allowed.', total: 0 };
        }
        const sum = Math.round(activeLegs.reduce((s, l) => s + (Number(l.amount) || 0), 0) * 100) / 100;
        if (Math.abs(sum - payable) > 0.01) {
            const diff = Math.round((payable - sum) * 100) / 100;
            return {
                valid: false,
                reason: diff > 0
                    ? `Split total is short by ₹${diff.toFixed(2)} (₹${sum.toFixed(2)} / ₹${payable.toFixed(2)}).`
                    : `Split total exceeds payable by ₹${Math.abs(diff).toFixed(2)}.`,
                total: sum,
            };
        }
        for (const leg of activeLegs) {
            if (!enabledIds.has(leg.mode)) {
                return { valid: false, reason: `${leg.mode} is not enabled for this store.`, total: sum };
            }
            const ref = String(leg.ref || '').trim();
            if (leg.mode === 'UPI' && (ref.length < 6 || isPlaceholderClientRef(ref))) {
                return { valid: false, reason: 'Enter authentic UPI UTR / RRN (min 6 chars) for the UPI split.', total: sum };
            }
            if (leg.mode === 'Card' && (ref.length < 4 || isPlaceholderClientRef(ref))) {
                return { valid: false, reason: 'Enter authentic EDC Slip RRN / Auth Code for the Card split.', total: sum };
            }
        }
        const needsDigitalConfirm = activeLegs.some(l => l.mode === 'UPI' || l.mode === 'Card');
        if (needsDigitalConfirm && !paymentConfirmed) {
            return { valid: false, reason: 'Confirm that all split tender payments have been received.', total: sum };
        }
        return { valid: true, reason: '', total: sum };
    }, [splitTenderEnabled, splitLegs, activePayableAmount, enabledPaymentModes, paymentConfirmed]);

    // Payment readiness gate: a sale can only be completed once payment is settled.
    // - Cash: amount tendered must cover the payable total.
    // - UPI: requires a synced QR + gateway verification OR authentic UTR/RRN + confirmation.
    // - Card: requires authentic EDC Slip RRN / Auth Code + confirmation.
    // - Split Tender: all split legs valid, sum == payable, references & confirmation provided.
    const isPaymentComplete = useMemo(() => {
        if (cart.length === 0) return false;
        const payable = Number(activePayableAmount) || 0;
        if (payable <= 0) return true;
        if (enabledPaymentModes.length === 0) return false;
        if (splitTenderEnabled) {
            return splitValidation.valid;
        }
        if (!enabledPaymentModes.some(m => m.id === paymentMode)) return false;
        if (paymentMode === 'Cash') {
            const tendered = Number(cashTendered);
            return Number.isFinite(tendered) && tendered >= payable;
        }
        if (paymentMode === 'UPI') {
            return true;
        }
        return paymentConfirmed === true && hasAuthenticCardRef;
    }, [cart.length, activePayableAmount, enabledPaymentModes, splitTenderEnabled, splitValidation.valid, paymentMode, cashTendered, paymentConfirmed, hasAuthenticCardRef]);

    // Human-readable hint shown when the sale cannot be completed yet
    const paymentGateHint = useMemo(() => {
        if (cart.length === 0) return '';
        const payable = Number(activePayableAmount) || 0;
        if (payable <= 0) return '';
        if (enabledPaymentModes.length === 0) {
            return 'No payment methods are enabled for this store.';
        }
        if (splitTenderEnabled) {
            return splitValidation.reason;
        }
        if (paymentMode === 'Cash') {
            const tendered = Number(cashTendered);
            if (!Number.isFinite(tendered) || tendered <= 0) {
                return `Enter cash tendered to finalize the sale (₹${payable.toFixed(2)} due).`;
            }
            if (tendered < payable) {
                return `Cash tendered is short by ₹${(payable - tendered).toFixed(2)}.`;
            }
            return '';
        }
        if (paymentMode === 'UPI') {
            if (qrLoading || pendingOrderLoading) {
                return `Updating UPI QR code for ₹${payable.toFixed(2)}…`;
            }
            if (qrError) {
                return 'UPI QR unavailable. Click Retry QR before completing payment.';
            }
            if (!isUpiQrSynced) {
                return 'UPI QR code is refreshing to match the latest cart total.';
            }
            return '';
        }
        if (paymentMode === 'Card') {
            if (!hasAuthenticCardRef) {
                return 'Enter the authentic EDC Slip RRN / Auth Code from the card terminal.';
            }
            if (!paymentConfirmed) {
                return 'Confirm that the Card payment has been received.';
            }
            return '';
        }
        return 'Confirm that payment has been received to finalize the sale.';
    }, [cart.length, activePayableAmount, enabledPaymentModes.length, splitTenderEnabled, splitValidation.reason, paymentMode, cashTendered, qrLoading, pendingOrderLoading, qrError, isUpiQrSynced, isUpiGatewayVerified, hasAuthenticUpiRef, hasAuthenticCardRef, paymentConfirmed]);

    // Cash tender suggestions derived from the actual payable total (no hardcoded amounts).
    // Includes the exact amount plus sensible round-ups (next 100 / 500 / 1000 / 2000).
    const cashTenderSuggestions = useMemo(() => {
        const payable = Number(activePayableAmount) || 0;
        if (payable <= 0) return { exact: 0, roundUps: [] };
        const exact = Math.ceil(payable);
        const roundUpTo = (unit) => Math.ceil(payable / unit) * unit;
        const roundUps = Array.from(new Set(
            [100, 500, 1000, 2000].map(roundUpTo).filter(v => v > exact)
        )).sort((a, b) => a - b).slice(0, 4);
        return { exact, roundUps };
    }, [activePayableAmount]);

    // ── Dynamic UPI QR Code fetch handler ──────────────────────────────────

    const fetchUpiQr = useCallback(async ({ force = false, signature = upiOrderSignature, baseSignature = upiOrderBaseSignature, payableAmount = activePayableAmount } = {}) => {
        const cleanPayable = Math.max(0, Math.round((Number(payableAmount) || 0) * 100) / 100);
        if (!cart.length || !signature || cleanPayable <= 0) {
            qrRequestSeqRef.current += 1;
            const prevPending = pendingOrderRef.current;
            if (prevPending && prevPending.order_id) {
                failPendingOrder(prevPending.order_id, {
                    payment_id: prevPending.payment_id,
                    reason: 'Cart emptied or payable reduced to zero',
                }).catch(() => {});
            }
            pendingOrderRef.current = null;
            pendingOrderSignatureRef.current = '';
            pendingOrderBaseSigRef.current = '';
            qrDataRef.current = null;
            setPendingOrder(null);
            setPendingOrderIdempotencyKey(null);
            setQrData(null);
            setQrError('');
            setQrLoading(false);
            setPendingOrderLoading(false);
            setUpiGatewayStatus(null);
            setPaymentConfirmed(false);
            return;
        }

        // Reuse existing pending order ONLY if it matches the exact current cart/payable signature
        const currentPending = pendingOrderRef.current;
        const currentQr = qrDataRef.current;
        if (
            !force &&
            currentPending?.order_id &&
            pendingOrderSignatureRef.current === signature &&
            currentQr &&
            Math.abs((Number(currentQr.amount) || 0) - cleanPayable) <= 0.01 &&
            !qrError
        ) {
            return;
        }

        const requestId = ++qrRequestSeqRef.current;

        // Immediately invalidate any stale QR and payment confirmation while regenerating
        setPaymentConfirmed(false);
        setUpiGatewayStatus(null);
        qrDataRef.current = null;
        setQrData(null);
        setQrError('');
        setPendingOrderLoading(true);
        setQrLoading(true);

        const prevPending = pendingOrderRef.current;
        pendingOrderRef.current = null;
        pendingOrderSignatureRef.current = '';
        pendingOrderBaseSigRef.current = '';
        setPendingOrder(null);

        try {
            if (qrRequestSeqRef.current !== requestId) return;

            // Fresh idempotency key per cart snapshot / forced regeneration
            const idempotencyKey = `POS-${Date.now()}-${requestId}-${Math.random().toString(36).slice(2, 8)}`;
            setPendingOrderIdempotencyKey(idempotencyKey);

            const totalOrderDiscount = Math.max(0, Number(totals.discountAmount || 0) + Number(totals.loyaltyDiscount || 0));
            const buildPendingOrderPayload = () => ({
                store_id: selectedStoreId,
                customer_id: selectedCustomer?.id || selectedCustomer?.backendId || null,
                same_state: summaryTotals.sameState !== false,
                payment_method: 'upi',
                discount_amount: totalOrderDiscount,
                coupon_code: discountApplied && couponCode.trim() ? couponCode.trim() : null,
                notes: `POS Billing - ₹${cleanPayable.toFixed(2)}`,
                upi_id: selectedStoreDetails?.upi_id || undefined,
                items: cart.map(item => ({
                    product_id: Number(item.id),
                    variant_id: item.variant_id || null,
                    quantity: Number(item.qty) || 1,
                    unit_price: Number(item.price) || 0,
                    discount: Number(item.discountPerItem || 0) * (Number(item.qty) || 1),
                })),
                idempotency_key: idempotencyKey,
            });
            let orderRes;
            if (!force && prevPending && prevPending.order_id) {
                // Update existing unpaid pending order in place via PUT /billing/cart/pending-order/{order_id}
                try {
                    orderRes = await updatePendingOrder(prevPending.order_id, buildPendingOrderPayload());
                } catch (_) {
                    // Fall back to cancelling old order and creating a fresh one
                    try {
                        await failPendingOrder(prevPending.order_id, {
                            payment_id: prevPending.payment_id,
                            reason: 'Cart items or payable amount changed',
                        });
                    } catch (__) { /* ignore */ }
                    orderRes = null;
                }
            } else if (prevPending && prevPending.order_id) {
                try {
                    await failPendingOrder(prevPending.order_id, {
                        payment_id: prevPending.payment_id,
                        reason: 'Manual UPI QR regeneration requested',
                    });
                } catch (_) { /* ignore */ }
            }

            if (!orderRes) {
                try {
                    orderRes = await createPendingOrder(buildPendingOrderPayload());
                } catch (orderErr) {
                    if (isStoreCartMismatchError(orderErr) && qrRequestSeqRef.current === requestId) {
                        // Stale backend cart belonged to another store — force-clear, resync current store cart, and retry once
                        const synced = await resyncLocalCartToStore(selectedStoreId, cart, selectedCustomer, orderErr);
                        if (synced) {
                            setServerCart(synced);
                            if (synced?.items) syncCartWithServer(synced.items);
                        }
                        orderRes = await createPendingOrder(buildPendingOrderPayload());
                    } else {
                        throw orderErr;
                    }
                }
            }

            // Guard against race conditions: if a newer cart edit happened mid-flight,
            // clean up this superseded pending order and discard its response.
            if (qrRequestSeqRef.current !== requestId) {
                if (orderRes?.order_id) {
                    failPendingOrder(orderRes.order_id, {
                        payment_id: orderRes.payment_id,
                        reason: 'Superseded by newer cart update',
                    }).catch(() => {});
                }
                return;
            }

            if (orderRes && orderRes.order_id) {
                let finalQrPayload = orderRes.qr_payload;
                let finalQrBase64 = orderRes.qr_code_base64;
                let finalUpiId = orderRes.upi_id;
                let finalQrAmount = orderRes.total_amount != null ? Number(orderRes.total_amount) : cleanPayable;

                // When partial credit note, manual GST override, or missing QR fields occur,
                // explicitly fetch QR payload for the exact payable amount from /payments/qr/{order_id}.
                const needsCustomQrAmount =
                    Math.abs(finalQrAmount - cleanPayable) > 0.01 &&
                    ((Number(totals.creditNoteApplied || 0) > 0) || billGstRate !== 'auto');

                if (needsCustomQrAmount || (!finalQrPayload && !finalQrBase64)) {
                    const refreshedQr = await getQrPayload(orderRes.order_id, {
                        amount: cleanPayable,
                        upi_id: finalUpiId || selectedStoreDetails?.upi_id || undefined,
                        mode: 'json',
                    });
                    if (qrRequestSeqRef.current !== requestId) {
                        failPendingOrder(orderRes.order_id, {
                            payment_id: orderRes.payment_id,
                            reason: 'Superseded by newer cart update',
                        }).catch(() => {});
                        return;
                    }
                    if (refreshedQr) {
                        finalQrPayload = refreshedQr.qr_payload || finalQrPayload;
                        finalQrBase64 = refreshedQr.qr_code_base64 || finalQrBase64;
                        finalUpiId = refreshedQr.upi_id || finalUpiId;
                        if (refreshedQr.amount != null && Number.isFinite(Number(refreshedQr.amount))) {
                            finalQrAmount = Number(refreshedQr.amount);
                        }
                    }
                }

                // Ensure the QR payload & amount strictly match the current payable total
                if (Math.abs(finalQrAmount - cleanPayable) > 0.01) {
                    const syncedQr = await getQrPayload(orderRes.order_id, {
                        amount: cleanPayable,
                        upi_id: finalUpiId || selectedStoreDetails?.upi_id || undefined,
                        mode: 'json',
                    });
                    if (qrRequestSeqRef.current !== requestId) {
                        failPendingOrder(orderRes.order_id, {
                            payment_id: orderRes.payment_id,
                            reason: 'Superseded by newer cart update',
                        }).catch(() => {});
                        return;
                    }
                    if (syncedQr) {
                        finalQrPayload = syncedQr.qr_payload || finalQrPayload;
                        finalQrBase64 = syncedQr.qr_code_base64 || finalQrBase64;
                        finalUpiId = syncedQr.upi_id || finalUpiId;
                        finalQrAmount = syncedQr.amount != null ? Number(syncedQr.amount) : cleanPayable;
                    }
                }

                if (!finalQrPayload && !finalQrBase64) {
                    // Fallback: attempt store-level dynamic QR preview for this payable amount
                    try {
                        const previewQr = await getStoreQrPreview({
                            store_id: selectedStoreId,
                            amount: cleanPayable,
                            upi_id: finalUpiId || selectedStoreDetails?.upi_id || undefined,
                            mode: 'json',
                        });
                        if (qrRequestSeqRef.current !== requestId) return;
                        if (previewQr) {
                            finalQrPayload = previewQr.qr_payload || finalQrPayload;
                            finalQrBase64 = previewQr.qr_code_base64 || finalQrBase64;
                            finalUpiId = previewQr.upi_id || finalUpiId;
                        }
                    } catch (_) {
                        // Let missing-QR error handle below
                    }
                }

                if (!finalQrPayload && !finalQrBase64) {
                    throw new Error('Server did not return a valid UPI QR payload.');
                }

                const po = {
                    order_id: orderRes.order_id,
                    order_number: orderRes.order_number,
                    payment_id: orderRes.payment_id,
                    merchant_order_id: orderRes.merchant_order_id || null,
                    total_amount: orderRes.total_amount,
                    upi_id: finalUpiId,
                    payee_name: orderRes.payee_name,
                    qr_payload: finalQrPayload,
                    qr_code_base64: finalQrBase64,
                    qr_url: orderRes.qr_url,
                };
                const nextQr = {
                    order_id: po.order_id,
                    upi_id: po.upi_id,
                    amount: finalQrAmount,
                    qr_payload: po.qr_payload,
                    qr_code_base64: po.qr_code_base64,
                };

                pendingOrderRef.current = po;
                pendingOrderSignatureRef.current = signature;
                pendingOrderBaseSigRef.current = baseSignature;
                qrDataRef.current = nextQr;

                setPendingOrder(po);
                setQrData(nextQr);
                setQrError('');
                setUpiMerchantOrderId(po.merchant_order_id || '');
                setUpiActionInfo('');
                setUpiActionError(false);
                setUpiDeepLinkUrl('');
                if (po.order_number) {
                    setInvoiceNo(po.order_number);
                }
            } else {
                pendingOrderRef.current = null;
                pendingOrderSignatureRef.current = '';
                pendingOrderBaseSigRef.current = '';
                qrDataRef.current = null;
                setQrData(null);
                setPendingOrder(null);
                setQrError('Failed to create pending order for UPI QR.');
            }
        } catch (err) {
            if (qrRequestSeqRef.current !== requestId) return;
            console.warn('[Billing] Error generating UPI QR / pending order:', err);
            pendingOrderRef.current = null;
            pendingOrderSignatureRef.current = '';
            pendingOrderBaseSigRef.current = '';
            qrDataRef.current = null;
            setQrData(null);
            setQrError(replaceStoreIdMentions(extractCartApiMessage(err), selectedStoreActualName) || 'Failed to generate UPI QR code. Please retry.');
            setPendingOrder(null);
            setPendingOrderIdempotencyKey(null);
            setPaymentConfirmed(false);
        } finally {
            if (qrRequestSeqRef.current === requestId) {
                setPendingOrderLoading(false);
                setQrLoading(false);
            }
        }
    }, [
        upiOrderSignature,
        upiOrderBaseSignature,
        activePayableAmount,
        cart,
        selectedStoreId,
        selectedCustomer,
        summaryTotals.sameState,
        totals.discountAmount,
        totals.loyaltyDiscount,
        totals.creditNoteApplied,
        billGstRate,
        discountApplied,
        couponCode,
        selectedStoreDetails?.upi_id,
        qrError,
        isStoreCartMismatchError,
        resyncLocalCartToStore,
        syncCartWithServer,
    ]);

    // Automatically generate or regenerate UPI QR whenever cart items, qty, discounts,
    // taxes, customer, or payable total change while UPI payment mode is active (single-tender).
    useEffect(() => {
        if (paymentMode !== 'UPI' || splitTenderEnabled) return;

        if (!upiOrderSignature || activePayableAmount <= 0) {
            qrRequestSeqRef.current += 1;
            const prevPending = pendingOrderRef.current;
            if (prevPending && prevPending.order_id) {
                failPendingOrder(prevPending.order_id, {
                    payment_id: prevPending.payment_id,
                    reason: 'Cart emptied or payable reduced to zero',
                }).catch(() => {});
            }
            pendingOrderRef.current = null;
            pendingOrderSignatureRef.current = '';
            pendingOrderBaseSigRef.current = '';
            qrDataRef.current = null;
            setPendingOrder(null);
            setPendingOrderIdempotencyKey(null);
            setQrData(null);
            setQrError('');
            setQrLoading(false);
            setPendingOrderLoading(false);
            setUpiGatewayStatus(null);
            setPaymentConfirmed(false);
            return;
        }

        // Already synced to this exact cart & payable signature
        if (
            pendingOrderRef.current?.order_id &&
            pendingOrderSignatureRef.current === upiOrderSignature &&
            qrDataRef.current
        ) {
            return;
        }

        // If only billingPreview resolved after pendingOrder was already created for the exact
        // same cart snapshot and the backend total already matches, sync signature cleanly.
        if (
            pendingOrderRef.current?.order_id &&
            pendingOrderBaseSigRef.current === upiOrderBaseSignature &&
            qrDataRef.current &&
            Math.abs((Number(qrDataRef.current.amount) || 0) - activePayableAmount) <= 0.01
        ) {
            pendingOrderSignatureRef.current = upiOrderSignature;
            return;
        }

        // Immediately invalidate stale QR and confirmation so the old amount can never be paid
        qrRequestSeqRef.current += 1;
        setPaymentConfirmed(false);
        qrDataRef.current = null;
        setQrData(null);
        setQrError('');
        setQrLoading(true);

        const debounceMs = pendingOrderRef.current?.order_id || qrDataRef.current ? 380 : 120;
        const timer = setTimeout(() => {
            fetchUpiQr({
                signature: upiOrderSignature,
                baseSignature: upiOrderBaseSignature,
                payableAmount: activePayableAmount,
            });
        }, debounceMs);

        return () => clearTimeout(timer);
    }, [paymentMode, splitTenderEnabled, upiOrderSignature, upiOrderBaseSignature, activePayableAmount]); // eslint-disable-line react-hooks/exhaustive-deps

    // Revoke the QR object URL on unmount to avoid memory leaks
    useEffect(() => () => {
        if (qrObjectUrlRef.current) {
            URL.revokeObjectURL(qrObjectUrlRef.current);
        }
    }, []);

    // Fetch active Payment Gateways, Store Enabled Methods & UPI Providers
    const loadStorePaymentConfig = useCallback(async (overrideStoreId = selectedStoreId) => {
        const storeId = Number(overrideStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setAvailableGateways([]);
            setStorePaymentMethods(null);
            setStoreMethodsStatus('idle');
            setUpiProviders([]);
            setSelectedUpiProvider('');
            return;
        }
        setStoreMethodsStatus('loading');
        setStorePaymentMethods(null);
        setUpiProviders([]);
        setSelectedUpiProvider('');
        try {
            const [gwRes, methodsRes, providersRes] = await Promise.allSettled([
                getPaymentGateways({ store_id: storeId }),
                getStorePaymentMethods({ store_id: storeId }),
                getUpiProviders({ store_id: storeId }),
            ]);

            const list = gwRes.status === 'fulfilled' ? gwRes.value : [];
            const filtered = Array.isArray(list)
                ? list.filter((g) => {
                    const sid = g?.store_id ?? g?.storeId;
                    return sid == null || Number(sid) === storeId;
                })
                : [];
            if (filtered.length > 0) {
                setAvailableGateways(filtered);
                const active = filtered.find(g => g.status === 'ACTIVE') || filtered[0];
                if (active) setSelectedGatewayId(active.id);
            } else {
                setAvailableGateways([]);
            }

            if (methodsRes.status === 'fulfilled' && methodsRes.value != null) {
                setStorePaymentMethods(methodsRes.value);
                setStoreMethodsStatus('loaded');
            } else {
                setStorePaymentMethods(null);
                setStoreMethodsStatus('error');
            }

            if (providersRes.status === 'fulfilled') {
                const pData = providersRes.value;
                const pList = Array.isArray(pData)
                    ? pData
                    : (Array.isArray(pData?.providers) ? pData.providers : (Array.isArray(pData?.items) ? pData.items : []));
                setUpiProviders(pList);
                if (pList.length > 0) {
                    const firstProv = typeof pList[0] === 'string'
                        ? pList[0]
                        : (pList[0]?.provider || pList[0]?.code || pList[0]?.name || '');
                    setSelectedUpiProvider(String(firstProv).toLowerCase());
                }
            } else {
                setUpiProviders([]);
            }
        } catch (err) {
            console.warn('[Billing] Note loading payment gateways:', err?.message || err);
            setStoreMethodsStatus('error');
        }
    }, [selectedStoreId]);

    useEffect(() => {
        loadStorePaymentConfig(selectedStoreId);
    }, [selectedStoreId, loadStorePaymentConfig]);

    // Numeric keypad press handler
    const handleNumpadPress = (val) => {
        if (numpadTarget === 'barcode') {
            if (val === 'CLEAR') {
                setScannerValue('');
            } else if (val === 'BACK') {
                setScannerValue(prev => prev.slice(0, -1));
            } else if (val === 'ENTER') {
                handleScanSubmit(scannerValue);
                setShowNumpad(false);
            } else {
                setScannerValue(prev => prev + val);
            }
        } else if (numpadTarget === 'cash') {
            if (val === 'CLEAR') {
                setCashTendered('');
            } else if (val === 'BACK') {
                setCashTendered(prev => prev.slice(0, -1));
            } else if (val === 'ENTER') {
                setShowNumpad(false);
            } else {
                setCashTendered(prev => prev + val);
            }
        } else if (numpadTarget === 'discount') {
            if (val === 'CLEAR') {
                setBillDiscount(0);
            } else if (val === 'BACK') {
                setBillDiscount(prev => {
                    const s = String(prev).slice(0, -1);
                    return s ? Number(s) : 0;
                });
            } else if (val === 'ENTER') {
                handleApplyDiscount();
                setShowNumpad(false);
            } else {
                setBillDiscount(prev => {
                    const s = String(prev || '') + val;
                    return Number(s);
                });
            }
        }
    };

    // ── Customer Search, Link & Unlink ────────────────────────────────────
    const runCustomerLookup = async (val, minLen) => {
        const trimmed = String(val || '').trim();
        if (trimmed.length >= minLen) {
            try {
                const res = await searchCustomers(trimmed);
                if (Array.isArray(res) && res.length > 0) {
                    setCustomerSuggestions(res);
                    setShowCustomerDropdown(true);
                } else {
                    setCustomerSuggestions([]);
                    setShowCustomerDropdown(false);
                }
            } catch (_) {
                setCustomerSuggestions([]);
                setShowCustomerDropdown(false);
            }
        } else {
            setCustomerSuggestions([]);
            setShowCustomerDropdown(false);
        }
    };

    const handleCustomerNameChange = (val) => {
        setCustomer(prev => ({ ...prev, name: val }));
        runCustomerLookup(val, 2);
    };

    const handleCustomerPhoneChange = (val) => {
        setCustomer(prev => ({ ...prev, phone: val }));
        runCustomerLookup(val, 4);
    };

    const handleSelectCustomer = async (cust) => {
        setSelectedCustomer(cust);
        setCustomer({
            name: cust.name || '',
            phone: cust.phone || cust.mobile || '',
            gstin: cust.gstin || '',
        });
        setShowCustomerDropdown(false);
        setLoyaltyRedeemApplied(false);
        setLoyaltyPointsRedeemed(0);

        const custId = cust.id || cust.backendId;
        if (custId) {
            try {
                await setCartCustomer({ customer_id: custId, store_id: selectedStoreId });
            } catch (custErr) {
                if (isStoreCartMismatchError(custErr)) {
                    try {
                        await resyncLocalCartToStore(selectedStoreId, cart, cust, custErr);
                    } catch (_) { /* ignore */ }
                }
            }
            setLoyaltyLoading(true);
            try {
                const loyRes = await getCustomerLoyalty(custId);
                const pts = loyRes?.balance_points ?? loyRes?.points ?? cust.loyalty_points ?? cust.loyaltyPoints ?? 0;
                setCustomerLoyaltyPoints(Number(pts) || 0);
            } catch (_) {
                setCustomerLoyaltyPoints(Number(cust.loyalty_points || cust.loyaltyPoints || 0));
            } finally {
                setLoyaltyLoading(false);
            }
        } else {
            setCustomerLoyaltyPoints(Number(cust.loyalty_points || cust.loyaltyPoints || 0));
        }
    };

    const handleLinkCustomer = async () => {
        const cleanName = customer.name.trim();
        const cleanPhone = String(customer.phone || '').trim().replace(/\D/g, '');
        if (!cleanName || cleanPhone.length < 10 || customerLinkLoading) return;
        setCustomerLinkLoading(true);
        setApiError('');
        try {
            const matches = await searchCustomers(cleanPhone);
            const exact = Array.isArray(matches)
                ? matches.find(c => String(c.phone || c.mobile || '').replace(/\D/g, '') === cleanPhone) || matches[0]
                : null;
            if (exact && (exact.id || exact.backendId)) {
                await handleSelectCustomer(exact);
                return;
            }
            const newCust = await quickCreateCustomer({
                name: cleanName,
                phone: cleanPhone,
                gstin: customer.gstin?.trim() || null,
            });
            if (newCust && (newCust.id || newCust.backendId)) {
                await handleSelectCustomer(newCust);
            }
        } catch (err) {
            setApiError(err?.message || 'Unable to link customer to cart');
        } finally {
            setCustomerLinkLoading(false);
        }
    };

    const handleRemoveCustomer = async () => {
        setCustomerLinkLoading(true);
        setApiError('');
        try {
            await removeCartCustomer(selectedStoreId, { force: true });
        } catch (_) { }
        setSelectedCustomer(null);
        setCustomer({ name: '', phone: '', gstin: '' });
        setCustomerSuggestions([]);
        setShowCustomerDropdown(false);
        setCustomerLoyaltyPoints(0);
        setLoyaltyRedeemApplied(false);
        setLoyaltyPointsRedeemed(0);
        setCustomerLinkLoading(false);
    };

    const handleToggleLoyaltyRedeem = () => {
        if (!loyaltyRedeemApplied) {
            const currentTaxable = totals.taxable + (totals.loyaltyDiscount || 0);
            const maxPtsForBill = Math.floor(currentTaxable / 0.10);
            const ptsToUse = Math.min(customerLoyaltyPoints, maxPtsForBill);
            if (ptsToUse <= 0) return;
            setLoyaltyPointsRedeemed(ptsToUse);
            setLoyaltyRedeemApplied(true);
        } else {
            setLoyaltyRedeemApplied(false);
            setLoyaltyPointsRedeemed(0);
        }
    };

    // ── Validate & Apply Credit Note at POS Checkout ───────────────────────
    const handleValidateCreditNote = async () => {
        if (!creditNoteInput.trim()) return;
        setCreditNoteLoading(true);
        setCreditNoteError('');
        try {
            const res = await validateCreditNote(creditNoteInput.trim(), totals.grandTotal);
            const isValid = res && (
                res.valid === true
                || res.is_valid === true
                || (
                    res.valid !== false
                    && res.is_valid !== false
                    && Number(res.applicable_amount ?? res.available_balance ?? res.refund_amount ?? 0) > 0
                )
            );
            if (isValid) {
                setCreditNoteData(res);
                setCreditNoteError('');
            } else {
                setCreditNoteError(res?.message || 'Invalid or expired credit note');
            }
        } catch (err) {
            setCreditNoteError(err?.message || 'Failed to validate credit note');
        } finally {
            setCreditNoteLoading(false);
        }
    };

    // Helper to apply paid gateway status safely from pending-order / realtime / SSE / local checks
    const applyGatewayStatusUpdate = useCallback((statusObj, expectedOrderId = pendingOrderRef.current?.order_id) => {
        if (!statusObj || typeof statusObj !== 'object') return false;
        if (expectedOrderId && statusObj.order_id != null && Number(statusObj.order_id) !== Number(expectedOrderId)) {
            return false;
        }
        setUpiGatewayStatus(prev => ({ ...(prev || {}), ...statusObj }));
        if (statusObj.merchant_order_id) {
            setUpiMerchantOrderId(prev => prev || String(statusObj.merchant_order_id));
        }
        const gwUtr = String(
            statusObj.utr
            || statusObj.transaction_reference
            || statusObj.gateway_transaction_id
            || statusObj.transaction_id
            || ''
        ).trim();
        if (gwUtr && !isPlaceholderClientRef(gwUtr)) {
            setUpiUtr(prev => (prev.trim() ? prev : gwUtr));
        }
        const stLower = String(statusObj.status || '').toLowerCase();
        const payLower = String(statusObj.payment_status || '').toLowerCase();
        const paid = statusObj.verified_by_webhook === true
            || ['paid', 'success', 'completed'].includes(stLower)
            || ['paid', 'success', 'completed'].includes(payLower);
        if (paid) {
            setUpiActionError(false);
            setUpiActionInfo('UPI payment confirmed by gateway.');
            return true;
        }
        const terminalFailure = ['expired', 'failed', 'cancelled', 'canceled'].includes(stLower)
            ? stLower
            : (['expired', 'failed', 'cancelled', 'canceled'].includes(payLower) ? payLower : '');
        if (terminalFailure) {
            setUpiActionError(false);
            setUpiActionInfo('');
            setQrError(`UPI payment request ${terminalFailure}. Click Retry QR to generate a fresh QR code.`);
        }
        return false;
    }, []);

    const isGatewayPayloadTerminal = (statusObj) => {
        if (!statusObj || typeof statusObj !== 'object') return false;
        const stLower = String(statusObj.status || '').toLowerCase();
        const payLower = String(statusObj.payment_status || '').toLowerCase();
        return Boolean(
            statusObj.verified_by_webhook === true
            || ['paid', 'success', 'completed', 'expired', 'failed', 'cancelled', 'canceled'].includes(stLower)
            || ['paid', 'success', 'completed', 'expired', 'failed', 'cancelled', 'canceled'].includes(payLower)
        );
    };

    // Cancel pending UPI order explicitly (POST /api/v1/billing/pending-orders/{order_id}/fail)
    const handleCancelUpiPendingOrder = useCallback(async () => {
        const currentPending = pendingOrderRef.current;
        if (!currentPending?.order_id) return;
        qrRequestSeqRef.current += 1;
        upiStatusCheckInFlightRef.current = null;
        upiSseConnectedRef.current = false;
        setUpiActionInfo('');
        setUpiActionError(false);
        try {
            await failPendingOrder(currentPending.order_id, {
                payment_id: currentPending.payment_id,
                reason: 'Cancelled by cashier at POS',
            });
        } catch (err) {
            console.warn('[Billing] Cancel pending UPI order warning:', err?.message || err);
        }
        pendingOrderRef.current = null;
        pendingOrderSignatureRef.current = '';
        pendingOrderBaseSigRef.current = '';
        qrDataRef.current = null;
        setPendingOrder(null);
        setPendingOrderIdempotencyKey(null);
        setQrData(null);
        setUpiGatewayStatus(null);
        setUpiMerchantOrderId('');
        setUpiDeepLinkUrl('');
        setQrError('UPI payment cancelled. Click Retry QR to start a new QR request.');
    }, []);

    // Check live gateway status for the active pending UPI order (single-flight per order session)
    const checkUpiPendingStatus = useCallback(async ({ forceCheck = false } = {}) => {
        const currentPending = pendingOrderRef.current;
        const orderId = currentPending?.order_id;
        if (!orderId) return null;
        if (!forceCheck && isUpiStatusTerminalRef.current) return null;

        const existingInFlight = upiStatusCheckInFlightRef.current;
        if (existingInFlight && Number(existingInFlight.orderId) === Number(orderId)) {
            if (!forceCheck || existingInFlight.forceCheck) {
                return existingInFlight.promise;
            }
            try {
                await existingInFlight.promise;
            } catch (_) {
                // Proceed with forced manual check below if prior background poll ended without terminal status
            }
            if (isUpiStatusTerminalRef.current || Number(pendingOrderRef.current?.order_id) !== Number(orderId)) {
                return null;
            }
        }

        if (forceCheck) setUpiStatusChecking(true);

        const runCheck = (async () => {
            try {
                let res = null;
                try {
                    res = await getPendingOrderStatus(orderId, { force_check: forceCheck });
                } catch (primaryErr) {
                    if (forceCheck) throw primaryErr;
                    res = null;
                }

                if (Number(pendingOrderRef.current?.order_id) !== Number(orderId)) {
                    return res;
                }

                if (res) {
                    const confirmedPrimary = applyGatewayStatusUpdate(res, orderId);
                    if (confirmedPrimary || isGatewayPayloadTerminal(res)) {
                        return res;
                    }
                }

                const activeMerchantId = String(
                    upiMerchantOrderIdRef.current
                    || currentPending?.merchant_order_id
                    || res?.merchant_order_id
                    || ''
                ).trim();

                // Background polls rely on the pending-order status endpoint unless primary failed and SSE is down;
                // manual verification (forceCheck) queries realtime/provider/local status endpoints sequentially.
                const shouldCheckRealtimeFallback = Boolean(
                    activeMerchantId && (forceCheck || (!res && !upiSseConnectedRef.current))
                );

                if (shouldCheckRealtimeFallback) {
                    const rtRes = await getRealtimePaymentStatus(activeMerchantId).catch(() => null);
                    if (applyGatewayStatusUpdate(rtRes, orderId) || isGatewayPayloadTerminal(rtRes)) {
                        return rtRes;
                    }

                    if (forceCheck) {
                        const providerVal = selectedUpiProviderRef.current;
                        const upiRes = await getUpiStatus(
                            activeMerchantId,
                            providerVal ? { provider: providerVal } : {}
                        ).catch(() => null);
                        if (applyGatewayStatusUpdate(upiRes, orderId) || isGatewayPayloadTerminal(upiRes)) {
                            return upiRes;
                        }
                    }
                }

                if (forceCheck && currentPending?.payment_id) {
                    const localRes = await getLocalUpiStatus(currentPending.payment_id).catch(() => null);
                    if (applyGatewayStatusUpdate(localRes, orderId) || isGatewayPayloadTerminal(localRes)) {
                        return localRes;
                    }
                }
                return res;
            } catch (err) {
                if (forceCheck) {
                    setQrError(toReadableErrorText(err?.message, 'Unable to verify payment status with gateway.'));
                }
                return null;
            } finally {
                if (upiStatusCheckInFlightRef.current?.promise === runCheck) {
                    upiStatusCheckInFlightRef.current = null;
                }
                if (forceCheck) setUpiStatusChecking(false);
            }
        })();

        upiStatusCheckInFlightRef.current = { orderId, forceCheck, promise: runCheck };
        return runCheck;
    }, [applyGatewayStatusUpdate]);

    // Trigger UPI Collect request to customer VPA (POST /api/v1/payments/upi/collect)
    const handleSendUpiCollect = useCallback(async () => {
        const storeIdNum = Number(selectedStoreId);
        const orderId = Number(pendingOrderRef.current?.order_id || pendingOrder?.order_id);
        const exactAmount = Math.round((Number(activePayableAmount) || 0) * 100) / 100;
        if (!Number.isInteger(storeIdNum) || storeIdNum <= 0 || !Number.isInteger(orderId) || orderId <= 0 || exactAmount <= 0 || !hasUpiCollectSupport) {
            setUpiActionError(true);
            setUpiActionInfo('Select an active store, valid pending order, and positive payable amount before sending UPI Collect.');
            return;
        }
        const vpa = upiCustomerVpa.trim();
        if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(vpa)) {
            setUpiActionError(true);
            setUpiActionInfo('Enter a valid customer UPI ID (e.g. name@okicici).');
            return;
        }
        setUpiCollectLoading(true);
        setUpiActionError(false);
        setUpiActionInfo('');
        try {
            const firstCollect = collectUpiProviders[0];
            const fallbackCollectCode = typeof firstCollect === 'string'
                ? firstCollect.trim().toLowerCase()
                : String(firstCollect?.provider || firstCollect?.code || firstCollect?.name || '').trim().toLowerCase();
            const collectProvider = ['phonepe', 'cashfree'].includes(String(selectedUpiProvider || '').toLowerCase())
                ? String(selectedUpiProvider).toLowerCase()
                : (['phonepe', 'cashfree'].includes(fallbackCollectCode) ? fallbackCollectCode : undefined);
            const res = await createUpiCollect({
                order_id: orderId,
                amount: exactAmount,
                customer_vpa: vpa,
                provider: collectProvider,
                store_id: storeIdNum,
            });
            if (res?.merchant_order_id) {
                setUpiMerchantOrderId(String(res.merchant_order_id));
            }
            setUpiActionError(false);
            setUpiActionInfo(res?.message || `UPI collect request sent to ${vpa}.`);
        } catch (err) {
            setUpiActionError(true);
            setUpiActionInfo(toReadableErrorText(err?.message, 'Unable to send UPI collect request.'));
        } finally {
            setUpiCollectLoading(false);
        }
    }, [hasUpiCollectSupport, collectUpiProviders, upiCustomerVpa, selectedUpiProvider, activePayableAmount, selectedStoreId, pendingOrder?.order_id]);

    // Trigger UPI Intent / Deep Link (POST /api/v1/payments/upi/intent -> GET /api/v1/payments/upi/deep-link)
    const handleTriggerUpiIntent = useCallback(async () => {
        const storeIdNum = Number(selectedStoreId);
        const activePending = pendingOrderRef.current || pendingOrder;
        const orderId = Number(activePending?.order_id);
        const exactAmount = Math.round((Number(activePayableAmount) || 0) * 100) / 100;

        setUpiDeepLinkUrl('');
        setUpiActionError(false);
        setUpiActionInfo('');

        if (!Number.isInteger(storeIdNum) || storeIdNum <= 0) {
            setUpiActionError(true);
            setUpiActionInfo('Select an active store before generating a UPI app link.');
            return;
        }
        if (!Number.isInteger(orderId) || orderId <= 0 || !isUpiQrSynced) {
            setUpiActionError(true);
            setUpiActionInfo('Pending order is not synced yet. Wait for the UPI QR to finish updating.');
            return;
        }
        if (!Number.isFinite(exactAmount) || exactAmount <= 0) {
            setUpiActionError(true);
            setUpiActionInfo('Payable amount must be greater than zero.');
            return;
        }

        const extractLinkFromResponse = (payloadObj) => {
            if (!payloadObj || typeof payloadObj !== 'object') return '';
            const candidates = [
                payloadObj.deep_link,
                payloadObj.intent_url,
                payloadObj.redirect_url,
                payloadObj.upi_url,
                payloadObj.upi_link,
                payloadObj.payment_link,
                payloadObj.url,
                payloadObj.payload?.intent_url,
                payloadObj.payload?.deep_link,
                payloadObj.payload?.upi_url,
                payloadObj.payload?.upi_link,
            ];
            for (const candidate of candidates) {
                if (isValidUpiAppLink(candidate)) {
                    return String(candidate).trim();
                }
            }
            return '';
        };

        setUpiIntentLoading(true);
        try {
            let intentRes = null;
            let intentErrMsg = '';
            if (hasUpiIntentSupport) {
                try {
                    intentRes = await createUpiIntent({
                        order_id: orderId,
                        amount: exactAmount,
                        provider: selectedUpiProvider || undefined,
                        store_id: storeIdNum,
                        customer_vpa: upiCustomerVpa.trim() || undefined,
                    });
                    if (intentRes?.merchant_order_id) {
                        setUpiMerchantOrderId(String(intentRes.merchant_order_id));
                    }
                } catch (intentErr) {
                    intentErrMsg = toReadableErrorText(intentErr?.message, '');
                }
            }

            let resolvedLink = extractLinkFromResponse(intentRes);
            let deepLinkRes = null;
            let deepLinkErrMsg = '';

            // Fallback to GET /api/v1/payments/upi/deep-link whenever /upi/intent did not return a valid link;
            // payee_vpa is optional per Swagger (omitted cleanly when unavailable).
            if (!resolvedLink) {
                const payeeVpa = String(
                    intentRes?.payee_vpa
                    || qrDataRef.current?.upi_id
                    || activePending?.upi_id
                    || selectedStoreDetails?.upi_id
                    || ''
                ).trim();
                try {
                    deepLinkRes = await getUpiDeepLink({
                        order_id: orderId,
                        amount: exactAmount,
                        ...(payeeVpa ? { payee_vpa: payeeVpa } : {}),
                    });
                    resolvedLink = extractLinkFromResponse(deepLinkRes);
                } catch (deepLinkErr) {
                    deepLinkErrMsg = toReadableErrorText(deepLinkErr?.message, '');
                }
            }

            if (resolvedLink && isValidUpiAppLink(resolvedLink)) {
                setUpiDeepLinkUrl(resolvedLink);
                setUpiActionError(false);
                setUpiActionInfo('UPI app payment link ready.');
            } else {
                setUpiDeepLinkUrl('');
                setUpiActionError(true);
                const backendMessage = deepLinkErrMsg
                    || intentErrMsg
                    || toReadableErrorText(deepLinkRes?.message || deepLinkRes?.detail, '')
                    || toReadableErrorText(intentRes?.message || intentRes?.detail, '');
                setUpiActionInfo(
                    backendMessage || 'Backend did not return a valid UPI app link for this order.'
                );
            }
        } catch (err) {
            setUpiDeepLinkUrl('');
            setUpiActionError(true);
            setUpiActionInfo(toReadableErrorText(err?.message, 'Failed to generate UPI app link.'));
        } finally {
            setUpiIntentLoading(false);
        }
    }, [hasUpiIntentSupport, isUpiQrSynced, activePayableAmount, selectedUpiProvider, selectedStoreId, upiCustomerVpa, selectedStoreDetails?.upi_id, pendingOrder]);

    // Real-time SSE payment confirmation listener (GET /api/v1/payments/realtime/sse/payment-status)
    useEffect(() => {
        const activeMerchantId = String(upiMerchantOrderId || pendingOrder?.merchant_order_id || '').trim();
        if (
            paymentMode !== 'UPI'
            || splitTenderEnabled
            || !activeMerchantId
            || !isUpiQrSynced
            || isUpiStatusTerminal
            || activePayableAmount <= 0
            || Boolean(completedInvoice)
            || saleLoading
            || showInvoicePreviewModal
        ) {
            upiSseConnectedRef.current = false;
            return undefined;
        }
        upiSseConnectedRef.current = true;
        const unsubscribe = subscribePaymentStatusSse(activeMerchantId, {
            onMessage: (evtData) => {
                applyGatewayStatusUpdate(evtData, pendingOrderRef.current?.order_id);
            },
            onError: () => {
                upiSseConnectedRef.current = false;
            },
        });
        return () => {
            upiSseConnectedRef.current = false;
            unsubscribe();
        };
    }, [
        paymentMode,
        splitTenderEnabled,
        upiMerchantOrderId,
        pendingOrder?.merchant_order_id,
        isUpiQrSynced,
        isUpiStatusTerminal,
        activePayableAmount,
        completedInvoice,
        saleLoading,
        showInvoicePreviewModal,
        applyGatewayStatusUpdate,
    ]);

    // Automatically poll pending UPI order status at a controlled sequential interval
    // while awaiting payment; stops on success, failure, expiry, cancellation, or completion.
    useEffect(() => {
        if (
            paymentMode !== 'UPI'
            || splitTenderEnabled
            || !pendingOrder?.order_id
            || !isUpiQrSynced
            || isUpiStatusTerminal
            || activePayableAmount <= 0
            || Boolean(completedInvoice)
            || saleLoading
            || showInvoicePreviewModal
        ) {
            return undefined;
        }
        let cancelled = false;
        let timeoutId = null;
        const POLL_INTERVAL_MS = 5000;

        const scheduleNext = () => {
            if (cancelled || isUpiStatusTerminalRef.current) return;
            timeoutId = setTimeout(async () => {
                if (cancelled || isUpiStatusTerminalRef.current) return;
                if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
                    await checkUpiPendingStatus({ forceCheck: false });
                }
                if (!cancelled && !isUpiStatusTerminalRef.current) {
                    scheduleNext();
                }
            }, POLL_INTERVAL_MS);
        };

        const handleVisibilityChange = () => {
            if (cancelled || isUpiStatusTerminalRef.current) return;
            if (document.visibilityState === 'visible' && !upiStatusCheckInFlightRef.current) {
                if (timeoutId) clearTimeout(timeoutId);
                checkUpiPendingStatus({ forceCheck: false }).finally(() => {
                    if (!cancelled && !isUpiStatusTerminalRef.current) {
                        scheduleNext();
                    }
                });
            }
        };

        scheduleNext();
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibilityChange);
        }

        return () => {
            cancelled = true;
            if (timeoutId) clearTimeout(timeoutId);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            }
        };
    }, [
        paymentMode,
        splitTenderEnabled,
        pendingOrder?.order_id,
        isUpiQrSynced,
        isUpiStatusTerminal,
        activePayableAmount,
        completedInvoice,
        saleLoading,
        showInvoicePreviewModal,
        checkUpiPendingStatus,
    ]);

    // Auto-complete pending UPI order once backend webhook / gateway confirms payment
    useEffect(() => {
        if (
            splitTenderEnabled
            || paymentMode !== 'UPI'
            || !isUpiGatewayVerified
            || !pendingOrder?.order_id
            || !isUpiQrSynced
            || showInvoicePreviewModal
            || saleLoading
            || saleInFlightRef.current
            || autoCompletedUpiOrderRef.current === pendingOrder.order_id
        ) {
            return;
        }
        autoCompletedUpiOrderRef.current = pendingOrder.order_id;
        handleFinishSale();
    }, [splitTenderEnabled, paymentMode, isUpiGatewayVerified, pendingOrder?.order_id, isUpiQrSynced, showInvoicePreviewModal, saleLoading]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleCompleteSalePreview = async () => {
        if (cart.length === 0 || saleLoading || previewLoading || !isPaymentComplete) return;
        if (paymentMode === 'UPI' && activePayableAmount > 0 && !isUpiQrSynced) {
            setApiError('UPI QR code is out of date or still updating. Please wait for the latest QR before completing.');
            setPaymentConfirmed(false);
            fetchUpiQr({ force: true });
            return;
        }
        setPreviewLoading(true);
        setApiError('');

        const activeBillingStoreId = Number(selectedStoreId) || getActiveStoreId();

        // 1. Validate cart stock first (auto-clear out-of-stock items)
        const stockResult = await runValidateCartStock(activeBillingStoreId, { autoClear: true });
        if (stockResult.valid === false) {
            setApiError(stockResult.message);
            setPreviewLoading(false);
            return;
        }

        // 2. Fetch live bill preview via POST /api/v1/billing/preview before generating invoice
        try {
            const previewRes = await previewBilling({
                store_id: activeBillingStoreId,
                customer_id: selectedCustomer?.id || selectedCustomer?.backendId || null,
                same_state: totals.sameState !== false,
                discount_amount: totals.discountAmount || 0,
                coupon_code: discountApplied && couponCode.trim() ? couponCode.trim() : null,
                items: cart.map(item => ({
                    product_id: Number(item.id),
                    variant_id: item.variant_id || null,
                    quantity: Number(item.qty) || 1,
                    unit_price: Number(item.price) || 0,
                    discount: Number(item.discountPerItem || 0) * (Number(item.qty) || 1),
                })),
            });
            if (previewRes) {
                setBillingPreview(previewRes);
            }
        } catch (err) {
            const status = err?.status ?? err?.response?.status;
            if (status && status !== 401 && status !== 404 && status !== 405 && status !== 501) {
                setApiError(err?.message || 'Unable to generate billing preview');
                setPreviewLoading(false);
                return;
            }
        } finally {
            setPreviewLoading(false);
        }

        setShowInvoicePreviewModal(true);
    };

    const handleFinishSale = async () => {
        if (cart.length === 0 || saleLoading || saleInFlightRef.current || !isPaymentComplete) return;
        const finalGrandTotal = summaryTotals.grandTotal;
        const targetPayable = summaryTotals.netPayable != null ? summaryTotals.netPayable : finalGrandTotal;
        if (!splitTenderEnabled && paymentMode === 'UPI' && targetPayable > 0) {
            const activePending = pendingOrderRef.current || pendingOrder;
            const qrAmt = Number(qrData?.amount ?? activePending?.total_amount ?? 0);
            const sigMatches = pendingOrderSignatureRef.current === upiOrderSignature;
            if (qrLoading || pendingOrderLoading || qrError || !activePending?.order_id || !sigMatches || Math.abs(qrAmt - Number(targetPayable)) > 0.01) {
                setApiError('UPI QR amount does not match the latest payable total. Regenerating QR now — please verify before completing.');
                fetchUpiQr({ force: true });
                return;
            }
        }
        saleInFlightRef.current = true;
        setSaleLoading(true);
        setApiError('');

        let tenderVal = (!splitTenderEnabled && paymentMode === 'Cash' && cashTendered) ? Number(cashTendered) : targetPayable;
        let changeVal = 0;
        if (!splitTenderEnabled && paymentMode === 'Cash') {
            // Use the backend tender-change engine as the source of truth (no local/hardcoded adjustment).
            try {
                const tc = await calculateTenderChange({ payable_amount: targetPayable, tendered_amount: tenderVal });
                if (tc && tc.change_due != null) {
                    changeVal = Number(tc.change_due) || 0;
                    if (tc.tendered_amount != null && Number.isFinite(Number(tc.tendered_amount))) {
                        tenderVal = Number(tc.tendered_amount);
                    }
                } else {
                    changeVal = Math.max(0, Number((tenderVal - targetPayable).toFixed(2)));
                }
            } catch (_) {
                changeVal = Math.max(0, Number((tenderVal - targetPayable).toFixed(2)));
            }
        }

        const cleanUpiRef = upiUtr.trim() || String(upiGatewayStatus?.utr || upiGatewayStatus?.transaction_reference || '').trim();
        const cleanCardRef = cardRrn.trim();

        // Guard against missing Card terminal references (Card EDC cannot be auto-verified)
        if (!splitTenderEnabled && targetPayable > 0 && paymentMode === 'Card' && (!cleanCardRef || isPlaceholderClientRef(cleanCardRef))) {
            setApiError('Enter the authentic EDC Slip RRN / Auth Code from the card terminal.');
            setSaleLoading(false);
            saleInFlightRef.current = false;
            return;
        }

        const txnRef = splitTenderEnabled
            ? (splitLegs.find(l => (Number(l.amount) || 0) > 0 && l.ref?.trim())?.ref?.trim() || null)
            : paymentMode === 'Card'
                ? (cleanCardRef || null)
                : paymentMode === 'UPI'
                    ? (cleanUpiRef || null)
                    : null;

        // Auto-register or link customer into CRM if 10-digit mobile number provided
        let activeCustomerId = selectedCustomer?.id || null;
        const cleanPhone = String(customer.phone || '').trim().replace(/\D/g, '');
        if (!activeCustomerId && cleanPhone.length >= 10 && customer.name.trim()) {
            try {
                const newCust = await quickCreateCustomer({
                    name: customer.name.trim(),
                    phone: cleanPhone,
                    gstin: customer.gstin.trim() || null,
                });
                if (newCust?.id) {
                    activeCustomerId = newCust.id;
                    setSelectedCustomer(newCust);
                }
            } catch (custErr) {
                console.warn('[Billing] Note during customer auto-registration:', custErr?.message || custErr);
            }
        }

        // Prepare payment splits (Credit Note + Split Tender legs OR single tender)
        const paymentSplits = [];
        const creditNoteDeduction = Number(totals.creditNoteApplied || 0);
        if (creditNoteDeduction > 0 && creditNoteData) {
            paymentSplits.push({
                payment_mode: 'wallet',
                amount: creditNoteDeduction,
                transaction_reference: `CN-${creditNoteData.credit_note_number || creditNoteData.note_number || creditNoteInput.trim()}`,
            });
        }
        if (splitTenderEnabled && targetPayable > 0) {
            const activeLegs = splitLegs.filter(l => (Number(l.amount) || 0) > 0);
            const cashLeg = activeLegs.find(l => l.mode === 'Cash');
            const nonCashOthers = activeLegs
                .filter(l => l.mode !== 'Cash')
                .map(l => ({ mode: l.mode.toLowerCase(), amount: Number(l.amount) }));
            if (cashLeg) {
                const cashLegAmt = Number(cashLeg.amount);
                const tc = await calculateTenderChange({
                    payable_amount: targetPayable,
                    tendered_amount: cashLegAmt,
                    other_payments: nonCashOthers,
                });
                changeVal = Number(tc?.change_due || 0);
                tenderVal = Number(tc?.tendered_amount ?? cashLegAmt);
            }
            activeLegs.forEach((leg) => {
                const modeLower = leg.mode.toLowerCase();
                const amt = Math.round(Number(leg.amount) * 100) / 100;
                const splitObj = {
                    payment_mode: modeLower,
                    amount: amt,
                };
                if (modeLower === 'cash') {
                    splitObj.amount_tendered = amt;
                    splitObj.change_due = changeVal;
                }
                if (leg.ref && String(leg.ref).trim()) {
                    splitObj.transaction_reference = String(leg.ref).trim().slice(0, 255);
                }
                paymentSplits.push(splitObj);
            });
        } else if (targetPayable > 0 || paymentSplits.length === 0) {
            const mainSplit = {
                payment_mode: (paymentMode || 'cash').toLowerCase(),
                amount: Number(targetPayable),
                amount_tendered: Number(tenderVal),
                change_due: Number(changeVal),
            };
            if (txnRef) {
                mainSplit.transaction_reference = txnRef;
            }
            paymentSplits.push(mainSplit);
        }

        // Distribute any bill-level / coupon / loyalty discount across line items
        // so backend order_total matches the discounted paymentSplits exactly
        const extraBillDiscount = Math.round(((totals.discountAmount || 0) + (totals.loyaltyDiscount || 0)) * 100) / 100;
        const cartLineBases = cart.map(item => Math.max(0, (Number(item.price) - Number(item.discountPerItem || 0)) * Number(item.qty)));
        const totalLineBase = cartLineBases.reduce((s, v) => s + v, 0);
        let remainingExtraDiscount = extraBillDiscount;

        // Prepare live backend InvoiceCreate payload
        const activeBillingStoreId = Number(selectedStoreId) || getActiveStoreId();
        const invoicePayload = {
            store_id: activeBillingStoreId,
            customer_id: activeCustomerId,
            same_state: totals.sameState !== false,
            items: cart.map((item, idx) => {
                const qty = Number(item.qty) || 1;
                const itemBaseDisc = Number(item.discountPerItem || 0) * qty;
                let extraShare = 0;
                if (extraBillDiscount > 0 && totalLineBase > 0) {
                    if (idx === cart.length - 1) {
                        extraShare = remainingExtraDiscount;
                    } else {
                        extraShare = Math.round(((cartLineBases[idx] / totalLineBase) * extraBillDiscount) * 100) / 100;
                        remainingExtraDiscount = Math.round((remainingExtraDiscount - extraShare) * 100) / 100;
                    }
                }
                return {
                    product_id: Number(item.id),
                    quantity: qty,
                    unit_price: Number(item.price),
                    discount: Math.round((itemBaseDisc + extraShare) * 100) / 100,
                };
            }),
            payments: paymentSplits,
        };

        // Pre-validate stock availability via GET /api/v1/billing/cart/validate-stock (auto-clear out-of-stock items)
        const stockResult = await runValidateCartStock(activeBillingStoreId, { autoClear: true });
        if (stockResult.valid === false) {
            setApiError(stockResult.message);
            setSaleLoading(false);
            saleInFlightRef.current = false;
            return;
        }

        let serverRes = null;
        try {
            // If gateway webhook already finalized this pending order into an invoice, fetch it directly
            if (!splitTenderEnabled && paymentMode === 'UPI' && upiGatewayStatus?.invoice_id && creditNoteDeduction <= 0) {
                serverRes = await getInvoiceById(upiGatewayStatus.invoice_id);
            } else if (!splitTenderEnabled && pendingOrder && pendingOrder.order_id && paymentMode === 'UPI' && creditNoteDeduction <= 0) {
                serverRes = await completePendingOrder(pendingOrder.order_id, {
                    payment_id: pendingOrder.payment_id,
                    payment_method: 'upi',
                    transaction_reference: txnRef || undefined,
                    gateway_response: isUpiGatewayVerified
                        ? `Gateway verified${upiGatewayStatus?.gateway_name ? ` (${upiGatewayStatus.gateway_name})` : ''}`
                        : (txnRef ? `Counter UPI UTR ${txnRef} (Unverified)` : undefined),
                    same_state: totals.sameState !== false,
                    amount_tendered: Number(tenderVal),
                    ...(loyaltyRedeemApplied && loyaltyPointsRedeemed > 0 ? { loyalty_points_redeemed: Number(loyaltyPointsRedeemed) } : {}),
                });
            } else {
                if (pendingOrder && pendingOrder.order_id) {
                    await failPendingOrder(pendingOrder.order_id, {
                        payment_id: pendingOrder.payment_id,
                        reason: splitTenderEnabled
                            ? 'Completed via split tender invoice'
                            : 'Completed via split credit-note + UPI invoice',
                    }).catch(() => {});
                }
                serverRes = await createInvoice(invoicePayload);
            }
        } catch (err) {
            console.error('[Billing] Live createInvoice API error:', err);
            const status = err?.status ?? err?.response?.status;
            // 401 is handled globally by the axios interceptor (refresh / redirect). Don't show a raw 401.
            if (status === 401) {
                setSaleLoading(false);
                saleInFlightRef.current = false;
                return;
            }
            let errDetail = toReadableErrorText(err?.response?.data?.detail)
                || toReadableErrorText(err?.response?.data?.message)
                || toReadableErrorText(err?.response?.data)
                || toReadableErrorText(err?.message)
                || 'Invoice creation failed on server. Please check order details and try again.';

            // Keep pending UPI order intact on UTR/reference/validation errors so cashier can enter UTR or verify via gateway
            const isRecoverableRefError = status === 400 || status === 422 || /utr|rrn|reference|gateway|placeholder/i.test(String(errDetail));
            if (pendingOrder && pendingOrder.order_id && paymentMode === 'UPI' && !isRecoverableRefError) {
                try {
                    await failPendingOrder(pendingOrder.order_id, {
                        payment_id: pendingOrder.payment_id,
                        reason: err?.message || 'Payment failed or cancelled',
                    });
                } catch (failErr) {
                    console.warn('[Billing] Failed to mark pending order as failed:', failErr);
                }
            }

            // Format friendly store messages for stock/inventory constraints
            const rawDetailText = String(errDetail || '');
            if (/out of stock|insufficient stock|not found|not stocked|inactive|unavailable/i.test(rawDetailText)) {
                clearInventoryCache();
                clearProductCache();
                loadProducts();
            }
            if (typeof errDetail === 'string') {
                const invMatch = errDetail.match(/inventory record for product with ID (\d+) in store with ID (\d+) not found/i);
                if (invMatch) {
                    const prodName = cart.find(i => String(i.id) === String(invMatch[1]))?.name || `Product ${invMatch[1]}`;
                    errDetail = `"${prodName}" is not stocked ${selectedStorePlace} yet. Please add stock in Inventory → Stock In before billing.`;
                } else if (/insufficient stock/i.test(errDetail)) {
                    errDetail = `Insufficient stock available ${selectedStorePlace} to fulfill the order.`;
                } else {
                    errDetail = replaceStoreIdMentions(errDetail, selectedStoreActualName);
                }
            }

            setApiError(errDetail);
            setSaleLoading(false);
            saleInFlightRef.current = false;
            return;
        }

        const invoiceBody = unwrapInvoicePayload(serverRes);
        const numericInvoiceId = invoiceBody?.id || invoiceBody?.invoice_id || serverRes?.id || null;

        // Fetch the official invoice record (same record the Tax Invoice PDF is
        // generated from) so the receipt preview and PDF show identical items,
        // GST, totals and the official invoice number. The create response does
        // not reliably carry invoice_number at the top level, so never fabricate
        // `INV-{id}` when the official number can be fetched by invoice ID.
        let invoiceDetails = null;
        if (numericInvoiceId) {
            try {
                invoiceDetails = unwrapInvoicePayload(await getInvoiceById(numericInvoiceId));
            } catch (_) {
                invoiceDetails = null;
            }
        }

        let rawOrderId = invoiceDetails?.order_id
            ?? invoiceBody?.order_id
            ?? serverRes?.order_id
            ?? (pendingOrder?.order_id && paymentMode === 'UPI' && creditNoteDeduction <= 0 ? pendingOrder.order_id : null)
            ?? null;
        let resolvedOrderNumber = invoiceDetails?.order_number
            || invoiceBody?.order_number
            || serverRes?.order_number
            || (pendingOrder?.order_id && rawOrderId != null && Number(pendingOrder.order_id) === Number(rawOrderId)
                ? (pendingOrder.order_number || null)
                : null);

        if (!resolvedOrderNumber && Number(rawOrderId) > 0) {
            try {
                const orderRes = await getOrderById(Number(rawOrderId));
                const orderBody = orderRes?.data ?? orderRes;
                if (
                    orderBody &&
                    (orderBody.store_id == null || Number(orderBody.store_id) === Number(activeBillingStoreId))
                ) {
                    resolvedOrderNumber = orderBody.order_number || null;
                }
            } catch (_) {
                // Keep null if backend order lookup fails
            }
        }

        const resolvedInvoiceId = invoiceDetails?.invoice_number || invoiceBody?.invoice_number
            || (numericInvoiceId ? `INV-${numericInvoiceId}` : invoiceNo);
        setInvoiceNo(String(resolvedInvoiceId));
        const baseCompletedInvoice = invoiceDetails || invoiceBody || serverRes;
        setCompletedInvoice(
            baseCompletedInvoice && typeof baseCompletedInvoice === 'object'
                ? {
                    ...baseCompletedInvoice,
                    store_id: baseCompletedInvoice.store_id ?? Number(activeBillingStoreId),
                    order_id: baseCompletedInvoice.order_id ?? rawOrderId,
                    order_number: baseCompletedInvoice.order_number || resolvedOrderNumber || null,
                }
                : baseCompletedInvoice
        );

        // Snapshot the completed sale for the receipt preview BEFORE
        // resetCurrentOrderFormState() clears cart/customer/payment state below.
        const backendItems = Array.isArray(invoiceDetails?.items) ? invoiceDetails.items : null;
        const localPreviewItems = cart.map(item => ({
            id: item.id,
            name: item.name,
            qty: item.qty,
            price: Number(item.price) || 0,
            discountPerItem: Number(item.discountPerItem) || 0,
            hsn: item.hsn || '',
            barcode: item.barcode || '',
            gstRate: item.gstRate ?? 18,
        }));
        const completedItems = backendItems && backendItems.length > 0
            ? backendItems.map((it, idx) => {
                const localItem = cart.find(ci => String(ci.id) === String(it.product_id ?? it.id));
                return {
                    id: it.id ?? it.product_id ?? localItem?.id ?? idx,
                    name: it.product_name || it.name || localItem?.name || `Item ${it.product_id ?? ''}`,
                    qty: Number(it.quantity ?? it.qty ?? localItem?.qty ?? 1),
                    price: Number(it.unit_price ?? it.price ?? localItem?.price ?? 0),
                    discountPerItem: Number(it.discount ?? localItem?.discountPerItem ?? 0),
                    hsn: it.hsn ?? it.hsn_code ?? localItem?.hsn ?? '',
                    barcode: it.barcode ?? localItem?.barcode ?? '',
                    gstRate: it.gst_rate ?? it.tax_rate ?? localItem?.gstRate ?? 18,
                };
            })
            : localPreviewItems;

        let completedTotals = { ...summaryTotals };
        if (invoiceDetails && (invoiceDetails.total_amount != null || invoiceDetails.subtotal != null)) {
            const backendCgst = Number(invoiceDetails.cgst_amount ?? 0);
            const backendSgst = Number(invoiceDetails.sgst_amount ?? 0);
            const backendIgst = Number(invoiceDetails.igst_amount ?? 0);
            const backendGstTotal = backendCgst + backendSgst + backendIgst;
            const backendDiscountAmount = Number(invoiceDetails.discount_amount ?? summaryTotals.discountAmount ?? 0);
            const backendTaxable = invoiceDetails.total_amount != null
                ? Math.round((Number(invoiceDetails.total_amount) - backendGstTotal) * 100) / 100
                : Number(invoiceDetails.subtotal ?? summaryTotals.taxable ?? 0);
            const backendTotal = Number(invoiceDetails.total_amount ?? invoiceBody?.total_amount ?? summaryTotals.grandTotal ?? 0);
            completedTotals = {
                ...completedTotals,
                subtotal: Math.round((backendTaxable + backendDiscountAmount) * 100) / 100,
                discountAmount: backendDiscountAmount,
                taxable: backendTaxable,
                cgstAmount: backendCgst,
                sgstAmount: backendSgst,
                igstAmount: backendIgst,
                totalGST: backendGstTotal,
                grandTotal: backendTotal,
                netPayable: backendTotal,
                creditNoteApplied: 0,
            };
        }

        const splitLabels = Array.isArray(invoiceDetails?.payments) && invoiceDetails.payments.length > 1
            ? invoiceDetails.payments.map(p => {
                const m = String(p?.payment_mode || '').toLowerCase();
                return m === 'upi' ? 'UPI' : (m.charAt(0).toUpperCase() + m.slice(1));
            })
            : (splitTenderEnabled
                ? splitLegs.filter(l => (Number(l.amount) || 0) > 0).map(l => l.mode)
                : null);
        const rawPayMode = invoiceDetails?.payment_mode || invoiceDetails?.payments?.[0]?.payment_mode || paymentMode;
        const displayPayMode = splitLabels && splitLabels.length > 1
            ? `Split (${splitLabels.join(' + ')})`
            : (String(rawPayMode).toUpperCase() === 'UPI'
                ? 'UPI'
                : (String(rawPayMode).charAt(0).toUpperCase() + String(rawPayMode).slice(1).toLowerCase()));

        const completedSaleSnapshot = {
            id: numericInvoiceId,
            storeId: Number(activeBillingStoreId),
            orderId: rawOrderId,
            orderNumber: resolvedOrderNumber || null,
            invoiceNumber: String(resolvedInvoiceId),
            date: invoiceDetails?.created_at || invoiceBody?.created_at || new Date().toISOString(),
            customerName: invoiceDetails?.customer_name || customer.name.trim() || selectedCustomer?.name || 'Walk-in Customer',
            customerPhone: invoiceDetails?.customer_phone || customer.phone.trim() || selectedCustomer?.phone || '',
            customerGstin: invoiceDetails?.customer_gstin || invoiceDetails?.gstin || (customer.gstin && customer.gstin !== '—' ? customer.gstin : ''),
            paymentMode: displayPayMode,
            cashTendered: invoiceDetails?.payments?.[0]?.amount_tendered ?? (cashTendered ? Number(cashTendered) : tenderVal),
            changeDue: invoiceDetails?.payments?.[0]?.change_due ?? changeVal,
            loyaltyEarned: selectedCustomer ? Math.floor(finalGrandTotal / 100) : 0,
            loyaltyPointsRedeemed,
            items: completedItems,
            totals: completedTotals,
        };

        const newInvoice = {
            id: resolvedInvoiceId,
            server_id: serverRes?.id || null,
            store_id: Number(activeBillingStoreId),
            order_id: rawOrderId,
            order_number: resolvedOrderNumber || null,
            customer: customer.name.trim() || selectedCustomer?.name || 'Walk-in Customer',
            phone: customer.phone.trim() || selectedCustomer?.phone || '—',
            gstin: customer.gstin.trim() || selectedCustomer?.gstin || '—',
            date: new Date().toISOString().split('T')[0],
            paymentMode,
            cashTendered: tenderVal,
            changeDue: changeVal,
            taxable: totals.taxable != null ? totals.taxable : (totals.subtotal - (totals.discountAmount || 0)),
            cgst: totals.cgstAmount,
            sgst: totals.sgstAmount,
            igst: totals.igstAmount,
            total: finalGrandTotal,
            rate: totals.gstRate,
            gst: totals.totalGST,
            items: cart.map((item, idx) => {
                const itemRate = (billGstRate !== null && billGstRate !== undefined && billGstRate !== 'auto')
                    ? Number(billGstRate)
                    : Number(item.gstRate ?? (item.tax_rate ?? (item.gst_rate ?? 18)));
                const lineTaxable = (item.price - (item.discountPerItem || 0)) * item.qty;
                return {
                    itemNo: idx + 1,
                    id: item.id,
                    name: item.name,
                    qty: item.qty,
                    price: item.price,
                    discount: item.discountPerItem || 0,
                    taxable: lineTaxable,
                    rate: itemRate,
                    gst: Math.round(((lineTaxable * itemRate) / 100) * 100) / 100,
                    hsn: item.hsn || '',
                    barcode: item.barcode || '',
                };
            }),
        };

        try {
            const stored = localStorage.getItem('gst_invoices');
            let invoicesList = stored ? JSON.parse(stored) : [];
            if (!Array.isArray(invoicesList)) invoicesList = [];
            if (!invoicesList.some(inv => String(inv.id) === String(newInvoice.id))) {
                invoicesList.unshift(newInvoice);
                localStorage.setItem('gst_invoices', JSON.stringify(invoicesList));
            }

            // Sync payment to Payments & Settlements register
            const storedPayments = localStorage.getItem('retail_pos_payments');
            const paymentsList = storedPayments ? JSON.parse(storedPayments) : [];
            paymentsList.unshift({
                id: serverRes?.id || Date.now(),
                store_id: Number(activeBillingStoreId),
                order_id: rawOrderId || serverRes?.id || parseInt(String(resolvedInvoiceId).replace(/\D/g, '').slice(-4), 10) || 1001,
                order_number: resolvedOrderNumber || null,
                invoice_number: resolvedInvoiceId,
                payment_method: paymentMode.toUpperCase(),
                amount: finalGrandTotal,
                status: 'completed',
                transaction_id: txnRef || null,
                gateway_name: paymentMode === 'Card'
                    ? (cardRrn ? `EDC Slip RRN ${cardRrn}` : 'Pine Labs / Card EDC')
                    : paymentMode === 'UPI'
                        ? (qrData?.upi_id ? `Dynamic UPI QR (${qrData.upi_id})` : 'PhonePe Counter QR')
                        : 'Counter Drawer 1',
                created_at: new Date().toISOString(),
            });
            localStorage.setItem('retail_pos_payments', JSON.stringify(paymentsList));
        } catch (e) {
            console.error('Error saving invoice/payment to localStorage:', e);
        }

        // ── Live Backend Payments Module Sync (/api/v1/payments) ──
        // Note: POST /api/v1/invoices & pending-order/complete already record paymentSplits atomically.
        const resolvedOrderId = rawOrderId || serverRes?.order_id || serverRes?.id || null;
        const invoiceAlreadyRecordedPayments =
            (Array.isArray(serverRes?.payments) && serverRes.payments.length > 0) ||
            (Boolean(numericInvoiceId) && paymentSplits.length > 0) ||
            (!splitTenderEnabled && paymentMode === 'UPI' && Boolean(pendingOrder?.order_id) && creditNoteDeduction <= 0);
        try {
            if (!invoiceAlreadyRecordedPayments && Number(resolvedOrderId) > 0) {
                const existingPayments = await getPayments({ order_id: Number(resolvedOrderId) }).catch(() => null);
                const existingItems = Array.isArray(existingPayments)
                    ? existingPayments
                    : (Array.isArray(existingPayments?.items) ? existingPayments.items : []);
                if (existingItems.length === 0) {
                    await createPayment({
                        order_id: Number(resolvedOrderId),
                        payment_method: (splitTenderEnabled ? (paymentSplits[0]?.payment_mode || 'cash') : (paymentMode || 'cash')).toLowerCase(),
                        amount: Math.max(1, Number(targetPayable > 0 ? targetPayable : finalGrandTotal)),
                        transaction_id: txnRef || undefined,
                    });
                }
            }
        } catch (paySyncErr) {
            console.warn('[Billing] Note during live payment sync to payments module:', paySyncErr?.message || paySyncErr);
        }

        // ── Credit Note Redemption on Backend ──
        if (creditNoteDeduction > 0 && creditNoteData) {
            try {
                await redeemCreditNote({
                    credit_note_no: String(creditNoteData.credit_note_number || creditNoteData.note_number || creditNoteInput.trim()),
                    amount_to_redeem: creditNoteDeduction,
                    invoice_id: serverRes?.id || null,
                    notes: `Redeemed at POS for Invoice ${resolvedInvoiceId}`
                });
            } catch (cnErr) {
                console.warn('[Billing] Credit note redemption warning:', cnErr?.message || cnErr);
            }
        }

        // ── Loyalty Earn & Redeem Execution + WhatsApp Alert ──
        if (activeCustomerId) {
            // 1. Redeem points if applied
            if (loyaltyRedeemApplied && loyaltyPointsRedeemed > 0) {
                try {
                    await redeemLoyalty({
                        customer_id: activeCustomerId,
                        points: Number(loyaltyPointsRedeemed)
                    });
                } catch (loyErr) {
                    console.warn('[Billing] Loyalty redeem error:', loyErr?.message || loyErr);
                }
            }

            // 2. Earn loyalty points on order (1 pt per ₹100 of bill total)
            const earnedPts = Math.floor(finalGrandTotal / 100);
            if (earnedPts > 0) {
                try {
                    await earnLoyalty({
                        customer_id: activeCustomerId,
                        points: earnedPts,
                        invoice_id: serverRes?.id || null,
                        reason: `POS Invoice ${resolvedInvoiceId} Reward`
                    });
                } catch (loyErr) {
                    console.warn('[Billing] Loyalty earn error:', loyErr?.message || loyErr);
                }
            }

            // 3. Send WhatsApp receipt alert
            const cleanCustPhone = (customer.phone || selectedCustomer?.phone || '').replace(/\D/g, '');
            if (cleanCustPhone.length === 10) {
                try {
                    const storeDisplayName = effectiveBranding?.store_name || effectiveBranding?.company_name || 'RetailOS';
                    const remainingBalance = Math.max(0, customerLoyaltyPoints - (loyaltyRedeemApplied ? loyaltyPointsRedeemed : 0) + earnedPts);
                    await sendCustomerWhatsapp({
                        customer_id: activeCustomerId,
                        channel: 'whatsapp',
                        communication_type: 'WHATSAPP',
                        message: `Dear ${customer.name || 'Shopper'}, your tax invoice ${resolvedInvoiceId} of ₹${finalGrandTotal.toLocaleString('en-IN')} has been successfully generated at ${storeDisplayName}. You earned ${earnedPts} loyalty points on this order! Your total loyalty balance is ${remainingBalance} pts (Worth ₹${(remainingBalance * 0.10).toFixed(2)} store credit). Thank you for shopping with us! 🙏`
                    });
                } catch (wErr) {
                    console.warn('[Billing] WhatsApp receipt error:', wErr?.message || wErr);
                }
            }
        }

        setSaleLoading(false);
        saleInFlightRef.current = false;
        // Backend has confirmed invoice/sale creation: now wipe server cart & linked customer
        // so returning to POS Billing always starts with a fresh empty cart.
        try {
            await clearCart(activeBillingStoreId, { force: true });
        } catch (cartClrErr) {
            await forceClearServerCartForStore(activeBillingStoreId, cartClrErr);
        }
        try {
            await removeCartCustomer(activeBillingStoreId, { force: true });
        } catch (_) { /* ignore */ }
        // Clear cart and order state for a new transaction, then open backend thermal print directly
        const createdInvId = numericInvoiceId || invoiceBody?.id || serverRes?.id || null;
        resetCurrentOrderFormState();
        setCompletedInvoice(invoiceDetails || invoiceBody || serverRes);
        setCompletedSale(completedSaleSnapshot);
        openBackendPrintModal(createdInvId, 'thermal', thermalPaperWidth);
        // Refresh backend inventory quantities after completing checkout
        clearInventoryCache();
        clearProductCache();
        loadProducts();
    };

    const handleDownloadReceiptPdf = async () => {
        const invId = completedSale?.id || completedInvoice?.id || completedInvoice?.server_id;
        if (!invId) return;
        setPdfLoading(true);
        try {
            if (printDocTab === 'thermal') {
                const cacheKey = `${invId}:${thermalPaperWidth}`;
                let pdfUrl = thermalPdfCacheRef.current[cacheKey] || thermalPdfUrl;
                if (!pdfUrl) {
                    const pdfRes = await getInvoiceThermal(invId, { mode: 'pdf', paper_width: thermalPaperWidth, is_reprint: false });
                    if (!pdfRes?.url) throw new Error('Backend did not return a thermal receipt PDF.');
                    pdfUrl = pdfRes.url;
                    thermalPdfCacheRef.current[cacheKey] = pdfUrl;
                    setThermalPdfUrl(pdfUrl);
                }
                const a = document.createElement('a');
                a.href = pdfUrl;
                a.download = `POS_Bill_${thermalPaperWidth}_${completedSale?.invoiceNumber || completedInvoice?.invoice_number || invId}.pdf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } else {
                await downloadInvoicePdf(invId, { invoiceNumber: completedSale?.invoiceNumber || completedInvoice?.invoice_number || invoiceNo });
            }
        } catch (err) {
            console.warn('[Billing] PDF download error:', err);
            setThermalError(toReadableErrorText(err?.message, 'Failed to download PDF.'));
        } finally {
            setPdfLoading(false);
        }
    };

    const handleReset = async () => {
        setApiError('');
        qrRequestSeqRef.current += 1;
        const activePending = pendingOrderRef.current;
        if (activePending && activePending.order_id) {
            failPendingOrder(activePending.order_id, {
                payment_id: activePending.payment_id,
                reason: 'Cart cleared by cashier',
            }).catch(() => {});
        }
        try {
            await clearCart(selectedStoreId, { force: true });
        } catch (err) {
            await forceClearServerCartForStore(selectedStoreId, err);
        }
        try {
            await removeCartCustomer(selectedStoreId, { force: true });
        } catch (_) { }
        resetCurrentOrderFormState();
    };

    // ── Backend Print Modal: Thermal 58mm/80mm (GET /invoices/{id}/thermal) & Tax Invoice (GET /invoices/{id}/pdf) ──
    const openBackendPrintModal = async (explicitInvId = null, tab = 'thermal', paperWidth = thermalPaperWidth) => {
        const invId = explicitInvId || completedSale?.id || completedInvoice?.id || completedInvoice?.server_id;
        setPrintDocTab(tab);
        setShowThermalPreview(true);
        setThermalError('');

        if (!invId) {
            setThermalError('Saved backend invoice ID not found for printing.');
            return;
        }

        if (tab === 'thermal') {
            const cacheKey = `${invId}:${paperWidth}`;
            if (thermalPdfCacheRef.current[cacheKey]) {
                setThermalPdfUrl(thermalPdfCacheRef.current[cacheKey]);
                return;
            }
            setThermalLoading(true);
            try {
                const res = await getInvoiceThermal(invId, { mode: 'pdf', paper_width: paperWidth, is_reprint: false });
                if (!res?.url) {
                    throw new Error('Backend did not return a thermal receipt PDF.');
                }
                thermalPdfCacheRef.current[cacheKey] = res.url;
                setThermalPdfUrl(res.url);
            } catch (err) {
                console.warn('[Billing] Thermal receipt error:', err);
                setThermalError(toReadableErrorText(err?.message, 'Failed to load backend Thermal Bill. Please try again.'));
            } finally {
                setThermalLoading(false);
            }
        } else {
            if (taxInvoicePdfUrl) return;
            setTaxInvoiceLoading(true);
            try {
                const res = await previewInvoicePdf(invId, {
                    document_type: 'invoice',
                    invoiceNumber: completedSale?.invoiceNumber || completedInvoice?.invoice_number || invoiceNo,
                    accept: 'application/pdf, application/json',
                });
                if (!res?.url) {
                    throw new Error('Backend did not return Tax Invoice preview.');
                }
                setTaxInvoiceMimeType(res.mimeType || res.blob?.type || 'application/pdf');
                setTaxInvoicePdfUrl((prev) => {
                    if (prev && prev !== res.url) window.URL.revokeObjectURL(prev);
                    return res.url;
                });
            } catch (err) {
                console.warn('[Billing] Tax Invoice preview error:', err);
                setThermalError(toReadableErrorText(err?.message, 'Failed to load backend Tax Invoice. Please try again.'));
            } finally {
                setTaxInvoiceLoading(false);
            }
        }
    };

    const handleSwitchBackendPrintTab = (nextTab) => {
        setPrintDocTab(nextTab);
        setThermalError('');
        const invId = completedSale?.id || completedInvoice?.id || completedInvoice?.server_id;
        if (!invId) return;
        if (nextTab === 'thermal') {
            const cacheKey = `${invId}:${thermalPaperWidth}`;
            if (thermalPdfCacheRef.current[cacheKey]) {
                setThermalPdfUrl(thermalPdfCacheRef.current[cacheKey]);
            } else {
                openBackendPrintModal(invId, 'thermal', thermalPaperWidth);
            }
        } else if (nextTab === 'tax_invoice' && !taxInvoicePdfUrl) {
            openBackendPrintModal(invId, 'tax_invoice', thermalPaperWidth);
        }
    };

    const handleThermalPaperWidthChange = (nextWidth) => {
        setThermalPaperWidth(nextWidth);
        const invId = completedSale?.id || completedInvoice?.id || completedInvoice?.server_id;
        if (invId) {
            openBackendPrintModal(invId, 'thermal', nextWidth);
        }
    };

    const printPdfUrlCleanly = (pdfUrl) => {
        if (!pdfUrl) return;
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.src = pdfUrl;
        document.body.appendChild(iframe);
        iframe.onload = () => {
            try {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
            } catch (_) {
                const win = window.open(pdfUrl, '_blank');
                if (!win) {
                    setThermalError('Pop-up window blocked. Please allow pop-ups to print this document.');
                }
            }
            setTimeout(() => {
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 60000);
        };
    };

    const handlePrintThermalPdf = async () => {
        const invId = completedSale?.id || completedInvoice?.id || completedInvoice?.server_id;
        if (!invId || printingNow) return;
        setThermalError('');
        setPrintingNow(true);
        try {
            if (thermalPrintFrameRef.current?.contentWindow) {
                try {
                    thermalPrintFrameRef.current.contentWindow.focus();
                    thermalPrintFrameRef.current.contentWindow.print();
                    return;
                } catch (_) { /* fall through to popup print */ }
            }
            const activeUrl = printDocTab === 'tax_invoice' ? (taxInvoicePrintPdfUrl || taxInvoicePdfUrl) : thermalPdfUrl;
            if (activeUrl) {
                printPdfUrlCleanly(activeUrl);
            }
        } catch (err) {
            console.warn('[Billing] Print error:', err);
            setThermalError(toReadableErrorText(err?.message, 'Unable to prepare document for printing.'));
        } finally {
            setPrintingNow(false);
        }
    };

    const closeThermalPreview = () => {
        setShowThermalPreview(false);
        setPrintDocTab('thermal');
        setPrintingNow(false);
        setThermalError('');
        clearThermalPdfCache();
        setThermalPdfUrl(null);
        setTaxInvoicePdfUrl((prev) => {
            if (prev) window.URL.revokeObjectURL(prev);
            return null;
        });
        setTaxInvoicePrintPdfUrl((prev) => {
            if (prev) window.URL.revokeObjectURL(prev);
            return null;
        });
        setTaxInvoiceMimeType('application/pdf');
        setCompletedInvoice(null);
        setCompletedSale(null);
    };

    // ── Export GSTR-1 Report directly from POS Billing ─────────────────────
    const handleDownloadGstr1 = async () => {
        setGstrExportLoading(true);
        try {
            await exportReport({ report_type: 'gst_sales', format: 'xlsx' });
            setGstrExportLoading(false);
            return;
        } catch (err) {
            console.warn('[Billing] exportReport server endpoint failed or offline, falling back to CSV:', err?.message || err);
        } finally {
            setGstrExportLoading(false);
        }

        try {
            const stored = localStorage.getItem('gst_invoices');
            let invoicesList = stored ? JSON.parse(stored) : [];
            if (!Array.isArray(invoicesList)) invoicesList = [];

            // If current cart has items and isn't yet saved, include current order
            if (cart.length > 0) {
                const currentInv = {
                    id: invoiceNo,
                    customer: customer.name.trim() || 'Walk-in Customer',
                    gstin: customer.gstin.trim() || '—',
                    date: new Date().toISOString().split('T')[0],
                    taxable: totals.taxable,
                    rate: totals.gstRate,
                    cgst: totals.cgstAmount,
                    sgst: totals.sgstAmount,
                    igst: totals.igstAmount,
                    total: totals.grandTotal,
                };
                if (!invoicesList.some(inv => inv.id === invoiceNo)) {
                    invoicesList = [currentInv, ...invoicesList];
                }
            }

            const headers = ['Invoice ID', 'Customer Name', 'GSTIN', 'Date', 'Taxable Value', 'GST Rate (%)', 'CGST', 'SGST', 'IGST', 'Total GST', 'Invoice Total'];
            const rows = invoicesList.map(inv => [
                `"${String(inv.id || '').replace(/"/g, '""')}"`,
                `"${String(inv.customer || 'Walk-in Customer').replace(/"/g, '""')}"`,
                `"${String(inv.gstin || '—').replace(/"/g, '""')}"`,
                `"${String(inv.date || new Date().toISOString().split('T')[0]).replace(/"/g, '""')}"`,
                Number(inv.taxable || 0).toFixed(2),
                Number(inv.rate || totals.gstRate),
                Number(inv.cgst || 0).toFixed(2),
                Number(inv.sgst || 0).toFixed(2),
                Number(inv.igst || 0).toFixed(2),
                (Number(inv.cgst || 0) + Number(inv.sgst || 0) + Number(inv.igst || 0)).toFixed(2),
                Number(inv.total || 0).toFixed(2),
            ]);

            const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.setAttribute('download', `GSTR1_Report_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 250);
        } catch (err) {
            console.error('Error downloading GSTR-1 in POS Billing:', err);
        }
    };

    const totalUnits = cart.reduce((s, i) => s + i.qty, 0);

    // ── Apply discount via API ───────────────────────────────────────────
    const handleApplyDiscount = useCallback(async () => {
        const trimmedCoupon = couponCode.trim().toUpperCase();
        const discVal = Number(billDiscount);
        const discType = discountType;

        if (discVal <= 0 && !trimmedCoupon) {
            setApiError('Enter a discount value or coupon code to apply.');
            setTimeout(() => setApiError(''), 3500);
            return;
        }
        setDiscountLoading(true);
        setApiError('');
        try {
            const isCouponTab = activePromoTab === 'coupon';
            const payload = {
                store_id: selectedStoreId,
                discount_type: isCouponTab ? 'coupon' : (discType === 'percentage' ? 'percentage' : 'fixed'),
                value: Number(discVal) || 0,
                coupon_code: isCouponTab ? (trimmedCoupon || null) : null,
            };
            let response;
            try {
                response = await applyDiscount(payload);
            } catch (discErr) {
                if (isStoreCartMismatchError(discErr)) {
                    await resyncLocalCartToStore(selectedStoreId, cart, selectedCustomer, discErr);
                    response = await applyDiscount(payload);
                } else {
                    throw discErr;
                }
            }
            if (response) {
                setServerCart(response);
                if (response?.items && response.items.length > 0) {
                    syncCartWithServer(response.items);
                }
            }
            setDiscountApplied(true);
        } catch (err) {
            console.error('[Billing] applyDiscount API error:', err);
            const errMsg = toReadableErrorText(err?.response?.data?.detail)
                || toReadableErrorText(err?.response?.data?.message)
                || toReadableErrorText(err?.response?.data)
                || toReadableErrorText(err?.message)
                || 'Failed to apply coupon or discount';
            setApiError(replaceStoreIdMentions(errMsg, selectedStoreActualName));
            setDiscountApplied(false);
            setTimeout(() => setApiError(''), 4000);
        } finally {
            setDiscountLoading(false);
        }
    }, [activePromoTab, billDiscount, couponCode, discountType, selectedStoreId, cart, selectedCustomer, selectedStoreActualName, syncCartWithServer, isStoreCartMismatchError, resyncLocalCartToStore]);

    const handleClearDiscount = useCallback(() => {
        setBillDiscount(0);
        setCouponCode('');
        setDiscountApplied(false);
        // Remove discount from server cart totals by resetting to raw cart
        setServerCart(prev => prev ? { ...prev, discount_amount: '0.00', coupon_code: null } : prev);
    }, []);
    // ──────────────────────────────────────────────────────────────────────

    return (
        <div className="pos-shell">

            {/* ── Offline Mode Banner ── */}
            {offlineMode && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    zIndex: 2000,
                    background: 'linear-gradient(90deg, #fef3c7 0%, #fde68a 100%)',
                    borderBottom: '1px solid #f59e0b',
                    padding: '7px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#92400e',
                    boxShadow: '0 2px 8px rgba(245,158,11,0.15)',
                }}>
                    <span style={{ fontSize: 15 }}>⚠️</span>
                    <span>
                        <strong>Offline mode</strong> — server unavailable, cart is saved locally.
                    </span>
                    <span style={{
                        marginLeft: 12,
                        fontSize: 11,
                        background: '#fcd34d',
                        borderRadius: 6,
                        padding: '2px 8px',
                        color: '#78350f',
                        fontWeight: 700,
                    }}>Totals calculated locally</span>
                </div>
            )}

            {/* ── LEFT: Product Catalog ── */}
            <div className={`pos-left${!isOrderPanelOpen && cart.length > 0 ? ' pos-left--has-mobile-bar' : ''}`}>

                {/* Top bar */}
                <div className="pos-left-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                        <div
                            className="pos-header-icon-box"
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: 12,
                                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#ffffff',
                                fontSize: 20,
                                boxShadow: '0 4px 10px rgba(79, 70, 229, 0.25)',
                                flexShrink: 0,
                            }}
                        >
                            <BsReceiptCutoff />
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <h1
                                    className="pos-page-title"
                                    style={{
                                        fontSize: 22,
                                        fontWeight: 800,
                                        color: '#0f172a',
                                        margin: 0,
                                        letterSpacing: '-0.02em',
                                        lineHeight: 1.25,
                                    }}
                                >
                                    POS Billing
                                </h1>
                            </div>
                            <div
                                className="pos-page-subtitle"
                                style={{
                                    fontSize: 13,
                                    color: '#64748b',
                                    margin: '3px 0 0',
                                    fontWeight: 500,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <span className="pos-status-dot" style={{ display: 'inline-block' }} />
                                Active Terminal • {productsLoading ? 'Loading Catalog…' : `${filteredProducts.length} Products Available`}
                            </div>
                        </div>
                    </div>
                    <div className="pos-search-row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        {/* 1. Search Product */}
                        <div className="pos-search-wrap">
                            <BsSearch className="pos-search-icon" size={13} />
                            <input
                                type="text"
                                className="pos-search-input"
                                placeholder="Search Product"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    className="pos-search-clear-btn"
                                    onClick={() => setSearchQuery('')}
                                    title="Clear search"
                                    aria-label="Clear product search"
                                >
                                    <BsX size={15} />
                                </button>
                            )}
                        </div>

                        {/* 2. Category (placeholder "Select Category" until chosen) */}
                        <PosFilterDropdown
                            id="pos-category-dropdown"
                            ariaLabel="Filter products by category"
                            value={selectedCategory ?? SELECT_CATEGORY_VALUE}
                            label={selectedCategory == null
                                ? 'Active & In Stock'
                                : (dynamicCategories.find(c => String(c.id) === String(selectedCategory))?.name || 'Active & In Stock')}
                            options={dynamicCategories.map(cat => ({ value: cat.id, label: cat.name }))}
                            isOpen={openToolbarDropdown === 'category'}
                            onToggle={() => setOpenToolbarDropdown(prev => prev === 'category' ? null : 'category')}
                            onSelect={(val) => {
                                // Re-selecting "Select Category" returns to the initial
                                // placeholder view (active + in-stock products only)
                                setSelectedCategory(val === SELECT_CATEGORY_VALUE ? null : val);
                                setOpenToolbarDropdown(null);
                            }}
                            minWidth={145}
                            maxWidth={210}
                        />

                        {/* 3. Hold Bill / Held Bills */}
                        <button
                            type="button"
                            className="pos-toolbar-action-btn"
                            onClick={() => {
                                setHeldModalError('');
                                setSelectedHeldCart(null);
                                setShowHeldModal(true);
                                loadHeldCarts();
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                height: 40,
                                padding: '0 14px',
                                background: heldCarts.length > 0 ? '#fffbeb' : '#fff',
                                border: `1px solid ${heldCarts.length > 0 ? '#f59e0b' : '#cbd5e1'}`,
                                color: heldCarts.length > 0 ? '#b45309' : '#334155',
                                borderRadius: 10,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                whiteSpace: 'nowrap',
                                boxSizing: 'border-box',
                            }}
                            title="View and recall parked bills"
                        >
                            <BsClockHistory size={14} color={heldCarts.length > 0 ? '#f59e0b' : '#64748b'} />
                            <span>Held Bills</span>
                            {heldCarts.length > 0 && (
                                <span style={{
                                    background: '#f59e0b',
                                    color: '#fff',
                                    borderRadius: 10,
                                    fontSize: 10,
                                    padding: '1px 6px',
                                    fontWeight: 800
                                }}>
                                    {heldCarts.length}
                                </span>
                            )}
                        </button>

                        {/* 4. Create Order / Current Order */}
                        {!isOrderPanelOpen && (
                            <button
                                type="button"
                                className="pos-open-order-btn"
                                onClick={() => setIsOrderPanelOpen(true)}
                                style={{
                                    height: 40,
                                    padding: '0 16px',
                                    borderRadius: 10,
                                    fontSize: 13,
                                    fontWeight: 700,
                                    boxSizing: 'border-box',
                                }}
                                title="Open Current Order Panel"
                            >
                                <BsReceiptCutoff size={15} />
                                <span>Current Order</span>
                                {cart.length > 0 && (
                                    <span className="pos-open-order-badge">
                                        {totalUnits}
                                    </span>
                                )}
                            </button>
                        )}

                        {/* 5. Scan Barcode */}
                        <button
                            type="button"
                            id="pos-scan-barcode-btn"
                            className="pos-toolbar-action-btn"
                            onClick={() => setShowBarcodeModal(true)}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                height: 40,
                                padding: '0 14px',
                                background: '#eef2ff',
                                border: '1px solid #c7d2fe',
                                color: '#4338ca',
                                borderRadius: 10,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                boxSizing: 'border-box',
                            }}
                            title="Open Barcode Scanner & Product Barcodes"
                        >
                            <BsUpcScan size={14} />
                            <span>Scan Barcode</span>
                        </button>
                    </div>

                    {/* Scan Barcode Section feedback */}
                    {lastScanned && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 600,
                            background: lastScanned.success ? '#ecfdf5' : '#fef2f2',
                            color: lastScanned.success ? '#065f46' : '#991b1b',
                            border: `1px solid ${lastScanned.success ? '#a7f3d0' : '#fecaca'}`,
                            marginTop: 8,
                            width: '100%',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <BsUpcScan size={13} />
                                {lastScanned.success ? (
                                    <span>
                                        Scanned Barcode: <strong>{lastScanned.barcode}</strong> — {lastScanned.name} added to cart!
                                    </span>
                                ) : (
                                    <span>
                                        Barcode <strong>"{lastScanned.barcode}"</strong>: {toReadableErrorText(lastScanned.error, 'Unable to scan barcode')}
                                    </span>
                                )}
                            </div>
                            <button
                                onClick={() => setLastScanned(null)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', display: 'flex', padding: 0 }}
                            >
                                <BsX size={16} />
                            </button>
                        </div>
                    )}
                </div>

                {/* Product grid */}
                <div className="pos-product-grid custom-scrollbar">
                    {productsLoading ? (
                        <div className="pos-empty-state" style={{ gridColumn: '1 / -1', padding: '60px 20px', textAlign: 'center' }}>
                            <BsBoxSeam size={36} color="#6366f1" />
                            <p style={{ marginTop: 12, fontWeight: 600, color: '#4b5563', fontSize: 14 }}>Connecting to backend catalog...</p>
                            <span style={{ fontSize: 12, color: '#9ca3af' }}>Loading live products and categories from server</span>
                        </div>
                    ) : productsError && products.length === 0 ? (
                        <div className="pos-empty-state" style={{ gridColumn: '1 / -1', padding: '50px 20px', textAlign: 'center' }}>
                            <BsExclamationTriangle size={36} color="#ef4444" style={{ margin: '0 auto 12px' }} />
                            <p style={{ fontWeight: 600, color: '#1f2937', fontSize: 14 }}>Unable to load live backend products</p>
                            <span style={{ fontSize: 12, color: '#6b7280', display: 'block', maxWidth: 450, margin: '6px auto 16px' }}>{toReadableErrorText(productsError, 'Unable to load products')}</span>
                            <button
                                type="button"
                                onClick={() => loadProducts()}
                                style={{
                                    background: '#4f46e5', color: '#fff', border: 'none', borderRadius: 6,
                                    padding: '7px 18px', fontSize: 12, fontWeight: 600, cursor: 'pointer'
                                }}
                            >
                                Retry Connection
                            </button>
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="pos-empty-state" style={{ gridColumn: '1 / -1', padding: '50px 20px', textAlign: 'center' }}>
                            <BsBoxSeam size={40} color="#9ca3af" />
                            <p style={{ marginTop: 12, fontWeight: 600, color: '#4b5563', fontSize: 14 }}>
                                {searchQuery || (selectedCategory && selectedCategory !== 'all')
                                    ? 'No matching products found'
                                    : 'No products available for this store'}
                            </p>
                            <span style={{ fontSize: 12, color: '#9ca3af' }}>
                                {searchQuery || (selectedCategory && selectedCategory !== 'all')
                                    ? 'Try adjusting your search or category filter'
                                    : 'Only products with inventory in the selected store are listed. Switch store or stock inventory for this location.'}
                            </span>
                        </div>
                    ) : (
                        filteredProducts.map(product => {
                            const inCart = cart.find(i => i.id === product.id);
                            const currentQty = inCart?.qty || 0;
const availableStock = product.stock != null ? Number(product.stock) : 0;
                            const isInactive = product.isActive === false || product.status === 'Inactive';
                            const isOutOfStock = isInactive || isProductOutOfStock(product) || availableStock <= 0;
                            const maxAllowedQty = Math.min(availableStock, MAX_QTY);
                            const isAtMaxLimit = isOutOfStock || currentQty >= maxAllowedQty;
                            return (
                                <div
                                    key={product.id}
                                    className={`pos-product-card${inCart ? ' pos-product-card--in-cart' : ''}`}
                                    aria-disabled={isOutOfStock}
                                    title={isInactive ? `${product.name} is Inactive` : isOutOfStock ? `${product.name} is Out of Stock` : undefined}
                                    style={{
                                        position: 'relative',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        background: inCart ? '#fafafe' : '#ffffff',
                                        border: inCart ? '1.5px solid #818cf8' : '1.5px solid #e2e8f0',
                                        cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                                        opacity: isOutOfStock ? 0.6 : 1,
                                        transition: 'all 0.2s ease',
                                    }}
                                    onClick={() => {
                                        if (isAtMaxLimit) {
                                            showStockWarning(product.name, isOutOfStock ? 0 : availableStock);
                                        } else {
                                            addToCart(product);
                                        }
                                    }}
                                >
                                    <div
                                        className="pos-product-image"
                                        style={{
                                            width: '100%',
                                            borderRadius: 10,
                                            overflow: 'hidden',
                                            background: '#f8fafc',
                                            border: '1px solid #f1f5f9',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            marginBottom: 6,
                                            flexShrink: 0,
                                        }}
                                    >
                                        <img
                                            src={resolveProductImage(product)}
                                            alt={product.name}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.25s ease' }}
                                            onError={(e) => {
                                                if (!e.target.dataset.triedFallback) {
                                                    e.target.dataset.triedFallback = 'true';
                                                    e.target.src = LOCAL_PRODUCT_IMAGES.parleG;
                                                }
                                            }}
                                        />
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 1, flexShrink: 0 }}>
                                        <span
                                            className="pos-product-cat"
                                            style={{
                                                fontSize: 10,
                                                fontWeight: 800,
                                                color: '#6366f1',
                                                textTransform: 'uppercase',
                                                letterSpacing: '0.06em',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {product.category}
                                        </span>
                                        {product.discount > 0 && (
                                            <span style={{
                                                fontSize: 9,
                                                fontWeight: 800,
                                                color: '#dc2626',
                                                background: '#fef2f2',
                                                border: '1px solid #fecaca',
                                                borderRadius: 4,
                                                padding: '1px 5px',
                                                whiteSpace: 'nowrap',
                                            }}>
                                                ₹{product.discount} OFF
                                            </span>
                                        )}
                                    </div>
                                    <h3
                                        className="pos-product-name"
                                        title={product.name}
                                        style={{
                                            fontSize: 13.5,
                                            fontWeight: 700,
                                            color: '#0f172a',
                                            lineHeight: 1.35,
                                            minHeight: 18,
                                            margin: '4px 0 4px',
                                            flexShrink: 0,
                                            display: '-webkit-box',
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: 'vertical',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            wordBreak: 'break-word',
                                        }}
                                    >
                                        {product.name}
                                    </h3>
                                    <div className="pos-product-price-row">
                                        {product.discount > 0 ? (
                                            <>
                                                <span className="pos-product-price" style={{ color: '#10b981', fontSize: 14.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
                                                    ₹{(product.price - product.discount).toLocaleString('en-IN')}
                                                </span>
                                                <span style={{ fontSize: 10.5, color: '#9ca3af', textDecoration: 'line-through', whiteSpace: 'nowrap' }}>
                                                    ₹{product.price.toLocaleString('en-IN')}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="pos-product-price" style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                                ₹{product.price.toLocaleString('en-IN')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="pos-product-actions-row">
                                        <span
                                            className="pos-product-stock-pill"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                fontSize: 9.5,
                                                fontWeight: 700,
                                                color: isOutOfStock ? '#ef4444' : '#059669',
                                                background: isOutOfStock ? '#fef2f2' : '#ecfdf5',
                                                border: `1px solid ${isOutOfStock ? '#fecaca' : '#a7f3d0'}`,
                                                borderRadius: 6,
                                                padding: '2px 5px',
                                                whiteSpace: 'nowrap',
                                                flexShrink: 1,
                                            }}
                                        >
                                            <span style={{
                                                width: 5,
                                                height: 5,
                                                borderRadius: '50%',
                                                background: isOutOfStock ? '#ef4444' : '#10b981',
                                                display: 'inline-block',
                                            }} />
                                            {isInactive ? 'Inactive' : isOutOfStock ? 'Out of Stock' : `${availableStock} In Stock`}
                                        </span>
                                        <div
                                            className="pos-card-qty-ctrl"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <button
                                                type="button"
                                                className="pos-card-qty-btn pos-card-qty-btn--minus"
                                                aria-label={`Decrease ${product.name} quantity`}
                                                disabled={currentQty <= 0}
                                                title={currentQty <= 0 ? 'Quantity is 0' : (currentQty === 1 ? 'Remove from current order' : 'Decrease quantity')}
                                                style={{
                                                    cursor: currentQty <= 0 ? 'not-allowed' : 'pointer',
                                                    opacity: currentQty <= 0 ? 0.65 : 1,
                                                }}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (currentQty > 0) {
                                                        updateQty(product.id, -1);
                                                    }
                                                }}
                                            >
                                                <BsDash size={13} />
                                            </button>
                                            <span className="pos-qty-val">
                                                {currentQty}
                                            </span>
                                            <button
                                                type="button"
                                                className="pos-card-qty-btn pos-card-qty-btn--plus"
                                                aria-label={`Increase ${product.name} quantity`}
                                                disabled={isAtMaxLimit || addingItemId === product.id}
                                                title={
                                                    isOutOfStock
                                                        ? `${product.name} is unavailable`
                                                        : currentQty >= maxAllowedQty
                                                            ? `Max stock limit (${maxAllowedQty}) reached`
                                                            : `Increase ${product.name} quantity`
                                                }
                                                style={{
                                                    cursor: isAtMaxLimit ? 'not-allowed' : 'pointer',
                                                    opacity: isAtMaxLimit ? 0.45 : (addingItemId === product.id ? 0.7 : 1),
                                                }}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (isAtMaxLimit) {
                                                        showStockWarning(product.name, isOutOfStock ? 0 : availableStock);
                                                    } else if (inCart) {
                                                        updateQty(product.id, 1);
                                                    } else {
                                                        addToCart(product);
                                                    }
                                                }}
                                            >
                                                <BsPlus size={15} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        }))}
                </div>

                {/* Sticky Mobile/Tablet Cart Summary Bar */}
                {!isOrderPanelOpen && cart.length > 0 && (
                    <div className="pos-mobile-cart-bar">
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 11, color: '#cbd5e1', fontWeight: 600 }}>
                                {cart.length} {cart.length === 1 ? 'item' : 'items'} • {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
                            </div>
                            <div style={{ fontSize: 16, fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                                {formatExactCurrency(activePayableAmount)}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOrderPanelOpen(true)}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 14px',
                                borderRadius: 10,
                                border: 'none',
                                background: '#4f46e5',
                                color: '#ffffff',
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: 'pointer',
                                flexShrink: 0,
                                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)',
                            }}
                        >
                            <BsReceiptCutoff size={14} />
                            <span>View Order</span>
                        </button>
                    </div>
                )}
            </div>

            {/* ── RIGHT: Cart & Payment ── */}
            {isOrderPanelOpen && (
                <div
                    className="pos-right-backdrop"
                    onClick={() => setIsOrderPanelOpen(false)}
                    aria-hidden="true"
                />
            )}
            {isOrderPanelOpen && (
                <div className="pos-right">

                    {/* Order header */}
                    <div className="pos-right-header">
                        <div className="pos-right-header-top">
                            <div className="pos-right-title-row" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <BsReceiptCutoff size={16} color="#6366f1" />
                                    <h3 className="pos-right-title">Current Order</h3>
                                </div>
                                {completedInvoice && (
                                    <span style={{
                                        background: '#eef2ff',
                                        color: '#4338ca',
                                        padding: '2px 8px',
                                        borderRadius: 6,
                                        fontSize: 11,
                                        fontWeight: 800,
                                        fontFamily: 'monospace',
                                        border: '1px solid #c7d2fe',
                                        letterSpacing: '0.03em',
                                    }}>
                                        Bill {invoiceNo}
                                    </span>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <button
                                    type="button"
                                    className="pos-order-panel-close-btn"
                                    onClick={() => setIsOrderPanelOpen(false)}
                                    title="Close Current Order"
                                    aria-label="Close Current Order"
                                >
                                    <BsX size={20} />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* ── Scrollable middle body: Customer + Cart + Discounts + Breakdown + Payment ── */}
                    <div className="pos-right-content custom-scrollbar">

                        {/* Customer CRM Card */}
                        <div style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: 12,
                            padding: '12px 14px',
                            position: 'relative',
                            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 6 }}>
                                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <BsPersonFill size={13} color="#6366f1" /> Customer CRM
                                </span>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <button
                                        type="button"
                                        onClick={() => setShowGstinField(prev => !prev)}
                                        style={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            color: (showGstinField || customer.gstin) ? '#4338ca' : '#64748b',
                                            background: (showGstinField || customer.gstin) ? '#eef2ff' : '#f8fafc',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: 999,
                                            padding: '2px 8px',
                                            cursor: 'pointer',
                                        }}
                                        title="Toggle optional B2B GSTIN field"
                                    >
                                        {(showGstinField || customer.gstin) ? 'GSTIN' : '+ B2B GSTIN'}
                                    </button>
                                    {selectedCustomer ? (
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                            <span style={{ fontSize: 10, color: '#059669', background: '#ecfdf5', padding: '2px 7px', borderRadius: 999, fontWeight: 700, border: '1px solid #a7f3d0' }}>
                                                ✓ Linked {selectedCustomer.id || selectedCustomer.backendId}
                                            </span>
                                            <button
                                                type="button"
                                                id="pos-unlink-customer-btn"
                                                onClick={handleRemoveCustomer}
                                                disabled={customerLinkLoading}
                                                title="Unlink customer from cart (DELETE /api/v1/billing/cart/customer)"
                                                aria-label="Unlink customer"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    width: 18,
                                                    height: 18,
                                                    borderRadius: '50%',
                                                    background: '#fef2f2',
                                                    color: '#dc2626',
                                                    border: '1px solid #fecaca',
                                                    cursor: customerLinkLoading ? 'wait' : 'pointer',
                                                    padding: 0,
                                                }}
                                            >
                                                <BsX size={13} />
                                            </button>
                                        </div>
                                    ) : (
                                        customer.name.trim().length >= 2 && String(customer.phone || '').replace(/\D/g, '').length >= 10 && (
                                            <button
                                                type="button"
                                                id="pos-link-customer-btn"
                                                onClick={handleLinkCustomer}
                                                disabled={customerLinkLoading}
                                                title="Link customer to cart (POST /api/v1/billing/cart/customer)"
                                                style={{
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    color: '#4338ca',
                                                    background: '#eef2ff',
                                                    border: '1px solid #c7d2fe',
                                                    borderRadius: 999,
                                                    padding: '2px 8px',
                                                    cursor: customerLinkLoading ? 'wait' : 'pointer',
                                                }}
                                            >
                                                {customerLinkLoading ? 'Linking…' : '+ Link'}
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>

                            <div className="pos-customer-row">
                                <div className="pos-cust-field-wrap" title="Customer Name">
                                    <BsPersonFill size={11} className="pos-cust-icon" />
                                    <input
                                        type="text"
                                        className="pos-cust-input"
                                        placeholder="Customer Name"
                                        value={customer.name}
                                        onChange={e => handleCustomerNameChange(e.target.value)}
                                    />
                                </div>
                                <div className="pos-cust-field-wrap" title="Customer Phone Number">
                                    <BsTelephoneFill size={10} className="pos-cust-icon" color="#64748b" />
                                    <input
                                        type="tel"
                                        className="pos-cust-input"
                                        placeholder="Phone (10 digits)"
                                        value={customer.phone}
                                        onChange={e => handleCustomerPhoneChange(e.target.value)}
                                    />
                                </div>
                                {(showGstinField || Boolean(customer.gstin)) && (
                                    <div className="pos-cust-field-wrap pos-cust-field-wrap--full" title="GSTIN (Optional)">
                                        <BsHash size={12} className="pos-cust-icon" color="#94a3b8" />
                                        <input
                                            type="text"
                                            className="pos-cust-input"
                                            placeholder="GSTIN (Optional for B2B Invoice)"
                                            value={customer.gstin || ''}
                                            onChange={e => setCustomer({ ...customer, gstin: e.target.value })}
                                        />
                                    </div>
                                )}

                                {/* Customer Live Suggestions Dropdown */}
                                {showCustomerDropdown && customerSuggestions.length > 0 && (
                                    <div style={{
                                        position: 'absolute', top: '100%', left: 0, right: 0,
                                        background: '#fff', border: '1px solid #cbd5e1',
                                        borderRadius: 8, boxShadow: '0 8px 16px rgba(0,0,0,0.1)',
                                        zIndex: 50, maxHeight: 150, overflowY: 'auto', marginTop: 4,
                                    }}>
                                        {customerSuggestions.map((c, i) => (
                                            <div
                                                key={c.id || i}
                                                onClick={() => handleSelectCustomer(c)}
                                                style={{
                                                    padding: '7px 10px', cursor: 'pointer',
                                                    borderBottom: '1px solid #f1f5f9', fontSize: 11,
                                                    display: 'flex', justifyContent: 'space-between',
                                                }}
                                                onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                            >
                                                <span style={{ fontWeight: 600, color: '#1e293b' }}>{c.name}</span>
                                                <span style={{ color: '#6366f1', fontFamily: 'monospace' }}>{c.phone || c.mobile}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Customer Loyalty Points Card */}
                            {selectedCustomer && (
                                <div style={{
                                    marginTop: 8,
                                    padding: '8px 10px',
                                    borderRadius: 8,
                                    background: '#fffbeb',
                                    border: '1px solid #fde68a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    fontSize: 11.5
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span style={{ fontSize: 14 }}>🪙</span>
                                        <div>
                                            <span style={{ fontWeight: 800, color: '#92400e' }}>
                                                {customerLoyaltyPoints.toLocaleString('en-IN')} Pts Available
                                            </span>
                                            <span style={{ color: '#b45309', marginLeft: 6, fontSize: 11 }}>
                                                (Worth ₹{(customerLoyaltyPoints * 0.10).toFixed(2)})
                                            </span>
                                        </div>
                                    </div>
                                    {customerLoyaltyPoints > 0 ? (
                                        <button
                                            type="button"
                                            onClick={handleToggleLoyaltyRedeem}
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: 6,
                                                border: 'none',
                                                background: loyaltyRedeemApplied ? '#059669' : '#d97706',
                                                color: '#fff',
                                                fontWeight: 700,
                                                fontSize: 11,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {loyaltyRedeemApplied ? `✓ Applied (-₹${totals.loyaltyDiscount.toFixed(2)})` : 'Redeem Points'}
                                        </button>
                                    ) : (
                                        <span style={{ fontSize: 10, color: '#92400e', fontWeight: 600 }}>0 Balance</span>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* ── Quantity Limit Warning Toast ── */}
                        {stockWarning && (
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
                                padding: '8px 12px', marginBottom: 10, fontSize: 12, color: '#991b1b', fontWeight: 600,
                                animation: 'fadeIn 0.2s ease',
                            }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 14 }}>⚠️</span>
                                    {stockWarning}
                                </span>
                                <button
                                    onClick={() => setStockWarning('')}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991b1b', display: 'flex', padding: 0, marginLeft: 8 }}
                                >
                                    <BsX size={16} />
                                </button>
                            </div>
                        )}
                        {qtyLimitWarning && (
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                background: '#fef3c7', border: '1px solid #fcd34d',
                                borderRadius: 10, padding: '8px 12px', margin: '0 0 8px 0',
                                fontSize: 12, fontWeight: 600, color: '#92400e',
                                animation: 'slideUp .18s ease',
                            }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 14 }}>⚠️</span>
                                    {qtyLimitWarning}
                                </span>
                                <button
                                    onClick={() => setQtyLimitWarning('')}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#92400e', display: 'flex', padding: 0, marginLeft: 8 }}
                                >
                                    <BsX size={16} />
                                </button>
                            </div>
                        )}

                        {/* Cart Header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, padding: '0 2px' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                Cart Items ({cart.length})
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {cart.length > 0 && (
                                    <>
                                        <button
                                            type="button"
                                            id="pos-validate-stock-btn"
                                            onClick={() => runValidateCartStock(selectedStoreId)}
                                            disabled={stockValidation.status === 'loading'}
                                            style={{
                                                background: stockValidation.status === 'valid' ? '#ecfdf5' : '#eef2ff',
                                                border: `1px solid ${stockValidation.status === 'valid' ? '#a7f3d0' : '#c7d2fe'}`,
                                                fontSize: 11,
                                                color: stockValidation.status === 'valid' ? '#047857' : '#4338ca',
                                                fontWeight: 700,
                                                cursor: stockValidation.status === 'loading' ? 'wait' : 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                padding: '3px 8px',
                                                borderRadius: 5,
                                                opacity: stockValidation.status === 'loading' ? 0.7 : 1,
                                            }}
                                            title="Validate cart stock via GET /api/v1/billing/cart/validate-stock"
                                        >
                                            <BsCheckCircleFill size={10} color={stockValidation.status === 'valid' ? '#059669' : '#4f46e5'} />
                                            {stockValidation.status === 'loading' ? 'Checking…' : 'Validate Stock'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleHoldBill}
                                            style={{
                                                background: '#fef3c7',
                                                border: '1px solid #fde68a',
                                                fontSize: 11,
                                                color: '#92400e',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                padding: '3px 8px',
                                                borderRadius: 5
                                            }}
                                            title="Park / Hold this bill to attend next customer"
                                        >
                                            <BsPauseCircleFill size={11} color="#b45309" /> Hold Bill
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        {cart.length > 0 && stockValidation.status === 'invalid' && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '5px 10px',
                                marginBottom: 8,
                                borderRadius: 7,
                                fontSize: 11,
                                fontWeight: 600,
                                background: '#fef2f2',
                                color: '#991b1b',
                                border: '1px solid #fecaca',
                            }}>
                                <span>{stockValidation.message}</span>
                            </div>
                        )}

                        {/* Cart items list */}
                        <div className="pos-cart-list custom-scrollbar">
                            {(() => {
                                if (cartLoading) {
                                    return (
                                        <div className="pos-cart-empty" style={{ gap: 8, fontSize: 13, color: '#9ca3af' }}>
                                            <span style={{ fontSize: 28 }}>⏳</span>
                                            <p>Loading cart…</p>
                                        </div>
                                    );
                                }
                                if (cart.length === 0) {
                                    return (
                                        <div className="pos-cart-empty" style={{ padding: '36px 12px' }}>
                                            <BsCart3 size={46} color="#cbd5e1" />
                                            <p style={{ marginTop: 8, fontSize: 13 }}>Cart is empty</p>
                                            <span style={{ fontSize: 11 }}>Click any product on the left to add it</span>
                                        </div>
                                    );
                                }
                                return cart.map((item, index) => {
                                    const itemImg = resolveProductImage(item);
                                    const netPrice = item.price - (item.discountPerItem || 0);
                                    const lineTotal = netPrice * item.qty;

                                    return (
                                        <div key={item.id} className="pos-cart-item-card">
                                            {/* Top Row: Serial + Image + Info + Delete */}
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%' }}>
                                                {/* Serial number */}
                                                <span
                                                    title={`Line item ${index + 1}`}
                                                    style={{
                                                        width: 20, height: 20, borderRadius: 5,
                                                        background: '#f1f5f9', color: '#475569',
                                                        fontSize: 10, fontWeight: 800,
                                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                                        flexShrink: 0, marginTop: 2, border: '1px solid #e2e8f0',
                                                    }}
                                                >
                                                    {index + 1}
                                                </span>

                                                {/* Product Image Thumbnail */}
                                                <div style={{
                                                    width: 52,
                                                    height: 52,
                                                    borderRadius: 10,
                                                    overflow: 'hidden',
                                                    flexShrink: 0,
                                                    border: '1px solid #e2e8f0',
                                                    background: '#ffffff',
                                                    padding: 3,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)',
                                                }}>
                                                    <img
                                                        src={itemImg}
                                                        alt={item.name}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                        onError={(e) => {
                                                            if (!e.target.dataset.triedFallback) {
                                                                e.target.dataset.triedFallback = 'true';
                                                                e.target.src = LOCAL_PRODUCT_IMAGES.parleG;
                                                            }
                                                        }}
                                                    />
                                                </div>

                                                {/* Product Details (Spacious, Multi-line, NO Ellipsis Clipping!) */}
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <h4 style={{
                                                        fontSize: 13,
                                                        fontWeight: 700,
                                                        color: '#0f172a',
                                                        margin: 0,
                                                        lineHeight: 1.35,
                                                        wordBreak: 'break-word',
                                                    }}>
                                                        {item.name}
                                                        {item.unsynced && (
                                                            <span style={{ fontSize: 9, color: '#d97706', background: '#fef3c7', padding: '1px 5px', borderRadius: 4, marginLeft: 6, fontWeight: 600 }}>
                                                                Offline
                                                            </span>
                                                        )}
                                                    </h4>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap', fontSize: 10.5, color: '#64748b' }}>
                                                        {item.barcode && (
                                                            <>
                                                                <span style={{ fontFamily: 'monospace' }}>BC: {item.barcode}</span>
                                                                <span>•</span>
                                                            </>
                                                        )}
                                                        {item.hsn && (
                                                            <>
                                                                <span>HSN: {item.hsn}</span>
                                                                <span>•</span>
                                                            </>
                                                        )}
                                                        <span style={{ color: '#059669', fontWeight: 600 }}>GST {item.gstRate || totals.gstRate}%</span>
                                                    </div>
                                                </div>

                                                {/* Delete Item Button */}
                                                <button
                                                    type="button"
                                                    onClick={() => removeFromCart(item.id)}
                                                    title={`Remove ${item.name} from order`}
                                                    style={{
                                                        background: '#f8fafc',
                                                        border: '1px solid #e2e8f0',
                                                        color: '#94a3b8',
                                                        borderRadius: 6,
                                                        padding: '5px 6px',
                                                        cursor: 'pointer',
                                                        flexShrink: 0,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        transition: 'all 0.15s ease',
                                                    }}
                                                    onMouseEnter={e => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.borderColor = '#fca5a5'; }}
                                                    onMouseLeave={e => { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                                                >
                                                    <BsTrash size={13} />
                                                </button>
                                            </div>

                                            {/* Bottom Row: Unit Price + Quantity Stepper + Line Total */}
                                            <div
                                                className="pos-cart-item-footer"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    paddingTop: 8,
                                                    borderTop: '1px dashed #f1f5f9',
                                                    width: '100%',
                                                    boxSizing: 'border-box'
                                                }}
                                            >
                                                {/* Unit Price & Discounts */}
                                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                                                        ₹{netPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                    </span>
                                                    <span style={{ fontSize: 10, color: '#94a3b8' }}>/ unit</span>
                                                    {item.discountPerItem > 0 && (
                                                        <span style={{ fontSize: 10, color: '#dc2626', fontWeight: 600, background: '#fef2f2', padding: '1px 4px', borderRadius: 4 }}>
                                                            -₹{item.discountPerItem}
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Stepper + Line Total */}
                                                {(() => {
                                                    const catalogItem = products.find(p => Number(p.id) === Number(item.id));
                                                    const itemStock = catalogItem?.stock != null
                                                        ? Number(catalogItem.stock)
            : (item.stock != null ? Number(item.stock) : 0);
                                                    const itemMaxAllowed = Math.min(itemStock, MAX_QTY);
                                                    const atMax = item.qty >= itemMaxAllowed;
                                                    return (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                            {/* Quantity Stepper */}
                                                            <div className="pos-qty-ctrl" style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8 }}>
                                                                <button
                                                                    type="button"
                                                                    className="pos-qty-btn"
                                                                    onClick={() => updateQty(item.id, -1)}
                                                                    title="Decrease quantity"
                                                                    style={{ width: 26, height: 26, cursor: 'pointer' }}
                                                                >
                                                                    <BsDash size={12} />
                                                                </button>
                                                                <span
                                                                    className="pos-qty-val"
                                                                    style={{
                                                                        width: 28,
                                                                        textAlign: 'center',
                                                                        fontSize: 12,
                                                                        fontWeight: 800,
                                                                        color: atMax ? '#d97706' : '#0f172a'
                                                                    }}
                                                                >
                                                                    {item.qty}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    className="pos-qty-btn"
                                                                    onClick={() => updateQty(item.id, 1)}
                                                                    disabled={atMax}
                                                                    title={atMax ? `Max ${itemMaxAllowed} units` : 'Increase quantity'}
                                                                    style={{
                                                                        width: 26,
                                                                        height: 26,
                                                                        cursor: atMax ? 'not-allowed' : 'pointer',
                                                                        opacity: atMax ? 0.35 : 1
                                                                    }}
                                                                >
                                                                    <BsPlus size={12} />
                                                                </button>
                                                            </div>

                                                            {/* Line Item Total */}
                                                            <span style={{
                                                                fontSize: 14,
                                                                fontWeight: 800,
                                                                color: '#0f172a',
                                                                minWidth: 70,
                                                                textAlign: 'right'
                                                            }}>
                                                                ₹{lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                            </span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>

                        {/* Totals & payment */}
                        <div className="pos-right-options">

                            {/* Discounts & Vouchers Card (Clean & Collapsible) */}
                            <div style={{
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: 12,
                                padding: '12px 14px',
                                marginBottom: 0,
                                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                            }}>
                                {/* Active Discount / Credit Note Badges */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {discountApplied && (
                                        <div style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                            background: '#ecfdf5', border: '1px solid #6ee7b7',
                                            borderRadius: 6, padding: '4px 8px', fontSize: 11,
                                        }}>
                                            <span style={{ color: '#065f46', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                                                <BsTagFill size={11} color="#10b981" />
                                                {couponCode.trim()
                                                    ? `Coupon "${couponCode.trim()}" applied`
                                                    : `Discount: ${discountType === 'percentage' ? `${billDiscount}%` : `₹${billDiscount}`} applied`
                                                }
                                            </span>
                                            <button
                                                onClick={handleClearDiscount}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#10b981', display: 'flex', padding: 0 }}
                                                title="Remove discount"
                                            >
                                                <BsX size={15} />
                                            </button>
                                        </div>
                                    )}

                                    {creditNoteData && (
                                        <div style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                            background: '#ecfdf5', border: '1px solid #6ee7b7',
                                            borderRadius: 6, padding: '4px 8px', fontSize: 11,
                                        }}>
                                            <span style={{ color: '#065f46', fontWeight: 600 }}>
                                                Credit Note: ₹{creditNoteData.amount || creditNoteData.applicable_amount} applied
                                            </span>
                                            <button
                                                onClick={() => { setCreditNoteData(null); setCreditNoteInput(''); }}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#10b981', display: 'flex', padding: 0 }}
                                                title="Remove credit note"
                                            >
                                                <BsX size={15} />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Header / Toggle */}
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        cursor: 'pointer',
                                        marginTop: (discountApplied || creditNoteData) ? 6 : 0
                                    }}
                                    onClick={() => setPromoSectionOpen(!promoSectionOpen)}
                                >
                                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <BsTagFill size={12} color="#6366f1" /> Add Discounts & Coupons
                                    </span>
                                    <span style={{ fontSize: 10.5, color: '#6366f1', fontWeight: 700 }}>
                                        {promoSectionOpen ? '▲ Hide' : '▼ Expand'}
                                    </span>
                                </div>

                                {/* Expandable Content */}
                                {promoSectionOpen && (
                                    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
                                        {/* Tabs */}
                                        <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 2, borderRadius: 6 }}>
                                            <button
                                                type="button"
                                                onClick={() => setActivePromoTab('discount')}
                                                style={{
                                                    flex: 1, padding: '4px 6px', border: 'none', borderRadius: 5,
                                                    background: activePromoTab === 'discount' ? '#fff' : 'transparent',
                                                    color: activePromoTab === 'discount' ? '#4f46e5' : '#64748b',
                                                    fontSize: 10.5, fontWeight: 700, cursor: 'pointer'
                                                }}
                                            >
                                                Discount
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActivePromoTab('coupon')}
                                                style={{
                                                    flex: 1, padding: '4px 6px', border: 'none', borderRadius: 5,
                                                    background: activePromoTab === 'coupon' ? '#fff' : 'transparent',
                                                    color: activePromoTab === 'coupon' ? '#4f46e5' : '#64748b',
                                                    fontSize: 10.5, fontWeight: 700, cursor: 'pointer'
                                                }}
                                            >
                                                Coupon Code
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActivePromoTab('creditNote')}
                                                style={{
                                                    flex: 1, padding: '4px 6px', border: 'none', borderRadius: 5,
                                                    background: activePromoTab === 'creditNote' ? '#fff' : 'transparent',
                                                    color: activePromoTab === 'creditNote' ? '#4f46e5' : '#64748b',
                                                    fontSize: 10.5, fontWeight: 700, cursor: 'pointer'
                                                }}
                                            >
                                                Credit Note
                                            </button>
                                        </div>

                                        {/* Tab 1: Discount % or Flat */}
                                        {activePromoTab === 'discount' && !discountApplied && (
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <div className="pos-discount-type-btns">
                                                    <button
                                                        type="button"
                                                        className={`pos-disc-type-btn${discountType === 'percentage' ? ' pos-disc-type-btn--active' : ''}`}
                                                        onClick={() => setDiscountType('percentage')}
                                                    >
                                                        %
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`pos-disc-type-btn${discountType === 'fixed' ? ' pos-disc-type-btn--active' : ''}`}
                                                        onClick={() => setDiscountType('fixed')}
                                                    >
                                                        ₹ Flat
                                                    </button>
                                                </div>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    className="pos-discount-input"
                                                    placeholder={discountType === 'percentage' ? '% discount' : '₹ discount'}
                                                    value={billDiscount || ''}
                                                    onChange={e => setBillDiscount(Number(e.target.value))}
                                                    onKeyDown={e => e.key === 'Enter' && handleApplyDiscount()}
                                                    style={{ flex: 1, minWidth: 0 }}
                                                />
                                                <button
                                                    type="button"
                                                    id="pos-apply-discount-btn"
                                                    onClick={handleApplyDiscount}
                                                    disabled={discountLoading || !(Number(billDiscount) > 0)}
                                                    style={{
                                                        background: '#6366f1',
                                                        color: '#fff',
                                                        border: 'none',
                                                        borderRadius: 6,
                                                        padding: '4px 12px',
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        cursor: discountLoading || !(Number(billDiscount) > 0) ? 'not-allowed' : 'pointer',
                                                        opacity: discountLoading || !(Number(billDiscount) > 0) ? 0.6 : 1,
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                    title="Apply discount via POST /api/v1/billing/cart/apply-discount"
                                                >
                                                    {discountLoading ? '…' : 'Apply'}
                                                </button>
                                            </div>
                                        )}

                                        {/* Tab 2: Coupon */}
                                        {activePromoTab === 'coupon' && !discountApplied && (
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <input
                                                    type="text"
                                                    placeholder="Enter coupon (e.g. WELCOME10)"
                                                    value={couponCode}
                                                    onChange={e => setCouponCode(e.target.value)}
                                                    onKeyDown={e => e.key === 'Enter' && handleApplyDiscount()}
                                                    style={{
                                                        flex: 1, border: '1px solid #cbd5e1', borderRadius: 6,
                                                        fontSize: 11, padding: '6px 8px', outline: 'none', background: '#fff'
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleApplyDiscount}
                                                    disabled={discountLoading || !couponCode.trim()}
                                                    style={{
                                                        background: '#6366f1', color: '#fff', border: 'none',
                                                        borderRadius: 6, padding: '4px 12px', fontSize: 11,
                                                        fontWeight: 600, cursor: 'pointer'
                                                    }}
                                                >
                                                    {discountLoading ? '…' : 'Apply'}
                                                </button>
                                            </div>
                                        )}

                                        {/* Tab 3: Credit Note */}
                                        {activePromoTab === 'creditNote' && (
                                            <div>
                                                <div style={{ display: 'flex', gap: 6 }}>
                                                    <input
                                                        type="text"
                                                        placeholder="Enter Credit Note (e.g. CN-1001)"
                                                        value={creditNoteInput}
                                                        onChange={e => setCreditNoteInput(e.target.value)}
                                                        onKeyDown={e => e.key === 'Enter' && handleValidateCreditNote()}
                                                        style={{
                                                            flex: 1, border: '1px solid #cbd5e1', borderRadius: 6,
                                                            fontSize: 11, padding: '6px 8px', outline: 'none', background: '#fff'
                                                        }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleValidateCreditNote}
                                                        disabled={creditNoteLoading || !creditNoteInput.trim()}
                                                        style={{
                                                            background: '#4f46e5', color: '#fff', border: 'none',
                                                            borderRadius: 6, padding: '4px 12px', fontSize: 11,
                                                            fontWeight: 600, cursor: 'pointer'
                                                        }}
                                                    >
                                                        {creditNoteLoading ? '…' : 'Apply'}
                                                    </button>
                                                </div>
                                                {creditNoteError && (
                                                    <p style={{ margin: '4px 0 0', fontSize: 10, color: '#dc2626' }}>{creditNoteError}</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Summary */}
                            <div className="pos-summary">
                                <div className="pos-summary-row">
                                    <span>Subtotal</span>
                                    <span>{formatExactCurrency(summaryTotals.subtotal)}</span>
                                </div>
                                {summaryTotals.discountAmount > 0 && (
                                    <div className="pos-summary-row pos-summary-row--discount">
                                        <span>Discount</span>
                                        <span>−{formatExactCurrency(summaryTotals.discountAmount)}</span>
                                    </div>
                                )}
                                {summaryTotals.loyaltyDiscount > 0 && (
                                    <div className="pos-summary-row pos-summary-row--discount" style={{ color: '#d97706', fontWeight: 600 }}>
                                        <span>🪙 Loyalty Discount ({loyaltyPointsRedeemed} pts)</span>
                                        <span>−{formatExactCurrency(summaryTotals.loyaltyDiscount)}</span>
                                    </div>
                                )}
                                <div className="pos-summary-row">
                                    <span>Taxable Value</span>
                                    <span>{formatExactCurrency(summaryTotals.taxable)}</span>
                                </div>
                                <div className="pos-summary-row" style={{ alignItems: 'center' }}>
                                    <span>GST ({billGstRate === 'auto' ? `Item-wise (${summaryTotals.gstRate}%)` : `${summaryTotals.gstRate}%`})</span>
                                    <span>{formatExactCurrency(summaryTotals.totalGST)}</span>
                                </div>
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    flexWrap: 'wrap',
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    padding: '4px 6px',
                                    borderRadius: 8,
                                    marginTop: 2,
                                    marginBottom: 6,
                                }}>
                                    {['auto', 0, 5, 12, 18, 28].map(r => (
                                        <button
                                            key={r}
                                            type="button"
                                            onClick={() => setBillGstRate(r)}
                                            style={{
                                                border: 'none',
                                                background: billGstRate === r ? '#4f46e5' : 'transparent',
                                                color: billGstRate === r ? '#fff' : '#64748b',
                                                borderRadius: 5,
                                                padding: '2px 7px',
                                                fontSize: 10.5,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                transition: 'all .15s',
                                            }}
                                            title={r === 'auto' ? 'Statutory Item-wise GST (HSN)' : `Override Bill GST to ${r}%`}
                                        >
                                            {r === 'auto' ? 'Item-wise' : `${r}%`}
                                        </button>
                                    ))}
                                </div>
                                {summaryTotals.totalGST > 0 && (
                                    <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', justifyContent: 'space-between', paddingLeft: 4, paddingRight: 4, marginBottom: 6 }}>
                                        <span>CGST: {formatExactCurrency(summaryTotals.cgstAmount)} | SGST: {formatExactCurrency(summaryTotals.sgstAmount)}</span>
                                        {summaryTotals.igstAmount > 0 && <span>IGST: {formatExactCurrency(summaryTotals.igstAmount)}</span>}
                                    </div>
                                )}
                                {summaryTotals.creditNoteApplied > 0 && (
                                    <div className="pos-summary-row" style={{ color: '#059669', fontWeight: 600 }}>
                                        <span>Credit Note Applied</span>
                                        <span>−{formatExactCurrency(summaryTotals.creditNoteApplied)}</span>
                                    </div>
                                )}
                                <div className="pos-summary-divider" />
                                <div className="pos-summary-total">
                                    <span>{summaryTotals.creditNoteApplied > 0 ? 'Net Payable' : 'Grand Total'}</span>
                                    <span className="pos-grand-amount">{formatExactCurrency(activePayableAmount)}</span>
                                </div>
                            </div>

                            {/* Payment Method Card */}
                            <div style={{
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: 12,
                                padding: '12px 14px',
                                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                                        Payment Method
                                    </span>
                                    {enabledPaymentModes.length >= 2 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const nextState = !splitTenderEnabled;
                                                setSplitTenderEnabled(nextState);
                                                setPaymentConfirmed(false);
                                                setSplitUpiQr(null);
                                                setSplitUpiQrError('');
                                                if (nextState) {
                                                    const first = enabledPaymentModes[0].id;
                                                    const second = enabledPaymentModes[1].id;
                                                    const half = activePayableAmount > 0
                                                        ? Math.round((activePayableAmount / 2) * 100) / 100
                                                        : '';
                                                    const rem = activePayableAmount > 0
                                                        ? Math.round((activePayableAmount - half) * 100) / 100
                                                        : '';
                                                    setSplitLegs([
                                                        { id: 'leg-1', mode: first, amount: half !== '' ? String(half) : '', ref: '' },
                                                        { id: 'leg-2', mode: second, amount: rem !== '' ? String(rem) : '', ref: '' },
                                                    ]);
                                                }
                                            }}
                                            style={{
                                                border: `1px solid ${splitTenderEnabled ? '#4f46e5' : '#cbd5e1'}`,
                                                background: splitTenderEnabled ? '#eef2ff' : '#ffffff',
                                                color: splitTenderEnabled ? '#4338ca' : '#475569',
                                                borderRadius: 6,
                                                padding: '2px 8px',
                                                fontSize: 10.5,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {splitTenderEnabled ? 'Single Mode' : 'Split Tender'}
                                        </button>
                                    )}
                                </div>

                                {storeMethodsStatus === 'loading' && (
                                    <div style={{ fontSize: 10.5, color: '#64748b', marginBottom: 6 }}>
                                        Checking store digital payment methods…
                                    </div>
                                )}
                                {storeMethodsStatus === 'error' && (
                                    <div style={{ fontSize: 10.5, color: '#92400e', padding: '5px 8px', background: '#fffbeb', borderRadius: 6, border: '1px solid #fde68a', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                                        <span>Could not verify store digital gateways; counter Cash remains active.</span>
                                        <button
                                            type="button"
                                            onClick={() => loadStorePaymentConfig(selectedStoreId)}
                                            style={{ background: '#d97706', color: '#fff', border: 'none', borderRadius: 5, padding: '2px 7px', fontSize: 10, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                        >
                                            Retry
                                        </button>
                                    </div>
                                )}
                                {enabledPaymentModes.length === 0 ? (
                                    <div style={{ fontSize: 11, color: '#92400e', padding: '8px 10px', background: '#fffbeb', borderRadius: 8, border: '1px solid #fde68a' }}>
                                        No payment methods are enabled for this store in backend settings.
                                    </div>
                                ) : (
                                    <>
                                        {/* Single Payment mode selector */}
                                        {!splitTenderEnabled && (
                                            <div className="pos-payment-modes">
                                                {enabledPaymentModes.map(m => (
                                                    <button
                                                        key={m.id}
                                                        onClick={() => setPaymentMode(m.id)}
                                                        className={`pos-pay-btn${paymentMode === m.id ? ' pos-pay-btn--active' : ''}`}
                                                    >
                                                        {m.icon}
                                                        {m.label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}

                                        {/* Split-Tender Panel (Cash + UPI, Cash + Card, UPI + Card) */}
                                        {splitTenderEnabled && (
                                            <div style={{
                                                background: '#f8fafc',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: 10,
                                                padding: '10px',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8,
                                            }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                                                    <span style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                                                        Split Payable: ₹{activePayableAmount.toFixed(2)}
                                                    </span>
                                                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                                        {enabledPaymentModes.slice(0, 2).length === 2 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const m1 = enabledPaymentModes[0].id;
                                                                    const m2 = enabledPaymentModes[1].id;
                                                                    const half = Math.round((activePayableAmount / 2) * 100) / 100;
                                                                    const rem = Math.round((activePayableAmount - half) * 100) / 100;
                                                                    setSplitLegs([
                                                                        { id: 'leg-1', mode: m1, amount: String(half), ref: '' },
                                                                        { id: 'leg-2', mode: m2, amount: String(rem), ref: '' },
                                                                    ]);
                                                                    setSplitUpiQr(null);
                                                                }}
                                                                style={{ border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', borderRadius: 5, padding: '2px 7px', fontSize: 10, fontWeight: 700, cursor: 'pointer' }}
                                                            >
                                                                50 / 50
                                                            </button>
                                                        )}
                                                        {splitLegs.length < Math.min(4, enabledPaymentModes.length + 1) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const used = new Set(splitLegs.map(l => l.mode));
                                                                    const nextMode = (enabledPaymentModes.find(m => !used.has(m.id)) || enabledPaymentModes[0]).id;
                                                                    setSplitLegs(prev => [...prev, { id: `leg-${Date.now()}`, mode: nextMode, amount: '', ref: '' }]);
                                                                }}
                                                                style={{ border: '1px solid #cbd5e1', background: '#fff', color: '#334155', borderRadius: 5, padding: '2px 7px', fontSize: 10, fontWeight: 700, cursor: 'pointer' }}
                                                            >
                                                                + Split Row
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {splitLegs.map((leg, idx) => (
                                                    <div key={leg.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 8px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                                                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                                            <select
                                                                value={leg.mode}
                                                                onChange={(e) => {
                                                                    const val = e.target.value;
                                                                    setSplitLegs(prev => prev.map((item, i) => i === idx ? { ...item, mode: val, ref: '' } : item));
                                                                    setSplitUpiQr(null);
                                                                }}
                                                                style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '4px 6px', fontSize: 11, fontWeight: 700, background: '#fff', color: '#0f172a' }}
                                                            >
                                                                {enabledPaymentModes.map(m => (
                                                                    <option key={m.id} value={m.id}>{m.label}</option>
                                                                ))}
                                                            </select>
                                                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', border: '1px solid #cbd5e1', borderRadius: 6, padding: '3px 7px', background: '#fff' }}>
                                                                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginRight: 3 }}>₹</span>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    placeholder="0.00"
                                                                    value={leg.amount}
                                                                    onChange={(e) => {
                                                                        const rawVal = e.target.value;
                                                                        setSplitLegs(prev => {
                                                                            const next = prev.map((item, i) => i === idx ? { ...item, amount: rawVal } : item);
                                                                            if (prev.length === 2 && idx === 0 && rawVal !== '') {
                                                                                const firstAmt = Math.max(0, Number(rawVal) || 0);
                                                                                const rem = Math.max(0, Math.round((activePayableAmount - firstAmt) * 100) / 100);
                                                                                next[1] = { ...next[1], amount: String(rem) };
                                                                            }
                                                                            return next;
                                                                        });
                                                                        setSplitUpiQr(null);
                                                                    }}
                                                                    style={{ width: '100%', border: 'none', outline: 'none', fontSize: 12, fontWeight: 800, color: '#0f172a' }}
                                                                />
                                                            </div>
                                                            {splitLegs.length > 2 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSplitLegs(prev => prev.filter((_, i) => i !== idx))}
                                                                    style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', padding: 2 }}
                                                                    title="Remove split row"
                                                                >
                                                                    <BsX size={15} />
                                                                </button>
                                                            )}
                                                        </div>

                                                        {(leg.mode === 'UPI' || leg.mode === 'Card') && (
                                                            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                                                                <input
                                                                    type="text"
                                                                    maxLength={64}
                                                                    placeholder={leg.mode === 'UPI' ? 'UPI UTR / RRN (min 6 chars) *' : 'EDC Slip RRN / Auth *'}
                                                                    value={leg.ref}
                                                                    onChange={(e) => {
                                                                        const val = e.target.value.trim();
                                                                        setSplitLegs(prev => prev.map((item, i) => i === idx ? { ...item, ref: val } : item));
                                                                    }}
                                                                    style={{
                                                                        flex: 1,
                                                                        border: '1px solid #cbd5e1',
                                                                        borderRadius: 6,
                                                                        padding: '4px 7px',
                                                                        fontSize: 11,
                                                                        fontFamily: 'monospace',
                                                                        background: '#fff',
                                                                        outline: 'none',
                                                                    }}
                                                                />
                                                                {leg.mode === 'UPI' && (Number(leg.amount) || 0) > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={splitUpiQrLoading}
                                                                        onClick={async () => {
                                                                            setSplitUpiQrLoading(true);
                                                                            setSplitUpiQrError('');
                                                                            try {
                                                                                const qr = await getStoreQrPreview({
                                                                                    store_id: selectedStoreId,
                                                                                    amount: Number(leg.amount),
                                                                                    upi_id: selectedStoreDetails?.upi_id || undefined,
                                                                                    note: `POS Split UPI ₹${Number(leg.amount).toFixed(2)}`,
                                                                                    mode: 'json',
                                                                                });
                                                                                setSplitUpiQr(qr);
                                                                            } catch (err) {
                                                                                setSplitUpiQrError(err?.message || 'Unable to generate split UPI QR.');
                                                                            } finally {
                                                                                setSplitUpiQrLoading(false);
                                                                            }
                                                                        }}
                                                                        style={{
                                                                            background: '#eef2ff',
                                                                            color: '#4338ca',
                                                                            border: '1px solid #c7d2fe',
                                                                            borderRadius: 6,
                                                                            padding: '4px 8px',
                                                                            fontSize: 10.5,
                                                                            fontWeight: 700,
                                                                            cursor: splitUpiQrLoading ? 'wait' : 'pointer',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {splitUpiQrLoading ? 'QR…' : 'Show QR'}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}

                                                {splitUpiQrError && (
                                                    <div style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 600 }}>{splitUpiQrError}</div>
                                                )}

                                                {splitUpiQr && (splitUpiQr.qr_code_base64 || splitUpiQr.qr_payload) && (
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', padding: 8, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                                        <img
                                                            src={splitUpiQr.qr_code_base64
                                                                ? (splitUpiQr.qr_code_base64.startsWith('data:') ? splitUpiQr.qr_code_base64 : `data:image/png;base64,${splitUpiQr.qr_code_base64}`)
                                                                : `https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${encodeURIComponent(splitUpiQr.qr_payload)}`}
                                                            alt="Split UPI QR"
                                                            style={{ width: 82, height: 82, objectFit: 'contain' }}
                                                        />
                                                        <div style={{ textAlign: 'left', fontSize: 10.5, color: '#334155' }}>
                                                            <div style={{ fontWeight: 700, color: '#059669' }}>Split UPI QR: ₹{Number(splitUpiQr.amount || 0).toFixed(2)}</div>
                                                            <div style={{ color: '#64748b' }}>Payee: {splitUpiQr.upi_id || 'Store UPI'}</div>
                                                        </div>
                                                    </div>
                                                )}

                                                {splitLegs.some(l => (Number(l.amount) || 0) > 0 && (l.mode === 'UPI' || l.mode === 'Card')) && (
                                                    <label style={{
                                                        display: 'flex', alignItems: 'center', gap: 8,
                                                        padding: '7px 9px',
                                                        background: paymentConfirmed ? '#ecfdf5' : '#fffbeb',
                                                        border: `1px solid ${paymentConfirmed ? '#a7f3d0' : '#fde68a'}`,
                                                        borderRadius: 8,
                                                        cursor: 'pointer',
                                                        fontSize: 11, fontWeight: 600,
                                                        color: paymentConfirmed ? '#047857' : '#92400e',
                                                    }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={paymentConfirmed}
                                                            onChange={e => setPaymentConfirmed(e.target.checked)}
                                                            style={{ width: 14, height: 14 }}
                                                        />
                                                        I confirm all split tender payments (₹{activePayableAmount.toFixed(2)}) have been received.
                                                    </label>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* Cash Tender & Change Due Section */}
                                {!splitTenderEnabled && enabledPaymentModes.length > 0 && paymentMode === 'Cash' && (
                                    <div style={{
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: 10,
                                        padding: '10px 12px',
                                        marginTop: 10,
                                        marginBottom: 0,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: 11, fontWeight: 700, color: '#475569' }}>
                                            Cash Tendered:
                                        </span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 6, padding: '2px 8px', maxWidth: 140 }}>
                                            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>₹</span>
                                            <input
                                                type="number"
                                                placeholder={activePayableAmount.toFixed(2)}
                                                value={cashTendered}
                                                onChange={e => setCashTendered(e.target.value)}
                                                style={{ width: '100%', border: 'none', outline: 'none', fontSize: 13, fontWeight: 800, color: '#0f172a' }}
                                            />
                                        </div>
                                    </div>

                                    {/* Quick Cash Pills — exact + round-ups computed from the payable total */}
                                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                        {cashTenderSuggestions.exact > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setCashTendered(String(cashTenderSuggestions.exact))}
                                                style={{
                                                    border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca',
                                                    borderRadius: 5, padding: '3px 7px', fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                                }}
                                                title="Tender Exact Total Amount"
                                            >
                                                Exact (₹{cashTenderSuggestions.exact})
                                            </button>
                                        )}
                                        {cashTenderSuggestions.roundUps.map(amt => (
                                            <button
                                                key={amt}
                                                type="button"
                                                onClick={() => setCashTendered(String(amt))}
                                                style={{
                                                    border: '1px solid #e2e8f0', background: '#fff', color: '#334155',
                                                    borderRadius: 5, padding: '3px 7px', fontSize: 11, fontWeight: 700, cursor: 'pointer'
                                                }}
                                                title={`Tender ₹${amt}`}
                                            >
                                                ₹{amt}
                                            </button>
                                        ))}
                                        {cashTendered && (
                                            <button
                                                type="button"
                                                onClick={() => setCashTendered('')}
                                                style={{ border: 'none', background: 'transparent', color: '#ef4444', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>

                                    {/* Change Due Display */}
                                    {Number(cashTendered) > 0 && (() => {
                                        const isSufficient = (
                                            tenderChangeResult &&
                                            Number(tenderChangeResult.tendered_amount) === Number(cashTendered) &&
                                            tenderChangeResult.sufficient_tender != null
                                        )
                                            ? Boolean(tenderChangeResult.sufficient_tender)
                                            : Number(cashTendered) >= activePayableAmount;
                                        const remainingBalance = Math.max(0, activePayableAmount - Number(cashTendered));
                                        return (
                                            <div style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                background: isSufficient ? '#ecfdf5' : '#fef2f2',
                                                border: `1px solid ${isSufficient ? '#a7f3d0' : '#fecaca'}`,
                                                borderRadius: 6,
                                                padding: '5px 10px',
                                                fontSize: 12,
                                                fontWeight: 700,
                                                color: isSufficient ? '#065f46' : '#991b1b',
                                            }}>
                                                <span>
                                                    {isSufficient ? 'Change to Return:' : 'Remaining Balance:'}
                                                </span>
                                                <span style={{ fontSize: 13, fontWeight: 800 }}>
                                                    ₹{isSufficient ? changeDue.toFixed(2) : remainingBalance.toFixed(2)}
                                                </span>
                                            </div>
                                        );
                                    })()}
                                </div>
                            )}

                            {/* UPI Dynamic QR Display Section */}
                            {!splitTenderEnabled && enabledPaymentModes.length > 0 && paymentMode === 'UPI' && (
                                <div style={{
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: 10,
                                    padding: '12px',
                                    marginTop: 10,
                                    marginBottom: 0,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: 10,
                                    textAlign: 'center',
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 6 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <BsQrCode size={16} color="#4f46e5" />
                                            <span style={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>
                                                UPI Dynamic QR
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                            {pendingOrder?.order_id && !isUpiGatewayVerified && (
                                                <button
                                                    type="button"
                                                    onClick={handleCancelUpiPendingOrder}
                                                    disabled={qrLoading || saleLoading}
                                                    style={{
                                                        background: '#fef2f2', border: '1px solid #fecaca',
                                                        borderRadius: 6, padding: '2px 7px', fontSize: 10.5,
                                                        fontWeight: 600, color: '#dc2626', cursor: qrLoading ? 'not-allowed' : 'pointer',
                                                    }}
                                                    title="Cancel pending UPI request"
                                                >
                                                    Cancel
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => fetchUpiQr({ force: true })}
                                                disabled={qrLoading}
                                                style={{
                                                    background: '#f1f5f9', border: '1px solid #cbd5e1',
                                                    borderRadius: 6, padding: '2px 8px', fontSize: 10.5,
                                                    fontWeight: 600, color: '#475569', cursor: qrLoading ? 'wait' : 'pointer',
                                                    display: 'flex', alignItems: 'center', gap: 4
                                                }}
                                                title="Regenerate QR"
                                            >
                                                <BsArrowCounterclockwise size={11} className={qrLoading ? 'animate-spin' : ''} />
                                                {qrLoading ? 'Updating…' : 'Regenerate'}
                                            </button>
                                        </div>
                                    </div>

                                    {/* QR Code Canvas / Base64 Display (click to enlarge) */}
                                    <div
                                        role="button"
                                        tabIndex={!qrLoading && !qrError && (qrData?.qr_image_url || qrData?.qr_code_base64 || qrData?.qr_payload) ? 0 : -1}
                                        aria-label="Enlarge UPI QR code"
                                        title={!qrLoading && !qrError && (qrData?.qr_image_url || qrData?.qr_code_base64 || qrData?.qr_payload) ? 'Click to enlarge QR code' : undefined}
                                        onClick={() => {
                                            if (!qrLoading && !qrError && (qrData?.qr_image_url || qrData?.qr_code_base64 || qrData?.qr_payload)) {
                                                setShowQrModal(true);
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if ((e.key === 'Enter' || e.key === ' ') && !qrLoading && !qrError && (qrData?.qr_image_url || qrData?.qr_code_base64 || qrData?.qr_payload)) {
                                                e.preventDefault();
                                                setShowQrModal(true);
                                            }
                                        }}
                                        style={{
                                            width: 170,
                                            height: 170,
                                            background: '#fff',
                                            border: `1px solid ${qrError ? '#fca5a5' : '#e2e8f0'}`,
                                            borderRadius: 10,
                                            padding: 8,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                                            position: 'relative',
                                            cursor: !qrLoading && !qrError && (qrData?.qr_image_url || qrData?.qr_code_base64 || qrData?.qr_payload) ? 'pointer' : 'default',
                                        }}
                                    >
                                        {qrLoading ? (
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                                <BsArrowCounterclockwise size={22} color="#4f46e5" className="animate-spin" />
                                                <span style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                                                    Updating QR for ₹{activePayableAmount.toFixed(2)}…
                                                </span>
                                            </div>
                                        ) : qrError ? (
                                            <div style={{ textAlign: 'center', color: '#dc2626', padding: '0 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                                <BsExclamationTriangle size={24} color="#dc2626" />
                                                <p style={{ margin: 0, fontSize: 10, lineHeight: 1.3 }}>{toReadableErrorText(qrError, 'QR generation failed')}</p>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        fetchUpiQr({ force: true });
                                                    }}
                                                    style={{
                                                        background: '#dc2626', color: '#fff', border: 'none',
                                                        borderRadius: 6, padding: '4px 10px', fontSize: 10.5,
                                                        fontWeight: 700, cursor: 'pointer'
                                                    }}
                                                >
                                                    Retry QR
                                                </button>
                                            </div>
                                        ) : qrData?.qr_image_url ? (
                                            <img
                                                src={qrData.qr_image_url}
                                                alt="UPI QR Code"
                                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                            />
                                        ) : qrData?.qr_code_base64 ? (
                                            <img
                                                src={`data:image/png;base64,${qrData.qr_code_base64}`}
                                                alt="UPI QR Code"
                                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                            />
                                        ) : qrData?.qr_payload ? (
                                            <img
                                                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrData.qr_payload)}`}
                                                alt="UPI QR Code"
                                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                                onError={(e) => {
                                                    e.target.style.display = 'none';
                                                    setQrError('Unable to load QR image. Click Retry QR.');
                                                }}
                                            />
                                        ) : (
                                            <div style={{ textAlign: 'center', color: '#94a3b8' }}>
                                                <BsQrCode size={48} />
                                                <p style={{ margin: '4px 0 0', fontSize: 10 }}>Add items to generate QR</p>
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ width: '100%' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#475569', marginBottom: 2 }}>
                                            <span>Scan to pay exact:</span>
                                            <span style={{ fontWeight: 800, color: '#059669', fontSize: 13 }}>
                                                ₹{(qrData?.amount != null ? Number(qrData.amount) : activePayableAmount).toFixed(2)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 10, color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            <span>Payee: <strong style={{ color: '#334155' }}>{qrData?.upi_id || 'Store UPI'}</strong></span>
                                            {pendingOrder?.order_id && (
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                                    <span
                                                        style={{
                                                            padding: '2px 6px',
                                                            borderRadius: 6,
                                                            fontSize: 9.5,
                                                            fontWeight: 700,
                                                            background: isUpiGatewayVerified ? '#dcfce7' : '#fef3c7',
                                                            color: isUpiGatewayVerified ? '#15803d' : '#b45309',
                                                        }}
                                                    >
                                                        {isUpiGatewayVerified ? 'Gateway Verified' : 'Awaiting Payment'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => checkUpiPendingStatus({ forceCheck: true })}
                                                        disabled={upiStatusChecking || isUpiGatewayVerified}
                                                        style={{
                                                            background: isUpiGatewayVerified ? '#ecfdf5' : '#eef2ff',
                                                            border: `1px solid ${isUpiGatewayVerified ? '#a7f3d0' : '#c7d2fe'}`,
                                                            borderRadius: 6,
                                                            padding: '2px 8px',
                                                            fontSize: 10,
                                                            fontWeight: 700,
                                                            color: isUpiGatewayVerified ? '#047857' : '#4338ca',
                                                            cursor: upiStatusChecking ? 'wait' : (isUpiGatewayVerified ? 'default' : 'pointer'),
                                                        }}
                                                    >
                                                        {upiStatusChecking ? 'Checking…' : isUpiGatewayVerified ? 'Verified ✓' : 'Verify Gateway'}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <div style={{ marginTop: 8 }}>
                                            <label style={{ display: 'block', fontSize: 10.5, fontWeight: 700, color: '#475569', marginBottom: 3, textAlign: 'left' }}>
                                                UPI UTR / Transaction Reference {isUpiGatewayVerified ? '(Gateway Verified)' : '(Optional Reference — Requires Gateway Verification)'}
                                            </label>
                                            <input
                                                type="text"
                                                maxLength={64}
                                                placeholder="12-digit UTR / UPI Ref (for reconciliation)"
                                                value={upiUtr}
                                                onChange={(e) => setUpiUtr(e.target.value.trim())}
                                                style={{
                                                    width: '100%',
                                                    boxSizing: 'border-box',
                                                    border: `1px solid ${isUpiGatewayVerified ? '#a7f3d0' : hasAuthenticUpiRef ? '#fcd34d' : '#cbd5e1'}`,
                                                    borderRadius: 6,
                                                    padding: '5px 8px',
                                                    fontSize: 11.5,
                                                    fontWeight: 600,
                                                    fontFamily: 'monospace',
                                                    background: '#fff',
                                                    color: '#0f172a',
                                                    outline: 'none',
                                                }}
                                            />
                                            {hasAuthenticUpiRef && !isUpiGatewayVerified && (
                                                <div style={{ marginTop: 3, fontSize: 9.5, fontWeight: 600, color: '#b45309', textAlign: 'left' }}>
                                                    Unverified reference — payment must still be confirmed by gateway webhook or Verify Gateway.
                                                </div>
                                            )}
                                        </div>
                                        {pendingOrder?.order_id && (hasUpiCollectSupport || hasUpiAppLinkSupport || upiProviders.length > 0) && (
                                            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed #e2e8f0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                                {upiProviders.length > 0 && (
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <span style={{ fontSize: 10, fontWeight: 700, color: '#64748b', whiteSpace: 'nowrap' }}>Provider:</span>
                                                        <select
                                                            value={selectedUpiProvider}
                                                            onChange={(e) => setSelectedUpiProvider(e.target.value)}
                                                            style={{ flex: 1, fontSize: 11, fontWeight: 600, padding: '3px 6px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#fff', color: '#334155' }}
                                                        >
                                                            <option value="">Auto Provider</option>
                                                            {upiProviders.map((prov, idx) => {
                                                                const code = typeof prov === 'string'
                                                                    ? prov
                                                                    : (prov?.provider || prov?.code || prov?.name || String(prov?.id || idx));
                                                                const label = typeof prov === 'string'
                                                                    ? prov.toUpperCase()
                                                                    : (prov?.label || prov?.name || code.toUpperCase());
                                                                return (
                                                                    <option key={code} value={String(code).toLowerCase()}>
                                                                        {label}
                                                                    </option>
                                                                );
                                                            })}
                                                        </select>
                                                    </div>
                                                )}
                                                {(hasUpiCollectSupport || hasUpiAppLinkSupport) && (
                                                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                                                        {hasUpiCollectSupport && (
                                                            <>
                                                                <input
                                                                    type="text"
                                                                    placeholder="Customer VPA (e.g. name@okicici)"
                                                                    value={upiCustomerVpa}
                                                                    onChange={(e) => setUpiCustomerVpa(e.target.value.trim())}
                                                                    style={{
                                                                        flex: 1,
                                                                        minWidth: 0,
                                                                        border: '1px solid #cbd5e1',
                                                                        borderRadius: 6,
                                                                        padding: '4px 7px',
                                                                        fontSize: 11,
                                                                        background: '#fff',
                                                                        color: '#0f172a',
                                                                        outline: 'none',
                                                                    }}
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={handleSendUpiCollect}
                                                                    disabled={upiCollectLoading || !upiCustomerVpa.trim()}
                                                                    style={{
                                                                        background: '#4f46e5',
                                                                        color: '#fff',
                                                                        border: 'none',
                                                                        borderRadius: 6,
                                                                        padding: '4px 8px',
                                                                        fontSize: 10.5,
                                                                        fontWeight: 700,
                                                                        cursor: upiCollectLoading || !upiCustomerVpa.trim() ? 'not-allowed' : 'pointer',
                                                                        opacity: upiCollectLoading || !upiCustomerVpa.trim() ? 0.65 : 1,
                                                                        whiteSpace: 'nowrap',
                                                                    }}
                                                                    title="Send UPI Collect Request to Customer VPA"
                                                                >
                                                                    {upiCollectLoading ? 'Sending…' : 'Collect'}
                                                                </button>
                                                            </>
                                                        )}
                                                        {hasUpiAppLinkSupport && (
                                                            <button
                                                                type="button"
                                                                onClick={handleTriggerUpiIntent}
                                                                disabled={upiIntentLoading}
                                                                style={{
                                                                    background: '#eef2ff',
                                                                    color: '#4338ca',
                                                                    border: '1px solid #c7d2fe',
                                                                    borderRadius: 6,
                                                                    padding: '4px 8px',
                                                                    fontSize: 10.5,
                                                                    fontWeight: 700,
                                                                    cursor: upiIntentLoading ? 'wait' : 'pointer',
                                                                    whiteSpace: 'nowrap',
                                                                    marginLeft: hasUpiCollectSupport ? 0 : 'auto',
                                                                }}
                                                                title="Generate UPI App Intent / Deep Link"
                                                            >
                                                                {upiIntentLoading ? 'Linking…' : 'App Link'}
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                                {upiActionInfo && (
                                                    <div style={{ fontSize: 10, fontWeight: 600, color: upiActionError ? '#dc2626' : (isUpiGatewayVerified ? '#059669' : '#4338ca'), textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                                                        <span>{upiActionInfo}</span>
                                                        {isValidUpiAppLink(upiDeepLinkUrl) && (
                                                            <a
                                                                href={upiDeepLinkUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                style={{ color: '#2563eb', fontWeight: 700, textDecoration: 'underline', whiteSpace: 'nowrap' }}
                                                            >
                                                                Open UPI App
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Card Details Section */}
                            {!splitTenderEnabled && enabledPaymentModes.length > 0 && paymentMode === 'Card' && (
                                <div style={{
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 10,
                                    padding: '10px 12px',
                                    marginTop: 10,
                                    marginBottom: 0,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <BsCreditCard2Front size={16} color="#4f46e5" />
                                            <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                                                Card / EDC Settlement Details
                                            </span>
                                        </div>
                                        {availableGateways.length > 0 && (
                                            <span style={{ fontSize: 10, fontWeight: 700, color: '#059669', background: '#ecfdf5', padding: '1px 6px', borderRadius: 4 }}>
                                                {availableGateways.length} Terminal{availableGateways.length > 1 ? 's' : ''} Online
                                            </span>
                                        )}
                                    </div>

                                    {/* EDC Terminal / Gateway Selector (GET /api/v1/payments/payment-gateways) */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: '#64748b', marginBottom: 2 }}>
                                            EDC Terminal / Gateway
                                        </label>
                                        <select
                                            value={selectedGatewayId}
                                            onChange={e => setSelectedGatewayId(e.target.value)}
                                            style={{
                                                width: '100%',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: 6,
                                                padding: '5px 8px',
                                                fontSize: 11.5,
                                                fontWeight: 600,
                                                outline: 'none',
                                                background: '#ffffff',
                                                color: '#1e293b'
                                            }}
                                        >
                                            <option value="">Default Counter EDC (Pine Labs / Card Swipe)</option>
                                            {availableGateways.map(gw => (
                                                <option key={gw.id} value={gw.id}>
                                                    {gw.gateway_name} ({gw.environment || 'LIVE'}) - ID {gw.id}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: '#64748b', marginBottom: 2 }}>
                                                Card Last 4 Digits
                                            </label>
                                            <input
                                                type="text"
                                                maxLength={4}
                                                placeholder="e.g. 4242"
                                                value={cardLast4}
                                                onChange={e => setCardLast4(e.target.value.replace(/\D/g, ''))}
                                                style={{
                                                    width: '100%', border: '1px solid #cbd5e1', borderRadius: 6,
                                                    padding: '4px 8px', fontSize: 12, fontWeight: 600, outline: 'none'
                                                }}
                                            />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: '#64748b', marginBottom: 2 }}>
                                                EDC Slip RRN / Auth <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="e.g. 435219876543"
                                                value={cardRrn}
                                                onChange={e => setCardRrn(e.target.value.trim())}
                                                style={{
                                                    width: '100%', border: '1px solid #cbd5e1', borderRadius: 6,
                                                    padding: '4px 8px', fontSize: 12, fontWeight: 600, outline: 'none'
                                                }}
                                            />
                                        </div>
                                    </div>
                                    <span style={{ fontSize: 10, color: '#64748b' }}>
                                        Amount to swipe on terminal: <strong style={{ color: '#0f172a' }}>₹{(totals.netPayable != null ? totals.netPayable : totals.grandTotal).toFixed(2)}</strong>
                                    </span>
                                </div>
                            )}

                            {/* Card payment received confirmation (EDC slip cannot be auto-verified) */}
                            {!splitTenderEnabled && enabledPaymentModes.length > 0 && paymentMode === 'Card' && (
                                <label style={{
                                    display: 'flex', alignItems: 'center', gap: 8,
                                    marginTop: 10, padding: '8px 10px',
                                    background: paymentConfirmed ? '#ecfdf5' : '#fffbeb',
                                    border: `1px solid ${paymentConfirmed ? '#a7f3d0' : '#fde68a'}`,
                                    borderRadius: 8,
                                    cursor: 'pointer',
                                    fontSize: 11.5, fontWeight: 600,
                                    color: paymentConfirmed ? '#047857' : '#92400e',
                                }}>
                                    <input
                                        type="checkbox"
                                        checked={paymentConfirmed}
                                        onChange={e => setPaymentConfirmed(e.target.checked)}
                                        style={{ width: 15, height: 15, cursor: 'pointer' }}
                                    />
                                    I confirm the Card payment of ₹{activePayableAmount.toFixed(2)} has been received.
                                </label>
                            )}
                            </div>

                            {/* End pos-right-options and pos-right-content */}
                        </div>
                    </div>

                    {/* ── Pinned Checkout Action Bar at Bottom of Panel ── */}
                    <div className="pos-right-checkout-bar">
                        <div className="pos-checkout-total-row">
                            <div>
                                <span className="pos-checkout-total-label">Total to Pay</span>
                                <span className="pos-checkout-items-count">({cart.length} {cart.length === 1 ? 'item' : 'items'})</span>
                            </div>
                            <div className="pos-checkout-grand-total">
                                {formatExactCurrency(activePayableAmount)}
                            </div>
                        </div>

                        {apiError && (
                            <div style={{
                                background: '#fef3c7', color: '#92400e',
                                borderRadius: 8, padding: '7px 10px',
                                fontSize: 11, lineHeight: 1.4,
                                border: '1px solid #fcd34d',
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                            }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, flex: 1 }}>
                                    <span style={{ fontSize: 13, flexShrink: 0 }}>⚠️</span>
                                    <span>{toReadableErrorText(apiError, 'An unexpected error occurred.')}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setApiError('')}
                                    style={{
                                        background: 'none', border: 'none', color: '#92400e',
                                        cursor: 'pointer', fontSize: 13, fontWeight: 700, padding: 0,
                                        lineHeight: 1, opacity: 0.7,
                                    }}
                                    title="Dismiss"
                                >
                                    ✕
                                </button>
                            </div>
                        )}

                        {paymentGateHint && !apiError && (
                            <div style={{
                                background: '#eff6ff', color: '#1e40af',
                                borderRadius: 8, padding: '7px 10px',
                                fontSize: 11, lineHeight: 1.4,
                                border: '1px solid #bfdbfe',
                                display: 'flex', alignItems: 'center', gap: 6,
                            }}>
                                <span style={{ fontSize: 13, flexShrink: 0 }}>ℹ️</span>
                                <span>{paymentGateHint}</span>
                            </div>
                        )}

                        <div className="pos-action-row">
                            <button
                                type="button"
                                className="pos-btn-reset"
                                onClick={handleReset}
                                disabled={cart.length === 0 || saleLoading}
                                title="Clear all items in cart"
                            >
                                <BsTrash size={15} />
                                <span>Clear</span>
                            </button>
                            <button
                                type="button"
                                className="pos-btn-checkout"
                                disabled={cart.length === 0 || saleLoading || previewLoading || !isPaymentComplete}
                                onClick={handleCompleteSalePreview}
                                title={!isPaymentComplete ? (paymentGateHint || 'Complete payment first') : 'Proceed to complete the sale'}
                            >
                                <BsCheckCircleFill size={16} />
                                {previewLoading ? 'Loading Preview…' : (saleLoading ? 'Generating Invoice…' : 'Complete Sale')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Invoice Preview Modal (POST /api/v1/billing/preview → Confirm → Generate Invoice) ── */}
            {showInvoicePreviewModal && (
                <div className="ec-modal-overlay" onClick={() => !saleLoading && setShowInvoicePreviewModal(false)} style={{ zIndex: 1045 }}>
                    <div
                        className="pos-receipt-modal pos-invoice-preview-modal"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: 540, width: '100%', padding: 24, borderRadius: 16, overflowY: 'auto' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#eef2ff', borderRadius: 8, padding: 8, display: 'flex' }}>
                                    <BsReceiptCutoff size={18} color="#4f46e5" />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                                        Invoice Preview
                                    </h3>
                                    <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                                        Review bill breakdown before generating invoice
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => !saleLoading && setShowInvoicePreviewModal(false)}
                                style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                                <BsX size={18} color="#64748b" />
                            </button>
                        </div>

                        <div className="pos-invoice-meta-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 12 }}>
                            <div>
                                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>STORE</div>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedStoreName}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>PAYMENT MODE</div>
                                <div style={{ fontWeight: 700, color: '#4f46e5' }}>
                                    {splitTenderEnabled
                                        ? `Split (${splitLegs.filter(l => (Number(l.amount) || 0) > 0).map(l => l.mode).join(' + ')})`
                                        : paymentMode}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>CUSTOMER</div>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                    {customer.name.trim() || selectedCustomer?.name || 'Walk-in Customer'}
                                    {(customer.phone.trim() || selectedCustomer?.phone) && (
                                        <span style={{ fontWeight: 500, color: '#64748b', marginLeft: 4 }}>
                                            ({customer.phone.trim() || selectedCustomer?.phone})
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>TAX TYPE</div>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                    {summaryTotals.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                                </div>
                            </div>
                        </div>

                        <div style={{ maxHeight: 200, overflowY: 'auto', overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 10, marginBottom: 14 }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                                        <th style={{ padding: '8px 10px' }}>Item</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Qty</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Rate</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {cart.map(item => {
                                        const netRate = Number(item.price) - Number(item.discountPerItem || 0);
                                        const lineAmt = netRate * Number(item.qty);
                                        return (
                                            <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>{item.name}</td>
                                                <td style={{ padding: '8px 10px', textAlign: 'center', color: '#334155' }}>{item.qty}</td>
                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#334155' }}>₹{netRate.toFixed(2)}</td>
                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>₹{lineAmt.toFixed(2)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 5 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>Subtotal</span>
                                <span>₹{summaryTotals.subtotal.toFixed(2)}</span>
                            </div>
                            {summaryTotals.discountAmount > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                                    <span>Discount</span>
                                    <span>−₹{summaryTotals.discountAmount.toFixed(2)}</span>
                                </div>
                            )}
                            {summaryTotals.loyaltyDiscount > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#d97706' }}>
                                    <span>Loyalty Discount</span>
                                    <span>−₹{summaryTotals.loyaltyDiscount.toFixed(2)}</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>Taxable Value</span>
                                <span>₹{summaryTotals.taxable.toFixed(2)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>GST ({summaryTotals.isInterState ? `IGST ₹${summaryTotals.igstAmount.toFixed(2)}` : `CGST ₹${summaryTotals.cgstAmount.toFixed(2)} + SGST ₹${summaryTotals.sgstAmount.toFixed(2)}`})</span>
                                <span>₹{summaryTotals.totalGST.toFixed(2)}</span>
                            </div>
                            {summaryTotals.creditNoteApplied > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                                    <span>Credit Note Applied</span>
                                    <span>−₹{summaryTotals.creditNoteApplied.toFixed(2)}</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, marginTop: 4, borderTop: '1px solid #cbd5e1', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                                <span>Payable Total</span>
                                <span style={{ color: '#4f46e5' }}>
                                ₹{(summaryTotals.netPayable != null ? summaryTotals.netPayable : summaryTotals.grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>

                        {apiError && (
                            <div style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 10px', fontSize: 11.5, marginBottom: 12 }}>
                                ⚠️ {toReadableErrorText(apiError, 'An unexpected error occurred.')}
                            </div>
                        )}

                        <div className="pos-invoice-preview-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowInvoicePreviewModal(false)}
                                disabled={saleLoading}
                                style={{
                                    padding: '9px 16px',
                                    borderRadius: 10,
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    color: '#334155',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: saleLoading ? 'not-allowed' : 'pointer',
                                }}
                            >
                                Back to Edit
                            </button>
                            <button
                                type="button"
                                id="pos-generate-invoice-btn"
                                onClick={handleFinishSale}
                                disabled={saleLoading || !isPaymentComplete}
                                style={{
                                    padding: '9px 18px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                                    color: '#fff',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    cursor: saleLoading ? 'wait' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsCheckCircleFill size={14} />
                                {saleLoading ? 'Generating Invoice…' : 'Generate Invoice'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Backend Print & Preview Modal (matching Invoices Preview & Print modal) ── */}
            {showThermalPreview && (
                <div
                    className="ec-modal-overlay"
                    onClick={closeThermalPreview}
                    style={{
                        zIndex: 1060,
                        padding: 16,
                        background: 'rgba(15, 23, 42, 0.75)',
                        backdropFilter: 'blur(4px)',
                    }}
                >
                    <div
                        className="pos-receipt-modal"
                        onClick={e => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 920,
                            height: '92vh',
                            maxHeight: '92vh',
                            padding: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.3)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Modal Header */}
                        <div style={{
                            padding: '14px 22px',
                            borderBottom: '1px solid #e2e8f0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#f8fafc',
                            flexWrap: 'wrap',
                            gap: 10,
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ background: '#eff6ff', color: '#2563eb', padding: 9, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsReceiptCutoff size={22} />
                                </div>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                            Invoice {completedSale?.invoiceNumber || completedInvoice?.invoice_number || invoiceNo}
                                        </h2>
                                        <span style={{
                                            fontSize: 10.5, fontWeight: 700, color: '#047857',
                                            background: '#d1fae5', padding: '2px 8px', borderRadius: 999,
                                        }}>
                                            Paid
                                        </span>
                                    </div>
                                    <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                                        {(completedSale?.orderNumber || completedInvoice?.order_number)
                                            ? `Order: ${completedSale?.orderNumber || completedInvoice?.order_number} · `
                                            : ''}
                                        Total: ₹{Number(completedSale?.totals?.netPayable ?? completedSale?.totals?.grandTotal ?? completedInvoice?.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                </div>
                            </div>

                            {/* Top Action Controls (matching Invoices page) */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {/* Document Type Toggle */}
                                <div style={{ display: 'flex', background: '#e2e8f0', padding: 3, borderRadius: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBackendPrintTab('tax_invoice')}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: printDocTab === 'tax_invoice' ? '#fff' : 'transparent',
                                            color: printDocTab === 'tax_invoice' ? '#0f172a' : '#64748b',
                                            fontWeight: printDocTab === 'tax_invoice' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: printDocTab === 'tax_invoice' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Tax Invoice
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBackendPrintTab('thermal')}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: printDocTab === 'thermal' ? '#fff' : 'transparent',
                                            color: printDocTab === 'thermal' ? '#0f172a' : '#64748b',
                                            fontWeight: printDocTab === 'thermal' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: printDocTab === 'thermal' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Thermal Bill ({thermalPaperWidth})
                                    </button>
                                </div>

                                {printDocTab === 'thermal' && (
                                    <select
                                        value={thermalPaperWidth}
                                        onChange={(e) => handleThermalPaperWidthChange(e.target.value)}
                                        aria-label="Thermal roll paper width"
                                        style={{
                                            padding: '5px 8px',
                                            borderRadius: 7,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            color: '#334155',
                                            background: '#fff',
                                        }}
                                    >
                                        <option value="80mm">80mm Roll</option>
                                        <option value="58mm">58mm Compact</option>
                                    </select>
                                )}

                                <button
                                    type="button"
                                    onClick={handlePrintThermalPdf}
                                    disabled={printingNow || (printDocTab === 'thermal' ? (!thermalPdfUrl || thermalLoading) : (!taxInvoicePdfUrl || taxInvoiceLoading))}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        padding: '6px 14px',
                                        borderRadius: 8,
                                        border: 'none',
                                        background: '#2563eb',
                                        color: '#fff',
                                        cursor: 'pointer',
                                    }}
                                    title="Open Print Dialog"
                                >
                                    <BsPrinter size={13} /> {printingNow ? 'Preparing…' : (printDocTab === 'thermal' ? 'Print Bill' : 'Print Invoice')}
                                </button>

                                <button
                                    type="button"
                                    onClick={handleDownloadReceiptPdf}
                                    disabled={pdfLoading || (printDocTab === 'thermal' ? (!thermalPdfUrl || thermalLoading) : (!(completedSale?.id || completedInvoice?.id || completedInvoice?.server_id)))}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        padding: '6px 14px',
                                        borderRadius: 8,
                                        border: '1px solid #10b981',
                                        background: '#ecfdf5',
                                        color: '#059669',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <BsDownload size={13} /> {pdfLoading ? 'Downloading…' : 'Download PDF'}
                                </button>

                                <button
                                    type="button"
                                    onClick={closeThermalPreview}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        color: '#94a3b8',
                                        padding: 4,
                                        marginLeft: 4,
                                    }}
                                    title="Close Preview"
                                    aria-label="Close print preview"
                                >
                                    <BsX size={26} />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body: Actual Backend PDF Rendering (with native PDF zoom & page fit) */}
                        <div style={{ flex: 1, position: 'relative', background: '#525659', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                            {(printDocTab === 'thermal' ? thermalLoading : taxInvoiceLoading) ? (
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', gap: 12, padding: 32 }}>
                                    <BsReceiptCutoff size={36} color="#38bdf8" />
                                    <div style={{ fontSize: 16, fontWeight: 600 }}>
                                        {printDocTab === 'tax_invoice' ? 'Loading Tax Invoice PDF…' : `Loading Thermal Bill (${thermalPaperWidth}) PDF…`}
                                    </div>
                                </div>
                            ) : (printDocTab === 'thermal' ? thermalPdfUrl : taxInvoicePdfUrl) ? (
                                <iframe
                                    ref={thermalPrintFrameRef}
                                    src={printDocTab === 'tax_invoice' ? taxInvoicePdfUrl : thermalPdfUrl}
                                    title={printDocTab === 'tax_invoice' ? 'Backend Tax Invoice PDF' : 'Backend Thermal Bill PDF'}
                                    style={{ width: '100%', height: '100%', border: 'none' }}
                                />
                            ) : (
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', gap: 12, padding: 32 }}>
                                    <BsExclamationTriangle size={36} color="#f59e0b" />
                                    <div style={{ fontSize: 15, fontWeight: 600 }}>PDF Document Preview Not Available</div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
                                        {toReadableErrorText(thermalError, 'Unable to load backend document preview.')}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => openBackendPrintModal(null, printDocTab, thermalPaperWidth)}
                                        style={{
                                            background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8,
                                            padding: '7px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                        }}
                                    >
                                        Retry PDF Load
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div style={{
                            padding: '10px 22px',
                            borderTop: '1px solid #e2e8f0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#f8fafc',
                            fontSize: 12,
                            color: '#64748b',
                        }}>
                            <span>
                                {printDocTab === 'thermal' ? `${thermalPaperWidth} Thermal Print Receipt PDF` : 'Official GST Compliant Invoice PDF'}
                            </span>
                            <button
                                type="button"
                                onClick={closeThermalPreview}
                                style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    padding: '5px 14px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    color: '#334155',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsArrowCounterclockwise size={13} /> New Sale / Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* ── Display Barcode Modal ── */}
            {showBarcodeModal && (
                <div className="ec-modal-overlay" onClick={() => setShowBarcodeModal(false)} style={{ zIndex: 1050 }}>
                    <div
                        className="pos-receipt-modal"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: 640, maxHeight: '88vh', overflowY: 'auto' }}
                    >
                        {/* Modal Header */}
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '16px 20px', borderBottom: '1px solid #f1f5f9',
                            position: 'sticky', top: 0, background: '#fff', zIndex: 3,
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#eef2ff', borderRadius: 8, padding: 8, display: 'flex' }}>
                                    <BsUpcScan size={20} color="#4f46e5" />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                                        Display Barcode & Scanner
                                    </h3>
                                    <p style={{ margin: 0, fontSize: 11, color: '#94a3b8' }}>
                                        Scan Barcode Section — Click any barcode or scan to add to cart
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowBarcodeModal(false)}
                                style={{
                                    background: '#f1f5f9', border: 'none', borderRadius: 8,
                                    width: 32, height: 32, cursor: 'pointer', display: 'flex',
                                    alignItems: 'center', justifyContent: 'center',
                                }}
                            >
                                <BsX size={18} color="#64748b" />
                            </button>
                        </div>

                        <div className="pos-barcode-modal-body" style={{ padding: '20px' }}>
                            {lastScanned && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 12px',
                                    borderRadius: 8,
                                    fontSize: 12,
                                    fontWeight: 600,
                                    background: lastScanned.success ? '#ecfdf5' : '#fef2f2',
                                    color: lastScanned.success ? '#065f46' : '#991b1b',
                                    border: `1px solid ${lastScanned.success ? '#a7f3d0' : '#fecaca'}`,
                                    marginBottom: 14,
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <BsUpcScan size={13} />
                                        {lastScanned.success ? (
                                            <span>Scanned: <strong>{lastScanned.barcode}</strong> — {lastScanned.name} added to cart!</span>
                                        ) : (
                                            <span>Barcode <strong>"{lastScanned.barcode}"</strong>: {toReadableErrorText(lastScanned.error, 'Unable to scan barcode')}</span>
                                        )}
                                    </div>
                                </div>
                            )}
                            {/* Manual scan input */}
                            <div style={{
                                background: '#f8fafc', border: '1px solid #e2e8f0',
                                borderRadius: 12, padding: '14px 16px', marginBottom: 20,
                            }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                                    Quick Barcode Scanner
                                </label>
                                <div className="pos-barcode-scan-row" style={{ display: 'flex', gap: 8 }}>
                                    <div style={{
                                        flex: 1, display: 'flex', alignItems: 'center', gap: 8,
                                        background: '#fff', border: '1px solid #cbd5e1',
                                        borderRadius: 8, padding: '0 12px', minWidth: 0,
                                    }}>
                                        <BsUpcScan size={14} color="#64748b" />
                                        <input
                                            ref={barcodeInputRef}
                                            autoFocus
                                            type="text"
                                            placeholder="Type or scan barcode (e.g. 1001, 1002)..."
                                            value={manualBarcodeInput}
                                            onChange={e => setManualBarcodeInput(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && handleScanSubmit(e.currentTarget.value)}
                                            style={{
                                                flex: 1, minWidth: 0, border: 'none', background: 'transparent',
                                                fontSize: 13, padding: '10px 0', outline: 'none',
                                            }}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleScanSubmit(manualBarcodeInput)}
                                        style={{
                                            background: '#4f46e5', color: '#fff', border: 'none',
                                            borderRadius: 8, padding: '10px 18px', fontWeight: 600,
                                            fontSize: 13, cursor: 'pointer', display: 'flex',
                                            alignItems: 'center', justifyContent: 'center', gap: 6,
                                        }}
                                    >
                                        <BsCheckCircleFill size={13} /> Scan
                                    </button>
                                </div>
                            </div>

                            {/* Product Barcodes List */}
                            <div style={{ marginBottom: 8 }}>
                                <h4 style={{
                                    fontSize: 12, fontWeight: 700, color: '#64748b',
                                    textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12,
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6,
                                }}>
                                    <span>Available Product Barcodes</span>
                                    <span style={{ fontSize: 11, color: '#94a3b8', textTransform: 'none' }}>
                                        {products.length} products with barcodes
                                    </span>
                                </h4>

                                <div className="pos-barcode-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
                                    {products.map(p => (
                                        <div
                                            key={p.id}
                                            style={{
                                                background: '#fff', border: '1.5px solid #e2e8f0',
                                                borderRadius: 12, padding: '12px 14px',
                                                display: 'flex', flexDirection: 'column', gap: 8,
                                                transition: 'all .15s ease',
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                <div style={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: 8, overflow: 'hidden', flexShrink: 0, border: '1px solid #e2e8f0' }}>
                                                    {p.image && (p.image.startsWith('/') || p.image.startsWith('http') || p.image.startsWith('data:')) ? (
                                                        <img
                                                            src={p.image}
                                                            alt={p.name}
                                                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '7px' }}
                                                            onError={(e) => {
                                                                e.target.onerror = null;
                                                                e.target.src = resolveProductImage({ ...p, image: null });
                                                            }}
                                                        />
                                                    ) : (
                                                        <span style={{ fontSize: 20 }}>📦</span>
                                                    )}
                                                </div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.name}>
                                                        {p.name}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: '#64748b' }}>
                                                        ₹{p.price.toLocaleString('en-IN')} • {p.category}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Barcode visual representation */}
                                            <div style={{
                                                background: '#fafafa', border: '1px dashed #cbd5e1',
                                                borderRadius: 8, padding: '8px 10px', textAlign: 'center',
                                            }}>
                                                <div style={{
                                                    fontFamily: 'monospace',
                                                    fontSize: 18,
                                                    letterSpacing: '4px',
                                                    fontWeight: 900,
                                                    color: '#0f172a',
                                                    userSelect: 'all',
                                                    lineHeight: 1,
                                                }}>
                                                    ||| | |||| | |||
                                                </div>
                                                <div style={{
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    color: '#4f46e5',
                                                    fontFamily: 'monospace',
                                                    letterSpacing: '0.08em',
                                                    marginTop: 4,
                                                }}>
                                                    {p.barcode}
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    handleScanSubmit(p.barcode);
                                                }}
                                                style={{
                                                    width: '100%',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: 6,
                                                    background: '#eef2ff',
                                                    color: '#4f46e5',
                                                    border: '1px solid #c7d2fe',
                                                    borderRadius: 8,
                                                    padding: '6px 0',
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    transition: 'background .15s',
                                                }}
                                            >
                                                <BsPlus size={15} /> Scan to Cart
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ── POS Numeric Keypad (Numpad Modal) ── */}
            {showNumpad && (
                <div className="ec-modal-overlay" onClick={() => setShowNumpad(false)} style={{ zIndex: 1060 }}>
                    <div
                        className="pos-receipt-modal"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: 360, padding: 0, overflow: 'hidden' }}
                    >
                        {/* Header */}
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '12px 18px', background: '#1e293b', color: '#fff',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsCalculator size={18} color="#818cf8" />
                                <span style={{ fontWeight: 700, fontSize: 14 }}>POS Numeric Keypad</span>
                            </div>
                            <button
                                onClick={() => setShowNumpad(false)}
                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex' }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        {/* Mode selector */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, background: '#334155' }}>
                            {[
                                { id: 'barcode', label: 'Barcode' },
                                { id: 'cash', label: 'Cash (₹)' },
                                { id: 'discount', label: 'Discount' },
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setNumpadTarget(tab.id)}
                                    style={{
                                        border: 'none',
                                        background: numpadTarget === tab.id ? '#4f46e5' : '#1e293b',
                                        color: '#fff',
                                        padding: '9px 0',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        transition: 'background .15s',
                                    }}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        {/* Current Value Display Screen */}
                        <div style={{
                            background: '#0f172a',
                            padding: '16px 20px',
                            color: '#38bdf8',
                            fontFamily: 'monospace',
                            fontSize: 26,
                            fontWeight: 800,
                            textAlign: 'right',
                            letterSpacing: '2px',
                            minHeight: 64,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                        }}>
                            <span style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 2 }}>
                                {numpadTarget === 'barcode' ? 'Scan / Enter Barcode' : numpadTarget === 'cash' ? 'Cash Tendered' : 'Discount Value'}
                            </span>
                            <span>
                                {numpadTarget === 'barcode'
                                    ? (scannerValue || '—')
                                    : numpadTarget === 'cash'
                                        ? (cashTendered ? `₹${cashTendered}` : '₹0')
                                        : (billDiscount ? `${billDiscount}` : '0')
                                }
                            </span>
                        </div>

                        {/* 4x3 Grid of Buttons */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 8,
                            padding: 16,
                            background: '#f8fafc',
                        }}>
                            {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '.'].map(digit => (
                                <button
                                    key={digit}
                                    type="button"
                                    onClick={() => handleNumpadPress(digit)}
                                    style={{
                                        background: '#fff',
                                        border: '1.5px solid #cbd5e1',
                                        borderRadius: 8,
                                        padding: '14px 0',
                                        fontSize: 18,
                                        fontWeight: 700,
                                        color: '#1e293b',
                                        cursor: 'pointer',
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                        transition: 'all .1s ease',
                                    }}
                                    onMouseDown={e => e.currentTarget.style.transform = 'scale(0.96)'}
                                    onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
                                >
                                    {digit}
                                </button>
                            ))}
                            {/* Action Buttons in Keypad */}
                            <button
                                type="button"
                                onClick={() => handleNumpadPress('CLEAR')}
                                style={{
                                    background: '#fee2e2',
                                    border: '1.5px solid #fca5a5',
                                    borderRadius: 8,
                                    padding: '14px 0',
                                    fontSize: 14,
                                    fontWeight: 800,
                                    color: '#b91c1c',
                                    cursor: 'pointer',
                                }}
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                onClick={() => handleNumpadPress('BACK')}
                                style={{
                                    background: '#f1f5f9',
                                    border: '1.5px solid #cbd5e1',
                                    borderRadius: 8,
                                    padding: '14px 0',
                                    fontSize: 16,
                                    fontWeight: 800,
                                    color: '#475569',
                                    cursor: 'pointer',
                                }}
                            >
                                ⌫
                            </button>
                            <button
                                type="button"
                                onClick={() => handleNumpadPress('ENTER')}
                                style={{
                                    background: '#4f46e5',
                                    border: '1.5px solid #4338ca',
                                    borderRadius: 8,
                                    padding: '14px 0',
                                    fontSize: 14,
                                    fontWeight: 800,
                                    color: '#fff',
                                    cursor: 'pointer',
                                }}
                            >
                                {numpadTarget === 'barcode' ? 'Scan' : 'Apply'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Customer Counter UPI QR Fullscreen/Popup Modal ── */}
            {showQrModal && (
                <div
                    onClick={() => setShowQrModal(false)}
                    style={{
                        position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.75)',
                        backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
                        justifyContent: 'center', zIndex: 9999, padding: 16
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff', borderRadius: 20, width: '100%', maxWidth: 360,
                            padding: 24, boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center'
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsQrCode size={20} color="#4f46e5" />
                                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#1e293b' }}>
                                    Customer UPI Screen
                                </h4>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowQrModal(false)}
                                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        <p style={{ margin: '0 0 16px', fontSize: 12, color: '#64748b' }}>
                            Scan with Google Pay, PhonePe, Paytm or any UPI app
                        </p>

                        <div style={{
                            width: 240, height: 240, background: '#fff',
                            border: `2px solid ${qrError ? '#fca5a5' : '#e2e8f0'}`, borderRadius: 16, padding: 12,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.08)',
                            marginBottom: 16
                        }}>
                            {qrLoading ? (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                    <BsArrowCounterclockwise size={28} color="#4f46e5" className="animate-spin" />
                                    <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>
                                        Updating Dynamic QR for ₹{activePayableAmount.toFixed(2)}…
                                    </span>
                                </div>
                            ) : qrError ? (
                                <div style={{ textAlign: 'center', color: '#dc2626', padding: '0 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                    <BsExclamationTriangle size={32} color="#dc2626" />
                                    <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.35 }}>{toReadableErrorText(qrError, 'QR generation failed')}</p>
                                    <button
                                        type="button"
                                        onClick={() => fetchUpiQr({ force: true })}
                                        style={{
                                            background: '#dc2626', color: '#fff', border: 'none',
                                            borderRadius: 8, padding: '6px 14px', fontSize: 12,
                                            fontWeight: 700, cursor: 'pointer'
                                        }}
                                    >
                                        Retry QR
                                    </button>
                                </div>
                            ) : qrData?.qr_image_url ? (
                                <img
                                    src={qrData.qr_image_url}
                                    alt="UPI QR Code"
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                            ) : qrData?.qr_code_base64 ? (
                                <img
                                    src={`data:image/png;base64,${qrData.qr_code_base64}`}
                                    alt="UPI QR Code"
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                            ) : qrData?.qr_payload ? (
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrData.qr_payload)}`}
                                    alt="UPI QR Code"
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    onError={() => setQrError('Unable to load QR image. Please click Retry QR.')}
                                />
                            ) : (
                                <BsQrCode size={120} color="#cbd5e1" />
                            )}
                        </div>

                        <div style={{ width: '100%', background: '#f8fafc', padding: '12px 16px', borderRadius: 12, marginBottom: 16 }}>
                            <span style={{ fontSize: 12, color: '#64748b', display: 'block' }}>Amount to Pay</span>
                            <span style={{ fontSize: 26, fontWeight: 900, color: '#059669' }}>
                                ₹{(qrData?.amount != null ? Number(qrData.amount) : activePayableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span style={{ fontSize: 11, color: '#475569', display: 'block', marginTop: 4 }}>
                                Payee: <strong>{qrData?.upi_id || 'Store Merchant'}</strong>
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowQrModal(false)}
                            style={{
                                width: '100%', background: '#4f46e5', color: '#fff',
                                border: 'none', borderRadius: 10, padding: '10px 16px',
                                fontSize: 13, fontWeight: 700, cursor: 'pointer'
                            }}
                        >
                            Done / Return to Billing
                        </button>
                    </div>
                </div>
            )}

            {/* ── Held Bills (Parked Sales) Modal ── */}
            {showHeldModal && (
                <div className="ec-modal-overlay" onClick={() => setShowHeldModal(false)}>
                    <div
                        className="pos-receipt-modal pos-invoice-preview-modal"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: 540, width: '100%', padding: 24, borderRadius: 16, overflowY: 'auto' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsClockHistory size={20} color="#b45309" />
                                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1e293b' }}>
                                    Held / Parked Bills ({heldCarts.length})
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowHeldModal(false)}
                                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {heldModalError && (
                            <div style={{
                                padding: '8px 12px',
                                marginBottom: 12,
                                borderRadius: 8,
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                color: '#991b1b',
                                fontSize: 12,
                                fontWeight: 600,
                            }}>
                                {heldModalError}
                            </div>
                        )}

                        {heldLoading ? (
                            <div style={{ padding: '30px 0', textAlign: 'center', color: '#64748b' }}>
                                Loading held bills…
                            </div>
                        ) : heldCarts.length === 0 ? (
                            <div style={{ padding: '40px 0', textAlign: 'center', color: '#94a3b8' }}>
                                <BsClockHistory size={36} color="#cbd5e1" style={{ display: 'block', margin: '0 auto 12px' }} />
                                <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>No bills currently on hold</p>
                                <p style={{ margin: '4px 0 0', fontSize: 12 }}>Click "Hold Bill" in the cart to park a sale temporarily.</p>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 400, overflowY: 'auto' }}>
                                {heldCarts.map((h, idx) => {
                                    const holdId = h.id ?? h.hold_id ?? idx + 1;
                                    const isExpanded = selectedHeldCart && String(selectedHeldCart.id) === String(holdId);
                                    const isDetailLoading = String(heldDetailLoadingId) === String(holdId);
                                    const detailItems = isExpanded ? (selectedHeldCart?.items || h.items || []) : [];

                                    return (
                                        <div
                                            key={holdId}
                                            style={{
                                                border: `1.5px solid ${isExpanded ? '#a5b4fc' : '#e2e8f0'}`,
                                                borderRadius: 12,
                                                padding: 14,
                                                background: isExpanded ? '#f5f7ff' : '#f8fafc'
                                            }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                                <div>
                                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                                        {h.customer_name || 'Walk-in Customer'}
                                                        {h.customer_phone && <span style={{ fontSize: 11, color: '#64748b', marginLeft: 6 }}>({h.customer_phone})</span>}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                                        Hold {holdId} • {h.items?.length || h.item_count || 1} items
                                                        {h.total_amount != null && (
                                                            <strong style={{ color: '#059669', marginLeft: 6 }}>
                                                                ₹{Number(h.total_amount).toFixed(2)}
                                                            </strong>
                                                        )}
                                                    </div>
                                                    {h.notes && (
                                                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
                                                            {h.notes}
                                                        </div>
                                                    )}
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleViewHeldBill(holdId)}
                                                        disabled={isDetailLoading}
                                                        style={{
                                                            background: '#fff',
                                                            color: '#4338ca',
                                                            border: '1px solid #c7d2fe',
                                                            borderRadius: 8,
                                                            padding: '7px 10px',
                                                            fontSize: 12,
                                                            fontWeight: 700,
                                                            cursor: isDetailLoading ? 'wait' : 'pointer',
                                                        }}
                                                        title="Fetch held cart details (GET /api/v1/billing/cart/held/{hold_id})"
                                                    >
                                                        {isDetailLoading ? 'Loading…' : (isExpanded ? 'Hide' : 'Details')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRecallBill(holdId)}
                                                        style={{
                                                            background: '#4f46e5', color: '#fff', border: 'none',
                                                            borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700,
                                                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                                                        }}
                                                        title="Recall held cart to active billing"
                                                    >
                                                        <BsPlayCircleFill size={13} />
                                                        Recall
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCancelHeldBill(holdId)}
                                                        style={{
                                                            background: '#fff', color: '#ef4444', border: '1px solid #fecaca',
                                                            borderRadius: 8, padding: '7px 10px', fontSize: 12, fontWeight: 700,
                                                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4
                                                        }}
                                                        title="Cancel / Discard this held cart (DELETE /api/v1/billing/cart/held/{hold_id})"
                                                    >
                                                        <BsTrash size={13} />
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>

                                            {isExpanded && (
                                                <div style={{
                                                    marginTop: 10,
                                                    paddingTop: 10,
                                                    borderTop: '1px dashed #cbd5e1',
                                                    fontSize: 11.5,
                                                }}>
                                                    {detailItems.length === 0 ? (
                                                        <div style={{ color: '#64748b' }}>No line items returned for Hold {holdId}.</div>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                                            {detailItems.map((it, itemIdx) => (
                                                                <div key={it.id || it.product_id || itemIdx} style={{ display: 'flex', justifyContent: 'space-between', color: '#334155' }}>
                                                                    <span>
                                                                        <strong>{it.product_name || it.name || 'Unknown Product'}</strong> × {it.quantity ?? it.qty ?? 1}
                                                                    </span>
                                                                    <span style={{ fontWeight: 700 }}>
                                                                        ₹{Number((it.line_total ?? it.total) ?? (Number(it.unit_price || 0) * Number(it.quantity || 1))).toFixed(2)}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Billing;
