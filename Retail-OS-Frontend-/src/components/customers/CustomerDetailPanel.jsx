import React, { useState, useEffect } from 'react';
import {
    getCustomerOrders,
    getCustomerWallet,
    getWalletTransactions,
    getCustomerLoyalty,
    getLoyaltyHistory,
    getNotes,
    getNotesByCustomerId,
    getCommunications,
    creditWallet,
    debitWallet,
    addLoyalty,
    earnLoyalty,
    redeemLoyalty,
    createNote,
    sendCustomerSms,
    sendCustomerWhatsapp,
    createFeedback,
    getFeedbackByCustomerId,
    createReferral,
    getCustomerLedger,
    recordCustomerLedgerPayment,
    updateCreditLimit,
    updateCustomerLoyaltyBalance,
    deleteCustomerLoyalty,
    exportCustomerLedgerPdf,
    sendCustomerLedgerPdf,
} from '../../services/customer';
import { createPayment, getQrPayload } from '../../services/paymentService';
import { useStore } from '../../context/StoreContext';
import { fmt, fmtExact, normalizeApiList, getApiErrorMessage, setStoredCustomerStatus } from './customerHelpers';
import { FieldError, getFieldInputStyle, validateEmail, validatePositiveNumber } from '../../utils/formValidation';
import {
    BsGift, BsWallet2, BsChatText, BsJournalText, BsEnvelope,
    BsCheckCircleFill, BsXCircleFill, BsPerson, BsPlus,
    BsReceiptCutoff, BsDownload, BsSend, BsQrCode, BsArrowRepeat
} from 'react-icons/bs';

const statusCfg = {
    Active: { color: '#10b981', bg: '#ecfdf5' },
    Inactive: { color: '#6b7280', bg: '#f3f4f6' },
};

const typeCfg = {
    Regular: { color: '#6366f1', bg: '#eef2ff' },
    Wholesale: { color: '#8b5cf6', bg: '#f5f3ff' },
    VIP: { color: '#d97706', bg: '#fffbeb' },
    New: { color: '#0ea5e9', bg: '#f0f9ff' },
};

const TABS = ['Overview', 'Orders', 'Ledger', 'Wallet', 'Loyalty', 'Notes', 'Messages', 'Actions'];

const tabBtnStyle = (active) => ({
    padding: '7px 14px',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    border: `1.5px solid ${active ? '#6366f1' : '#e5e7eb'}`,
    background: active ? '#eef2ff' : '#fff',
    color: active ? '#6366f1' : '#6b7280',
    whiteSpace: 'nowrap',
    transition: 'all 0.15s ease',
});

const EmptyBlock = ({ icon: Icon, title, description, actionText, onAction }) => (
    <div style={{ background: '#f9fafb', border: '1px border #e5e7eb', borderRadius: 12, padding: '24px 20px', textAlign: 'center', margin: '10px 0' }}>
        {Icon && <Icon size={24} style={{ color: '#9ca3af', marginBottom: 8 }} />}
        <p style={{ fontSize: 13, fontWeight: 700, color: '#374151', margin: 0 }}>{title}</p>
        <p style={{ fontSize: 12, color: '#6b7280', margin: '4px 0 0 0' }}>{description}</p>
        {actionText && onAction && (
            <button
                type="button"
                className="adm-btn-primary"
                onClick={onAction}
                style={{ marginTop: 12, fontSize: 12, padding: '6px 14px' }}
            >
                {actionText}
            </button>
        )}
    </div>
);

