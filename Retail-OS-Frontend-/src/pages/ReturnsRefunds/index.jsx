import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
    BsArrowReturnLeft,
    BsPlus,
    BsSearch,
    BsDownload,
    BsEye,
    BsArrowClockwise,
    BsX,
    BsCheckCircleFill,
    BsXCircleFill,
    BsExclamationCircleFill,
    BsFileEarmarkPdf,
    BsCashStack,
    BsCurrencyRupee,
    BsCalendar3,
    BsInfoCircle,
    BsFilter,
    BsCheckLg,
    BsBoxSeam,
    BsPrinter,
    BsArrowRepeat,
    BsShieldCheck,
    BsReceipt,
    BsChevronLeft,
    BsChevronRight,
    BsPlusCircle,
    BsHourglassSplit,
    BsEyeFill,
} from 'react-icons/bs';
import {
    getOrderReturns,
    getOrderReturnStats,
    getOrderReturnById,
    createOrderReturn,
    approveOrderReturn,
    rejectOrderReturn,
    completeOrderReturn,
    getOrderReturnSlip,
    getRefunds,
    getPendingRefunds,
    getRefundById,
    createRefund,
    approveRefund,
    rejectRefund,
    getRefundReceiptPdf,
    getRefundThermalSlip,
    createExchangeOrder,
} from '../../services/returnRefundService.js';
import { searchInvoices } from '../../services/invoiceService.js';
import { getOrders } from '../../services/orderService.js';
import { getCustomers } from '../../services/customer.js';
import { fetchStoreOrdersAndInvoices } from '../../components/customers/customerHelpers.js';
import {
    extractApiValidation,
    FieldError,
    getFieldInputStyle,
    validatePositiveInt,
    validatePositiveNumber,
    validateRequiredText,
} from '../../utils/formValidation.js';
import { useStore } from '../../context/StoreContext';
import {
    BillingPageShell,
    BillingPageHeader,
    BillingKpiGrid,
    BillingKpiCard,
    BillingPagination,
} from '../../components/BillingGst/BillingGstCommon';
import {
    ActionButton,
    ActionButtonGroup,
} from '../../components/Common';
import {
    formatCompactCurrency,
    formatExactCurrency,
    COMPACT_AMOUNT_CELL_STYLE,
} from '../../utils/currencyFormat.js';

/* ── Fallback Seed Data when Backend has no return records ── */
const SEED_RETURNS = [
    {
        id: 101,
        return_number: 'RET-2026-081',
        order_id: 1001,
        customer_id: 1,
        customer_name: 'Rahul Sharma',
        customer_phone: '+91 98201 12345',
        status: 'approved',
        reason: 'Size mismatch (Size M needed for L)',
        return_type: 'refund',
        refund_amount: 1299.00,
        total_amount: 1299.00,
        created_at: new Date(Date.now() - 3600000 * 3).toISOString(),
        items: [{ id: 1, order_item_id: 101, product_name: 'Classic Polo T-Shirt', quantity: 1, condition: 'good', reason: 'Size too large' }]
    },
    {
        id: 102,
        return_number: 'RET-2026-082',
        order_id: 1002,
        customer_id: 2,
        customer_name: 'Priya Patel',
        customer_phone: '+91 98450 67890',
        status: 'completed',
        reason: 'Defective fabric / stitching loose',
        return_type: 'refund',
        refund_amount: 890.00,
        total_amount: 890.00,
        created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
        items: [{ id: 2, order_item_id: 102, product_name: 'Formal Linen Shirt', quantity: 1, condition: 'defective', reason: 'Stitching defect' }]
    },
    {
        id: 103,
        return_number: 'RET-2026-083',
        order_id: 1003,
        customer_id: 3,
        customer_name: 'Ankit Mehta',
        customer_phone: '+91 97112 34567',
        status: 'requested',
        reason: 'Customer changed mind',
        return_type: 'exchange',
        refund_amount: 2340.00,
        total_amount: 2340.00,
        created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
        items: [{ id: 3, order_item_id: 103, product_name: 'Denim Slim Jeans', quantity: 1, condition: 'good', reason: 'Exchange for Black color' }]
    }
];

