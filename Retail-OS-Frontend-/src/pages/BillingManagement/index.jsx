import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    BsFileEarmarkText, BsDownload, BsSearch, BsFilter,
    BsCheckCircleFill, BsHourglassSplit, BsXCircleFill,
    BsPrinter, BsCurrencyRupee, BsReceiptCutoff, BsCartCheck,
    BsBoxArrowUpRight, BsX, BsExclamationTriangleFill, BsListUl,
    BsPlusCircle, BsEyeFill, BsLightningChargeFill, BsArrowRepeat,
    BsFileEarmarkPdf, BsCreditCard, BsTrash, BsSliders, BsInfoCircle,
    BsCalendar3, BsShop, BsPerson, BsCashStack, BsCheck2Circle,
    BsArrowReturnLeft, BsWhatsapp, BsThreeDotsVertical,
    BsChevronLeft, BsChevronRight, BsQrCode
} from 'react-icons/bs';

import { createPayment, getQrPayload, getPayments } from '../../services/paymentService';
import { quickCreateCustomer, previewBilling } from '../../services/billingService';
import { getOrders } from '../../services/orderService';
import productService from '../../services/product';

import {
    getCart,
    createInvoice,
    searchInvoices,
    getInvoiceById,
    getInvoiceByOrderId,
    getInvoicePdf,
    downloadInvoicePdf,
    previewInvoicePdf,
    getInvoiceThermal,
    getInvoiceThermalReceipt,
    reprintInvoice,
    generateInvoiceAsync,
    voidInvoice,
    getInvoiceByNumber,
    getInvoicePdfStatus,
    sendInvoiceWhatsApp,
    getStores,
    getCustomers,
} from '../../services/invoiceService';
import { exportReport, getSalesReport } from '../../services/reportService';
import {
    BillingPageShell,
    BillingPageHeader,
    BillingKpiGrid,
    BillingKpiCard,
    BillingPagination,
    BillingActionMenu,
} from '../../components/BillingGst/BillingGstCommon';
import {
    formatCompactCurrency,
    formatExactCurrency,
    COMPACT_AMOUNT_CELL_STYLE,
} from '../../utils/currencyFormat';
import { filterCustomersByStore, fetchStoreOrdersAndInvoices } from '../../components/customers/customerHelpers';
import { useStore } from '../../context/StoreContext';
import { fetchStoreScopedProducts } from '../../utils/storeScopedProducts';
import storeService from '../../services/storeService';

/* ── Status badges configuration ── */
const statusConfig = {
    paid: { color: '#10b981', bg: '#ecfdf5', label: 'Paid', icon: <BsCheckCircleFill size={11} /> },
    unpaid: { color: '#ef4444', bg: '#fef2f2', label: 'Unpaid', icon: <BsXCircleFill size={11} /> },
    partial: { color: '#8b5cf6', bg: '#f5f3ff', label: 'Partial', icon: <BsHourglassSplit size={11} /> },
    pending: { color: '#f59e0b', bg: '#fffbeb', label: 'Pending', icon: <BsHourglassSplit size={11} /> },
    cancelled: { color: '#ef4444', bg: '#fef2f2', label: 'Cancelled', icon: <BsXCircleFill size={11} /> },
    void: { color: '#ef4444', bg: '#fef2f2', label: 'Void', icon: <BsXCircleFill size={11} /> },
    completed: { color: '#10b981', bg: '#ecfdf5', label: 'Completed', icon: <BsCheckCircleFill size={11} /> },
    returned: { color: '#ef4444', bg: '#fef2f2', label: 'Returned', icon: <BsXCircleFill size={11} /> },
    refunded: { color: '#dc2626', bg: '#fef2f2', label: 'Refunded', icon: <BsXCircleFill size={11} /> },
    failed: { color: '#6b7280', bg: '#f3f4f6', label: 'Failed', icon: <BsXCircleFill size={11} /> },
    issued: { color: '#3b82f6', bg: '#eff6ff', label: 'Issued', icon: <BsCheckCircleFill size={11} /> },
    draft: { color: '#64748b', bg: '#f1f5f9', label: 'Draft', icon: <BsHourglassSplit size={11} /> },
};

const getStatusBadge = (st) => {
    const key = (st || 'issued').toLowerCase();
    const config = statusConfig[key] || {
        color: '#6366f1',
        bg: '#eef2ff',
        label: st || 'Issued',
        icon: <BsCheckCircleFill size={11} />,
    };
    return (
        <span
            className="dash-badge"
            style={{
                background: config.bg,
                color: config.color,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontWeight: 600,
                fontSize: 11,
                padding: '3px 8px',
                borderRadius: 6,
            }}
        >
            {config.icon}
            {config.label}
        </span>
    );
};

const fmt = (n) => formatExactCurrency(n);

const formatDateOnly = (dateStr) => {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    } catch (_) {
        return String(dateStr);
    }
};

const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch (_) {
        return String(dateStr);
    }
};

/**
 * Portal-based listbox that escapes the modal's scroll/overflow clipping.
 * Rendered into document.body with fixed positioning anchored to a trigger element.
 */
const PortalListbox = ({ anchorRef, anchorKey, open, children, maxHeight = 260, minWidth = 240, maxWidth = 340, width = null, zIndex = 2100 }) => {
    const [coords, setCoords] = useState(null);

    useLayoutEffect(() => {
        if (!open) {
            setCoords(null);
            return;
        }
        const update = () => {
            const anchor = anchorRef?.current?.[anchorKey];
            if (!anchor) return;
            const r = anchor.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const w = width || Math.min(maxWidth, Math.max(minWidth, r.width));
            let left = r.left;
            if (left + w > vw - 8) left = Math.max(8, vw - w - 8);
            const spaceBelow = vh - r.bottom - 8;
            const spaceAbove = r.top - 8;
            const flip = spaceBelow < Math.min(maxHeight, 220) && spaceAbove > spaceBelow;
            setCoords({
                left,
                top: flip ? null : r.bottom + 4,
                bottom: flip ? vh - r.top + 4 : null,
                width: w,
                maxHeight,
            });
        };
        update();
        window.addEventListener('scroll', update, true);
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('scroll', update, true);
            window.removeEventListener('resize', update);
        };
    }, [open, anchorRef, anchorKey, maxHeight, minWidth, maxWidth, width]);

    if (!open || !coords) return null;

    return createPortal(
        <div
            role="listbox"
            className="custom-scrollbar modal-custom-dropdown-wrap"
            style={{
                position: 'fixed',
                left: coords.left,
                top: coords.top ?? undefined,
                bottom: coords.bottom ?? undefined,
                width: coords.width,
                maxHeight: coords.maxHeight,
                overflowY: 'auto',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.16)',
                padding: 4,
                zIndex,
            }}
        >
            {children}
        </div>,
        document.body
    );
};