const ListBlock = ({ title, items, renderItem, emptyTitle, emptyDesc, actionText, onAction }) => {
    const list = normalizeApiList(items);
    return (
        <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>{title}</p>
            {list.length === 0 ? (
                <EmptyBlock title={emptyTitle || 'No Records'} description={emptyDesc || 'No entries available at the moment.'} actionText={actionText} onAction={onAction} />
            ) : (
                <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {list.map((item, i) => (
                        <div key={item.id ?? i} style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#374151' }}>
                            {renderItem(item)}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const CustomerDetailPanel = ({
    customer,
    detailExtras = {},
    loading = false,
    onClose,
    onStatusChange,
    onRefresh,
    onCustomerUpdated,
    showFeedback = false,
    hideLoyalty = false,
    hideWallet = false,
    allowedTabs,
}) => {
    const { selectedStoreId: globalStoreId } = useStore();
    const visibleTabs = allowedTabs && Array.isArray(allowedTabs) && allowedTabs.length > 0
        ? TABS.filter(t => allowedTabs.includes(t))
        : TABS.filter(t => (!hideLoyalty || t !== 'Loyalty') && (!hideWallet || t !== 'Wallet'));

    const [activeTab, setActiveTab] = useState(visibleTabs[0] || 'Overview');
    const [status, setStatus] = useState(customer.status || 'Active');
    const [actionLoading, setActionLoading] = useState(false);

    useEffect(() => {
        if (customer?.status) {
            setStatus(customer.status);
        }
    }, [customer?.status]);

    // Tab Lazy Loading States & Cache
    const [tabData, setTabData] = useState({
        orders: null,
        ledger: null,
        wallet: null,
        walletTransactions: null,
        loyalty: null,
        loyaltyHistory: null,
        notes: null,
        communications: null,
        feedbacks: null,
    });
    const [loadedTabs, setLoadedTabs] = useState({ Overview: true });
    const [tabLoading, setTabLoading] = useState(false);

    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentMode, setPaymentMode] = useState('Cash');
    const [paymentRef, setPaymentRef] = useState('');
    const [newCreditLimit, setNewCreditLimit] = useState('');
    const [qrData, setQrData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);
    const [showLedgerQrModal, setShowLedgerQrModal] = useState(false);

    const [walletAmount, setWalletAmount] = useState('');
    const [walletNote, setWalletNote] = useState('');
    const [loyaltyPoints, setLoyaltyPoints] = useState('');
    const [loyaltyReason, setLoyaltyReason] = useState('');
    const [earnPoints, setEarnPoints] = useState('');
    const [earnOrderId, setEarnOrderId] = useState('');
    const [earnReason, setEarnReason] = useState('');
    const [redeemPoints, setRedeemPoints] = useState('');
    const [redeemReason, setRedeemReason] = useState('');
    const [noteText, setNoteText] = useState('');
    const [smsMessage, setSmsMessage] = useState('');
    const [whatsappMessage, setWhatsappMessage] = useState('');
    const [feedbackText, setFeedbackText] = useState('');
    const [feedbackRating, setFeedbackRating] = useState('5');
    const [referralCode, setReferralCode] = useState('');
    const [referralEmail, setReferralEmail] = useState('');
    const [loyaltyBalanceUpdate, setLoyaltyBalanceUpdate] = useState('');
    const [loyaltyBalanceReason, setLoyaltyBalanceReason] = useState('Balance adjustment');
    const [panelFieldErrors, setPanelFieldErrors] = useState({});

    const clearPanelFieldError = (key) => {
        setPanelFieldErrors(prev => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    // Reset tab cache when customer changes
    useEffect(() => {
        const defaultTab = visibleTabs.includes('Overview') ? 'Overview' : (visibleTabs[0] || 'Overview');
        setActiveTab(defaultTab);
        setLoadedTabs({ [defaultTab]: true });
        setTabData({
            orders: null,
            ledger: null,
            wallet: null,
            walletTransactions: null,
            loyalty: null,
            loyaltyHistory: null,
            notes: null,
            communications: null,
            feedbacks: null,
        });
    }, [customer?.backendId, globalStoreId]);

    // Lazy load APIs ONLY when user opens a specific tab
    const fetchTabData = async (tabName, forceRefresh = false) => {
        if (!customer?.backendId || tabName === 'Overview') return;
        if (!forceRefresh && loadedTabs[tabName]) return;

        setTabLoading(true);
        const activeStoreId = Number(globalStoreId);
        const hasStore = Number.isInteger(activeStoreId) && activeStoreId > 0;
        try {
            if (tabName === 'Orders') {
                const res = await getCustomerOrders(customer.backendId, hasStore ? { store_id: activeStoreId } : {});
                let scopedOrders = res;
                if (hasStore) {
                    const rawOrders = normalizeApiList(res);
                    const filteredOrders = rawOrders.filter((o) => {
                        const sid = o?.store_id ?? o?.storeId;
                        return sid == null || sid === '' || Number(sid) === activeStoreId;
                    });
                    scopedOrders = Array.isArray(res) ? filteredOrders : { ...res, items: filteredOrders, orders: filteredOrders };
                }
                setTabData(prev => ({ ...prev, orders: scopedOrders }));
                setLoadedTabs(prev => ({ ...prev, Orders: true }));
            } else if (tabName === 'Ledger') {
                const res = await getCustomerLedger(customer.backendId);
                setTabData(prev => ({ ...prev, ledger: res }));
                setLoadedTabs(prev => ({ ...prev, Ledger: true }));
            } else if (tabName === 'Wallet') {
                if (hideWallet) return;
                const [walletRes, walletTxRes] = await Promise.allSettled([
                    getCustomerWallet(customer.backendId),
                    getWalletTransactions(customer.backendId),
                ]);
                setTabData(prev => ({
                    ...prev,
                    wallet: walletRes.status === 'fulfilled' ? walletRes.value : null,
                    walletTransactions: walletTxRes.status === 'fulfilled' ? walletTxRes.value : null,
                }));
                setLoadedTabs(prev => ({ ...prev, Wallet: true }));
            } else if (tabName === 'Loyalty') {
                if (hideLoyalty) return;
                const [loyaltyRes, loyaltyHistRes] = await Promise.allSettled([
                    getCustomerLoyalty(customer.backendId),
                    getLoyaltyHistory(customer.backendId),
                ]);
                setTabData(prev => ({
                    ...prev,
                    loyalty: loyaltyRes.status === 'fulfilled' ? loyaltyRes.value : null,
                    loyaltyHistory: loyaltyHistRes.status === 'fulfilled' ? loyaltyHistRes.value : null,
                }));
                setLoadedTabs(prev => ({ ...prev, Loyalty: true }));
            } else if (tabName === 'Notes') {
                const [notesRes, specificNotesRes] = await Promise.allSettled([
                    getNotes({ customer_id: customer.backendId }),
                    getNotesByCustomerId(customer.backendId),
                ]);
                const list = specificNotesRes.status === 'fulfilled' && specificNotesRes.value ? specificNotesRes.value : (notesRes.status === 'fulfilled' ? notesRes.value : []);
                setTabData(prev => ({ ...prev, notes: list }));
                setLoadedTabs(prev => ({ ...prev, Notes: true }));
            } else if (tabName === 'Messages') {
                const res = await getCommunications({ customer_id: customer.backendId });
                setTabData(prev => ({ ...prev, communications: res }));
                setLoadedTabs(prev => ({ ...prev, Messages: true }));
            } else if (tabName === 'Actions') {
                if (showFeedback) {
                    try {
                        const fb = await getFeedbackByCustomerId(customer.backendId);
                        setTabData(prev => ({ ...prev, feedbacks: fb }));
                    } catch (_) {}
                }
                setLoadedTabs(prev => ({ ...prev, Actions: true }));
            }
        } catch (err) {
            console.error(`Error fetching tab ${tabName} data:`, err);
        } finally {
            setTabLoading(false);
        }
    };

    useEffect(() => {
        if (activeTab !== 'Overview') {
            fetchTabData(activeTab);
        }
    }, [activeTab, customer?.backendId]);

    const currentWallet = tabData.wallet ?? detailExtras.wallet;
    const currentLoyalty = tabData.loyalty ?? detailExtras.loyalty;

    const walletBalance =
        currentWallet?.balance ??
        currentWallet?.wallet_balance ??
        customer.credit ??
        0;

    const points =
        currentLoyalty?.points ??
        currentLoyalty?.loyalty_points ??
        customer.loyaltyPoints ??
        0;

    const orders = normalizeApiList(tabData.orders ?? detailExtras.orders);
    const walletTransactionsList = tabData.walletTransactions ?? detailExtras.walletTransactions;
    const loyaltyHistoryList = tabData.loyaltyHistory ?? detailExtras.loyaltyHistory;
    const notesList = tabData.notes ?? detailExtras.notes;
    const communicationsList = tabData.communications ?? detailExtras.communications;

    const hasLoyaltyRecord = Boolean(currentLoyalty && !currentLoyalty.error);
    const [panelNotice, setPanelNotice] = useState(null);

    const showPanelNotice = (msg, type = 'success') => {
        setPanelNotice({ msg, type });
        setTimeout(() => {
            setPanelNotice(prev => (prev?.msg === msg ? null : prev));
        }, 3500);
    };

    const runAction = async (action, successMessage, onSuccess) => {
        try {
            setActionLoading(true);
            const res = await action();
            showPanelNotice(successMessage, 'success');
            if (onSuccess) onSuccess(res);
            if (activeTab !== 'Overview') {
                await fetchTabData(activeTab);
            }
            if (onRefresh) await onRefresh(customer.backendId);
            if (onCustomerUpdated) await onCustomerUpdated(customer.backendId);
        } catch (error) {
            showPanelNotice(getApiErrorMessage(error, 'Action failed. Please try again.'), 'error');
        } finally {
            setActionLoading(false);
        }
    };

    const handleEnrollLoyalty = () => {
        runAction(
            () => addLoyalty(customer.backendId, { points: 100, reason: 'Initial Loyalty Enrollment' }),
            'Customer successfully enrolled in loyalty program!'
        );
    };

    const handleRecordLedgerPayment = () => {
        const amtErr = validatePositiveNumber(paymentAmount, 'Payment amount', { min: 0.01 });
        if (amtErr) {
            setPanelFieldErrors(prev => ({ ...prev, paymentAmount: amtErr }));
            return;
        }
        clearPanelFieldError('paymentAmount');
        runAction(
            async () => {
                const res = await recordCustomerLedgerPayment(customer.backendId, {
                    amount: Number(paymentAmount),
                    payment_mode: paymentMode || 'Cash',
                    reference: paymentRef?.trim() || 'Manual Ledger Payment',
                });
                try {
                    const rawMode = String(paymentMode || 'cash').toLowerCase();
                    const validMode = rawMode.includes('upi') ? 'upi' : rawMode.includes('card') ? 'card' : rawMode.includes('wallet') ? 'wallet' : 'cash';
                    await createPayment({
                        order_id: Number(customer.backendId) || 1,
                        payment_method: validMode,
                        amount: Number(paymentAmount),
                        transaction_id: paymentRef?.trim() || `KHATA-${customer.backendId}-${Date.now().toString().slice(-6)}`,
                    });
                } catch (payErr) {
                    console.warn('[Customers] Note syncing ledger payment to payments module:', payErr?.message || payErr);
                }
                return res;
            },
            'Customer ledger payment recorded successfully!',
            async () => {
                setPaymentAmount('');
                setPaymentRef('');
                await fetchTabData('Ledger', true);
            }
        );
    };

    const handleGenerateLedgerQr = async () => {
        const amt = Number(paymentAmount) || Number(tabData.ledger?.balance ?? tabData.ledger?.current_balance ?? 0);
        if (!amt || amt <= 0) {
            showPanelNotice('Please enter an amount or have an outstanding balance to generate QR.', 'error');
            return;
        }
        setQrLoading(true);
        setShowLedgerQrModal(true);
        try {
            const data = await getQrPayload(Number(customer.backendId) || 1, {
                amount: amt,
                mode: 'json'
            });
            setQrData(data);
        } catch (err) {
            showPanelNotice(err?.message || 'Failed to generate dynamic UPI QR code.', 'error');
        } finally {
            setQrLoading(false);
        }
    };

    const handleUpdateCreditLimit = () => {
        const limitErr = validatePositiveNumber(newCreditLimit, 'Credit limit', { min: 0 });
        if (limitErr) {
            setPanelFieldErrors(prev => ({ ...prev, newCreditLimit: limitErr }));
            return;
        }
        clearPanelFieldError('newCreditLimit');
        runAction(
            () => updateCreditLimit(customer.backendId, Number(newCreditLimit)),
            'Customer credit limit updated successfully!',
            async () => {
                setNewCreditLimit('');
                await fetchTabData('Ledger', true);
            }
        );
    };

    const handleUpdateLoyaltyBalance = () => {
        if (!String(loyaltyBalanceUpdate).trim() || isNaN(Number(loyaltyBalanceUpdate)) || Number(loyaltyBalanceUpdate) < 0) {
            setPanelFieldErrors(prev => ({ ...prev, loyaltyBalanceUpdate: 'Enter a valid non-negative balance.' }));
            return;
        }
        clearPanelFieldError('loyaltyBalanceUpdate');
        runAction(
            () => updateCustomerLoyaltyBalance(customer.backendId, {
                points: Number(loyaltyBalanceUpdate),
                reason: loyaltyBalanceReason?.trim() || 'Loyalty balance adjustment',
            }),
            'Customer loyalty balance updated successfully!',
            async () => {
                setLoyaltyBalanceUpdate('');
                setLoyaltyBalanceReason('Balance adjustment');
                await fetchTabData('Loyalty', true);
            }
        );
    };

    const handleDeleteLoyalty = () => {
        if (!window.confirm('Are you sure you want to reset this customer\'s loyalty points to zero? This cannot be undone.')) {
            return;
        }
        runAction(
            () => deleteCustomerLoyalty(customer.backendId),
            'Customer loyalty points reset successfully!',
            async () => {
                await fetchTabData('Loyalty', true);
            }
        );
    };

    const handleDownloadLedgerPdf = async () => {
        try {
            setActionLoading(true);
            const res = await exportCustomerLedgerPdf(customer.backendId);
            const blob = res instanceof Blob ? res : new Blob([res?.data || res], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `ledger-${(customer.name || 'customer').replace(/\s+/g, '_')}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            showPanelNotice('Ledger PDF downloaded successfully!', 'success');
        } catch (err) {
            showPanelNotice(getApiErrorMessage(err, 'Failed to download ledger PDF.'), 'error');
        } finally {
            setActionLoading(false);
        }
    };

    const handleSendLedgerPdf = () => {
        runAction(
            () => sendCustomerLedgerPdf(customer.backendId, {
                customer_id: Number(customer.backendId),
                channel: 'WHATSAPP'
            }),
            'Customer ledger PDF sent successfully!'
        );
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div
                className="ec-modal custom-scrollbar"
                style={{ maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', borderRadius: 16 }}
                onClick={e => e.stopPropagation()}
            >
                <div className="ec-modal-header" style={{ paddingBottom: 14, borderBottom: '1px solid #f3f4f6' }}>
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 17, color: '#111827', margin: 0 }}>{customer.name}</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 3, margin: 0 }}>
                            Registered {customer.registered}
                        </p>
                    </div>
                    <button type="button" className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                {panelNotice && (
                    <div
                        style={{
                            margin: '12px 20px 0',
                            padding: '10px 14px',
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: panelNotice.type === 'success' ? '#ecfdf5' : '#fef2f2',
                            color: panelNotice.type === 'success' ? '#065f46' : '#991b1b',
                            border: `1px solid ${panelNotice.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                        }}
                    >
                        <span>{panelNotice.msg}</span>
                        <button
                            type="button"
                            onClick={() => setPanelNotice(null)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'inherit' }}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {loading ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#6366f1' }}>
                        <span style={{ fontSize: 24 }}>🔄</span>
                        <p style={{ fontSize: 13, fontWeight: 600, marginTop: 8 }}>Loading customer profile...</p>
                    </div>
                ) : (
                    <div style={{ paddingTop: 14 }}>
                        {/* Summary Header */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, padding: '14px 16px', background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 12 }}>
                            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(135deg, #6366f1, #818cf8)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: 18 }}>
                                {customer.name?.[0]?.toUpperCase() || '?'}
                            </div>
                            <div style={{ flex: 1 }}>
                                <p style={{ fontWeight: 700, fontSize: 15, color: '#111827', margin: 0 }}>{customer.name}</p>
                                <p style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 0 0' }}>{customer.email} • {customer.phone}</p>
                            </div>
                            <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: typeCfg[customer.type]?.bg || '#eef2ff', color: typeCfg[customer.type]?.color || '#6366f1' }}>
                                {customer.type}
                            </span>
                        </div>

                        {/* Navigation Tabs */}
                        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 16, paddingBottom: 4 }}>
                            {visibleTabs.map(tab => (
                                <button key={tab} type="button" style={tabBtnStyle(activeTab === tab)} onClick={() => setActiveTab(tab)}>
                                    {tab}
                                </button>
                            ))}
                        </div>

                        {/* TAB LOADING SPINNER */}
                        {tabLoading ? (
                            <div style={{ padding: 40, textAlign: 'center', color: '#6366f1' }}>
                                <span style={{ fontSize: 24 }}>🔄</span>
                                <p style={{ fontSize: 13, fontWeight: 600, marginTop: 8, color: '#4b5563' }}>Loading {activeTab} details...</p>
                            </div>
                        ) : (
                            <>
                                {/* TAB 1: OVERVIEW */}
                                {activeTab === 'Overview' && (
                                    <>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
                                            {[
                                                { label: 'Phone', value: customer.phone || 'Not available' },
                                                { label: 'City', value: customer.city || 'Not specified' },
                                                { label: 'Total Orders', value: `${customer.orders ?? 0}` },
                                                { label: 'Total Spent', value: fmt(customer.totalSpent), tooltip: fmtExact(customer.totalSpent) },
                                                ...(!hideWallet ? [{ label: 'Wallet Balance', value: walletBalance > 0 ? fmt(walletBalance) : '₹0', tooltip: fmtExact(walletBalance) }] : []),
                                                ...(!hideLoyalty ? [{ label: 'Loyalty Points', value: `${points} pts` }] : []),
                                                { label: 'Last Purchase', value: customer.lastOrder },
                                                { label: 'Birthday', value: customer.birthday || 'Not set' },
                                            ].map((f, i) => (
                                                <div key={i} title={f.tooltip} style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: '10px 12px' }}>
                                                    <p style={{ fontSize: 10, color: '#9ca3af', fontWeight: 700, textTransform: 'uppercase', margin: 0 }}>{f.label}</p>
                                                    <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', marginTop: 2, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.value}</p>
                                                </div>
                                            ))}
                                        </div>
                                        <div>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Account Status</p>
                                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                                {Object.keys(statusCfg).map(s => (
                                                    <button
                                                        key={s}
                                                        type="button"
                                                        onClick={() => {
                                                            setStatus(s);
                                                            const targetId = customer.backendId || customer.id;
                                                            if (targetId) {
                                                                setStoredCustomerStatus(targetId, s);
                                                            }
                                                            if (onStatusChange) {
                                                                onStatusChange(targetId, s, true);
                                                            }
                                                        }}
                                                        style={{ padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `1.5px solid ${status === s ? statusCfg[s].color : '#e5e7eb'}`, background: status === s ? statusCfg[s].bg : '#fff', color: status === s ? statusCfg[s].color : '#6b7280' }}
                                                    >
                                                        {s}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </>
                                )}

                                {/* TAB 2: ORDERS */}
                                {activeTab === 'Orders' && (
                                    <ListBlock
                                        title={`Order History (${orders.length})`}
                                        items={orders}
                                        emptyTitle="No Orders Found"
                                        emptyDesc="This customer has not placed any online store orders yet."
                                        renderItem={(order) => (
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <div>
                                                    <strong>Order #{order.order_number || order.id || '—'}</strong>
                                                    <span style={{ color: '#6b7280', display: 'block', fontSize: 11, marginTop: 2 }}>
                                                        {order.created_at ? new Date(order.created_at).toLocaleDateString('en-GB') : 'Recent'}
                                                    </span>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <span title={fmtExact(order.total_amount || order.total || order.amount || 0)} style={{ fontWeight: 800, color: '#10b981', whiteSpace: 'nowrap' }}>{fmt(order.total_amount || order.total || order.amount || 0)}</span>
                                                    <span style={{ fontSize: 10, display: 'block', color: '#6b7280', textTransform: 'capitalize' }}>{order.status || 'Completed'}</span>
                                                </div>
                                            </div>
                                        )}
                                    />
                                )}

                                {/* TAB 3: LEDGER */}
                                {activeTab === 'Ledger' && (
                                    <>
                                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, marginBottom: 14 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                                <div>
                                                    <p style={{ fontSize: 11, color: '#64748b', fontWeight: 700, textTransform: 'uppercase', margin: 0 }}>Customer Khata / Ledger</p>
                                                    <p style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', margin: '3px 0 0 0' }}>
                                                        {fmt(tabData.ledger?.balance ?? tabData.ledger?.current_balance ?? 0)}
                                                    </p>
                                                    <span style={{ fontSize: 11, color: '#64748b' }}>Current Outstanding Balance</span>
                                                </div>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button
                                                        type="button"
                                                        onClick={handleDownloadLedgerPdf}
                                                        className="adm-btn-secondary"
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '6px 10px' }}
                                                        title="Download Ledger PDF"
                                                    >
                                                        <BsDownload size={13} /> PDF
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleSendLedgerPdf}
                                                        className="adm-btn-secondary"
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '6px 10px' }}
                                                        title="Send Ledger PDF via WhatsApp"
                                                    >
                                                        <BsSend size={13} /> Send
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Credit Limit Badge & Inline Edit */}
                                            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                                                <div>
                                                    <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Credit Limit: </span>
                                                    <strong style={{ color: '#6366f1', fontSize: 13 }}>
                                                        {fmt(tabData.ledger?.credit_limit ?? customer.credit_limit ?? 0)}
                                                    </strong>
                                                </div>
                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            className="ec-input"
                                                            placeholder="New limit"
                                                            value={newCreditLimit}
                                                            onChange={e => {
                                                                setNewCreditLimit(e.target.value);
                                                                clearPanelFieldError('newCreditLimit');
                                                            }}
                                                            style={getFieldInputStyle(Boolean(panelFieldErrors.newCreditLimit), { width: 110, height: 32, fontSize: 12 })}
                                                        />
                                                        <button
                                                            type="button"
                                                            className="adm-btn-primary"
                                                            disabled={actionLoading}
                                                            onClick={handleUpdateCreditLimit}
                                                            style={{ height: 32, padding: '0 10px', fontSize: 11 }}
                                                        >
                                                            Update
                                                        </button>
                                                    </div>
                                                    <FieldError error={panelFieldErrors.newCreditLimit} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Ledger Entries List */}
                                        <ListBlock
                                            title="Statement Entries & Transactions"
                                            items={tabData.ledger?.entries || tabData.ledger?.transactions || tabData.ledger?.items || []}
                                            emptyTitle="No Ledger Entries Found"
                                            emptyDesc="Invoices and recorded payments will appear in this ledger."
                                            renderItem={(item) => {
                                                const isPayment = item.type === 'payment' || item.type === 'credit' || (item.credit && Number(item.credit) > 0);
                                                const amt = item.amount || (isPayment ? item.credit : item.debit) || 0;
                                                return (
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <div>
                                                            <strong style={{ textTransform: 'capitalize', color: '#1e293b' }}>
                                                                {item.description || item.narration || (isPayment ? 'Payment Received' : 'Invoice Debit')}
                                                            </strong>
                                                            <span style={{ color: '#64748b', display: 'block', fontSize: 11, marginTop: 2 }}>
                                                                {item.date || item.created_at ? new Date(item.date || item.created_at).toLocaleDateString('en-GB') : 'Recent'}
                                                                {item.payment_mode ? ` • ${item.payment_mode}` : ''}
                                                                {item.reference ? ` • Ref: ${item.reference}` : ''}
                                                            </span>
                                                        </div>
                                                        <div style={{ textAlign: 'right' }}>
                                                            <span style={{ fontWeight: 800, color: isPayment ? '#10b981' : '#ef4444' }}>
                                                                {isPayment ? '-' : '+'}{fmt(amt)}
                                                            </span>
                                                            {item.balance !== undefined && (
                                                                <span style={{ display: 'block', fontSize: 10, color: '#94a3b8' }}>
                                                                    Bal: {fmt(item.balance)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            }}
                                        />

                                        {/* Record Payment Form */}
                                        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14, marginTop: 10 }}>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Record Payment to Ledger</p>
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                                                <div>
                                                    <input
                                                        className="ec-input"
                                                        type="number"
                                                        min="1"
                                                        placeholder="Payment Amount (₹) *"
                                                        value={paymentAmount}
                                                        onChange={e => {
                                                            setPaymentAmount(e.target.value);
                                                            clearPanelFieldError('paymentAmount');
                                                        }}
                                                        style={getFieldInputStyle(Boolean(panelFieldErrors.paymentAmount))}
                                                    />
                                                    <FieldError error={panelFieldErrors.paymentAmount} />
                                                </div>
                                                <select
                                                    className="ec-input"
                                                    value={paymentMode}
                                                    onChange={e => setPaymentMode(e.target.value)}
                                                >
                                                    <option value="Cash">Cash</option>
                                                    <option value="UPI">UPI / GPay</option>
                                                    <option value="Bank Transfer">Bank Transfer</option>
                                                    <option value="Cheque">Cheque</option>
                                                    <option value="Card">Card</option>
                                                </select>
                                            </div>
                                            <input
                                                className="ec-input"
                                                placeholder="Reference / Transaction Note (Optional)"
                                                value={paymentRef}
                                                onChange={e => setPaymentRef(e.target.value)}
                                                style={{ width: '100%', marginBottom: 8 }}
                                            />
                                            <div style={{ display: 'flex', gap: 8 }}>
                                                <button
                                                    type="button"
                                                    className="adm-btn-primary"
                                                    disabled={actionLoading}
                                                    onClick={handleRecordLedgerPayment}
                                                    style={{ flex: 1 }}
                                                >
                                                    Record Payment
                                                </button>
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    onClick={handleGenerateLedgerQr}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#eef2ff', color: '#4f46e5', borderColor: '#c7d2fe' }}
                                                    title="Generate dynamic UPI QR to collect payment"
                                                >
                                                    <BsQrCode size={13} /> Collect via UPI QR
                                                </button>
                                            </div>

                                            {/* Dynamic UPI QR Modal for Customer Ledger */}
                                            {showLedgerQrModal && (
                                                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }} onClick={() => setShowLedgerQrModal(false)}>
                                                    <div style={{ background: '#ffffff', borderRadius: 16, width: '100%', maxWidth: 400, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)' }} onClick={e => e.stopPropagation()}>
                                                        <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                                <BsQrCode style={{ color: '#4f46e5' }} size={18} />
                                                                <div>
                                                                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#0f172a' }}>Ledger UPI QR — {customer.name}</h3>
                                                                    <p style={{ fontSize: 11, color: '#64748b', margin: '2px 0 0 0' }}>Ledger UPI QR for {customer.name}</p>
                                                                </div>
                                                            </div>
                                                            <button type="button" onClick={() => setShowLedgerQrModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 16 }}>✕</button>
                                                        </div>
                                                        <div style={{ padding: '24px 22px', textAlign: 'center' }}>
                                                            {qrLoading ? (
                                                                <div style={{ padding: '36px 0', color: '#64748b' }}>
                                                                    <BsArrowRepeat size={28} className="spin" color="#4f46e5" style={{ marginBottom: 10 }} />
                                                                    <div style={{ fontSize: 13, fontWeight: 600 }}>Generating dynamic UPI QR code…</div>
                                                                </div>
                                                            ) : qrData ? (
                                                                <div>
                                                                    <div style={{ background: '#ffffff', padding: 14, borderRadius: 12, border: '2px solid #e0e7ff', display: 'inline-block', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.08)' }}>
                                                                        {qrData.qr_code_base64 ? (
                                                                            <img
                                                                                src={qrData.qr_code_base64.startsWith('data:') ? qrData.qr_code_base64 : `data:image/png;base64,${qrData.qr_code_base64}`}
                                                                                alt="UPI Payment QR"
                                                                                style={{ width: 180, height: 180, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                                                            />
                                                                        ) : (qrData.qr_image || qrData.qr_code) ? (
                                                                            <img
                                                                                src={qrData.qr_image || qrData.qr_code}
                                                                                alt="UPI Payment QR"
                                                                                style={{ width: 180, height: 180, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                                                            />
                                                                        ) : qrData.qr_payload ? (
                                                                            <img
                                                                                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrData.qr_payload)}`}
                                                                                alt="UPI Payment QR"
                                                                                style={{ width: 180, height: 180, display: 'block', margin: '0 auto', objectFit: 'contain' }}
                                                                            />
                                                                        ) : (
                                                                            <div style={{ width: 180, height: 180, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', borderRadius: 8 }}>
                                                                                <BsQrCode size={44} color="#4f46e5" />
                                                                                <span style={{ fontSize: 11, color: '#64748b', marginTop: 8 }}>UPI QR Ready</span>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <div style={{ marginTop: 12 }}>
                                                                        <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                                                                            {fmt(qrData.amount || paymentAmount || tabData.ledger?.balance || 0)}
                                                                        </div>
                                                                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                                                            Payee UPI: <strong style={{ color: '#4f46e5' }}>{qrData.upi_id || 'merchant@retailos.in'}</strong>
                                                                        </div>
                                                                        <p style={{ margin: '8px 0 0', fontSize: 10.5, color: '#94a3b8' }}>
                                                                            Scan with GPay, PhonePe, Paytm, BHIM, Cred
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                        <div style={{ padding: '12px 20px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', background: '#f8fafc' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowLedgerQrModal(false)}
                                                                style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                                                            >
                                                                Close
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}

                                {/* TAB 3: WALLET */}
                                {activeTab === 'Wallet' && (
                                    <>
                                        <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 16, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <div>
                                                <p style={{ fontSize: 11, color: '#6366f1', fontWeight: 700, textTransform: 'uppercase', margin: 0 }}>Wallet Balance</p>
                                                <p title={fmtExact(walletBalance)} style={{ fontSize: 24, fontWeight: 800, color: '#111827', marginTop: 2, margin: 0, whiteSpace: 'nowrap' }}>{fmt(walletBalance)}</p>
                                            </div>
                                            <BsWallet2 size={24} style={{ color: '#6366f1' }} />
                                        </div>

                                        <ListBlock
                                            title="Recent Wallet Transactions"
                                            items={walletTransactionsList}
                                            emptyTitle="No Wallet Transactions"
                                            emptyDesc="No credit or debit transactions recorded for this wallet."
                                            renderItem={(tx) => (
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <div>
                                                        <strong style={{ textTransform: 'capitalize' }}>{tx.type || tx.transaction_type || 'Adjustment'}</strong>
                                                        {tx.description && <span style={{ color: '#6b7280', display: 'block', fontSize: 11 }}>{tx.description}</span>}
                                                    </div>
                                                    <span title={fmtExact(tx.amount || 0)} style={{ fontWeight: 700, color: tx.type === 'debit' ? '#ef4444' : '#10b981', whiteSpace: 'nowrap' }}>
                                                        {tx.type === 'debit' ? '-' : '+'}{fmt(tx.amount || 0)}
                                                    </span>
                                                </div>
                                            )}
                                        />

                                        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14, marginTop: 10 }}>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Credit / Debit Wallet</p>
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                                                <input className="ec-input" type="number" min="1" placeholder="Amount (₹)" value={walletAmount} onChange={e => setWalletAmount(e.target.value)} />
                                                <input className="ec-input" placeholder="Transaction Note" value={walletNote} onChange={e => setWalletNote(e.target.value)} />
                                            </div>
                                            <div style={{ display: 'flex', gap: 8 }}>
                                                <button
                                                    type="button"
                                                    className="adm-btn-primary"
                                                    disabled={actionLoading || !walletAmount}
                                                    onClick={() => runAction(
                                                        () => creditWallet({
                                                            customer_id: Number(customer.backendId),
                                                            id: Number(customer.backendId),
                                                            amount: Number(walletAmount),
                                                            type: 'credit',
                                                            description: walletNote || 'Wallet credit',
                                                            note: walletNote || 'Wallet credit',
                                                            reason: walletNote || 'Wallet credit',
                                                        }),
                                                        'Wallet credited successfully.',
                                                        () => { setWalletAmount(''); setWalletNote(''); }
                                                    )}
                                                >
                                                    Credit Wallet
                                                </button>
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    disabled={actionLoading || !walletAmount}
                                                    onClick={() => runAction(
                                                        () => debitWallet({
                                                            customer_id: Number(customer.backendId),
                                                            id: Number(customer.backendId),
                                                            amount: Number(walletAmount),
                                                            type: 'debit',
                                                            description: walletNote || 'Wallet debit',
                                                            note: walletNote || 'Wallet debit',
                                                            reason: walletNote || 'Wallet debit',
                                                        }),
                                                        'Wallet debited successfully.',
                                                        () => { setWalletAmount(''); setWalletNote(''); }
                                                    )}
                                                >
                                                    Debit Wallet
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {/* TAB 4: LOYALTY */}
                                {!hideLoyalty && activeTab === 'Loyalty' && (
                                    <>
                                        {!hasLoyaltyRecord && points === 0 ? (
                                            <EmptyBlock
                                                icon={BsGift}
                                                title="No Loyalty Program"
                                                description="This customer has not joined the loyalty program."
                                                actionText="Enroll Customer"
                                                onAction={handleEnrollLoyalty}
                                            />
                                        ) : (
                                            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: 16, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                                                <div>
                                                    <p style={{ fontSize: 11, color: '#d97706', fontWeight: 700, textTransform: 'uppercase', margin: 0 }}>Loyalty Points Balance</p>
                                                    <p style={{ fontSize: 24, fontWeight: 800, color: '#92400e', marginTop: 2, margin: 0 }}>
                                                        🎁 {points.toLocaleString('en-IN')} Points
                                                        <span style={{ fontSize: 12, color: '#059669', fontWeight: 700, marginLeft: 8 }}>(Worth {fmt(points * 0.10)})</span>
                                                    </p>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    {customer.phone && (
                                                        <button
                                                            type="button"
                                                            className="adm-btn-secondary"
                                                            style={{ fontSize: 11, padding: '6px 12px', background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
                                                            disabled={actionLoading}
                                                            onClick={() => runAction(
                                                                () => sendCustomerWhatsapp({
                                                                    customer_id: Number(customer.backendId || customer.id),
                                                                    channel: 'whatsapp',
                                                                    communication_type: 'WHATSAPP',
                                                                    message: `Hello ${customer.name}, your current loyalty rewards balance at Shekru Retail is ${points} points (Worth ₹${(points * 0.10).toFixed(2)} store credit). Visit us again to redeem your rewards! 🙏`
                                                                }),
                                                                'WhatsApp balance update sent to customer!'
                                                            )}
                                                        >
                                                            📲 Send Balance via WhatsApp
                                                        </button>
                                                    )}
                                                    <BsGift size={28} style={{ color: '#d97706' }} />
                                                </div>
                                            </div>
                                        )}

                                        <ListBlock
                                            title="Loyalty Points History"
                                            items={loyaltyHistoryList}
                                            emptyTitle="No Loyalty History"
                                            emptyDesc="No loyalty point earn or redeem transactions recorded."
                                            renderItem={(entry) => {
                                                const isEarned = (entry.points_earned || 0) > 0 || entry.type === 'earn';
                                                const ptsCount = entry.points_earned || entry.points_redeemed || entry.points || entry.amount || 0;
                                                return (
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <div>
                                                            <strong>{isEarned ? 'Points Earned' : 'Points Redeemed'}</strong>
                                                            {entry.invoice_id && (
                                                                <span style={{ color: '#6b7280', display: 'block', fontSize: 11 }}>
                                                                    Invoice #{entry.invoice_id}
                                                                </span>
                                                            )}
                                                            {entry.created_at && (
                                                                <span style={{ color: '#9ca3af', display: 'block', fontSize: 10 }}>
                                                                    {new Date(entry.created_at).toLocaleDateString('en-GB')}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span style={{ fontWeight: 700, color: isEarned ? '#10b981' : '#ef4444' }}>
                                                            {isEarned ? `+${ptsCount}` : `-${ptsCount}`} pts
                                                        </span>
                                                    </div>
                                                );
                                            }}
                                        />

                                        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14, marginTop: 10 }}>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Add / Credit Loyalty Points</p>
                                            <div style={{ marginBottom: 10 }}>
                                                <input className="ec-input" type="number" min="1" placeholder="Points to Add" value={loyaltyPoints} onChange={e => setLoyaltyPoints(e.target.value)} style={{ width: '100%' }} />
                                            </div>
                                            <button
                                                type="button"
                                                className="adm-btn-primary"
                                                disabled={actionLoading || !loyaltyPoints}
                                                onClick={() => runAction(
                                                    () => addLoyalty(customer.backendId, Number(loyaltyPoints)),
                                                    'Loyalty points added successfully.',
                                                    () => { setLoyaltyPoints(''); }
                                                )}
                                            >
                                                Add Loyalty Points
                                            </button>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                                            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Earn Loyalty Points</p>
                                                <input className="ec-input" type="number" min="1" placeholder="Points" value={earnPoints} onChange={e => setEarnPoints(e.target.value)} style={{ marginBottom: 6, width: '100%' }} />
                                                <input className="ec-input" placeholder="Invoice ID (Optional)" value={earnOrderId} onChange={e => setEarnOrderId(e.target.value)} style={{ marginBottom: 6, width: '100%' }} />
                                                <input className="ec-input" placeholder="Reason (e.g. Loyalty Reward)" value={earnReason} onChange={e => setEarnReason(e.target.value)} style={{ marginBottom: 8, width: '100%' }} />
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    style={{ width: '100%' }}
                                                    disabled={actionLoading || !earnPoints}
                                                    onClick={() => runAction(
                                                        () => earnLoyalty({
                                                            customer_id: Number(customer.backendId || customer.id),
                                                            points: Number(earnPoints),
                                                            reason: earnReason?.trim() || 'Loyalty Points Earned',
                                                            ...(earnOrderId ? { invoice_id: Number(earnOrderId) } : {})
                                                        }),
                                                        'Earned loyalty points recorded successfully.',
                                                        () => { setEarnPoints(''); setEarnOrderId(''); setEarnReason(''); }
                                                    )}
                                                >
                                                    Earn Points
                                                </button>
                                            </div>

                                            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Redeem Loyalty Points</p>
                                                <input className="ec-input" type="number" min="1" placeholder="Points to redeem" value={redeemPoints} onChange={e => setRedeemPoints(e.target.value)} style={{ marginBottom: 6, width: '100%' }} />
                                                {redeemPoints && !isNaN(parseInt(redeemPoints, 10)) && (
                                                    <p style={{ fontSize: 11, color: '#10b981', fontWeight: 600, margin: '2px 0 8px 0' }}>
                                                        Discount: {fmt(parseInt(redeemPoints, 10) * 0.10)}
                                                    </p>
                                                )}
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    style={{ width: '100%' }}
                                                    disabled={actionLoading || !redeemPoints}
                                                    onClick={() => runAction(
                                                        () => redeemLoyalty({
                                                            customer_id: Number(customer.backendId || customer.id),
                                                            points: Number(redeemPoints)
                                                        }),
                                                        'Loyalty points redeemed successfully.',
                                                        () => { setRedeemPoints(''); setRedeemReason(''); }
                                                    )}
                                                >
                                                    Redeem Points
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14, marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                            <div>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Update Loyalty Balance</p>
                                                <input className="ec-input" type="number" placeholder="New points balance" value={loyaltyBalanceUpdate} onChange={e => setLoyaltyBalanceUpdate(e.target.value)} style={{ marginBottom: 6, width: '100%' }} />
                                                <input className="ec-input" placeholder="Reason" value={loyaltyBalanceReason} onChange={e => setLoyaltyBalanceReason(e.target.value)} style={{ marginBottom: 8, width: '100%' }} />
                                                <button
                                                    type="button"
                                                    className="adm-btn-primary"
                                                    disabled={actionLoading || !loyaltyBalanceUpdate}
                                                    style={{ width: '100%' }}
                                                    onClick={handleUpdateLoyaltyBalance}
                                                >
                                                    Update Balance
                                                </button>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    disabled={actionLoading}
                                                    style={{ width: '100%', background: '#fee2e2', color: '#dc2626', borderColor: '#fecaca' }}
                                                    onClick={handleDeleteLoyalty}
                                                >
                                                    Reset Loyalty Points
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {/* TAB 5: NOTES */}
                                {activeTab === 'Notes' && (
                                    <>
                                        <ListBlock
                                            title="Customer CRM Notes"
                                            items={notesList}
                                            emptyTitle="No Notes Yet"
                                            emptyDesc="Add important reminders, follow-ups or customer notes below."
                                            renderItem={(note) => (
                                                <div>
                                                    <p style={{ margin: 0, fontWeight: 500 }}>{note.content || note.note || note.text || '—'}</p>
                                                    {note.created_at && (
                                                        <span style={{ color: '#9ca3af', fontSize: 11, display: 'block', marginTop: 4 }}>
                                                            {new Date(note.created_at).toLocaleString('en-GB')}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        />

                                        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Create New Note <span style={{ color: '#ef4444' }}>*</span></p>
                                            <textarea
                                                className="ec-input"
                                                rows={3}
                                                placeholder="Enter customer interaction note..."
                                                value={noteText}
                                                onChange={e => {
                                                    setNoteText(e.target.value);
                                                    clearPanelFieldError('noteText');
                                                }}
                                                style={getFieldInputStyle(Boolean(panelFieldErrors.noteText), { width: '100%', resize: 'vertical' })}
                                            />
                                            <FieldError error={panelFieldErrors.noteText} />
                                            <button
                                                type="button"
                                                className="adm-btn-primary"
                                                style={{ marginTop: 8 }}
                                                disabled={actionLoading}
                                                onClick={() => {
                                                    if (!noteText.trim()) {
                                                        setPanelFieldErrors(prev => ({ ...prev, noteText: 'Note content is required.' }));
                                                        return;
                                                    }
                                                    runAction(
                                                        () => createNote({
                                                            customer_id: Number(customer.backendId || customer.id),
                                                            note: noteText.trim(),
                                                        }),
                                                        'Customer note saved successfully.',
                                                        async (res) => {
                                                            const newObj = {
                                                                id: res?.id || Date.now(),
                                                                note: noteText.trim(),
                                                                content: noteText.trim(),
                                                                created_at: new Date().toISOString(),
                                                            };
                                                            setTabData(prev => ({
                                                                ...prev,
                                                                notes: Array.isArray(prev.notes) ? [newObj, ...prev.notes] : [newObj],
                                                            }));
                                                            setNoteText('');
                                                            await fetchTabData('Notes', true);
                                                        }
                                                    );
                                                }}
                                            >
                                                Save Note
                                            </button>
                                        </div>
                                    </>
                                )}

                                {/* TAB 6: MESSAGES */}
                                {activeTab === 'Messages' && (
                                    <>
                                        <ListBlock
                                            title="Communication Log"
                                            items={communicationsList}
                                            emptyTitle="No Communication Logged"
                                            emptyDesc="SMS and WhatsApp messages sent to customer will appear here."
                                            renderItem={(msg) => (
                                                <div>
                                                    <strong style={{ textTransform: 'uppercase', color: '#6366f1' }}>
                                                        {msg.communication_type || msg.channel || msg.type || 'Message'}
                                                    </strong>
                                                    <p style={{ margin: '2px 0 0 0' }}>{msg.message || msg.content || msg.body || '—'}</p>
                                                    {(msg.created_at || msg.sent_at) && (
                                                        <span style={{ color: '#9ca3af', fontSize: 10, display: 'block', marginTop: 2 }}>
                                                            {new Date(msg.created_at || msg.sent_at).toLocaleString('en-GB')}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        />

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Send SMS Notification <span style={{ color: '#ef4444' }}>*</span></p>
                                                <textarea
                                                    className="ec-input"
                                                    rows={2}
                                                    placeholder="SMS body..."
                                                    value={smsMessage}
                                                    onChange={e => {
                                                        setSmsMessage(e.target.value);
                                                        clearPanelFieldError('smsMessage');
                                                    }}
                                                    style={getFieldInputStyle(Boolean(panelFieldErrors.smsMessage), { width: '100%' })}
                                                />
                                                <FieldError error={panelFieldErrors.smsMessage} />
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    style={{ marginTop: 8, width: '100%' }}
                                                    disabled={actionLoading}
                                                    onClick={() => {
                                                        if (!smsMessage.trim()) {
                                                            setPanelFieldErrors(prev => ({ ...prev, smsMessage: 'SMS message is required.' }));
                                                            return;
                                                        }
                                                        runAction(
                                                            () => sendCustomerSms({
                                                                customer_id: Number(customer.backendId || customer.id),
                                                                communication_type: 'SMS',
                                                                message: smsMessage.trim(),
                                                            }),
                                                            'SMS notification sent successfully.',
                                                            async (res) => {
                                                                const newObj = {
                                                                    id: res?.id || Date.now(),
                                                                    communication_type: 'SMS',
                                                                    channel: 'SMS',
                                                                    type: 'SMS',
                                                                    message: smsMessage.trim(),
                                                                    created_at: new Date().toISOString(),
                                                                };
                                                                setTabData(prev => ({
                                                                    ...prev,
                                                                    communications: Array.isArray(prev.communications) ? [newObj, ...prev.communications] : [newObj],
                                                                }));
                                                                setSmsMessage('');
                                                                await fetchTabData('Messages', true);
                                                            }
                                                        );
                                                    }}
                                                >
                                                    Send SMS
                                                </button>
                                            </div>

                                            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Send WhatsApp <span style={{ color: '#ef4444' }}>*</span></p>
                                                <textarea
                                                    className="ec-input"
                                                    rows={2}
                                                    placeholder="WhatsApp message..."
                                                    value={whatsappMessage}
                                                    onChange={e => {
                                                        setWhatsappMessage(e.target.value);
                                                        clearPanelFieldError('whatsappMessage');
                                                    }}
                                                    style={getFieldInputStyle(Boolean(panelFieldErrors.whatsappMessage), { width: '100%' })}
                                                />
                                                <FieldError error={panelFieldErrors.whatsappMessage} />
                                                <button
                                                    type="button"
                                                    className="adm-btn-secondary"
                                                    style={{ marginTop: 8, width: '100%' }}
                                                    disabled={actionLoading}
                                                    onClick={() => {
                                                        if (!whatsappMessage.trim()) {
                                                            setPanelFieldErrors(prev => ({ ...prev, whatsappMessage: 'WhatsApp message is required.' }));
                                                            return;
                                                        }
                                                        runAction(
                                                            () => sendCustomerWhatsapp({
                                                                customer_id: Number(customer.backendId || customer.id),
                                                                communication_type: 'WHATSAPP',
                                                                message: whatsappMessage.trim(),
                                                            }),
                                                            'WhatsApp message sent successfully.',
                                                            async (res) => {
                                                                const newObj = {
                                                                    id: res?.id || Date.now(),
                                                                    communication_type: 'WHATSAPP',
                                                                    channel: 'WhatsApp',
                                                                    type: 'WhatsApp',
                                                                    message: whatsappMessage.trim(),
                                                                    created_at: new Date().toISOString(),
                                                                };
                                                                setTabData(prev => ({
                                                                    ...prev,
                                                                    communications: Array.isArray(prev.communications) ? [newObj, ...prev.communications] : [newObj],
                                                                }));
                                                                setWhatsappMessage('');
                                                                await fetchTabData('Messages', true);
                                                            }
                                                        );
                                                    }}
                                                >
                                                    Send WhatsApp
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </>
                        )}

                        {/* TAB 7: ACTIONS & REFERRALS */}
                        {activeTab === 'Actions' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                {showFeedback && (
                                    <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                        <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Record Customer Feedback</p>
                                        <select className="ec-input" value={feedbackRating} onChange={e => setFeedbackRating(e.target.value)} style={{ marginBottom: 8, width: '100%' }}>
                                            {[5, 4, 3, 2, 1].map(r => <option key={r} value={r}>{r} Stars</option>)}
                                        </select>
                                        <textarea
                                            className="ec-input"
                                            rows={2}
                                            placeholder="Enter feedback details..."
                                            value={feedbackText}
                                            onChange={e => {
                                                setFeedbackText(e.target.value);
                                                clearPanelFieldError('feedbackText');
                                            }}
                                            style={getFieldInputStyle(Boolean(panelFieldErrors.feedbackText), { width: '100%' })}
                                        />
                                        <FieldError error={panelFieldErrors.feedbackText} />
                                        <button
                                            type="button"
                                            className="adm-btn-primary"
                                            style={{ marginTop: 8 }}
                                            disabled={actionLoading}
                                            onClick={() => {
                                                if (!feedbackText.trim()) {
                                                    setPanelFieldErrors(prev => ({ ...prev, feedbackText: 'Feedback comments are required.' }));
                                                    return;
                                                }
                                                runAction(
                                                    () => createFeedback({
                                                        customer_id: Number(customer.backendId),
                                                        id: Number(customer.backendId),
                                                        rating: Number(feedbackRating),
                                                        comment: feedbackText.trim(),
                                                        feedback: feedbackText.trim(),
                                                        notes: feedbackText.trim(),
                                                    }),
                                                    'Feedback recorded.',
                                                    async () => {
                                                        setFeedbackText('');
                                                        try {
                                                            const fb = await getFeedbackByCustomerId(customer.backendId);
                                                            setTabData(prev => ({ ...prev, feedbacks: fb }));
                                                        } catch (_) {}
                                                    }
                                                );
                                            }}
                                        >
                                            Submit Feedback
                                        </button>

                                        {tabData.feedbacks && (Array.isArray(tabData.feedbacks) ? tabData.feedbacks.length > 0 : Boolean(tabData.feedbacks?.items?.length)) && (
                                            <div style={{ marginTop: 12, borderTop: '1px solid #e5e7eb', paddingTop: 10 }}>
                                                <p style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', margin: '0 0 6px 0' }}>Recent Customer Feedback</p>
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 120, overflowY: 'auto' }}>
                                                    {normalizeApiList(tabData.feedbacks).map((f, i) => (
                                                        <div key={f.id || i} style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 10px', fontSize: 11 }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                <span style={{ color: '#d97706', fontWeight: 700 }}>{'⭐'.repeat(f.rating || 5)}</span>
                                                                <span style={{ color: '#9ca3af', fontSize: 10 }}>{f.created_at ? new Date(f.created_at).toLocaleDateString('en-GB') : 'Recent'}</span>
                                                            </div>
                                                            <p style={{ margin: '2px 0 0 0', color: '#374151' }}>{f.comment || f.feedback || f.notes || '—'}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}>
                                    <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>Create Referral</p>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                                        <div>
                                            <input
                                                className="ec-input"
                                                placeholder="Referral Email *"
                                                value={referralEmail}
                                                onChange={e => {
                                                    setReferralEmail(e.target.value);
                                                    clearPanelFieldError('referralEmail');
                                                }}
                                                style={getFieldInputStyle(Boolean(panelFieldErrors.referralEmail))}
                                            />
                                            <FieldError error={panelFieldErrors.referralEmail} />
                                        </div>
                                        <input className="ec-input" placeholder="Referral Code (Optional)" value={referralCode} onChange={e => setReferralCode(e.target.value)} />
                                    </div>
                                    <button
                                        type="button"
                                        className="adm-btn-primary"
                                        disabled={actionLoading}
                                        onClick={() => {
                                            const emailErr = validateEmail(referralEmail, { required: true, label: 'Referral email' });
                                            if (emailErr) {
                                                setPanelFieldErrors(prev => ({ ...prev, referralEmail: emailErr }));
                                                return;
                                            }
                                            runAction(
                                                () => createReferral({
                                                    customer_id: Number(customer.backendId),
                                                    id: Number(customer.backendId),
                                                    email: referralEmail.trim(),
                                                    code: referralCode.trim() || undefined,
                                                    referral_code: referralCode.trim() || undefined,
                                                }),
                                                'Referral code created successfully.',
                                                () => { setReferralEmail(''); setReferralCode(''); }
                                            );
                                        }}
                                    >
                                        Create Referral
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default CustomerDetailPanel;
