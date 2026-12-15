import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
    createRefund,
    approveRefund,
    rejectRefund,
    getRefundReceiptPdf,
    getRefundThermalSlip,
    createExchangeOrder,
} from '../../services/returnRefundService.js';
import { searchInvoices } from '../../services/invoiceService.js';
import { getOrders } from '../../services/orderService.js';
import { fetchStoreOrdersAndInvoices } from '../../components/customers/customerHelpers.js';
import { useStore } from '../../context/StoreContext';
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

    // ── Available Invoices (for selection) — store-scoped from backend ─────────
    const [availableInvoices, setAvailableInvoices] = useState([]);
    useEffect(() => {
        let cancelled = false;
        const loadStoreInvoices = async () => {
            const storeId = Number(globalStoreId);
            if (!Number.isInteger(storeId) || storeId <= 0) {
                if (!cancelled) setAvailableInvoices([]);
                return;
            }
            try {
                const data = await searchInvoices({ store_id: storeId });
                const list = Array.isArray(data) ? data : (data?.items || data?.data || []);
                if (!cancelled) setAvailableInvoices(list);
            } catch (_) {
                if (!cancelled) setAvailableInvoices([]);
            }
        };
        loadStoreInvoices();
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
    const [showDetailsModal, setShowDetailsModal] = useState(false);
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

    // ── Auto Pre-fill from URL Query Params (from Invoices page) ──────────────
    useEffect(() => {
        const invId = searchParams.get('invoice_id');
        const invNum = searchParams.get('invoice_number');
        const cust = searchParams.get('customer');
        const amt = searchParams.get('amount');
        const act = searchParams.get('action');

        if (invId) {
            if (act === 'return') {
                setActiveTab('returns');
                setCreateMode('return');
                setReturnForm((prev) => ({
                    ...prev,
                    order_id: invId,
                    customer_id: '1',
                    customer_name: cust || 'Walk-in Customer',
                    remarks: `Initiated from Invoice #${invNum || invId} (${cust || 'Walk-in Customer'})`,
                    items: amt && Number(amt) > 0 ? [{ order_item_id: '1', item_name: 'Invoice Item', quantity: 1, unit_price: amt, condition: 'damaged', reason: '' }] : prev.items,
                }));
                setShowCreateModal(true);
                showToast(`Pre-filled Return Request for Invoice #${invNum || invId}`, 'info');
            } else {
                setActiveTab('refunds');
                setCreateMode('refund');
                setRefundForm((prev) => ({
                    ...prev,
                    invoice_id: invId,
                    refund_amount: amt || prev.refund_amount,
                    reason: `Counter refund against Invoice #${invNum || invId} (${cust || 'Walk-in Customer'})`,
                }));
                setShowCreateModal(true);
                showToast(`Pre-filled Refund Request for Invoice #${invNum || invId}`, 'info');
            }
        }
    }, [searchParams]);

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

            const returnsPromise = getOrderReturns({ limit: 100, ...storeParams }).catch(() => null);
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

            const storeOrderIds = new Set(
                (storeRefs?.storeOrders || [])
                    .map((o) => Number(o?.id ?? o?.order_id))
                    .filter((id) => Number.isFinite(id) && id > 0)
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
                return Number.isFinite(oid) && oid > 0 && storeOrderIds.has(oid);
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
        if (!window.confirm(`Are you sure you want to approve Return #RET-${returnId}?`)) return;
        setActionLoadingId(`approve-return-${returnId}`);
        try {
            await approveOrderReturn(returnId);
            showToast(`Return #RET-${returnId} approved successfully!`);
            fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to approve return', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleCompleteReturn = async (returnId) => {
        if (!window.confirm(`Complete Return #RET-${returnId}? This will restock valid items to active inventory.`)) return;
        setActionLoadingId(`complete-return-${returnId}`);
        try {
            await completeOrderReturn(returnId);
            showToast(`Return #RET-${returnId} completed and restocked to inventory!`);
            fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to complete return', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleApproveRefund = async (refundId) => {
        if (!window.confirm(`Approve refund request #REF-${refundId}?`)) return;
        setActionLoadingId(`approve-refund-${refundId}`);
        try {
            await approveRefund(refundId);
            showToast(`Refund #REF-${refundId} approved successfully!`);
            fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to approve refund', 'error');
        } finally {
            setActionLoadingId(null);
        }
    };

    const openRejectModal = (id, type) => {
        setRejectTarget({ id, type });
        setRejectionReason('');
        setShowRejectModal(true);
    };

    const confirmReject = async () => {
        if (!rejectTarget) return;
        const reason = rejectionReason.trim() || 'Return policy terms not met';
        setActionLoadingId(`reject-${rejectTarget.type}-${rejectTarget.id}`);
        try {
            if (rejectTarget.type === 'return') {
                await rejectOrderReturn(rejectTarget.id, reason);
                showToast(`Return #RET-${rejectTarget.id} rejected.`);
            } else {
                await rejectRefund(rejectTarget.id, reason);
                showToast(`Refund #REF-${rejectTarget.id} rejected.`);
            }
            setShowRejectModal(false);
            fetchData();
        } catch (err) {
            showToast(err.message || 'Failed to reject request', 'error');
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

    // ── View Details Handler ──────────────────────────────────────────────────
    const handleViewDetails = async (returnId) => {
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
        setFormSubmitting(true);

        try {
            if (createMode === 'return') {
                const rawOrderId = String(returnForm.order_id || '').trim();
                const rawCustId = String(returnForm.customer_id || '').trim();

                if (!rawOrderId) throw new Error('Order ID or Invoice Number is required.');
                if (!rawCustId) throw new Error('Customer ID or Name is required.');

                const finalReason = returnForm.reason === 'Other'
                    ? (returnForm.custom_reason.trim() || 'Other customer return')
                    : returnForm.reason;

                const validItems = returnForm.items
                    .filter((it) => it.order_item_id && String(it.order_item_id).trim().length > 0)
                    .map((it, idx) => ({
                        id: idx + 1,
                        order_item_id: it.order_item_id,
                        product_name: it.item_name || `Item ${it.order_item_id}`,
                        quantity: Number(it.quantity) || 1,
                        unit_price: parseFloat(it.unit_price) || 0,
                        condition: it.condition || 'good',
                        reason: it.reason || finalReason,
                    }));

                if (validItems.length === 0) {
                    throw new Error('Please specify at least one item with valid Item ID or SKU.');
                }

                // Dynamic total computed strictly from item quantity and item unit prices
                const calculatedTotal = validItems.reduce((acc, it) => acc + (it.quantity * it.unit_price), 0);

                const newReturnRecord = {
                    id: Date.now(),
                    return_number: `RET-${Date.now().toString().slice(-6)}`,
                    order_id: rawOrderId,
                    customer_id: rawCustId,
                    customer_name: returnForm.customer_name || `Customer #${rawCustId}`,
                    reason: finalReason,
                    remarks: returnForm.remarks,
                    return_type: returnForm.return_type,
                    status: 'requested',
                    refund_amount: calculatedTotal,
                    total_amount: calculatedTotal,
                    created_at: new Date().toISOString(),
                    items: validItems,
                };

                let apiSucceeded = false;
                try {
                    await createOrderReturn({
                        order_id: !isNaN(Number(rawOrderId)) ? Number(rawOrderId) : 1,
                        customer_id: !isNaN(Number(rawCustId)) ? Number(rawCustId) : 1,
                        reason: finalReason,
                        remarks: returnForm.remarks,
                        return_type: returnForm.return_type,
                        items: validItems.map(it => ({
                            order_item_id: !isNaN(Number(it.order_item_id)) ? Number(it.order_item_id) : 1,
                            quantity: it.quantity,
                            condition: it.condition,
                            reason: it.reason,
                        })),
                    });
                    apiSucceeded = true;
                } catch (err) {
                    console.warn('[Returns] Backend API notice, saving locally:', err.message);
                }

                // Persist locally
                try {
                    const existing = JSON.parse(localStorage.getItem('retail_order_returns') || '[]');
                    localStorage.setItem('retail_order_returns', JSON.stringify([newReturnRecord, ...existing]));
                } catch (_) {}

                if (apiSucceeded) {
                    showToast('Order Return request created successfully via Backend API!', 'success');
                } else {
                    showToast('Backend Return API unavailable. Return saved to Local Storage Buffer.', 'warning');
                }
            } else {
                const rawInvId = String(refundForm.invoice_id || '').trim();
                const amt = parseFloat(refundForm.refund_amount);

                if (!rawInvId) throw new Error('Invoice ID or Number is required.');
                if (isNaN(amt) || amt <= 0) {
                    throw new Error('A valid positive refund amount is required.');
                }

                const newRefundRecord = {
                    id: Date.now(),
                    invoice_id: rawInvId,
                    invoice_number: rawInvId.startsWith('INV') ? rawInvId : `INV-${rawInvId}`,
                    customer_name: refundForm.customer_name || 'Walk-in Customer',
                    refund_amount: amt,
                    refund_method: refundForm.refund_method,
                    reason: refundForm.reason,
                    status: 'completed',
                    created_at: new Date().toISOString(),
                };

                let apiSucceeded = false;
                try {
                    await createRefund({
                        invoice_id: !isNaN(Number(rawInvId)) ? Number(rawInvId) : 1,
                        refund_amount: amt,
                        refund_method: refundForm.refund_method,
                        reason: refundForm.reason,
                    });
                    apiSucceeded = true;
                } catch (err) {
                    console.warn('[Refunds] Backend API notice, saving locally:', err.message);
                }

                // If store credit / credit note chosen, also save an automatic credit note!
                if (refundForm.refund_method === 'credit_note' || refundForm.refund_method === 'store_credit') {
                    try {
                        const cnList = JSON.parse(localStorage.getItem('retail_credit_notes') || '[]');
                        const cnNo = `CN-${Date.now().toString().slice(-6)}`;
                        const newCn = {
                            id: Date.now(),
                            credit_note_no: cnNo,
                            credit_note_number: cnNo,
                            invoice_id: rawInvId,
                            refund_amount: amt,
                            taxable_amount: Math.round((amt / 1.18) * 100) / 100,
                            cgst_amount: Math.round(((amt / 1.18) * 0.09) * 100) / 100,
                            sgst_amount: Math.round(((amt / 1.18) * 0.09) * 100) / 100,
                            igst_amount: 0,
                            gst_rate: 18,
                            status: 'active',
                            reason: refundForm.reason || 'Store Credit Voucher for Return',
                            created_at: new Date().toISOString(),
                        };
                        localStorage.setItem('retail_credit_notes', JSON.stringify([newCn, ...cnList]));
                    } catch (_) {}
                }

                // Persist locally
                try {
                    const existing = JSON.parse(localStorage.getItem('retail_refunds') || '[]');
                    localStorage.setItem('retail_refunds', JSON.stringify([newRefundRecord, ...existing]));
                } catch (_) {}

                if (apiSucceeded) {
                    showToast(`Refund of ₹${amt.toFixed(2)} processed via Backend API (${refundForm.refund_method.toUpperCase()})!`, 'success');
                } else {
                    showToast(`Refund of ₹${amt.toFixed(2)} saved to Local Buffer (Backend API unavailable/pending)`, 'warning');
                }
            }

            setShowCreateModal(false);
            // Reset forms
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
            fetchData();
        } catch (err) {
            showToast(err.message || 'Submission failed', 'error');
        } finally {
            setFormSubmitting(false);
        }
    };

    // ── Helper Badges ─────────────────────────────────────────────────────────
    const renderStatusBadge = (status) => {
        const s = String(status || '').toLowerCase();
        let bg = '#f3f4f6';
        let color = '#4b5563';
        let text = status || 'Pending';

        if (s.includes('request') || s.includes('pending')) {
            bg = '#fef3c7';
            color = '#b45309';
            text = 'Requested';
        } else if (s.includes('approv')) {
            bg = '#e0f2fe';
            color = '#0369a1';
            text = 'Approved';
        } else if (s.includes('complete')) {
            bg = '#ecfdf5';
            color = '#047857';
            text = 'Completed';
        } else if (s.includes('reject')) {
            bg = '#fef2f2';
            color = '#b91c1c';
            text = 'Rejected';
        }

        return (
            <span style={{
                padding: '4px 10px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
                background: bg,
                color,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
            }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />
                {text}
            </span>
        );
    };

    return (
        <div className="dash-page dash-page--full">
            {/* ── Toast Alert ──────────────────────────────────────────────────── */}
            {toast && (
                <div style={{
                    position: 'fixed',
                    top: 24,
                    right: 24,
                    zIndex: 9999,
                    background: toast.type === 'error' ? '#ef4444' : '#10b981',
                    color: '#fff',
                    padding: '12px 20px',
                    borderRadius: 10,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 14,
                    fontWeight: 500,
                    animation: 'fadeIn 0.2s ease-in-out',
                }}>
                    {toast.type === 'error' ? <BsExclamationCircleFill size={18} /> : <BsCheckCircleFill size={18} />}
                    <span>{toast.message}</span>
                </div>
            )}

            {/* ── Page Header ──────────────────────────────────────────────────── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 0, paddingBottom: 14, borderBottom: '1px solid #e5e7eb' }}>
                <div>
                    <h1 style={{ fontSize: 24, fontWeight: 700, color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ background: '#eef2ff', color: '#6366f1', padding: '8px 12px', borderRadius: 10, display: 'inline-flex' }}>
                            <BsArrowReturnLeft size={22} />
                        </span>
                        Returns & Refunds
                        {backendStatus.returns === 'api' ? (
                            <span style={{ fontSize: 11, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: 6, fontWeight: 600 }}>
                                API Connected
                            </span>
                        ) : (
                            <span style={{ fontSize: 11, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', padding: '3px 8px', borderRadius: 6, fontWeight: 600 }}>
                                Local Storage Buffer (Backend Pending)
                            </span>
                        )}
                    </h1>
                    <p style={{ margin: '6px 0 0', color: '#6b7280', fontSize: 14 }}>
                        Customer return requests, inventory restock reversals, and manager refund authorization
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '10px 18px',
                            background: '#6366f1',
                            border: 'none',
                            borderRadius: 8,
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: '#fff',
                            cursor: 'pointer',
                            boxShadow: '0 2px 6px rgba(99, 102, 241, 0.25)',
                        }}
                    >
                        <BsPlus size={18} />
                        New Return Request
                    </button>
                </div>
            </div>

            {/* ── Top KPI StatCards ────────────────────────────────────────────── */}
            <div className="adm-kpi-grid">
                <div className="adm-kpi-card">
                    <div className="adm-kpi-top">
                        <div className="adm-kpi-icon" style={{ background: '#eef2ff', color: '#6366f1' }}>
                            <BsArrowReturnLeft size={18} />
                        </div>
                    </div>
                    <p className="adm-kpi-label">Total Return Requests</p>
                    <p className="adm-kpi-value">{stats.total_returns}</p>
                    <p className="adm-kpi-sub" title={formatExactCurrency(stats.total_refund_amount || 0)}>
                        {formatCompactCurrency(stats.total_refund_amount || 0)} Total Value
                    </p>
                </div>

                <div className="adm-kpi-card">
                    <div className="adm-kpi-top">
                        <div className="adm-kpi-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                            <BsExclamationCircleFill size={18} />
                        </div>
                    </div>
                    <p className="adm-kpi-label">Pending Approval</p>
                    <p className="adm-kpi-value" style={{ color: '#d97706' }}>{stats.requested_count}</p>
                    <p className="adm-kpi-sub" style={{ color: '#b45309' }}>
                        Requires manager authorization
                    </p>
                </div>

                <div className="adm-kpi-card">
                    <div className="adm-kpi-top">
                        <div className="adm-kpi-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                            <BsBoxSeam size={18} />
                        </div>
                    </div>
                    <p className="adm-kpi-label">Completed & Restocked</p>
                    <p className="adm-kpi-value" style={{ color: '#059669' }}>{stats.completed_count}</p>
                    <p className="adm-kpi-sub">
                        Inventory returned to shelf
                    </p>
                </div>

                <div className="adm-kpi-card">
                    <div className="adm-kpi-top">
                        <div className="adm-kpi-icon" style={{ background: '#f0fdf4', color: '#16a34a' }}>
                            <BsCurrencyRupee size={18} />
                        </div>
                    </div>
                    <p className="adm-kpi-label">Financial Refunds</p>
                    <p className="adm-kpi-value">{refundsList.length}</p>
                    <p className="adm-kpi-sub">
                        Vouchers & direct payouts
                    </p>
                </div>
            </div>

            {/* ── Main Container ───────────────────────────────────────────────── */}
            <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                {/* ── Tab Switcher Header ──────────────────────────────────────── */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e5e7eb', background: '#fafafa', flexWrap: 'wrap', gap: 12 }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            onClick={() => setActiveTab('returns')}
                            style={{
                                padding: '8px 16px',
                                borderRadius: 8,
                                border: 'none',
                                fontSize: 13.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                                background: activeTab === 'returns' ? '#6366f1' : 'transparent',
                                color: activeTab === 'returns' ? '#fff' : '#6b7280',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsArrowReturnLeft size={14} />
                            Order Returns & RMAs
                            <span style={{
                                background: activeTab === 'returns' ? 'rgba(255,255,255,0.25)' : '#e5e7eb',
                                color: activeTab === 'returns' ? '#fff' : '#374151',
                                padding: '1px 7px',
                                borderRadius: 12,
                                fontSize: 11.5,
                            }}>
                                {returnsList.length}
                            </span>
                        </button>

                        <button
                            onClick={() => setActiveTab('refunds')}
                            style={{
                                padding: '8px 16px',
                                borderRadius: 8,
                                border: 'none',
                                fontSize: 13.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                                background: activeTab === 'refunds' ? '#6366f1' : 'transparent',
                                color: activeTab === 'refunds' ? '#fff' : '#6b7280',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsCurrencyRupee size={14} />
                            Financial Refunds
                            <span style={{
                                background: activeTab === 'refunds' ? 'rgba(255,255,255,0.25)' : '#e5e7eb',
                                color: activeTab === 'refunds' ? '#fff' : '#374151',
                                padding: '1px 7px',
                                borderRadius: 12,
                                fontSize: 11.5,
                            }}>
                                {refundsList.length}
                            </span>
                        </button>

                        <button
                            onClick={() => setActiveTab('pending')}
                            style={{
                                padding: '8px 16px',
                                borderRadius: 8,
                                border: 'none',
                                fontSize: 13.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                                background: activeTab === 'pending' ? '#6366f1' : 'transparent',
                                color: activeTab === 'pending' ? '#fff' : '#6b7280',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsExclamationCircleFill size={14} color={activeTab === 'pending' ? '#fff' : '#d97706'} />
                            Pending Queue
                            {pendingList.length > 0 && (
                                <span style={{
                                    background: '#ef4444',
                                    color: '#fff',
                                    padding: '1px 7px',
                                    borderRadius: 12,
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                }}>
                                    {pendingList.length}
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Filter and Search Bar */}
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <div style={{ position: 'relative', width: 280 }}>
                            <BsSearch style={{ position: 'absolute', left: 12, top: 11, color: '#9ca3af' }} />
                            <input
                                type="text"
                                placeholder={activeTab === 'returns' ? "Search Return #, Order #..." : "Search Invoice #, Customer..."}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '8px 12px 8px 36px',
                                    border: '1px solid #d1d5db',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    outline: 'none',
                                }}
                            />
                        </div>

                        {activeTab !== 'pending' && (
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                style={{
                                    padding: '8px 12px',
                                    border: '1px solid #d1d5db',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    color: '#374151',
                                    outline: 'none',
                                    background: '#fff',
                                    cursor: 'pointer',
                                }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="requested">Requested / Pending</option>
                                <option value="approved">Approved</option>
                                <option value="completed">Completed</option>
                                <option value="rejected">Rejected</option>
                            </select>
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
                                    <th style={{ padding: '9px 14px' }}>Return #</th>
                                    <th style={{ padding: '9px 14px' }}>Order ID</th>
                                    <th style={{ padding: '9px 14px' }}>Customer ID</th>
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
                                        <td colSpan="10" style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                                            <BsArrowClockwise size={20} className="spin" style={{ marginBottom: 8 }} />
                                            <div>Loading order returns records...</div>
                                        </td>
                                    </tr>
                                ) : paginatedReturns.length === 0 ? (
                                    <tr>
                                        <td colSpan="10" style={{ padding: '48px 18px', textAlign: 'center', color: '#9ca3af' }}>
                                            <BsArrowReturnLeft size={32} style={{ color: '#d1d5db', marginBottom: 8 }} />
                                            <div style={{ fontSize: 14, fontWeight: 600, color: '#374151' }}>No return records found</div>
                                            <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 4 }}>
                                                {search ? "No returns matched your search criteria." : "Create your first customer return request to track RMA items."}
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
                                                style={{ borderBottom: '1px solid #f3f4f6', transition: 'background 0.15s ease' }}
                                                onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                            >
                                                <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                    {serialNumber}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontWeight: 700, color: '#6366f1' }}>
                                                    {returnNum}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#374151', fontWeight: 600 }}>
                                                    #{row.order_id}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#4b5563' }}>
                                                    Customer #{row.customer_id}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#374151', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.reason}>
                                                    {row.reason}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span style={{
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                        fontSize: 11.5,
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
                                                    style={{ padding: '9px 14px', fontWeight: 700, color: '#111827', width: 120, minWidth: 120, maxWidth: 120, ...COMPACT_AMOUNT_CELL_STYLE }}
                                                >
                                                    {formatCompactCurrency(row.refund_amount || row.total_amount || 0)}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    {renderStatusBadge(row.status)}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#6b7280', fontSize: 12 }}>
                                                    {row.created_at ? new Date(row.created_at).toLocaleDateString('en-IN') : '—'}
                                                </td>
                                                <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                                                        {/* Manager Actions */}
                                                        {(status === 'requested' || status === 'pending') && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleApproveReturn(row.id)}
                                                                    disabled={isActionLoading}
                                                                    title="Approve Return"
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
                                                                        transition: 'all 0.15s ease'
                                                                    }}
                                                                    onMouseEnter={e => { e.currentTarget.style.background = '#ecfdf5'; e.currentTarget.style.borderColor = '#a7f3d0'; }}
                                                                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                                >
                                                                    <BsCheckLg size={13} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openRejectModal(row.id, 'return')}
                                                                    disabled={isActionLoading}
                                                                    title="Reject Return"
                                                                    style={{
                                                                        width: 28,
                                                                        height: 28,
                                                                        borderRadius: 6,
                                                                        border: '1px solid #e5e7eb',
                                                                        background: '#ffffff',
                                                                        color: '#dc2626',
                                                                        cursor: 'pointer',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        transition: 'all 0.15s ease'
                                                                    }}
                                                                    onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.borderColor = '#fca5a5'; }}
                                                                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                                >
                                                                    <BsX size={15} />
                                                                </button>
                                                            </>
                                                        )}

                                                        {status === 'approved' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCompleteReturn(row.id)}
                                                                disabled={isActionLoading}
                                                                title="Complete & Restock Inventory"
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
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                                onMouseEnter={e => { e.currentTarget.style.background = '#eff6ff'; e.currentTarget.style.borderColor = '#bfdbfe'; }}
                                                                onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                            >
                                                                <BsBoxSeam size={12} />
                                                            </button>
                                                        )}

                                                        {/* Details and Slip Buttons */}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleViewDetails(row.id)}
                                                            title="View Details"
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
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsEye size={13} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => handleDownloadSlip(row.id)}
                                                            title="Print/Preview RMA Slip"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: '#ffffff',
                                                                color: '#374151',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease'
                                                            }}
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsPrinter size={13} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>

                        {/* Pagination Controls for Order Returns */}
                        <div style={{ padding: '10px 16px', borderTop: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f9fafb', flexWrap: 'wrap', gap: 10 }}>
                            <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                                Showing <strong>{filteredReturns.length > 0 ? (pageReturns - 1) * pageSizeReturns + 1 : 0}</strong> to <strong>{Math.min(pageReturns * pageSizeReturns, filteredReturns.length)}</strong> of <strong>{filteredReturns.length}</strong> returns
                            </p>

                            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                                {/* Entries per Page Dropdown */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 12, color: '#4b5563', fontWeight: 600 }}>Entries per page:</span>
                                    <select
                                        className="ec-input"
                                        value={pageSizeReturns}
                                        onChange={e => {
                                            setPageSizeReturns(Number(e.target.value));
                                            setPageReturns(1);
                                        }}
                                        style={{
                                            height: 32,
                                            fontSize: 12,
                                            padding: '0 8px',
                                            borderRadius: 6,
                                            background: '#ffffff',
                                            border: '1px solid #d1d5db',
                                            cursor: 'pointer',
                                            fontWeight: 600,
                                            color: '#374151',
                                        }}
                                    >
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                </div>

                                {/* Navigation Controls: Arrows only */}
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        className="adm-btn-secondary"
                                        disabled={pageReturns === 1}
                                        onClick={() => setPageReturns(prev => Math.max(1, prev - 1))}
                                        title="Previous Page"
                                        aria-label="Previous Page"
                                        style={{
                                            width: 32,
                                            height: 32,
                                            padding: 0,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRadius: 6,
                                        }}
                                    >
                                        <BsChevronLeft size={14} />
                                    </button>

                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#374151', padding: '0 6px' }}>
                                        Page {pageReturns} of {totalPagesReturns || 1}
                                    </span>

                                    <button
                                        type="button"
                                        className="adm-btn-secondary"
                                        disabled={pageReturns >= totalPagesReturns}
                                        onClick={() => setPageReturns(prev => Math.min(totalPagesReturns, prev + 1))}
                                        title="Next Page"
                                        aria-label="Next Page"
                                        style={{
                                            width: 32,
                                            height: 32,
                                            padding: 0,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRadius: 6,
                                        }}
                                    >
                                        <BsChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Tab Content: 2. Financial Refunds ────────────────────────────── */}
                {activeTab === 'refunds' && (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <tr>
                                    <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                    <th style={{ padding: '9px 14px' }}>Refund ID</th>
                                    <th style={{ padding: '9px 14px' }}>Invoice #</th>
                                    <th style={{ padding: '9px 14px' }}>Customer</th>
                                    <th style={{ padding: '9px 14px', width: 115, minWidth: 115, maxWidth: 115, textAlign: 'right', whiteSpace: 'nowrap' }}>Amount</th>
                                    <th style={{ padding: '9px 14px' }}>Method</th>
                                    <th style={{ padding: '9px 14px' }}>Credit Note #</th>
                                    <th style={{ padding: '9px 14px' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Date</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan="10" style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                                            <BsArrowClockwise size={20} className="spin" style={{ marginBottom: 8 }} />
                                            <div>Loading financial refunds...</div>
                                        </td>
                                    </tr>
                                ) : filteredRefunds.length === 0 ? (
                                    <tr>
                                        <td colSpan="10" style={{ padding: '48px 18px', textAlign: 'center', color: '#9ca3af' }}>
                                            <BsCurrencyRupee size={32} style={{ color: '#d1d5db', marginBottom: 8 }} />
                                            <div style={{ fontSize: 14, fontWeight: 600, color: '#374151' }}>No financial refund records found</div>
                                            <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 4 }}>
                                                Process customer counter refunds or initiate credit notes.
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
                                                style={{ borderBottom: '1px solid #f3f4f6', transition: 'background 0.15s ease' }}
                                                onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                            >
                                                <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                    {(pageRefunds - 1) * pageSizeRefunds + idx + 1}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontWeight: 700, color: '#6366f1' }}>
                                                    REF-{row.id}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontWeight: 600, color: '#374151' }}>
                                                    {row.invoice_number || `INV-${row.invoice_id}`}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#4b5563' }}>
                                                    {row.customer_name || (row.customer_id ? `Customer #${row.customer_id}` : 'Walk-in Customer')}
                                                </td>
                                                <td
                                                    title={formatExactCurrency(row.refund_amount || 0)}
                                                    style={{ padding: '9px 14px', fontWeight: 700, color: '#111827', width: 115, minWidth: 115, maxWidth: 115, ...COMPACT_AMOUNT_CELL_STYLE }}
                                                >
                                                    {formatCompactCurrency(row.refund_amount || 0)}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    <span style={{
                                                        padding: '3px 8px',
                                                        borderRadius: 6,
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        background: '#f3f4f6',
                                                        color: '#374151',
                                                        textTransform: 'uppercase',
                                                    }}>
                                                        {row.refund_method || 'cash'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#4f46e5', fontWeight: 600 }}>
                                                    {row.credit_note_no || (row.credit_note_id ? `CN-${row.credit_note_id}` : '—')}
                                                </td>
                                                <td style={{ padding: '9px 14px' }}>
                                                    {renderStatusBadge(row.status)}
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#6b7280', fontSize: 12 }}>
                                                    {row.created_at ? new Date(row.created_at).toLocaleDateString('en-IN') : '—'}
                                                </td>
                                                <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                                                        {(status === 'pending' || status === 'requested') && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleApproveRefund(row.id)}
                                                                    disabled={isActionLoading}
                                                                    title="Approve Refund"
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
                                                                    onMouseEnter={e => { e.currentTarget.style.background = '#ecfdf5'; e.currentTarget.style.borderColor = '#10b981'; }}
                                                                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                                >
                                                                    <BsCheckCircleFill size={14} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openRejectModal(row.id, 'refund')}
                                                                    disabled={isActionLoading}
                                                                    title="Reject Refund"
                                                                    style={{
                                                                        width: 28,
                                                                        height: 28,
                                                                        borderRadius: 6,
                                                                        border: '1px solid #e5e7eb',
                                                                        background: '#ffffff',
                                                                        color: '#dc2626',
                                                                        cursor: 'pointer',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        transition: 'all 0.15s ease',
                                                                    }}
                                                                    onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.borderColor = '#ef4444'; }}
                                                                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                                >
                                                                    <BsXCircleFill size={14} />
                                                                </button>
                                                            </>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDownloadRefundPdf(row.id)}
                                                            disabled={isActionLoading}
                                                            title="Download Credit Note / Refund PDF"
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
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#eff6ff'; e.currentTarget.style.borderColor = '#bfdbfe'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsFileEarmarkPdf size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDownloadRefundThermal(row.id)}
                                                            disabled={isActionLoading}
                                                            title="Preview 80mm ESC/POS Thermal Slip"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: '#ffffff',
                                                                color: '#4b5563',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.15s ease',
                                                            }}
                                                            onMouseEnter={e => { e.currentTarget.style.background = '#f3f4f6'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                                                            onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e5e7eb'; }}
                                                        >
                                                            <BsPrinter size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>

                        {/* Pagination Controls for Financial Refunds */}
                        <div style={{ padding: '10px 16px', borderTop: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f9fafb', flexWrap: 'wrap', gap: 10 }}>
                            <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                                Showing <strong>{filteredRefunds.length > 0 ? (pageRefunds - 1) * pageSizeRefunds + 1 : 0}</strong> to <strong>{Math.min(pageRefunds * pageSizeRefunds, filteredRefunds.length)}</strong> of <strong>{filteredRefunds.length}</strong> records
                            </p>

                            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                                {/* Entries per Page Dropdown */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 12, color: '#4b5563', fontWeight: 600 }}>Entries per page:</span>
                                    <select
                                        className="ec-input"
                                        value={pageSizeRefunds}
                                        onChange={e => {
                                            setPageSizeRefunds(Number(e.target.value));
                                            setPageRefunds(1);
                                        }}
                                        style={{
                                            height: 32,
                                            fontSize: 12,
                                            padding: '0 8px',
                                            borderRadius: 6,
                                            background: '#ffffff',
                                            border: '1px solid #d1d5db',
                                            cursor: 'pointer',
                                            fontWeight: 600,
                                            color: '#374151',
                                        }}
                                    >
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                </div>

                                {/* Navigation Controls: Arrows only */}
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        className="adm-btn-secondary"
                                        disabled={pageRefunds === 1}
                                        onClick={() => setPageRefunds(prev => Math.max(1, prev - 1))}
                                        title="Previous Page"
                                        aria-label="Previous Page"
                                        style={{
                                            width: 32,
                                            height: 32,
                                            padding: 0,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRadius: 6,
                                        }}
                                    >
                                        <BsChevronLeft size={14} />
                                    </button>

                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#374151', padding: '0 6px' }}>
                                        Page {pageRefunds} of {totalPagesRefunds || 1}
                                    </span>

                                    <button
                                        type="button"
                                        className="adm-btn-secondary"
                                        disabled={pageRefunds >= totalPagesRefunds}
                                        onClick={() => setPageRefunds(prev => Math.min(totalPagesRefunds, prev + 1))}
                                        title="Next Page"
                                        aria-label="Next Page"
                                        style={{
                                            width: 32,
                                            height: 32,
                                            padding: 0,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRadius: 6,
                                        }}
                                    >
                                        <BsChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Tab Content: 3. Pending Approvals Queue ─────────────────────── */}
                {activeTab === 'pending' && (
                    <div style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <BsShieldCheck size={20} color="#6366f1" />
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                Manager Review & Authorization Queue
                            </h3>
                        </div>
                        {pendingList.length === 0 ? (
                            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#9ca3af', border: '1px dashed #e5e7eb', borderRadius: 10 }}>
                                <BsCheckCircleFill size={32} style={{ color: '#10b981', marginBottom: 8 }} />
                                <div style={{ fontSize: 14, fontWeight: 600, color: '#111827' }}>All Caught Up!</div>
                                <div style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
                                    There are currently no refund or return requests awaiting manager sign-off.
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
                                {pendingList.map((item) => (
                                    <div
                                        key={item.id}
                                        style={{
                                            border: '1px solid #fcd34d',
                                            borderRadius: 12,
                                            padding: 16,
                                            background: '#fffbeb',
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <span style={{ fontWeight: 700, color: '#b45309', fontSize: 13 }}>REF-{item.id}</span>
                                            <span style={{ background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>
                                                Pending Review
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 13, color: '#374151', marginBottom: 4 }}>
                                            <strong>Invoice:</strong> {item.invoice_number || `INV-${item.invoice_id}`}
                                        </div>
                                        <div style={{ fontSize: 13, color: '#374151', marginBottom: 4 }}>
                                            <strong>Customer:</strong> {item.customer_name || 'Walk-in Customer'}
                                        </div>
                                        <div
                                            title={formatExactCurrency(item.refund_amount || 0)}
                                            style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '8px 0', whiteSpace: 'nowrap' }}
                                        >
                                            {formatCompactCurrency(item.refund_amount || 0)}
                                        </div>
                                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
                                            {item.reason || 'No remarks provided'}
                                        </div>
                                        <div style={{ display: 'flex', gap: 8 }}>
                                            <button
                                                onClick={() => handleApproveRefund(item.id)}
                                                style={{
                                                    flex: 1,
                                                    padding: '8px 12px',
                                                    background: '#10b981',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: 6,
                                                    fontWeight: 600,
                                                    fontSize: 12.5,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Approve
                                            </button>
                                            <button
                                                onClick={() => openRejectModal(item.id, 'refund')}
                                                style={{
                                                    flex: 1,
                                                    padding: '8px 12px',
                                                    background: '#ef4444',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: 6,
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

                        <form onSubmit={handleCreateSubmit}>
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
                                                                order_item_id: it.product_id || it.id || String(i + 1),
                                                                item_name: it.product_name || it.name || `Item ${it.product_id || i + 1}`,
                                                                quantity: it.quantity || 1,
                                                                unit_price: it.unit_price || it.price || '',
                                                                condition: 'good',
                                                                reason: '',
                                                            }));
                                                        }
                                                        setReturnForm(prev => ({
                                                            ...prev,
                                                            order_id: selected.id || selected.order_id || 101,
                                                            customer_id: selected.customer_id || 1,
                                                            customer_name: selected.customer_name || selected.customer || 'Customer',
                                                            remarks: `Return for Invoice #${selected.invoice_number || selected.id} (${selected.customer_name || selected.customer || 'Customer'})`,
                                                            items: populatedItems,
                                                        }));
                                                    }
                                                }}
                                                style={{ width: '100%', padding: '8px 12px', border: '1px solid #c7d2fe', borderRadius: 8, fontSize: 12.5, background: '#f5f3ff' }}
                                            >
                                                <option value="">-- Choose an existing invoice --</option>
                                                {availableInvoices.map((inv, i) => (
                                                    <option key={i} value={inv.id}>
                                                        #{inv.invoice_number || inv.id} — {inv.customer_name || inv.customer || 'Walk-in'} (₹{Number(inv.total_amount || inv.total || 0).toFixed(2)})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Order ID / Invoice # <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="e.g. 101 or INV-869823"
                                                value={returnForm.order_id}
                                                onChange={(e) => setReturnForm({ ...returnForm, order_id: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                            />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Customer ID / Name <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="e.g. 1 or Walk-in Customer"
                                                value={returnForm.customer_id}
                                                onChange={(e) => setReturnForm({ ...returnForm, customer_id: e.target.value, customer_name: isNaN(Number(e.target.value)) ? e.target.value : returnForm.customer_name })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                            />
                                        </div>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Return Reason
                                            </label>
                                            <select
                                                value={returnForm.reason}
                                                onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                                            >
                                                <option value="Defective product">Defective product</option>
                                                <option value="Damaged in transit">Damaged in transit</option>
                                                <option value="Wrong item received">Wrong item received</option>
                                                <option value="Size / Fit mismatch">Size / Fit mismatch</option>
                                                <option value="Customer changed mind">Customer changed mind</option>
                                                <option value="Other">Other (Custom reason)</option>
                                            </select>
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
                                                required
                                                placeholder="Explain return reason..."
                                                value={returnForm.custom_reason}
                                                onChange={(e) => setReturnForm({ ...returnForm, custom_reason: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                            />
                                        </div>
                                    )}

                                    {/* Items Table */}
                                    <div style={{ marginBottom: 14, border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, background: '#fafafa' }}>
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
                                            <span>Item ID / SKU *</span>
                                            <span>Qty *</span>
                                            <span>Unit Price (₹)</span>
                                            <span>Condition</span>
                                            <span></span>
                                        </div>

                                        {returnForm.items.map((item, idx) => (
                                            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 80px 100px 1.1fr auto', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                                                <input
                                                    type="text"
                                                    required
                                                    placeholder="Item ID / SKU"
                                                    value={item.order_item_id}
                                                    onChange={(e) => updateItemRow(idx, 'order_item_id', e.target.value)}
                                                    style={{ padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
                                                />
                                                <input
                                                    type="number"
                                                    min="1"
                                                    required
                                                    placeholder="Qty"
                                                    value={item.quantity}
                                                    onChange={(e) => updateItemRow(idx, 'quantity', e.target.value)}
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
                                            onChange={(e) => setReturnForm({ ...returnForm, remarks: e.target.value })}
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, resize: 'vertical' }}
                                        />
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
                                            required
                                            placeholder="e.g. 1001 or INV-869823"
                                            value={refundForm.invoice_id}
                                            onChange={(e) => setRefundForm({ ...refundForm, invoice_id: e.target.value })}
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                        />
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
                                                required
                                                placeholder="0.00"
                                                value={refundForm.refund_amount}
                                                onChange={(e) => setRefundForm({ ...refundForm, refund_amount: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                            />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                                Refund Settlement Method <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <select
                                                value={refundForm.refund_method}
                                                onChange={(e) => setRefundForm({ ...refundForm, refund_method: e.target.value })}
                                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                                            >
                                                <option value="cash">Cash (Counter Payout)</option>
                                                <option value="upi">UPI / Online Refund</option>
                                                <option value="store_credit">Store Credit / Credit Note Voucher</option>
                                            </select>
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
                                            onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                                            style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                        />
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
                        <p style={{ fontSize: 13, color: '#6b7280', margin: '0 0 16px' }}>
                            Please provide a formal rejection reason for audit logs and customer notification:
                        </p>
                        <textarea
                            rows={3}
                            required
                            placeholder="e.g. Returned after 15 days window, product tag missing..."
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '10px 12px',
                                border: '1px solid #d1d5db',
                                borderRadius: 8,
                                fontSize: 13,
                                marginBottom: 18,
                            }}
                        />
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
                                Return Specification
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
                                <div style={{ marginTop: 8 }}>Loading return information...</div>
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
                                            #{detailsItem.order_id}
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
                                                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>#{it.order_item_id}</td>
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
        </div>
    );
};

export default ReturnsRefundsPage;