const SEED_REFUNDS = [
    {
        id: 9021,
        invoice_id: 1001,
        invoice_number: 'INV-2026-000001',
        customer_name: 'Rahul Sharma',
        refund_amount: 1299.00,
        refund_method: 'upi',
        status: 'completed',
        reason: 'Counter return UPI reversal',
        created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    {
        id: 9022,
        invoice_id: 1002,
        invoice_number: 'INV-2026-000002',
        customer_name: 'Priya Patel',
        refund_amount: 890.00,
        refund_method: 'credit_note',
        credit_note_no: 'CN-2026-00041',
        status: 'completed',
        reason: 'Store credit note issued for return',
        created_at: new Date(Date.now() - 3600000 * 20).toISOString(),
    },
    {
        id: 9023,
        invoice_id: 1003,
        invoice_number: 'INV-2026-000003',
        customer_name: 'Ankit Mehta',
        refund_amount: 650.00,
        refund_method: 'cash',
        status: 'pending',
        reason: 'Awaiting manager counter cash approval',
        created_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    }
];

export const ReturnsRefundsPage = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { selectedStoreId: globalStoreId } = useStore();

    // ── Active Tab ────────────────────────────────────────────────────────────
    // 'returns' = Order Returns & RMAs | 'refunds' = Financial Refunds | 'pending' = Approvals Queue
    const [activeTab, setActiveTab] = useState('returns');

    // ── Available Invoices & Store Customers (for selection) — store-scoped from backend ──
    const [availableInvoices, setAvailableInvoices] = useState([]);
    const [storeCustomers, setStoreCustomers] = useState([]);
    useEffect(() => {
        let cancelled = false;
        const loadStoreInvoicesAndCustomers = async () => {
            const storeId = Number(globalStoreId);
            if (!Number.isInteger(storeId) || storeId <= 0) {
                if (!cancelled) {
                    setAvailableInvoices([]);
                    setStoreCustomers([]);
                }
                return;
            }
            const [invRes, custRes] = await Promise.allSettled([
                searchInvoices({ store_id: storeId }),
                getCustomers({ store_id: storeId }),
            ]);
            if (cancelled) return;
            if (invRes.status === 'fulfilled') {
                const data = invRes.value;
                const list = Array.isArray(data) ? data : (data?.items || data?.data || []);
                setAvailableInvoices(list);
            } else {
                setAvailableInvoices([]);
            }
            if (custRes.status === 'fulfilled') {
                const cData = custRes.value;
                const cList = Array.isArray(cData) ? cData : (cData?.items || cData?.customers || cData?.data || []);
                setStoreCustomers(Array.isArray(cList) ? cList.filter((c) => c && c.id != null) : []);
            } else {
                setStoreCustomers([]);
            }
        };
        loadStoreInvoicesAndCustomers();
        return () => { cancelled = true; };
    }, [globalStoreId]);

    // ── Data States ───────────────────────────────────────────────────────────
    const [returnsList, setReturnsList] = useState([]);
    const [refundsList, setRefundsList] = useState([]);
    const [pendingList, setPendingList] = useState([]);
    const [stats, setStats] = useState({
        total_returns: 0,
        requested_count: 0,
        approved_count: 0,
        completed_count: 0,
        rejected_count: 0,
        total_refund_amount: '0.00',
    });

    // ── Loading & Error States ────────────────────────────────────────────────
    const [loading, setLoading] = useState(true);
    const [statsLoading, setStatsLoading] = useState(true);
    const [actionLoadingId, setActionLoadingId] = useState(null);

    // ── Search & Filter States ────────────────────────────────────────────────
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState(() => {
        const st = String(searchParams.get('status') || '').trim().toLowerCase();
        return ['requested', 'pending', 'approved', 'completed', 'rejected'].includes(st) ? st : 'all';
    });
    const [pageReturns, setPageReturns] = useState(1);
    const [pageSizeReturns, setPageSizeReturns] = useState(10);
    const [pageRefunds, setPageRefunds] = useState(1);
    const [pageSizeRefunds, setPageSizeRefunds] = useState(10);

    // ── Toast Alerts ──────────────────────────────────────────────────────────
    const [toast, setToast] = useState(null);
    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 4500);
    };

    // ── Modals State ──────────────────────────────────────────────────────────
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [createMode, setCreateMode] = useState('return'); // 'return' (Order RMA) or 'refund' (Invoice Refund)
    const [showRejectModal, setShowRejectModal] = useState(false);
    const [rejectTarget, setRejectTarget] = useState(null); // { id, type: 'return'|'refund' }
    const [rejectionReason, setRejectionReason] = useState('');
    const [rejectError, setRejectError] = useState('');
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [detailsType, setDetailsType] = useState('return');
    const [detailsItem, setDetailsItem] = useState(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [backendStatus, setBackendStatus] = useState({ returns: 'checking', refunds: 'checking' });

    // ── Create Return Form State ──────────────────────────────────────────────
    const [returnForm, setReturnForm] = useState({
        order_id: '',
        customer_id: '',
        customer_name: '',
        reason: 'Defective product',
        custom_reason: '',
        remarks: '',
        return_type: 'refund',
        items: [{ order_item_id: '', item_name: '', quantity: 1, unit_price: '', condition: 'damaged', reason: '' }],
    });

    // Dynamic return amount calculated strictly from line items
    const calculatedReturnAmount = useMemo(() => {
        return returnForm.items.reduce((sum, it) => {
            const qty = Number(it.quantity) || 0;
            const price = parseFloat(it.unit_price) || 0;
            return sum + (qty * price);
        }, 0);
    }, [returnForm.items]);

    // ── Create Refund Form State ──────────────────────────────────────────────
    const [refundForm, setRefundForm] = useState({
        invoice_id: '',
        refund_amount: '',
        refund_method: 'cash',
        reason: 'Item returned counter settlement',
    });
    const [formSubmitting, setFormSubmitting] = useState(false);
    const [returnFieldErrors, setReturnFieldErrors] = useState({});
    const [refundFieldErrors, setRefundFieldErrors] = useState({});
    const [selectedWalkInInvoice, setSelectedWalkInInvoice] = useState(null);

    const clearReturnFieldError = (key) => {
        setReturnFieldErrors((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    const clearRefundFieldError = (key) => {
        setRefundFieldErrors((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    // ── Auto Pre-fill from URL Query Params (from Invoices page) ──────────────
    const pendingUrlInvoiceRef = useRef(null);
    const createdReturnOrdersRef = useRef(new Set());

    useEffect(() => {
        const invId = searchParams.get('invoice_id');
        const orderIdParam = searchParams.get('order_id');
        const custIdParam = searchParams.get('customer_id');
        const invNum = searchParams.get('invoice_number');
        const cust = searchParams.get('customer');
        const amt = searchParams.get('amount');
        const act = searchParams.get('action');

        if (invId) {
            if (act === 'return') {
                setActiveTab('returns');
                setCreateMode('return');
                if (!orderIdParam) {
                    pendingUrlInvoiceRef.current = String(invId);
                }
                setReturnForm((prev) => ({
                    ...prev,
                    order_id: orderIdParam || invId,
                    customer_id: custIdParam || '',
                    customer_name: cust || 'Walk-in Customer',
                    remarks: `Initiated from Invoice ${invNum || invId} (${cust || 'Walk-in Customer'})`,
                    items: amt && Number(amt) > 0 ? [{ order_item_id: '1', item_name: 'Invoice Item', quantity: 1, unit_price: amt, condition: 'damaged', reason: '' }] : prev.items,
                }));
                setShowCreateModal(true);
                showToast(`Pre-filled Return Request for Invoice ${invNum || invId}`, 'info');
            } else {
                setActiveTab('refunds');
                setCreateMode('refund');
                setRefundForm((prev) => ({
                    ...prev,
                    invoice_id: invId,
                    refund_amount: amt || prev.refund_amount,
                    reason: `Counter refund against Invoice ${invNum || invId} (${cust || 'Walk-in Customer'})`,
                }));
                setShowCreateModal(true);
                showToast(`Pre-filled Refund Request for Invoice ${invNum || invId}`, 'info');
            }
        }
    }, [searchParams]);

    useEffect(() => {
        const pendingInvId = pendingUrlInvoiceRef.current;
        if (!pendingInvId || availableInvoices.length === 0) return;
        const matched = availableInvoices.find((inv) => String(inv.id) === pendingInvId);
        if (matched) {
            pendingUrlInvoiceRef.current = null;
            setReturnForm((prev) => ({
                ...prev,
                order_id: matched.order_id || prev.order_id,
                customer_id: matched.customer_id != null ? String(matched.customer_id) : prev.customer_id,
                customer_name: matched.customer_name || prev.customer_name,
                items: Array.isArray(matched.items) && matched.items.length > 0
                    ? matched.items.map((it, i) => ({
                        order_item_id: it.order_item_id || it.id || it.product_id || String(i + 1),
                        item_name: it.product_name || it.name || `Item ${it.product_id || i + 1}`,
                        quantity: it.quantity || 1,
                        unit_price: it.unit_price || it.price || '',
                        condition: 'good',
                        reason: '',
                    }))
                    : prev.items,
            }));
        }
    }, [availableInvoices]);

    // ── Fetch All Data (scoped to selected store) ─────────────────────────────
    const fetchData = useCallback(async () => {
        setLoading(true);
        const storeId = Number(globalStoreId);
        const storeParams = Number.isInteger(storeId) && storeId > 0 ? { store_id: storeId } : {};
        try {
            // Clear previous store data before loading
            setReturnsList([]);
            setRefundsList([]);
            setPendingList([]);

            const storeRefsPromise = storeId
                ? fetchStoreOrdersAndInvoices(storeId, { getOrdersFn: getOrders, searchInvoicesFn: searchInvoices })
                : Promise.resolve({ storeOrders: [], storeInvoices: [] });

            const returnsPromise = getOrderReturns({ limit: 100, force: true, ...storeParams }).catch(() => null);
            const refundsPromise = getRefunds({ page_size: 100, ...storeParams }).catch(() => null);
            const pendingPromise = getPendingRefunds(storeParams).catch(() => null);
            const statsPromise = getOrderReturnStats(storeParams).catch(() => null);

            const [returnsRes, refundsRes, pendingRes, statsRes, storeRefs] = await Promise.all([
                returnsPromise,
                refundsPromise,
                pendingPromise,
                statsPromise,
                storeRefsPromise,
            ]);

            if (storeId && Array.isArray(storeRefs?.storeInvoices)) {
                setAvailableInvoices(storeRefs.storeInvoices);
            }

            const storeOrderIds = new Set(
                [
                    ...(storeRefs?.storeOrders || []).map((o) => Number(o?.id ?? o?.order_id)),
                    ...(storeRefs?.storeInvoices || []).map((inv) => Number(inv?.order_id)),
                ].filter((id) => Number.isFinite(id) && id > 0)
            );
            const storeInvoiceIds = new Set(
                (storeRefs?.storeInvoices || [])
                    .map((inv) => Number(inv?.id ?? inv?.invoice_id))
                    .filter((id) => Number.isFinite(id) && id > 0)
            );

            const matchesStoreReturn = (r) => {
                if (!storeId) return true;
                const sid = r?.store_id ?? r?.storeId;
                if (sid != null && sid !== '') return Number(sid) === storeId;
                const oid = Number(r?.order_id ?? r?.orderId);
                if (Number.isFinite(oid) && oid > 0) {
                    if (storeOrderIds.has(oid) || createdReturnOrdersRef.current.has(`${storeId}:${oid}`)) {
                        return true;
                    }
                    // Backend /order-returns already received store_id; if storeOrders returned empty, avoid discarding backend rows
                    if (storeOrderIds.size === 0) return true;
                }
                return false;
            };

            const matchesStoreRefund = (r) => {
                if (!storeId) return true;
                const sid = r?.store_id ?? r?.storeId;
                if (sid != null && sid !== '') return Number(sid) === storeId;
                const invId = Number(r?.invoice_id ?? r?.invoiceId);
                if (Number.isFinite(invId) && invId > 0 && storeInvoiceIds.has(invId)) return true;
                const oid = Number(r?.order_id ?? r?.orderId);
                return Number.isFinite(oid) && oid > 0 && storeOrderIds.has(oid);
            };

            let mergedReturns = [];
            let retStatus = 'api';
            let didPruneReturns = false;
            if (returnsRes !== null && Array.isArray(returnsRes)) {
                mergedReturns = storeId ? returnsRes.filter(matchesStoreReturn) : returnsRes;
                didPruneReturns = Boolean(storeId && mergedReturns.length !== returnsRes.length);
                retStatus = 'api';
            } else {
                // Do not fall back to seed/mock data — show empty for this store
                retStatus = 'empty';
                mergedReturns = [];
            }

            let mergedRefunds = [];
            let refStatus = 'api';
            if (refundsRes !== null && Array.isArray(refundsRes)) {
                mergedRefunds = storeId ? refundsRes.filter(matchesStoreRefund) : refundsRes;
                refStatus = 'api';
            } else {
                refStatus = 'empty';
                mergedRefunds = [];
            }

            setBackendStatus({ returns: retStatus, refunds: refStatus });

            let pendingItems = [];
            if (pendingRes !== null && Array.isArray(pendingRes)) {
                pendingItems = storeId ? pendingRes.filter(matchesStoreRefund) : pendingRes;
            } else {
                pendingItems = mergedRefunds.filter(r => String(r.status).toLowerCase() === 'pending');
            }

            setReturnsList(mergedReturns);
            setRefundsList(mergedRefunds);
            setPendingList(pendingItems);

            if (!didPruneReturns && statsRes && typeof statsRes === 'object' && !Array.isArray(statsRes)) {
                setStats({
                    total_returns: Number(statsRes.total_returns ?? mergedReturns.length) || 0,
                    requested_count: Number(statsRes.requested_count ?? 0) || 0,
                    approved_count: Number(statsRes.approved_count ?? 0) || 0,
                    completed_count: Number(statsRes.completed_count ?? 0) || 0,
                    rejected_count: Number(statsRes.rejected_count ?? 0) || 0,
                    total_refund_amount: Number(statsRes.total_refund_amount ?? 0).toFixed(2),
                });
            } else {
                const totalRefundAmt = mergedReturns.reduce((sum, r) => sum + (Number(r.refund_amount || r.total_amount) || 0), 0);
                setStats({
                    total_returns: mergedReturns.length,
                    requested_count: mergedReturns.filter(r => String(r.status).toLowerCase() === 'requested').length,
                    approved_count: mergedReturns.filter(r => String(r.status).toLowerCase() === 'approved').length,
                    completed_count: mergedReturns.filter(r => String(r.status).toLowerCase() === 'completed').length,
                    rejected_count: mergedReturns.filter(r => String(r.status).toLowerCase() === 'rejected').length,
                    total_refund_amount: totalRefundAmt.toFixed(2),
                });
            }
        } catch (err) {
            showToast(err.message || 'Error loading returns data', 'error');
        } finally {
            setLoading(false);
            setStatsLoading(false);
        }
    }, [globalStoreId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // ── Quick Filtered Datasets ───────────────────────────────────────────────
    const filteredReturns = useMemo(() => {
        let list = [...returnsList];
        if (statusFilter !== 'all') {
            list = list.filter((r) => String(r.status || '').toLowerCase() === statusFilter.toLowerCase());
        }
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter((r) =>
                String(r.return_number || `RET-${r.id}`).toLowerCase().includes(q) ||
                String(r.order_id || '').toLowerCase().includes(q) ||
                String(r.customer_id || '').toLowerCase().includes(q) ||
                String(r.reason || '').toLowerCase().includes(q)
            );
        }
        return list;
    }, [returnsList, statusFilter, search]);

    const filteredRefunds = useMemo(() => {
        let list = [...refundsList];
        if (statusFilter !== 'all') {
            list = list.filter((r) => String(r.status || '').toLowerCase() === statusFilter.toLowerCase());
        }
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter((r) =>
                String(r.id || '').toLowerCase().includes(q) ||
                String(r.invoice_number || r.invoice_id || '').toLowerCase().includes(q) ||
                String(r.customer_name || '').toLowerCase().includes(q) ||
                String(r.refund_method || '').toLowerCase().includes(q) ||
                String(r.credit_note_no || '').toLowerCase().includes(q)
            );
        }
        return list;
    }, [refundsList, statusFilter, search]);

    const totalPagesReturns = Math.max(1, Math.ceil(filteredReturns.length / pageSizeReturns));
    const paginatedReturns = filteredReturns.slice((pageReturns - 1) * pageSizeReturns, pageReturns * pageSizeReturns);

    const totalPagesRefunds = Math.max(1, Math.ceil(filteredRefunds.length / pageSizeRefunds));
    const paginatedRefunds = filteredRefunds.slice((pageRefunds - 1) * pageSizeRefunds, pageRefunds * pageSizeRefunds);

    // ── Manager Actions Handlers ──────────────────────────────────────────────
    const handleApproveReturn = async (returnId) => {
        if (!window.confirm(`Are you sure you want to approve Return RET-${returnId}?`)) return;
        setActionLoadingId(`approve-return-${returnId}`);
        try {
            await approveOrderReturn(returnId);
            showToast(`Return RET-${returnId} approved successfully!`);
            await fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to approve return', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleCompleteReturn = async (returnId) => {
        if (!window.confirm(`Complete Return RET-${returnId}? This will restock valid items to active inventory.`)) return;
        setActionLoadingId(`complete-return-${returnId}`);
        try {
            await completeOrderReturn(returnId);
            showToast(`Return RET-${returnId} completed and restocked to inventory!`);
            await fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to complete return', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleApproveRefund = async (refundId) => {
        if (!window.confirm(`Approve refund request REF-${refundId}?`)) return;
        setActionLoadingId(`approve-refund-${refundId}`);
        try {
            await approveRefund(refundId);
            showToast(`Refund REF-${refundId} approved successfully!`);
            await fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to approve refund', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const openRejectModal = (id, type) => {
        setRejectTarget({ id, type });
        setRejectionReason('');
        setRejectError('');
        setShowRejectModal(true);
    };

    const confirmReject = async () => {
        if (!rejectTarget) return;
        const trimmedReason = rejectionReason.trim();
        if (rejectTarget.type === 'return' && trimmedReason.length < 3) {
            setRejectError('Rejection reason is required (minimum 3 characters).');
            return;
        }
        setRejectError('');
        const reason = trimmedReason || 'Return policy terms not met';
        setActionLoadingId(`reject-${rejectTarget.type}-${rejectTarget.id}`);
        try {
            if (rejectTarget.type === 'return') {
                await rejectOrderReturn(rejectTarget.id, reason);
                showToast(`Return RET-${rejectTarget.id} rejected.`);
            } else {
                await rejectRefund(rejectTarget.id, reason);
                showToast(`Refund REF-${rejectTarget.id} rejected.`);
            }
            setShowRejectModal(false);
            await fetchData();
        } catch (err) {
            const parsed = extractApiValidation(err, 'Failed to reject request');
            if (parsed.fieldErrors?.remarks || parsed.fieldErrors?.reason) {
                setRejectError(parsed.fieldErrors.remarks || parsed.fieldErrors.reason);
            } else {
                showToast(parsed.message, 'error');
            }
        } finally {
            setActionLoadingId(null);
        }
    };

    // ── Slip / Receipt Preview Handlers ───────────────────────────────────────
    const handleDownloadSlip = async (returnId) => {
        setActionLoadingId(`slip-${returnId}`);
        try {
            await getOrderReturnSlip(returnId, 'view');
            showToast('Return slip generated and opened in new tab.');
        } catch (err) {
            showToast(err.message || 'Failed to generate return slip', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleDownloadRefundPdf = async (refundId) => {
        setActionLoadingId(`pdf-${refundId}`);
        try {
            await getRefundReceiptPdf(refundId, 'download');
            showToast('Credit note PDF downloaded.');
        } catch (err) {
            showToast(err.message || 'Failed to download PDF', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleDownloadRefundThermal = async (refundId) => {
        setActionLoadingId(`thermal-${refundId}`);
        try {
            const res = await getRefundThermalSlip(refundId, { mode: 'preview' });
            if (res?.url) {
                window.open(res.url, '_blank');
                showToast('Thermal receipt preview opened.');
            }
        } catch (err) {
            showToast(err.message || 'Failed to generate thermal receipt', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    // ── View Details Handlers ─────────────────────────────────────────────────
    const handleViewDetails = async (returnId) => {
        setDetailsType('return');
        setShowDetailsModal(true);
        setLoadingDetails(true);
        setDetailsItem(null);
        try {
            const data = await getOrderReturnById(returnId);
            setDetailsItem(data);
        } catch (err) {
            showToast(err.message || 'Failed to load details', 'error');
            setShowDetailsModal(false);
        } finally {
            setLoadingDetails(false);
        }
    };

    const handleViewRefundDetails = async (refundId) => {
        setDetailsType('refund');
        setShowDetailsModal(true);
        setLoadingDetails(true);
        setDetailsItem(null);
        try {
            const data = await getRefundById(refundId);
            setDetailsItem(data);
        } catch (err) {
            showToast(err.message || 'Failed to load refund details', 'error');
            setShowDetailsModal(false);
        } finally {
            setLoadingDetails(false);
        }
    };

    // ── Form Items Manipulator ────────────────────────────────────────────────
    const addItemRow = () => {
        setReturnForm((prev) => ({
            ...prev,
            items: [...prev.items, { order_item_id: '', item_name: '', quantity: 1, unit_price: '', condition: 'damaged', reason: '' }],
        }));
    };

    const removeItemRow = (idx) => {
        if (returnForm.items.length <= 1) return;
        setReturnForm((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== idx),
        }));
    };

    const updateItemRow = (idx, field, val) => {
        setReturnForm((prev) => {
            const updated = [...prev.items];
            updated[idx] = { ...updated[idx], [field]: val };
            return { ...prev, items: updated };
        });
    };

    // ── Submit Create Return / Refund ─────────────────────────────────────────
    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        if (formSubmitting) return;

        if (createMode === 'return') {
            const errs = {};
            const rawOrderId = String(returnForm.order_id || '').trim();
            const rawCustId = String(returnForm.customer_id || '').trim();

            const matchedInv = availableInvoices.find((inv) =>
                String(inv.invoice_number || '').toLowerCase() === rawOrderId.toLowerCase() ||
                String(inv.id) === rawOrderId ||
                String(inv.order_id) === rawOrderId
            );
            const resolvedOrderId = Number(matchedInv?.order_id || rawOrderId);
            if (!rawOrderId) {
                errs.order_id = 'Order ID or Invoice Number is required.';
            } else if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
                errs.order_id = 'Enter a valid numeric Order ID or select an invoice from the dropdown.';
            }

            const resolvedCustId = Number(rawCustId);
            if (!rawCustId) {
                errs.customer_id = 'Registered customer is required for Order Return (RMA). Select a customer or use Direct Invoice Refund for walk-in bills.';
            } else if (!Number.isInteger(resolvedCustId) || resolvedCustId <= 0) {
                errs.customer_id = 'Select a valid customer from the list (backend requires numeric customer ID).';
            }

            if (returnForm.reason === 'Other') {
                const customErr = validateRequiredText(returnForm.custom_reason, 'Return reason', { min: 3, max: 500 });
                if (customErr) errs.custom_reason = customErr;
            } else if (!String(returnForm.reason || '').trim()) {
                errs.reason = 'Return reason is required.';
            }

            const finalReason = (returnForm.reason === 'Other'
                ? returnForm.custom_reason
                : returnForm.reason
            ).trim();

            const trimmedRemarks = String(returnForm.remarks || '').trim();
            if (trimmedRemarks.length > 0 && trimmedRemarks.length < 3) {
                errs.remarks = 'Remarks must be at least 3 characters when provided.';
            }

            const itemRows = returnForm.items || [];
            const validItems = [];
            let itemErrMsg = '';
            itemRows.forEach((it) => {
                const itemId = Number(it.order_item_id);
                const qty = Number(it.quantity);
                if (!String(it.order_item_id || '').trim() || !Number.isInteger(itemId) || itemId <= 0) {
                    itemErrMsg = 'Each item row requires a valid positive numeric Item ID.';
                } else if (!Number.isInteger(qty) || qty <= 0) {
                    itemErrMsg = 'Return quantity must be a positive whole number (1+).';
                } else {
                    validItems.push({
                        order_item_id: itemId,
                        quantity: qty,
                        condition: it.condition || 'good',
                    });
                }
            });
            if (validItems.length === 0 || itemErrMsg) {
                errs.items = itemErrMsg || 'Add at least one valid return item.';
            }

            if (Object.keys(errs).length > 0) {
                setReturnFieldErrors(errs);
                return;
            }

            setReturnFieldErrors({});
            setFormSubmitting(true);
            try {
                const created = await createOrderReturn({
                    order_id: resolvedOrderId,
                    customer_id: resolvedCustId,
                    reason: finalReason,
                    remarks: trimmedRemarks || undefined,
                    return_type: returnForm.return_type,
                    items: validItems,
                });

                const sidKey = Number(globalStoreId) || 0;
                createdReturnOrdersRef.current.add(`${sidKey}:${Number(created?.order_id || resolvedOrderId)}`);
                setActiveTab('returns');
                setStatusFilter('all');
                setSearch('');
                setPageReturns(1);
                showToast('Order Return request created successfully!', 'success');
            } catch (err) {
                const parsed = extractApiValidation(err, 'Failed to submit order return.');
                if (parsed.hasFieldErrors) {
                    setReturnFieldErrors(parsed.fieldErrors);
                } else if (/customer/i.test(parsed.message)) {
                    setReturnFieldErrors({ customer_id: parsed.message });
                } else if (/order/i.test(parsed.message)) {
                    setReturnFieldErrors({ order_id: parsed.message });
                } else {
                    showToast(parsed.message, 'error');
                }
                setFormSubmitting(false);
                return;
            }
        } else {
            const errs = {};
            const rawInvId = String(refundForm.invoice_id || '').trim();
            const matchedInv = availableInvoices.find((inv) =>
                String(inv.invoice_number || '').toLowerCase() === rawInvId.toLowerCase() ||
                String(inv.id) === rawInvId
            );
            const resolvedInvId = Number(matchedInv?.id || rawInvId);

            if (!rawInvId) {
                errs.invoice_id = 'Invoice ID or Number is required.';
            } else if (!Number.isInteger(resolvedInvId) || resolvedInvId <= 0) {
                errs.invoice_id = 'Enter a valid numeric Invoice ID or select an invoice.';
            }

            const amtErr = validatePositiveNumber(refundForm.refund_amount, 'Refund amount', { min: 0.01 });
            if (amtErr) errs.refund_amount = amtErr;

            if (!String(refundForm.refund_method || '').trim()) {
                errs.refund_method = 'Refund settlement method is required.';
            }

            if (Object.keys(errs).length > 0) {
                setRefundFieldErrors(errs);
                return;
            }

            const amt = parseFloat(refundForm.refund_amount);
            setRefundFieldErrors({});
            setFormSubmitting(true);
            try {
                await createRefund({
                    invoice_id: resolvedInvId,
                    refund_amount: amt,
                    refund_method: refundForm.refund_method,
                    reason: refundForm.reason?.trim() || undefined,
                });

                setActiveTab('refunds');
                setStatusFilter('all');
                setSearch('');
                setPageRefunds(1);
                showToast(`Refund of ₹${amt.toFixed(2)} processed (${refundForm.refund_method.toUpperCase()})!`, 'success');
            } catch (err) {
                const parsed = extractApiValidation(err, 'Failed to process refund.');
                if (parsed.hasFieldErrors) {
                    setRefundFieldErrors(parsed.fieldErrors);
                } else if (/invoice/i.test(parsed.message)) {
                    setRefundFieldErrors({ invoice_id: parsed.message });
                } else if (/amount/i.test(parsed.message)) {
                    setRefundFieldErrors({ refund_amount: parsed.message });
                } else {
                    showToast(parsed.message, 'error');
                }
                setFormSubmitting(false);
                return;
            }
        }

        setShowCreateModal(false);
        setSelectedWalkInInvoice(null);
        setReturnFieldErrors({});
        setRefundFieldErrors({});
        setReturnForm({
            order_id: '',
            customer_id: '',
            customer_name: '',
            reason: 'Defective product',
            custom_reason: '',
            remarks: '',
            return_type: 'refund',
            items: [{ order_item_id: '', item_name: '', quantity: 1, unit_price: '', condition: 'damaged', reason: '' }],
        });
        setRefundForm({
            invoice_id: '',
            refund_amount: '',
            refund_method: 'cash',
            reason: 'Item returned counter settlement',
        });
        setFormSubmitting(false);
        await fetchData();
    };

    // ── Helper Formatting & Badges (Matching Invoices Standard) ────────────────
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

    const renderStatusBadge = (status) => {
        const s = String(status || '').toLowerCase();
        let bg = '#f1f5f9';
        let color = '#64748b';
        let text = status || 'Pending';
        let icon = <BsHourglassSplit size={11} />;

        if (s.includes('request') || s.includes('pending')) {
            bg = '#fffbeb';
            color = '#d97706';
            text = s.includes('pending') ? 'Pending' : 'Requested';
            icon = <BsHourglassSplit size={11} />;
        } else if (s.includes('approv')) {
            bg = '#eff6ff';
            color = '#2563eb';
            text = 'Approved';
            icon = <BsCheckCircleFill size={11} />;
        } else if (s.includes('complete')) {
            bg = '#ecfdf5';
            color = '#10b981';
            text = 'Completed';
            icon = <BsCheckCircleFill size={11} />;
        } else if (s.includes('reject')) {
            bg = '#fef2f2';
            color = '#ef4444';
            text = 'Rejected';
            icon = <BsXCircleFill size={11} />;
        }

        return (
            <span
                className="dash-badge"
                style={{
                    background: bg,
                    color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontWeight: 600,
                    fontSize: 11,
                    padding: '3px 8px',
                    borderRadius: 6,
                }}
            >
                {icon}
                {text}
            </span>
        );
    };

    return (
        <BillingPageShell>
            {/* ── Toast Alert (Matching Invoices) ──────────────────────────────── */}
            {toast && (
                <div style={{
                    position: 'fixed',
                    top: 24,
                    right: 24,
                    zIndex: 9999,
                    background: toast.type === 'error' ? '#dc2626' : '#065f46',
                    color: '#fff',
                    padding: '12px 18px',
                    borderRadius: 12,
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    animation: 'fadeIn 0.2s ease-in-out',
                }}>
                    {toast.type === 'error' ? <BsXCircleFill size={16} /> : <BsCheckCircleFill size={16} />}
                    <span>{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 0, marginLeft: 8 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* ── Standardized Header (Matching Invoices) ──────────────────────── */}
            <BillingPageHeader
                icon={<BsArrowReturnLeft />}
                iconBg="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
                title="Returns & Refunds"
                subtitle="Customer return requests, inventory restock reversals, and manager refund authorization"
                actions={
                    <>
                        <button
                            type="button"
                            onClick={() => setShowCreateModal(true)}
                            className="bgst-btn-primary"
                        >
                            <BsPlusCircle size={15} /> New Return Request
                        </button>
                    </>
                }
            />

            {/* ── Standardized KPI Summary Cards (Matching Invoices 5-card grid) ── */}
            <BillingKpiGrid columns={5}>
                <BillingKpiCard
                    title="Total Returns"
                    value={stats.total_returns}
                    icon={<BsArrowReturnLeft />}
                    iconBg="#eef2ff"
                    iconColor="#4f46e5"
                />
                <BillingKpiCard
                    title="Pending Approval"
                    value={stats.requested_count}
                    valueColor="#d97706"
                    icon={<BsHourglassSplit />}
                    iconBg="#fffbeb"
                    iconColor="#d97706"
                />
                <BillingKpiCard
                    title="Completed & Restocked"
                    value={stats.completed_count}
                    valueColor="#059669"
                    icon={<BsBoxSeam />}
                    iconBg="#ecfdf5"
                    iconColor="#059669"
                />
                <BillingKpiCard
                    title="Financial Refunds"
                    value={refundsList.length}
                    valueColor="#4f46e5"
                    icon={<BsReceipt />}
                    iconBg="#f5f3ff"
                    iconColor="#7c3aed"
                />
                <BillingKpiCard
                    title="Total Refund Value"
                    value={formatCompactCurrency(stats.total_refund_amount || 0)}
                    tooltip={formatExactCurrency(stats.total_refund_amount || 0)}
                    icon={<BsCurrencyRupee />}
                    iconBg="#f0f9ff"
                    iconColor="#0ea5e9"
                />
            </BillingKpiGrid>

            {/* ── Main Table Card (Matching Invoices Card, Toolbar & Tables) ──── */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'visible', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                {/* Tab Bar + Search & Filters Toolbar */}
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {/* Tabs */}
                        <div className="bgst-tab-bar" style={{ marginBottom: 0 }}>
                            <button
                                type="button"
                                onClick={() => setActiveTab('returns')}
                                style={{
                                    padding: '9px 16px',
                                    border: 'none',
                                    borderBottom: activeTab === 'returns' ? '2px solid #4f46e5' : '2px solid transparent',
                                    background: 'transparent',
                                    color: activeTab === 'returns' ? '#4f46e5' : '#64748b',
                                    fontSize: 13,
                                    fontWeight: activeTab === 'returns' ? 700 : 600,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                <BsArrowReturnLeft size={14} />
                                Order Returns & RMAs
                                <span style={{
                                    background: activeTab === 'returns' ? '#eef2ff' : '#f1f5f9',
                                    color: activeTab === 'returns' ? '#4f46e5' : '#475569',
                                    padding: '1px 7px',
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 700,
                                }}>
                                    {returnsList.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveTab('refunds')}
                                style={{
                                    padding: '9px 16px',
                                    border: 'none',
                                    borderBottom: activeTab === 'refunds' ? '2px solid #4f46e5' : '2px solid transparent',
                                    background: 'transparent',
                                    color: activeTab === 'refunds' ? '#4f46e5' : '#64748b',
                                    fontSize: 13,
                                    fontWeight: activeTab === 'refunds' ? 700 : 600,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                <BsCurrencyRupee size={14} />
                                Financial Refunds
                                <span style={{
                                    background: activeTab === 'refunds' ? '#eef2ff' : '#f1f5f9',
                                    color: activeTab === 'refunds' ? '#4f46e5' : '#475569',
                                    padding: '1px 7px',
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 700,
                                }}>
                                    {refundsList.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveTab('pending')}
                                style={{
                                    padding: '9px 16px',
                                    border: 'none',
                                    borderBottom: activeTab === 'pending' ? '2px solid #4f46e5' : '2px solid transparent',
                                    background: 'transparent',
                                    color: activeTab === 'pending' ? '#4f46e5' : '#64748b',
                                    fontSize: 13,
                                    fontWeight: activeTab === 'pending' ? 700 : 600,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                <BsHourglassSplit size={13} color={activeTab === 'pending' ? '#4f46e5' : '#d97706'} />
                                Pending Queue
                                {pendingList.length > 0 && (
                                    <span style={{
                                        background: '#fef2f2',
                                        color: '#dc2626',
                                        padding: '1px 7px',
                                        borderRadius: 999,
                                        fontSize: 11,
                                        fontWeight: 700,
                                    }}>
                                        {pendingList.length}
                                    </span>
                                )}
                            </button>
                        </div>

                        {/* Search & Filter Row */}
                        {activeTab !== 'pending' && (
                            <div className="bgst-toolbar-row">
                                <div className="bgst-search-box">
                                    <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                        <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                        <input
                                            type="text"
                                            placeholder={activeTab === 'returns' ? 'Search by return number, order ID, or reason…' : 'Search by refund ID, invoice number, or customer name…'}
                                            value={search}
                                            onChange={(e) => {
                                                setSearch(e.target.value);
                                                setPageReturns(1);
                                                setPageRefunds(1);
                                            }}
                                            style={{
                                                width: '100%',
                                                height: 40,
                                                padding: '0 36px 0 38px',
                                                borderRadius: 10,
                                                border: '1px solid #cbd5e1',
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#ffffff',
                                                color: '#0f172a',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                        {Boolean(search) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearch('');
                                                    setPageReturns(1);
                                                    setPageRefunds(1);
                                                }}
                                                style={{ position: 'absolute', right: 10, background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0 4px', display: 'flex', alignItems: 'center' }}
                                                title="Clear search"
                                            >
                                                <BsX size={16} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="bgst-filter-group">
                                    <select
                                        className="bgst-filter-select"
                                        value={statusFilter}
                                        onChange={(e) => {
                                            setStatusFilter(e.target.value);
                                            setPageReturns(1);
                                            setPageRefunds(1);
                                        }}
                                        style={{ minWidth: 165 }}
                                    >
                                        <option value="all">All Statuses</option>
                                        <option value="requested">Requested / Pending</option>
                                        <option value="approved">Approved</option>
                                        <option value="completed">Completed</option>
                                        <option value="rejected">Rejected</option>
                                    </select>

                                    {(search.trim() || statusFilter !== 'all') && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSearch('');
                                                setStatusFilter('all');
                                                setPageReturns(1);
                                                setPageRefunds(1);
                                            }}
                                            className="bgst-btn-secondary"
                                            style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                        >
                                            <BsX size={14} /> Clear Filters
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Tab Content: 1. Order Returns & RMAs ────────────────────────── */}
                {activeTab === 'returns' && (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                    <th style={{ padding: '9px 14px' }}>Return Number</th>
                                    <th style={{ padding: '9px 14px' }}>Customer</th>
                                    <th style={{ padding: '9px 14px' }}>Reason</th>
                                    <th style={{ padding: '9px 14px' }}>Type</th>
                                    <th style={{ padding: '9px 14px', width: 120, minWidth: 120, maxWidth: 120, textAlign: 'right', whiteSpace: 'nowrap' }}>Refund Value</th>
                                    <th style={{ padding: '9px 14px' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Date</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={9} style={{ textAlign: 'center', padding: '48px 0', color: '#64748b' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                                <BsArrowRepeat size={24} className="spin" color="#4f46e5" />
                                                <span style={{ fontSize: 14, fontWeight: 600 }}>Fetching return records from server…</span>
                                            </div>
                                        </td>
                                    </tr>
                                ) : paginatedReturns.length === 0 ? (
                                    <tr>
                                        <td colSpan={9} style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                                                <BsArrowReturnLeft size={32} color="#cbd5e1" />
                                                <div>
                                                    <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#334155' }}>
                                                        No return records found
                                                    </p>
                                                    <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                                                        {search || statusFilter !== 'all'
                                                            ? 'No records matched your search parameters. Try clearing filters.'
                                                            : 'Create a customer return request to track RMA items.'}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCreateModal(true)}
                                                    className="bgst-btn-primary"
                                                    style={{ height: 34, fontSize: 12, padding: '0 14px' }}
                                                >
                                                    <BsPlusCircle size={13} /> New Return Request
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedReturns.map((row, idx) => {
                                        const returnNum = row.return_number || `RET-${row.id}`;
                                        const status = String(row.status || '').toLowerCase();
                                        const isActionLoading = actionLoadingId?.includes(String(row.id));
                                        const serialNumber = (pageReturns - 1) * pageSizeReturns + idx + 1;

                                        return (
                                            <tr
                                                key={row.id}
                                                className="table-row-hover"
                                                style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                                onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                            >
                                                <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                    {serialNumber}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span style={{ fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>
                                                        {returnNum}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#1e293b', fontWeight: 600, fontSize: 13 }}>
                                                    {row.customer_name || (row.customer_id ? `Customer ${row.customer_id}` : 'Walk-in Customer')}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#475569', fontSize: 12.5, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.reason}>
                                                    {row.reason || '—'}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span className="dash-badge" style={{
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        background: row.return_type === 'exchange' ? '#fdf2f8' : '#eef2ff',
                                                        color: row.return_type === 'exchange' ? '#db2777' : '#4f46e5',
                                                        textTransform: 'uppercase',
                                                    }}>
                                                        {row.return_type || 'refund'}
                                                    </span>
                                                </td>
                                                <td
                                                    title={formatExactCurrency(row.refund_amount || row.total_amount || 0)}
                                                    style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', fontSize: 13, width: 120, minWidth: 120, maxWidth: 120, ...COMPACT_AMOUNT_CELL_STYLE }}
                                                >
                                                    {formatCompactCurrency(row.refund_amount || row.total_amount || 0)}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    {renderStatusBadge(row.status)}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#475569', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                    {formatDateOnly(row.created_at)}
                                                </td>
                                                <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                    <ActionButtonGroup align="center">
                                                        {/* Manager Actions */}
                                                        {(status === 'requested' || status === 'pending') && (
                                                            <>
                                                                <ActionButton
                                                                    intent="approve"
                                                                    iconOnly
                                                                    onClick={() => handleApproveReturn(row.id)}
                                                                    disabled={isActionLoading}
                                                                    title="Approve Return"
                                                                    icon={<BsCheckLg size={13} />}
                                                                />
                                                                <ActionButton
                                                                    intent="delete"
                                                                    iconOnly
                                                                    onClick={() => openRejectModal(row.id, 'return')}
                                                                    disabled={isActionLoading}
                                                                    title="Reject Return"
                                                                    icon={<BsX size={15} />}
                                                                />
                                                            </>
                                                        )}

                                                        {status === 'approved' && (
                                                            <ActionButton
                                                                intent="info"
                                                                iconOnly
                                                                onClick={() => handleCompleteReturn(row.id)}
                                                                disabled={isActionLoading}
                                                                title="Complete & Restock Inventory"
                                                                icon={<BsBoxSeam size={12} />}
                                                            />
                                                        )}

                                                        {/* Details and Slip Buttons */}
                                                        <ActionButton
                                                            intent="view"
                                                            iconOnly
                                                            onClick={() => handleViewDetails(row.id)}
                                                            title="View Return Details"
                                                            icon={<BsEyeFill size={13} />}
                                                        />

                                                        <ActionButton
                                                            intent="info"
                                                            iconOnly
                                                            onClick={() => handleDownloadSlip(row.id)}
                                                            title="Print/Preview RMA Slip"
                                                            icon={<BsPrinter size={13} />}
                                                        />
                                                    </ActionButtonGroup>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>

                        {/* Standardized Pagination Controls for Order Returns */}
                        <BillingPagination
                            page={pageReturns}
                            pageSize={pageSizeReturns}
                            totalCount={filteredReturns.length}
                            onPageChange={setPageReturns}
                            onPageSizeChange={(sz) => {
                                setPageSizeReturns(sz);
                                setPageReturns(1);
                            }}
                            pageSizeOptions={[10, 20, 50, 100]}
                        />
                    </div>
                )}

                {/* ── Tab Content: 2. Financial Refunds ────────────────────────────── */}
                {activeTab === 'refunds' && (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                    <th style={{ padding: '9px 14px' }}>Refund ID</th>
                                    <th style={{ padding: '9px 14px' }}>Invoice Number</th>
                                    <th style={{ padding: '9px 14px' }}>Customer Name</th>
                                    <th style={{ padding: '9px 14px', width: 115, minWidth: 115, maxWidth: 115, textAlign: 'right', whiteSpace: 'nowrap' }}>Amount</th>
                                    <th style={{ padding: '9px 14px' }}>Method</th>
                                    <th style={{ padding: '9px 14px' }}>Credit Note Number</th>
                                    <th style={{ padding: '9px 14px' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Date</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={10} style={{ textAlign: 'center', padding: '48px 0', color: '#64748b' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                                <BsArrowRepeat size={24} className="spin" color="#4f46e5" />
                                                <span style={{ fontSize: 14, fontWeight: 600 }}>Fetching financial refunds from server…</span>
                                            </div>
                                        </td>
                                    </tr>
                                ) : paginatedRefunds.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                                                <BsCurrencyRupee size={32} color="#cbd5e1" />
                                                <div>
                                                    <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#334155' }}>
                                                        No financial refund records found
                                                    </p>
                                                    <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                                                        {search || statusFilter !== 'all'
                                                            ? 'No records matched your search parameters. Try clearing filters.'
                                                            : 'Process counter refunds or issue a refund from a return request.'}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setCreateMode('refund');
                                                        setShowCreateModal(true);
                                                    }}
                                                    className="bgst-btn-primary"
                                                    style={{ height: 34, fontSize: 12, padding: '0 14px' }}
                                                >
                                                    <BsPlusCircle size={13} /> Issue Refund
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedRefunds.map((row, idx) => {
                                        const status = String(row.status || '').toLowerCase();
                                        const isActionLoading = actionLoadingId?.includes(String(row.id));

                                        return (
                                            <tr
                                                key={row.id}
                                                className="table-row-hover"
                                                style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                                onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                            >
                                                <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                    {(pageRefunds - 1) * pageSizeRefunds + idx + 1}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span style={{ fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>
                                                        REF-{row.id}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '9px 14px', fontWeight: 600, color: '#1e293b', fontSize: 13 }}>
                                                    {row.invoice_number || `INV-${row.invoice_id}`}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontWeight: 600, color: '#1e293b', fontSize: 13 }}>
                                                    {row.customer_name || (row.customer_id ? `Customer ${row.customer_id}` : 'Walk-in Customer')}
                                                </td>
                                                <td
                                                    title={formatExactCurrency(row.refund_amount || 0)}
                                                    style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', fontSize: 13, width: 115, minWidth: 115, maxWidth: 115, ...COMPACT_AMOUNT_CELL_STYLE }}
                                                >
                                                    {formatCompactCurrency(row.refund_amount || 0)}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span className="dash-badge" style={{
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        background: '#f1f5f9',
                                                        color: '#475569',
                                                        textTransform: 'uppercase',
                                                    }}>
                                                        {row.refund_method || 'cash'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#4f46e5', fontWeight: 600, fontSize: 12.5 }}>
                                                    {row.credit_note_no || (row.credit_note_id ? `CN-${row.credit_note_id}` : '—')}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    {renderStatusBadge(row.status)}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#475569', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                    {formatDateOnly(row.created_at)}
                                                </td>
                                                <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                    <ActionButtonGroup align="center">
                                                        <ActionButton
                                                            intent="view"
                                                            iconOnly
                                                            onClick={() => handleViewRefundDetails(row.id)}
                                                            disabled={isActionLoading}
                                                            title="View Refund Details"
                                                            icon={<BsEyeFill size={13} />}
                                                        />
                                                        {(status === 'pending' || status === 'requested') && (
                                                            <>
                                                                <ActionButton
                                                                    intent="approve"
                                                                    iconOnly
                                                                    onClick={() => handleApproveRefund(row.id)}
                                                                    disabled={isActionLoading}
                                                                    title="Approve Refund"
                                                                    icon={<BsCheckCircleFill size={13} />}
                                                                />
                                                                <ActionButton
                                                                    intent="delete"
                                                                    iconOnly
                                                                    onClick={() => openRejectModal(row.id, 'refund')}
                                                                    disabled={isActionLoading}
                                                                    title="Reject Refund"
                                                                    icon={<BsXCircleFill size={13} />}
                                                                />
                                                            </>
                                                        )}
                                                        <ActionButton
                                                            intent="info"
                                                            iconOnly
                                                            onClick={() => handleDownloadRefundPdf(row.id)}
                                                            disabled={isActionLoading}
                                                            title="Download Credit Note / Refund PDF"
                                                            icon={<BsFileEarmarkPdf size={13} />}
                                                        />
                                                        <ActionButton
                                                            intent="neutral"
                                                            iconOnly
                                                            onClick={() => handleDownloadRefundThermal(row.id)}
                                                            disabled={isActionLoading}
                                                            title="Preview 80mm ESC/POS Thermal Slip"
                                                            icon={<BsPrinter size={13} />}
                                                        />
                                                    </ActionButtonGroup>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>

                        {/* Standardized Pagination Controls for Financial Refunds */}
                        <BillingPagination
                            page={pageRefunds}
                            pageSize={pageSizeRefunds}
                            totalCount={filteredRefunds.length}
                            onPageChange={setPageRefunds}
                            onPageSizeChange={(sz) => {
                                setPageSizeRefunds(sz);
                                setPageRefunds(1);
                            }}
                            pageSizeOptions={[10, 20, 50, 100]}
                        />
                    </div>
                )}

                {/* ── Tab Content: 3. Pending Approvals Queue ─────────────────────── */}
                {activeTab === 'pending' && (
                    <div style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <BsShieldCheck size={20} color="#4f46e5" />
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                Manager Review & Authorization Queue
                            </h3>
                        </div>
                        {pendingList.length === 0 ? (
                            <div style={{ padding: '48px 20px', textAlign: 'center', color: '#94a3b8', border: '1px dashed #e2e8f0', borderRadius: 12 }}>
                                <BsCheckCircleFill size={32} style={{ color: '#10b981', marginBottom: 8 }} />
                                <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>All Caught Up!</div>
                                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>
                                    There are currently no refund or return requests awaiting manager sign-off.
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
                                {pendingList.map((item) => (
                                    <div
                                        key={item.id}
                                        style={{
                                            border: '1px solid #fde68a',
                                            borderRadius: 12,
                                            padding: 16,
                                            background: '#fffbeb',
                                            boxShadow: '0 2px 6px -1px rgba(15, 23, 42, 0.04)',
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <span style={{ fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>REF-{item.id}</span>
                                            {renderStatusBadge(item.status || 'pending')}
                                        </div>
                                        <div style={{ fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                                            <strong>Invoice:</strong> {item.invoice_number || `INV-${item.invoice_id}`}
                                        </div>
                                        <div style={{ fontSize: 13, color: '#1e293b', marginBottom: 4 }}>
                                            <strong>Customer:</strong> {item.customer_name || 'Walk-in Customer'}
                                        </div>
                                        <div
                                            title={formatExactCurrency(item.refund_amount || 0)}
                                            style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '8px 0', whiteSpace: 'nowrap' }}
                                        >
                                            {formatCompactCurrency(item.refund_amount || 0)}
                                        </div>
                                        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                                            {item.reason || 'No remarks provided'}
                                        </div>
                                        <div style={{ display: 'flex', gap: 8 }}>
                                            <button
                                                type="button"
                                                onClick={() => handleViewRefundDetails(item.id)}
                                                title="View Refund Details"
                                                className="bgst-btn-secondary"
                                                style={{ height: 34, padding: '0 12px', fontSize: 12, color: '#4f46e5', borderColor: '#c7d2fe' }}
                                            >
                                                <BsEyeFill size={13} /> Details
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleApproveRefund(item.id)}
                                                style={{
                                                    flex: 1,
                                                    height: 34,
                                                    background: '#059669',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: 8,
                                                    fontWeight: 600,
                                                    fontSize: 12.5,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Approve
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openRejectModal(item.id, 'refund')}
                                                style={{
                                                    flex: 1,
                                                    height: 34,
                                                    background: '#dc2626',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: 8,
                                                    fontWeight: 600,
                                                    fontSize: 12.5,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Reject
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ── Modal: Create New Return / Refund ────────────────────────────── */}
            {showCreateModal && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 99999,
                    padding: 20,
                }}>
                    <div style={{
                        background: '#fff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: 620,
                        maxHeight: '90vh',
                        overflowY: 'auto',
                        padding: '24px 28px',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#111827' }}>
                                    Create Return or Refund
                                </h2>
                                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6b7280' }}>
                                    Submit customer order return or direct invoice counter settlement
                                </p>
                            </div>
                            <button
                                onClick={() => setShowCreateModal(false)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#9ca3af' }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {/* Segmented Mode Control */}
                        <div style={{ display: 'flex', background: '#f3f4f6', borderRadius: 8, padding: 3, marginBottom: 20 }}>
                            <button
                                type="button"
                                onClick={() => setCreateMode('return')}
                                style={{
                                    flex: 1,
                                    padding: '8px 12px',
                                    borderRadius: 6,
                                    border: 'none',
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                    background: createMode === 'return' ? '#fff' : 'transparent',
                                    color: createMode === 'return' ? '#4f46e5' : '#6b7280',
                                    boxShadow: createMode === 'return' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                }}
                            >
                                Order Return (Item RMA)
                            </button>
                            <button
                                type="button"
                                onClick={() => setCreateMode('refund')}
                                style={{
                                    flex: 1,
                                    padding: '8px 12px',
                                    borderRadius: 6,
                                    border: 'none',
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                    background: createMode === 'refund' ? '#fff' : 'transparent',
                                    color: createMode === 'refund' ? '#4f46e5' : '#6b7280',
                                    boxShadow: createMode === 'refund' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                }}
                            >
                                Direct Invoice Refund
                            </button>
                        </div>

                        <form onSubmit={handleCreateSubmit} noValidate>
                            {createMode === 'return' ? (
                                <>
                                    {/* Quick Invoice Picker if available */}
                                    {availableInvoices.length > 0 && (
                                        <div style={{ marginBottom: 14 }}>
                                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#4f46e5', marginBottom: 4 }}>
                                                Select from Recent Invoices (Auto-fill)
                                            </label>
                                            <select
                                                onChange={(e) => {
                                                    const selected = availableInvoices.find(inv => String(inv.id) === e.target.value || String(inv.invoice_number) === e.target.value);
                                                    if (selected) {
                                                        let populatedItems = [{ order_item_id: '1', item_name: 'Product Item', quantity: 1, unit_price: selected.total_amount || selected.total || '', condition: 'good', reason: '' }];
                                                        if (Array.isArray(selected.items) && selected.items.length > 0) {
                                                            populatedItems = selected.items.map((it, i) => ({
                                                                order_item_id: it.order_item_id || it.id || it.product_id || String(i + 1),
                                                                item_name: it.product_name || it.name || `Item ${it.product_id || i + 1}`,
                                                                quantity: it.quantity || 1,
                                                                unit_price: it.unit_price || it.price || '',
                                                                condition: 'good',
                                                                reason: '',
                                                            }));
                                                        }
                                                        const invCustId = selected.customer_id != null && Number(selected.customer_id) > 0
                                                            ? String(selected.customer_id)
                                                            : '';
                                                        setSelectedWalkInInvoice(!invCustId ? selected : null);
                                                        clearReturnFieldError('order_id');
                                                        clearReturnFieldError('customer_id');
                                                        clearReturnFieldError('items');
                                                        setReturnForm(prev => ({
                                                            ...prev,
                                                            order_id: selected.order_id || selected.id || '',
                                                            customer_id: invCustId,
                                                            customer_name: selected.customer_name || selected.customer || (invCustId ? 'Customer' : 'Walk-in Customer'),
                                                            remarks: `Return for Invoice ${selected.invoice_number || selected.id} (${selected.customer_name || selected.customer || 'Walk-in'})`,
                                                            items: populatedItems,
                                                        }));
                                                    } else {
                                                        setSelectedWalkInInvoice(null);
                                                    }
                                                }}
                                                style={{ width: '100%', padding: '8px 12px', border: '1px solid #c7d2fe', borderRadius: 8, fontSize: 12.5, background: '#f5f3ff' }}
                                            >
                                                <option value="">-- Choose an existing invoice --</option>
                                                {availableInvoices.map((inv, i) => (
                                                    <option key={i} value={inv.id}>
                                                        {inv.invoice_number || inv.id} — {inv.customer_name || inv.customer || 'Walk-in'} (₹{Number(inv.total_amount || inv.total || 0).toFixed(2)})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Order ID / Invoice Number <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="Select invoice or enter Order ID"
                                                value={returnForm.order_id}
                                                onChange={(e) => {
                                                    setReturnForm({ ...returnForm, order_id: e.target.value });
                                                    clearReturnFieldError('order_id');
                                                }}
                                                style={getFieldInputStyle(Boolean(returnFieldErrors.order_id), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 })}
                                            />
                                            <FieldError error={returnFieldErrors.order_id} />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Customer <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <select
                                                value={returnForm.customer_id}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    const matched = storeCustomers.find((c) => String(c.id) === val);
                                                    setReturnForm({
                                                        ...returnForm,
                                                        customer_id: val,
                                                        customer_name: matched?.name || '',
                                                    });
                                                    clearReturnFieldError('customer_id');
                                                    setSelectedWalkInInvoice(null);
                                                }}
                                                style={getFieldInputStyle(Boolean(returnFieldErrors.customer_id), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' })}
                                            >
                                                <option value="">Select registered customer…</option>
                                                {returnForm.customer_id &&
                                                    !storeCustomers.some((c) => String(c.id) === String(returnForm.customer_id)) && (
                                                        <option value={returnForm.customer_id}>
                                                            {returnForm.customer_name || 'Selected Customer'}
                                                        </option>
                                                    )}
                                                {storeCustomers.map((c) => (
                                                    <option key={c.id} value={String(c.id)}>
                                                        {c.name || 'Customer'}{c.phone ? ` (${c.phone})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                            <FieldError error={returnFieldErrors.customer_id} />
                                            {selectedWalkInInvoice && !returnForm.customer_id && (
                                                <div style={{ marginTop: 6, fontSize: 11.5, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 8px' }}>
                                                    Walk-in invoice has no registered customer ID for RMA. Select a customer or{' '}
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setCreateMode('refund');
                                                            setReturnFieldErrors({});
                                                            setRefundFieldErrors({});
                                                            setRefundForm((prev) => ({
                                                                ...prev,
                                                                invoice_id: String(selectedWalkInInvoice.id || ''),
                                                                refund_amount: String(selectedWalkInInvoice.total_amount || selectedWalkInInvoice.total || prev.refund_amount || ''),
                                                                reason: `Counter refund against ${selectedWalkInInvoice.invoice_number || 'Walk-in Invoice'}`,
                                                            }));
                                                        }}
                                                        style={{ background: 'none', border: 'none', padding: 0, color: '#4f46e5', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', fontSize: 11.5 }}
                                                    >
                                                        switch to Direct Invoice Refund
                                                    </button>.
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Return Reason <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <select
                                                value={returnForm.reason}
                                                onChange={(e) => {
                                                    setReturnForm({ ...returnForm, reason: e.target.value });
                                                    clearReturnFieldError('reason');
                                                }}
                                                style={getFieldInputStyle(Boolean(returnFieldErrors.reason), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' })}
                                            >
                                                <option value="Defective product">Defective product</option>
                                                <option value="Damaged in transit">Damaged in transit</option>
                                                <option value="Wrong item received">Wrong item received</option>
                                                <option value="Size / Fit mismatch">Size / Fit mismatch</option>
                                                <option value="Customer changed mind">Customer changed mind</option>
                                                <option value="Other">Other (Custom reason)</option>
                                            </select>
                                            <FieldError error={returnFieldErrors.reason} />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Return Type
                                            </label>
                                            <select
                                                value={returnForm.return_type}
                                                onChange={(e) => setReturnForm({ ...returnForm, return_type: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                                            >
                                                <option value="refund">Refund (Credit back / Cash)</option>
                                                <option value="exchange">Exchange (Replacement Item)</option>
                                            </select>
                                        </div>
                                    </div>

                                    {returnForm.reason === 'Other' && (
                                        <div style={{ marginBottom: 14 }}>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Specify Custom Reason <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="Explain return reason..."
                                                value={returnForm.custom_reason}
                                                onChange={(e) => {
                                                    setReturnForm({ ...returnForm, custom_reason: e.target.value });
                                                    clearReturnFieldError('custom_reason');
                                                }}
                                                style={getFieldInputStyle(Boolean(returnFieldErrors.custom_reason), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 })}
                                            />
                                            <FieldError error={returnFieldErrors.custom_reason} />
                                        </div>
                                    )}

                                    {/* Items Table */}
                                    <div style={{ marginBottom: 14, border: `1px solid ${returnFieldErrors.items ? '#ef4444' : '#e5e7eb'}`, borderRadius: 8, padding: 12, background: '#fafafa' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <label style={{ fontSize: 12.5, fontWeight: 700, color: '#374151' }}>
                                                Items to Return
                                            </label>
                                            <button
                                                type="button"
                                                onClick={addItemRow}
                                                style={{
                                                    background: '#eef2ff',
                                                    color: '#4f46e5',
                                                    border: 'none',
                                                    borderRadius: 6,
                                                    padding: '3px 8px',
                                                    fontSize: 11.5,
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                + Add Another Item
                                            </button>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 80px 100px 1.1fr auto', gap: 8, padding: '2px 4px', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>
                                            <span>Item ID / SKU <span style={{ color: '#ef4444' }}>*</span></span>
                                            <span>Qty <span style={{ color: '#ef4444' }}>*</span></span>
                                            <span>Unit Price (₹)</span>
                                            <span>Condition</span>
                                            <span></span>
                                        </div>

                                        {returnForm.items.map((item, idx) => (
                                            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 80px 100px 1.1fr auto', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                                                <input
                                                    type="text"
                                                    placeholder="Item ID"
                                                    value={item.order_item_id}
                                                    onChange={(e) => {
                                                        updateItemRow(idx, 'order_item_id', e.target.value);
                                                        clearReturnFieldError('items');
                                                    }}
                                                    style={{ padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
                                                />
                                                <input
                                                    type="number"
                                                    min="1"
                                                    placeholder="Qty"
                                                    value={item.quantity}
                                                    onChange={(e) => {
                                                        updateItemRow(idx, 'quantity', e.target.value);
                                                        clearReturnFieldError('items');
                                                    }}
                                                    style={{ padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
                                                />
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    placeholder="Price ₹"
                                                    value={item.unit_price}
                                                    onChange={(e) => updateItemRow(idx, 'unit_price', e.target.value)}
                                                    style={{ padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
                                                />
                                                <select
                                                    value={item.condition}
                                                    onChange={(e) => updateItemRow(idx, 'condition', e.target.value)}
                                                    style={{ padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12, background: '#fff' }}
                                                >
                                                    <option value="good">Good / Restockable</option>
                                                    <option value="damaged">Damaged</option>
                                                    <option value="defective">Defective</option>
                                                </select>
                                                {returnForm.items.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeItemRow(idx)}
                                                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                                                    >
                                                        <BsX size={18} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                        <FieldError error={returnFieldErrors.items} />

                                        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: 8, padding: '6px 10px', background: '#f1f5f9', borderRadius: 6 }}>
                                            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#4f46e5' }}>
                                                Calculated Return Total: ₹{calculatedReturnAmount.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    <div style={{ marginBottom: 18 }}>
                                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Cashier Remarks (Optional)
                                        </label>
                                        <textarea
                                            rows={2}
                                            placeholder="Internal notes or customer comments..."
                                            value={returnForm.remarks}
                                            onChange={(e) => {
                                                setReturnForm({ ...returnForm, remarks: e.target.value });
                                                clearReturnFieldError('remarks');
                                            }}
                                            style={getFieldInputStyle(Boolean(returnFieldErrors.remarks), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, resize: 'vertical' })}
                                        />
                                        <FieldError error={returnFieldErrors.remarks} />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div style={{ marginBottom: 14 }}>
                                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Invoice ID / Number <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Enter Invoice ID or Number"
                                            value={refundForm.invoice_id}
                                            onChange={(e) => {
                                                setRefundForm({ ...refundForm, invoice_id: e.target.value });
                                                clearRefundFieldError('invoice_id');
                                            }}
                                            style={getFieldInputStyle(Boolean(refundFieldErrors.invoice_id), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 })}
                                        />
                                        <FieldError error={refundFieldErrors.invoice_id} />
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Refund Amount (₹) <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                placeholder="0.00"
                                                value={refundForm.refund_amount}
                                                onChange={(e) => {
                                                    setRefundForm({ ...refundForm, refund_amount: e.target.value });
                                                    clearRefundFieldError('refund_amount');
                                                }}
                                                style={getFieldInputStyle(Boolean(refundFieldErrors.refund_amount), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 })}
                                            />
                                            <FieldError error={refundFieldErrors.refund_amount} />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Refund Settlement Method <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <select
                                                value={refundForm.refund_method}
                                                onChange={(e) => {
                                                    setRefundForm({ ...refundForm, refund_method: e.target.value });
                                                    clearRefundFieldError('refund_method');
                                                }}
                                                style={getFieldInputStyle(Boolean(refundFieldErrors.refund_method), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' })}
                                            >
                                                <option value="cash">Cash (Counter Payout)</option>
                                                <option value="upi">UPI / Online Refund</option>
                                                <option value="store_credit">Store Credit / Credit Note Voucher</option>
                                            </select>
                                            <FieldError error={refundFieldErrors.refund_method} />
                                        </div>
                                    </div>

                                    <div style={{ marginBottom: 18 }}>
                                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            Refund Reason
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Reason for refund settlement..."
                                            value={refundForm.reason}
                                            onChange={(e) => {
                                                setRefundForm({ ...refundForm, reason: e.target.value });
                                                clearRefundFieldError('reason');
                                            }}
                                            style={getFieldInputStyle(Boolean(refundFieldErrors.reason), { width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 })}
                                        />
                                        <FieldError error={refundFieldErrors.reason} />
                                    </div>
                                </>
                            )}

                            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    style={{
                                        padding: '10px 18px',
                                        background: '#f3f4f6',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 8,
                                        fontSize: 13.5,
                                        fontWeight: 600,
                                        color: '#374151',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={formSubmitting}
                                    style={{
                                        padding: '10px 22px',
                                        background: '#6366f1',
                                        border: 'none',
                                        borderRadius: 8,
                                        fontSize: 13.5,
                                        fontWeight: 600,
                                        color: '#fff',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    {formSubmitting && <BsArrowClockwise size={14} className="spin" />}
                                    {createMode === 'return' ? 'Submit Return Request' : 'Issue Refund'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── Modal: Rejection Reason ──────────────────────────────────────── */}
            {showRejectModal && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 99999,
                    padding: 20,
                }}>
                    <div style={{
                        background: '#fff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: 440,
                        padding: '24px 28px',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                            <span style={{ background: '#fee2e2', color: '#ef4444', padding: 8, borderRadius: 8 }}>
                                <BsXCircleFill size={18} />
                            </span>
                            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#111827' }}>
                                Reject {rejectTarget?.type === 'return' ? 'Return' : 'Refund'} Request
                            </h3>
                        </div>
                        <p style={{ fontSize: 13, color: '#6b7280', margin: '0 0 12px' }}>
                            Please provide a formal rejection reason for audit logs and customer notification:
                        </p>
                        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                            Rejection Reason {rejectTarget?.type === 'return' && <span style={{ color: '#ef4444' }}>*</span>}
                        </label>
                        <textarea
                            rows={3}
                            placeholder="e.g. Returned after 15 days window, product tag missing..."
                            value={rejectionReason}
                            onChange={(e) => {
                                setRejectionReason(e.target.value);
                                if (rejectError) setRejectError('');
                            }}
                            style={getFieldInputStyle(Boolean(rejectError), {
                                width: '100%',
                                padding: '10px 12px',
                                border: '1px solid #d1d5db',
                                borderRadius: 8,
                                fontSize: 13,
                                marginBottom: rejectError ? 4 : 18,
                            })}
                        />
                        {rejectError && (
                            <div style={{ marginBottom: 14 }}>
                                <FieldError error={rejectError} />
                            </div>
                        )}
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                            <button
                                onClick={() => setShowRejectModal(false)}
                                style={{
                                    padding: '8px 16px',
                                    background: '#f3f4f6',
                                    border: '1px solid #d1d5db',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={confirmReject}
                                style={{
                                    padding: '8px 18px',
                                    background: '#ef4444',
                                    border: 'none',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: '#fff',
                                    cursor: 'pointer',
                                }}
                            >
                                Confirm Rejection
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Modal: Return Details ────────────────────────────────────────── */}
            {showDetailsModal && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 99999,
                    padding: 20,
                }}>
                    <div style={{
                        background: '#fff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: 600,
                        maxHeight: '90vh',
                        overflowY: 'auto',
                        padding: '24px 28px',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#111827' }}>
                                {detailsType === 'refund' ? 'Refund Details' : 'Return Specification'}
                            </h2>
                            <button
                                onClick={() => setShowDetailsModal(false)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#9ca3af' }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {loadingDetails || !detailsItem ? (
                            <div style={{ padding: 40, textAlign: 'center', color: '#9ca3af' }}>
                                <BsArrowClockwise size={20} className="spin" />
                                <div style={{ marginTop: 8 }}>
                                    {detailsType === 'refund' ? 'Loading refund information...' : 'Loading return information...'}
                                </div>
                            </div>
                        ) : detailsType === 'refund' ? (
                            <div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>REFUND REFERENCE</div>
                                        <div style={{ fontSize: 14, fontWeight: 700, color: '#4f46e5', marginTop: 2 }}>
                                            REF-{detailsItem.id}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>STATUS</div>
                                        <div style={{ marginTop: 2 }}>{renderStatusBadge(detailsItem.status)}</div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>INVOICE</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>
                                            {detailsItem.invoice_number || `INV-${detailsItem.invoice_id}`}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>REFUND AMOUNT</div>
                                        <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginTop: 2 }}>
                                            {formatExactCurrency(detailsItem.refund_amount || 0)}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>REFUND METHOD</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2, textTransform: 'uppercase' }}>
                                            {detailsItem.refund_method || 'cash'}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>CUSTOMER</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>
                                            {detailsItem.customer_name || (detailsItem.customer_id ? `Customer ${detailsItem.customer_id}` : 'Walk-in Customer')}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>CREDIT NOTE</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#4f46e5', marginTop: 2 }}>
                                            {detailsItem.credit_note_no || (detailsItem.credit_note_id ? `CN-${detailsItem.credit_note_id}` : '—')}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>CREATED DATE</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>
                                            {detailsItem.created_at ? new Date(detailsItem.created_at).toLocaleString('en-IN') : '—'}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ marginBottom: 16 }}>
                                    <div style={{ fontSize: 12, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>REASON / REMARKS</div>
                                    <div style={{ fontSize: 13, color: '#111827', background: '#f9fafb', padding: '10px 14px', borderRadius: 8 }}>
                                        {detailsItem.reason || 'Not specified'}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadRefundPdf(detailsItem.id)}
                                        style={{
                                            padding: '8px 14px',
                                            background: '#eff6ff',
                                            color: '#2563eb',
                                            border: '1px solid #bfdbfe',
                                            borderRadius: 6,
                                            fontWeight: 600,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <BsFileEarmarkPdf size={14} /> Credit Note PDF
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadRefundThermal(detailsItem.id)}
                                        style={{
                                            padding: '8px 14px',
                                            background: '#eef2ff',
                                            color: '#4f46e5',
                                            border: '1px solid #c7d2fe',
                                            borderRadius: 6,
                                            fontWeight: 600,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <BsPrinter size={14} /> Thermal Slip
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowDetailsModal(false)}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#f3f4f6',
                                            border: '1px solid #d1d5db',
                                            borderRadius: 6,
                                            fontWeight: 600,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>RETURN NUMBER</div>
                                        <div style={{ fontSize: 14, fontWeight: 700, color: '#4f46e5', marginTop: 2 }}>
                                            {detailsItem.return_number || `RET-${detailsItem.id}`}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>STATUS</div>
                                        <div style={{ marginTop: 2 }}>{renderStatusBadge(detailsItem.status)}</div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>ORDER ID</div>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>
                                            {detailsItem.order_id}
                                        </div>
                                    </div>
                                    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8 }}>
                                        <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>REFUND AMOUNT</div>
                                        <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginTop: 2 }}>
                                            ₹{Number(detailsItem.refund_amount || detailsItem.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ marginBottom: 16 }}>
                                    <div style={{ fontSize: 12, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>PRIMARY REASON</div>
                                    <div style={{ fontSize: 13, color: '#111827', background: '#f9fafb', padding: '10px 14px', borderRadius: 8 }}>
                                        {detailsItem.reason || 'Not specified'}
                                    </div>
                                </div>

                                {detailsItem.remarks && (
                                    <div style={{ marginBottom: 16 }}>
                                        <div style={{ fontSize: 12, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>REMARKS / NOTES</div>
                                        <div style={{ fontSize: 13, color: '#111827', background: '#f9fafb', padding: '10px 14px', borderRadius: 8 }}>
                                            {detailsItem.remarks}
                                        </div>
                                    </div>
                                )}

                                {Array.isArray(detailsItem.items) && detailsItem.items.length > 0 && (
                                    <div style={{ marginBottom: 18 }}>
                                        <div style={{ fontSize: 12, fontWeight: 600, color: '#6b7280', marginBottom: 8 }}>RETURNED ITEMS LIST</div>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                                            <thead style={{ background: '#f3f4f6' }}>
                                                <tr>
                                                    <th style={{ padding: '8px 10px' }}>Item ID</th>
                                                    <th style={{ padding: '8px 10px' }}>Quantity</th>
                                                    <th style={{ padding: '8px 10px' }}>Condition</th>
                                                    <th style={{ padding: '8px 10px' }}>Reason</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {detailsItem.items.map((it, idx) => (
                                                    <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>{it.order_item_id}</td>
                                                        <td style={{ padding: '8px 10px' }}>{it.quantity}</td>
                                                        <td style={{ padding: '8px 10px', textTransform: 'capitalize' }}>{it.condition || 'good'}</td>
                                                        <td style={{ padding: '8px 10px', color: '#6b7280' }}>{it.reason || '—'}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
                                    <button
                                        onClick={() => handleDownloadSlip(detailsItem.id)}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#eef2ff',
                                            color: '#4f46e5',
                                            border: '1px solid #c7d2fe',
                                            borderRadius: 6,
                                            fontWeight: 600,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                        }}
                                    >
                                        <BsPrinter size={14} /> Open Return Slip
                                    </button>
                                    <button
                                        onClick={() => setShowDetailsModal(false)}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#f3f4f6',
                                            border: '1px solid #d1d5db',
                                            borderRadius: 6,
                                            fontWeight: 600,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(-8px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .spin {
                    animation: spin 1s linear infinite;
                }
                @keyframes spin {
                    100% { transform: rotate(360deg); }
                }
            `}</style>
        </BillingPageShell>
    );
};

export default ReturnsRefundsPage;
