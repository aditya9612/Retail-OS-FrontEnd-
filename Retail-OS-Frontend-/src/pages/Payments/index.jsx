import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    BsCreditCard2Front,
    BsCashStack,
    BsQrCode,
    BsArrowClockwise,
    BsSearch,
    BsFilter,
    BsDownload,
    BsCheckCircleFill,
    BsXCircleFill,
    BsHourglassSplit,
    BsShieldCheck,
    BsPlus,
    BsX,
    BsSliders,
    BsCurrencyRupee,
    BsCalendar3,
    BsCpuFill,
    BsReceiptCutoff,
    BsExclamationTriangleFill,
    BsFileEarmarkText,
    BsCashCoin,
    BsChevronLeft,
    BsChevronRight,
    BsEye,
    BsTrash,
    BsPencilFill,
    BsCheckLg,
    BsCodeSlash,
    BsLayers,
    BsBoxArrowUpRight,
    BsArrowRight,
    BsCopy,
    BsClockHistory,
    BsArrowRepeat,
    BsEyeFill,
    BsWhatsapp,
    BsThreeDotsVertical,
    BsArrowCounterclockwise,
} from 'react-icons/bs';

import {
    getPayments,
    createPayment,
    getPaymentById,
    verifyPayment,
    processUpiRefund,
    getQrPayload,
    getStoreQrPreview,
    getStorePaymentMethods,
    getUpiProviders,
    getPaymentGateways,
    createPaymentGateway,
    getPaymentGatewayById,
    updatePaymentGateway,
    deletePaymentGateway,
    getPaymentSplits,
    createPaymentSplit,
    getPaymentSplitById,
    getSettlements,
    createSettlement,
    getSettlementById,
    getWebhookLogs,
    createWebhookLog,
    processWebhook,
    getWebhookLogById,
} from '../../services/paymentService';

import {
    ActionButton,
    ActionButtonGroup,
} from '../../components/Common';
import {
    BillingPageShell,
    BillingPageHeader,
    BillingKpiGrid,
    BillingKpiCard,
    BillingPagination,
} from '../../components/BillingGst/BillingGstCommon';
import {
    formatCompactCurrency,
    formatExactCurrency,
    COMPACT_AMOUNT_CELL_STYLE,
} from '../../utils/currencyFormat';
import { useStore } from '../../context/StoreContext';
import { getOrders } from '../../services/orderService';
import { searchInvoices } from '../../services/invoiceService';
import { fetchStoreOrdersAndInvoices } from '../../components/customers/customerHelpers';
import { extractApiValidation, FieldError, getFieldInputStyle, validatePositiveInt, validatePositiveNumber } from '../../utils/formValidation';

/* ── Standard Indian Currency Formatter ── */
const fmt = (n) => formatExactCurrency(n);