const BillingManagement = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { selectedStoreId: globalStoreId } = useStore();
    // ── Search & Filter State ──────────────────────────────────────────────
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const searchInputRef = useRef(null);
    const [searchFilters, setSearchFilters] = useState(() => ({
        invoice_number: '',
        customer_name: '',
        mobile: '',
        gstin: '',
        payment_status: searchParams.get('payment_status') || 'All',
        store_id: globalStoreId || '',
        date_from: searchParams.get('date_from') || '',
        date_to: searchParams.get('date_to') || '',
    }));
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const perPage = pageSize;

    // ── Notifications / Toast banner ──────────────────────────────────────
    const [alertMsg, setAlertMsg] = useState(null);
    const showAlert = (text, type = 'success') => {
        setAlertMsg({ text, type });
        setTimeout(() => setAlertMsg(null), 5000);
    };

    // ── Invoices Data ──────────────────────────────────────────────────────
    const [invoices, setInvoices] = useState([]);
    const [serverInvoiceCounts, setServerInvoiceCounts] = useState(null);
    const [kpiInvoices, setKpiInvoices] = useState([]);
    const [kpiServerCounts, setKpiServerCounts] = useState(null);
    const [paymentsByOrder, setPaymentsByOrder] = useState({});
    const [ordersById, setOrdersById] = useState({});
    const [loadingInvoices, setLoadingInvoices] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    // ── Table Row Action Dropdown State ───────────
    const [openActionMenuId, setOpenActionMenuId] = useState(null);
    const [actionMenuAnchor, setActionMenuAnchor] = useState(null);
    const closeActionMenu = useCallback(() => {
        setOpenActionMenuId(null);
        setActionMenuAnchor(null);
    }, []);
    const [activeModalDropdown, setActiveModalDropdown] = useState(null);
    const [productSearchTerm, setProductSearchTerm] = useState('');
    const productBtnRefs = useRef({});
    const variantBtnRefs = useRef({});

    // Close modal dropdown menus on outside click or escape (row menu handles its own portal events)
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (!e.target.closest('.modal-custom-dropdown-wrap')) {
                setActiveModalDropdown(null);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setActiveModalDropdown(null);
            }
        };
        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    // ── Metadata for Dropdowns ─────────────────────────────────────────────
    const [availableStores, setAvailableStores] = useState([]);
    const [availableCustomers, setAvailableCustomers] = useState([]);
    const [availableProducts, setAvailableProducts] = useState([]);
    const [selectedStoreDetails, setSelectedStoreDetails] = useState(null);

    // Keep only products that are active, have a store inventory record AND positive available stock.
    // Stock is always read from real inventory data (never hardcoded).
    const filterInStockProducts = useCallback((list) => {
        if (!Array.isArray(list)) return [];
        return list.filter((p) => {
            if (!p) return false;
            if (p.is_active === false || p.active === false) return false;
            const available = Number(p.available_stock ?? p.stock ?? 0);
            return Number.isFinite(available) && available > 0;
        });
    }, []);

    const storeNameMap = useMemo(() => {
        const map = {};
        availableStores.forEach(st => {
            if (st?.id != null) {
                map[String(st.id)] = st.name || st.store_name || st.title || '';
            }
        });
        const detailId = selectedStoreDetails?.id ?? selectedStoreDetails?.store_id;
        const detailName = selectedStoreDetails?.name || selectedStoreDetails?.store_name;
        if (detailId != null && detailName && !map[String(detailId)]) {
            map[String(detailId)] = detailName;
        }
        return map;
    }, [availableStores, selectedStoreDetails]);

    // Fetch the selected store's details via GET /api/v1/stores/{store_id} whenever it changes
    useEffect(() => {
        const storeId = Number(globalStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setSelectedStoreDetails(null);
            return;
        }
        let cancelled = false;
        storeService.getStore(storeId)
            .then((res) => {
                if (cancelled) return;
                const detail = res?.data ?? res ?? null;
                setSelectedStoreDetails(detail && (detail.id != null || detail.store_id != null) ? detail : null);
            })
            .catch(() => {
                if (!cancelled) setSelectedStoreDetails(null);
            });
        return () => { cancelled = true; };
    }, [globalStoreId]);

    const getStoreLabel = useCallback((storeId, fallbackInv) => {
        if (fallbackInv?.store_name) return fallbackInv.store_name;
        if (fallbackInv?.store?.name) return fallbackInv.store.name;
        if (storeId != null && storeNameMap[String(storeId)]) return storeNameMap[String(storeId)];
        const orderStoreId = fallbackInv?.order_id != null ? ordersById[String(fallbackInv.order_id)]?.store_id : null;
        if (orderStoreId != null && storeNameMap[String(orderStoreId)]) return storeNameMap[String(orderStoreId)];
        const resolvedId = storeId ?? orderStoreId;
        return resolvedId != null ? `Store ${resolvedId}` : '—';
    }, [storeNameMap, ordersById]);

    // ── Create Invoice Modal State (Strictly matching POST /api/v1/invoices) ──
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [createLoading, setCreateLoading] = useState(false);
    const [createError, setCreateError] = useState('');
    const [createMissing, setCreateMissing] = useState({});
    const [customerSearchTerm, setCustomerSearchTerm] = useState('');
    const [showQuickAddCustomer, setShowQuickAddCustomer] = useState(false);
    const [quickCustForm, setQuickCustForm] = useState({ name: '', phone: '', address: 'Store Walk-in' });
    const [quickCustLoading, setQuickCustLoading] = useState(false);
    const [quickCustError, setQuickCustError] = useState('');
    const [quickCustMissing, setQuickCustMissing] = useState({});
    const variantsCacheRef = useRef({});
    const variantsInFlightRef = useRef({});
    const [variantsByProduct, setVariantsByProduct] = useState({});
    const [loadingVariantsMap, setLoadingVariantsMap] = useState({});

    const fetchVariantsForProduct = useCallback(async (productId, { force = false } = {}) => {
        const pid = Number(productId);
        if (!pid || pid <= 0) return [];
        if (!force && Array.isArray(variantsCacheRef.current[pid])) {
            return variantsCacheRef.current[pid];
        }
        // Merge concurrent identical requests (e.g. modal-open handler + effect
        // both firing with force:true produced duplicate GETs)
        if (variantsInFlightRef.current[pid]) {
            return variantsInFlightRef.current[pid];
        }
        const promise = (async () => {
            setLoadingVariantsMap(prev => ({ ...prev, [pid]: true }));
            try {
                const res = await productService.getProductVariants(pid);
                const raw = res?.data ?? res;
                const list = Array.isArray(raw) ? raw : (raw?.items || raw?.variants || raw?.data || []);
                const activeList = list.filter(v => v && v.is_active !== false);
                variantsCacheRef.current[pid] = activeList;
                setVariantsByProduct(prev => ({ ...prev, [pid]: activeList }));
                return activeList;
            } catch (err) {
                console.warn(`[BillingManagement] Failed to fetch variants for product #${pid}:`, err);
                if (!variantsCacheRef.current[pid]) {
                    variantsCacheRef.current[pid] = [];
                    setVariantsByProduct(prev => ({ ...prev, [pid]: [] }));
                }
                return [];
            } finally {
                setLoadingVariantsMap(prev => ({ ...prev, [pid]: false }));
                delete variantsInFlightRef.current[pid];
            }
        })();
        variantsInFlightRef.current[pid] = promise;
        return promise;
    }, []);

    const resolveVariantPrice = (variant, product) => {
        const candidates = [
            variant?.effective_selling_price,
            variant?.selling_price,
            variant?.price,
            variant?.mrp,
            product?.selling_price,
            product?.price,
            product?.mrp,
        ];
        for (const c of candidates) {
            if (c !== null && c !== undefined && c !== '' && Number(c) > 0) {
                return Number(c);
            }
        }
        return 0;
    };
    const [newInvoiceData, setNewInvoiceData] = useState({
        store_id: Number(globalStoreId) || '',
        customer_id: null,
        same_state: true,
        items: [
            { product_id: '', variant_id: null, quantity: 1, unit_price: 0, discount: 0 },
        ],
        payments: [
            { payment_mode: 'cash', amount: 0, transaction_reference: '' },
        ],
    });

    // Bind invoice list/create flows to the global selected store
    useEffect(() => {
        const sid = globalStoreId ? String(globalStoreId) : '';
        setSearchFilters((prev) => (String(prev.store_id) === sid ? prev : { ...prev, store_id: sid }));
        setAvailableProducts([]);
        setNewInvoiceData((prev) => ({
            ...prev,
            store_id: sid ? Number(sid) : prev.store_id,
        }));
    }, [globalStoreId]);

    // Auto-clear required-field errors on Create Invoice once fields are filled
    useEffect(() => {
        if (createError !== 'Please fill the required fields') return;
        const itemsOk = newInvoiceData.items.length > 0
            && newInvoiceData.items.every(it => Number(it.product_id) > 0 && Number(it.quantity) >= 1);
        const paymentsOk = newInvoiceData.payments.length > 0
            && (newInvoiceData.payments.length === 1 || newInvoiceData.payments.every(p => Number(p.amount) > 0));
        const storeOk = Number(newInvoiceData.store_id) > 0 || Number(globalStoreId) > 0;
        if (itemsOk && paymentsOk && storeOk) {
            setCreateMissing({});
            setCreateError('');
        }
    }, [newInvoiceData, createError, globalStoreId]);

    // ── Payment API Integration Modals (/api/v1/payments & /qr/{order_id}) ──
    const [showPayModal, setShowPayModal] = useState(false);
    const [payInvoice, setPayInvoice] = useState(null);
    const [payMethod, setPayMethod] = useState('cash');
    const [payAmount, setPayAmount] = useState('');
    const [payTxnId, setPayTxnId] = useState('');
    const [payLoading, setPayLoading] = useState(false);
    const [payError, setPayError] = useState('');
    const [payMissing, setPayMissing] = useState({});

    const [showQrModal, setShowQrModal] = useState(false);
    const [qrInvoice, setQrInvoice] = useState(null);
    const [qrData, setQrData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);
    const [qrError, setQrError] = useState('');

    useEffect(() => {
        let isMounted = true;
        const loadMetadata = async () => {
            try {
                const storeId = Number(globalStoreId) || null;
                const [stores, customers, productsResult, storeRefs] = await Promise.allSettled([
                    getStores(),
                    getCustomers(),
                    storeId ? fetchStoreScopedProducts(storeId) : Promise.resolve({ products: [] }),
                    storeId ? fetchStoreOrdersAndInvoices(storeId, { getOrdersFn: getOrders, searchInvoicesFn: searchInvoices }) : Promise.resolve({ storeOrders: [], storeInvoices: [] }),
                ]);
                if (isMounted) {
                    if (stores.status === 'fulfilled' && Array.isArray(stores.value) && stores.value.length > 0) {
                        setAvailableStores(stores.value);
                    }
                    if (customers.status === 'fulfilled' && Array.isArray(customers.value)) {
                        if (storeId) {
                            const refs = storeRefs.status === 'fulfilled' ? storeRefs.value : { storeOrders: [], storeInvoices: [] };
                            const { customers: storeScopedCust } = filterCustomersByStore(customers.value, storeId, refs);
                            setAvailableCustomers(storeScopedCust);
                        } else {
                            setAvailableCustomers([]);
                        }
                    }
                    if (productsResult.status === 'fulfilled') {
                        setAvailableProducts(filterInStockProducts(productsResult.value?.products || []));
                    }
                }
            } catch (_) {}
        };
        loadMetadata();
        return () => { isMounted = false; };
    }, [globalStoreId, filterInStockProducts]);

    // Refresh latest store-scoped products & variants whenever Create Invoice opens
    useEffect(() => {
        if (!showCreateModal) return;
        let cancelled = false;
        variantsCacheRef.current = {};

        const storeId = Number(newInvoiceData.store_id) || Number(globalStoreId) || null;
        if (storeId) {
            fetchStoreScopedProducts(storeId).then((result) => {
                if (!cancelled && Array.isArray(result?.products)) {
                    setAvailableProducts(filterInStockProducts(result.products));
                }
            }).catch(() => {});
        } else if (!cancelled) {
            setAvailableProducts([]);
        }

        getCustomers().then((custs) => {
            if (!cancelled && Array.isArray(custs)) {
                setAvailableCustomers(custs);
            }
        }).catch(() => {});

        const pids = [...new Set(newInvoiceData.items.map(it => Number(it.product_id)).filter(id => id > 0))];
        pids.forEach(pid => {
            fetchVariantsForProduct(pid, { force: true });
        });

        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showCreateModal, fetchVariantsForProduct, globalStoreId, newInvoiceData.store_id, filterInStockProducts]);

    // Sync create form store_id to global selected store (never invent store 1)
    useEffect(() => {
        if (availableStores.length > 0) {
            const preferredStoreId = Number(globalStoreId) || availableStores[0].id;
            setNewInvoiceData(prev => ({
                ...prev,
                store_id: Number(globalStoreId) || prev.store_id || preferredStoreId,
            }));
        }
    }, [availableStores, globalStoreId]);

    // Sync loaded products into line items default
    useEffect(() => {
        if (availableProducts.length > 0) {
            const firstProd = availableProducts[0];
            const price = Number(firstProd.price || firstProd.selling_price || 0);
            const rate = Number(firstProd.gst_rate ?? firstProd.tax_rate ?? 0);
            const orderTotal = Math.round((price + (price * rate) / 100) * 100) / 100;
            setNewInvoiceData(prev => {
                const currentPid = prev.items[0]?.product_id;
                const matchedProd = availableProducts.find(p => Number(p.id) === Number(currentPid));
                // If current product_id is not in this store's eligible products, reset to first eligible product
                if (!matchedProd) {
                    return {
                        ...prev,
                        items: [
                            {
                                product_id: firstProd.id,
                                variant_id: null,
                                quantity: 1,
                                unit_price: price,
                                discount: 0,
                            }
                        ],
                        payments: [
                            {
                                payment_mode: 'cash',
                                amount: orderTotal,
                                transaction_reference: '',
                                amount_tendered: Math.ceil(orderTotal),
                                change_due: Math.max(0, Math.round((Math.ceil(orderTotal) - orderTotal) * 100) / 100),
                            }
                        ]
                    };
                }
                return prev;
            });
        }
    }, [availableProducts]);

    // ── Debounce search input to prevent unnecessary API requests ──────────
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchTerm.trim());
        }, 450);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    // ── Fetch Invoices List from Backend API (+ Payments & Orders enrichment) ─
    const invoicesFetchInFlightRef = useRef(null);
    const fetchInvoicesList = useCallback(async () => {
        setLoadingInvoices(true);
        setFetchError(null);
        let fetchKey = null;
        let skippedAsDuplicate = false;
        try {
            const queryParams = {};
            const activeStoreId = Number(searchFilters.store_id) || Number(globalStoreId) || null;
            if (activeStoreId) queryParams.store_id = activeStoreId;
            if (searchFilters.date_from) queryParams.date_from = `${searchFilters.date_from}T00:00:00`;
            if (searchFilters.date_to) queryParams.date_to = `${searchFilters.date_to}T23:59:59`;
            if (searchFilters.gstin) queryParams.gstin = searchFilters.gstin;

            // Handle combined search input
            if (debouncedSearch) {
                if (/^inv|^skt/i.test(debouncedSearch) || debouncedSearch.startsWith('#')) {
                    queryParams.invoice_number = debouncedSearch.replace('#', '');
                } else if (/^\d{10}$/.test(debouncedSearch)) {
                    queryParams.mobile = debouncedSearch;
                } else if (debouncedSearch.length >= 2) {
                    queryParams.customer_name = debouncedSearch;
                } else if (debouncedSearch.length === 1) {
                    queryParams.invoice_number = debouncedSearch;
                }
            }

            const storeScopeParams = activeStoreId ? { store_id: activeStoreId } : {};
            const hasExtraFilters = Boolean(
                searchFilters.date_from || searchFilters.date_to || searchFilters.gstin || debouncedSearch
            );

            // Backend caps page_size (100); a single page_size=500 request is
            // rejected with 422. Page through in valid chunks instead.
            const fetchAllPaged = async (fetcher, params) => {
                const pageSize = 100;
                const all = [];
                let page = 1;
                while (page <= 20) {
                    const res = await fetcher({ ...params, page, page_size: pageSize });
                    const items = Array.isArray(res) ? res : (res?.items || res?.data || []);
                    all.push(...items);
                    const total = Number(res?.total ?? res?.total_items ?? res?.count ?? NaN);
                    if (items.length === 0) break;
                    if (Number.isFinite(total) ? all.length >= total : items.length < pageSize) break;
                    page += 1;
                }
                return all;
            };

            // Skip an identical fetch that is already in flight (e.g. effect
            // re-runs on mount); sequential refreshes after completion still run.
            fetchKey = JSON.stringify({ queryParams, storeScopeParams, hasExtraFilters });
            if (invoicesFetchInFlightRef.current === fetchKey) {
                skippedAsDuplicate = true;
                return;
            }
            invoicesFetchInFlightRef.current = fetchKey;

            const [apiResResult, paymentsResult, ordersResult, kpiBaselineResult] = await Promise.allSettled([
                searchInvoices(queryParams),
                fetchAllPaged(getPayments, storeScopeParams),
                fetchAllPaged(getOrders, activeStoreId ? { store_id: activeStoreId } : {}),
                hasExtraFilters ? searchInvoices(storeScopeParams) : Promise.resolve(null),
            ]);

            if (apiResResult.status === 'rejected') {
                throw apiResResult.reason;
            }

            const apiRes = apiResResult.value;
            const rawList = Array.isArray(apiRes) ? apiRes : (apiRes?.items || apiRes?.data || []);

            // Index real backend orders by id first so invoices can also resolve order store_id strictly
            const nextOrderMap = {};
            if (ordersResult.status === 'fulfilled' && ordersResult.value) {
                const orderItems = Array.isArray(ordersResult.value)
                    ? ordersResult.value
                    : (ordersResult.value?.items || ordersResult.value?.data || []);
                orderItems.forEach((ord) => {
                    if (ord?.id != null) {
                        nextOrderMap[String(ord.id)] = ord;
                    }
                });
            }
            setOrdersById(nextOrderMap);

            // Strict store-wise filter on invoices
            const filterInvByStore = (arr) => {
                if (!activeStoreId) return [];
                return arr.filter((inv) => {
                    const ord = inv?.order_id != null ? nextOrderMap[String(inv.order_id)] : null;
                    const sid = inv?.store_id ?? inv?.storeId ?? ord?.store_id;
                    return sid != null && Number(sid) === Number(activeStoreId);
                });
            };
            const list = filterInvByStore(rawList);
            const listPruned = list.length !== rawList.length;

            // Index real backend payments by order_id (only payments belonging to active store orders)
            const nextPayMap = {};
            if (paymentsResult.status === 'fulfilled' && paymentsResult.value) {
                const payItems = Array.isArray(paymentsResult.value)
                    ? paymentsResult.value
                    : (paymentsResult.value?.items || paymentsResult.value?.data || []);
                payItems.forEach((p) => {
                    if (p?.order_id == null) return;
                    const psid = p?.store_id ?? p?.storeId;
                    if (activeStoreId && psid != null && Number(psid) !== Number(activeStoreId)) return;
                    const key = String(p.order_id);
                    if (!nextPayMap[key]) nextPayMap[key] = [];
                    nextPayMap[key].push(p);
                });
            }
            setPaymentsByOrder(nextPayMap);

            setInvoices(list);
            setServerInvoiceCounts(listPruned ? null : (apiRes?.counts || null));

            if (!hasExtraFilters) {
                setKpiInvoices(list);
                setKpiServerCounts(listPruned ? null : (apiRes?.counts || null));
            } else if (kpiBaselineResult.status === 'fulfilled' && kpiBaselineResult.value) {
                const kpiRes = kpiBaselineResult.value;
                const rawKpiList = Array.isArray(kpiRes) ? kpiRes : (kpiRes?.items || kpiRes?.data || []);
                const kpiList = filterInvByStore(rawKpiList);
                setKpiInvoices(kpiList);
                setKpiServerCounts(kpiList.length !== rawKpiList.length ? null : (kpiRes?.counts || null));
            }
        } catch (err) {
            console.warn('[Invoices] API error:', err.message);
            setFetchError(err.message || 'Could not load invoices from server.');
            setInvoices([]);
            setServerInvoiceCounts(null);
        } finally {
            if (!skippedAsDuplicate) {
                if (fetchKey && invoicesFetchInFlightRef.current === fetchKey) {
                    invoicesFetchInFlightRef.current = null;
                }
                setLoadingInvoices(false);
            }
        }
    }, [searchFilters.store_id, searchFilters.date_from, searchFilters.date_to, searchFilters.gstin, debouncedSearch, globalStoreId]);

    useEffect(() => {
        fetchInvoicesList();
    }, [fetchInvoicesList]);

    // ── Active POS Cart State ──────────────────────────────────────────────
    const [liveCart, setLiveCart] = useState(null);
    const [cartLoading, setCartLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        const loadCart = async () => {
            setCartLoading(true);
            try {
                const storeId = Number(globalStoreId) || undefined;
                const data = await getCart(storeId);
                if (isMounted) setLiveCart(data);
            } catch (err) {
                console.warn('[Invoices] getCart notice:', err.message);
                if (isMounted) setLiveCart(null);
            } finally {
                if (isMounted) setCartLoading(false);
            }
        };
        loadCart();
        return () => { isMounted = false; };
    }, [globalStoreId]);

    // ── Direct Invoice or Order ID Lookup ──────────────────────────────────
    const [lookupLoading, setLookupLoading] = useState(false);
    const [lookupError, setLookupError] = useState('');

    const handleLookup = async (overrideQuery) => {
        const query = (overrideQuery || searchTerm || '').trim();
        if (!query) {
            setLookupError('Please enter an Invoice Number, Order ID, or Invoice Number.');
            return;
        }
        setLookupLoading(true);
        setLookupError('');
        try {
            let found = null;
            if (/^\d+$/.test(query)) {
                try {
                    found = await getInvoiceById(query);
                } catch (_) {}
            }
            if (!found) {
                try {
                    found = await getInvoiceByOrderId(query);
                } catch (_) {}
            }
            if (!found) {
                try {
                    found = await getInvoiceByNumber(query);
                } catch (_) {}
            }
            if (!found) {
                found = invoices.find(
                    (inv) => String(inv.id) === query ||
                             String(inv.order_id) === query ||
                             String(inv.invoice_number).toLowerCase() === query.toLowerCase() ||
                             String(inv.invoice_number).toLowerCase().includes(query.toLowerCase())
                );
            }

            if (found) {
                setSelectedInvoice(found);
                setShowDetailModal(true);
            } else {
                setLookupError(`No invoice found matching "${query}". Verify the invoice number or order ID.`);
            }
        } catch (err) {
            setLookupError(err.message || 'Error looking up invoice.');
        } finally {
            setLookupLoading(false);
        }
    };

    // ── Table Invoice Selection State (for Top Download Invoice action) ───
    const [selectedTableInvoiceId, setSelectedTableInvoiceId] = useState(null);
    const selectedTableInvoice = useMemo(() => {
        if (!selectedTableInvoiceId) return null;
        return invoices.find((inv) => String(inv.id) === String(selectedTableInvoiceId));
    }, [invoices, selectedTableInvoiceId]);

    // ── Dedicated PDF Preview & Print Modal State (Requirement 2) ───────────
    const [showPdfPreviewModal, setShowPdfPreviewModal] = useState(false);
    const [pdfPreviewInvoice, setPdfPreviewInvoice] = useState(null);
    const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
    const [pdfPreviewLoading, setPdfPreviewLoading] = useState(false);
    const [pdfDocType, setPdfDocType] = useState('invoice'); // 'invoice' | 'bill'
    const [pdfStatusPolling, setPdfStatusPolling] = useState(false);
    const [pdfStatusMessage, setPdfStatusMessage] = useState('');
    const previewIframeRef = useRef(null);

    // ── Download Invoice Modal State (Requirement 3) ────────────────────────
    const [showDownloadModal, setShowDownloadModal] = useState(false);
    const [downloadSearchNumber, setDownloadSearchNumber] = useState('');
    const [downloadLookupLoading, setDownloadLookupLoading] = useState(false);
    const [downloadLookupResult, setDownloadLookupResult] = useState(null);
    const [downloadLookupError, setDownloadLookupError] = useState('');
    const [downloadDocType, setDownloadDocType] = useState('invoice'); // 'invoice' | 'bill'

    // ── Thermal Receipt Slip & Reprint State (Requirement 7) ────────────────
    const [showThermalModal, setShowThermalModal] = useState(false);
    const [thermalInvoice, setThermalInvoice] = useState(null);
    const [thermalPrinterType, setThermalPrinterType] = useState('generic'); // 'generic' | 'epson' | 'tvs' (used for POST /reprint)
    const [thermalPaperWidth, setThermalPaperWidth] = useState('80mm'); // '80mm' | '58mm'
    const [thermalLoading, setThermalLoading] = useState(false);
    const [thermalPreviewUrl, setThermalPreviewUrl] = useState(null);
    const [isReprintMode, setIsReprintMode] = useState(false);
    const [reprintSubmitting, setReprintSubmitting] = useState(false);
    const previewUrlCacheRef = useRef({});
    const clearPreviewUrlCache = useCallback(() => {
        Object.values(previewUrlCacheRef.current || {}).forEach((cachedUrl) => {
            if (cachedUrl) {
                try { window.URL.revokeObjectURL(cachedUrl); } catch (_) {}
            }
        });
        previewUrlCacheRef.current = {};
    }, []);

    // ── Invoice Details Modal State ─────────────────────────────────────────
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [activeDetailTab, setActiveDetailTab] = useState('details'); // 'details' | 'pdf'

    const handleOpenDetail = async (inv) => {
        setSelectedInvoice(inv);
        setShowDetailModal(true);
        setActiveDetailTab('details');
        setPdfPreviewUrl(null);

        if (inv.id && !isNaN(Number(inv.id))) {
            try {
                const fresh = await getInvoiceById(inv.id);
                if (fresh) setSelectedInvoice(fresh);
            } catch (_) {}
        }
    };

    // ── Load PDF or Thermal Receipt PDF into Preview Modal ──────────────────
    const loadPdfWithStatusCheck = useCallback(async (invId, docType = 'invoice', invNum = null, paperWidthOverride = null) => {
        if (!invId) return;
        const resolvedPaperWidth = paperWidthOverride || thermalPaperWidth;
        const cacheKey = `${invId}:${docType}:${docType === 'thermal' ? resolvedPaperWidth : 'default'}`;
        if (previewUrlCacheRef.current[cacheKey]) {
            setPdfPreviewUrl(previewUrlCacheRef.current[cacheKey]);
            return;
        }
        setPdfPreviewLoading(true);
        setPdfStatusMessage('');
        try {
            if (docType === 'thermal') {
                const res = await getInvoiceThermal(invId, {
                    mode: 'pdf',
                    paper_width: resolvedPaperWidth,
                    is_reprint: false,
                });
                if (res?.url) {
                    previewUrlCacheRef.current[cacheKey] = res.url;
                    setPdfPreviewUrl(res.url);
                } else {
                    throw new Error('Thermal receipt PDF stream could not be loaded.');
                }
                return;
            }

            // First check PDF readiness if backend indicates async generation
            try {
                const statusRes = await getInvoicePdfStatus(invId);
                if (statusRes && (statusRes.status === 'pending' || statusRes.status === 'generating' || statusRes.status === 'queued')) {
                    setPdfStatusPolling(true);
                    setPdfStatusMessage(`PDF generation in progress (${statusRes.status}). Checking status…`);
                    
                    // Poll pdf-status endpoint up to 8 times every 2 seconds
                    let pollCount = 0;
                    let isReady = false;
                    while (pollCount < 8 && !isReady) {
                        await new Promise((resolve) => setTimeout(resolve, 2000));
                        pollCount++;
                        try {
                            const check = await getInvoicePdfStatus(invId);
                            if (check && (check.status === 'ready' || check.pdf_url)) {
                                isReady = true;
                                break;
                            }
                        } catch (_) {}
                    }
                    setPdfStatusPolling(false);
                }
            } catch (_) {
                // PDF status endpoint is optional or already ready
            }

            const res = await previewInvoicePdf(invId, { document_type: docType, invoiceNumber: invNum });
            if (res?.url) {
                previewUrlCacheRef.current[cacheKey] = res.url;
                setPdfPreviewUrl(res.url);
            } else {
                throw new Error('PDF stream could not be loaded.');
            }
        } catch (err) {
            showAlert(`Could not load PDF document: ${err.message}`, 'error');
        } finally {
            setPdfPreviewLoading(false);
            setPdfStatusPolling(false);
        }
    }, [thermalPaperWidth]);

    // ── Open Dedicated PDF Preview & Print Modal (Requirement 2) ───────────
    const openPdfPreviewModal = async (inv, docType = 'invoice') => {
        if (!inv) return;
        clearPreviewUrlCache();
        setPdfPreviewInvoice(inv);
        setPdfDocType(docType);
        setPdfPreviewUrl(null);
        setShowPdfPreviewModal(true);

        let latestInv = inv;
        if (inv.id) {
            try {
                const fresh = await getInvoiceById(inv.id);
                if (fresh) {
                    latestInv = fresh;
                    setPdfPreviewInvoice(fresh);
                }
            } catch (_) {}
        }

        await loadPdfWithStatusCheck(latestInv.id, docType, latestInv.invoice_number, thermalPaperWidth);
    };

    const closePdfPreviewModal = () => {
        setShowPdfPreviewModal(false);
        clearPreviewUrlCache();
        setPdfPreviewUrl(null);
    };

    // ── Reliable Browser PDF Print Workflow (Requirement 2) ─────────────────
    const handlePrintPdf = () => {
        if (previewIframeRef.current && previewIframeRef.current.contentWindow) {
            try {
                previewIframeRef.current.contentWindow.focus();
                previewIframeRef.current.contentWindow.print();
                return;
            } catch (_) {}
        }
        
        // Fallback: open clean printable blob window
        if (pdfPreviewUrl) {
            const printWin = window.open(pdfPreviewUrl, '_blank');
            if (printWin) {
                printWin.onload = () => {
                    try { printWin.print(); } catch (_) {}
                };
            } else {
                showAlert('Pop-up window blocked. Please allow pop-ups to print this invoice.', 'error');
            }
        } else {
            showAlert('PDF preview is still loading. Please wait…', 'info');
        }
    };

    // ── PDF Download Handler (Blob & Auth Handling) ─────────────────────────
    const [downloadingId, setDownloadingId] = useState(null);

    const handleDownload = async (invId, docType = 'invoice', invNumber = null, paperWidthOverride = null) => {
        if (!invId || downloadingId) return;
        setDownloadingId(invId);
        try {
            if (docType === 'thermal') {
                const resolvedWidth = paperWidthOverride || thermalPaperWidth;
                const cacheKey = `${invId}:thermal:${resolvedWidth}`;
                const cachedUrl = previewUrlCacheRef.current[cacheKey];
                let url = cachedUrl;
                if (!url) {
                    const res = await getInvoiceThermal(invId, {
                        mode: 'pdf',
                        paper_width: resolvedWidth,
                        is_reprint: false,
                    });
                    url = res?.url;
                }
                if (url) {
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Thermal_Bill_${resolvedWidth}_${invNumber || invId}.pdf`;
                    a.click();
                    if (!cachedUrl) {
                        setTimeout(() => window.URL.revokeObjectURL(url), 2000);
                    }
                }
                showAlert(`Downloaded Thermal Bill (${resolvedWidth}) PDF for ${invNumber || invId}!`, 'success');
            } else {
                await downloadInvoicePdf(invId, { document_type: docType, invoiceNumber: invNumber });
                showAlert(`Downloaded ${docType === 'bill' ? 'Retail Bill' : 'Tax Invoice'} PDF for ${invNumber || invId}!`, 'success');
            }
        } catch (err) {
            showAlert(err.message || 'Error downloading PDF.', 'error');
        } finally {
            setDownloadingId(null);
        }
    };

    // ── Top Action: Download Invoice Button (Requirement 3) ─────────────────
    const handleTopDownloadClick = () => {
        if (selectedTableInvoiceId) {
            const target = selectedTableInvoice || { id: selectedTableInvoiceId };
            handleDownload(target.id, 'invoice', target.invoice_number);
        } else {
            setShowDownloadModal(true);
            setDownloadLookupResult(null);
            setDownloadLookupError('');
        }
    };

    // ── Download Modal Lookup by Invoice Number (GET /invoices/by-number/{num}) ─
    const handleDownloadModalLookup = async () => {
        const query = downloadSearchNumber.trim();
        if (!query) {
            setDownloadLookupError('Please enter an invoice number to lookup.');
            return;
        }
        setDownloadLookupLoading(true);
        setDownloadLookupError('');
        setDownloadLookupResult(null);

        try {
            const found = await getInvoiceByNumber(query);
            if (found) {
                setDownloadLookupResult(found);
            } else {
                setDownloadLookupError(`No tax invoice found with number "${query}".`);
            }
        } catch (err) {
            // If direct by-number lookup fails, fallback to searchInvoices
            try {
                const searchRes = await searchInvoices({ invoice_number: query });
                const list = Array.isArray(searchRes) ? searchRes : (searchRes?.items || searchRes?.data || []);
                const match = list.find(it => String(it.invoice_number).toLowerCase() === query.toLowerCase());
                if (match) {
                    setDownloadLookupResult(match);
                } else {
                    setDownloadLookupError(err.message || `No invoice found for "${query}".`);
                }
            } catch (_) {
                setDownloadLookupError(err.message || `No invoice found for "${query}".`);
            }
        } finally {
            setDownloadLookupLoading(false);
        }
    };

    // ── Open Thermal Receipt Modal (GET /invoices/{id}/thermal) ─────────────
    const openThermalModal = async (inv) => {
        if (!inv?.id) return;
        setThermalInvoice(inv);
        setShowThermalModal(true);
        setThermalLoading(true);
        setIsReprintMode(false);
        setThermalPreviewUrl(null);

        try {
            const res = await getInvoiceThermal(inv.id, {
                mode: 'preview',
                paper_width: thermalPaperWidth,
                is_reprint: false,
            });
            if (res?.url) {
                setThermalPreviewUrl(res.url);
            }
        } catch (err) {
            showAlert(err.message || 'Error loading thermal preview.', 'error');
        } finally {
            setThermalLoading(false);
        }
    };

    // ── Thermal Receipt: Switch Paper Width (58mm / 80mm) & Reload ──────────
    const handleThermalPaperWidthChange = async (newWidth) => {
        setThermalPaperWidth(newWidth);
        if (!thermalInvoice?.id) return;
        setThermalLoading(true);
        try {
            const res = await getInvoiceThermal(thermalInvoice.id, {
                mode: 'preview',
                paper_width: newWidth,
                is_reprint: isReprintMode,
            });
            if (res?.url) {
                setThermalPreviewUrl(res.url);
            }
        } catch (err) {
            showAlert(err.message || 'Error updating thermal paper width preview.', 'error');
        } finally {
            setThermalLoading(false);
        }
    };

    // ── Thermal Receipt: Update Reprint Printer Hardware Profile ────────────
    const handleThermalPrinterChange = async (newType) => {
        setThermalPrinterType(newType);
    };

    // ── Reprint Thermal Slip with DUPLICATE header (POST /invoices/{id}/reprint) ─
    const handleReprintReceipt = async () => {
        if (!thermalInvoice?.id || reprintSubmitting) return;
        setReprintSubmitting(true);
        try {
            const res = await reprintInvoice(
                thermalInvoice.id,
                { printer_type: thermalPrinterType, paper_width: thermalPaperWidth, mode: 'preview' },
                { mode: 'preview', paper_width: thermalPaperWidth }
            );

            if (res?.url) {
                setThermalPreviewUrl(res.url);
                setIsReprintMode(true);
                showAlert(`Reprint slip (${thermalPaperWidth}) generated with *** DUPLICATE / REPRINT *** header!`, 'success');
            } else {
                showAlert(res?.message || `Reprint (${thermalPaperWidth}) dispatched to ${thermalPrinterType} printer!`, 'success');
            }
        } catch (err) {
            showAlert(err.message || 'Failed to dispatch reprint.', 'error');
        } finally {
            setReprintSubmitting(false);
        }
    };

    // ── Download Raw ESC/POS Stream (mode=escpos aligned with OpenAPI) ───────
    const handleDownloadThermalEscPos = async () => {
        if (!thermalInvoice?.id) return;
        try {
            const res = await getInvoiceThermal(thermalInvoice.id, {
                mode: 'escpos',
                paper_width: thermalPaperWidth,
                is_reprint: isReprintMode,
            });
            const filename = `Thermal_Receipt_${thermalPaperWidth}_${thermalInvoice.invoice_number || thermalInvoice.id}.bin`;
            if (res?.url) {
                const a = document.createElement('a');
                a.href = res.url;
                a.download = filename;
                a.click();
                setTimeout(() => window.URL.revokeObjectURL(res.url), 2000);
            } else {
                const textContent = typeof res === 'string' ? res : (res?.text_payload || '');
                if (textContent) {
                    const blob = new Blob([textContent], { type: 'text/plain' });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Thermal_Receipt_${thermalPaperWidth}_${thermalInvoice.invoice_number || thermalInvoice.id}.txt`;
                    a.click();
                    setTimeout(() => window.URL.revokeObjectURL(url), 2000);
                }
            }
            showAlert(`Thermal ${thermalPaperWidth} ESC/POS receipt stream downloaded!`, 'success');
        } catch (err) {
            showAlert(err.message || 'Failed to download ESC/POS stream.', 'error');
        }
    };

    // ── Download Thermal Receipt PDF (58mm / 80mm) ──────────────────────────
    const handleDownloadThermalPdf = async () => {
        if (!thermalInvoice?.id) return;
        try {
            const res = await getInvoiceThermal(thermalInvoice.id, {
                mode: 'pdf',
                paper_width: thermalPaperWidth,
                is_reprint: isReprintMode,
            });
            if (res?.url) {
                const a = document.createElement('a');
                a.href = res.url;
                a.download = `Thermal_Slip_${thermalPaperWidth}_${thermalInvoice.invoice_number || thermalInvoice.id}.pdf`;
                a.click();
                setTimeout(() => window.URL.revokeObjectURL(res.url), 2000);
            }
            showAlert(`Thermal ${thermalPaperWidth} PDF receipt downloaded!`, 'success');
        } catch (err) {
            showAlert(err.message || 'Failed to download thermal PDF.', 'error');
        }
    };

    // ── Print POS Bill: fetch thermal PDF (mode=pdf) and print it ──────────
    const handlePrintThermalBill = async () => {
        if (!thermalInvoice?.id) return;
        try {
            const res = await getInvoiceThermal(thermalInvoice.id, {
                mode: 'pdf',
                paper_width: thermalPaperWidth,
                is_reprint: isReprintMode,
            });
            if (!res?.url) throw new Error('Backend did not return a POS Bill PDF.');
            const iframe = document.createElement('iframe');
            iframe.style.position = 'fixed';
            iframe.style.right = '0';
            iframe.style.bottom = '0';
            iframe.style.width = '0';
            iframe.style.height = '0';
            iframe.style.border = '0';
            iframe.src = res.url;
            document.body.appendChild(iframe);
            iframe.onload = () => {
                try {
                    iframe.contentWindow?.focus();
                    iframe.contentWindow?.print();
                } catch (_) {
                    window.open(res.url, '_blank');
                }
                setTimeout(() => {
                    iframe.remove();
                    window.URL.revokeObjectURL(res.url);
                }, 60000);
            };
        } catch (err) {
            showAlert(err.message || 'Failed to load POS Bill for printing.', 'error');
        }
    };

    // ── Async Generation Handler (POST /api/v1/invoices/{id}/generate-async) ──
    const [asyncLoadingId, setAsyncLoadingId] = useState(null);
    const [asyncTaskInfo, setAsyncTaskInfo] = useState(null);

    const handleGenerateAsync = async (invId) => {
        if (!invId || asyncLoadingId) return;
        setAsyncLoadingId(invId);
        try {
            const res = await generateInvoiceAsync(invId);
            setAsyncTaskInfo(res);
            showAlert(`Background PDF generation queued! Task ID: ${res?.task_id || 'Queued'}`, 'info');
        } catch (err) {
            showAlert(err.message || 'Error triggering async generation.', 'error');
        } finally {
            setAsyncLoadingId(null);
        }
    };

    // ── Void / Cancel Invoice (POST /api/v1/invoices/{id}/void) (Requirement 8) ─
    const [showVoidModal, setShowVoidModal] = useState(false);
    const [voidTargetInvoice, setVoidTargetInvoice] = useState(null);
    const [voidReason, setVoidReason] = useState('Customer cancelled at counter');
    const [voidLoading, setVoidLoading] = useState(false);

    const openVoidModal = (inv) => {
        setVoidTargetInvoice(inv);
        setVoidReason('Customer cancelled at counter');
        setShowVoidModal(true);
    };

    const handleVoidSubmit = async () => {
        if (!voidTargetInvoice?.id || voidLoading) return;
        setVoidLoading(true);
        try {
            const updated = await voidInvoice(voidTargetInvoice.id, voidReason);
            showAlert(`Invoice ${voidTargetInvoice.invoice_number || 'this invoice'} successfully cancelled and voided!`, 'success');
            setShowVoidModal(false);
            
            // Refresh list from server and update local state
            await fetchInvoicesList();

            if (selectedInvoice && String(selectedInvoice.id) === String(voidTargetInvoice.id)) {
                setSelectedInvoice((prev) => ({
                    ...prev,
                    status: updated?.status || 'cancelled',
                }));
            }
        } catch (err) {
            showAlert(err.message || 'Failed to void invoice.', 'error');
        } finally {
            setVoidLoading(false);
        }
    };

    // ── WhatsApp Share Modal State (POST /api/v1/invoices/{id}/whatsapp) ────
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
    const [whatsAppInvoice, setWhatsAppInvoice] = useState(null);
    const [whatsAppPhone, setWhatsAppPhone] = useState('');
    const [whatsAppLoading, setWhatsAppLoading] = useState(false);

    const handleOpenWhatsAppModal = (inv) => {
        setWhatsAppInvoice(inv);
        setWhatsAppPhone(inv.customer_phone || inv.customer?.phone || inv.phone || '');
        setShowWhatsAppModal(true);
    };

    const handleSendWhatsAppSubmit = async () => {
        if (!whatsAppInvoice?.id || whatsAppLoading) return;
        setWhatsAppLoading(true);
        try {
            const res = await sendInvoiceWhatsApp(whatsAppInvoice.id, whatsAppPhone.trim() || null);
            showAlert(res?.message || `Invoice ${whatsAppInvoice.invoice_number || 'this invoice'} queued for WhatsApp delivery!`, 'success');
            setShowWhatsAppModal(false);
        } catch (err) {
            showAlert(err.message || 'Failed to dispatch WhatsApp message.', 'error');
        } finally {
            setWhatsAppLoading(false);
        }
    };

    // ── Create Invoice Modal State (Form helpers & submission) ──

    // Helper to get statutory tax rate for a product (default 18%)
    const getProductTaxRate = useCallback((productId) => {
        const prod = availableProducts.find(p => p.id === Number(productId));
        if (prod) {
            if (prod.gst_rate != null) return Number(prod.gst_rate);
            if (prod.tax_rate != null) return Number(prod.tax_rate);
            if (prod.tax_percentage != null) return Number(prod.tax_percentage);
            if (prod.gst != null) {
                const parsed = Number(String(prod.gst).replace('%', ''));
                if (!isNaN(parsed) && parsed >= 0) return parsed;
            }
        }
        return 18; // Default standard statutory GST rate
    }, [availableProducts]);

    // Helper to calculate estimated total from line items (base unit_price + statutory GST)
    const calculateEstimatedGrandTotal = useCallback((items) => {
        let subtotal = 0;
        let discount = 0;
        let totalTax = 0;
        items.forEach(it => {
            const p = Number(it.unit_price || 0);
            const q = Number(it.quantity || 1);
            const d = Number(it.discount || 0);
            const lineTaxable = Math.max(0, (p * q) - d);
            const rate = getProductTaxRate(it.product_id);
            const lineTax = (lineTaxable * rate) / 100;
            subtotal += p * q;
            discount += d;
            totalTax += lineTax;
        });
        const orderTotal = Math.max(0, (subtotal - discount) + totalTax);
        return Math.round(orderTotal * 100) / 100;
    }, [getProductTaxRate]);

    // Helper to update line items and auto-sync payments if single split
    const updateItemsAndAutoSyncPayments = (updatedItems) => {
        let updatedPayments = newInvoiceData.payments;
        if (newInvoiceData.payments.length === 1) {
            const newTotal = calculateEstimatedGrandTotal(updatedItems);
            const isCash = newInvoiceData.payments[0].payment_mode === 'cash';
            const tendered = isCash ? Math.ceil(newTotal) : newTotal;
            const change = isCash ? Math.max(0, Math.round((tendered - newTotal) * 100) / 100) : 0;
            updatedPayments = [
                {
                    ...newInvoiceData.payments[0],
                    amount: newTotal,
                    amount_tendered: tendered,
                    change_due: change,
                }
            ];
        }
        setNewInvoiceData({
            ...newInvoiceData,
            items: updatedItems,
            payments: updatedPayments,
        });
    };

    // Open Create Modal with fresh, perfectly synchronized defaults
    const handleOpenCreateModal = () => {
        setCreateError('');
        setCustomerSearchTerm('');
        setShowQuickAddCustomer(false);
        setQuickCustForm({ name: '', phone: '', address: 'Store Walk-in' });
        setQuickCustError('');
        const firstStore = Number(globalStoreId) || (availableStores.length > 0 ? availableStores[0].id : '');
        const firstProd = availableProducts.length > 0 ? availableProducts[0] : null;
        const prodId = firstProd ? firstProd.id : '';
        const price = firstProd ? Number(firstProd.price || firstProd.selling_price || 0) : 0;
        const rate = getProductTaxRate(prodId);
        const lineTax = (price * rate) / 100;
        const grandTotal = Math.round((price + lineTax) * 100) / 100;

        setNewInvoiceData({
            store_id: firstStore,
            customer_id: null,
            same_state: true,
            items: [
                {
                    product_id: prodId,
                    variant_id: null,
                    quantity: 1,
                    unit_price: price,
                    discount: 0,
                }
            ],
            payments: [
                {
                    payment_mode: 'cash',
                    amount: grandTotal,
                    transaction_reference: '',
                    amount_tendered: Math.ceil(grandTotal),
                    change_due: Math.max(0, Math.round((Math.ceil(grandTotal) - grandTotal) * 100) / 100),
                }
            ]
        });
        setCreateMissing({});
        setShowCreateModal(true);
        if (prodId) {
            fetchVariantsForProduct(prodId, { force: true });
        }
    };

    // Populate create invoice form with items from active POS cart
    const handlePopulateFromCart = () => {
        if (!liveCart || !liveCart.items || liveCart.items.length === 0) return;
        const cartItems = liveCart.items.map(it => ({
            product_id: it.product_id || 1,
            variant_id: it.variant_id ?? null,
            quantity: it.quantity || 1,
            unit_price: Number(it.unit_price) || 0,
            discount: Number(it.discount) || 0,
        }));
        const uniquePids = [...new Set(cartItems.map(it => Number(it.product_id)).filter(id => id > 0))];
        uniquePids.forEach(pid => fetchVariantsForProduct(pid));
        const grandTotal = Number(liveCart.grand_total) || 0;
        setNewInvoiceData(prev => ({
            ...prev,
            store_id: liveCart.store_id || prev.store_id,
            items: cartItems,
            payments: [
                { payment_mode: 'cash', amount: grandTotal, transaction_reference: '', amount_tendered: grandTotal, change_due: 0 }
            ]
        }));
        showAlert(`Imported ${cartItems.length} item(s) from active POS cart!`, 'info');
    };

    // Quick-create customer inline inside Create Invoice (POST /api/v1/customers)
    const handleQuickCreateCustomer = async () => {
        const cleanName = quickCustForm.name.trim();
        const cleanPhone = quickCustForm.phone.replace(/\D/g, '').slice(0, 10);
        const cleanAddress = quickCustForm.address.trim() || 'Store Walk-in';

        const missingQuick = {
            name: !cleanName,
            phone: !cleanPhone,
            address: !cleanAddress,
        };
        if (missingQuick.name || missingQuick.phone || missingQuick.address) {
            setQuickCustMissing(missingQuick);
            setQuickCustError('Please fill the required fields');
            return;
        }
        setQuickCustMissing({});

        if (cleanName.length < 2) {
            setQuickCustMissing({ name: true });
            setQuickCustError('Customer name must be at least 2 characters.');
            return;
        }
        if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
            setQuickCustMissing({ phone: true });
            setQuickCustError('Enter a valid 10-digit Indian mobile number (starts with 6–9).');
            return;
        }
        if (cleanAddress.length < 3) {
            setQuickCustMissing({ address: true });
            setQuickCustError('Address must be at least 3 characters.');
            return;
        }

        setQuickCustLoading(true);
        setQuickCustError('');
        try {
            const created = await quickCreateCustomer({
                name: cleanName,
                phone: cleanPhone,
                address: cleanAddress,
                credit_limit: 0,
            });
            const custObj = created?.data || created;
            if (custObj && custObj.id) {
                setAvailableCustomers(prev => [custObj, ...prev.filter(c => Number(c.id) !== Number(custObj.id))]);
                setNewInvoiceData(prev => ({ ...prev, customer_id: Number(custObj.id) }));
                setShowQuickAddCustomer(false);
                setQuickCustForm({ name: '', phone: '', address: 'Store Walk-in' });
                setCustomerSearchTerm('');
                showAlert(`Customer "${custObj.name || cleanName}" added and selected!`, 'success');
            } else {
                throw new Error('Customer saved, but no customer record was returned by the server.');
            }
        } catch (err) {
            setQuickCustError(err?.message || 'Failed to add customer.');
        } finally {
            setQuickCustLoading(false);
        }
    };

    const [createPreview, setCreatePreview] = useState(null);

    // Live Backend Preview (POST /api/v1/billing/preview) when editing Create Invoice items
    useEffect(() => {
        if (!showCreateModal) {
            setCreatePreview(null);
            return;
        }
        const validItems = (newInvoiceData.items || []).filter(
            (it) => Number(it.product_id) > 0 && Number(it.quantity) > 0
        );
        if (validItems.length === 0) {
            setCreatePreview(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await previewBilling({
                    store_id: Number(newInvoiceData.store_id) || undefined,
                    customer_id: newInvoiceData.customer_id ? Number(newInvoiceData.customer_id) : null,
                    same_state: newInvoiceData.same_state !== false,
                    discount_amount: 0,
                    items: validItems.map((it) => ({
                        product_id: Number(it.product_id),
                        variant_id: it.variant_id ? Number(it.variant_id) : null,
                        quantity: Number(it.quantity) || 1,
                        unit_price: Number(it.unit_price) || 0,
                        discount: Number(it.discount || 0),
                    })),
                });
                if (!cancelled && res) {
                    setCreatePreview(res);
                }
            } catch (_) {
                if (!cancelled) setCreatePreview(null);
            }
        }, 350);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [showCreateModal, newInvoiceData.store_id, newInvoiceData.customer_id, newInvoiceData.same_state, newInvoiceData.items]);

    // Live Totals Calculations for Create Invoice Form (backed by POST /api/v1/billing/preview when available)
    const createTotals = useMemo(() => {
        let itemsSubtotal = 0;
        let totalDiscount = 0;
        let totalTax = 0;

        newInvoiceData.items.forEach((item) => {
            const price = Number(item.unit_price || 0);
            const qty = Number(item.quantity || 1);
            const disc = Number(item.discount || 0);
            const lineTaxable = Math.max(0, (price * qty) - disc);
            const rate = getProductTaxRate(item.product_id);
            const lineTax = (lineTaxable * rate) / 100;

            itemsSubtotal += price * qty;
            totalDiscount += disc;
            totalTax += lineTax;
        });

        // Backend order total calculation: sum(qty * price - disc) + line_tax (GST)
        const localTaxableAmount = Math.max(0, itemsSubtotal - totalDiscount);
        const localRoundedTax = Math.round(totalTax * 100) / 100;
        const localGrandTotal = Math.round((localTaxableAmount + localRoundedTax) * 100) / 100;

        const numOr = (val, fallback) => {
            const n = Number(val);
            return val != null && Number.isFinite(n) ? n : fallback;
        };

        const srvSubtotal = createPreview ? numOr(createPreview.subtotal ?? createPreview.sub_total, itemsSubtotal) : itemsSubtotal;
        const srvDiscount = createPreview ? numOr(createPreview.discount_amount ?? createPreview.discount, totalDiscount) : totalDiscount;
        const taxableAmount = createPreview ? numOr(createPreview.taxable_amount ?? createPreview.taxable_value ?? createPreview.taxable, localTaxableAmount) : localTaxableAmount;
        const roundedTax = createPreview ? numOr(createPreview.total_gst ?? createPreview.gst_amount ?? createPreview.tax_amount ?? createPreview.total_tax, localRoundedTax) : localRoundedTax;
        const grandTotal = createPreview ? numOr(createPreview.grand_total ?? createPreview.total_amount ?? createPreview.net_total ?? createPreview.total, localGrandTotal) : localGrandTotal;

        const cgst = createPreview
            ? numOr(createPreview.cgst_amount ?? createPreview.cgst, newInvoiceData.same_state ? Math.round((roundedTax / 2) * 100) / 100 : 0)
            : (newInvoiceData.same_state ? Math.round((roundedTax / 2) * 100) / 100 : 0);
        const sgst = createPreview
            ? numOr(createPreview.sgst_amount ?? createPreview.sgst, newInvoiceData.same_state ? Math.round((roundedTax / 2) * 100) / 100 : 0)
            : (newInvoiceData.same_state ? Math.round((roundedTax / 2) * 100) / 100 : 0);
        const igst = createPreview
            ? numOr(createPreview.igst_amount ?? createPreview.igst, newInvoiceData.same_state ? 0 : roundedTax)
            : (newInvoiceData.same_state ? 0 : roundedTax);

        const totalPayments = newInvoiceData.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const paymentDifference = Math.round((totalPayments - grandTotal) * 100) / 100;

        return {
            itemsSubtotal: srvSubtotal,
            totalDiscount: srvDiscount,
            taxableAmount,
            cgst,
            sgst,
            igst,
            totalTax: roundedTax,
            grandTotal,
            totalPayments,
            paymentDifference,
        };
    }, [newInvoiceData.items, newInvoiceData.payments, newInvoiceData.same_state, getProductTaxRate, createPreview]);

    const handleCreateInvoiceSubmit = async (e) => {
        e.preventDefault();
        const missingItems = newInvoiceData.items.length === 0
            || newInvoiceData.items.some(it => !(Number(it.product_id) > 0) || !(Number(it.quantity) >= 1));
        const missingPayments = newInvoiceData.payments.length === 0
            || (newInvoiceData.payments.length > 1 && newInvoiceData.payments.some(p => !(Number(p.amount) > 0)));
        const missingStore = !(Number(newInvoiceData.store_id) > 0) && !(Number(globalStoreId) > 0);
        if (missingItems || missingPayments || missingStore) {
            setCreateMissing({ items: missingItems, payments: missingPayments, store: missingStore });
            setCreateError('Please fill the required fields');
            return;
        }
        setCreateMissing({});
        setCreateLoading(true);
        setCreateError('');
        try {
            if (!newInvoiceData.store_id || Number(newInvoiceData.store_id) <= 0) {
                throw new Error('Please select or enter a valid Store (must be > 0).');
            }
            if (newInvoiceData.items.length === 0) {
                throw new Error('Please add at least one line item.');
            }

            // Calculate exact expected backend order total: sum(quantity * unit_price - discount) + statutory GST
            let calculatedOrderTotal = 0;
            const itemsPayload = newInvoiceData.items.map((it) => {
                const q = Number(it.quantity) || 1;
                const p = Number(it.unit_price) || 0;
                const d = Number(it.discount) || 0;
                const lineTaxable = Math.max(0, (q * p) - d);
                const rate = getProductTaxRate(it.product_id);
                const lineTax = (lineTaxable * rate) / 100;
                calculatedOrderTotal += lineTaxable + lineTax;
                const productId = Number(it.product_id);
                if (!Number.isInteger(productId) || productId <= 0) {
                    throw new Error('Each line item requires a valid product from the selected store.');
                }
                return {
                    product_id: productId,
                    variant_id: it.variant_id !== null && it.variant_id !== undefined && it.variant_id !== ''
                        ? Number(it.variant_id)
                        : null,
                    quantity: q,
                    unit_price: p,
                    discount: d,
                };
            });
            calculatedOrderTotal = Math.round(Math.max(0, calculatedOrderTotal) * 100) / 100;

            let paymentsPayload = newInvoiceData.payments.map((p) => {
                let mode = (p.payment_mode || 'cash').toLowerCase().trim();
                if (mode === 'netbanking' || mode === 'net_banking') mode = 'card';
                const allowed = ['cash', 'upi', 'card', 'credit_card', 'debit_card', 'wallet', 'qr'];
                if (!allowed.includes(mode)) mode = 'cash';
                return {
                    payment_mode: mode,
                    amount: Number(p.amount) || 0,
                    transaction_reference: p.transaction_reference ? String(p.transaction_reference).trim() : null,
                    ...(p.amount_tendered != null && p.amount_tendered !== '' ? { amount_tendered: Number(p.amount_tendered) } : {}),
                    ...(p.change_due != null && p.change_due !== '' ? { change_due: Number(p.change_due) } : {}),
                };
            });

            // If single payment split, ensure it strictly matches the calculated order total
            if (paymentsPayload.length === 1) {
                paymentsPayload[0].amount = calculatedOrderTotal;
                if (paymentsPayload[0].amount_tendered != null) {
                    if (paymentsPayload[0].amount_tendered < calculatedOrderTotal) {
                        paymentsPayload[0].amount_tendered = calculatedOrderTotal;
                    }
                    paymentsPayload[0].change_due = Math.round((paymentsPayload[0].amount_tendered - calculatedOrderTotal) * 100) / 100;
                }
            } else {
                const totalPaid = paymentsPayload.reduce((s, p) => s + p.amount, 0);
                if (Math.abs(totalPaid - calculatedOrderTotal) > 0.01) {
                    throw new Error(`Payment total (₹${totalPaid.toFixed(2)}) must match order total (₹${calculatedOrderTotal.toFixed(2)}). Please adjust the split payment amounts.`);
                }
            }

            const storeIdForCreate = Number(newInvoiceData.store_id) || Number(globalStoreId);
            if (!Number.isInteger(storeIdForCreate) || storeIdForCreate <= 0) {
                throw new Error('Please select a valid store before creating an invoice.');
            }

            const payload = {
                store_id: storeIdForCreate,
                customer_id: newInvoiceData.customer_id !== null && newInvoiceData.customer_id !== '' 
                    ? Number(newInvoiceData.customer_id) 
                    : null,
                same_state: Boolean(newInvoiceData.same_state),
                items: itemsPayload,
                payments: paymentsPayload,
            };

            const created = await createInvoice(payload);
            showAlert(`Tax Invoice ${created?.invoice_number || 'created'} created successfully!`, 'success');
            setShowCreateModal(false);

            if (created) {
                setInvoices((prev) => [created, ...prev]);
                setSelectedInvoice(created);
                setShowDetailModal(true);
            }
            fetchInvoicesList();
        } catch (err) {
            let msg = err.message || 'Failed to create tax invoice.';
            // Replace product IDs in backend error messages with product names
            msg = msg.replace(/product\s+(\d+)/gi, (match, id) => {
                const item = newInvoiceData.items.find(it => String(it.product_id) === String(id));
                return item?.product_name ? `product "${item.product_name}"` : 'product';
            });
            setCreateError(msg);
            showAlert(`Failed to create invoice: ${msg}`, 'error');
        } finally {
            setCreateLoading(false);
        }
    };

    // ── Payment API Handlers (/api/v1/payments & /qr/{order_id}) ────────────
    const handleOpenPaymentModal = (inv) => {
        setPayInvoice(inv);
        setPayMethod('cash');
        const due = Number(inv.total_amount || inv.total || 0);
        setPayAmount(due > 0 ? String(due) : '');
        setPayTxnId('');
        setPayError('');
        setPayMissing({});
        setShowPayModal(true);
    };

    const handleRecordPaymentSubmit = async (e) => {
        e.preventDefault();
        if (!payInvoice) return;
        const amt = parseFloat(payAmount);
        if (!String(payAmount || '').trim()) {
            setPayMissing({ amount: true });
            setPayError('Please fill the required fields');
            return;
        }
        if (!amt || amt <= 0) {
            setPayError('Please enter a valid payment amount greater than 0.');
            return;
        }
        setPayMissing({});
        setPayLoading(true);
        setPayError('');
        try {
            const orderId = payInvoice.order_id || payInvoice.id || 1;
            await createPayment({
                order_id: Number(orderId),
                payment_method: payMethod.toLowerCase(),
                amount: amt,
                transaction_id: payTxnId.trim() || undefined,
            });
            showAlert(`Payment of ₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })} recorded successfully for Invoice ${payInvoice.invoice_number || 'this invoice'}!`, 'success');
            setShowPayModal(false);
            fetchInvoicesList();
        } catch (err) {
            setPayError(err?.message || 'Failed to record payment on server.');
        } finally {
            setPayLoading(false);
        }
    };

    const handleOpenQrModal = async (inv) => {
        setQrInvoice(inv);
        setQrData(null);
        setQrError('');
        setShowQrModal(true);
        setQrLoading(true);
        try {
            const orderId = inv.order_id || inv.id || 1;
            const targetAmt = Number(inv.total_amount || inv.total || 1);
            const data = await getQrPayload(orderId, {
                amount: targetAmt,
                mode: 'json'
            });
            setQrData(data);
        } catch (err) {
            setQrError(err?.message || 'Failed to generate live UPI QR for invoice.');
        } finally {
            setQrLoading(false);
        }
    };

    // ── Unified Real Status Resolver (Invoices + Orders + Payments APIs) ─
    const resolveDisplayStatus = useCallback((inv) => {
        if (!inv) return 'unpaid';
        const rawStatus = String(inv.status || '').toLowerCase().trim();
        const rawPayStatus = String(inv.payment_status || '').toLowerCase().trim();
        const linkedOrder = inv.order_id != null ? ordersById[String(inv.order_id)] : null;
        const orderStatus = String(linkedOrder?.status || '').toLowerCase().trim();
        const orderPayStatus = String(linkedOrder?.payment_status || '').toLowerCase().trim();

        // 1. Explicit invoice-level status / payment_status take top precedence
        if (['cancelled', 'void'].includes(rawStatus)) return rawStatus;
        if (['cancelled', 'void'].includes(rawPayStatus)) return rawPayStatus;
        if (['unpaid', 'partial', 'pending', 'failed', 'refunded', 'returned'].includes(rawStatus)) return rawStatus;
        if (rawPayStatus && rawPayStatus !== 'issued') return rawPayStatus;

        // 2. Explicit order cancellation / return status
        if (['cancelled', 'void'].includes(orderStatus)) return orderStatus;

        // 3. Payment ledger records (GET /api/v1/payments)
        const orderPays = inv.order_id != null ? (paymentsByOrder[String(inv.order_id)] || []) : [];
        if (orderPays.length > 0) {
            const totalAmt = Number(inv.total_amount || 0);
            const paidAmt = orderPays
                .filter(p => ['completed', 'success', 'paid'].includes(String(p?.status || '').toLowerCase().trim()))
                .reduce((s, p) => s + (Number(p?.amount || 0)), 0);
            if (paidAmt > 0) {
                if (totalAmt > 0 && paidAmt + 0.01 < totalAmt) return 'partial';
                return rawStatus === 'completed' ? 'completed' : 'paid';
            }
            if (orderPays.some(p => String(p?.status || '').toLowerCase().trim() === 'pending')) return 'pending';
            if (orderPays.some(p => String(p?.status || '').toLowerCase().trim() === 'failed')) return 'failed';
            if (orderPays.some(p => String(p?.status || '').toLowerCase().trim() === 'refunded')) return 'refunded';
            if (orderPays.some(p => String(p?.status || '').toLowerCase().trim() === 'cancelled')) return 'cancelled';
        }

        // 4. Inline invoice payments array
        if (Array.isArray(inv.payments) && inv.payments.length > 0) {
            const totalAmt = Number(inv.total_amount || 0);
            const validPaidPayments = inv.payments.filter(p => {
                const st = String(p?.status || '').toLowerCase().trim();
                return !st || ['completed', 'success', 'paid'].includes(st);
            });
            const paidAmt = validPaidPayments.reduce((s, p) => s + (Number(p?.amount || 0)), 0);
            if (paidAmt > 0) {
                if (totalAmt > 0 && paidAmt + 0.01 < totalAmt) return 'partial';
                return rawStatus === 'completed' ? 'completed' : 'paid';
            }
            if (inv.payments.some(p => String(p?.status || '').toLowerCase().trim() === 'pending')) return 'pending';
            if (inv.payments.some(p => String(p?.status || '').toLowerCase().trim() === 'failed')) return 'failed';
            if (inv.payments.some(p => String(p?.status || '').toLowerCase().trim() === 'refunded')) return 'refunded';
        }

        // 5. Fallback to order status/payment_status or remaining invoice status
        if (['returned', 'refunded'].includes(orderStatus)) return orderStatus;
        if (orderPayStatus && orderPayStatus !== 'issued') return orderPayStatus;
        if (rawStatus && rawStatus !== 'issued') return rawStatus;
        return 'unpaid';
    }, [ordersById, paymentsByOrder]);

    // ── Filtered & Paginated Invoices ──────────────────────────────────────
    const filteredInvoices = useMemo(() => {
        return invoices.filter((inv) => {
            const invNum = String(inv.invoice_number || inv.id || '').toLowerCase();
            const linkedOrder = inv.order_id != null ? ordersById[String(inv.order_id)] : null;
            const custName = String(inv.customer_name || inv.customer || linkedOrder?.customer_name || '').toLowerCase();
            const phone = String(inv.customer_phone || inv.mobile || inv.phone || '');
            const gstin = String(inv.customer_gstin || inv.gstin || '').toLowerCase();

            if (debouncedSearch) {
                const s = debouncedSearch.toLowerCase().replace(/^#/, '');
                const matchesNum = invNum.includes(s);
                const matchesOrder = String(inv.order_id || '').toLowerCase().includes(s);
                const matchesCust = custName.includes(s);
                const matchesPhone = phone.includes(s);
                if (!matchesNum && !matchesOrder && !matchesCust && !matchesPhone) return false;
            }

            if (searchFilters.invoice_number && !invNum.includes(searchFilters.invoice_number.toLowerCase())) return false;
            if (searchFilters.customer_name && !custName.includes(searchFilters.customer_name.toLowerCase())) return false;
            if (searchFilters.mobile && !phone.includes(searchFilters.mobile)) return false;
            if (searchFilters.gstin && !gstin.includes(searchFilters.gstin.toLowerCase())) return false;

            if (searchFilters.payment_status && searchFilters.payment_status.toLowerCase() !== 'all') {
                const targetStatus = searchFilters.payment_status.toLowerCase();
                const effectiveStatus = resolveDisplayStatus(inv);
                const rawStatus = String(inv.status || '').toLowerCase().trim();
                const rawPayStatus = String(inv.payment_status || '').toLowerCase().trim();
                const orderPays = inv.order_id != null ? (paymentsByOrder[String(inv.order_id)] || []) : [];

                if (targetStatus === 'cancelled') {
                    if (!['cancelled', 'void'].includes(effectiveStatus) && !['cancelled', 'void'].includes(rawStatus)) {
                        return false;
                    }
                } else if (targetStatus === 'paid') {
                    if (!['paid', 'completed'].includes(effectiveStatus)) {
                        return false;
                    }
                } else if (targetStatus === 'completed') {
                    const hasCompletedPayment = orderPays.some(p => String(p?.status || '').toLowerCase().trim() === 'completed');
                    if (
                        effectiveStatus !== 'completed' &&
                        rawStatus !== 'completed' &&
                        rawPayStatus !== 'completed' &&
                        !(hasCompletedPayment && !['cancelled', 'void', 'returned', 'refunded'].includes(effectiveStatus))
                    ) {
                        return false;
                    }
                } else {
                    const hasMatchingPayment = orderPays.some(p => String(p?.status || '').toLowerCase().trim() === targetStatus);
                    if (
                        effectiveStatus !== targetStatus &&
                        rawStatus !== targetStatus &&
                        rawPayStatus !== targetStatus &&
                        !hasMatchingPayment
                    ) {
                        return false;
                    }
                }
            }
            if (searchFilters.store_id && String(inv.store_id ?? linkedOrder?.store_id ?? '') !== String(searchFilters.store_id)) return false;

            return true;
        });
    }, [invoices, ordersById, paymentsByOrder, debouncedSearch, searchFilters, resolveDisplayStatus]);

    const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / perPage));
    const paginatedInvoices = filteredInvoices.slice((page - 1) * perPage, page * perPage);

    // ── Dashboard Summary Cards (KPIs from Unfiltered Backend Data & Counts) ─
    const kpiSummary = useMemo(() => {
        const sourceInvoices = kpiInvoices.length > 0 ? kpiInvoices : invoices;
        const activeCounts = kpiServerCounts || serverInvoiceCounts;

        let localPaid = 0;
        let localUnpaid = 0;
        let localCancelled = 0;
        let totalBilledAmount = 0;

        sourceInvoices.forEach((inv) => {
            const resolved = resolveDisplayStatus(inv);
            if (['cancelled', 'void'].includes(resolved)) {
                localCancelled += 1;
            } else {
                if (['paid', 'completed'].includes(resolved)) {
                    localPaid += 1;
                } else if (['unpaid', 'partial', 'pending', 'failed', 'draft'].includes(resolved)) {
                    localUnpaid += 1;
                }
                totalBilledAmount += Number(inv.total_amount || 0);
            }
        });

        const hasServerCounts = activeCounts && typeof activeCounts.total === 'number';
        const srvTotal = hasServerCounts ? Number(activeCounts.total) : sourceInvoices.length;
        const srvPaid = hasServerCounts
            ? Number(activeCounts.paid ?? 0) + Number(activeCounts.completed ?? 0)
            : localPaid;
        const srvUnpaid = hasServerCounts
            ? Number(activeCounts.unpaid ?? 0) + Number(activeCounts.partial ?? 0) + Number(activeCounts.pending ?? 0) + Number(activeCounts.failed ?? 0)
            : localUnpaid;
        const srvCancelled = hasServerCounts
            ? Number(activeCounts.cancelled ?? 0) + Number(activeCounts.void ?? 0)
            : localCancelled;

        return {
            totalInvoices: srvTotal || sourceInvoices.length,
            paidInvoices: hasServerCounts ? srvPaid : localPaid,
            unpaidInvoices: hasServerCounts ? srvUnpaid : localUnpaid,
            cancelledInvoices: sourceInvoices.length > 0 ? localCancelled : srvCancelled,
            totalBilledAmount: Math.round(totalBilledAmount * 100) / 100,
        };
    }, [kpiInvoices, invoices, kpiServerCounts, serverInvoiceCounts, resolveDisplayStatus]);

    // CSV / Report Export
    const handleExportCsv = async () => {
        try {
            await exportReport({ report_type: 'sales_daily', format: 'csv' });
            return;
        } catch (err) {
            console.warn('[Invoices] exportReport server endpoint fallback to local CSV:', err?.message || err);
        }

        const headers = ['Invoice Number', 'Invoice ID', 'Order ID', 'Customer Name', 'Date', 'Store ID', 'Taxable Amount', 'CGST', 'SGST', 'IGST', 'Total', 'Status'];
        const rows = filteredInvoices.map((inv) => [
            `"${inv.invoice_number || inv.id}"`,
            inv.id,
            inv.order_id ?? '—',
            `"${inv.customer_name || 'Walk-in Customer'}"`,
            `"${inv.created_at || ''}"`,
            inv.store_id ?? '—',
            inv.subtotal || 0,
            inv.cgst_amount || 0,
            inv.sgst_amount || 0,
            inv.igst_amount || 0,
            inv.total_amount || 0,
            resolveDisplayStatus(inv),
        ]);
        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `retail_os_invoices_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <BillingPageShell>
            {/* Top Alert Toast */}
            {alertMsg && (
                <div
                    style={{
                        position: 'fixed',
                        top: 24,
                        right: 28,
                        zIndex: 9999,
                        background: alertMsg.type === 'error' ? '#ef4444' : alertMsg.type === 'info' ? '#3b82f6' : '#10b981',
                        color: '#fff',
                        padding: '12px 20px',
                        borderRadius: 10,
                        boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontWeight: 600,
                        fontSize: 13,
                        animation: 'fadeIn 0.2s ease',
                    }}
                >
                    {alertMsg.type === 'error' ? <BsXCircleFill size={16} /> : <BsCheckCircleFill size={16} />}
                    <span>{alertMsg.text}</span>
                    <button
                        onClick={() => setAlertMsg(null)}
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 0, marginLeft: 8 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* ── Standardized Header ── */}
            <BillingPageHeader
                icon={<BsFileEarmarkText />}
                iconBg="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
                title="Invoices"
                subtitle="Tax invoices, invoice status, and billing history"
                actions={
                    <>
                        <button
                            id="export-invoices-btn"
                            onClick={handleExportCsv}
                            className="bgst-btn-secondary"
                            title="Export current invoice records to CSV"
                        >
                            <BsDownload size={14} /> Export CSV
                        </button>
                        <button
                            id="download-invoice-btn"
                            onClick={handleTopDownloadClick}
                            className="bgst-btn-secondary"
                            style={{
                                background: selectedTableInvoiceId ? '#ecfdf5' : '#ffffff',
                                color: selectedTableInvoiceId ? '#059669' : '#334155',
                                borderColor: selectedTableInvoiceId ? '#10b981' : '#cbd5e1',
                            }}
                            title={selectedTableInvoiceId 
                                ? `Download Tax Invoice PDF for Selected ${selectedTableInvoice?.invoice_number || selectedTableInvoiceId}`
                                : "Download Invoice PDF or Lookup by Number"}
                        >
                            <BsDownload size={14} color={selectedTableInvoiceId ? '#059669' : '#4f46e5'} />
                            Download Invoice
                            {selectedTableInvoiceId && (
                                <span style={{ 
                                    background: '#10b981', 
                                    color: '#fff', 
                                    fontSize: 10, 
                                    padding: '2px 7px', 
                                    borderRadius: 999, 
                                    fontWeight: 700 
                                }}>
                                    Selected {selectedTableInvoice?.invoice_number ? selectedTableInvoice.invoice_number.slice(-6) : selectedTableInvoiceId}
                                </span>
                            )}
                        </button>
                        <button
                            id="create-invoice-btn"
                            onClick={handleOpenCreateModal}
                            className="bgst-btn-primary"
                        >
                            <BsPlusCircle size={15} /> Create Invoice
                        </button>
                    </>
                }
            />

            {/* ── Standardized KPI Summary Cards (Minimal, No subtitles) ── */}
            <BillingKpiGrid columns={5}>
                <BillingKpiCard
                    title="Total Invoices"
                    value={kpiSummary.totalInvoices}
                    icon={<BsFileEarmarkText />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="Paid Invoices"
                    value={kpiSummary.paidInvoices}
                    valueColor="#059669"
                    icon={<BsCheckCircleFill />}
                    iconBg="#ecfdf5"
                    iconColor="#059669"
                />
                <BillingKpiCard
                    title="Unpaid / Partial"
                    value={kpiSummary.unpaidInvoices}
                    valueColor="#d97706"
                    icon={<BsHourglassSplit />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
                <BillingKpiCard
                    title="Cancelled / Void"
                    value={kpiSummary.cancelledInvoices}
                    valueColor="#dc2626"
                    icon={<BsXCircleFill />}
                    iconBg="#fef2f2"
                    iconColor="#dc2626"
                />
                <BillingKpiCard
                    title="Total Billed Amount"
                    value={formatCompactCurrency(kpiSummary.totalBilledAmount)}
                    tooltip={fmt(kpiSummary.totalBilledAmount)}
                    icon={<BsCurrencyRupee />}
                    iconBg="#f0f9ff"
                    iconColor="#0ea5e9"
                />
            </BillingKpiGrid>

            {/* Live Cart Banner (if POS cart has active items) */}
            {!cartLoading && liveCart && liveCart.items && liveCart.items.length > 0 && (
                <div
                    className="chart-card"
                    style={{
                        background: 'linear-gradient(to right, #f8fafc, #eff6ff)',
                        borderColor: '#bfdbfe',
                        padding: '12px 18px',
                        marginBottom: 0,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ background: '#4f46e5', color: '#fff', borderRadius: 10, padding: 10 }}>
                                <BsCartCheck size={20} />
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#1e293b' }}>
                                    Active POS Cart: {liveCart.items.length} item{liveCart.items.length !== 1 ? 's' : ''} ({formatCompactCurrency(liveCart.grand_total)})
                                </h3>
                                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                    {getStoreLabel(liveCart.store_id, liveCart)} &nbsp;·&nbsp;
                                    Subtotal: {formatCompactCurrency(liveCart.subtotal)} | Tax: {formatCompactCurrency(liveCart.gst_amount)}
                                </p>
                            </div>
                        </div>
                        <button
                            id="convert-cart-to-invoice-btn"
                            onClick={() => {
                                handlePopulateFromCart();
                                setShowCreateModal(true);
                            }}
                            className="adm-btn-primary"
                            style={{ background: '#4f46e5', fontSize: 12, padding: '7px 14px' }}
                        >
                            Convert Cart to Tax Invoice ›
                        </button>
                    </div>
                </div>
            )}

            {/* =================================================================
               3. SEARCH & FILTERS + INVOICE HISTORY TABLE
               ================================================================= */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'visible', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                {/* Search & Filters Toolbar */}
                <div style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="bgst-toolbar-row">
                        {/* Unified Smart Search: table filtering + direct ID lookup */}
                        <div className="bgst-search-box">
                            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                <input
                                    ref={searchInputRef}
                                    id="invoice-search-filter-input"
                                    placeholder="Search by invoice number, order ID, or customer name…"
                                    value={searchTerm}
                                    onChange={(e) => {
                                        setSearchTerm(e.target.value);
                                        if (lookupError) setLookupError('');
                                        setPage(1);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && searchTerm.trim()) {
                                            handleLookup(searchTerm.trim());
                                        }
                                    }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: '0 110px 0 38px',
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {Boolean(searchTerm) && (
                                    <div style={{ position: 'absolute', right: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <button
                                            type="button"
                                            id="quick-lookup-btn"
                                            onClick={() => handleLookup(searchTerm.trim())}
                                            disabled={lookupLoading}
                                            className="bgst-btn-primary"
                                            style={{
                                                height: 28,
                                                padding: '0 8px',
                                                fontSize: 11,
                                            }}
                                            title="Direct Lookup & Open Details (Enter)"
                                        >
                                            <BsBoxArrowUpRight size={10} />
                                            {lookupLoading ? 'Finding…' : 'Quick View'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setSearchTerm(''); if (lookupError) setLookupError(''); setPage(1); }}
                                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0 4px', display: 'flex', alignItems: 'center' }}
                                            title="Clear search"
                                        >
                                            <BsX size={16} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Payment Status Dropdown Filter */}
                        <div className="bgst-filter-group">
                            <select
                                id="payment-status-select"
                                className="bgst-filter-select"
                                value={searchFilters.payment_status}
                                onChange={(e) => {
                                    setSearchFilters((prev) => ({ ...prev, payment_status: e.target.value }));
                                    setPage(1);
                                }}
                                style={{ minWidth: 165 }}
                            >
                                <option value="All">All Payment Statuses</option>
                                <option value="paid">Paid</option>
                                <option value="pending">Pending</option>
                                <option value="unpaid">Unpaid</option>
                                <option value="partial">Partial</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled / Void</option>
                                <option value="refunded">Refunded</option>
                                <option value="failed">Failed</option>
                            </select>

                            {/* Clear Filters Button */}
                            {(searchTerm ||
                                searchFilters.invoice_number ||
                                searchFilters.customer_name ||
                                searchFilters.mobile ||
                                searchFilters.gstin ||
                                searchFilters.payment_status !== 'All' ||
                                searchFilters.store_id ||
                                searchFilters.date_from ||
                                searchFilters.date_to) && (
                                <button
                                    id="reset-filters-btn"
                                    onClick={() => {
                                        setSearchTerm('');
                                        setSearchFilters({
                                            invoice_number: '',
                                            customer_name: '',
                                            mobile: '',
                                            gstin: '',
                                            payment_status: 'All',
                                            store_id: '',
                                            date_from: '',
                                            date_to: '',
                                        });
                                        setPage(1);
                                    }}
                                    className="bgst-btn-secondary"
                                    style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                >
                                    <BsX size={14} /> Clear Filters
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Inline Direct ID Lookup Notification / Error */}
                    {lookupError && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 12, fontWeight: 500 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <BsExclamationTriangleFill size={13} color="#ef4444" />
                                <span>{lookupError}</span>
                            </div>
                            <button onClick={() => setLookupError('')} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}>
                                <BsX size={16} />
                            </button>
                        </div>
                    )}

                    </div>
                </div>

                {/* Fetch Error Banner with Retry */}
                {fetchError && (
                    <div
                        style={{
                            margin: '10px 16px 0',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: 8,
                            padding: '10px 14px',
                            color: '#b91c1c',
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsExclamationTriangleFill size={14} />
                            <span>{fetchError}</span>
                        </div>
                        <button
                            onClick={fetchInvoicesList}
                            className="adm-btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 11, borderColor: '#fca5a5', color: '#b91c1c' }}
                        >
                            Retry Fetch
                        </button>
                    </div>
                )}

                {/* Invoice History Table */}
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                <th style={{ padding: '9px 14px' }}>Invoice Number</th>
                                <th style={{ padding: '9px 14px' }}>Customer Name</th>
                                <th style={{ padding: '9px 14px' }}>Invoice Date</th>
                                <th style={{ padding: '9px 14px' }}>Store</th>
                                <th style={{ padding: '9px 14px', width: 120, minWidth: 120, maxWidth: 120, textAlign: 'right', whiteSpace: 'nowrap' }}>Taxable Amount</th>
                                <th style={{ padding: '9px 14px', width: 90, minWidth: 90, maxWidth: 90, textAlign: 'right', whiteSpace: 'nowrap' }}>GST</th>
                                <th style={{ padding: '9px 14px', width: 110, minWidth: 110, maxWidth: 110, textAlign: 'right', whiteSpace: 'nowrap' }}>Total</th>
                                <th style={{ padding: '9px 14px' }}>Payment Status</th>
                                <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loadingInvoices ? (
                                <tr>
                                    <td colSpan={10} style={{ textAlign: 'center', padding: '48px 0', color: '#64748b' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <BsArrowRepeat size={24} className="spin" color="#4f46e5" />
                                            <span style={{ fontSize: 14, fontWeight: 600 }}>Fetching invoice records from server…</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : paginatedInvoices.length === 0 ? (
                                <tr>
                                    <td colSpan={10} style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                                            <BsFileEarmarkText size={32} color="#cbd5e1" />
                                            <div>
                                                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#334155' }}>
                                                    No invoices found
                                                </p>
                                                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                                                    No records matched your search parameters. Click <b>+ Create Invoice</b> to generate a new invoice.
                                                </p>
                                            </div>
                                            <button
                                                onClick={() => setShowCreateModal(true)}
                                                className="adm-btn-primary"
                                                style={{ fontSize: 12, padding: '7px 16px' }}
                                            >
                                                <BsPlusCircle size={13} /> Create Tax Invoice
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedInvoices.map((inv, idx) => {
                                    const invId = inv.id;
                                    const invNumber = inv.invoice_number || String(inv.id ?? '—');
                                    const linkedOrder = inv.order_id != null ? ordersById[String(inv.order_id)] : null;
                                    const resolvedStatus = resolveDisplayStatus(inv);
                                    const dateStr = formatDateOnly(inv.created_at || inv.date);
                                    const cgst = Number(inv.cgst_amount || 0);
                                    const sgst = Number(inv.sgst_amount || 0);
                                    const igst = Number(inv.igst_amount || 0);
                                    const totalGst = Number(inv.gst_amount ?? inv.tax_amount ?? (cgst + sgst + igst));
                                    const isSelected = String(selectedTableInvoiceId) === String(invId);
                                    const serialNumber = (page - 1) * pageSize + idx + 1;

                                    return (
                                        <tr 
                                            key={inv.id || idx}
                                            className="table-row-hover"
                                            style={{
                                                borderBottom: '1px solid #f3f4f6',
                                                background: isSelected ? '#f5f3ff' : 'transparent',
                                                transition: 'background-color 0.15s ease',
                                            }}
                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f9fafb'; }}
                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            {/* Sr. No. */}
                                            <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                {serialNumber}
                                            </td>

                                            {/* Invoice Number */}
                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>
                                                    {invNumber}
                                                </span>
                                            </td>

                                            {/* Customer Name */}
                                            <td style={{ padding: '9px 14px' }}>
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    <span style={{ fontWeight: 600, color: '#1e293b', fontSize: 13 }}>
                                                        {inv.customer_name || inv.customer || linkedOrder?.customer_name || 'Walk-in Customer'}
                                                    </span>
                                                    {inv.customer_phone && inv.customer_phone !== '—' && (
                                                        <span style={{ fontSize: 10, color: '#64748b' }}>📞 {inv.customer_phone}</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Invoice Date */}
                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
                                                    {dateStr}
                                                </span>
                                            </td>

                                            {/* Store */}
                                            <td style={{ padding: '9px 14px' }}>
                                                <span className="dash-badge" style={{ background: '#f1f5f9', color: '#475569', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                    {getStoreLabel(inv.store_id, inv)}
                                                </span>
                                            </td>

                                            {/* Taxable Amount */}
                                            <td
                                                title={fmt(inv.subtotal)}
                                                style={{ padding: '9px 14px', width: 120, minWidth: 120, maxWidth: 120, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 600, color: '#1e293b' }}>
                                                    {formatCompactCurrency(inv.subtotal)}
                                                </span>
                                            </td>

                                            {/* GST */}
                                            <td
                                                title={fmt(totalGst)}
                                                style={{ padding: '9px 14px', width: 90, minWidth: 90, maxWidth: 90, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 600, color: '#0ea5e9', fontSize: 12 }}>
                                                    {formatCompactCurrency(totalGst)}
                                                </span>
                                            </td>

                                            {/* Grand Total */}
                                            <td
                                                title={fmt(inv.total_amount)}
                                                style={{ padding: '9px 14px', width: 110, minWidth: 110, maxWidth: 110, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                <span style={{ fontWeight: 700, color: '#0f172a', fontSize: 13 }}>
                                                    {formatCompactCurrency(inv.total_amount)}
                                                </span>
                                            </td>

                                            {/* Payment Status */}
                                            <td style={{ padding: '9px 14px' }}>
                                                {getStatusBadge(resolvedStatus)}
                                            </td>

                                            {/* Available Actions */}
                                            <td style={{ padding: '9px 14px', textAlign: 'center', position: 'relative' }}>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                                                    {/* 1. Quick Action: View Invoice Details (GET /invoices/{id}) */}
                                                    <button
                                                        id={`btn-view-${invId}`}
                                                        type="button"
                                                        onClick={() => handleOpenDetail(inv)}
                                                        title="View Invoice Details"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#ffffff',
                                                            color: '#4f46e5',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                    >
                                                        <BsEyeFill size={13} />
                                                    </button>

                                                    {/* 2. Quick Action: Preview & Print Invoice (GET /invoices/{id}/pdf) */}
                                                    <button
                                                        id={`btn-preview-print-${invId}`}
                                                        type="button"
                                                        onClick={() => openPdfPreviewModal(inv, 'invoice')}
                                                        title="Preview & Print Invoice"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#ffffff',
                                                            color: '#2563eb',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                    >
                                                        <BsPrinter size={13} />
                                                    </button>

                                                    {/* 3. Quick Action: Send via WhatsApp (POST /invoices/{id}/whatsapp) */}
                                                    <button
                                                        id={`btn-whatsapp-${invId}`}
                                                        type="button"
                                                        onClick={() => handleOpenWhatsAppModal(inv)}
                                                        title="Send Invoice via WhatsApp"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#ffffff',
                                                            color: '#059669',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'all 0.15s ease',
                                                        }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                    >
                                                        <BsWhatsapp size={13} />
                                                    </button>

                                                    {/* 4. More Actions Dropdown Menu (Three Dots) */}
                                                    <div className="action-dropdown-wrap" style={{ position: 'relative', display: 'inline-block' }}>
                                                        <button
                                                            id={`btn-more-${invId}`}
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (openActionMenuId === invId) {
                                                                    closeActionMenu();
                                                                } else {
                                                                    setOpenActionMenuId(invId);
                                                                    setActionMenuAnchor(e.currentTarget);
                                                                }
                                                            }}
                                                            title="More Actions"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: openActionMenuId === invId ? '#f1f5f9' : '#ffffff',
                                                                color: '#475569',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease',
                                                            }}
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = openActionMenuId === invId ? '#f1f5f9' : '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsThreeDotsVertical size={13} />
                                                        </button>

                                                        <BillingActionMenu
                                                            isOpen={openActionMenuId === invId}
                                                            anchorEl={actionMenuAnchor}
                                                            onClose={closeActionMenu}
                                                            minWidth={230}
                                                        >
                                                                <div style={{ padding: '6px 14px', fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                                                                    Documents &amp; Prints
                                                                </div>

                                                                <button
                                                                    id={`btn-download-pdf-${invId}`}
                                                                    onClick={() => { closeActionMenu(); handleDownload(invId, 'invoice', invNumber); }}
                                                                    disabled={downloadingId === invId}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsFileEarmarkPdf size={14} color="#059669" />
                                                                    <span>Download Tax Invoice (PDF)</span>
                                                                </button>

                                                                <button
                                                                    id={`btn-download-bill-${invId}`}
                                                                    onClick={() => { closeActionMenu(); handleDownload(invId, 'bill', invNumber); }}
                                                                    disabled={downloadingId === invId}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsReceiptCutoff size={14} color="#16a34a" />
                                                                    <span>Download Retail Bill</span>
                                                                </button>

                                                                <button
                                                                    id={`btn-thermal-${invId}`}
                                                                    onClick={() => { closeActionMenu(); openThermalModal(inv); }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsSliders size={14} color="#d97706" />
                                                                    <span>Thermal Bill (80mm)</span>
                                                                </button>

                                                                <button
                                                                    id={`btn-async-${invId}`}
                                                                    onClick={() => { closeActionMenu(); handleGenerateAsync(invId); }}
                                                                    disabled={asyncLoadingId === invId}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#334155',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsLightningChargeFill size={14} color="#6366f1" />
                                                                    <span>Generate Async Task</span>
                                                                </button>

                                                                <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                                                                <div style={{ padding: '6px 14px', fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                                                                    Adjustments
                                                                </div>

                                                                <button
                                                                    id={`btn-return-${invId}`}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        navigate(`/billing/returns?invoice_id=${inv.id}&invoice_number=${encodeURIComponent(invNumber)}&customer=${encodeURIComponent(inv.customer_name || inv.customer || '')}&amount=${inv.total_amount || 0}&action=return`);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#b45309',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#fffbeb'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsArrowReturnLeft size={14} color="#b45309" />
                                                                    <span>Create Return / RMA</span>
                                                                </button>

                                                                <button
                                                                    id={`btn-creditnote-${invId}`}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        navigate(`/billing/credit-notes?invoice_id=${inv.id}&invoice_number=${encodeURIComponent(invNumber)}&customer=${encodeURIComponent(inv.customer_name || inv.customer || '')}&amount=${inv.total_amount || 0}&action=credit_note`);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#7e22ce',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#faf5ff'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsReceiptCutoff size={14} color="#7e22ce" />
                                                                    <span>Issue Credit Note</span>
                                                                </button>

                                                                <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                                                                <div style={{ padding: '6px 14px', fontSize: 10, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                                                                    Payments &amp; Collections
                                                                </div>

                                                                <button
                                                                    id={`btn-record-pay-${invId}`}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        handleOpenPaymentModal(inv);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#059669',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#f0fdf4'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsCreditCard size={14} color="#059669" />
                                                                    <span>Record Payment Tender</span>
                                                                </button>

                                                                <button
                                                                    id={`btn-qr-${invId}`}
                                                                    onClick={() => {
                                                                        closeActionMenu();
                                                                        handleOpenQrModal(inv);
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: 10,
                                                                        padding: '8px 14px',
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        fontSize: 12,
                                                                        color: '#4f46e5',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                    onMouseEnter={(e) => e.currentTarget.style.background = '#eef2ff'}
                                                                    onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                >
                                                                    <BsQrCode size={14} color="#4f46e5" />
                                                                    <span>Generate Payment QR</span>
                                                                </button>

                                                                {inv.status !== 'cancelled' && inv.status !== 'void' && (
                                                                    <>
                                                                        <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />
                                                                        <button
                                                                            id={`btn-void-${invId}`}
                                                                            onClick={() => { closeActionMenu(); openVoidModal(inv); }}
                                                                            style={{
                                                                                width: '100%',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: 10,
                                                                                padding: '8px 14px',
                                                                                background: 'none',
                                                                                border: 'none',
                                                                                fontSize: 12,
                                                                                color: '#dc2626',
                                                                                cursor: 'pointer',
                                                                                textAlign: 'left',
                                                                                fontWeight: 600,
                                                                            }}
                                                                            onMouseEnter={(e) => e.currentTarget.style.background = '#fef2f2'}
                                                                            onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                                                        >
                                                                            <BsTrash size={14} color="#dc2626" />
                                                                            <span>Void / Cancel Invoice</span>
                                                                        </button>
                                                                    </>
                                                                )}
                                                        </BillingActionMenu>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Standardized Pagination Controls */}
                <BillingPagination
                    page={page}
                    pageSize={pageSize}
                    totalCount={filteredInvoices.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                />
            </div>

            {/* =================================================================
               MODAL 1: CREATE INVOICE (POST /api/v1/invoices)
               ================================================================= */}
            {showCreateModal && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowCreateModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => {
                            e.stopPropagation();
                            if (!e.target.closest('.modal-custom-dropdown-wrap')) {
                                setActiveModalDropdown(null);
                            }
                        }}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 940,
                            maxHeight: '92vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Modal Header */}
                        <div
                            style={{
                                padding: '16px 24px',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#eef2ff', color: '#4f46e5', padding: 8, borderRadius: 8 }}>
                                    <BsFileEarmarkText size={20} />
                                </div>
                                <div>
                                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                                        Create Tax Invoice
                                    </h2>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                        Generates compliant GST tax invoice with line items &amp; payments
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowCreateModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {/* Modal Scrollable Form */}
                        <form onSubmit={handleCreateInvoiceSubmit} noValidate style={{ padding: '18px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {createError && (
                                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '10px 14px', borderRadius: 8, color: '#b91c1c', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <BsExclamationTriangleFill size={14} />
                                    <span>{createError}</span>
                                </div>
                            )}

                            {/* Section 1: Customer Details */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                                {/* Customer Selector (Searchable dropdown + Inline Quick Add) */}
                                <div className="modal-custom-dropdown-wrap" style={{ position: 'relative' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                        <label style={{ fontSize: 12, fontWeight: 600, color: '#334155', margin: 0 }}>
                                            Customer (Optional)
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowQuickAddCustomer(prev => !prev);
                                                setQuickCustError('');
                                                setActiveModalDropdown(null);
                                            }}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                padding: 0,
                                                fontSize: 11.5,
                                                fontWeight: 600,
                                                color: '#4f46e5',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {showQuickAddCustomer ? 'Cancel New Customer' : '+ New Customer'}
                                        </button>
                                    </div>

                                    {!showQuickAddCustomer ? (
                                        <>
                                            <button
                                                id="modal-customer-select"
                                                type="button"
                                                aria-haspopup="listbox"
                                                aria-expanded={activeModalDropdown === 'customer'}
                                                onClick={() => {
                                                    const opening = activeModalDropdown !== 'customer';
                                                    setActiveModalDropdown(opening ? 'customer' : null);
                                                    if (opening) setCustomerSearchTerm('');
                                                }}
                                                style={{
                                                    width: '100%',
                                                    padding: '8px 12px',
                                                    fontSize: 13,
                                                    borderRadius: 8,
                                                    border: `1px solid ${activeModalDropdown === 'customer' ? '#4f46e5' : '#cbd5e1'}`,
                                                    background: '#ffffff',
                                                    color: '#0f172a',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: 8,
                                                    cursor: 'pointer',
                                                    textAlign: 'left',
                                                    boxSizing: 'border-box',
                                                }}
                                            >
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {(() => {
                                                        if (!newInvoiceData.customer_id) return 'Walk-in Customer (None)';
                                                        const c = availableCustomers.find(x => Number(x.id) === Number(newInvoiceData.customer_id));
if (!c) return 'Unknown Customer';
const nm = c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Unknown Customer';
                                                        return `${nm}${c.phone ? ` (${c.phone})` : ''}`;
                                                    })()}
                                                </span>
                                                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0, color: '#64748b', transform: activeModalDropdown === 'customer' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}>
                                                    <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            </button>
                                            {activeModalDropdown === 'customer' && (() => {
                                                const q = customerSearchTerm.trim().toLowerCase();
                                                const filteredCustomers = q
                                                    ? availableCustomers.filter((c) => {
                                                        const nm = (c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim()).toLowerCase();
                                                        const ph = String(c.phone || c.mobile || '').toLowerCase();
                                                        return nm.includes(q) || ph.includes(q);
                                                    })
                                                    : availableCustomers;
                                                const trimmedRaw = customerSearchTerm.trim();
                                                const isDigits = /^\d+$/.test(trimmedRaw);
                                                return (
                                                    <div
                                                        role="listbox"
                                                        style={{
                                                            position: 'absolute',
                                                            top: 'calc(100% + 4px)',
                                                            left: 0,
                                                            right: 0,
                                                            background: '#ffffff',
                                                            border: '1px solid #cbd5e1',
                                                            borderRadius: 8,
                                                            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.16)',
                                                            padding: 6,
                                                            zIndex: 80,
                                                        }}
                                                    >
                                                        <input
                                                            type="text"
                                                            autoFocus
                                                            placeholder="Search customer by name or phone..."
                                                            value={customerSearchTerm}
                                                            onChange={(e) => setCustomerSearchTerm(e.target.value)}
                                                            onClick={(e) => e.stopPropagation()}
                                                            style={{
                                                                width: '100%',
                                                                padding: '6px 10px',
                                                                fontSize: 12.5,
                                                                borderRadius: 6,
                                                                border: '1px solid #cbd5e1',
                                                                marginBottom: 6,
                                                                outline: 'none',
                                                                boxSizing: 'border-box',
                                                            }}
                                                        />
                                                        <div className="custom-scrollbar" style={{ maxHeight: 170, overflowY: 'auto' }}>
                                                            <button
                                                                type="button"
                                                                role="option"
                                                                aria-selected={!newInvoiceData.customer_id}
                                                                onClick={() => {
                                                                    setNewInvoiceData({ ...newInvoiceData, customer_id: null });
                                                                    setActiveModalDropdown(null);
                                                                }}
                                                                style={{
                                                                    width: '100%',
                                                                    textAlign: 'left',
                                                                    padding: '7px 10px',
                                                                    borderRadius: 6,
                                                                    border: 'none',
                                                                    background: !newInvoiceData.customer_id ? '#eef2ff' : 'transparent',
                                                                    color: !newInvoiceData.customer_id ? '#4338ca' : '#334155',
                                                                    fontSize: 13,
                                                                    fontWeight: !newInvoiceData.customer_id ? 700 : 500,
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                Walk-in Customer (None)
                                                            </button>
                                                            {filteredCustomers.length === 0 ? (
                                                                <div style={{ padding: '8px 10px', fontSize: 12, color: '#64748b' }}>
                                                                    No matching customer found.
                                                                </div>
                                                            ) : (
                                                                filteredCustomers.map(c => {
                                                                    const label = `${c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Unknown Customer'}${c.phone ? ` (${c.phone})` : ''}`;
                                                                    const isSelected = Number(newInvoiceData.customer_id) === Number(c.id);
                                                                    return (
                                                                        <button
                                                                            key={c.id}
                                                                            type="button"
                                                                            role="option"
                                                                            aria-selected={isSelected}
                                                                            onClick={() => {
                                                                                setNewInvoiceData({ ...newInvoiceData, customer_id: Number(c.id) });
                                                                                setActiveModalDropdown(null);
                                                                            }}
                                                                            style={{
                                                                                width: '100%',
                                                                                textAlign: 'left',
                                                                                padding: '7px 10px',
                                                                                borderRadius: 6,
                                                                                border: 'none',
                                                                                background: isSelected ? '#eef2ff' : 'transparent',
                                                                                color: isSelected ? '#4338ca' : '#334155',
                                                                                fontSize: 13,
                                                                                fontWeight: isSelected ? 700 : 500,
                                                                                cursor: 'pointer',
                                                                                overflow: 'hidden',
                                                                                textOverflow: 'ellipsis',
                                                                                whiteSpace: 'nowrap',
                                                                            }}
                                                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                                                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                                                                        >
                                                                            {label}
                                                                        </button>
                                                                    );
                                                                })
                                                            )}
                                                        </div>
                                                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 5, marginTop: 4 }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setQuickCustForm({
                                                                        name: !isDigits ? trimmedRaw : '',
                                                                        phone: isDigits ? trimmedRaw.slice(0, 10) : '',
                                                                        address: 'Store Walk-in',
                                                                    });
                                                                    setQuickCustError('');
                                                                    setQuickCustMissing({});
                                                                    setActiveModalDropdown(null);
                                                                    setShowQuickAddCustomer(true);
                                                                }}
                                                                style={{
                                                                    width: '100%',
                                                                    textAlign: 'left',
                                                                    padding: '7px 10px',
                                                                    borderRadius: 6,
                                                                    border: 'none',
                                                                    background: '#eef2ff',
                                                                    color: '#4338ca',
                                                                    fontSize: 12.5,
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                + Add New Customer{trimmedRaw ? ` "${trimmedRaw}"` : ''}
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </>
                                    ) : (
                                        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: 10 }}>
                                            {quickCustError && (
                                                <div style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 600, marginBottom: 6 }}>
                                                    {quickCustError}
                                                </div>
                                            )}
                                            <div className="bgst-grid-2" style={{ gap: 6, marginBottom: 6 }}>
                                                <input
                                                    type="text"
                                                    placeholder="Customer Name *"
                                                    value={quickCustForm.name}
                                                    onChange={(e) => {
                                                        setQuickCustForm(prev => ({ ...prev, name: e.target.value }));
                                                        if (e.target.value.trim().length >= 2 && /^[6-9]\d{9}$/.test(quickCustForm.phone.replace(/\D/g, '').slice(0, 10)) && quickCustForm.address.trim().length >= 3) setQuickCustError('');
                                                    }}
                                                    style={{ padding: '6px 8px', fontSize: 12, borderRadius: 6, border: quickCustMissing.name && quickCustForm.name.trim().length < 2 ? '1px solid #ef4444' : '1px solid #cbd5e1', boxShadow: quickCustMissing.name && quickCustForm.name.trim().length < 2 ? '0 0 0 1px #ef4444' : 'none', outline: 'none' }}
                                                />
                                                <input
                                                    type="text"
                                                    placeholder="10-digit Mobile *"
                                                    value={quickCustForm.phone}
                                                    maxLength={10}
                                                    onChange={(e) => {
                                                        const cleanedPhone = e.target.value.replace(/\D/g, '').slice(0, 10);
                                                        setQuickCustForm(prev => ({ ...prev, phone: cleanedPhone }));
                                                        if (quickCustForm.name.trim().length >= 2 && /^[6-9]\d{9}$/.test(cleanedPhone) && quickCustForm.address.trim().length >= 3) setQuickCustError('');
                                                    }}
                                                    style={{ padding: '6px 8px', fontSize: 12, borderRadius: 6, border: quickCustMissing.phone && !/^[6-9]\d{9}$/.test(quickCustForm.phone.replace(/\D/g, '').slice(0, 10)) ? '1px solid #ef4444' : '1px solid #cbd5e1', boxShadow: quickCustMissing.phone && !/^[6-9]\d{9}$/.test(quickCustForm.phone.replace(/\D/g, '').slice(0, 10)) ? '0 0 0 1px #ef4444' : 'none', outline: 'none' }}
                                                />
                                            </div>
                                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                                <input
                                                    type="text"
                                                    placeholder="City / Address *"
                                                    value={quickCustForm.address}
                                                    onChange={(e) => {
                                                        setQuickCustForm(prev => ({ ...prev, address: e.target.value }));
                                                        if (quickCustForm.name.trim().length >= 2 && /^[6-9]\d{9}$/.test(quickCustForm.phone.replace(/\D/g, '').slice(0, 10)) && e.target.value.trim().length >= 3) setQuickCustError('');
                                                    }}
                                                    style={{ flex: 1, padding: '6px 8px', fontSize: 12, borderRadius: 6, border: quickCustMissing.address && quickCustForm.address.trim().length < 3 ? '1px solid #ef4444' : '1px solid #cbd5e1', boxShadow: quickCustMissing.address && quickCustForm.address.trim().length < 3 ? '0 0 0 1px #ef4444' : 'none', outline: 'none' }}
                                                />
                                                <button
                                                    type="button"
                                                    disabled={quickCustLoading}
                                                    onClick={handleQuickCreateCustomer}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 6,
                                                        border: 'none',
                                                        background: '#4f46e5',
                                                        color: '#fff',
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        cursor: quickCustLoading ? 'not-allowed' : 'pointer',
                                                        opacity: quickCustLoading ? 0.7 : 1,
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {quickCustLoading ? 'Saving...' : 'Save & Select'}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Section 2: Line Items Management */}
                            <div style={{ border: createMissing.items ? '1px solid #ef4444' : '1px solid #e2e8f0', boxShadow: createMissing.items ? '0 0 0 1px #ef4444' : 'none', borderRadius: 12, padding: 14, background: '#f8fafc' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                                    <div>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <BsListUl size={14} color="#4f46e5" />
                                            Invoice Line Items ({newInvoiceData.items.length})
                                        </span>
                                        <span style={{ fontSize: 11, color: '#64748b' }}>
                                            Select products and adjust quantities
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        {liveCart && liveCart.items && liveCart.items.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={handlePopulateFromCart}
                                                style={{
                                                    background: '#eef2ff',
                                                    border: '1px solid #c7d2fe',
                                                    borderRadius: 6,
                                                    padding: '4px 10px',
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    color: '#4f46e5',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Import POS Cart
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            id="add-item-row-btn"
                                            onClick={() => {
                                                const defaultProd = availableProducts[0];
                                                const newItem = {
                                                    product_id: defaultProd?.id || 1,
                                                    variant_id: null,
                                                    quantity: 1,
                                                    unit_price: Number(defaultProd?.price || defaultProd?.selling_price || 100),
                                                    discount: 0
                                                };
                                                updateItemsAndAutoSyncPayments([...newInvoiceData.items, newItem]);
                                                if (defaultProd?.id) fetchVariantsForProduct(defaultProd.id, { force: true });
                                            }}
                                            style={{
                                                background: '#fff',
                                                border: '1px solid #cbd5e1',
                                                borderRadius: 6,
                                                padding: '4px 10px',
                                                fontSize: 12,
                                                fontWeight: 600,
                                                color: '#4f46e5',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            + Add Item
                                        </button>
                                    </div>
                                </div>

                                <div className="bgst-lineitems-scroll">
                                <div className="bgst-lineitems-min">
                                <div style={{ display: 'grid', gridTemplateColumns: '2.25fr 72px 98px 86px 105px 28px', gap: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: '#64748b' }}>
                                    <span>Product &amp; Variant <span style={{ color: '#ef4444' }}>*</span></span>
                                    <span>Qty <span style={{ color: '#ef4444' }}>*</span></span>
                                    <span>Unit Price (₹)</span>
                                    <span>Discount (₹)</span>
                                    <span>Line Total (₹)</span>
                                    <span></span>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {newInvoiceData.items.map((item, itIdx) => {
                                        const rate = getProductTaxRate(item.product_id);
                                        const taxable = Math.max(0, (Number(item.quantity || 1) * Number(item.unit_price || 0)) - Number(item.discount || 0));
                                        const lineGst = (taxable * rate) / 100;
                                        const lineTotal = taxable + lineGst;
                                        const productDropdownKey = `product-${itIdx}`;
                                        const variantDropdownKey = `variant-${itIdx}`;
                                        const selectedProd = availableProducts.find(x => Number(x.id) === Number(item.product_id));
                                        const prodVariants = variantsByProduct[Number(item.product_id)] || [];
                                        const isLoadingVars = Boolean(loadingVariantsMap[Number(item.product_id)]);
                                        const selectedVariant = prodVariants.find(v => Number(v.id) === Number(item.variant_id));
                                        const hasVariants = prodVariants.length > 0;
                                        return (
                                            <div
                                                key={itIdx}
                                                style={{
                                                    display: 'grid',
                                                    gridTemplateColumns: '2.25fr 72px 98px 86px 105px 28px',
                                                    gap: 8,
                                                    alignItems: 'center',
                                                    background: '#fff',
                                                    padding: '8px 10px',
                                                    borderRadius: 8,
                                                    border: '1px solid #e2e8f0',
                                                }}
                                            >
                                                {/* Product + Conditional Variant (shown ONLY when product has backend variants) */}
                                                <div style={{ minWidth: 0 }}>
                                                    <div
                                                        style={{
                                                            display: 'grid',
                                                            gridTemplateColumns: hasVariants ? '1.15fr 1fr' : '1fr',
                                                            gap: 6,
                                                            alignItems: 'center',
                                                            minWidth: 0,
                                                        }}
                                                    >
                                                        {/* Product Selector (Custom bounded dropdown) */}
                                                        {availableProducts.length > 0 ? (
                                                            <div className="modal-custom-dropdown-wrap" style={{ position: 'relative', minWidth: 0 }}>
                                                                <button
                                                                    ref={el => { productBtnRefs.current[itIdx] = el; }}
                                                                    type="button"
                                                                    aria-haspopup="listbox"
                                                                    aria-expanded={activeModalDropdown === productDropdownKey}
                                                                    onClick={() => {
                                                                        const opening = activeModalDropdown !== productDropdownKey;
                                                                        setActiveModalDropdown(opening ? productDropdownKey : null);
                                                                        if (opening) setProductSearchTerm('');
                                                                    }}
                                                                    style={{
                                                                        width: '100%',
                                                                        fontSize: 12,
                                                                        padding: '6px 8px',
                                                                        borderRadius: 6,
                                                                        border: `1px solid ${activeModalDropdown === productDropdownKey ? '#4f46e5' : '#cbd5e1'}`,
                                                                        background: '#ffffff',
                                                                        color: '#0f172a',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'space-between',
                                                                        gap: 6,
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                        boxSizing: 'border-box',
                                                                    }}
                                                                >
                                                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                        {selectedProd
                                                                            ? `${selectedProd.name} (₹${selectedProd.price || selectedProd.selling_price || 0})`
                                                                            : 'Unknown Product'}
                                                                    </span>
                                                                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0, color: '#64748b', transform: activeModalDropdown === productDropdownKey ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}>
                                                                        <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                                                    </svg>
                                                                </button>
                                                                <PortalListbox
                                                                    anchorRef={productBtnRefs}
                                                                    anchorKey={itIdx}
                                                                    open={activeModalDropdown === productDropdownKey}
                                                                    maxHeight={260}
                                                                    minWidth={260}
                                                                    maxWidth={340}
                                                                >
                                                                    {(() => {
                                                                        const q = productSearchTerm.trim().toLowerCase();
                                                                        const filtered = q
                                                                            ? availableProducts.filter(p =>
                                                                                String(p.name || '').toLowerCase().includes(q) ||
                                                                                String(p.sku || '').toLowerCase().includes(q))
                                                                            : availableProducts;
                                                                        return (
                                                                            <>
                                                                                <div style={{ padding: '3px 4px 6px', position: 'sticky', top: 0, background: '#ffffff', zIndex: 1 }}>
                                                                                    <input
                                                                                        type="text"
                                                                                        value={productSearchTerm}
                                                                                        onChange={(e) => setProductSearchTerm(e.target.value)}
                                                                                        placeholder="Search products..."
                                                                                        autoFocus
                                                                                        style={{ width: '100%', fontSize: 12, padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', boxSizing: 'border-box', outline: 'none' }}
                                                                                    />
                                                                                </div>
                                                                                {filtered.length === 0 ? (
                                                                                    <div style={{ padding: '10px 9px', fontSize: 12, color: '#94a3b8' }}>
                                                                                        No in-stock products found
                                                                                    </div>
                                                                                ) : filtered.map(p => {
                                                                                    const isSelected = Number(item.product_id) === Number(p.id);
                                                                                    const stockVal = Number(p.available_stock ?? p.stock ?? 0);
                                                                                    const pLabel = `${p.name} (₹${p.price || p.selling_price || 0})`;
                                                                                    return (
                                                                                        <button
                                                                                            key={p.id}
                                                                                            type="button"
                                                                                            role="option"
                                                                                            aria-selected={isSelected}
                                                                                            title={`${pLabel} — ${stockVal} in stock`}
                                                                                            onClick={() => {
                                                                                                const updated = [...newInvoiceData.items];
                                                                                                updated[itIdx].product_id = Number(p.id);
                                                                                                updated[itIdx].variant_id = null;
                                                                                                if (p.price != null || p.selling_price != null) {
                                                                                                    updated[itIdx].unit_price = Number(p.price || p.selling_price || 0);
                                                                                                }
                                                                                                updateItemsAndAutoSyncPayments(updated);
                                                                                                setActiveModalDropdown(null);
                                                                                                fetchVariantsForProduct(p.id, { force: true });
                                                                                            }}
                                                                                            style={{
                                                                                                width: '100%',
                                                                                                display: 'flex',
                                                                                                alignItems: 'center',
                                                                                                justifyContent: 'space-between',
                                                                                                gap: 8,
                                                                                                textAlign: 'left',
                                                                                                padding: '6px 9px',
                                                                                                borderRadius: 6,
                                                                                                border: 'none',
                                                                                                background: isSelected ? '#eef2ff' : 'transparent',
                                                                                                color: isSelected ? '#4338ca' : '#334155',
                                                                                                fontSize: 12,
                                                                                                fontWeight: isSelected ? 700 : 500,
                                                                                                cursor: 'pointer',
                                                                                            }}
                                                                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                                                                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                                                                                        >
                                                                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                                                {pLabel}
                                                                                            </span>
                                                                                            <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 600, color: stockVal > 0 ? '#059669' : '#dc2626' }}>
                                                                                                {stockVal} in stock
                                                                                            </span>
                                                                                        </button>
                                                                                    );
                                                                                })}
                                                                            </>
                                                                        );
                                                                    })()}
                                                                </PortalListbox>
                                                            </div>
                                                        ) : (
                                                            <div
                                                                style={{
                                                                    width: '100%',
                                                                    fontSize: 12,
                                                                    padding: '6px 8px',
                                                                    borderRadius: 6,
                                                                    border: '1px dashed #cbd5e1',
                                                                    background: '#f8fafc',
                                                                    color: '#94a3b8',
                                                                    boxSizing: 'border-box',
                                                                    overflow: 'hidden',
                                                                    textOverflow: 'ellipsis',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                                title="No products available in the selected store"
                                                            >
                                                                No products available in this store
                                                            </div>
                                                        )}

                                                        {/* Variant Dropdown: ONLY shown when selected product has live backend variants */}
                                                        {hasVariants && (
                                                            <div className="modal-custom-dropdown-wrap" style={{ position: 'relative', minWidth: 0 }}>
                                                                <button
                                                                    ref={el => { variantBtnRefs.current[itIdx] = el; }}
                                                                    type="button"
                                                                    aria-haspopup="listbox"
                                                                    aria-expanded={activeModalDropdown === variantDropdownKey}
                                                                    onClick={() => {
                                                                        const opening = activeModalDropdown !== variantDropdownKey;
                                                                        setActiveModalDropdown(opening ? variantDropdownKey : null);
                                                                        if (opening) {
                                                                            fetchVariantsForProduct(item.product_id, { force: true });
                                                                        }
                                                                    }}
                                                                    title={selectedVariant
                                                                        ? `${selectedVariant.variant_name || selectedVariant.sku}`
                                                                        : 'Select Variant'}
                                                                    style={{
                                                                        width: '100%',
                                                                        fontSize: 12,
                                                                        padding: '6px 8px',
                                                                        borderRadius: 6,
                                                                        border: `1px solid ${activeModalDropdown === variantDropdownKey ? '#4f46e5' : '#cbd5e1'}`,
                                                                        background: '#ffffff',
                                                                        color: selectedVariant ? '#0f172a' : '#64748b',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'space-between',
                                                                        gap: 6,
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                        boxSizing: 'border-box',
                                                                        fontWeight: selectedVariant ? 500 : 400,
                                                                    }}
                                                                >
                                                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                        {selectedVariant
                                                                            ? (selectedVariant.variant_name || selectedVariant.sku || 'Variant')
                                                                            : 'Select Variant'}
                                                                    </span>
                                                                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0, color: '#64748b', transform: activeModalDropdown === variantDropdownKey ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}>
                                                                        <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                                                    </svg>
                                                                </button>
                                                                <PortalListbox
                                                                    anchorRef={variantBtnRefs}
                                                                    anchorKey={itIdx}
                                                                    open={activeModalDropdown === variantDropdownKey}
                                                                    maxHeight={210}
                                                                    minWidth={230}
                                                                    maxWidth={320}
                                                                >
                                                                        <button
                                                                            type="button"
                                                                            role="option"
                                                                            aria-selected={!item.variant_id}
                                                                            onClick={() => {
                                                                                const updated = [...newInvoiceData.items];
                                                                                updated[itIdx].variant_id = null;
                                                                                if (selectedProd) {
                                                                                    updated[itIdx].unit_price = Number(selectedProd.price || selectedProd.selling_price || 0);
                                                                                }
                                                                                updateItemsAndAutoSyncPayments(updated);
                                                                                setActiveModalDropdown(null);
                                                                            }}
                                                                            style={{
                                                                                width: '100%',
                                                                                textAlign: 'left',
                                                                                padding: '6px 9px',
                                                                                borderRadius: 6,
                                                                                border: 'none',
                                                                                background: !item.variant_id ? '#eef2ff' : 'transparent',
                                                                                color: !item.variant_id ? '#4338ca' : '#64748b',
                                                                                fontSize: 12,
                                                                                fontWeight: !item.variant_id ? 700 : 500,
                                                                                cursor: 'pointer',
                                                                            }}
                                                                            onMouseEnter={e => { if (item.variant_id) e.currentTarget.style.background = '#f8fafc'; }}
                                                                            onMouseLeave={e => { if (item.variant_id) e.currentTarget.style.background = 'transparent'; }}
                                                                        >
                                                                            Base Product (No Variant)
                                                                        </button>
                                                                        {prodVariants.map(v => {
                                                                            const isVarSelected = Number(item.variant_id) === Number(v.id);
                                                                            const vPrice = resolveVariantPrice(v, selectedProd);
                                                                            const meta = [v.size, v.color, v.sku].filter(Boolean).join(' · ');
                                                                            const vName = v.variant_name || 'Variant';
                                                                            return (
                                                                                <button
                                                                                    key={v.id}
                                                                                    type="button"
                                                                                    role="option"
                                                                                    aria-selected={isVarSelected}
                                                                                    title={`${vName}${meta ? ` (${meta})` : ''} — ₹${vPrice}`}
                                                                                    onClick={() => {
                                                                                        const updated = [...newInvoiceData.items];
                                                                                        updated[itIdx].variant_id = Number(v.id);
                                                                                        updated[itIdx].unit_price = vPrice;
                                                                                        updateItemsAndAutoSyncPayments(updated);
                                                                                        setActiveModalDropdown(null);
                                                                                    }}
                                                                                    style={{
                                                                                        width: '100%',
                                                                                        textAlign: 'left',
                                                                                        padding: '6px 9px',
                                                                                        borderRadius: 6,
                                                                                        border: 'none',
                                                                                        background: isVarSelected ? '#eef2ff' : 'transparent',
                                                                                        color: isVarSelected ? '#4338ca' : '#334155',
                                                                                        fontSize: 12,
                                                                                        fontWeight: isVarSelected ? 700 : 500,
                                                                                        cursor: 'pointer',
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        justifyContent: 'space-between',
                                                                                        gap: 8,
                                                                                    }}
                                                                                    onMouseEnter={e => { if (!isVarSelected) e.currentTarget.style.background = '#f8fafc'; }}
                                                                                    onMouseLeave={e => { if (!isVarSelected) e.currentTarget.style.background = 'transparent'; }}
                                                                                >
                                                                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                                        {vName}{meta ? ` (${meta})` : ''}
                                                                                    </span>
                                                                                    <span style={{ flexShrink: 0, fontWeight: 700, color: '#059669' }}>
                                                                                        ₹{vPrice}
                                                                                    </span>
                                                                                </button>
                                                                            );
                                                                        })}
                                                                </PortalListbox>
                                                            </div>
                                                        )}
                                                    </div>
                                                    {isLoadingVars && !hasVariants && (
                                                        <div style={{ fontSize: 10, color: '#6366f1', marginTop: 2 }}>
                                                            Checking variants...
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Quantity */}
                                                <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    value={item.quantity}
                                                    onChange={(e) => {
                                                        const updated = [...newInvoiceData.items];
                                                        // Allow empty while typing so the field can be cleared and replaced;
                                                        // clamping to >= 1 on every keystroke made clearing snap back to 1 (e.g. 1 + "5" became 15)
                                                        updated[itIdx].quantity = e.target.value === '' ? '' : Math.max(1, Number(e.target.value));
                                                        updateItemsAndAutoSyncPayments(updated);
                                                    }}
                                                    onBlur={() => {
                                                        if (!(Number(item.quantity) >= 1)) {
                                                            const updated = [...newInvoiceData.items];
                                                            updated[itIdx].quantity = 1;
                                                            updateItemsAndAutoSyncPayments(updated);
                                                        }
                                                    }}
                                                    placeholder="Qty"
                                                    style={{ fontSize: 12, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                                                />

                                                {/* Fixed Unit Price (Read-only, no up/down spinners) */}
                                                <input
                                                    type="text"
                                                    readOnly
                                                    tabIndex={-1}
                                                    aria-label="Unit Price"
                                                    value={`₹${Number(item.unit_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                                    style={{
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        padding: '6px 8px',
                                                        borderRadius: 6,
                                                        border: '1px solid #e2e8f0',
                                                        background: '#f8fafc',
                                                        color: '#334155',
                                                        cursor: 'default',
                                                        outline: 'none',
                                                    }}
                                                />

                                                {/* Discount */}
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={item.discount}
                                                    onChange={(e) => {
                                                        const updated = [...newInvoiceData.items];
                                                        updated[itIdx].discount = Math.max(0, Number(e.target.value));
                                                        updateItemsAndAutoSyncPayments(updated);
                                                    }}
                                                    placeholder="Disc"
                                                    style={{ fontSize: 12, padding: '6px 8px', borderRadius: 4, border: '1px solid #cbd5e1' }}
                                                />

                                                {/* Line Total */}
                                                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', lineHeight: 1.2 }}>
                                                    ₹{lineTotal.toFixed(2)}
                                                    <div style={{ fontSize: 10, fontWeight: 500, color: '#64748b' }}>
                                                        (+{rate}% GST)
                                                    </div>
                                                </div>

                                                {/* Delete Item */}
                                                <div>
                                                    {newInvoiceData.items.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const updated = newInvoiceData.items.filter((_, i) => i !== itIdx);
                                                                updateItemsAndAutoSyncPayments(updated);
                                                            }}
                                                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}
                                                        >
                                                            <BsTrash size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                </div>
                                </div>
                            </div>

                            {/* Section 3: Split Payments Management */}
                            <div style={{ border: createMissing.payments ? '1px solid #ef4444' : '1px solid #e2e8f0', boxShadow: createMissing.payments ? '0 0 0 1px #ef4444' : 'none', borderRadius: 12, padding: 14, background: '#f8fafc' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                                    <div>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <BsCreditCard size={14} color="#4f46e5" />
                                            Payment Splits ({newInvoiceData.payments.length} / max 5)
                                        </span>
                                        <span style={{ fontSize: 11, color: '#64748b' }}>
                                            Accept cash, UPI, card, or wallet payments
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        {newInvoiceData.payments.length < 5 && (
                                            <button
                                                type="button"
                                                id="add-payment-split-btn"
                                                onClick={() => {
                                                    const paidSoFar = newInvoiceData.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
                                                    const remainingAmt = Math.max(0, Math.round((createTotals.grandTotal - paidSoFar) * 100) / 100);
                                                    setNewInvoiceData({
                                                        ...newInvoiceData,
                                                        payments: [
                                                            ...newInvoiceData.payments,
                                                            { payment_mode: 'upi', amount: remainingAmt, transaction_reference: '' },
                                                        ],
                                                    });
                                                }}
                                                style={{
                                                    background: '#fff',
                                                    border: '1px solid #cbd5e1',
                                                    borderRadius: 6,
                                                    padding: '4px 10px',
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    color: '#4f46e5',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                + Add Payment Split
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="bgst-lineitems-scroll">
                                <div className="bgst-lineitems-min">
                                <div style={{ display: 'grid', gridTemplateColumns: '140px 140px 1fr 36px', gap: 10, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: '#64748b' }}>
                                    <span>Payment Mode <span style={{ color: '#ef4444' }}>*</span></span>
                                    <span>Amount (₹) <span style={{ color: '#ef4444' }}>*</span></span>
                                    <span>Transaction Reference (Optional)</span>
                                    <span></span>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {newInvoiceData.payments.map((pay, pIdx) => (
                                        <div
                                            key={pIdx}
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns: '140px 140px 1fr 36px',
                                                gap: 10,
                                                alignItems: 'center',
                                                background: '#fff',
                                                padding: '8px 10px',
                                                borderRadius: 8,
                                                border: '1px solid #e2e8f0',
                                            }}
                                        >
                                            {(() => {
                                                const paymentModes = [
                                                    { value: 'cash', label: 'Cash' },
                                                    { value: 'upi', label: 'UPI' },
                                                    { value: 'card', label: 'Card' },
                                                    { value: 'credit_card', label: 'Credit Card' },
                                                    { value: 'debit_card', label: 'Debit Card' },
                                                    { value: 'wallet', label: 'Wallet' },
                                                    { value: 'qr', label: 'QR Code' },
                                                ];
                                                const paymentDropdownKey = `payment-${pIdx}`;
                                                const currentModeLabel = paymentModes.find(m => m.value === pay.payment_mode)?.label || pay.payment_mode;
                                                return (
                                                    <div className="modal-custom-dropdown-wrap" style={{ position: 'relative' }}>
                                                        <button
                                                            type="button"
                                                            aria-haspopup="listbox"
                                                            aria-expanded={activeModalDropdown === paymentDropdownKey}
                                                            onClick={() => setActiveModalDropdown(prev => prev === paymentDropdownKey ? null : paymentDropdownKey)}
                                                            style={{
                                                                width: '100%',
                                                                fontSize: 12,
                                                                padding: '7px 10px',
                                                                borderRadius: 6,
                                                                border: `1px solid ${activeModalDropdown === paymentDropdownKey ? '#4f46e5' : '#cbd5e1'}`,
                                                                background: '#ffffff',
                                                                color: '#0f172a',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: 6,
                                                                cursor: 'pointer',
                                                                textAlign: 'left',
                                                                boxSizing: 'border-box',
                                                            }}
                                                        >
                                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {currentModeLabel}
                                                            </span>
                                                            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0, color: '#64748b', transform: activeModalDropdown === paymentDropdownKey ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }}>
                                                                <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                                            </svg>
                                                        </button>
                                                        {activeModalDropdown === paymentDropdownKey && (
                                                            <div
                                                                role="listbox"
                                                                className="custom-scrollbar"
                                                                style={{
                                                                    position: 'absolute',
                                                                    bottom: 'calc(100% + 4px)',
                                                                    left: 0,
                                                                    right: 0,
                                                                    maxHeight: 190,
                                                                    overflowY: 'auto',
                                                                    background: '#ffffff',
                                                                    border: '1px solid #cbd5e1',
                                                                    borderRadius: 8,
                                                                    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.16)',
                                                                    padding: 4,
                                                                    zIndex: 80,
                                                                }}
                                                            >
                                                                {paymentModes.map(m => {
                                                                    const isSelected = pay.payment_mode === m.value;
                                                                    return (
                                                                        <button
                                                                            key={m.value}
                                                                            type="button"
                                                                            role="option"
                                                                            aria-selected={isSelected}
                                                                            onClick={() => {
                                                                                const updated = [...newInvoiceData.payments];
                                                                                updated[pIdx].payment_mode = m.value;
                                                                                setNewInvoiceData({ ...newInvoiceData, payments: updated });
                                                                                setActiveModalDropdown(null);
                                                                            }}
                                                                            style={{
                                                                                width: '100%',
                                                                                textAlign: 'left',
                                                                                padding: '6px 9px',
                                                                                borderRadius: 6,
                                                                                border: 'none',
                                                                                background: isSelected ? '#eef2ff' : 'transparent',
                                                                                color: isSelected ? '#4338ca' : '#334155',
                                                                                fontSize: 12,
                                                                                fontWeight: isSelected ? 700 : 500,
                                                                                cursor: 'pointer',
                                                                            }}
                                                                            onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                                                                            onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                                                                        >
                                                                            {m.label}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={pay.amount}
                                                onChange={(e) => {
                                                    const updated = [...newInvoiceData.payments];
                                                    updated[pIdx].amount = Number(e.target.value);
                                                    setNewInvoiceData({ ...newInvoiceData, payments: updated });
                                                }}
                                                placeholder="Amount"
                                                style={{ fontSize: 12, padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                                            />

                                            <input
                                                type="text"
                                                value={pay.transaction_reference || ''}
                                                onChange={(e) => {
                                                    const updated = [...newInvoiceData.payments];
                                                    updated[pIdx].transaction_reference = e.target.value;
                                                    setNewInvoiceData({ ...newInvoiceData, payments: updated });
                                                }}
                                                placeholder="e.g. UPI Ref / Card Last 4 / Cheque No"
                                                style={{ fontSize: 12, padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                                            />

                                            <div style={{ display: 'flex', justifyContent: 'center' }}>
                                                {newInvoiceData.payments.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const updated = newInvoiceData.payments.filter((_, i) => i !== pIdx);
                                                            setNewInvoiceData({ ...newInvoiceData, payments: updated });
                                                        }}
                                                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                                                    >
                                                        <BsTrash size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                </div>
                                </div>
                            </div>

                            {/* Section 4: Live Calculated Summary */}
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                                    gap: 10,
                                    background: '#f8fafc',
                                    padding: '12px 16px',
                                    borderRadius: 10,
                                    border: '1px solid #e2e8f0',
                                }}
                            >
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Items Subtotal</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 13 }}>₹{createTotals.itemsSubtotal.toFixed(2)}</p>
                                </div>
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Discount</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 13, color: '#ef4444' }}>-₹{createTotals.totalDiscount.toFixed(2)}</p>
                                </div>
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Taxable Amount</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 13, color: '#0ea5e9' }}>₹{createTotals.taxableAmount.toFixed(2)}</p>
                                </div>
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>GST</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 13, color: '#8b5cf6' }}>₹{createTotals.totalTax.toFixed(2)}</p>
                                </div>
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Order Total / Payable</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 800, fontSize: 15, color: '#4f46e5' }}>₹{createTotals.grandTotal.toFixed(2)}</p>
                                </div>
                                <div>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>Payments Tendered</span>
                                    <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 13, color: Math.abs(createTotals.paymentDifference) < 0.05 ? '#10b981' : '#f59e0b' }}>
                                        ₹{createTotals.totalPayments.toFixed(2)}
                                    </p>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="adm-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button
                                    id="submit-create-invoice-btn"
                                    type="submit"
                                    disabled={createLoading}
                                    className="adm-btn-primary"
                                    style={{
                                        background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                        padding: '10px 24px',
                                        fontSize: 13,
                                    }}
                                >
                                    {createLoading ? 'Generating Invoice…' : 'Generate & Issue Invoice'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL 2: INVOICE DETAILS & PREVIEW (GET /api/v1/invoices/{id})
               ================================================================= */}
            {showDetailModal && selectedInvoice && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowDetailModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 780,
                            maxHeight: '92vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '16px 22px',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#eef2ff', color: '#4f46e5', padding: 8, borderRadius: 8 }}>
                                    <BsFileEarmarkText size={20} />
                                </div>
                                <div>
                                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                                        Invoice {selectedInvoice.invoice_number || selectedInvoice.id}
                                    </h2>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                {getStatusBadge(resolveDisplayStatus(selectedInvoice))}
                                <button
                                    onClick={() => setShowDetailModal(false)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                                >
                                    <BsX size={24} />
                                </button>
                            </div>
                        </div>

                        {/* Tabs (Details vs Live PDF Preview) */}
                        <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f1f5f9', padding: '0 20px' }}>
                            <button
                                onClick={() => setActiveDetailTab('details')}
                                style={{
                                    padding: '10px 16px',
                                    border: 'none',
                                    background: 'none',
                                    borderBottom: activeDetailTab === 'details' ? '2px solid #4f46e5' : '2px solid transparent',
                                    fontWeight: activeDetailTab === 'details' ? 700 : 500,
                                    color: activeDetailTab === 'details' ? '#4f46e5' : '#64748b',
                                    cursor: 'pointer',
                                    fontSize: 13,
                                }}
                            >
                                Breakdown &amp; Details
                            </button>
                            <button
                                onClick={() => {
                                    setActiveDetailTab('pdf');
                                    if (!pdfPreviewUrl && selectedInvoice?.id) {
                                        loadPdfWithStatusCheck(selectedInvoice.id, pdfDocType, selectedInvoice.invoice_number);
                                    }
                                }}
                                style={{
                                    padding: '10px 16px',
                                    border: 'none',
                                    background: 'none',
                                    borderBottom: activeDetailTab === 'pdf' ? '2px solid #4f46e5' : '2px solid transparent',
                                    fontWeight: activeDetailTab === 'pdf' ? 700 : 500,
                                    color: activeDetailTab === 'pdf' ? '#4f46e5' : '#64748b',
                                    cursor: 'pointer',
                                    fontSize: 13,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsFileEarmarkPdf size={13} /> PDF Live Preview
                            </button>
                        </div>

                        {/* Modal Content */}
                        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
                            {activeDetailTab === 'details' ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    {/* Financial Breakdown Grid */}
                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                                            gap: 10,
                                            background: '#f8fafc',
                                            padding: 14,
                                            borderRadius: 12,
                                            border: '1px solid #e2e8f0',
                                        }}
                                    >
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Taxable Subtotal</span>
                                            <p style={{ margin: 0, fontWeight: 700, fontSize: 14 }}>{fmt(selectedInvoice.subtotal)}</p>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Discount</span>
                                            <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: '#ef4444' }}>-{fmt(selectedInvoice.discount_amount)}</p>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>CGST</span>
                                            <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: '#10b981' }}>{fmt(selectedInvoice.cgst_amount)}</p>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>SGST</span>
                                            <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: '#10b981' }}>{fmt(selectedInvoice.sgst_amount)}</p>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>IGST</span>
                                            <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: '#f59e0b' }}>{fmt(selectedInvoice.igst_amount)}</p>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Total</span>
                                            <p style={{ margin: 0, fontWeight: 800, fontSize: 16, color: '#4f46e5' }}>{fmt(selectedInvoice.total_amount)}</p>
                                        </div>
                                    </div>

                                    {/* Invoice Line Items (Requirement 3: Data Accuracy) */}
                                    {Array.isArray(selectedInvoice.items) && selectedInvoice.items.length > 0 && (
                                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
                                            <div style={{ padding: '8px 12px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontWeight: 700, fontSize: 12, color: '#475569' }}>
                                                Billed Products &amp; Services ({selectedInvoice.items.length})
                                            </div>
                                            <div style={{ overflowX: 'auto' }}>
                                                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', textAlign: 'left' }}>
                                                    <thead>
                                                        <tr style={{ background: '#f1f5f9', color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>
                                                            <th style={{ padding: '6px 10px' }}>Item</th>
                                                            <th style={{ padding: '6px 10px', textAlign: 'right' }}>Qty</th>
                                                            <th style={{ padding: '6px 10px', textAlign: 'right' }}>Price</th>
                                                            <th style={{ padding: '6px 10px', textAlign: 'right' }}>Discount</th>
                                                            <th style={{ padding: '6px 10px', textAlign: 'right' }}>Total</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {selectedInvoice.items.map((it, idx) => (
                                                            <tr key={it.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                <td style={{ padding: '6px 10px', fontWeight: 600 }}>{it.product_name || `Item ${it.product_id}`}</td>
                                                                <td style={{ padding: '6px 10px', textAlign: 'right' }}>{it.quantity}</td>
                                                                <td style={{ padding: '6px 10px', textAlign: 'right' }}>{fmt(it.unit_price)}</td>
                                                                <td style={{ padding: '6px 10px', textAlign: 'right', color: Number(it.discount) > 0 ? '#ef4444' : '#94a3b8' }}>
                                                                    {Number(it.discount) > 0 ? `-${fmt(it.discount)}` : '—'}
                                                                </td>
                                                                <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700 }}>{fmt(it.total_price || (it.quantity * it.unit_price - (it.discount || 0)))}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {/* Metadata Details */}
                                    <div className="bgst-grid-2" style={{ fontSize: 13 }}>
                                        <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Customer Info</span>
                                            <p style={{ margin: '4px 0 0', fontWeight: 600 }}>{selectedInvoice.customer_name || 'Walk-in Customer'}</p>
                                            {selectedInvoice.customer_phone && <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>Phone: {selectedInvoice.customer_phone}</p>}
                                        </div>
                                        <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Billing Date &amp; Timestamp</span>
                                            <p style={{ margin: '4px 0 0', fontWeight: 600 }}>{formatDate(selectedInvoice.created_at)}</p>
                                        </div>
                                    </div>

                                    {/* Payment Details Section */}
                                    {(() => {
                                        const pMode = selectedInvoice.payment_mode || selectedInvoice.payments?.[0]?.payment_mode || paymentsByOrder[String(selectedInvoice.order_id)]?.[0]?.payment_mode || paymentsByOrder[String(selectedInvoice.order_id)]?.[0]?.payment_method || 'Cash';
                                        const pStatus = resolveDisplayStatus(selectedInvoice);
                                        const tVal = selectedInvoice.cashTendered ?? selectedInvoice.payments?.[0]?.amount_tendered ?? null;
                                        const cVal = selectedInvoice.changeDue ?? selectedInvoice.payments?.[0]?.change_due ?? null;
                                        return (
                                            <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 8, border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 13 }}>
                                                <div>
                                                    <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Payment Mode</span>
                                                    <p style={{ margin: '3px 0 0', fontWeight: 700, textTransform: 'capitalize' }}>{pMode}</p>
                                                </div>
                                                <div>
                                                    <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Payment Status</span>
                                                    <p style={{ margin: '3px 0 0', fontWeight: 800, color: '#059669' }}>{pStatus}</p>
                                                </div>
                                                <div>
                                                    <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Total Payable</span>
                                                    <p style={{ margin: '3px 0 0', fontWeight: 700 }}>{fmt(selectedInvoice.total_amount || selectedInvoice.total)}</p>
                                                </div>
                                                {tVal != null && (
                                                    <div>
                                                        <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Cash Received</span>
                                                        <p style={{ margin: '3px 0 0', fontWeight: 700, color: '#2563eb' }}>{fmt(tVal)}</p>
                                                    </div>
                                                )}
                                                {cVal != null && Number(cVal) > 0 && (
                                                    <div>
                                                        <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Change Returned</span>
                                                        <p style={{ margin: '3px 0 0', fontWeight: 700, color: '#059669' }}>{fmt(cVal)}</p>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    {/* Document Actions inside Details (workflow actions live in table menu) */}
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 12, borderTop: '1px solid #e2e8f0', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <button
                                            type="button"
                                            onClick={() => setShowDetailModal(false)}
                                            className="adm-btn-secondary"
                                            style={{ fontSize: 12 }}
                                        >
                                            Close
                                        </button>
                                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                            <button
                                                onClick={() => openThermalModal(selectedInvoice)}
                                                className="adm-btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#d97706', borderColor: '#fcd34d' }}
                                            >
                                                <BsSliders size={13} /> Thermal Receipt
                                            </button>
                                            <button
                                                onClick={() => handleDownload(selectedInvoice.id, 'bill', selectedInvoice.invoice_number)}
                                                className="adm-btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                                            >
                                                <BsReceiptCutoff size={13} /> Download Retail Bill
                                            </button>
                                            <button
                                                onClick={() => handleDownload(selectedInvoice.id, 'invoice', selectedInvoice.invoice_number)}
                                                className="adm-btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#ecfdf5', color: '#059669', borderColor: '#10b981' }}
                                            >
                                                <BsDownload size={13} /> Download Tax PDF
                                            </button>
                                            <button
                                                onClick={() => openPdfPreviewModal(selectedInvoice, 'invoice')}
                                                className="adm-btn-primary"
                                                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#2563eb' }}
                                            >
                                                <BsPrinter size={13} /> Preview &amp; Print
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                /* Live PDF Preview Tab */
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <div style={{ display: 'flex', gap: 8 }}>
                                            <button
                                                onClick={() => { setPdfDocType('invoice'); loadPdfWithStatusCheck(selectedInvoice.id, 'invoice', selectedInvoice.invoice_number); }}
                                                className={pdfDocType === 'invoice' ? 'adm-btn-primary' : 'adm-btn-secondary'}
                                                style={{ fontSize: 12, padding: '4px 10px' }}
                                            >
                                                Tax Invoice Format
                                            </button>
                                            <button
                                                onClick={() => { setPdfDocType('thermal'); loadPdfWithStatusCheck(selectedInvoice.id, 'thermal', selectedInvoice.invoice_number); }}
                                                className={pdfDocType === 'thermal' ? 'adm-btn-primary' : 'adm-btn-secondary'}
                                                style={{ fontSize: 12, padding: '4px 10px' }}
                                            >
                                                Thermal Bill (80mm)
                                            </button>
                                        </div>
                                        <button
                                            onClick={() => handleDownload(selectedInvoice.id, pdfDocType, selectedInvoice.invoice_number)}
                                            className="adm-btn-secondary"
                                            style={{ fontSize: 12, padding: '4px 10px' }}
                                        >
                                            <BsDownload size={12} /> Save to Disk
                                        </button>
                                    </div>

                                    {pdfPreviewLoading ? (
                                        <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                            <BsArrowRepeat size={20} className="spin" color="#4f46e5" style={{ marginBottom: 8 }} />
                                            <div>Generating PDF document preview…</div>
                                        </div>
                                    ) : pdfPreviewUrl ? (
                                        <iframe
                                            src={pdfPreviewUrl}
                                            title="Invoice PDF Preview"
                                            style={{ width: '100%', height: 440, border: '1px solid #cbd5e1', borderRadius: 8 }}
                                        />
                                    ) : (
                                        <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>
                                            PDF document preview not available for this invoice.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}



            {/* =================================================================
               MODAL: VOID / CANCEL INVOICE (POST /api/v1/invoices/{id}/void)
               ================================================================= */}
            {showVoidModal && voidTargetInvoice && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowVoidModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 460,
                            padding: 24,
                            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                            <div style={{ background: '#fee2e2', color: '#dc2626', padding: 10, borderRadius: 10 }}>
                                <BsExclamationTriangleFill size={22} />
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                                    Void / Cancel Tax Invoice
                                </h3>
                                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                    Invoice {voidTargetInvoice.invoice_number || voidTargetInvoice.id}
                                </p>
                            </div>
                        </div>

                        <p style={{ fontSize: 13, color: '#475569', marginBottom: 14, lineHeight: 1.5 }}>
                            Voiding this invoice will cancel active payments, restore inventory items to stock, and record an audit cancellation in compliance with GST guidelines.
                        </p>

                        <div style={{ marginBottom: 20 }}>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                Cancellation Reason <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <textarea
                                rows={3}
                                required
                                value={voidReason}
                                onChange={(e) => setVoidReason(e.target.value)}
                                placeholder="Enter reason for voiding this invoice..."
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, resize: 'vertical' }}
                            />
                        </div>

                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                onClick={() => setShowVoidModal(false)}
                                style={{
                                    padding: '9px 18px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    color: '#475569',
                                }}
                            >
                                Dismiss
                            </button>
                            <button
                                type="button"
                                onClick={handleVoidSubmit}
                                disabled={voidLoading || !voidReason.trim()}
                                style={{
                                    padding: '9px 20px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#dc2626',
                                    color: '#fff',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                {voidLoading && <BsArrowRepeat size={13} className="spin" />}
                                Confirm Void & Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL: SEND INVOICE VIA WHATSAPP (POST /api/v1/invoices/{id}/whatsapp)
               ================================================================= */}
            {showWhatsAppModal && whatsAppInvoice && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowWhatsAppModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 440,
                            padding: 24,
                            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                            <div style={{ background: '#ecfdf5', color: '#16a34a', padding: 10, borderRadius: 10 }}>
                                <BsWhatsapp size={22} />
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                                    Send Invoice via WhatsApp
                                </h3>
                                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                    Invoice {whatsAppInvoice.invoice_number || whatsAppInvoice.id}
                                </p>
                            </div>
                        </div>

                        <p style={{ fontSize: 13, color: '#475569', marginBottom: 14, lineHeight: 1.5 }}>
                            Dispatch official Tax Invoice PDF and transaction receipt link directly to the customer's WhatsApp mobile number.
                        </p>

                        <div style={{ marginBottom: 20 }}>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                WhatsApp Mobile Number <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <input
                                type="tel"
                                className="adm-input"
                                placeholder="e.g. 9876543210 (10 digits)"
                                value={whatsAppPhone}
                                onChange={(e) => setWhatsAppPhone(e.target.value)}
                                style={{ width: '100%', boxSizing: 'border-box' }}
                            />
                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                                Will send message with PDF download link to registered recipient
                            </span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={() => setShowWhatsAppModal(false)}
                                disabled={whatsAppLoading}
                                style={{ padding: '8px 16px', fontSize: 13 }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSendWhatsAppSubmit}
                                disabled={whatsAppLoading}
                                style={{
                                    padding: '9px 20px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#16a34a',
                                    color: '#fff',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                {whatsAppLoading && <BsArrowRepeat size={13} className="spin" />}
                                Send via WhatsApp
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL 4: ASYNC GENERATION TASK DIALOG
               ================================================================= */}
            {asyncTaskInfo && (
                <div
                    className="modal-backdrop"
                    onClick={() => setAsyncTaskInfo(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 440,
                            padding: 22,
                            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                            <div style={{ background: '#eff6ff', color: '#2563eb', padding: 8, borderRadius: 8 }}>
                                <BsLightningChargeFill size={20} />
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                                    Async Generation Queued
                                </h3>
                                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                    Background generation task dispatched
                                </p>
                            </div>
                        </div>

                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, fontSize: 12, marginBottom: 16 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ color: '#64748b' }}>Status:</span>
                                <span style={{ fontWeight: 700, color: '#2563eb', textTransform: 'uppercase' }}>{asyncTaskInfo.status}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ color: '#64748b' }}>Task ID:</span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#0f172a' }}>{asyncTaskInfo.task_id}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Invoice Number:</span>
                                <span style={{ fontWeight: 600, color: '#4f46e5' }}>{asyncTaskInfo.invoice_number}</span>
                            </div>
                        </div>

                        <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 16px' }}>
                            The PDF generation task has been dispatched to Celery background worker queue. You can download or preview the document once processing completes.
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                                onClick={() => setAsyncTaskInfo(null)}
                                className="adm-btn-primary"
                                style={{ background: '#2563eb' }}
                            >
                                Dismiss
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL 5: DEDICATED INVOICE PREVIEW & PRINT MODAL (Requirement 2)
               ================================================================= */}
            {showPdfPreviewModal && pdfPreviewInvoice && (
                <div
                    className="modal-backdrop"
                    onClick={closePdfPreviewModal}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.75)',
                        zIndex: 2300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(4px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 920,
                            height: '92vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 60px -15px rgba(0,0,0,0.3)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Modal Header */}
                        <div
                            style={{
                                padding: '14px 22px',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                                flexWrap: 'wrap',
                                gap: 10,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ background: '#eff6ff', color: '#2563eb', padding: 9, borderRadius: 10 }}>
                                    <BsFileEarmarkPdf size={22} />
                                </div>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                            Invoice {pdfPreviewInvoice.invoice_number || pdfPreviewInvoice.id}
                                        </h2>
                                        {getStatusBadge(resolveDisplayStatus(pdfPreviewInvoice))}
                                    </div>
                                    <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                                        Total: {fmt(pdfPreviewInvoice.total_amount)}
                                    </p>
                                </div>
                            </div>

                            {/* Top Action Controls */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {/* Document Type Toggle (Tax Invoice vs 80mm Thermal Bill) */}
                                <div style={{ display: 'flex', background: '#e2e8f0', padding: 3, borderRadius: 8 }}>
                                    <button
                                        id="preview-tab-tax-invoice-btn"
                                        onClick={() => {
                                            setPdfDocType('invoice');
                                            loadPdfWithStatusCheck(pdfPreviewInvoice.id, 'invoice', pdfPreviewInvoice.invoice_number);
                                        }}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: pdfDocType === 'invoice' ? '#fff' : 'transparent',
                                            color: pdfDocType === 'invoice' ? '#0f172a' : '#64748b',
                                            fontWeight: pdfDocType === 'invoice' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: pdfDocType === 'invoice' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Tax Invoice
                                    </button>
                                    <button
                                        id="preview-tab-pos-bill-btn"
                                        onClick={() => {
                                            setPdfDocType('thermal');
                                            loadPdfWithStatusCheck(pdfPreviewInvoice.id, 'thermal', pdfPreviewInvoice.invoice_number);
                                        }}
                                        style={{
                                            padding: '4px 10px',
                                            border: 'none',
                                            borderRadius: 6,
                                            background: pdfDocType === 'thermal' ? '#fff' : 'transparent',
                                            color: pdfDocType === 'thermal' ? '#0f172a' : '#64748b',
                                            fontWeight: pdfDocType === 'thermal' ? 700 : 500,
                                            fontSize: 11,
                                            cursor: 'pointer',
                                            boxShadow: pdfDocType === 'thermal' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        }}
                                    >
                                        Thermal Bill ({thermalPaperWidth})
                                    </button>
                                </div>

                                {pdfDocType === 'thermal' && (
                                    <select
                                        value={thermalPaperWidth}
                                        onChange={(e) => {
                                            const nextWidth = e.target.value;
                                            setThermalPaperWidth(nextWidth);
                                            loadPdfWithStatusCheck(pdfPreviewInvoice.id, 'thermal', pdfPreviewInvoice.invoice_number, nextWidth);
                                        }}
                                        aria-label="Thermal roll paper width"
                                        style={{
                                            padding: '5px 8px',
                                            borderRadius: 7,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            background: '#fff',
                                            color: '#334155',
                                        }}
                                    >
                                        <option value="80mm">80mm Roll</option>
                                        <option value="58mm">58mm Compact</option>
                                    </select>
                                )}

                                {/* Print Invoice / Thermal Bill Button */}
                                <button
                                    id="preview-modal-print-btn"
                                    onClick={handlePrintPdf}
                                    disabled={pdfPreviewLoading || !pdfPreviewUrl}
                                    className="adm-btn-primary"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 12,
                                        padding: '6px 14px',
                                        background: '#2563eb',
                                    }}
                                    title="Open Print Dialog"
                                >
                                    <BsPrinter size={13} /> {pdfDocType === 'thermal' ? 'Print Bill' : 'Print Invoice'}
                                </button>

                                {/* Download PDF Button */}
                                <button
                                    id="preview-modal-download-btn"
                                    onClick={() => handleDownload(pdfPreviewInvoice.id, pdfDocType, pdfPreviewInvoice.invoice_number)}
                                    disabled={pdfPreviewLoading || !pdfPreviewUrl}
                                    className="adm-btn-secondary"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 12,
                                        padding: '6px 14px',
                                        background: '#ecfdf5',
                                        color: '#059669',
                                        borderColor: '#10b981',
                                    }}
                                >
                                    <BsDownload size={13} /> Download PDF
                                </button>

                                {/* Close Button */}
                                <button
                                    onClick={closePdfPreviewModal}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        color: '#94a3b8',
                                        padding: 4,
                                        marginLeft: 4,
                                    }}
                                    title="Close Preview"
                                >
                                    <BsX size={26} />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body: Actual PDF Rendering */}
                        <div style={{ flex: 1, position: 'relative', background: '#525659', display: 'flex', flexDirection: 'column' }}>
                            {pdfPreviewLoading ? (
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', gap: 12, padding: 32 }}>
                                    <BsArrowRepeat size={36} className="spin" color="#38bdf8" />
                                    <div style={{ fontSize: 16, fontWeight: 600 }}>Loading Invoice PDF…</div>
                                    {pdfStatusPolling && (
                                        <div style={{ fontSize: 13, color: '#bae6fd', maxWidth: 400, textAlign: 'center' }}>
                                            {pdfStatusMessage || 'Checking PDF readiness status…'}
                                        </div>
                                    )}
                                </div>
                            ) : pdfPreviewUrl ? (
                                <iframe
                                    ref={previewIframeRef}
                                    src={pdfPreviewUrl}
                                    title={`Invoice-${pdfPreviewInvoice.invoice_number || pdfPreviewInvoice.id}-PDF`}
                                    style={{ width: '100%', height: '100%', border: 'none' }}
                                />
                            ) : (
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', gap: 12, padding: 32 }}>
                                    <BsExclamationTriangleFill size={36} color="#f59e0b" />
                                    <div style={{ fontSize: 15, fontWeight: 600 }}>PDF Document Preview Not Available</div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
                                        The document may still be compiling in background.
                                    </p>
                                    <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                                        <button
                                            onClick={() => loadPdfWithStatusCheck(pdfPreviewInvoice.id, pdfDocType, pdfPreviewInvoice.invoice_number)}
                                            className="adm-btn-primary"
                                            style={{ fontSize: 12 }}
                                        >
                                            <BsArrowRepeat size={13} /> Retry PDF Load
                                        </button>
                                        <button
                                            onClick={() => handleGenerateAsync(pdfPreviewInvoice.id)}
                                            className="adm-btn-secondary"
                                            style={{ fontSize: 12, background: '#fff' }}
                                        >
                                            <BsLightningChargeFill size={12} /> Trigger Async Generation
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div
                            style={{
                                padding: '10px 22px',
                                borderTop: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                                fontSize: 12,
                                color: '#64748b',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                        <span>
                                            {pdfDocType === 'thermal'
                                                ? `${thermalPaperWidth} ESC/POS Thermal Receipt PDF`
                                                : 'Official GST Compliant Invoice PDF'}
                                        </span>
                                    </div>
                                    <button
                                        onClick={closePdfPreviewModal}
                                className="adm-btn-secondary"
                                style={{ fontSize: 12, padding: '5px 14px' }}
                            >
                                Close Preview
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL 6: DOWNLOAD INVOICE MODAL (Requirement 3)
               ================================================================= */}
            {showDownloadModal && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowDownloadModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        zIndex: 2250,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 560,
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '16px 22px',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#ecfdf5', color: '#059669', padding: 9, borderRadius: 10 }}>
                                    <BsDownload size={20} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                        Download Tax Invoice
                                    </h3>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                        Lookup invoice by number or select from recent records
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowDownloadModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ padding: '20px 22px' }}>
                            {/* Search by Number (GET /invoices/by-number/{invoice_number}) */}
                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Lookup Invoice by Number
                                </label>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <input
                                        type="text"
                                        value={downloadSearchNumber}
                                        onChange={(e) => setDownloadSearchNumber(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') handleDownloadModalLookup(); }}
                                        placeholder="e.g. INV-2026-000001 or scan barcode"
                                        style={{
                                            flex: 1,
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 13,
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleDownloadModalLookup}
                                        disabled={downloadLookupLoading || !downloadSearchNumber.trim()}
                                        className="adm-btn-primary"
                                        style={{ fontSize: 13, padding: '9px 16px', display: 'flex', alignItems: 'center', gap: 6 }}
                                    >
                                        {downloadLookupLoading ? <BsArrowRepeat size={14} className="spin" /> : <BsSearch size={13} />}
                                        Lookup
                                    </button>
                                </div>
                                {downloadLookupError && (
                                    <p style={{ margin: '6px 0 0', fontSize: 12, color: '#ef4444' }}>
                                        {downloadLookupError}
                                    </p>
                                )}
                            </div>

                            {/* Found Invoice Card */}
                            {downloadLookupResult ? (
                                <div
                                    style={{
                                        background: '#f8fafc',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: 12,
                                        padding: 16,
                                        marginBottom: 16,
                                    }}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                        <span style={{ fontWeight: 700, color: '#4f46e5', fontSize: 15 }}>
                                            {downloadLookupResult.invoice_number || downloadLookupResult.id}
                                        </span>
                                        {getStatusBadge(resolveDisplayStatus(downloadLookupResult))}
                                    </div>
                                    <div className="bgst-grid-2" style={{ gap: 8, fontSize: 12, color: '#475569', marginBottom: 14 }}>
                                        <div>Date: <b>{formatDate(downloadLookupResult.created_at)}</b></div>
                                        <div>Total: <b style={{ color: '#0f172a' }}>{fmt(downloadLookupResult.total_amount)}</b></div>
                                        <div>Order ID: {downloadLookupResult.order_id ?? '—'}</div>
                                        <div>Store: {downloadLookupResult.store_name ?? '—'}</div>
                                    </div>

                                    {/* Format Selection */}
                                    <div style={{ marginBottom: 12 }}>
                                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 }}>
                                            Choose Document Format:
                                        </label>
                                        <div style={{ display: 'flex', gap: 10 }}>
                                            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                                                <input
                                                    type="radio"
                                                    name="modal_doc_type"
                                                    checked={downloadDocType === 'invoice'}
                                                    onChange={() => setDownloadDocType('invoice')}
                                                />
                                                Tax Invoice (A4 Standard)
                                            </label>
                                            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                                                <input
                                                    type="radio"
                                                    name="modal_doc_type"
                                                    checked={downloadDocType === 'bill'}
                                                    onChange={() => setDownloadDocType('bill')}
                                                />
                                                Retail Bill (Compact Receipt)
                                            </label>
                                        </div>
                                    </div>

                                    {/* Action Buttons for Lookup Result */}
                                    <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleDownload(downloadLookupResult.id, downloadDocType, downloadLookupResult.invoice_number);
                                                setShowDownloadModal(false);
                                            }}
                                            className="adm-btn-primary"
                                            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, padding: '9px 14px' }}
                                        >
                                            <BsDownload size={14} /> Download {downloadDocType === 'bill' ? 'Bill' : 'Invoice'} PDF
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowDownloadModal(false);
                                                openPdfPreviewModal(downloadLookupResult, downloadDocType);
                                            }}
                                            className="adm-btn-secondary"
                                            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '9px 14px' }}
                                        >
                                            <BsPrinter size={14} /> Preview &amp; Print
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                /* Or Select from Loaded Invoices */
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0 10px' }}>
                                        <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
                                        <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>OR CHOOSE FROM LOADED LIST</span>
                                        <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
                                    </div>

                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Select from loaded invoices
                                    </label>
                                    <select
                                        value={selectedTableInvoiceId || ''}
                                        onChange={(e) => setSelectedTableInvoiceId(e.target.value ? Number(e.target.value) : null)}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 8,
                                            border: '1px solid #cbd5e1',
                                            fontSize: 13,
                                            marginBottom: 16,
                                        }}
                                    >
                                        <option value="">-- Choose an invoice ({invoices.length} loaded) --</option>
                                        {invoices.map((inv) => (
                                            <option key={inv.id} value={inv.id}>
                                                {inv.invoice_number || inv.id} — {fmt(inv.total_amount)} ({inv.customer_name || 'Walk-in'})
                                            </option>
                                        ))}
                                    </select>

                                    {selectedTableInvoice && (
                                        <div style={{ display: 'flex', gap: 10 }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    handleDownload(selectedTableInvoice.id, 'invoice', selectedTableInvoice.invoice_number);
                                                    setShowDownloadModal(false);
                                                }}
                                                className="adm-btn-primary"
                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, padding: '9px 14px' }}
                                            >
                                                <BsDownload size={14} /> Download Selected PDF
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setShowDownloadModal(false);
                                                    openPdfPreviewModal(selectedTableInvoice, 'invoice');
                                                }}
                                                className="adm-btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '9px 14px' }}
                                            >
                                                <BsPrinter size={14} /> Preview &amp; Print
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div
                            style={{
                                padding: '12px 22px',
                                borderTop: '1px solid #e2e8f0',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                background: '#f8fafc',
                            }}
                        >
                            <button
                                onClick={() => setShowDownloadModal(false)}
                                className="adm-btn-secondary"
                                style={{ fontSize: 13, padding: '6px 16px' }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
               MODAL 7: THERMAL RECEIPT SLIP & REPRINT MODAL (Requirement 7)
               ================================================================= */}
            {showThermalModal && thermalInvoice && (
                <div
                    className="modal-backdrop"
                    onClick={() => setShowThermalModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.7)',
                        zIndex: 2350,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        backdropFilter: 'blur(3px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#fff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 520,
                            maxHeight: '94vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div
                            style={{
                                padding: '16px 20px',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ background: '#fffbeb', color: '#d97706', padding: 9, borderRadius: 10 }}>
                                    <BsReceiptCutoff size={20} />
                                </div>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                            Thermal Bill ({thermalPaperWidth} ESC/POS)
                                        </h3>
                                        {isReprintMode && (
                                            <span style={{ background: '#fef2f2', color: '#dc2626', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4 }}>
                                                DUPLICATE / REPRINT
                                            </span>
                                        )}
                                    </div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                        Invoice {thermalInvoice.invoice_number || thermalInvoice.id}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowThermalModal(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {/* Controls Bar */}
                        <div
                            style={{
                                padding: '10px 20px',
                                background: '#f1f5f9',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                flexWrap: 'wrap',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 600, color: '#475569' }}>Paper:</span>
                                <select
                                    value={thermalPaperWidth}
                                    onChange={(e) => handleThermalPaperWidthChange(e.target.value)}
                                    aria-label="Thermal paper width"
                                    style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                                >
                                    <option value="80mm">80mm Roll</option>
                                    <option value="58mm">58mm Compact</option>
                                </select>
                                <span style={{ fontWeight: 600, color: '#475569', marginLeft: 4 }}>Profile:</span>
                                <select
                                    value={thermalPrinterType}
                                    onChange={(e) => handleThermalPrinterChange(e.target.value)}
                                    aria-label="Reprint printer profile"
                                    style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                                >
                                    <option value="generic">Generic</option>
                                    <option value="epson">Epson TM (ESC/POS)</option>
                                    <option value="tvs">TVS RP Series</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                    onClick={handleReprintReceipt}
                                    disabled={reprintSubmitting}
                                    className="adm-btn-primary"
                                    style={{
                                        fontSize: 12,
                                        padding: '5px 12px',
                                        background: '#d97706',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 5,
                                    }}
                                    title="Reprint with *** DUPLICATE / REPRINT *** header"
                                >
                                    {reprintSubmitting ? <BsArrowRepeat size={12} className="spin" /> : <BsPrinter size={12} />}
                                    Reprint Thermal Slip
                                </button>
                            </div>
                        </div>

                        {/* Receipt Preview Canvas */}
                        <div
                            style={{
                                flex: 1,
                                overflowY: 'auto',
                                padding: 20,
                                background: '#e2e8f0',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'flex-start',
                            }}
                        >
                            {thermalLoading ? (
                                <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                    <BsArrowRepeat size={28} className="spin" color="#d97706" style={{ marginBottom: 8 }} />
                                    <div style={{ fontSize: 13, fontWeight: 600 }}>Rendering Thermal Bill ({thermalPaperWidth}) preview…</div>
                                </div>
                            ) : thermalPreviewUrl ? (
                                <div style={{ background: '#fff', padding: 12, borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.15)', maxWidth: thermalPaperWidth === '58mm' ? 270 : 380, width: '100%' }}>
                                    <img
                                        src={thermalPreviewUrl}
                                        alt={`Thermal Bill Preview (${thermalPaperWidth})`}
                                        style={{ width: '100%', display: 'block', borderRadius: 4 }}
                                    />
                                </div>
                            ) : (
                                <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>
                                    Thermal Bill preview could not be generated.
                                </div>
                            )}
                        </div>

                        {/* Export Actions Footer */}
                        <div
                            style={{
                                padding: '12px 20px',
                                borderTop: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#f8fafc',
                                flexWrap: 'wrap',
                                gap: 8,
                            }}
                        >
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                    onClick={handleDownloadThermalEscPos}
                                    className="adm-btn-secondary"
                                    style={{ fontSize: 12, padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
                                    title={`Download ${thermalPaperWidth} raw ESC/POS stream`}
                                >
                                    <BsDownload size={12} /> Download ESC/POS
                                </button>
                                <button
                                    onClick={handleDownloadThermalPdf}
                                    className="adm-btn-secondary"
                                    style={{ fontSize: 12, padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
                                    title={`Download ${thermalPaperWidth} receipt PDF`}
                                >
                                    <BsFileEarmarkPdf size={12} /> Download Thermal PDF
                                </button>
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                    onClick={() => setShowThermalModal(false)}
                                    className="adm-btn-secondary"
                                    style={{ fontSize: 12, padding: '5px 12px' }}
                                >
                                    Close
                                </button>
                                <button
                                    onClick={handlePrintThermalBill}
                                    disabled={thermalLoading}
                                    className="adm-btn-primary"
                                    style={{ fontSize: 12, padding: '5px 14px', display: 'flex', alignItems: 'center', gap: 5, opacity: thermalLoading ? 0.6 : 1 }}
                                    title={`Print Thermal Bill (${thermalPaperWidth})`}
                                >
                                    <BsPrinter size={12} /> Print Thermal Bill
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ========================================================================= */}
            {/* MODAL: RECORD PAYMENT TENDER (POST /api/v1/payments)                       */}
            {/* ========================================================================= */}
            {showPayModal && payInvoice && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: 16
                    }}
                    onClick={() => setShowPayModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 480,
                            overflow: 'hidden',
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)'
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsCreditCard style={{ color: '#059669' }} size={18} />
                                <div>
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        Record Payment — Invoice {payInvoice.invoice_number || payInvoice.id}
                                    </h3>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowPayModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={22} />
                            </button>
                        </div>

                        <form onSubmit={handleRecordPaymentSubmit} noValidate style={{ padding: '20px 22px' }}>
                            {payError && (
                                <div style={{ padding: '8px 12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#991b1b', fontSize: 12, marginBottom: 14 }}>
                                    {payError}
                                </div>
                            )}

                            <div className="bgst-grid-2" style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 10, border: '1px solid #e2e8f0', marginBottom: 16, gap: 10, fontSize: 12 }}>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Customer:</span>
                                    <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 1 }}>{payInvoice.customer_name || payInvoice.customer || 'Walk-in Customer'}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Order ID:</span>
                                    <div style={{ fontWeight: 700, color: '#2563eb', marginTop: 1 }}>{payInvoice.order_id ?? '—'}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Invoice Total:</span>
                                    <div style={{ fontWeight: 800, color: '#059669', marginTop: 1, fontSize: 13 }}>{fmt(payInvoice.total_amount || payInvoice.total)}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>Payment Status:</span>
                                    <div style={{ fontWeight: 700, color: resolveDisplayStatus(payInvoice) === 'paid' ? '#059669' : '#d97706', marginTop: 1, textTransform: 'capitalize' }}>{resolveDisplayStatus(payInvoice)}</div>
                                </div>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Payment Method <span style={{ color: '#ef4444' }}>*</span></label>
                                <select
                                    value={payMethod}
                                    onChange={e => setPayMethod(e.target.value)}
                                    style={{ width: '100%', height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, outline: 'none' }}
                                >
                                    <option value="cash">Cash Tender</option>
                                    <option value="upi">UPI / QR Transfer</option>
                                    <option value="card">Card / EDC Slip</option>
                                    <option value="wallet">Customer Wallet / Credit Note</option>
                                    <option value="qr">Counter QR Code</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Amount to Collect (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="1"
                                    value={payAmount}
                                    onChange={e => {
                                        setPayAmount(e.target.value);
                                        if (e.target.value.trim()) {
                                            setPayMissing({ amount: false });
                                            setPayError(prev => (prev === 'Please fill the required fields' ? '' : prev));
                                        }
                                    }}
                                    placeholder="Enter amount..."
                                    style={{ width: '100%', height: 38, padding: '0 12px', borderRadius: 8, border: payMissing.amount && !String(payAmount || '').trim() ? '1px solid #ef4444' : '1px solid #cbd5e1', boxShadow: payMissing.amount && !String(payAmount || '').trim() ? '0 0 0 1px #ef4444' : 'none', fontSize: 13, fontWeight: 700, outline: 'none' }}
                                />
                            </div>

                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Transaction Reference / Note (Optional)</label>
                                <input
                                    type="text"
                                    value={payTxnId}
                                    onChange={e => setPayTxnId(e.target.value)}
                                    placeholder="e.g. UTR-982341, Card Auth Code, or Cheque No."
                                    style={{ width: '100%', height: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, outline: 'none' }}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowPayModal(false)}
                                    style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={payLoading}
                                    className="adm-btn-primary"
                                    style={{ height: 36, padding: '0 18px', fontSize: 12.5, background: '#059669', border: 'none', color: '#ffffff', borderRadius: 8, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                                >
                                    {payLoading ? <BsArrowRepeat size={13} className="spin" /> : <BsCreditCard size={13} />}
                                    {payLoading ? 'Recording…' : 'Record Payment'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: INVOICE UPI PAYMENT QR (GET /api/v1/payments/qr/{order_id})        */}
            {/* ========================================================================= */}
            {showQrModal && qrInvoice && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(3px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: 16
                    }}
                    onClick={() => setShowQrModal(false)}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 16,
                            width: '100%',
                            maxWidth: 420,
                            overflow: 'hidden',
                            boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)'
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsQrCode style={{ color: '#4f46e5' }} size={18} />
                                <div>
                                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                        Invoice {qrInvoice.invoice_number || qrInvoice.id} — UPI QR
                                    </h3>
                                </div>
                            </div>
                            <button type="button" onClick={() => setShowQrModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={22} />
                            </button>
                        </div>

                        <div style={{ padding: '24px 22px', textAlign: 'center' }}>
                            {qrLoading ? (
                                <div style={{ padding: '40px 0', color: '#64748b' }}>
                                    <BsArrowRepeat size={28} className="spin" color="#4f46e5" style={{ marginBottom: 10 }} />
                                    <div style={{ fontSize: 13, fontWeight: 600 }}>Generating dynamic NPCI UPI QR code…</div>
                                </div>
                            ) : qrError ? (
                                <div style={{ padding: '20px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, color: '#991b1b', fontSize: 12.5 }}>
                                    {qrError}
                                </div>
                            ) : qrData ? (
                                <div>
                                    <div style={{ background: '#ffffff', padding: 16, borderRadius: 12, border: '2px solid #e0e7ff', display: 'inline-block', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.08)' }}>
                                        {qrData.qr_code_base64 ? (
                                            <img
                                                src={qrData.qr_code_base64.startsWith('data:') ? qrData.qr_code_base64 : `data:image/png;base64,${qrData.qr_code_base64}`}
                                                alt="UPI Payment QR"
                                                style={{ width: 190, height: 190, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                            />
                                        ) : (qrData.qr_image || qrData.qr_code) ? (
                                            <img
                                                src={qrData.qr_image || qrData.qr_code}
                                                alt="UPI Payment QR"
                                                style={{ width: 190, height: 190, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                            />
                                        ) : qrData.qr_payload ? (
                                            <img
                                                src={`https://api.qrserver.com/v1/create-qr-code/?size=190x190&data=${encodeURIComponent(qrData.qr_payload)}`}
                                                alt="UPI Payment QR"
                                                style={{ width: 190, height: 190, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                            />
                                        ) : (
                                            <div style={{ width: 190, height: 190, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: 8 }}>
                                                <BsQrCode size={48} color="#4f46e5" />
                                                <span style={{ fontSize: 11, color: '#64748b', marginTop: 8 }}>Dynamic QR Ready</span>
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ marginTop: 14 }}>
                                        <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                                            {fmt(qrData.amount || qrInvoice.total_amount || qrInvoice.total)}
                                        </div>
                                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                            Payee UPI: <strong style={{ color: '#4f46e5' }}>{qrData.upi_id || '—'}</strong>
                                        </div>
                                        <p style={{ margin: '8px 0 0', fontSize: 10.5, color: '#94a3b8' }}>
                                            Scan using any UPI App (GPay, PhonePe, Paytm, BHIM, Cred)
                                        </p>
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        <div style={{ padding: '12px 20px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
                            {(qrData?.qr_payload || qrData?.upi_string) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText(qrData.qr_payload || qrData.upi_string);
                                        showAlert('Copied UPI payment link to clipboard', 'success');
                                    }}
                                    style={{ fontSize: 11.5, color: '#4f46e5', background: 'none', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Copy UPI Intent
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setShowQrModal(false)}
                                style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', marginLeft: 'auto' }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </BillingPageShell>
    );
};

export default BillingManagement;
