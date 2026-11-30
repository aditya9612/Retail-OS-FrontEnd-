import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
} from 'react-icons/bs';

import {
    getPayments,
    createPayment,
    getPaymentHistory,
    getPaymentById,
    verifyPayment,
    getQrPayload,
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

/* ── Standard Indian Currency Formatter ── */
const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Payments = () => {
    // ── Navigation Tabs ──
    // 'ledger': All Payments & History (GET /payments, GET /payments/history, POST /payments, Verify)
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
    const [settlements, setSettlements] = useState([]);
    const [webhookLogs, setWebhookLogs] = useState([]);

    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // ── Tab 1: Ledger Filters (GET /api/v1/payments) ──
    const [ledgerMethodFilter, setLedgerMethodFilter] = useState('all');
    const [ledgerStatusFilter, setLedgerStatusFilter] = useState('all');
    const [ledgerOrderIdFilter, setLedgerOrderIdFilter] = useState('');
    const [ledgerSearch, setLedgerSearch] = useState('');
    const [ledgerPage, setLedgerPage] = useState(1);
    const [ledgerPageSize, setLedgerPageSize] = useState(10);

    // ── Tab 2: Split Payments Filters ──
    const [splitTxnFilter, setSplitTxnFilter] = useState('');

    // ── Tab 3: UPI QR Generator ──
    const [qrOrderId, setQrOrderId] = useState('101');
    const [qrAmount, setQrAmount] = useState('1250.00');
    const [qrUpiId, setQrUpiId] = useState('retailos@upi');
    const [qrMode, setQrMode] = useState('json');
    const [qrResult, setQrResult] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);

    // ── Tab 5: Settlement Filters ──
    const [settleStatusFilter, setSettleStatusFilter] = useState('all');
    const [settleGatewayFilter, setSettleGatewayFilter] = useState('');

    // ── Tab 6: Webhook Filters ──
    const [webhookStatusFilter, setWebhookStatusFilter] = useState('all');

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
        gateway_id: 1,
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

    // Modal 8: Simulate / Create Webhook (POST /api/v1/payments/webhooks)
    const [showWebhookModal, setShowWebhookModal] = useState(false);
    const [webhookForm, setWebhookForm] = useState({
        event_type: 'payment.success',
        transaction_id: '',
        status: 'received',
        payload: '{\n  "payment_id": "PAY_982410",\n  "amount": 2499.00,\n  "currency": "INR",\n  "status": "captured"\n}',
    });

    // ── 1. Fetch Ledger Payments (GET /api/v1/payments) ──
    const fetchPayments = useCallback(async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const params = {};
            if (ledgerMethodFilter !== 'all') params.payment_method = ledgerMethodFilter;
            if (ledgerStatusFilter !== 'all') params.status = ledgerStatusFilter;
            if (ledgerOrderIdFilter.trim()) params.order_id = Number(ledgerOrderIdFilter);

            const res = await getPayments(params);
            if (res && typeof res === 'object') {
                const items = Array.isArray(res) ? res : (res.items || []);
                const counts = res.counts || {
                    total: items.length,
                    completed: items.filter(p => p.status === 'completed' || p.status === 'success').length,
                    pending: items.filter(p => p.status === 'pending').length,
                    failed: items.filter(p => p.status === 'failed').length,
                    refunded: items.filter(p => p.status === 'refunded').length,
                };
                setPaymentsData({ items, counts, total: res.total || items.length });
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to fetch payments.');
        } finally {
            setLoading(false);
        }
    }, [ledgerMethodFilter, ledgerStatusFilter, ledgerOrderIdFilter]);

    // ── 2. Fetch Payment Splits (GET /api/v1/payments/payment-splits) ──
    const fetchSplits = useCallback(async () => {
        try {
            const txnId = splitTxnFilter.trim() ? Number(splitTxnFilter) : null;
            const res = await getPaymentSplits(txnId);
            setSplits(Array.isArray(res) ? res : []);
        } catch (_) {}
    }, [splitTxnFilter]);

    // ── 3. Fetch Gateways (GET /api/v1/payments/payment-gateways) ──
    const fetchGateways = useCallback(async () => {
        try {
            const res = await getPaymentGateways();
            setGateways(Array.isArray(res) ? res : []);
        } catch (_) {}
    }, []);

    // ── 4. Fetch Settlements (GET /api/v1/payments/settlements) ──
    const fetchSettlements = useCallback(async () => {
        try {
            const params = {};
            if (settleStatusFilter !== 'all') params.status = settleStatusFilter;
            if (settleGatewayFilter) params.gateway_id = Number(settleGatewayFilter);
            const res = await getSettlements(params);
            setSettlements(Array.isArray(res) ? res : []);
        } catch (_) {}
    }, [settleStatusFilter, settleGatewayFilter]);

    // ── 5. Fetch Webhook Logs (GET /api/v1/payments/webhooks) ──
    const fetchWebhooks = useCallback(async () => {
        try {
            const params = {};
            if (webhookStatusFilter !== 'all') params.status = webhookStatusFilter;
            const res = await getWebhookLogs(params);
            setWebhookLogs(Array.isArray(res) ? res : []);
        } catch (_) {}
    }, [webhookStatusFilter]);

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

    // ── Create Payment Submit (POST /api/v1/payments) ──
    const handleCreatePaymentSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        const orderId = Number(paymentForm.order_id);
        const amount = parseFloat(paymentForm.amount);
        if (!orderId || orderId <= 0) {
            setErrorMsg('Order ID must be a positive integer.');
            return;
        }
        if (!amount || amount < 1) {
            setErrorMsg('Amount must be at least ₹1.00.');
            return;
        }

        setActionLoading(true);
        try {
            const res = await createPayment({
                order_id: orderId,
                payment_method: paymentForm.payment_method,
                amount: amount,
                transaction_id: paymentForm.transaction_id ? paymentForm.transaction_id.trim() : undefined,
            });
            setSuccessMsg(`Payment #${res.id} for Order #${res.order_id} recorded successfully!`);
            setShowCreatePaymentModal(false);
            setPaymentForm({ order_id: '', payment_method: 'cash', amount: '', transaction_id: '' });
            fetchPayments();
        } catch (err) {
            setErrorMsg(err.message || 'Failed to record payment.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Verify Payment Submit (POST /api/v1/payments/{payment_id}/verify) ──
    const handleVerifySubmit = async (e) => {
        e.preventDefault();
        if (!verifyingPayment) return;
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await verifyPayment(verifyingPayment.id, {
                transaction_id: verifyForm.transaction_id || verifyingPayment.transaction_id || `TXN-${Date.now().toString().slice(-6)}`,
                status: verifyForm.status,
                gateway_response: verifyForm.gateway_response,
            });
            setSuccessMsg(`Payment #${verifyingPayment.id} verified as ${res.status}!`);
            setShowVerifyModal(false);
            setVerifyingPayment(null);
            fetchPayments();
        } catch (err) {
            setErrorMsg(err.message || 'Verification failed.');
        } finally {
            setActionLoading(false);
        }
    };

    // ── Generate UPI QR Code (GET /api/v1/payments/qr/{order_id}) ──
    const handleGenerateQr = async (e) => {
        e?.preventDefault();
        const oId = Number(qrOrderId);
        if (!oId || oId <= 0) {
            setErrorMsg('Please enter a valid Order ID.');
            return;
        }
        setQrLoading(true);
        setQrResult(null);
        setErrorMsg('');
        try {
            const res = await getQrPayload(oId, {
                amount: qrAmount ? Number(qrAmount) : undefined,
                upi_id: qrUpiId ? qrUpiId.trim() : undefined,
                mode: qrMode,
            });
            setQrResult(res);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to generate UPI QR code.');
        } finally {
            setQrLoading(false);
        }
    };

    // ── Save Payment Gateway (POST / PUT /api/v1/payments/payment-gateways) ──
    const handleSaveGateway = async (e) => {
        e.preventDefault();
        setActionLoading(true);
        setErrorMsg('');
        try {
            if (editingGateway) {
                await updatePaymentGateway(editingGateway.id, gatewayForm);
                setSuccessMsg(`Gateway "${gatewayForm.gateway_name}" updated successfully.`);
            } else {
                await createPaymentGateway(gatewayForm);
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
        try {
            await deletePaymentGateway(deletingGateway.id);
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
        const amt = parseFloat(settlementForm.total_amount);
        if (!amt || amt < 1) {
            setErrorMsg('Total settlement amount must be at least ₹1.00.');
            return;
        }
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await createSettlement({
                gateway_id: Number(settlementForm.gateway_id),
                settlement_date: settlementForm.settlement_date,
                total_amount: amt,
                status: settlementForm.status,
                reference_no: settlementForm.reference_no.trim() || `SETTLE-${Date.now().toString().slice(-6)}`,
            });
            setSuccessMsg(`Settlement #${res.id} created successfully!`);
            setShowSettlementModal(false);
            setSettlementForm({
                gateway_id: 1,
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
        const txnId = Number(splitForm.transaction_id);
        const amt = parseFloat(splitForm.amount);
        if (!txnId || txnId <= 0) {
            setErrorMsg('Transaction ID must be a valid positive integer.');
            return;
        }
        if (!amt || amt < 1) {
            setErrorMsg('Split amount must be at least ₹1.00.');
            return;
        }
        setActionLoading(true);
        setErrorMsg('');
        try {
            const res = await createPaymentSplit({
                transaction_id: txnId,
                payment_method: splitForm.payment_method,
                amount: amt,
            });
            setSuccessMsg(`Payment split #${res.id} for Transaction #${res.transaction_id} recorded!`);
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
        setActionLoading(true);
        setErrorMsg('');
        try {
            await createWebhookLog({
                event_type: webhookForm.event_type.trim(),
                transaction_id: webhookForm.transaction_id.trim() || `TXN-${Date.now().toString().slice(-6)}`,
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

    return (
        <div style={{ padding: '24px 28px', minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
            {/* ── Page Header ── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, flexWrap: 'wrap', gap: 16 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: 12,
                                background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 20,
                                boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)',
                            }}
                        >
                            <BsCreditCard2Front />
                        </div>
                        <div>
                            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#0f172a', letterSpacing: '-0.02em' }}>
                                Payment Processing & Records
                            </h1>
                            <p style={{ fontSize: 13, color: '#64748b', margin: '2px 0 0 0' }}>
                                Customer payment processing, split tenders, UPI QR and gateway records (/api/v1/payments)
                            </p>
                        </div>
                    </div>
                </div>

                {/* Primary Action Button based on tab */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {activeTab === 'ledger' && (
                        <button
                            type="button"
                            onClick={() => setShowCreatePaymentModal(true)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                                border: 'none',
                                borderRadius: 10,
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                boxShadow: '0 3px 8px rgba(37, 99, 235, 0.3)',
                            }}
                        >
                            <BsPlus size={18} />
                            Record Payment
                        </button>
                    )}

                    {activeTab === 'splits' && (
                        <button
                            type="button"
                            onClick={() => setShowSplitModal(true)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                background: '#4f46e5',
                                border: 'none',
                                borderRadius: 10,
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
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
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                background: '#059669',
                                border: 'none',
                                borderRadius: 10,
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <BsPlus size={18} />
                            Add Payment Gateway
                        </button>
                    )}

                    {activeTab === 'settlements' && (
                        <button
                            type="button"
                            onClick={() => setShowSettlementModal(true)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                background: '#d97706',
                                border: 'none',
                                borderRadius: 10,
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <BsPlus size={18} />
                            Create Settlement
                        </button>
                    )}

                    {activeTab === 'webhooks' && (
                        <button
                            type="button"
                            onClick={() => setShowWebhookModal(true)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                background: '#7c3aed',
                                border: 'none',
                                borderRadius: 10,
                                color: '#ffffff',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <BsPlus size={18} />
                            Log Webhook
                        </button>
                    )}
                </div>
            </div>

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
            <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #e2e8f0', marginBottom: 22, overflowX: 'auto' }}>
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
                    {/* KPI Counts Bar (Mapped to PaymentCounts schema) */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
                        <div style={{ background: '#ffffff', borderRadius: 12, padding: '16px', border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total Transactions</div>
                            <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{paymentsData.counts.total ?? 0}</div>
                        </div>
                        <div style={{ background: '#ffffff', borderRadius: 12, padding: '16px', border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Completed</div>
                            <div style={{ fontSize: 24, fontWeight: 800, color: '#059669', marginTop: 4 }}>{paymentsData.counts.completed ?? 0}</div>
                        </div>
                        <div style={{ background: '#ffffff', borderRadius: 12, padding: '16px', border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Pending Verification</div>
                            <div style={{ fontSize: 24, fontWeight: 800, color: '#d97706', marginTop: 4 }}>{paymentsData.counts.pending ?? 0}</div>
                        </div>
                        <div style={{ background: '#ffffff', borderRadius: 12, padding: '16px', border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Failed</div>
                            <div style={{ fontSize: 24, fontWeight: 800, color: '#dc2626', marginTop: 4 }}>{paymentsData.counts.failed ?? 0}</div>
                        </div>
                        <div style={{ background: '#ffffff', borderRadius: 12, padding: '16px', border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Refunded</div>
                            <div style={{ fontSize: 24, fontWeight: 800, color: '#7c3aed', marginTop: 4 }}>{paymentsData.counts.refunded ?? 0}</div>
                        </div>
                    </div>

                    {/* Filter Bar */}
                    <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                        <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                            <div style={{ position: 'relative', flex: '1 1 240px', minWidth: 200 }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                                <input
                                    type="text"
                                    placeholder="Search by transaction ID, order ID, or method..."
                                    value={ledgerSearch}
                                    onChange={(e) => setLedgerSearch(e.target.value)}
                                    style={{ width: '100%', padding: '8px 12px 8px 34px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Method:</label>
                                <select
                                    value={ledgerMethodFilter}
                                    onChange={(e) => setLedgerMethodFilter(e.target.value)}
                                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5, outline: 'none' }}
                                >
                                    <option value="all">All Methods</option>
                                    <option value="cash">Cash</option>
                                    <option value="upi">UPI</option>
                                    <option value="card">Card</option>
                                    <option value="wallet">Wallet</option>
                                    <option value="qr">QR</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Status:</label>
                                <select
                                    value={ledgerStatusFilter}
                                    onChange={(e) => setLedgerStatusFilter(e.target.value)}
                                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5, outline: 'none' }}
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="completed">Completed</option>
                                    <option value="success">Success</option>
                                    <option value="pending">Pending</option>
                                    <option value="failed">Failed</option>
                                    <option value="refunded">Refunded</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <label style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Order ID:</label>
                                <input
                                    type="text"
                                    placeholder="Filter by Order..."
                                    value={ledgerOrderIdFilter}
                                    onChange={(e) => setLedgerOrderIdFilter(e.target.value.replace(/\D/g, ''))}
                                    style={{ width: 110, padding: '7px 10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12.5, outline: 'none' }}
                                />
                            </div>

                            <button
                                type="button"
                                onClick={fetchPayments}
                                disabled={loading}
                                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}
                            >
                                <BsArrowClockwise className={loading ? 'spin' : ''} />
                                Refresh
                            </button>
                        </div>

                        {/* Payments Table (Columns strictly matching PaymentResponse) */}
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                        <th style={{ padding: '12px 16px' }}>Payment ID</th>
                                        <th style={{ padding: '12px 14px' }}>Order ID</th>
                                        <th style={{ padding: '12px 14px' }}>Method</th>
                                        <th style={{ padding: '12px 16px' }}>Amount</th>
                                        <th style={{ padding: '12px 14px' }}>Transaction ID</th>
                                        <th style={{ padding: '12px 14px' }}>Tender / Change</th>
                                        <th style={{ padding: '12px 14px', textAlign: 'center' }}>Status</th>
                                        <th style={{ padding: '12px 16px' }}>Date</th>
                                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={9} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                                <BsArrowClockwise size={22} className="spin" style={{ color: '#2563eb' }} />
                                                <div style={{ marginTop: 8 }}>Loading payments...</div>
                                            </td>
                                        </tr>
                                    ) : filteredPayments.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                                                <BsCreditCard2Front size={32} style={{ color: '#cbd5e1' }} />
                                                <div style={{ fontSize: 15, fontWeight: 700, color: '#334155', marginTop: 8 }}>No Payments Found</div>
                                                <div style={{ fontSize: 12.5 }}>Try adjusting filters or record a new transaction.</div>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredPayments.map(p => {
                                            const status = (p.status || 'completed').toLowerCase();
                                            const isDone = status === 'completed' || status === 'success';
                                            const isPend = status === 'pending';
                                            const isFail = status === 'failed';
                                            const isRef = status === 'refunded';

                                            return (
                                                <tr
                                                    key={p.id}
                                                    style={{ borderBottom: '1px solid #f1f5f9' }}
                                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fafafa')}
                                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                                                >
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>
                                                        #{p.id}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', color: '#2563eb', fontWeight: 700 }}>
                                                        Order #{p.order_id}
                                                    </td>
                                                    <td style={{ padding: '12px 14px' }}>
                                                        <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: '#f1f5f9', color: '#334155', textTransform: 'uppercase' }}>
                                                            {p.payment_method}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }}>
                                                        {fmt(p.amount)}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', color: '#475569', fontSize: 12 }}>
                                                        {p.transaction_id || <span style={{ color: '#94a3b8' }}>—</span>}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', fontSize: 11.5, color: '#64748b' }}>
                                                        {p.amount_tendered ? fmt(p.amount_tendered) : fmt(p.amount)}
                                                        {p.change_due && parseFloat(p.change_due) > 0 ? ` (Change: ${fmt(p.change_due)})` : ''}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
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
                                                    <td style={{ padding: '12px 16px', fontSize: 12, color: '#64748b' }}>
                                                        {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
                                                    </td>
                                                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                                        <div style={{ display: 'inline-flex', gap: 6 }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedPayment(p);
                                                                    setShowPaymentDetailModal(true);
                                                                }}
                                                                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 11.5, fontWeight: 600 }}
                                                                title="View full record (GET /api/v1/payments/{payment_id})"
                                                            >
                                                                <BsEye size={12} /> View
                                                            </button>

                                                            {p.status !== 'completed' && p.status !== 'success' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setVerifyingPayment(p);
                                                                        setVerifyForm({
                                                                            transaction_id: p.transaction_id || `TXN-${Date.now().toString().slice(-6)}`,
                                                                            status: 'completed',
                                                                            gateway_response: 'Verified successfully from gateway',
                                                                        });
                                                                        setShowVerifyModal(true);
                                                                    }}
                                                                    style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: '#059669', color: '#ffffff', cursor: 'pointer', fontSize: 11.5, fontWeight: 700 }}
                                                                    title="Verify Payment (POST /api/v1/payments/{payment_id}/verify)"
                                                                >
                                                                    <BsShieldCheck size={12} /> Verify
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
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
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Multiple payment methods across a single transaction (POST & GET /api/v1/payments/payment-splits)</p>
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
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase' }}>
                                    <th style={{ padding: '12px 18px' }}>Split ID</th>
                                    <th style={{ padding: '12px 16px' }}>Transaction ID</th>
                                    <th style={{ padding: '12px 16px' }}>Tender Method</th>
                                    <th style={{ padding: '12px 16px' }}>Amount</th>
                                    <th style={{ padding: '12px 16px' }}>Status</th>
                                    <th style={{ padding: '12px 18px' }}>Created At</th>
                                </tr>
                            </thead>
                            <tbody>
                                {splits.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No payment split records found. Click "+ Create Payment Split" to record a split tender payment.
                                        </td>
                                    </tr>
                                ) : (
                                    splits.map(s => (
                                        <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 18px', fontWeight: 700 }}>#{s.id}</td>
                                            <td style={{ padding: '12px 16px', color: '#2563eb', fontWeight: 700 }}>Txn #{s.transaction_id}</td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: '#f1f5f9', color: '#334155', textTransform: 'uppercase' }}>
                                                    {s.payment_method}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }}>{fmt(s.amount)}</td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: '#ecfdf5', color: '#059669' }}>
                                                    {s.status || 'completed'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 18px', color: '#64748b', fontSize: 12 }}>
                                                {s.created_at ? new Date(s.created_at).toLocaleString() : '—'}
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
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
                    {/* Controls Card */}
                    <div style={{ background: '#ffffff', borderRadius: 16, padding: '24px', border: '1px solid #f1f5f9', boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <div style={{ width: 36, height: 36, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <BsQrCode size={18} />
                            </div>
                            <div>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Generate Dynamic UPI QR Code</h3>
                                <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>GET /api/v1/payments/qr/{'{order_id}'}</p>
                            </div>
                        </div>

                        <form onSubmit={handleGenerateQr}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                                    Order ID <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    value={qrOrderId}
                                    onChange={(e) => setQrOrderId(e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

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
                                    Order #{qrResult.order_id} — {fmt(qrResult.amount)}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 16 }}>
                                    Payee: <strong>{qrResult.upi_id}</strong>
                                </div>

                                {/* QR Image Render */}
                                <div style={{ display: 'inline-block', padding: 16, background: '#ffffff', border: '2px solid #e2e8f0', borderRadius: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.06)', marginBottom: 16 }}>
                                    {qrResult.qr_code_base64 ? (
                                        <img src={`data:image/png;base64,${qrResult.qr_code_base64}`} alt="UPI QR Code" style={{ width: 180, height: 180 }} />
                                    ) : (
                                        <div style={{ width: 180, height: 180, background: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 8 }}>
                                            <BsQrCode size={90} style={{ color: '#0f172a' }} />
                                            <span style={{ fontSize: 10, color: '#64748b', marginTop: 8 }}>Dynamic QR</span>
                                        </div>
                                    )}
                                </div>

                                {/* Payload String Copy */}
                                {qrResult.qr_payload && (
                                    <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 11, fontFamily: 'monospace', wordBreak: 'break-all', textAlign: 'left', marginBottom: 12 }}>
                                        {qrResult.qr_payload}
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
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Manage merchant keys, EDC devices, and live endpoints (/api/v1/payments/payment-gateways)</p>
                        </div>
                        <button type="button" onClick={fetchGateways} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', color: '#475569', cursor: 'pointer', fontSize: 12.5 }}>
                            <BsArrowClockwise />
                        </button>
                    </div>

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase' }}>
                                    <th style={{ padding: '12px 18px' }}>Gateway Name</th>
                                    <th style={{ padding: '12px 16px' }}>Merchant ID</th>
                                    <th style={{ padding: '12px 16px' }}>Environment</th>
                                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '12px 16px' }}>Created</th>
                                    <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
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
                                        <tr key={g.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 18px', fontWeight: 700, color: '#0f172a' }}>
                                                {g.gateway_name}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontFamily: 'monospace', color: '#334155' }}>
                                                {g.merchant_id}
                                            </td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: g.environment === 'LIVE' ? '#ecfdf5' : '#fef3c7', color: g.environment === 'LIVE' ? '#059669' : '#d97706' }}>
                                                    {g.environment || 'TEST'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: g.status === 'ACTIVE' ? '#ecfdf5' : '#fef2f2', color: g.status === 'ACTIVE' ? '#059669' : '#dc2626' }}>
                                                    {g.status || 'ACTIVE'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px', color: '#64748b', fontSize: 12 }}>
                                                {g.created_at ? new Date(g.created_at).toLocaleDateString() : '—'}
                                            </td>
                                            <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                                                <div style={{ display: 'inline-flex', gap: 6 }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingGateway(g);
                                                            setGatewayForm({
                                                                gateway_name: g.gateway_name,
                                                                merchant_id: g.merchant_id,
                                                                api_key: '',
                                                                secret_key: '',
                                                                webhook_secret: '',
                                                                environment: g.environment || 'TEST',
                                                                status: g.status || 'ACTIVE',
                                                            });
                                                            setShowGatewayModal(true);
                                                        }}
                                                        style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#ffffff', color: '#2563eb', cursor: 'pointer' }}
                                                        title="Update Gateway (PUT /api/v1/payments/payment-gateways/{gateway_id})"
                                                    >
                                                        <BsPencilFill size={11} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingGateway(g)}
                                                        style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #fee2e2', background: '#fff5f5', color: '#dc2626', cursor: 'pointer' }}
                                                        title="Delete Gateway (DELETE /api/v1/payments/payment-gateways/{gateway_id})"
                                                    >
                                                        <BsTrash size={12} />
                                                    </button>
                                                </div>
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
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Daily batch closing, cash floats, and gateway reconciliation logs (/api/v1/payments/settlements)</p>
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
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase' }}>
                                    <th style={{ padding: '12px 18px' }}>Settlement ID</th>
                                    <th style={{ padding: '12px 16px' }}>Gateway ID</th>
                                    <th style={{ padding: '12px 16px' }}>Date</th>
                                    <th style={{ padding: '12px 16px' }}>Total Amount</th>
                                    <th style={{ padding: '12px 16px' }}>Reference No</th>
                                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '12px 18px' }}>Settled At</th>
                                </tr>
                            </thead>
                            <tbody>
                                {settlements.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No settlement records found. Click "+ Create Settlement" to close a daily cashier batch.
                                        </td>
                                    </tr>
                                ) : (
                                    settlements.map(s => (
                                        <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 18px', fontWeight: 700 }}>#{s.id}</td>
                                            <td style={{ padding: '12px 16px', color: '#2563eb', fontWeight: 600 }}>Gateway #{s.gateway_id}</td>
                                            <td style={{ padding: '12px 16px' }}>{s.settlement_date}</td>
                                            <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }}>{fmt(s.total_amount)}</td>
                                            <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: 12, color: '#475569' }}>{s.reference_no || '—'}</td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: s.status === 'completed' ? '#ecfdf5' : '#fef3c7', color: s.status === 'completed' ? '#059669' : '#d97706' }}>
                                                    {s.status}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 18px', fontSize: 12, color: '#64748b' }}>
                                                {s.settled_at ? new Date(s.settled_at).toLocaleString() : '—'}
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
                            <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>Audit callbacks and server-to-server notifications (/api/v1/payments/webhooks)</p>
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
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase' }}>
                                    <th style={{ padding: '12px 18px' }}>Log ID</th>
                                    <th style={{ padding: '12px 16px' }}>Event Type</th>
                                    <th style={{ padding: '12px 16px' }}>Transaction ID</th>
                                    <th style={{ padding: '12px 16px' }}>Payload Preview</th>
                                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                                    <th style={{ padding: '12px 18px' }}>Created</th>
                                </tr>
                            </thead>
                            <tbody>
                                {webhookLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                                            No webhook logs recorded yet. Incoming gateway callbacks will be logged here.
                                        </td>
                                    </tr>
                                ) : (
                                    webhookLogs.map(w => (
                                        <tr key={w.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '12px 18px', fontWeight: 700 }}>#{w.id}</td>
                                            <td style={{ padding: '12px 16px', fontWeight: 600, color: '#7c3aed' }}>{w.event_type}</td>
                                            <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: 12 }}>{w.transaction_id}</td>
                                            <td style={{ padding: '12px 16px', maxWidth: 300 }}>
                                                <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'monospace', fontSize: 11.5, color: '#64748b' }}>
                                                    {w.payload}
                                                </div>
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: w.status === 'processed' ? '#ecfdf5' : w.status === 'received' ? '#e0f2fe' : '#fef2f2', color: w.status === 'processed' ? '#059669' : w.status === 'received' ? '#0284c7' : '#dc2626' }}>
                                                    {w.status}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 18px', fontSize: 12, color: '#64748b' }}>
                                                {w.created_at ? new Date(w.created_at).toLocaleString() : '—'}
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
                        <form onSubmit={handleCreatePaymentSubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Order ID *</label>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="e.g. 101"
                                    value={paymentForm.order_id}
                                    onChange={e => setPaymentForm(prev => ({ ...prev, order_id: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Payment Method *</label>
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
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Amount (₹) *</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 1499.00"
                                    value={paymentForm.amount}
                                    onChange={e => setPaymentForm(prev => ({ ...prev, amount: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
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
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Payment Record #{selectedPayment.id}</h3>
                                <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>GET /api/v1/payments/{selectedPayment.id}</p>
                            </div>
                            <button type="button" onClick={() => setShowPaymentDetailModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <div style={{ padding: '20px 22px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 14 }}>
                                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>ORDER ID</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>Order #{selectedPayment.order_id}</div>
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

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, fontSize: 11.5, color: '#64748b' }}>
                                <div>Tendered: <strong>{selectedPayment.amount_tendered ? fmt(selectedPayment.amount_tendered) : fmt(selectedPayment.amount)}</strong></div>
                                <div>Change Due: <strong>{selectedPayment.change_due ? fmt(selectedPayment.change_due) : '₹0.00'}</strong></div>
                                <div>Date: <strong>{selectedPayment.created_at ? new Date(selectedPayment.created_at).toLocaleString() : '—'}</strong></div>
                                <div>Tenant: <strong>#{selectedPayment.tenant_id ?? 1}</strong></div>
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
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>Verify Payment #{verifyingPayment.id}</h3>
                                <p style={{ fontSize: 11.5, color: '#64748b', margin: '2px 0 0 0' }}>POST /api/v1/payments/{verifyingPayment.id}/verify</p>
                            </div>
                            <button type="button" onClick={() => setShowVerifyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><BsX size={22} /></button>
                        </div>
                        <form onSubmit={handleVerifySubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID *</label>
                                <input
                                    type="text"
                                    value={verifyForm.transaction_id}
                                    onChange={e => setVerifyForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Verification Status *</label>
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
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway Response Message *</label>
                                <textarea
                                    rows={2}
                                    value={verifyForm.gateway_response}
                                    onChange={e => setVerifyForm(prev => ({ ...prev, gateway_response: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12.5, outline: 'none', resize: 'none', boxSizing: 'border-box' }}
                                />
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
                        <form onSubmit={handleSaveGateway} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway Name *</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Pine Labs Android EDC #01"
                                    value={gatewayForm.gateway_name}
                                    onChange={e => setGatewayForm(prev => ({ ...prev, gateway_name: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Merchant ID *</label>
                                <input
                                    type="text"
                                    placeholder="e.g. MERCH_PINELABS_8921"
                                    value={gatewayForm.merchant_id}
                                    onChange={e => setGatewayForm(prev => ({ ...prev, merchant_id: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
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
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>API Key *</label>
                                <input
                                    type="password"
                                    placeholder="Terminal API Key"
                                    value={gatewayForm.api_key}
                                    onChange={e => setGatewayForm(prev => ({ ...prev, api_key: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Secret Key *</label>
                                <input
                                    type="password"
                                    placeholder="Secret Key"
                                    value={gatewayForm.secret_key}
                                    onChange={e => setGatewayForm(prev => ({ ...prev, secret_key: e.target.value }))}
                                    required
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
                        <form onSubmit={handleCreateSettlementSubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Gateway / Float ID *</label>
                                <input
                                    type="number"
                                    min={1}
                                    value={settlementForm.gateway_id}
                                    onChange={e => setSettlementForm(prev => ({ ...prev, gateway_id: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Settlement Date *</label>
                                <input
                                    type="date"
                                    value={settlementForm.settlement_date}
                                    onChange={e => setSettlementForm(prev => ({ ...prev, settlement_date: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Total Settled Amount (₹) *</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 24890.00"
                                    value={settlementForm.total_amount}
                                    onChange={e => setSettlementForm(prev => ({ ...prev, total_amount: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Reference No / Batch Slip *</label>
                                <input
                                    type="text"
                                    placeholder="e.g. BATCH-2026-11-30"
                                    value={settlementForm.reference_no}
                                    onChange={e => setSettlementForm(prev => ({ ...prev, reference_no: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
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
                        <form onSubmit={handleCreateSplitSubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID *</label>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="e.g. 901"
                                    value={splitForm.transaction_id}
                                    onChange={e => setSplitForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Payment Method *</label>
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
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Split Amount (₹) *</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={1}
                                    placeholder="e.g. 500.00"
                                    value={splitForm.amount}
                                    onChange={e => setSplitForm(prev => ({ ...prev, amount: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                                />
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
                        <form onSubmit={handleCreateWebhookSubmit} style={{ padding: '20px 22px' }}>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Event Type *</label>
                                <input
                                    type="text"
                                    value={webhookForm.event_type}
                                    onChange={e => setWebhookForm(prev => ({ ...prev, event_type: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Transaction ID</label>
                                <input
                                    type="text"
                                    placeholder="e.g. TXN-109284"
                                    value={webhookForm.transaction_id}
                                    onChange={e => setWebhookForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ marginBottom: 18 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>JSON Payload *</label>
                                <textarea
                                    rows={4}
                                    value={webhookForm.payload}
                                    onChange={e => setWebhookForm(prev => ({ ...prev, payload: e.target.value }))}
                                    required
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: 12, fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button type="button" onClick={() => setShowWebhookModal(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600 }}>Cancel</button>
                                <button type="submit" disabled={actionLoading} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#ffffff', fontSize: 12.5, fontWeight: 700 }}>
                                    {actionLoading ? 'Submitting...' : 'Log Webhook'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export const BillingPaymentsPage = Payments;
export { Payments };
export default Payments;