const Payments = () => {
    const { selectedStoreId: globalStoreId } = useStore();
    const [searchParams] = useSearchParams();
    // ── Navigation Tabs ──
    // 'ledger': All Payments & History (GET /payments, POST /payments, Verify, UPI Refund)
    // 'splits': Split Payments (GET & POST /payments/payment-splits)
    // 'qr': Dynamic UPI QR Generator (GET /payments/qr/{order_id})
    // 'gateways': EDC & Gateway Config (GET, POST, PUT, DELETE /payments/payment-gateways)
    // 'settlements': Daily Settlements (GET & POST /payments/settlements)
    // 'webhooks': Webhook Logs & Diagnostics (GET & POST /payments/webhooks)
    const [activeTab, setActiveTab] = useState('ledger');

    // ── Data States ──
    const [paymentsData, setPaymentsData] = useState({ items: [], counts: {}, total: 0 });
    const [splits, setSplits] = useState([]);
    const [gateways, setGateways] = useState([]);
    const [storeMethods, setStoreMethods] = useState(null);
    const [upiProviders, setUpiProviders] = useState([]);
    const [settlements, setSettlements] = useState([]);
    const [webhookLogs, setWebhookLogs] = useState([]);

    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // ── Tab 1: Ledger Filters (GET /api/v1/payments) ──
    const [ledgerMode, setLedgerMode] = useState('live'); // 'live' | 'history'
    const [ledgerDateFrom, setLedgerDateFrom] = useState('');
    const [ledgerDateTo, setLedgerDateTo] = useState('');
    const [ledgerMethodFilter, setLedgerMethodFilter] = useState(() => {
        const m = String(searchParams.get('method') || '').trim().toLowerCase();
        return ['cash', 'upi', 'card', 'other', 'wallet', 'qr'].includes(m) ? m : 'all';
    });
    const [ledgerStatusFilter, setLedgerStatusFilter] = useState(() => {
        const st = String(searchParams.get('status') || '').trim().toLowerCase();
        return ['completed', 'pending', 'failed', 'refunded'].includes(st) ? st : 'all';
    });
    const [ledgerSearch, setLedgerSearch] = useState('');
    const [ledgerPage, setLedgerPage] = useState(1);
    const [ledgerPageSize, setLedgerPageSize] = useState(10);

    // ── Tab 2: Split Payments Filters & Detail (GET /api/v1/payments/payment-splits/{id}) ──
    const [splitTxnFilter, setSplitTxnFilter] = useState('');
    const [showSplitDetailModal, setShowSplitDetailModal] = useState(false);
    const [selectedSplit, setSelectedSplit] = useState(null);

    // ── Tab 3: UPI QR Generator ──
    const [qrScope, setQrScope] = useState('order'); // 'order' | 'preview'
    const [qrOrderId, setQrOrderId] = useState('');
    const [qrAmount, setQrAmount] = useState('');
    const [qrUpiId, setQrUpiId] = useState('');
    const [qrNote, setQrNote] = useState('');
    const [qrMode, setQrMode] = useState('json');
    const [qrResult, setQrResult] = useState(null);
    const [qrPreviewBlobUrl, setQrPreviewBlobUrl] = useState('');
    const [qrLoading, setQrLoading] = useState(false);

    // Modal: UPI Refund (POST /api/v1/payments/upi/refund)
    const [showUpiRefundModal, setShowUpiRefundModal] = useState(false);
    const [refundingPayment, setRefundingPayment] = useState(null);
    const [refundForm, setRefundForm] = useState({ amount: '', reason: 'Customer request' });

    // ── Tab 5: Settlement Filters & Detail (GET /api/v1/payments/settlements/{id}) ──
    const [settleStatusFilter, setSettleStatusFilter] = useState('all');
    const [settleGatewayFilter, setSettleGatewayFilter] = useState('');
    const [showSettlementDetailModal, setShowSettlementDetailModal] = useState(false);
    const [selectedSettlement, setSelectedSettlement] = useState(null);

    // ── Tab 6: Webhook Filters & Detail (GET /api/v1/payments/webhooks/{id}) ──
    const [webhookStatusFilter, setWebhookStatusFilter] = useState('all');
    const [showWebhookDetailModal, setShowWebhookDetailModal] = useState(false);
    const [selectedWebhook, setSelectedWebhook] = useState(null);

    // ── Modals ──
    // Modal 1: Create Payment (POST /api/v1/payments)
    const [showCreatePaymentModal, setShowCreatePaymentModal] = useState(false);
    const [paymentForm, setPaymentForm] = useState({
        order_id: '',
        payment_method: 'cash',
        amount: '',
        transaction_id: '',
    });

    // Modal 2: View Payment Details (GET /api/v1/payments/{payment_id})
    const [showPaymentDetailModal, setShowPaymentDetailModal] = useState(false);
    const [selectedPayment, setSelectedPayment] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    // Standard Actions & Quick Modals (Matching Invoices Page)
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
    const [whatsAppPayment, setWhatsAppPayment] = useState(null);
    const [whatsAppPhone, setWhatsAppPhone] = useState('');

    // Modal 3: Verify Payment (POST /api/v1/payments/{payment_id}/verify)
    const [showVerifyModal, setShowVerifyModal] = useState(false);
    const [verifyingPayment, setVerifyingPayment] = useState(null);
    const [verifyForm, setVerifyForm] = useState({
        transaction_id: '',
        status: 'completed',
        gateway_response: 'Transaction verified by merchant portal',
    });

    // Modal 4: Add / Edit Payment Gateway (POST / PUT /api/v1/payments/payment-gateways)
    const [showGatewayModal, setShowGatewayModal] = useState(false);
    const [editingGateway, setEditingGateway] = useState(null);
    const [gatewayForm, setGatewayForm] = useState({
        gateway_name: '',
        merchant_id: '',
        api_key: '',
        secret_key: '',
        webhook_secret: '',
        environment: 'TEST',
        status: 'ACTIVE',
    });

    // Modal 5: Delete Gateway (DELETE /api/v1/payments/payment-gateways/{gateway_id})
    const [deletingGateway, setDeletingGateway] = useState(null);

    // Modal 6: Create Settlement (POST /api/v1/payments/settlements)
    const [showSettlementModal, setShowSettlementModal] = useState(false);
    const [settlementForm, setSettlementForm] = useState({
        gateway_id: '',
        settlement_date: new Date().toISOString().slice(0, 10),
        total_amount: '',
        status: 'completed',
        reference_no: '',
    });

    // Modal 7: Create Payment Split (POST /api/v1/payments/payment-splits)
    const [showSplitModal, setShowSplitModal] = useState(false);
    const [splitForm, setSplitForm] = useState({
        transaction_id: '',
        payment_method: 'cash',
        amount: '',
    });

    // Modal 8: Simulate / Create Webhook (POST /api/v1/payments/webhooks & POST /api/v1/payments/webhook)
    const [showWebhookModal, setShowWebhookModal] = useState(false);
    const [webhookForm, setWebhookForm] = useState({
        event_type: '',
        transaction_id: '',
        status: 'received',
        payload: '',
    });

    // Helper: resolve store order_ids, gateway_ids & transaction_ids for strict store-wise filtering
    const resolveStoreRefs = useCallback(async (storeId) => {
        if (!Number.isInteger(storeId) || storeId <= 0) {
            return { storeOrderIds: new Set() };
        }
        const { storeOrders, storeInvoices } = await fetchStoreOrdersAndInvoices(storeId, {
            getOrdersFn: getOrders,
            searchInvoicesFn: searchInvoices,
        });
        const storeOrderIds = new Set();
        storeOrders.forEach((o) => {
            if (o?.id != null) storeOrderIds.add(String(o.id));
        });
        storeInvoices.forEach((inv) => {
            if (inv?.order_id != null) storeOrderIds.add(String(inv.order_id));
        });
        return { storeOrderIds };
    }, []);

    // ── 1. Fetch Ledger Payments (GET /api/v1/payments) ──
    const fetchPayments = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const params = {};
            if (ledgerMethodFilter !== 'all') params.payment_method = ledgerMethodFilter;
            if (ledgerStatusFilter !== 'all') params.status = ledgerStatusFilter;
            if (ledgerDateFrom) params.date_from = ledgerDateFrom;
            if (ledgerDateTo) params.date_to = ledgerDateTo;
            const storeId = Number(globalStoreId);
            if (!Number.isInteger(storeId) || storeId <= 0) {
                setPaymentsData({ items: [], counts: { total: 0, completed: 0, pending: 0, failed: 0, refunded: 0 }, total: 0 });
                setLoading(false);
                return;
            }
            params.store_id = storeId;

            const [resSettled, refsSettled] = await Promise.allSettled([
                getPayments(params),
                resolveStoreRefs(storeId),
            ]);

            if (resSettled.status === 'rejected') {
                throw resSettled.reason;
            }
            const res = resSettled.value;
            const storeOrderIds = refsSettled.status === 'fulfilled' ? refsSettled.value.storeOrderIds : new Set();

            if (res && typeof res === 'object') {
                const rawItems = Array.isArray(res) ? res : (res.items || []);
                // Strict client-side store-wise filter: must match explicit store_id or belong to an order in this store
                const storeItems = rawItems.filter((p) => {
                    const sid = p?.store_id ?? p?.storeId ?? p?.store?.id;
                    if (sid != null) return Number(sid) === storeId;
                    return p?.order_id != null && storeOrderIds.has(String(p.order_id));
                });

                const items = ledgerMode === 'history'
                    ? storeItems.filter((p) => {
                        const st = String(p?.status || '').toLowerCase();
                        return ledgerStatusFilter !== 'all' || ['completed', 'success', 'failed', 'cancelled', 'refunded'].includes(st);
                    })
                    : storeItems;

                const wasPruned = items.length !== rawItems.length || (res.counts && Number(res.counts.total) !== items.length);
                const counts = (!wasPruned && res.counts) ? res.counts : {
                    total: items.length,
                    completed: items.filter(p => p.status === 'completed' || p.status === 'success').length,
                    pending: items.filter(p => p.status === 'pending').length,
                    failed: items.filter(p => p.status === 'failed').length,
                    refunded: items.filter(p => p.status === 'refunded').length,
                };
                setPaymentsData({ items, counts, total: items.length });
            } else {
                setPaymentsData({ items: [], counts: {}, total: 0 });
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch payments.');
            setPaymentsData({ items: [], counts: {}, total: 0 });
        } finally {
            setLoading(false);
        }
    }, [ledgerMethodFilter, ledgerStatusFilter, ledgerDateFrom, ledgerDateTo, ledgerMode, globalStoreId, resolveStoreRefs]);

    // ── 2. Fetch Payment Splits (GET /api/v1/payments/payment-splits) ──
    const fetchSplits = useCallback(async () => {
        const storeId = Number(globalStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setSplits([]);
            return;
        }
        try {
            const txnId = splitTxnFilter.trim() ? Number(splitTxnFilter) : null;
            const [res, storePaymentsRes, refs] = await Promise.all([
                getPaymentSplits(txnId, { store_id: storeId }),
                getPayments({ store_id: storeId }).catch(() => ({ items: [] })),
                resolveStoreRefs(storeId),
            ]);
            const rawSplits = Array.isArray(res) ? res : [];
            const rawPay = Array.isArray(storePaymentsRes) ? storePaymentsRes : (storePaymentsRes?.items || []);
            const storePayIds = new Set();
            rawPay.forEach((p) => {
                const sid = p?.store_id ?? p?.storeId;
                const belongs = sid != null ? Number(sid) === storeId : (p?.order_id != null && refs.storeOrderIds.has(String(p.order_id)));
                if (belongs && p?.id != null) storePayIds.add(String(p.id));
            });
            const filteredSplits = rawSplits.filter((s) => {
                const sid = s?.store_id ?? s?.storeId;
                if (sid != null) return Number(sid) === storeId;
                return s?.transaction_id != null && storePayIds.has(String(s.transaction_id));
            });
            setSplits(filteredSplits);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch payment splits.');
        }
    }, [splitTxnFilter, globalStoreId, resolveStoreRefs]);

    // ── 3. Fetch Gateways, Enabled Methods & UPI Providers ──
    const fetchGateways = useCallback(async () => {
        const storeId = Number(globalStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setGateways([]);
            setStoreMethods(null);
            setUpiProviders([]);
            return;
        }
        try {
            const [gwSettled, methodsSettled, providersSettled] = await Promise.allSettled([
                getPaymentGateways({ store_id: storeId }),
                getStorePaymentMethods({ store_id: storeId }),
                getUpiProviders({ store_id: storeId }),
            ]);
            if (gwSettled.status === 'rejected') {
                throw gwSettled.reason;
            }
            const list = Array.isArray(gwSettled.value) ? gwSettled.value : [];
            setGateways(list.filter((g) => {
                const sid = g?.store_id ?? g?.storeId;
                return sid == null || Number(sid) === storeId;
            }));
            setStoreMethods(methodsSettled.status === 'fulfilled' ? methodsSettled.value : null);
            if (providersSettled.status === 'fulfilled') {
                const provData = providersSettled.value;
                const provList = Array.isArray(provData)
                    ? provData
                    : (Array.isArray(provData?.providers) ? provData.providers : (Array.isArray(provData?.items) ? provData.items : []));
                setUpiProviders(provList);
            } else {
                setUpiProviders([]);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch payment gateways.');
        }
    }, [globalStoreId]);

    // ── 4. Fetch Settlements (GET /api/v1/payments/settlements) ──
    const fetchSettlements = useCallback(async () => {
        const storeId = Number(globalStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setSettlements([]);
            return;
        }
        try {
            const params = { store_id: storeId };
            if (settleStatusFilter !== 'all') params.status = settleStatusFilter;
            if (settleGatewayFilter) params.gateway_id = Number(settleGatewayFilter);
            const res = await getSettlements(params);
            const list = Array.isArray(res) ? res : [];
            setSettlements(list.filter((s) => {
                const sid = s?.store_id ?? s?.storeId;
                return sid == null || Number(sid) === storeId;
            }));
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch settlements.');
        }
    }, [settleStatusFilter, settleGatewayFilter, globalStoreId]);

    // ── 5. Fetch Webhook Logs (GET /api/v1/payments/webhooks) ──
    const fetchWebhooks = useCallback(async () => {
        const storeId = Number(globalStoreId);
        if (!Number.isInteger(storeId) || storeId <= 0) {
            setWebhookLogs([]);
            return;
        }
        try {
            const params = { store_id: storeId };
            if (webhookStatusFilter !== 'all') params.status = webhookStatusFilter;
            const res = await getWebhookLogs(params);
            const list = Array.isArray(res) ? res : [];
            setWebhookLogs(list.filter((w) => {
                const sid = w?.store_id ?? w?.storeId;
                return sid == null || Number(sid) === storeId;
            }));
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch webhook logs.');
        }
    }, [webhookStatusFilter, globalStoreId]);

    // Fetch tab-specific data on change
    useEffect(() => {
        if (activeTab === 'ledger') fetchPayments();
        else if (activeTab === 'splits') fetchSplits();
        else if (activeTab === 'gateways') fetchGateways();
        else if (activeTab === 'settlements') fetchSettlements();
        else if (activeTab === 'webhooks') fetchWebhooks();
    }, [activeTab, fetchPayments, fetchSplits, fetchGateways, fetchSettlements, fetchWebhooks]);

    // Auto-dismiss alerts
    useEffect(() => {
        if (successMsg) {
            const t = setTimeout(() => setSuccessMsg(''), 4500);
            return () => clearTimeout(t);
        }
    }, [successMsg]);
    useEffect(() => {
        if (errorMsg) {
            const t = setTimeout(() => setErrorMsg(''), 6000);
            return () => clearTimeout(t);
        }
    }, [errorMsg]);

    // ── Filtered Ledger Items ──
    const filteredPayments = useMemo(() => {
        return paymentsData.items.filter(p => {
            if (!ledgerSearch.trim()) return true;
            const q = ledgerSearch.toLowerCase().trim();
            const txnStr = String(p.transaction_id || '').toLowerCase();
            const orderStr = String(p.order_id || '').toLowerCase();
            const methodStr = String(p.payment_method || '').toLowerCase();
            return txnStr.includes(q) || orderStr.includes(q) || methodStr.includes(q);
        });
    }, [paymentsData.items, ledgerSearch]);

    // ── Paginated Ledger Items ──
    const paginatedPayments = useMemo(() => {
        const start = (ledgerPage - 1) * ledgerPageSize;
        return filteredPayments.slice(start, start + ledgerPageSize);
    }, [filteredPayments, ledgerPage, ledgerPageSize]);

    const [payFieldErrors, setPayFieldErrors] = useState({});
    const [verifyFieldErrors, setVerifyFieldErrors] = useState({});
    const [gatewayFieldErrors, setGatewayFieldErrors] = useState({});
    const [settlementFieldErrors, setSettlementFieldErrors] = useState({});
    const [splitFieldErrors, setSplitFieldErrors] = useState({});
    const [webhookFieldErrors, setWebhookFieldErrors] = useState({});
    const [qrFieldError, setQrFieldError] = useState('');

    // ── Create Payment Submit (POST /api/v1/payments) ──
    const handleCreatePaymentSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        const errs = {};
        const orderErr = validatePositiveInt(paymentForm.order_id, 'Order ID');
        if (orderErr) errs.order_id = orderErr;
        const amtErr = validatePositiveNumber(paymentForm.amount, 'Amount', { min: 1 });
        if (amtErr) errs.amount = amtErr;
        if (Object.keys(errs).length > 0) {
            setPayFieldErrors(errs);
            return;
        }

        const orderId = Number(paymentForm.order_id);
        const amount = parseFloat(paymentForm.amount);
        setPayFieldErrors({});
        setActionLoading(true);
        try {
            const res = await createPayment({
                order_id: orderId,
                payment_method: paymentForm.payment_method,
                amount: amount,
                transaction_id: paymentForm.transaction_id ? paymentForm.transaction_id.trim() : undefined,
            });
            setSuccessMsg(`Payment ${res.id} for Order ${res.order_id} recorded successfully!`);
            setShowCreatePaymentModal(false);
            setPaymentForm({ order_id: '', payment_method: 'cash', amount: '', transaction_id: '' });
            fetchPayments();
        } catch (err) {
            const parsed = extractApiValidation(err, 'Failed to record payment.');
            if (parsed.hasFieldErrors) {
                setPayFieldErrors(parsed.fieldErrors);
            } else {
                setErrorMsg(parsed.message);
            }
        } finally {
            setActionLoading(false);
        }
    };

    // ── Verify Payment Submit (POST /api/v1/payments/{payment_id}/verify) ──
    const handleVerifySubmit = async (e) => {
        e.preventDefault();
        if (!verifyingPayment) return;
        const errs = {};
        const txnId = (verifyForm.transaction_id || verifyingPayment.transaction_id || '').trim();
        if (!txnId) errs.transaction_id = 'Transaction ID is required to verify payment.';
        if (!String(verifyForm.gateway_response || '').trim()) errs.gateway_response = 'Gateway response message is required.';
        if (Object.keys(errs).length > 0) {
            setVerifyFieldErrors(errs);
            return;
        }
        setVerifyFieldErrors({});
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await verifyPayment(verifyingPayment.id, {
                transaction_id: txnId,
                status: verifyForm.status,
                gateway_response: verifyForm.gateway_response,
            });
            setSuccessMsg(`Payment ${verifyingPayment.id} verified as ${res.status}!`);
            setShowVerifyModal(false);
            setVerifyingPayment(null);
            fetchPayments();
        } catch (err) {
            const parsed = extractApiValidation(err, 'Verification failed.');
            if (parsed.hasFieldErrors) {
                setVerifyFieldErrors(parsed.fieldErrors);
            } else {
                setErrorMsg(parsed.message);
            }
        } finally {
            setActionLoading(false);
        }
    };

    // ── UPI Refund Submit (POST /api/v1/payments/upi/refund) ──
    const handleUpiRefundSubmit = async (e) => {
        e.preventDefault();
        if (!refundingPayment) return;
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await processUpiRefund({
                payment_id: refundingPayment.id,
                amount: refundForm.amount ? Number(refundForm.amount) : undefined,
                reason: refundForm.reason ? refundForm.reason.trim() : undefined,
            });
            setSuccessMsg(res?.message || `UPI refund initiated for Payment ${refundingPayment.id}.`);
            setShowUpiRefundModal(false);
            setRefundingPayment(null);
            setRefundForm({ amount: '', reason: 'Customer request' });
            fetchPayments();
        } catch (err) {
            setErrorMsg(err.message || 'UPI refund failed.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Generate UPI QR Code (GET /api/v1/payments/qr/{order_id} or /payments/qr/preview) ──
    const handleGenerateQr = async (e) => {
        e?.preventDefault();
        const oId = Number(qrOrderId);
        if (qrScope === 'order' && (!Number.isInteger(oId) || oId <= 0)) {
            setQrFieldError('Enter a valid positive Order ID.');
            return;
        }
        setQrFieldError('');
        if (qrPreviewBlobUrl) {
            URL.revokeObjectURL(qrPreviewBlobUrl);
            setQrPreviewBlobUrl('');
        }
        setQrLoading(true);
        setQrResult(null);
        setErrorMsg('');
        try {
            const storeId = Number(globalStoreId);
            const res = qrScope === 'preview'
                ? await getStoreQrPreview({
                    store_id: storeId > 0 ? storeId : undefined,
                    amount: qrAmount ? Number(qrAmount) : undefined,
                    upi_id: qrUpiId ? qrUpiId.trim() : undefined,
                    note: qrNote ? qrNote.trim() : undefined,
                    mode: qrMode,
                })
                : await getQrPayload(oId, {
                    amount: qrAmount ? Number(qrAmount) : undefined,
                    upi_id: qrUpiId ? qrUpiId.trim() : undefined,
                    mode: qrMode,
                });

            if ((qrMode === 'preview' || qrMode === 'download') && res instanceof Blob) {
                const url = URL.createObjectURL(res);
                setQrPreviewBlobUrl(url);
                if (qrMode === 'download') {
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = qrScope === 'preview' ? `store_upi_qr.png` : `order_${oId}_upi_qr.png`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                }
                setQrResult({
                    order_id: qrScope === 'order' ? oId : null,
                    store_id: storeId > 0 ? storeId : null,
                    amount: qrAmount ? Number(qrAmount) : null,
                    upi_id: qrUpiId ? qrUpiId.trim() : null,
                    blob_url: url,
                });
            } else {
                setQrResult(res);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to generate UPI QR code.');
        } finally {
            setQrLoading(false);
        }
    };

    // ── Save Payment Gateway (POST / PUT /api/v1/payments/payment-gateways) ──
    const handleSaveGateway = async (e) => {
        e.preventDefault();
        const errs = {};
        const gwName = gatewayForm.gateway_name.trim();
        const merchId = gatewayForm.merchant_id.trim();
        if (gwName.length < 2) errs.gateway_name = 'Gateway name must be at least 2 characters.';
        if (merchId.length < 3) errs.merchant_id = 'Merchant ID must be at least 3 characters.';
        if (!editingGateway && !gatewayForm.api_key.trim()) errs.api_key = 'API Key is required when creating a gateway.';
        if (!editingGateway && !gatewayForm.secret_key.trim()) errs.secret_key = 'Secret Key is required when creating a gateway.';
        if (Object.keys(errs).length > 0) {
            setGatewayFieldErrors(errs);
            return;
        }
        setGatewayFieldErrors({});
        setActionLoading(true);
        setErrorMsg('');
        const storeId = Number(globalStoreId);
        try {
            if (editingGateway) {
                const updatePayload = {
                    gateway_name: gatewayForm.gateway_name,
                    merchant_id: gatewayForm.merchant_id,
                    environment: gatewayForm.environment,
                    status: gatewayForm.status,
                };
                if (storeId > 0) updatePayload.store_id = storeId;
                if (gatewayForm.api_key && gatewayForm.api_key.trim()) {
                    updatePayload.api_key = gatewayForm.api_key.trim();
                }
                if (gatewayForm.secret_key && gatewayForm.secret_key.trim()) {
                    updatePayload.secret_key = gatewayForm.secret_key.trim();
                }
                if (gatewayForm.webhook_secret && gatewayForm.webhook_secret.trim()) {
                    updatePayload.webhook_secret = gatewayForm.webhook_secret.trim();
                }
                await updatePaymentGateway(
                    editingGateway.id,
                    updatePayload,
                    storeId > 0 ? { store_id: storeId } : {}
                );
                setSuccessMsg(`Gateway "${gatewayForm.gateway_name}" updated successfully.`);
            } else {
                const createPayload = {
                    ...gatewayForm,
                    ...(storeId > 0 ? { store_id: storeId } : {}),
                };
                await createPaymentGateway(createPayload, storeId > 0 ? { store_id: storeId } : {});
                setSuccessMsg(`Gateway "${gatewayForm.gateway_name}" created successfully.`);
            }
            setShowGatewayModal(false);
            setEditingGateway(null);
            fetchGateways();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to save Payment Gateway.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Delete Payment Gateway (DELETE /api/v1/payments/payment-gateways/{gateway_id}) ──
    const handleConfirmDeleteGateway = async () => {
        if (!deletingGateway) return;
        setActionLoading(true);
        setErrorMsg('');
        const storeId = Number(globalStoreId);
        try {
            await deletePaymentGateway(deletingGateway.id, storeId > 0 ? { store_id: storeId } : {});
            setSuccessMsg(`Gateway "${deletingGateway.gateway_name}" deleted.`);
            setDeletingGateway(null);
            fetchGateways();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to delete gateway.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Create Settlement Submit (POST /api/v1/payments/settlements) ──
    const handleCreateSettlementSubmit = async (e) => {
        e.preventDefault();
        const errs = {};
        const gwErr = validatePositiveInt(settlementForm.gateway_id, 'Gateway ID');
        if (gwErr) errs.gateway_id = gwErr;
        if (!settlementForm.settlement_date) errs.settlement_date = 'Settlement date is required.';
        const amtErr = validatePositiveNumber(settlementForm.total_amount, 'Settlement amount', { min: 1 });
        if (amtErr) errs.total_amount = amtErr;
        const referenceNo = settlementForm.reference_no.trim();
        if (referenceNo.length < 2) errs.reference_no = 'Reference No / Batch Slip must be at least 2 characters.';
        if (Object.keys(errs).length > 0) {
            setSettlementFieldErrors(errs);
            return;
        }
        setSettlementFieldErrors({});
        const gatewayId = Number(settlementForm.gateway_id);
        const amt = parseFloat(settlementForm.total_amount);
        const storeId = Number(globalStoreId);
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await createSettlement({
                ...(storeId > 0 ? { store_id: storeId } : {}),
                gateway_id: gatewayId,
                settlement_date: settlementForm.settlement_date,
                total_amount: amt,
                status: settlementForm.status,
                reference_no: referenceNo,
            }, storeId > 0 ? { store_id: storeId } : {});
            setSuccessMsg(`Settlement ${res.id} created successfully!`);
            setShowSettlementModal(false);
            setSettlementForm({
                gateway_id: '',
                settlement_date: new Date().toISOString().slice(0, 10),
                total_amount: '',
                status: 'completed',
                reference_no: '',
            });
            fetchSettlements();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to create settlement.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Create Payment Split Submit (POST /api/v1/payments/payment-splits) ──
    const handleCreateSplitSubmit = async (e) => {
        e.preventDefault();
        const errs = {};
        const txnErr = validatePositiveInt(splitForm.transaction_id, 'Transaction ID');
        if (txnErr) errs.transaction_id = txnErr;
        const amtErr = validatePositiveNumber(splitForm.amount, 'Split amount', { min: 1 });
        if (amtErr) errs.amount = amtErr;
        if (Object.keys(errs).length > 0) {
            setSplitFieldErrors(errs);
            return;
        }
        setSplitFieldErrors({});
        const txnId = Number(splitForm.transaction_id);
        const amt = parseFloat(splitForm.amount);
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await createPaymentSplit({
                transaction_id: txnId,
                payment_method: splitForm.payment_method,
                amount: amt,
            });
            setSuccessMsg(`Payment split ${res.id} for Transaction ${res.transaction_id} recorded!`);
            setShowSplitModal(false);
            setSplitForm({ transaction_id: '', payment_method: 'cash', amount: '' });
            fetchSplits();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to record payment split.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Create / Simulate Webhook Submit (POST /api/v1/payments/webhooks) ──
    const handleCreateWebhookSubmit = async (e) => {
        e.preventDefault();
        const errs = {};
        if (!webhookForm.event_type.trim()) errs.event_type = 'Event type is required.';
        const txnId = webhookForm.transaction_id.trim();
        if (!txnId) errs.transaction_id = 'Transaction ID is required.';
        if (!String(webhookForm.payload || '').trim()) errs.payload = 'JSON payload is required.';
        if (Object.keys(errs).length > 0) {
            setWebhookFieldErrors(errs);
            return;
        }
        setWebhookFieldErrors({});
        setActionLoading(true);
        setErrorMsg('');
        try {
            await createWebhookLog({
                event_type: webhookForm.event_type.trim(),
                transaction_id: txnId,
                payload: webhookForm.payload,
                status: webhookForm.status,
            });
            setSuccessMsg('Webhook log generated and stored successfully!');
            setShowWebhookModal(false);
            fetchWebhooks();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to record webhook log.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Process Webhook (POST /api/v1/payments/webhook) ──
    const handleProcessWebhook = async (e) => {
        e.preventDefault();
        const txnId = webhookForm.transaction_id.trim();
        if (!txnId) {
            setErrorMsg('Transaction ID is required.');
            return;
        }
        setActionLoading(true);
        setErrorMsg('');
        try {
            let parsedPayload = {};
            try {
                parsedPayload = typeof webhookForm.payload === 'string' ? JSON.parse(webhookForm.payload) : webhookForm.payload;
            } catch (_) {
                parsedPayload = { raw: webhookForm.payload };
            }
            await processWebhook({
                event_type: webhookForm.event_type.trim(),
                transaction_id: txnId,
                payload: parsedPayload,
                status: webhookForm.status,
            });
            setSuccessMsg('Webhook processed successfully!');
            setShowWebhookModal(false);
            fetchWebhooks();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to process webhook.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── View Payment Details (GET /api/v1/payments/{payment_id}) ──
    const handleViewPaymentDetails = async (p) => {
        if (!p) return;
        setSelectedPayment(p);
        setShowPaymentDetailModal(true);
        setDetailLoading(true);
        try {
            const fresh = await getPaymentById(p.id);
            if (fresh) setSelectedPayment(fresh);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to load full payment details.');
        } finally {
            setDetailLoading(false);
        }
    };

    // ── View & Edit Gateway Details (GET /api/v1/payments/payment-gateways/{gateway_id}) ──
    const handleEditGateway = async (g) => {
        setEditingGateway(g);
        setGatewayForm({
            gateway_name: g.gateway_name,
            merchant_id: g.merchant_id,
            api_key: '',
            secret_key: '',
            webhook_secret: g.webhook_secret || '',
            environment: g.environment || 'TEST',
            status: g.status || 'ACTIVE',
        });
        setShowGatewayModal(true);
        const storeId = Number(globalStoreId);
        try {
            const fresh = await getPaymentGatewayById(g.id, storeId > 0 ? { store_id: storeId } : {});
            if (fresh) {
                setGatewayForm({
                    gateway_name: fresh.gateway_name || g.gateway_name,
                    merchant_id: fresh.merchant_id || g.merchant_id,
                    api_key: '',
                    secret_key: '',
                    webhook_secret: fresh.webhook_secret || g.webhook_secret || '',
                    environment: fresh.environment || g.environment || 'TEST',
                    status: fresh.status || g.status || 'ACTIVE',
                });
            }
        } catch (err) {
            console.warn('[Payments] getPaymentGatewayById fallback:', err.message);
        }
    };

    // ── View Split Details (GET /api/v1/payments/payment-splits/{split_id}) ──
    const handleViewSplitDetails = async (s) => {
        setSelectedSplit(s);
        setShowSplitDetailModal(true);
        try {
            const fresh = await getPaymentSplitById(s.id);
            if (fresh) setSelectedSplit(fresh);
        } catch (err) {
            console.warn('[Payments] getPaymentSplitById fallback:', err.message);
        }
    };

    // ── View Settlement Details (GET /api/v1/payments/settlements/{settlement_id}) ──
    const handleViewSettlementDetails = async (st) => {
        setSelectedSettlement(st);
        setShowSettlementDetailModal(true);
        const storeId = Number(globalStoreId);
        try {
            const fresh = await getSettlementById(st.id, storeId > 0 ? { store_id: storeId } : {});
            if (fresh) setSelectedSettlement(fresh);
        } catch (err) {
            console.warn('[Payments] getSettlementById fallback:', err.message);
        }
    };

    // ── View Webhook Log Details (GET /api/v1/payments/webhooks/{log_id}) ──
    const handleViewWebhookDetails = async (w) => {
        setSelectedWebhook(w);
        setShowWebhookDetailModal(true);
        try {
            const fresh = await getWebhookLogById(w.id);
            if (fresh) setSelectedWebhook(fresh);
        } catch (err) {
            console.warn('[Payments] getWebhookLogById fallback:', err.message);
        }
    };

    return (
        <BillingPageShell>
            {/* ── Standardized Page Header (Unified Theme with Invoices & GST) ── */}
            <BillingPageHeader
                icon={<BsCreditCard2Front />}
                iconBg="linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)"
                title="Payment Processing & Records"
                subtitle="Customer payment processing, split tenders, UPI QR and gateway records"
                actions={
                    <>
                        <button
                            type="button"
                            onClick={() => {
                                const rows = paymentsData.items.map(p => [
                                    p.id,
                                    p.order_id,
                                    `"${(p.payment_method || '').replace(/"/g, '""')}"`,
                                    p.amount,
                                    `"${(p.transaction_id || '').replace(/"/g, '""')}"`,
                                    p.status,
                                    `"${(p.created_at || '').replace(/"/g, '""')}"`,
                                ]);
                                const csvContent = "data:text/csv;charset=utf-8," + 
                                    ["Payment ID,Order ID,Method,Amount,Transaction ID,Status,Date"].join(",") + "\n" +
                                    rows.map(e => e.join(",")).join("\n");
                                const encodedUri = encodeURI(csvContent);
                                const link = document.createElement("a");
                                link.setAttribute("href", encodedUri);
                                link.setAttribute("download", `payments_ledger_${Date.now()}.csv`);
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }}
                            className="bgst-btn-secondary"
                            title="Export payments ledger as CSV"
                        >
                            <BsDownload size={13} />
                            Export CSV
                        </button>

                        {activeTab === 'ledger' && (
                            <button
                                type="button"
                                onClick={() => setShowCreatePaymentModal(true)}
                                className="bgst-btn-primary"
                            >
                                <BsPlus size={18} />
                                Record Payment
                            </button>
                        )}

                        {activeTab === 'splits' && (
                            <button
                                type="button"
                                onClick={() => setShowSplitModal(true)}
                                className="bgst-btn-primary"
                                style={{ background: '#4f46e5' }}
                            >
                                <BsPlus size={18} />
                                Create Payment Split
                            </button>
                        )}

                        {activeTab === 'gateways' && (
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingGateway(null);
                                    setGatewayForm({
                                        gateway_name: '',
                                        merchant_id: '',
                                        api_key: '',
                                        secret_key: '',
                                        webhook_secret: '',
                                        environment: 'TEST',
                                        status: 'ACTIVE',
                                    });
                                    setShowGatewayModal(true);
                                }}
                                className="bgst-btn-primary"
                                style={{ background: '#059669' }}
                            >
                                <BsPlus size={18} />
                                Add Payment Gateway
                            </button>
                        )}

                        {activeTab === 'settlements' && (
                            <button
                                type="button"
                                onClick={() => setShowSettlementModal(true)}
                                className="bgst-btn-primary"
                                style={{ background: '#d97706' }}
                            >
                                <BsPlus size={18} />
                                Create Settlement
                            </button>
                        )}

                        {activeTab === 'webhooks' && (
                            <button
                                type="button"
                                onClick={() => setShowWebhookModal(true)}
                                className="bgst-btn-primary"
                                style={{ background: '#7c3aed' }}
                            >
                                <BsPlus size={18} />
                                Log Webhook
                            </button>
                        )}
                    </>
                }
            />

            {/* ── Banners: Success / Error ── */}
            {successMsg && (
                <div style={{ padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, color: '#065f46', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircleFill style={{ color: '#10b981' }} />
                        <span>{successMsg}</span>
                    </div>
                    <button type="button" onClick={() => setSuccessMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#065f46' }}><BsX size={18} /></button>
                </div>
            )}
            {errorMsg && (
                <div style={{ padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, color: '#991b1b', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangleFill style={{ color: '#ef4444' }} />
                        <span>{errorMsg}</span>
                    </div>
                    <button type="button" onClick={() => setErrorMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991b1b' }}><BsX size={18} /></button>
                </div>
            )}

            {/* ── Navigation Tabs ── */}
            <div className="bgst-tab-bar" style={{ borderBottom: '1px solid #e2e8f0', marginBottom: 22 }}>
                <button
                    type="button"
                    onClick={() => setActiveTab('ledger')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'ledger' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'ledger' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'ledger' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsReceiptCutoff /> Payment Ledger
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('splits')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'splits' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'splits' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'splits' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsCashCoin /> Split Tenders ({splits.length})
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('qr')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'qr' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'qr' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'qr' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsQrCode /> UPI QR Generator
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('gateways')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'gateways' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'gateways' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'gateways' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsCpuFill /> Gateways & EDC ({gateways.length})
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('settlements')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'settlements' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'settlements' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'settlements' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsCashStack /> Drawer Settlements ({settlements.length})
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('webhooks')}
                    style={{
                        padding: '10px 18px',
                        border: 'none',
                        background: 'none',
                        borderBottom: activeTab === 'webhooks' ? '2.5px solid #2563eb' : '2.5px solid transparent',
                        color: activeTab === 'webhooks' ? '#2563eb' : '#64748b',
                        fontWeight: activeTab === 'webhooks' ? 700 : 500,
                        fontSize: 13.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <BsCodeSlash /> Webhook Logs ({webhookLogs.length})
                </button>
            </div>

            {/* ========================================================================= */}
            {/* TAB 1: PAYMENT LEDGER (GET /api/v1/payments)                              */}
            {/* ========================================================================= */}
            {activeTab === 'ledger' && (
                <div>
                    {/* Standardized KPI Summary Cards (Minimal, No subtitles) */}
                    <BillingKpiGrid columns={5}>
                        <BillingKpiCard
                            title="Total Transactions"
                            value={paymentsData.counts.total ?? 0}
                            icon={<BsReceiptCutoff />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="Completed"
                            value={paymentsData.counts.completed ?? 0}
                            valueColor="#059669"
                            icon={<BsCheckCircleFill />}
                            iconBg="#ecfdf5"
                            iconColor="#059669"
                        />
                        <BillingKpiCard
                            title="Pending"
                            value={paymentsData.counts.pending ?? 0}
                            valueColor="#d97706"
                            icon={<BsClockHistory />}
                            iconBg="#fffbeb"
                            iconColor="#d97706"
                        />
                        <BillingKpiCard
                            title="Failed"
                            value={paymentsData.counts.failed ?? 0}
                            valueColor="#dc2626"
                            icon={<BsXCircleFill />}
                            iconBg="#fef2f2"
                            iconColor="#dc2626"
                        />
                        <BillingKpiCard
                            title="Refunded"
                            value={paymentsData.counts.refunded ?? 0}
                            valueColor="#7c3aed"
                            icon={<BsArrowRepeat />}
                            iconBg="#f3e8ff"
                            iconColor="#7c3aed"
                        />
                    </BillingKpiGrid>

                    {/* Main Ledger Card */}
                    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                        {/* Search & Filters Toolbar */}
                        <div style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6' }}>
                            <div className="bgst-toolbar-row">
                                {/* Search bar taking flexible remaining space */}
                                <div className="bgst-search-box">
                                    <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                        <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                        <input
                                            id="payment-search-filter-input"
                                            placeholder="Search by transaction ID, order ID, or method…"
                                            value={ledgerSearch}
                                            onChange={(e) => {
                                                setLedgerSearch(e.target.value);
                                                setLedgerPage(1);
                                            }}
                                            onKeyDown={async (e) => {
                                                if (e.key === 'Enter' && ledgerSearch.trim()) {
                                                    const raw = ledgerSearch.trim();
                                                    const query = raw.toLowerCase();
                                                    const found = paymentsData.items.find(item =>
                                                        String(item.id) === query ||
                                                        String(item.order_id) === query ||
                                                        (item.transaction_id && item.transaction_id.toLowerCase().includes(query))
                                                    );
                                                    if (found) {
                                                        handleViewPaymentDetails(found);
                                                    } else if (/^\d+$/.test(raw)) {
                                                        try {
                                                            const direct = await getPaymentById(raw);
                                                            if (direct) {
                                                                setSelectedPayment(direct);
                                                                setShowPaymentDetailModal(true);
                                                            }
                                                        } catch (err) {
                                                            setErrorMsg(err?.message || `Payment ${raw} not found.`);
                                                        }
                                                    }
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
                                        {Boolean(ledgerSearch) && (
                                            <div style={{ position: 'absolute', right: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <button
                                                    type="button"
                                                    id="payment-quick-lookup-btn"
                                                    onClick={async () => {
                                                        const raw = ledgerSearch.trim();
                                                        const query = raw.toLowerCase();
                                                        const found = paymentsData.items.find(item =>
                                                            String(item.id) === query ||
                                                            String(item.order_id) === query ||
                                                            (item.transaction_id && item.transaction_id.toLowerCase().includes(query))
                                                        );
                                                        if (found) {
                                                            handleViewPaymentDetails(found);
                                                        } else if (/^\d+$/.test(raw)) {
                                                            try {
                                                                const direct = await getPaymentById(raw);
                                                                if (direct) {
                                                                    setSelectedPayment(direct);
                                                                    setShowPaymentDetailModal(true);
                                                                }
                                                            } catch (err) {
                                                                setErrorMsg(err?.message || `Payment ${raw} not found.`);
                                                            }
                                                        }
                                                    }}
                                                    className="bgst-btn-primary"
                                                    style={{ height: 28, padding: '0 8px', fontSize: 11 }}
                                                    title="Direct Payment Lookup (Enter)"
                                                >
                                                    <BsBoxArrowUpRight size={10} />
                                                    Quick View
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setLedgerSearch(''); setLedgerPage(1); }}
                                                    style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0 4px', display: 'flex', alignItems: 'center' }}
                                                    title="Clear search"
                                                >
                                                    <BsX size={16} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Dropdown Filters & Clear Filters Button (No labels) */}
                                <div className="bgst-filter-group">
                                    <select
                                        value={ledgerMethodFilter}
                                        onChange={(e) => {
                                            setLedgerMethodFilter(e.target.value);
                                            setLedgerPage(1);
                                        }}
                                        className="bgst-filter-select"
                                        style={{ minWidth: 140 }}
                                    >
                                        <option value="all">All Methods</option>
                                        <option value="cash">Cash</option>
                                        <option value="upi">UPI</option>
                                        <option value="card">Card</option>
                                        <option value="wallet">Wallet</option>
                                        <option value="qr">QR</option>
                                    </select>

                                    <select
                                        value={ledgerStatusFilter}
                                        onChange={(e) => {
                                            setLedgerStatusFilter(e.target.value);
                                            setLedgerPage(1);
                                        }}
                                        className="bgst-filter-select"
                                        style={{ minWidth: 140 }}
                                    >
                                        <option value="all">All Statuses</option>
                                        <option value="completed">Completed</option>
                                        <option value="pending">Pending</option>
                                        <option value="failed">Failed</option>
                                        <option value="refunded">Refunded</option>
                                    </select>

                                    {/* Mode Selector: Live Ledger (GET /payments) vs Payment History */}
                                    <select
                                        value={ledgerMode}
                                        onChange={(e) => {
                                            setLedgerMode(e.target.value);
                                            setLedgerPage(1);
                                        }}
                                        className="bgst-filter-select"
                                        style={{ minWidth: 155 }}
                                        title="Switch between live payments ledger and finalized payment history"
                                    >
                                        <option value="live">Live Ledger</option>
                                        <option value="history">History</option>
                                    </select>

                                    <input
                                        type="date"
                                        value={ledgerDateFrom}
                                        onChange={(e) => {
                                            setLedgerDateFrom(e.target.value);
                                            setLedgerPage(1);
                                        }}
                                        className="bgst-filter-select"
                                        title="Filter from date"
                                        style={{ minWidth: 135 }}
                                    />

                                    <input
                                        type="date"
                                        value={ledgerDateTo}
                                        onChange={(e) => {
                                            setLedgerDateTo(e.target.value);
                                            setLedgerPage(1);
                                        }}
                                        className="bgst-filter-select"
                                        title="Filter to date"
                                        style={{ minWidth: 135 }}
                                    />

                                    {(ledgerSearch || ledgerMethodFilter !== 'all' || ledgerStatusFilter !== 'all' || ledgerMode !== 'live' || ledgerDateFrom || ledgerDateTo) && (
                                        <button
                                            type="button"
                                            id="reset-payment-filters-btn"
                                            onClick={() => {
                                                setLedgerSearch('');
                                                setLedgerMethodFilter('all');
                                                setLedgerStatusFilter('all');
                                                setLedgerMode('live');
                                                setLedgerDateFrom('');
                                                setLedgerDateTo('');
                                                setLedgerPage(1);
                                            }}
                                            className="bgst-btn-secondary"
                                            style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                        >
                                            <BsX size={14} /> Clear Filters
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Payments Table (Columns strictly matching PaymentResponse) */}
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead>
                                    <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                        <th style={{ padding: '9px 14px' }}>Payment ID</th>
                                        <th style={{ padding: '9px 14px' }}>Order ID</th>
                                        <th style={{ padding: '9px 14px' }}>Method</th>
                                        <th style={{ padding: '9px 14px', width: 110, minWidth: 110, maxWidth: 110, textAlign: 'right', whiteSpace: 'nowrap' }}>Amount</th>
                                        <th style={{ padding: '9px 14px' }}>Transaction ID</th>
                                        <th style={{ padding: '9px 14px', width: 155, minWidth: 155, maxWidth: 155, textAlign: 'right', whiteSpace: 'nowrap' }}>Tender / Change</th>
                                        <th style={{ padding: '9px 14px', textAlign: 'center' }}>Status</th>
                                        <th style={{ padding: '9px 14px' }}>Date</th>
                                        <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={10} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                                <BsArrowClockwise size={22} className="spin" style={{ color: '#2563eb' }} />
                                                <div style={{ marginTop: 8 }}>Loading payments...</div>
                                            </td>
                                        </tr>
                                    ) : filteredPayments.length === 0 ? (
                                        <tr>
                                            <td colSpan={10} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                                <BsCreditCard2Front size={32} style={{ color: '#cbd5e1' }} />
                                                <div style={{ fontSize: 15, fontWeight: 700, color: '#334155', marginTop: 8 }}>No Payments Found</div>
                                                <div style={{ fontSize: 12.5 }}>Try adjusting filters or record a new transaction.</div>
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedPayments.map((p, idx) => {
                                            const status = (p.status || 'completed').toLowerCase();
                                            const isDone = status === 'completed' || status === 'success';
                                            const isPend = status === 'pending';
                                            const isFail = status === 'failed';
                                            const isRef = status === 'refunded';
                                            const serialNumber = (ledgerPage - 1) * ledgerPageSize + idx + 1;

                                            return (
                                                <tr
                                                    key={p.id}
                                                    style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }}
                                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                                                >
                                                    {/* Sr. No. */}
                                                    <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                        {serialNumber}
                                                    </td>
                                                    <td style={{ padding: '9px 14px', fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>
                                                        {p.id ?? '—'}
                                                    </td>
                                                    <td style={{ padding: '9px 14px', color: '#2563eb', fontWeight: 700, fontSize: 13 }}>
                                                        {p.order_id ?? '—'}
                                                    </td>
                                                    <td style={{ padding: '9px 14px' }}>
                                                        <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: '#f1f5f9', color: '#334155', textTransform: 'uppercase' }}>
                                                            {p.payment_method}
                                                        </span>
                                                    </td>
                                                    <td
                                                        title={fmt(p.amount)}
                                                        style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', fontSize: 13, width: 110, minWidth: 110, maxWidth: 110, ...COMPACT_AMOUNT_CELL_STYLE }}
                                                    >
                                                        {formatCompactCurrency(p.amount)}
                                                    </td>
                                                    <td style={{ padding: '9px 14px', fontFamily: 'monospace', color: '#475569', fontSize: 12 }}>
                                                        {p.transaction_id || <span style={{ color: '#94a3b8' }}>—</span>}
                                                    </td>
                                                    <td
                                                        title={`${p.amount_tendered ? fmt(p.amount_tendered) : fmt(p.amount)}${p.change_due && parseFloat(p.change_due) > 0 ? ` (Change: ${fmt(p.change_due)})` : ''}`}
                                                        style={{ padding: '9px 14px', fontSize: 12, color: '#64748b', width: 155, minWidth: 155, maxWidth: 155, overflow: 'hidden', textOverflow: 'ellipsis', ...COMPACT_AMOUNT_CELL_STYLE }}
                                                    >
                                                        {p.amount_tendered ? formatCompactCurrency(p.amount_tendered) : formatCompactCurrency(p.amount)}
                                                        {p.change_due && parseFloat(p.change_due) > 0 ? ` (${formatCompactCurrency(p.change_due)})` : ''}
                                                    </td>
                                                    <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                        <span
                                                            style={{
                                                                padding: '3px 8px',
                                                                borderRadius: 12,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                background: isDone ? '#ecfdf5' : isPend ? '#fef3c7' : isFail ? '#fef2f2' : '#f3e8ff',
                                                                color: isDone ? '#059669' : isPend ? '#d97706' : isFail ? '#dc2626' : '#7c3aed',
                                                                textTransform: 'capitalize',
                                                            }}
                                                        >
                                                            {p.status}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '9px 14px', fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
                                                        {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
                                                    </td>
                                                    <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                        <ActionButtonGroup align="center">
                                                            {/* 1. View Payment Details (GET /api/v1/payments/{payment_id}) */}
                                                            <ActionButton
                                                                intent="view"
                                                                iconOnly
                                                                onClick={() => handleViewPaymentDetails(p)}
                                                                title="View Payment Details"
                                                                icon={<BsEyeFill size={13} />}
                                                            />

                                                            {/* 2. Verify Pending Payment (POST /api/v1/payments/{payment_id}/verify) */}
                                                            {isPend && (
                                                                <ActionButton
                                                                    intent="approve"
                                                                    iconOnly
                                                                    onClick={() => {
                                                                        setVerifyingPayment(p);
                                                                        setVerifyForm({
                                                                            transaction_id: p.transaction_id || p.transaction_reference || '',
                                                                            status: 'completed',
                                                                            gateway_response: 'Transaction verified by merchant portal',
                                                                        });
                                                                        setShowVerifyModal(true);
                                                                    }}
                                                                    title="Verify Payment"
                                                                    icon={<BsShieldCheck size={13} />}
                                                                />
                                                            )}

                                                            {/* 3. Process UPI Refund (POST /api/v1/payments/upi/refund) */}
                                                            {isDone && ['upi', 'qr'].includes(String(p.payment_method || '').toLowerCase()) && !isRef && !isFail && (
                                                                <ActionButton
                                                                    intent="warning"
                                                                    iconOnly
                                                                    onClick={() => {
                                                                        setRefundingPayment(p);
                                                                        setRefundForm({
                                                                            amount: p.amount ? String(p.amount) : '',
                                                                            reason: 'Customer request',
                                                                        });
                                                                        setShowUpiRefundModal(true);
                                                                    }}
                                                                    title="Process UPI Refund"
                                                                    icon={<BsArrowCounterclockwise size={13} />}
                                                                />
                                                            )}

                                                            {/* 4. Send Payment Confirmation via WhatsApp */}
                                                            <ActionButton
                                                                intent="whatsapp"
                                                                iconOnly
                                                                onClick={() => {
                                                                    setWhatsAppPayment(p);
                                                                    setWhatsAppPhone('');
                                                                    setShowWhatsAppModal(true);
                                                                }}
                                                                title="Send Receipt via WhatsApp"
                                                                icon={<BsWhatsapp size={13} />}
                                                            />
                                                        </ActionButtonGroup>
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
                            page={ledgerPage}
                            pageSize={ledgerPageSize}
                            totalCount={filteredPayments.length}
                            onPageChange={setLedgerPage}
                            onPageSizeChange={(sz) => {
                                setLedgerPageSize(sz);
                                setLedgerPage(1);
                            }}
                            pageSizeOptions={[10, 25, 50, 100]}
                        />
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 2: SPLIT PAYMENTS (GET / POST /api/v1/payments/payment-splits)         */}
            {/* ========================================================================= */}
            {activeTab === 'splits' && (
                <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                        <div>
                            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>Split Tender Transactions</h3>
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Multiple payment methods across a single transaction</p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                                type="text"
                                placeholder="Filter by Transaction ID..."
                                value={splitTxnFilter}
                                onChange={(e) => setSplitTxnFilter(e.target.value.replace(/\D/g, ''))}
                                style={{ width: 180, padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5, outline: 'none' }}
                            />
                            <button
                                type="button"
                                onClick={fetchSplits}
                                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}
                            >
                                <BsArrowClockwise />
                            </button>
                        </div>
                    </div>

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 14px' }}>Split ID</th>
                                    <th style={{ padding: '9px 14px' }}>Transaction ID</th>
                                    <th style={{ padding: '9px 14px' }}>Tender Method</th>
                                    <th style={{ padding: '9px 14px', width: 110, minWidth: 110, maxWidth: 110, textAlign: 'right', whiteSpace: 'nowrap' }}>Amount</th>
                                    <th style={{ padding: '9px 14px' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Created At</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {splits.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No payment split records found. Click "+ Create Payment Split" to record a split tender payment.
                                        </td>
                                    </tr>
                                ) : (
                                    splits.map(s => (
                                        <tr key={s.id} style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}>
                                            <td style={{ padding: '9px 14px', fontWeight: 700 }}>{s.id ?? '—'}</td>
                                            <td style={{ padding: '9px 14px', color: '#2563eb', fontWeight: 700 }}>{s.transaction_id ?? '—'}</td>
                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: '#f1f5f9', color: '#334155', textTransform: 'uppercase' }}>
                                                    {s.payment_method}
                                                </span>
                                            </td>
                                            <td
                                                title={fmt(s.amount)}
                                                style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', width: 110, minWidth: 110, maxWidth: 110, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                {formatCompactCurrency(s.amount)}
                                            </td>
                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: '#ecfdf5', color: '#059669' }}>
                                                    {s.status || 'completed'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '9px 14px', color: '#64748b', fontSize: 12 }}>
                                                {s.created_at ? new Date(s.created_at).toLocaleString() : '—'}
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <ActionButton
                                                    intent="view"
                                                    iconOnly
                                                    onClick={() => handleViewSplitDetails(s)}
                                                    title="View Payment Split"
                                                    icon={<BsEye size={13} />}
                                                />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 3: UPI QR GENERATOR (GET /api/v1/payments/qr/{order_id})               */}
            {/* ========================================================================= */}
            {activeTab === 'qr' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 20 }}>
                    {/* Controls Card */}
                    <div style={{ background: '#ffffff', borderRadius: 16, padding: '24px', border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <div style={{ width: 36, height: 36, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <BsQrCode size={18} />
                            </div>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Generate Dynamic UPI QR Code</h3>
                            </div>
                        </div>

                        <form onSubmit={handleGenerateQr} noValidate>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    QR Target
                                </label>
                                <select
                                    value={qrScope}
                                    onChange={(e) => setQrScope(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', background: '#ffffff' }}
                                >
                                    <option value="order">Order QR (GET /payments/qr/{'{order_id}'})</option>
                                    <option value="preview">Store Preview QR (GET /payments/qr/preview)</option>
                                </select>
                            </div>

                            {qrScope === 'order' ? (
                                <div style={{ marginBottom: 14 }}>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        Order ID <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={qrOrderId}
                                        onChange={(e) => {
                                            setQrOrderId(e.target.value);
                                            setQrFieldError('');
                                        }}
                                        style={getFieldInputStyle(Boolean(qrFieldError), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' })}
                                    />
                                    <FieldError error={qrFieldError} />
                                </div>
                            ) : (
                                <div style={{ marginBottom: 14 }}>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                        QR Note (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={qrNote}
                                        onChange={(e) => setQrNote(e.target.value)}
                                        placeholder="e.g. Store Counter Payment"
                                        style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>
                            )}

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Amount (₹)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={qrAmount}
                                    onChange={(e) => setQrAmount(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Payee UPI VPA (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={qrUpiId}
                                    onChange={(e) => setQrUpiId(e.target.value)}
                                    placeholder="e.g. store@upi"
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Delivery Mode
                                </label>
                                <select
                                    value={qrMode}
                                    onChange={(e) => setQrMode(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', background: '#ffffff' }}
                                >
                                    <option value="json">JSON (returns base64 & UPI payload string)</option>
                                    <option value="preview">Preview (direct PNG render)</option>
                                    <option value="download">Download (file download)</option>
                                </select>
                            </div>

                            <button
                                type="submit"
                                disabled={qrLoading}
                                style={{ width: '100%', padding: '10px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: qrLoading ? 'not-allowed' : 'pointer' }}
                            >
                                {qrLoading ? 'Generating QR...' : 'Generate UPI QR'}
                            </button>
                        </form>
                    </div>

                    {/* QR Display Card */}
                    <div style={{ background: '#ffffff', borderRadius: 16, padding: '24px', border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                        {qrResult ? (
                            <div style={{ width: '100%', textAlign: 'center' }}>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                                    {qrResult.order_id ? `Order ${qrResult.order_id}` : `Store Preview${qrResult.store_id ? ` #${qrResult.store_id}` : ''}`} — {qrResult.amount != null ? fmt(qrResult.amount) : 'Dynamic Amount'}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 16 }}>
                                    Payee: <strong>{qrResult.upi_id || '—'}</strong>
                                </div>

                                {/* QR Image Render */}
                                <div style={{ display: 'inline-block', padding: 16, background: '#ffffff', border: '2px solid #e2e8f0', borderRadius: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.06)', marginBottom: 16 }}>
                                    {qrResult.blob_url ? (
                                        <img
                                            src={qrResult.blob_url}
                                            alt="UPI QR Code"
                                            style={{ width: 180, height: 180, objectFit: 'contain' }}
                                        />
                                    ) : qrResult.qr_code_base64 ? (
                                        <img
                                            src={qrResult.qr_code_base64.startsWith('data:') ? qrResult.qr_code_base64 : `data:image/png;base64,${qrResult.qr_code_base64}`}
                                            alt="UPI QR Code"
                                            style={{ width: 180, height: 180, objectFit: 'contain' }}
                                        />
                                    ) : qrResult.qr_payload ? (
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrResult.qr_payload)}`}
                                            alt="UPI QR Code"
                                            style={{ width: 180, height: 180, objectFit: 'contain' }}
                                        />
                                    ) : (
                                        <div style={{ width: 180, height: 180, background: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 8 }}>
                                            <BsQrCode size={90} style={{ color: '#0f172a' }} />
                                            <span style={{ fontSize: 10, color: '#64748b', marginTop: 8 }}>Dynamic QR</span>
                                        </div>
                                    )}
                                </div>

                                {/* Payload String Copy */}
                                {qrResult.qr_payload && (
                                    <div style={{ marginBottom: 12 }}>
                                        <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 11, fontFamily: 'monospace', wordBreak: 'break-all', textAlign: 'left', marginBottom: 8 }}>
                                            {qrResult.qr_payload}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                navigator.clipboard.writeText(qrResult.qr_payload);
                                                setSuccessMsg('Copied UPI QR payload to clipboard!');
                                            }}
                                            className="bgst-btn-secondary"
                                            style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
                                        >
                                            <BsCopy size={12} /> Copy UPI Intent Link
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ textAlign: 'center', color: '#94a3b8' }}>
                                <BsQrCode size={64} style={{ opacity: 0.5, marginBottom: 12 }} />
                                <div style={{ fontSize: 14, fontWeight: 600, color: '#475569' }}>QR Code Preview Area</div>
                                <div style={{ fontSize: 12, marginTop: 4 }}>Configure details on the left and click Generate.</div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 4: PAYMENT GATEWAYS & EDC (GET / POST / PUT / DELETE)                  */}
            {/* ========================================================================= */}
            {activeTab === 'gateways' && (
                <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>Integrated EDC Terminals & Gateways</h3>
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Manage merchant keys, EDC devices, and payment gateways</p>
                        </div>
                        <button type="button" onClick={fetchGateways} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 12.5 }}>
                            <BsArrowClockwise />
                        </button>
                    </div>

                    {(storeMethods || upiProviders.length > 0) && (
                        <div style={{ padding: '10px 18px', background: '#f8fafc', borderBottom: '1px solid #f1f5f9', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 12 }}>
                            {Array.isArray(storeMethods?.methods || storeMethods?.enabled_methods || storeMethods) && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, color: '#475569' }}>Enabled Store Methods:</span>
                                    {(Array.isArray(storeMethods?.methods) ? storeMethods.methods : (Array.isArray(storeMethods?.enabled_methods) ? storeMethods.enabled_methods : (Array.isArray(storeMethods) ? storeMethods : []))).map((m, i) => {
                                        const label = typeof m === 'string' ? m : (m?.name || m?.method || m?.payment_method || JSON.stringify(m));
                                        return (
                                            <span key={i} style={{ padding: '2px 8px', borderRadius: 6, background: '#eef2ff', color: '#4338ca', fontWeight: 700, textTransform: 'uppercase', fontSize: 11 }}>
                                                {label}
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                            {upiProviders.length > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, color: '#475569' }}>UPI Providers:</span>
                                    {upiProviders.map((prov, i) => {
                                        const label = typeof prov === 'string' ? prov : (prov?.name || prov?.provider || prov?.code || String(prov?.id || i));
                                        return (
                                            <span key={i} style={{ padding: '2px 8px', borderRadius: 6, background: '#ecfdf5', color: '#059669', fontWeight: 700, textTransform: 'uppercase', fontSize: 11 }}>
                                                {label}
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 14px' }}>Gateway Name</th>
                                    <th style={{ padding: '9px 14px' }}>Merchant ID</th>
                                    <th style={{ padding: '9px 14px' }}>Environment</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Created</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {gateways.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No payment gateways configured. Click "+ Add Payment Gateway" to register an EDC terminal or gateway.
                                        </td>
                                    </tr>
                                ) : (
                                    gateways.map(g => (
                                        <tr key={g.id} style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}>
                                            <td style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a' }}>
                                                {g.gateway_name}
                                            </td>
                                            <td style={{ padding: '9px 14px', fontFamily: 'monospace', color: '#334155' }}>
                                                {g.merchant_id}
                                            </td>
                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: g.environment === 'LIVE' ? '#ecfdf5' : '#fef3c7', color: g.environment === 'LIVE' ? '#059669' : '#d97706' }}>
                                                    {g.environment || 'TEST'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: g.status === 'ACTIVE' ? '#ecfdf5' : '#fef2f2', color: g.status === 'ACTIVE' ? '#059669' : '#dc2626' }}>
                                                    {g.status || 'ACTIVE'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '9px 14px', color: '#64748b', fontSize: 12 }}>
                                                {g.created_at ? new Date(g.created_at).toLocaleDateString() : '—'}
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <ActionButtonGroup align="center">
                                                    <ActionButton
                                                        intent="info"
                                                        iconOnly
                                                        onClick={() => handleEditGateway(g)}
                                                        title="Update Gateway"
                                                        icon={<BsPencilFill size={11} />}
                                                    />
                                                    <ActionButton
                                                        intent="delete"
                                                        iconOnly
                                                        onClick={() => setDeletingGateway(g)}
                                                        title="Delete Gateway"
                                                        icon={<BsTrash size={11} />}
                                                    />
                                                </ActionButtonGroup>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 5: DAILY DRAWER SETTLEMENTS (GET / POST /api/v1/payments/settlements) */}
            {/* ========================================================================= */}
            {activeTab === 'settlements' && (
                <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                        <div>
                            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>End-of-Day Drawer & Gateway Settlements</h3>
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Daily batch closing, cash floats, and gateway reconciliation logs</p>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <select
                                value={settleStatusFilter}
                                onChange={(e) => setSettleStatusFilter(e.target.value)}
                                style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5 }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="completed">Completed</option>
                                <option value="pending">Pending</option>
                                <option value="processing">Processing</option>
                                <option value="failed">Failed</option>
                            </select>
                            <button type="button" onClick={fetchSettlements} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 12.5 }}>
                                <BsArrowClockwise />
                            </button>
                        </div>
                    </div>

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 14px' }}>Settlement ID</th>
                                    <th style={{ padding: '9px 14px' }}>Gateway ID</th>
                                    <th style={{ padding: '9px 14px' }}>Date</th>
                                    <th style={{ padding: '9px 14px', width: 125, minWidth: 125, maxWidth: 125, textAlign: 'right', whiteSpace: 'nowrap' }}>Total Amount</th>
                                    <th style={{ padding: '9px 14px' }}>Reference No</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Settled At</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {settlements.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No settlement records found. Click "+ Create Settlement" to close a daily cashier batch.
                                        </td>
                                    </tr>
                                ) : (
                                    settlements.map(s => (
                                        <tr key={s.id} style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}>
                                            <td style={{ padding: '9px 14px', fontWeight: 700 }}>{s.id ?? '—'}</td>
                                            <td style={{ padding: '9px 14px', color: '#2563eb', fontWeight: 600 }}>{s.gateway_id ?? '—'}</td>
                                            <td style={{ padding: '9px 14px' }}>{s.settlement_date}</td>
                                            <td
                                                title={fmt(s.total_amount)}
                                                style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', width: 125, minWidth: 125, maxWidth: 125, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                {formatCompactCurrency(s.total_amount)}
                                            </td>
                                            <td style={{ padding: '9px 14px', fontFamily: 'monospace', fontSize: 12, color: '#475569' }}>{s.reference_no || '—'}</td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: s.status === 'completed' ? '#ecfdf5' : '#fef3c7', color: s.status === 'completed' ? '#059669' : '#d97706' }}>
                                                    {s.status}
                                                </span>
                                            </td>
                                            <td style={{ padding: '9px 14px', fontSize: 12, color: '#64748b' }}>
                                                {s.settled_at ? new Date(s.settled_at).toLocaleString() : '—'}
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <ActionButton
                                                    intent="view"
                                                    iconOnly
                                                    onClick={() => handleViewSettlementDetails(s)}
                                                    title="View Settlement Batch"
                                                    icon={<BsEye size={13} />}
                                                />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 6: WEBHOOK LOGS (GET / POST /api/v1/payments/webhooks)                 */}
            {/* ========================================================================= */}
            {activeTab === 'webhooks' && (
                <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                        <div>
                            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>Payment Gateway Webhook Logs</h3>
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Audit callbacks and server-to-server notifications</p>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <select
                                value={webhookStatusFilter}
                                onChange={(e) => setWebhookStatusFilter(e.target.value)}
                                style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5 }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="received">Received</option>
                                <option value="processed">Processed</option>
                                <option value="failed">Failed</option>
                            </select>
                            <button type="button" onClick={fetchWebhooks} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 12.5 }}>
                                <BsArrowClockwise />
                            </button>
                        </div>
                    </div>

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <th style={{ padding: '9px 14px' }}>Log ID</th>
                                    <th style={{ padding: '9px 14px' }}>Event Type</th>
                                    <th style={{ padding: '9px 14px' }}>Transaction ID</th>
                                    <th style={{ padding: '9px 14px' }}>Payload Preview</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '9px 14px' }}>Created</th>
                                    <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {webhookLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No webhook logs recorded yet. Incoming gateway callbacks will be logged here.
                                        </td>
                                    </tr>
                                ) : (
                                    webhookLogs.map(w => (
                                        <tr key={w.id} style={{ borderBottom: '1px solid #f3f4f6', transition: 'background-color 0.15s ease' }} onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}>
                                            <td style={{ padding: '9px 14px', fontWeight: 700 }}>{w.id ?? '—'}</td>
                                            <td style={{ padding: '9px 14px', fontWeight: 600, color: '#7c3aed' }}>{w.event_type}</td>
                                            <td style={{ padding: '9px 14px', fontFamily: 'monospace', fontSize: 12 }}>{w.transaction_id}</td>
                                            <td style={{ padding: '9px 14px', maxWidth: 300 }}>
                                                <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'monospace', fontSize: 11.5, color: '#64748b' }}>
                                                    {w.payload}
                                                </div>
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <span style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: w.status === 'processed' ? '#ecfdf5' : w.status === 'received' ? '#e0f2fe' : '#fef2f2', color: w.status === 'processed' ? '#059669' : w.status === 'received' ? '#0284c7' : '#dc2626' }}>
                                                    {w.status}
                                                </span>
                                            </td>
                                            <td style={{ padding: '9px 14px', fontSize: 12, color: '#64748b' }}>
                                                {w.created_at ? new Date(w.created_at).toLocaleString() : '—'}
                                            </td>
                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <ActionButton
                                                    intent="view"
                                                    iconOnly
                                                    onClick={() => handleViewWebhookDetails(w)}
                                                    title="View Webhook Log Payload"
                                                    icon={<BsEye size={13} />}
                                                />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: RECORD PAYMENT (POST /api/v1/payments)                             */}
            {/* ========================================================================= */}
            {showCreatePaymentModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowCreatePaymentModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 460, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Record Payment</h3>
                            <button type="button" onClick={() => setShowCreatePaymentModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleCreatePaymentSubmit} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Order ID <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="e.g. 101"
                                    value={paymentForm.order_id}
                                    onChange={e => {
                                        setPaymentForm(prev => ({ ...prev, order_id: e.target.value }));
                                        setPayFieldErrors(prev => ({ ...prev, order_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(payFieldErrors.order_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={payFieldErrors.order_id} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Payment Method <span style={{ color: '#ef4444' }}>*</span></label>
                                <select
                                    value={paymentForm.payment_method}
                                    onChange={e => setPaymentForm(prev => ({ ...prev, payment_method: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', background: '#ffffff' }}
                                >
                                    <option value="cash">Cash</option>
                                    <option value="upi">UPI</option>
                                    <option value="card">Card (EDC)</option>
                                    <option value="wallet">Wallet</option>
                                    <option value="qr">QR Code</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Amount (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 1499.00"
                                    value={paymentForm.amount}
                                    onChange={e => {
                                        setPaymentForm(prev => ({ ...prev, amount: e.target.value }));
                                        setPayFieldErrors(prev => ({ ...prev, amount: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(payFieldErrors.amount), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={payFieldErrors.amount} />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. UPI-9842104 or RRN"
                                    value={paymentForm.transaction_id}
                                    onChange={e => setPaymentForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowCreatePaymentModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Recording...' : 'Submit Payment'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: VIEW PAYMENT DETAILS (GET /api/v1/payments/{payment_id})           */}
            {/* ========================================================================= */}
            {showPaymentDetailModal && selectedPayment && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowPaymentDetailModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 500, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Payment Record {selectedPayment.id}</h3>
                            </div>
                            <button type="button" onClick={() => setShowPaymentDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div className="bgst-grid-2" style={{ marginBottom: 14 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>ORDER ID</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>{selectedPayment.order_id ?? '—'}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>AMOUNT</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{fmt(selectedPayment.amount)}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>METHOD</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', marginTop: 2 }}>{selectedPayment.payment_method}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>STATUS</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: selectedPayment.status === 'completed' ? '#059669' : '#d97706', marginTop: 2 }}>{selectedPayment.status}</div>
                                </div>
                            </div>

                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 12 }}>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TRANSACTION ID / REFERENCE</div>
                                <div style={{ fontSize: 12.5, fontFamily: 'monospace', color: '#0f172a', marginTop: 2 }}>
                                    {selectedPayment.transaction_id || selectedPayment.transaction_reference || '—'}
                                </div>
                            </div>

                            <div className="bgst-grid-2" style={{ gap: 8, fontSize: 11.5, color: '#64748b' }}>
                                <div>Tendered: <strong>{selectedPayment.amount_tendered ? fmt(selectedPayment.amount_tendered) : fmt(selectedPayment.amount)}</strong></div>
                                <div>Change Due: <strong>{selectedPayment.change_due ? fmt(selectedPayment.change_due) : '₹0.00'}</strong></div>
                                <div>Date: <strong>{selectedPayment.created_at ? new Date(selectedPayment.created_at).toLocaleString() : '—'}</strong></div>
                                <div>Tenant: <strong>{selectedPayment.tenant_id ?? '—'}</strong></div>
                            </div>
                        </div>
                        <div style={{ padding: '12px 22px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                            <button type="button" onClick={() => setShowPaymentDetailModal(false)} style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: VERIFY PAYMENT (POST /api/v1/payments/{payment_id}/verify)          */}
            {/* ========================================================================= */}
            {showVerifyModal && verifyingPayment && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowVerifyModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 460, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Verify Payment {verifyingPayment.id}</h3>
                            </div>
                            <button type="button" onClick={() => setShowVerifyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleVerifySubmit} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="text"
                                    value={verifyForm.transaction_id}
                                    onChange={e => {
                                        setVerifyForm(prev => ({ ...prev, transaction_id: e.target.value }));
                                        setVerifyFieldErrors(prev => ({ ...prev, transaction_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(verifyFieldErrors.transaction_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={verifyFieldErrors.transaction_id} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Verification Status <span style={{ color: '#ef4444' }}>*</span></label>
                                <select
                                    value={verifyForm.status}
                                    onChange={e => setVerifyForm(prev => ({ ...prev, status: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', background: '#ffffff' }}
                                >
                                    <option value="completed">Completed</option>
                                    <option value="success">Success</option>
                                    <option value="failed">Failed</option>
                                    <option value="refunded">Refunded</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway Response Message <span style={{ color: '#ef4444' }}>*</span></label>
                                <textarea
                                    rows={2}
                                    value={verifyForm.gateway_response}
                                    onChange={e => {
                                        setVerifyForm(prev => ({ ...prev, gateway_response: e.target.value }));
                                        setVerifyFieldErrors(prev => ({ ...prev, gateway_response: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(verifyFieldErrors.gateway_response), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12.5, outline: 'none', resize: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={verifyFieldErrors.gateway_response} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowVerifyModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#059669', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Verifying...' : 'Verify Transaction'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: ADD / EDIT PAYMENT GATEWAY (POST / PUT /api/v1/payments/gateways)   */}
            {/* ========================================================================= */}
            {showGatewayModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowGatewayModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 500, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
                                {editingGateway ? 'Update Payment Gateway' : 'Add Payment Gateway / EDC'}
                            </h3>
                            <button type="button" onClick={() => setShowGatewayModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleSaveGateway} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway Name {!editingGateway && <span style={{ color: '#ef4444' }}>*</span>}</label>
                                <input
                                    type="text"
                                    minLength={2}
                                    maxLength={100}
                                    placeholder="e.g. Pine Labs Android EDC #01"
                                    value={gatewayForm.gateway_name}
                                    onChange={e => {
                                        setGatewayForm(prev => ({ ...prev, gateway_name: e.target.value }));
                                        setGatewayFieldErrors(prev => ({ ...prev, gateway_name: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(gatewayFieldErrors.gateway_name), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={gatewayFieldErrors.gateway_name} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Merchant ID {!editingGateway && <span style={{ color: '#ef4444' }}>*</span>}</label>
                                <input
                                    type="text"
                                    minLength={3}
                                    maxLength={255}
                                    placeholder="e.g. MERCH_PINELABS_8921"
                                    value={gatewayForm.merchant_id}
                                    onChange={e => {
                                        setGatewayForm(prev => ({ ...prev, merchant_id: e.target.value }));
                                        setGatewayFieldErrors(prev => ({ ...prev, merchant_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(gatewayFieldErrors.merchant_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={gatewayFieldErrors.merchant_id} />
                            </div>

                            <div className="bgst-grid-2" style={{ marginBottom: 14 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Environment</label>
                                    <select
                                        value={gatewayForm.environment}
                                        onChange={e => setGatewayForm(prev => ({ ...prev, environment: e.target.value }))}
                                        style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12.5, outline: 'none', background: '#ffffff' }}
                                    >
                                        <option value="TEST">TEST</option>
                                        <option value="LIVE">LIVE</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Status</label>
                                    <select
                                        value={gatewayForm.status}
                                        onChange={e => setGatewayForm(prev => ({ ...prev, status: e.target.value }))}
                                        style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12.5, outline: 'none', background: '#ffffff' }}
                                    >
                                        <option value="ACTIVE">ACTIVE</option>
                                        <option value="INACTIVE">INACTIVE</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    API Key {editingGateway ? <span style={{ fontWeight: 400, color: '#64748b' }}>(optional when editing)</span> : <span style={{ color: '#ef4444' }}>*</span>}
                                </label>
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    placeholder={editingGateway ? 'Leave blank to keep existing API Key' : 'Terminal API Key'}
                                    value={gatewayForm.api_key}
                                    onChange={e => {
                                        setGatewayForm(prev => ({ ...prev, api_key: e.target.value }));
                                        setGatewayFieldErrors(prev => ({ ...prev, api_key: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(gatewayFieldErrors.api_key), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={gatewayFieldErrors.api_key} />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Secret Key {editingGateway ? <span style={{ fontWeight: 400, color: '#64748b' }}>(optional when editing)</span> : <span style={{ color: '#ef4444' }}>*</span>}
                                </label>
                                <input
                                    type="password"
                                    placeholder={editingGateway ? 'Leave blank to keep existing Secret Key' : 'Secret Key'}
                                    value={gatewayForm.secret_key}
                                    onChange={e => setGatewayForm(prev => ({ ...prev, secret_key: e.target.value }))}
                                    required={!editingGateway}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowGatewayModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#059669', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Saving...' : (editingGateway ? 'Update Gateway' : 'Create Gateway')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: DELETE GATEWAY (DELETE /api/v1/payments/payment-gateways/{id})       */}
            {/* ========================================================================= */}
            {deletingGateway && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setDeletingGateway(null)}>
                    <div style={{ background: '#ffffff', borderRadius: 16, width: '100%', maxWidth: 420, padding: 22 }} onClick={e => e.stopPropagation()}>
                        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 10px 0', color: '#dc2626' }}>Delete Payment Gateway?</h3>
                        <p style={{ fontSize: 13, color: '#475569', margin: '0 0 16px 0' }}>
                            Are you sure you want to delete <strong>{deletingGateway.gateway_name}</strong>? This terminal will no longer process customer tenders.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button type="button" onClick={() => setDeletingGateway(null)} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5 }}>Cancel</button>
                            <button type="button" onClick={handleConfirmDeleteGateway} disabled={actionLoading} style={{ padding: '7px 16px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#ffffff', fontSize: 12.5, fontWeight: 700 }}>
                                {actionLoading ? 'Deleting...' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: CREATE SETTLEMENT (POST /api/v1/payments/settlements)               */}
            {/* ========================================================================= */}
            {showSettlementModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowSettlementModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 460, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Close Drawer & Create Settlement</h3>
                            <button type="button" onClick={() => setShowSettlementModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleCreateSettlementSubmit} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway / Float ID <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="Enter Gateway ID"
                                    value={settlementForm.gateway_id}
                                    onChange={e => {
                                        setSettlementForm(prev => ({ ...prev, gateway_id: e.target.value }));
                                        setSettlementFieldErrors(prev => ({ ...prev, gateway_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(settlementFieldErrors.gateway_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={settlementFieldErrors.gateway_id} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Settlement Date <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="date"
                                    value={settlementForm.settlement_date}
                                    onChange={e => {
                                        setSettlementForm(prev => ({ ...prev, settlement_date: e.target.value }));
                                        setSettlementFieldErrors(prev => ({ ...prev, settlement_date: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(settlementFieldErrors.settlement_date), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={settlementFieldErrors.settlement_date} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Total Settled Amount (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 24890.00"
                                    value={settlementForm.total_amount}
                                    onChange={e => {
                                        setSettlementForm(prev => ({ ...prev, total_amount: e.target.value }));
                                        setSettlementFieldErrors(prev => ({ ...prev, total_amount: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(settlementFieldErrors.total_amount), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={settlementFieldErrors.total_amount} />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Reference No / Batch Slip <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="e.g. BATCH-2026-11-30"
                                    value={settlementForm.reference_no}
                                    onChange={e => {
                                        setSettlementForm(prev => ({ ...prev, reference_no: e.target.value }));
                                        setSettlementFieldErrors(prev => ({ ...prev, reference_no: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(settlementFieldErrors.reference_no), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={settlementFieldErrors.reference_no} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowSettlementModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600 }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#d97706', color: '#ffffff', fontSize: 12.5, fontWeight: 700 }}>
                                    {actionLoading ? 'Creating...' : 'Create Settlement'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: CREATE PAYMENT SPLIT (POST /api/v1/payments/payment-splits)         */}
            {/* ========================================================================= */}
            {showSplitModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowSplitModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 440, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Add Payment Split Tender</h3>
                            <button type="button" onClick={() => setShowSplitModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleCreateSplitSubmit} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="e.g. 901"
                                    value={splitForm.transaction_id}
                                    onChange={e => {
                                        setSplitForm(prev => ({ ...prev, transaction_id: e.target.value }));
                                        setSplitFieldErrors(prev => ({ ...prev, transaction_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(splitFieldErrors.transaction_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={splitFieldErrors.transaction_id} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Payment Method <span style={{ color: '#ef4444' }}>*</span></label>
                                <select
                                    value={splitForm.payment_method}
                                    onChange={e => setSplitForm(prev => ({ ...prev, payment_method: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', background: '#ffffff' }}
                                >
                                    <option value="cash">Cash</option>
                                    <option value="upi">UPI</option>
                                    <option value="card">Card</option>
                                    <option value="wallet">Wallet</option>
                                    <option value="qr">QR</option>
                                </select>
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Split Amount (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 500.00"
                                    value={splitForm.amount}
                                    onChange={e => {
                                        setSplitForm(prev => ({ ...prev, amount: e.target.value }));
                                        setSplitFieldErrors(prev => ({ ...prev, amount: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(splitFieldErrors.amount), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={splitFieldErrors.amount} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowSplitModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600 }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: 12.5, fontWeight: 700 }}>
                                    {actionLoading ? 'Saving...' : 'Add Split'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: LOG WEBHOOK (POST /api/v1/payments/webhooks)                        */}
            {/* ========================================================================= */}
            {showWebhookModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowWebhookModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 480, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Simulate / Log Gateway Webhook</h3>
                            <button type="button" onClick={() => setShowWebhookModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleCreateWebhookSubmit} noValidate style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Event Type <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="e.g. payment.success"
                                    value={webhookForm.event_type}
                                    onChange={e => {
                                        setWebhookForm(prev => ({ ...prev, event_type: e.target.value }));
                                        setWebhookFieldErrors(prev => ({ ...prev, event_type: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(webhookFieldErrors.event_type), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={webhookFieldErrors.event_type} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID <span style={{ color: '#ef4444' }}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="Enter Transaction ID"
                                    value={webhookForm.transaction_id}
                                    onChange={e => {
                                        setWebhookForm(prev => ({ ...prev, transaction_id: e.target.value }));
                                        setWebhookFieldErrors(prev => ({ ...prev, transaction_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(webhookFieldErrors.transaction_id), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={webhookFieldErrors.transaction_id} />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>JSON Payload <span style={{ color: '#ef4444' }}>*</span></label>
                                <textarea
                                    rows={4}
                                    placeholder='{"payment_id": "...", "amount": 0, "status": "captured"}'
                                    value={webhookForm.payload}
                                    onChange={e => {
                                        setWebhookForm(prev => ({ ...prev, payload: e.target.value }));
                                        setWebhookFieldErrors(prev => ({ ...prev, payload: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(webhookFieldErrors.payload), { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12, fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box' })}
                                />
                                <FieldError error={webhookFieldErrors.payload} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowWebhookModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600 }}>Cancel</button>
                                <button type="button" onClick={handleProcessWebhook} disabled={actionLoading} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #7c3aed', background: '#f5f3ff', color: '#7c3aed', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Processing...' : 'Process Webhook'}
                                </button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Submitting...' : 'Log Webhook'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: VIEW PAYMENT SPLIT (GET /api/v1/payments/payment-splits/{split_id}) */}
            {/* ========================================================================= */}
            {showSplitDetailModal && selectedSplit && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowSplitDetailModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 460, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Payment Split {selectedSplit.id}</h3>
                            </div>
                            <button type="button" onClick={() => setShowSplitDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div className="bgst-grid-2" style={{ marginBottom: 14 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TRANSACTION ID</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>{selectedSplit.transaction_id ?? '—'}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>SPLIT AMOUNT</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{fmt(selectedSplit.amount)}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TENDER METHOD</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', marginTop: 2 }}>{selectedSplit.payment_method}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>STATUS</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#059669', marginTop: 2 }}>{selectedSplit.status || 'completed'}</div>
                                </div>
                            </div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                Created: <strong>{selectedSplit.created_at ? new Date(selectedSplit.created_at).toLocaleString() : '—'}</strong>
                            </div>
                        </div>
                        <div style={{ padding: '12px 22px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                            <button type="button" onClick={() => setShowSplitDetailModal(false)} style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: VIEW SETTLEMENT (GET /api/v1/payments/settlements/{settlement_id})  */}
            {/* ========================================================================= */}
            {showSettlementDetailModal && selectedSettlement && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowSettlementDetailModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 480, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Settlement Batch {selectedSettlement.id}</h3>
                            </div>
                            <button type="button" onClick={() => setShowSettlementDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div className="bgst-grid-2" style={{ marginBottom: 14 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>GATEWAY ID</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>{selectedSettlement.gateway_id ?? '—'}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TOTAL SETTLED</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{fmt(selectedSettlement.total_amount)}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>SETTLEMENT DATE</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{selectedSettlement.settlement_date}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>STATUS</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: selectedSettlement.status === 'completed' ? '#059669' : '#d97706', marginTop: 2 }}>{selectedSettlement.status}</div>
                                </div>
                            </div>
                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 12 }}>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>REFERENCE NO</div>
                                <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#0f172a', marginTop: 2 }}>{selectedSettlement.reference_no || '—'}</div>
                            </div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                Settled At: <strong>{selectedSettlement.settled_at ? new Date(selectedSettlement.settled_at).toLocaleString() : '—'}</strong>
                            </div>
                        </div>
                        <div style={{ padding: '12px 22px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                            <button type="button" onClick={() => setShowSettlementDetailModal(false)} style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: VIEW WEBHOOK LOG (GET /api/v1/payments/webhooks/{log_id})           */}
            {/* ========================================================================= */}
            {showWebhookDetailModal && selectedWebhook && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowWebhookDetailModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 520, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Webhook Event {selectedWebhook.id}</h3>
                            </div>
                            <button type="button" onClick={() => setShowWebhookDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div className="bgst-grid-2" style={{ marginBottom: 14 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>EVENT TYPE</div>
                                    <div style={{ fontSize: 14, fontWeight: 800, color: '#7c3aed', marginTop: 2 }}>{selectedWebhook.event_type}</div>
                                </div>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>STATUS</div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: selectedWebhook.status === 'processed' ? '#059669' : '#0284c7', marginTop: 2 }}>{selectedWebhook.status}</div>
                                </div>
                            </div>
                            <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 14 }}>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>TRANSACTION ID</div>
                                <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#0f172a', marginTop: 2 }}>{selectedWebhook.transaction_id || '—'}</div>
                            </div>
                            <div style={{ marginBottom: 12 }}>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>RAW PAYLOAD</div>
                                <pre style={{ background: '#0f172a', color: '#f8fafc', padding: '12px 14px', borderRadius: 8, fontSize: 11.5, maxHeight: 180, overflowY: 'auto', margin: 0 }}>
                                    {typeof selectedWebhook.payload === 'object' ? JSON.stringify(selectedWebhook.payload, null, 2) : selectedWebhook.payload}
                                </pre>
                            </div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                Timestamp: <strong>{selectedWebhook.created_at ? new Date(selectedWebhook.created_at).toLocaleString() : '—'}</strong>
                            </div>
                        </div>
                        <div style={{ padding: '12px 22px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                            <button type="button" onClick={() => setShowWebhookDetailModal(false)} style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Close</button>
                        </div>
                    </div>
                </div>
            )}
            {/* ========================================================================= */}
            {/* MODAL: UPI REFUND (POST /api/v1/payments/upi/refund)                      */}
            {/* ========================================================================= */}
            {showUpiRefundModal && refundingPayment && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowUpiRefundModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 18, width: '100%', maxWidth: 440, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Process UPI Refund — Payment {refundingPayment.id}</h3>
                            <button type="button" onClick={() => setShowUpiRefundModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleUpiRefundSubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Refund Amount (₹) <span style={{ fontWeight: 400, color: '#64748b' }}>(blank = full {fmt(refundingPayment.amount)})</span></label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={refundingPayment.amount}
                                    value={refundForm.amount}
                                    onChange={e => setRefundForm(prev => ({ ...prev, amount: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>
                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Reason (max 200 chars)</label>
                                <input
                                    type="text"
                                    maxLength={200}
                                    value={refundForm.reason}
                                    onChange={e => setRefundForm(prev => ({ ...prev, reason: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowUpiRefundModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#d97706', color: '#ffffff', fontSize: 12.5, fontWeight: 700, cursor: actionLoading ? 'not-allowed' : 'pointer' }}>
                                    {actionLoading ? 'Refunding...' : 'Submit UPI Refund'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* MODAL: WHATSAPP SHARE RECEIPT (MATCHING INVOICES WHATSAPP ACTION)           */}
            {/* ========================================================================= */}
            {showWhatsAppModal && whatsAppPayment && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowWhatsAppModal(false)}>
                    <div style={{ background: '#ffffff', borderRadius: 16, width: '100%', maxWidth: 440, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0fdf4' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsWhatsapp style={{ color: '#16a34a' }} size={18} />
                                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#166534' }}>Send Receipt via WhatsApp</h3>
                            </div>
                            <button type="button" onClick={() => setShowWhatsAppModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#86efac' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Customer WhatsApp Number</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <span style={{ padding: '0 12px', height: 38, background: '#f1f5f9', border: '1px solid #cbd5e1', borderRight: 'none', borderRadius: '8px 0 0 8px', fontSize: 12.5, display: 'flex', alignItems: 'center', color: '#64748b', fontWeight: 600 }}>+91</span>
                                    <input
                                        type="tel"
                                        placeholder="10-digit mobile number..."
                                        value={whatsAppPhone}
                                        onChange={e => setWhatsAppPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                        style={{ flex: 1, height: 38, padding: '0 12px', border: '1px solid #cbd5e1', borderRadius: '0 8px 8px 0', fontSize: 13, outline: 'none' }}
                                    />
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Message Preview</label>
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                                    Dear Customer, your payment of <strong>{fmt(whatsAppPayment.amount)}</strong> for <strong>Order {whatsAppPayment.order_id}</strong> via {whatsAppPayment.payment_method?.toUpperCase()} was recorded successfully. Payment ID: {whatsAppPayment.id}. Thank you for shopping with us!
                                </div>
                            </div>
                        </div>
                        <div style={{ padding: '14px 22px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: 10, background: '#f8fafc' }}>
                            <button type="button" onClick={() => setShowWhatsAppModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                            <button
                                type="button"
                                onClick={() => {
                                    const msg = encodeURIComponent(`Dear Customer, your payment of ${fmt(whatsAppPayment.amount)} for Order ${whatsAppPayment.order_id} via ${whatsAppPayment.payment_method?.toUpperCase()} was recorded successfully. Payment ID: ${whatsAppPayment.id}. Thank you for shopping with us!`);
                                    const phone = whatsAppPhone.length === 10 ? `91${whatsAppPhone}` : '';
                                    const url = phone ? `https://wa.me/${phone}?text=${msg}` : `https://wa.me/?text=${msg}`;
                                    window.open(url, '_blank');
                                    setShowWhatsAppModal(false);
                                }}
                                style={{ height: 36, padding: '0 18px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#ffffff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                                <BsWhatsapp size={14} /> Send WhatsApp
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </BillingPageShell>
    );
};

export const BillingPaymentsPage = Payments;
export { Payments };
export default Payments;
