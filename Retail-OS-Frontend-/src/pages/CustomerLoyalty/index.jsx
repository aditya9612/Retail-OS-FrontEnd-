import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
    BsSearch, BsDownload, BsPeopleFill, BsPhone, BsGeoAlt,
    BsCalendar, BsCurrencyRupee, BsStarFill, BsPlus, BsEye, BsPencilSquare,
    BsChevronLeft, BsChevronRight, BsCheckCircleFill, BsXCircleFill,
    BsWallet2, BsChatText, BsJournalText, BsShare,
    BsFunnel, BsGift, BsTrophy, BsGraphUp,
    BsAwardFill, BsClockHistory, BsPlusCircle, BsArrowRepeat,
    BsCoin, BsLightningChargeFill, BsInfoCircleFill,
    BsArrowUpRight, BsArrowDownLeft, BsX, BsGridFill
} from 'react-icons/bs';
import {
    getCustomers,
    getCustomerById,
    updateCustomerStatus,
    getCustomerStats,
    getBirthdayCustomers,
    getTopCustomers,
    getRetentionReport,
    getLifetimeValue,
    getLoyaltyReport,
    getLoyaltyStats,
    getLoyaltySettings,
    updateLoyaltySettings,
    getCustomerLoyalty,
    addLoyalty,
    earnLoyalty,
    redeemLoyalty,
    getLoyaltyHistory,
    sendCustomerWhatsapp,
} from '../../services/customer';
import { getOrders } from '../../services/orderService';
import { searchInvoices } from '../../services/invoiceService';
import { useStore } from '../../context/StoreContext';
import CustomerDetailPanel from '../../components/customers/CustomerDetailPanel';
import { EditCustomerModal } from '../Customers';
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
    fmt,
    fmtExact,
    COMPACT_AMOUNT_CELL_STYLE,
    normalizeApiList,
    formatCustomerRecord,
    formatAnalyticsVal,
    getApiErrorMessage,
    setStoredCustomerStatus,
    fetchStoreOrdersAndInvoices,
    filterCustomersByStore,
} from '../../components/customers/customerHelpers';
import { extractApiValidation, FieldError, getFieldInputStyle } from '../../utils/formValidation';

const PAGE_SIZE = 10;
const POINTS_TO_INR_RATE = 0.10; // 10 Points = ₹1.00 Store Credit

const statusCfg = {
    Active: { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} /> },
    Inactive: { color: '#6b7280', bg: '#f3f4f6', icon: null },
};

const typeCfg = {
    Regular: { color: '#6366f1', bg: '#eef2ff' },
    Wholesale: { color: '#8b5cf6', bg: '#f5f3ff' },
    VIP: { color: '#d97706', bg: '#fffbeb' },
    New: { color: '#0ea5e9', bg: '#f0f9ff' },
};

const TIER_CONFIG = [
    {
        tier: 'Silver Tier',
        slug: 'silver',
        minSpend: 0,
        maxSpend: 10000,
        rate: '1 pt per ₹100',
        perks: 'Birthday discount 5% & welcome gift voucher',
        color: '#64748b',
        bgColor: '#f1f5f9',
        borderColor: '#cbd5e1',
        icon: '🥈'
    },
    {
        tier: 'Gold Tier',
        slug: 'gold',
        minSpend: 10001,
        maxSpend: 30000,
        rate: '2 pts per ₹100',
        perks: 'Free express delivery + 10% seasonal discount',
        color: '#d97706',
        bgColor: '#fffbeb',
        borderColor: '#fde68a',
        icon: '🥇'
    },
    {
        tier: 'Platinum Tier',
        slug: 'platinum',
        minSpend: 30001,
        maxSpend: null,
        rate: '3.5 pts per ₹100',
        perks: 'Dedicated concierge + VIP exclusive pre-sale access',
        color: '#6366f1',
        bgColor: '#eef2ff',
        borderColor: '#c7d2fe',
        icon: '💎'
    }
];

// Resolves a customer's dynamic loyalty tier based on spend & segment
export const resolveCustomerTier = (cust) => {
    const spend = Number(cust.totalSpent) || 0;
    const type = (cust.type || '').toUpperCase();
    if (spend >= 30000 || type === 'VIP') {
        return {
            name: 'Platinum VIP',
            badge: 'Platinum',
            icon: '💎',
            color: '#6366f1',
            bg: '#eef2ff',
            border: '#c7d2fe'
        };
    }
    if (spend >= 10000) {
        return {
            name: 'Gold Member',
            badge: 'Gold',
            icon: '🥇',
            color: '#d97706',
            bg: '#fffbeb',
            border: '#fde68a'
        };
    }
    return {
        name: 'Silver Member',
        badge: 'Silver',
        icon: '🥈',
        color: '#64748b',
        bg: '#f1f5f9',
        border: '#cbd5e1'
    };
};

// Active / Inactive Toggle Switch Component (Matching Customer Directory exactly)
const CustomerStatusToggle = ({ isActive, onToggle, loading = false }) => {
    const activeColor = '#10b981';
    const inactiveColor = '#ef4444';

    return (
        <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={isActive ? 'Active' : 'Inactive'}
            disabled={loading}
            onClick={onToggle}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '2px',
                borderRadius: 999,
                border: `1px solid ${isActive ? '#a7f3d0' : '#fecaca'}`,
                background: isActive ? '#ecfdf5' : '#fef2f2',
                cursor: loading ? 'wait' : 'pointer',
                opacity: loading ? 0.65 : 1,
                transition: 'all 0.25s ease',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
            }}
        >
            <span
                style={{
                    position: 'relative',
                    width: 32,
                    height: 18,
                    borderRadius: 999,
                    background: isActive ? activeColor : inactiveColor,
                    transition: 'background 0.25s ease',
                    flexShrink: 0,
                }}
            >
                <span
                    style={{
                        position: 'absolute',
                        top: 2,
                        left: isActive ? 16 : 2,
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        background: '#ffffff',
                        transition: 'left 0.25s ease',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                    }}
                />
            </span>
        </button>
    );
};

const KpiSkeleton = () => (
    <div style={{ background: '#ffffff', border: '1px solid #f1f5f9', borderRadius: 14, padding: '18px 20px', minHeight: 88, boxShadow: '0 2px 8px -2px rgba(15, 23, 42, 0.04)' }}>
        <div style={{ width: '50%', height: 12, background: '#f3f4f6', borderRadius: 4, marginBottom: 12 }} />
        <div style={{ width: '40%', height: 24, background: '#eef2ff', borderRadius: 6 }} />
    </div>
);

const TableRowSkeleton = () => (
    <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
        {Array.from({ length: 11 }).map((_, i) => (
            <td key={i} style={{ padding: '12px 14px' }}>
                <div style={{ height: 16, background: '#f3f4f6', borderRadius: 4, width: '80%' }} />
            </td>
        ))}
    </tr>
);

export const CustomerLoyaltyPage = () => {
    const { selectedStoreId: globalStoreId } = useStore();
    // ── Primary States (Matches Customer Directory 1:1) ──
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [customerStats, setCustomerStats] = useState(null);
    const [loyaltyStats, setLoyaltyStats] = useState(null);
    const [loyaltySettings, setLoyaltySettings] = useState(null);
    const [birthdayCustomers, setBirthdayCustomers] = useState([]);
    const [customerInsights, setCustomerInsights] = useState({});

    // ── Middle Section View Mode Switcher ('tiers' | 'analytics' | 'all') ──
    const [middleView, setMiddleView] = useState('tiers');

    // ── Filters & Search ──
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');
    const [filterType, setFilterType] = useState('All');
    const [filterPoints, setFilterPoints] = useState('All');
    const [filterTier, setFilterTier] = useState('All');
    const [filterCity, setFilterCity] = useState('All');
    const [sortBy, setSortBy] = useState('points-desc');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // ── Modals & Actions ──
    const [updatingStatusId, setUpdatingStatusId] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [editingCustomer, setEditingCustomer] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);

    // Loyalty Action Modals ('earn' | 'redeem' | 'adjust' | null)
    const [modalMode, setModalMode] = useState(null);
    const [modalTargetCustomer, setModalTargetCustomer] = useState(null);
    const [formPoints, setFormPoints] = useState('');
    const [formReason, setFormReason] = useState('Purchase bonus reward');
    const [formInvoiceId, setFormInvoiceId] = useState('');
    const [formSendWhatsapp, setFormSendWhatsapp] = useState(true);
    const [formFieldErrors, setFormFieldErrors] = useState({});
    const [birthdayGifting, setBirthdayGifting] = useState(false);

    // Loyalty History Drawer
    const [historyOpen, setHistoryOpen] = useState(false);
    const [historyCustomer, setHistoryCustomer] = useState(null);
    const [historyList, setHistoryList] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    // Notification Banner
    const [notification, setNotification] = useState(null);
    const showNotification = useCallback((message, type = 'info') => {
        setNotification({ type, message });
    }, []);
    useEffect(() => {
        if (notification) {
            const timer = setTimeout(() => setNotification(null), 4500);
            return () => clearTimeout(timer);
        }
    }, [notification]);

    // ── Load CRM & Loyalty Dashboard (Strictly scoped to selected store) ──
    const loadLoyaltyDashboard = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError('');

        const activeStoreId = Number(globalStoreId);
        const hasStore = Number.isInteger(activeStoreId) && activeStoreId > 0;
        const storeParams = hasStore ? { store_id: activeStoreId } : {};

        try {
            const [customersRes, statsRes, loyaltyStatsRes, loyaltySettingsRes, insightsRes, storeRefs] = await Promise.all([
                Promise.resolve(getCustomers(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.resolve(getCustomerStats(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.resolve(getLoyaltyStats(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.resolve(getLoyaltySettings(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.allSettled([
                    getTopCustomers(storeParams),
                    getRetentionReport(storeParams),
                    getLifetimeValue(storeParams),
                    getLoyaltyReport(storeParams),
                    getBirthdayCustomers(storeParams),
                ]).then(value => ({ status: 'fulfilled', value })),
                hasStore
                    ? fetchStoreOrdersAndInvoices(activeStoreId, { getOrdersFn: getOrders, searchInvoicesFn: searchInvoices })
                    : Promise.resolve({ storeOrders: [], storeInvoices: [] }),
            ]);

            let allowedCustomerIds = null;
            let didStoreFilter = false;

            if (customersRes.status === 'fulfilled') {
                const rawList = normalizeApiList(customersRes.value);
                const { customers: scopedList, didFilter } = filterCustomersByStore(rawList, activeStoreId, storeRefs);
                didStoreFilter = didFilter;
                allowedCustomerIds = new Set(
                    scopedList
                        .map(c => Number(c?.id ?? c?.customer_id ?? c?.backendId))
                        .filter(id => Number.isFinite(id) && id > 0)
                );
                // Standardize with exact same formatCustomerRecord used in Directory
                setCustomers(scopedList.map(c => formatCustomerRecord(c)));
            } else {
                setCustomers([]);
                setError('Unable to load customer directory.');
            }

            if (statsRes.status === 'fulfilled') {
                setCustomerStats(statsRes.value);
            } else {
                setCustomerStats(null);
            }

            if (loyaltyStatsRes.status === 'fulfilled') {
                setLoyaltyStats(loyaltyStatsRes.value);
            } else {
                setLoyaltyStats(null);
            }

            if (loyaltySettingsRes.status === 'fulfilled') {
                setLoyaltySettings(loyaltySettingsRes.value);
            } else {
                setLoyaltySettings(null);
            }

            if (insightsRes.status === 'fulfilled') {
                const [topRes, retRes, ltvRes, loyRes, bdayRes] = insightsRes.value;
                const filterAnalyticsByStore = (rawVal) => {
                    if (!didStoreFilter || !allowedCustomerIds) return rawVal;
                    const arr = normalizeApiList(rawVal);
                    return arr.filter(item => allowedCustomerIds.has(Number(item?.customer_id ?? item?.id ?? item?.backendId)));
                };

                setCustomerInsights({
                    topCustomers: topRes.status === 'fulfilled' ? filterAnalyticsByStore(topRes.value) : null,
                    retention: !didStoreFilter && retRes.status === 'fulfilled' ? retRes.value : null,
                    lifetimeValue: ltvRes.status === 'fulfilled' ? filterAnalyticsByStore(ltvRes.value) : null,
                    loyaltyReport: !didStoreFilter && loyRes.status === 'fulfilled' ? loyRes.value : null,
                    birthdays: bdayRes.status === 'fulfilled' ? filterAnalyticsByStore(bdayRes.value) : null,
                });
                if (bdayRes.status === 'fulfilled') {
                    const bdays = normalizeApiList(bdayRes.value);
                    setBirthdayCustomers(
                        didStoreFilter && allowedCustomerIds
                            ? bdays.filter(b => allowedCustomerIds.has(Number(b?.id ?? b?.customer_id ?? b?.backendId)))
                            : bdays
                    );
                } else {
                    setBirthdayCustomers([]);
                }
            }
        } catch (err) {
            console.error('Error loading loyalty dashboard data:', err);
            setError(getApiErrorMessage(err, 'Failed to fetch customer data.'));
        } finally {
            if (showLoader) setLoading(false);
        }
    }, [globalStoreId]);

    useEffect(() => {
        setCustomers([]);
        setCustomerStats(null);
        setLoyaltyStats(null);
        setLoyaltySettings(null);
        setBirthdayCustomers([]);
        setCustomerInsights({});
        setSelectedCustomer(null);
        setPage(1);
        loadLoyaltyDashboard();
    }, [loadLoyaltyDashboard]);

    // ── Status Toggle (Synchronized with Customer Directory) ──
    const handleStatusToggle = async (id, statusArg, isExplicitTarget = false) => {
        let newStatus;
        if (isExplicitTarget) {
            newStatus = statusArg === 'Inactive' ? 'Inactive' : 'Active';
        } else {
            newStatus = statusArg === 'Active' ? 'Inactive' : 'Active';
        }

        setUpdatingStatusId(id);
        if (id) {
            setStoredCustomerStatus(id, newStatus);
        }

        // Optimistic UI update
        setCustomers(prev => prev.map(c => (c.backendId === id || c.id === id) ? { ...c, status: newStatus } : c));
        if (selectedCustomer?.backendId === id || selectedCustomer?.id === id) {
            setSelectedCustomer(prev => prev ? { ...prev, status: newStatus } : prev);
        }

        try {
            if (id) {
                await updateCustomerStatus(id, newStatus.toLowerCase());
            }
        } catch (err) {
            console.error('Failed to update customer status via API:', err);
            // Rollback on error
            const rollbackStatus = isExplicitTarget ? (statusArg || 'Active') : statusArg;
            if (id) {
                setStoredCustomerStatus(id, rollbackStatus);
            }
            setCustomers(prev => prev.map(c => (c.backendId === id || c.id === id) ? { ...c, status: rollbackStatus } : c));
            if (selectedCustomer?.backendId === id || selectedCustomer?.id === id) {
                setSelectedCustomer(prev => prev ? { ...prev, status: rollbackStatus } : prev);
            }
            showNotification(getApiErrorMessage(err, 'Failed to update customer status.'), 'error');
        } finally {
            setUpdatingStatusId(null);
        }
    };

    // ── View Profile Drawer (Opens CustomerDetailPanel) ──
    const handleViewCustomerProfile = async (backendId) => {
        const localCust = customers.find(c => c.backendId === backendId);
        if (localCust) setSelectedCustomer(localCust);

        try {
            const rawDetails = await getCustomerById(backendId);
            const fullRecord = formatCustomerRecord(rawDetails);
            setSelectedCustomer(fullRecord);
        } catch (err) {
            console.error('Error fetching customer profile on demand:', err);
        }
    };

    // ── Open History Drawer ──
    const handleOpenHistory = async (customer) => {
        setHistoryCustomer(customer);
        setHistoryOpen(true);
        setHistoryLoading(true);
        try {
            const backendId = customer.backendId || customer.id;
            const res = await getLoyaltyHistory(backendId);
            const list = normalizeApiList(res);
            setHistoryList(list);
        } catch (err) {
            console.error('Error fetching loyalty history:', err);
            setHistoryList([]);
            setNotification({
                type: 'error',
                message: getApiErrorMessage(err, 'Failed to fetch customer loyalty transaction history.')
            });
        } finally {
            setHistoryLoading(false);
        }
    };

    // ── Open Action Modals ──
    const handleOpenModal = (mode, customer = null) => {
        setModalMode(mode);
        setModalTargetCustomer(customer || (customers.length > 0 ? customers[0] : null));
        setFormPoints('');
        setFormReason(mode === 'redeem' ? 'Store checkout redemption' : 'Purchase bonus reward');
        setFormInvoiceId('');
        setFormFieldErrors({});
    };

    const handleCloseModal = () => {
        setModalMode(null);
        setModalTargetCustomer(null);
        setFormPoints('');
        setFormInvoiceId('');
        setFormSendWhatsapp(true);
        setFormFieldErrors({});
    };

    // ── Submit Earn / Redeem / Adjust ──
    const handleFormSubmit = async (e) => {
        e.preventDefault();
        const errs = {};
        if (!modalTargetCustomer) {
            errs.customer_id = 'Please select a customer.';
        }

        const pts = parseInt(formPoints, 10);
        if (!String(formPoints || '').trim() || isNaN(pts) || pts <= 0) {
            errs.points = 'Enter a valid positive points amount.';
        } else if (modalMode === 'redeem') {
            const currentBal = Number(modalTargetCustomer?.loyaltyPoints) || 0;
            if (pts > currentBal) {
                errs.points = `Cannot redeem ${pts} pts. Only ${currentBal} pts available.`;
            }
        }

        if (modalMode === 'earn' && !formReason.trim()) {
            errs.reason = 'Reason / remark is required.';
        }

        if (formInvoiceId && (isNaN(Number(formInvoiceId)) || Number(formInvoiceId) <= 0)) {
            errs.invoice_id = 'Invoice ID must be a positive number.';
        }

        if (Object.keys(errs).length > 0) {
            setFormFieldErrors(errs);
            return;
        }
        setFormFieldErrors({});

        const targetBackendId = modalTargetCustomer.backendId || modalTargetCustomer.id;

        try {
            setActionLoading(true);

            if (modalMode === 'earn') {
                await earnLoyalty({
                    customer_id: targetBackendId,
                    points: pts,
                    reason: formReason.trim() || 'Loyalty Reward Points Earned',
                    ...(formInvoiceId ? { invoice_id: Number(formInvoiceId) } : {})
                });
                setNotification({
                    type: 'success',
                    message: `Successfully credited ${pts} points to ${modalTargetCustomer.name}!`
                });
            } else if (modalMode === 'redeem') {
                await redeemLoyalty({
                    customer_id: targetBackendId,
                    points: pts
                });
                setNotification({
                    type: 'success',
                    message: `Successfully redeemed ${pts} points for ${modalTargetCustomer.name} (Value: ${fmtExact(pts * POINTS_TO_INR_RATE)})!`
                });
            } else if (modalMode === 'adjust') {
                await addLoyalty(targetBackendId, pts);
                setNotification({
                    type: 'success',
                    message: `Successfully adjusted loyalty balance by ${pts} points for ${modalTargetCustomer.name}!`
                });
            }

            // WhatsApp instant alert notification
            if (formSendWhatsapp && modalTargetCustomer?.phone) {
                try {
                    const actionTxt = modalMode === 'earn'
                        ? `credited with ${pts} bonus loyalty points`
                        : modalMode === 'redeem'
                            ? `redeemed ${pts} loyalty points (-${fmtExact(pts * POINTS_TO_INR_RATE)})`
                            : `adjusted by ${pts} points`;

                    const oldBal = Number(modalTargetCustomer.loyaltyPoints) || 0;
                    const newBal = modalMode === 'earn'
                        ? oldBal + pts
                        : modalMode === 'redeem'
                            ? Math.max(0, oldBal - pts)
                            : oldBal + pts;

                    await sendCustomerWhatsapp({
                        customer_id: targetBackendId,
                        channel: 'whatsapp',
                        communication_type: 'WHATSAPP',
                        message: `Hello ${modalTargetCustomer.name}, your loyalty account at Shekru Retail was just ${actionTxt}. Your new balance is ${newBal} pts (Worth ${fmtExact(newBal * POINTS_TO_INR_RATE)} store credit). Thank you! 🙏`
                    });
                } catch (waErr) {
                    console.warn('WhatsApp alert dispatch failed:', waErr);
                }
            }

            handleCloseModal();
            await loadLoyaltyDashboard(false);
        } catch (err) {
            console.error('Loyalty action error:', err);
            const parsed = extractApiValidation(err, `Failed to ${modalMode} points. Please verify details and try again.`);
            if (parsed.hasFieldErrors) {
                setFormFieldErrors(parsed.fieldErrors);
            } else {
                setNotification({
                    type: 'error',
                    message: parsed.message,
                });
            }
        } finally {
            setActionLoading(false);
        }
    };

    // ── Birthday Bonus Automation (1-Click Gift 100 Points + WhatsApp wishes) ──
    const handleGiftAllBirthdays = async () => {
        if (!birthdayCustomers || birthdayCustomers.length === 0) return;
        setBirthdayGifting(true);
        let successCount = 0;
        try {
            for (const b of birthdayCustomers) {
                const bId = b.id || b.backendId || b.customer_id;
                try {
                    await earnLoyalty({
                        customer_id: bId,
                        points: 100,
                        reason: 'Happy Birthday Celebration Gift 🎂'
                    });
                    if (b.phone) {
                        await sendCustomerWhatsapp({
                            customer_id: bId,
                            channel: 'whatsapp',
                            communication_type: 'WHATSAPP',
                            message: `🎉 Happy Birthday from Shekru Retail, ${b.name || 'valued customer'}! 🎂 As a special birthday gift, 100 bonus loyalty points (Worth ₹10.00 store credit) have been added to your account. Enjoy your special day! 🎁`
                        }).catch(() => { });
                    }
                    successCount++;
                } catch (err) {
                    console.warn(`Birthday gift failed for customer ${bId}:`, err);
                }
            }
            setNotification({
                type: 'success',
                message: `🎉 Gifted 100 Birthday Bonus Points to ${successCount} shopper${successCount === 1 ? '' : 's'} and sent WhatsApp greetings!`
            });
            await loadLoyaltyDashboard(false);
        } finally {
            setBirthdayGifting(false);
        }
    };

    // ── Export CSV ──
    const handleExportCSV = () => {
        try {
            const headers = ['Customer ID', 'Name', 'Phone', 'Email', 'Segment', 'VIP Tier', 'Loyalty Points', 'INR Value (₹)', 'Total Spent (₹)', 'Status'];
            const rows = filteredCustomers.map(c => {
                const tierInfo = resolveCustomerTier(c);
                return [
                    c.id,
                    `"${(c.name || '').replace(/"/g, '""')}"`,
                    c.phone || '',
                    c.email || '',
                    c.type || 'Regular',
                    tierInfo.name,
                    c.loyaltyPoints || 0,
                    ((c.loyaltyPoints || 0) * POINTS_TO_INR_RATE).toFixed(2),
                    c.totalSpent || 0,
                    c.status || 'Active'
                ];
            });

            const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement('a');
            link.setAttribute('href', encodedUri);
            link.setAttribute('download', `customer_loyalty_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (err) {
            console.error('Export CSV error:', err);
            showNotification('Failed to export CSV.', 'error');
        }
    };

    // ── Available Cities (Dynamically extracted from real customer data) ──
    const availableCities = useMemo(() => {
        const set = new Set();
        customers.forEach(c => {
            const loc = c.city || c.location;
            if (loc && loc.trim() && loc !== '—') set.add(loc.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [customers]);

    // ── Filtered & Sorted Customers ──
    const filteredCustomers = useMemo(() => {
        return customers.filter(c => {
            const query = search.trim().toLowerCase();
            const nameStr = (c.name || '').toLowerCase();
            const emailStr = (c.email || '').toLowerCase();
            const phoneStr = String(c.phone || '');
            const cityStr = (c.city || c.location || '').toLowerCase();
            const customerIdStr = String(c.id || '').toLowerCase();
            const backendIdStr = String(c.backendId || '').toLowerCase();

            // 1. Search filter: Name, Email, Phone, City, ID
            const matchesSearch = !query ||
                nameStr.includes(query) ||
                emailStr.includes(query) ||
                phoneStr.includes(query) ||
                cityStr.includes(query) ||
                customerIdStr.includes(query) ||
                backendIdStr.includes(query);

            // 2. Status filter: All, Active, Inactive
            const matchesStatus = filterStatus === 'All' || c.status === filterStatus;

            // 3. Segment filter: All, New, Regular, VIP, Wholesale
            const matchesType = filterType === 'All' || (c.type || '').toLowerCase() === filterType.toLowerCase();

            // 4. City filter: dynamically matched against city or location
            const matchesCity = filterCity === 'All' || (c.city === filterCity) || (c.location === filterCity);

            // 5. Points filter: All, With Points (> 0), Zero Points (0 pts)
            let matchesPoints = true;
            if (filterPoints === 'with_points' || filterPoints === 'has_points') {
                matchesPoints = (Number(c.loyaltyPoints) || 0) > 0;
            } else if (filterPoints === 'zero_points') {
                matchesPoints = (Number(c.loyaltyPoints) || 0) === 0;
            } else if (filterPoints === 'high_points') {
                matchesPoints = (Number(c.loyaltyPoints) || 0) >= 100;
            }

            // 6. VIP Tier filter: All, Silver, Gold, Platinum
            let matchesTier = true;
            if (filterTier !== 'All') {
                const tier = resolveCustomerTier(c).badge;
                matchesTier = tier.toLowerCase() === filterTier.toLowerCase();
            }

            return matchesSearch && matchesStatus && matchesType && matchesCity && matchesPoints && matchesTier;
        }).sort((a, b) => {
            const ptsA = Number(a.loyaltyPoints) || 0;
            const ptsB = Number(b.loyaltyPoints) || 0;
            const spendA = Number(a.totalSpent) || 0;
            const spendB = Number(b.totalSpent) || 0;

            if (sortBy === 'points-desc') return ptsB - ptsA;
            if (sortBy === 'points-asc') return ptsA - ptsB;
            if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
            if (sortBy === 'name-desc') return (b.name || '').localeCompare(a.name || '');
            if (sortBy === 'spend-desc') return spendB - spendA;
            if (sortBy === 'newest') {
                const dateA = a.created_at ? new Date(a.created_at).getTime() : (a.backendId || 0);
                const dateB = b.created_at ? new Date(b.created_at).getTime() : (b.backendId || 0);
                return dateB - dateA;
            }
            return (b.backendId || 0) - (a.backendId || 0);
        });
    }, [customers, search, filterStatus, filterType, filterCity, filterPoints, filterTier, sortBy]);

    // Reset pagination to first page whenever search or any filter changes
    useEffect(() => {
        setPage(1);
    }, [search, filterStatus, filterType, filterCity, filterPoints, filterTier, sortBy]);

    const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
    const paginatedCustomers = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filteredCustomers.slice(start, start + pageSize);
    }, [filteredCustomers, page, pageSize]);

    const hasActiveFilters = Boolean(
        search.trim() ||
        filterStatus !== 'All' ||
        filterType !== 'All' ||
        filterCity !== 'All' ||
        filterPoints !== 'All' ||
        filterTier !== 'All'
    );

    const handleClearFilters = () => {
        setSearch('');
        setFilterStatus('All');
        setFilterType('All');
        setFilterPoints('All');
        setFilterTier('All');
        setFilterCity('All');
        setSortBy('points-desc');
        setPage(1);
    };

    // ── Identical KPI Values to Customer Directory ──
    const totalCustomers = customerStats?.total ?? customers.length;
    const activeCustomers = customerStats?.active ?? customers.filter(c => c.status === 'Active').length;
    const inactiveCustomers = customerStats?.inactive ?? customers.filter(c => c.status === 'Inactive').length;
    const vipCustomers = customers.filter(c => c.type === 'VIP').length;
    const totalPointsPool = customers.reduce((acc, c) => acc + (c.loyaltyPoints || 0), 0);

    // Active Buyers: Only customers who are Active AND have actually placed orders or spent money (> 0)
    const activeBuyersCount = useMemo(() => {
        const raw = customerInsights?.retention;
        if (raw && typeof raw.active_buyers === 'number') return raw.active_buyers;
        return customers.filter(c => c.status === 'Active' && (Number(c.orders || 0) > 0 || Number(c.totalSpent || 0) > 0)).length;
    }, [customerInsights?.retention, customers]);

    // Customers who have zero orders and zero spend
    const zeroSpendCount = useMemo(() => {
        return customers.filter(c => Number(c.orders || 0) === 0 && Number(c.totalSpent || 0) === 0).length;
    }, [customers]);

    // Top Spender: Strictly customers with spend > 0 (prevents 0-spend customers from being labeled Top Spender)
    const topSpenderObj = useMemo(() => {
        // 1. Check API topCustomers first if available
        const apiTopList = normalizeApiList(customerInsights?.topCustomers);
        const validApiTop = apiTopList.find(c => Number(c.total_spend || c.totalSpent || c.revenue || 0) > 0);
        if (validApiTop) {
            return {
                name: validApiTop.name || validApiTop.customer_name || 'Customer',
                amount: Number(validApiTop.total_spend || validApiTop.totalSpent || validApiTop.revenue || 0),
                hasSpender: true,
            };
        }

        // 2. Check local customers with spend > 0
        const customersWithSpend = customers.filter(c => Number(c.totalSpent || c.total_spend || 0) > 0);
        if (customersWithSpend.length === 0) {
            return { name: 'No purchases yet', amount: 0, hasSpender: false };
        }

        const top = [...customersWithSpend].sort((a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0))[0];
        return {
            name: top.name || 'Customer',
            amount: Number(top.totalSpent || 0),
            hasSpender: true,
        };
    }, [customers, customerInsights?.topCustomers]);

    // Uniform analytics card styling (matching Customer Directory exactly: 190px height)
    const analyticsCardStyle = {
        background: '#ffffff',
        border: '1px solid #e5e7eb',
        borderRadius: 14,
        padding: '14px 16px',
        height: 190,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        overflow: 'hidden',
    };

    return (
        <BillingPageShell>
            {/* ── Toast Notification Banner ── */}
            {notification && (
                <div
                    style={{
                        position: 'fixed',
                        top: 24,
                        right: 24,
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 18px',
                        borderRadius: 12,
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)',
                        background: notification.type === 'success' ? '#065f46' : '#dc2626',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 600,
                        maxWidth: '460px',
                    }}
                >
                    {notification.type === 'success' ? (
                        <BsCheckCircleFill size={16} style={{ color: '#34d399', flexShrink: 0 }} />
                    ) : (
                        <BsXCircleFill size={16} style={{ color: '#f87171', flexShrink: 0 }} />
                    )}
                    <span style={{ flex: 1 }}>{notification.message}</span>
                    <button
                        type="button"
                        onClick={() => setNotification(null)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: '#ffffff',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'flex',
                            alignItems: 'center'
                        }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* ── Standardized Header (Matching Invoices) ── */}
            <BillingPageHeader
                icon={<BsAwardFill />}
                iconBg="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
                title="Customer Loyalty & Rewards"
                subtitle="Manage reward points, membership tiers, and customer redemptions to build lasting loyalty"
                actions={
                    <>
                        <button
                            type="button"
                            className="bgst-btn-secondary"
                            onClick={handleExportCSV}
                        >
                            <BsDownload size={14} /> Export Directory
                        </button>

                        <button
                            type="button"
                            className="bgst-btn-secondary"
                            onClick={() => handleOpenModal('earn')}
                        >
                            <BsPlusCircle size={14} /> Earn Points
                        </button>

                        <button
                            type="button"
                            className="bgst-btn-primary"
                            onClick={() => handleOpenModal('redeem')}
                        >
                            <BsGift size={15} /> Redeem Points
                        </button>
                    </>
                }
            />

            {/* ── Standardized KPI Summary Cards (Matching Invoice Page Standard) ── */}
            <BillingKpiGrid columns={4}>
                {loading ? (
                    <>
                        <KpiSkeleton />
                        <KpiSkeleton />
                        <KpiSkeleton />
                        <KpiSkeleton />
                    </>
                ) : (
                    <>
                        <BillingKpiCard
                            title="Total Customers"
                            value={totalCustomers}
                            icon={<BsPeopleFill />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="Active Customers"
                            value={activeCustomers}
                            valueColor="#059669"
                            icon={<BsCheckCircleFill />}
                            iconBg="#ecfdf5"
                            iconColor="#059669"
                        />
                        <BillingKpiCard
                            title="Points In Circulation"
                            value={totalPointsPool.toLocaleString('en-IN')}
                            valueColor="#d97706"
                            icon={<BsCoin />}
                            iconBg="#fffbeb"
                            iconColor="#d97706"
                        />
                        <BillingKpiCard
                            title="VIP Segment"
                            value={vipCustomers}
                            valueColor="#7c3aed"
                            icon={<BsTrophy />}
                            iconBg="#f5f3ff"
                            iconColor="#7c3aed"
                        />
                    </>
                )}
            </BillingKpiGrid>

            {/* ── Loyalty Program Statistics ── */}
            {(!loading && loyaltyStats) && (
                <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '14px 16px', marginBottom: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                    <div style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Enrolled Members</p>
                        <p style={{ fontSize: 20, fontWeight: 800, color: '#111827', margin: 0 }}>
                            {formatAnalyticsVal(loyaltyStats?.enrolled_members ?? loyaltyStats?.total_enrolled ?? loyaltyStats?.enrolled ?? 0)}
                        </p>
                    </div>
                    <div style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Points Earned</p>
                        <p style={{ fontSize: 20, fontWeight: 800, color: '#059669', margin: 0 }}>
                            {formatAnalyticsVal(loyaltyStats?.total_points_earned ?? loyaltyStats?.points_earned ?? loyaltyStats?.earned_points ?? 0)} pts
                        </p>
                    </div>
                    <div style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Points Redeemed</p>
                        <p style={{ fontSize: 20, fontWeight: 800, color: '#dc2626', margin: 0 }}>
                            {formatAnalyticsVal(loyaltyStats?.total_points_redeemed ?? loyaltyStats?.points_redeemed ?? loyaltyStats?.redeemed_points ?? 0)} pts
                        </p>
                    </div>
                    <div style={{ background: '#f9fafb', border: '1px solid #f3f4f6', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Available Balance</p>
                        <p style={{ fontSize: 20, fontWeight: 800, color: '#d97706', margin: 0 }}>
                            {formatAnalyticsVal(loyaltyStats?.available_points ?? loyaltyStats?.points_balance ?? loyaltyStats?.balance ?? 0)} pts
                        </p>
                    </div>
                </div>
            )}

            {/* ── Loyalty Program Settings ── */}
            {(!loading && loyaltySettings) && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 16px', marginBottom: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Points per ₹100</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: '#111827', margin: 0 }}>
                            {formatAnalyticsVal(loyaltySettings?.points_per_100 ?? loyaltySettings?.earn_rate ?? loyaltySettings?.rate ?? '—')}
                        </p>
                    </div>
                    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Redemption Rate</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: '#111827', margin: 0 }}>
                            {formatAnalyticsVal(loyaltySettings?.redemption_rate ?? loyaltySettings?.redeem_rate ?? '—')}
                        </p>
                    </div>
                    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Min Redeem Points</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: '#111827', margin: 0 }}>
                            {formatAnalyticsVal(loyaltySettings?.min_redeem_points ?? loyaltySettings?.min_points ?? '—')}
                        </p>
                    </div>
                    <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '12px 14px' }}>
                        <p style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', margin: '0 0 6px 0' }}>Points Expiry</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: '#111827', margin: 0 }}>
                            {formatAnalyticsVal(loyaltySettings?.points_expiry_days ?? loyaltySettings?.expiry_days ?? '—')} days
                        </p>
                    </div>
                </div>
            )}

            {/* ── Birthday Reminders Banner (Matching Customer Directory) ── */}
            {birthdayCustomers.length > 0 && (
                <div style={{ background: 'linear-gradient(135deg, #fffbeb, #fef3c7)', border: '1px solid #fde68a', borderRadius: 14, padding: '12px 18px', marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 24 }}>🎂</span>
                        <div>
                            <p style={{ fontSize: 13, fontWeight: 700, color: '#92400e', margin: 0 }}>Birthday Reminders & Bonus Rewards</p>
                            <p style={{ fontSize: 12, color: '#b45309', margin: '2px 0 0 0' }}>
                                {birthdayCustomers.slice(0, 4).map(b => b.name || b.customer_name).join(', ')}
                                {birthdayCustomers.length > 4 ? ` +${birthdayCustomers.length - 4} more` : ''}
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e', background: '#fef3c7', padding: '4px 10px', borderRadius: 16, border: '1px solid #fde68a' }}>
                            {birthdayCustomers.length} Birthdays
                        </span>
                        <button
                            type="button"
                            onClick={handleGiftAllBirthdays}
                            disabled={birthdayGifting}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                background: '#d97706',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 8,
                                padding: '6px 14px',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: birthdayGifting ? 'not-allowed' : 'pointer',
                                transition: 'all 0.2s',
                                boxShadow: '0 2px 4px rgba(217, 119, 6, 0.2)'
                            }}
                        >
                            {birthdayGifting ? 'Gifting Points…' : '🎁 Gift 100 Birthday Points to All'}
                        </button>
                    </div>
                </div>
            )}

            {/* ── MIDDLE SECTION VIEW SWITCHER (Refinement 3: Eliminates excessive vertical scrolling) ── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: 3, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                    <button
                        type="button"
                        onClick={() => setMiddleView('tiers')}
                        style={{
                            padding: '6px 14px',
                            borderRadius: 8,
                            border: 'none',
                            background: middleView === 'tiers' ? '#ffffff' : 'transparent',
                            color: middleView === 'tiers' ? '#111827' : '#64748b',
                            fontWeight: middleView === 'tiers' ? 700 : 500,
                            fontSize: 12.5,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            boxShadow: middleView === 'tiers' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <BsAwardFill color="#f59e0b" size={13} />
                        VIP Tiers & Earning Rules
                    </button>

                    <button
                        type="button"
                        onClick={() => setMiddleView('analytics')}
                        style={{
                            padding: '6px 14px',
                            borderRadius: 8,
                            border: 'none',
                            background: middleView === 'analytics' ? '#ffffff' : 'transparent',
                            color: middleView === 'analytics' ? '#111827' : '#64748b',
                            fontWeight: middleView === 'analytics' ? 700 : 500,
                            fontSize: 12.5,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            boxShadow: middleView === 'analytics' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <BsStarFill color="#6366f1" size={13} />
                        Intelligence & Top Champions
                    </button>

                    <button
                        type="button"
                        onClick={() => setMiddleView('all')}
                        style={{
                            padding: '6px 14px',
                            borderRadius: 8,
                            border: 'none',
                            background: middleView === 'all' ? '#ffffff' : 'transparent',
                            color: middleView === 'all' ? '#111827' : '#64748b',
                            fontWeight: middleView === 'all' ? 700 : 500,
                            fontSize: 12.5,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            boxShadow: middleView === 'all' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <BsGridFill size={12} color="#475569" />
                        View All
                    </button>
                </div>

                <div style={{ fontSize: 12, color: '#475569', background: '#fff', padding: '5px 12px', borderRadius: 8, border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BsInfoCircleFill size={13} color="#6366f1" />
                    <span>Redemption Formula: <strong>10 Points = ₹1.00 Store Credit</strong> at checkout</span>
                </div>
            </div>

            {/* ── VIEW A: VIP Membership Tiers Configuration Cards ── */}
            {(middleView === 'tiers' || middleView === 'all') && (
                <div style={{ marginBottom: 20 }}>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" style={{ width: '100%' }}>
                        {TIER_CONFIG.map((tier) => (
                            <div
                                key={tier.slug}
                                style={{
                                    background: '#ffffff',
                                    borderRadius: 14,
                                    border: '1px solid #e5e7eb',
                                    borderTop: `4px solid ${tier.color}`,
                                    padding: '20px 22px',
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    minHeight: 195,
                                    height: '100%'
                                }}
                            >
                                <div>
                                    {/* Header: Icon + Tier Name + Spending Threshold Badge */}
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span style={{ fontSize: 22, lineHeight: 1 }}>{tier.icon}</span>
                                            <div>
                                                <h4 style={{ fontSize: 16, fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.01em' }}>
                                                    {tier.tier}
                                                </h4>
                                            </div>
                                        </div>
                                        <span
                                            style={{
                                                fontSize: 11,
                                                fontWeight: 700,
                                                padding: '4px 10px',
                                                borderRadius: 20,
                                                background: tier.bgColor,
                                                color: tier.color,
                                                border: `1px solid ${tier.borderColor}`,
                                                whiteSpace: 'nowrap'
                                            }}
                                            title="Required spending threshold for this membership tier"
                                        >
                                            {tier.maxSpend ? `Spend ${fmt(tier.minSpend)} – ${fmt(tier.maxSpend)}` : `Spend ${fmt(tier.minSpend)}+`}
                                        </span>
                                    </div>

                                    {/* Highlighted Earning Rate Box */}
                                    <div
                                        style={{
                                            marginBottom: 12,
                                            padding: '10px 14px',
                                            borderRadius: 10,
                                            background: '#f8fafc',
                                            border: '1px solid #f1f5f9',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between'
                                        }}
                                    >
                                        <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                            Earning Rate
                                        </span>
                                        <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                                            ⚡ {tier.rate}
                                        </span>
                                    </div>

                                    {/* Perks & Benefits */}
                                    <div style={{ fontSize: 12.5, color: '#4b5563', lineHeight: 1.5 }}>
                                        <span style={{ fontWeight: 700, color: '#1f2937' }}>Perks: </span>
                                        <span>{tier.perks}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ── VIEW B: Customer Intelligence & Loyalty Analytics Grid ── */}
            {(middleView === 'analytics' || middleView === 'all') && (
                <div style={{ marginBottom: 20 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                        {/* Card 1: Top Customers / Champions */}
                        <div style={analyticsCardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    🏆 Top Champions
                                </span>
                                <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>By points & spend</span>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }} className="custom-scrollbar">
                                {(() => {
                                    const list = normalizeApiList(customerInsights.topCustomers);
                                    const candidateList = list.length > 0 ? list : customers;
                                    const top5 = candidateList
                                        .filter(c => (c.loyalty_points ?? c.loyaltyPoints ?? 0) > 0 || Number(c.total_spend || c.totalSpent || 0) > 0)
                                        .sort((a, b) => (b.loyalty_points ?? b.loyaltyPoints ?? 0) - (a.loyalty_points ?? a.loyaltyPoints ?? 0))
                                        .slice(0, 5);

                                    if (top5.length === 0) {
                                        return (
                                            <div style={{ padding: '28px 12px', textAlign: 'center', color: '#9ca3af', margin: 'auto' }}>
                                                <p style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', margin: 0 }}>No Champions Yet</p>
                                                <p style={{ fontSize: 10, margin: '4px 0 0', color: '#9ca3af' }}>Points and spend appear once customer orders are placed.</p>
                                            </div>
                                        );
                                    }

                                    return top5.map((c, idx) => (
                                        <div key={c.id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, padding: '4px 8px', background: '#f9fafb', borderRadius: 8 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <span style={{ fontSize: 10, fontWeight: 800, color: idx === 0 ? '#d97706' : '#6b7280', background: idx === 0 ? '#fffbeb' : '#e5e7eb', width: 18, height: 18, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    {idx + 1}
                                                </span>
                                                <span style={{ fontWeight: 600, color: '#111827', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {c.name || c.customer_name || 'Customer'}
                                                </span>
                                            </div>
                                            <span style={{ fontWeight: 700, color: '#d97706' }}>
                                                {(c.loyalty_points ?? c.loyaltyPoints ?? 0)} pts
                                            </span>
                                        </div>
                                    ));
                                })()}
                            </div>
                        </div>

                        {/* Card 2: Retention & Active Ratio */}
                        <div style={analyticsCardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    📈 Retention Report
                                </span>
                                <span style={{ fontSize: 10, fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '2px 8px', borderRadius: 10 }}>
                                    {(() => {
                                        const raw = customerInsights.retention;
                                        const tot = raw?.total_customers ?? totalCustomers;
                                        return raw?.retention_rate || (tot > 0 ? `${Math.round((activeBuyersCount / tot) * 100)}%` : '0%');
                                    })()}
                                </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                                <div style={{ background: '#f9fafb', padding: '8px 10px', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                    <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Active Buyers</span>
                                    <p style={{ fontSize: 16, fontWeight: 800, color: activeBuyersCount > 0 ? '#10b981' : '#9ca3af', margin: '2px 0 0 0' }}>
                                        {activeBuyersCount}
                                    </p>
                                </div>
                                <div style={{ background: '#f9fafb', padding: '8px 10px', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                    <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Zero Spend</span>
                                    <p style={{ fontSize: 16, fontWeight: 800, color: '#6b7280', margin: '2px 0 0 0' }}>
                                        {zeroSpendCount}
                                    </p>
                                </div>
                            </div>
                            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                                <span>Tracked User Base</span>
                                <span style={{ fontWeight: 700, color: '#111827' }}>{totalCustomers} customers</span>
                            </div>
                        </div>

                        {/* Card 3: Lifetime Value (LTV) */}
                        <div style={analyticsCardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#8b5cf6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    💎 Lifetime Value (LTV)
                                </span>
                                <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Top 5 LTV</span>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }} className="custom-scrollbar">
                                {(() => {
                                    const rawLtv = customerInsights.lifetimeValue;
                                    let ltvList = [];
                                    if (Array.isArray(rawLtv)) ltvList = rawLtv;
                                    else if (rawLtv?.items || rawLtv?.customers || rawLtv?.top_customers) {
                                        ltvList = rawLtv.items || rawLtv.customers || rawLtv.top_customers;
                                    } else {
                                        ltvList = customers;
                                    }
                                    const top5Ltv = ltvList
                                        .filter(c => Number(c.total_spend || c.totalSpent || c.revenue || c.ltv || 0) > 0)
                                        .sort((a, b) => Number(b.total_spend || b.totalSpent || b.revenue || b.ltv || 0) - Number(a.total_spend || a.totalSpent || a.revenue || a.ltv || 0))
                                        .slice(0, 5);

                                    return top5Ltv.length === 0 ? (
                                        <div style={{ padding: '28px 12px', textAlign: 'center', color: '#9ca3af', margin: 'auto' }}>
                                            <p style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', margin: 0 }}>No LTV Data Yet</p>
                                            <p style={{ fontSize: 10, margin: '4px 0 0', color: '#9ca3af' }}>Calculated after customer orders are logged.</p>
                                        </div>
                                    ) : (
                                        top5Ltv.map((c, idx) => (
                                            <div key={c.id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, padding: '4px 8px', background: '#f9fafb', borderRadius: 8 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <span style={{ fontSize: 10, fontWeight: 700, color: '#8b5cf6' }}>#{idx + 1}</span>
                                                    <span style={{ fontWeight: 600, color: '#111827', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {c.name || c.customer_name || 'Customer'}
                                                    </span>
                                                </div>
                                                <span title={fmtExact(c.ltv || c.lifetime_value || c.total_spend || c.totalSpent || 0)} style={{ fontWeight: 700, color: '#8b5cf6', whiteSpace: 'nowrap' }}>
                                                    {fmt(c.ltv || c.lifetime_value || c.total_spend || c.totalSpent || 0)}
                                                </span>
                                            </div>
                                        ))
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Card 4: Loyalty Program Summary */}
                        <div style={analyticsCardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    🎁 Loyalty Summary
                                </span>
                                <span style={{ fontSize: 10, fontWeight: 800, color: '#d97706', background: '#fffbeb', padding: '2px 8px', borderRadius: 10 }}>
                                    Rewards Pool
                                </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                                <div style={{ background: '#f9fafb', padding: '8px 10px', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                    <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Enrolled</span>
                                    <p style={{ fontSize: 16, fontWeight: 800, color: '#d97706', margin: '2px 0 0 0' }}>
                                        {customerInsights.loyaltyReport?.enrolled_members ?? customers.filter(c => (c.loyaltyPoints || 0) > 0).length} members
                                    </p>
                                </div>
                                <div style={{ background: '#f9fafb', padding: '8px 10px', borderRadius: 8, border: '1px solid #f3f4f6' }}>
                                    <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Points Balance</span>
                                    <p style={{ fontSize: 16, fontWeight: 800, color: '#d97706', margin: '2px 0 0 0' }}>
                                        {totalPointsPool.toLocaleString('en-IN')} pts
                                    </p>
                                </div>
                            </div>
                            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                                <span>Store Value Liability</span>
                                <span title={fmtExact(totalPointsPool * POINTS_TO_INR_RATE)} style={{ fontWeight: 700, color: '#111827', whiteSpace: 'nowrap' }}>
                                    {fmt(totalPointsPool * POINTS_TO_INR_RATE)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Main Customer Loyalty Table Card (Matching Invoices Toolbar & Card) ── */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                {/* Search & Filter Bar */}
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6', background: '#ffffff' }}>
                    <div className="bgst-toolbar-row" style={{ marginBottom: 10 }}>
                        <div className="bgst-search-box">
                            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                <input
                                    type="text"
                                    placeholder="Search by customer name, email, phone, city or ID…"
                                    value={search}
                                    onChange={e => { setSearch(e.target.value.replace(/^\s+/, '')); setPage(1); }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: `0 ${search ? '36px' : '14px'} 0 38px`,
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => { setSearch(''); setPage(1); }}
                                        style={{
                                            position: 'absolute',
                                            right: 12,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            background: 'none',
                                            border: 'none',
                                            color: '#94a3b8',
                                            cursor: 'pointer',
                                            padding: 0,
                                            fontSize: 14,
                                            fontWeight: 700,
                                            lineHeight: 1
                                        }}
                                        title="Clear search"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="bgst-filter-group">
                            <select
                                className="bgst-filter-select"
                                value={sortBy}
                                onChange={e => { setSortBy(e.target.value); setPage(1); }}
                                style={{ minWidth: 185 }}
                            >
                                <option value="points-desc">Sort: Highest Points</option>
                                <option value="points-asc">Sort: Lowest Points</option>
                                <option value="name-asc">Sort: Name A–Z</option>
                                <option value="name-desc">Sort: Name Z–A</option>
                                <option value="spend-desc">Sort: Highest Spending</option>
                                <option value="newest">Sort: Newest Customers</option>
                            </select>

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={handleClearFilters}
                                    className="bgst-btn-secondary"
                                    style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                    title="Reset all search, sorting and category filters"
                                >
                                    Clear Filters
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Row 2: Filter Dropdowns */}
                    <div className="bgst-filter-group" style={{ paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                        <select
                            className="bgst-filter-select"
                            value={filterStatus}
                            onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                            style={{ height: 36, fontSize: 12.5 }}
                        >
                            <option value="All">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>

                        <select
                            className="bgst-filter-select"
                            value={filterType}
                            onChange={e => { setFilterType(e.target.value); setPage(1); }}
                            style={{ height: 36, fontSize: 12.5 }}
                        >
                            <option value="All">All Segments</option>
                            <option value="New">New</option>
                            <option value="Regular">Regular</option>
                            <option value="VIP">VIP</option>
                        </select>

                        <select
                            className="bgst-filter-select"
                            value={filterTier}
                            onChange={e => { setFilterTier(e.target.value); setPage(1); }}
                            style={{ height: 36, fontSize: 12.5 }}
                        >
                            <option value="All">All Tiers</option>
                            <option value="Silver">🥈 Silver</option>
                            <option value="Gold">🥇 Gold</option>
                            <option value="Platinum">💎 Platinum</option>
                        </select>

                        <select
                            className="bgst-filter-select"
                            value={filterPoints}
                            onChange={e => { setFilterPoints(e.target.value); setPage(1); }}
                            style={{ height: 36, fontSize: 12.5 }}
                        >
                            <option value="All">All Points</option>
                            <option value="with_points">With Points (&gt; 0)</option>
                            <option value="zero_points">Zero Points (0 pts)</option>
                        </select>

                        {availableCities.length > 0 && (
                            <select
                                className="bgst-filter-select"
                                value={filterCity}
                                onChange={e => { setFilterCity(e.target.value); setPage(1); }}
                                style={{ height: 36, fontSize: 12.5 }}
                            >
                                <option value="All">All Cities</option>
                                {availableCities.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        )}
                    </div>

                    {/* Active Filter Chips */}
                    {hasActiveFilters && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 700 }}>Active Filters:</span>
                            {search && (
                                <span style={{ fontSize: 11, background: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Search: "{search}"
                                    <button type="button" onClick={() => setSearch('')} style={{ border: 'none', background: 'transparent', color: '#4f46e5', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterStatus !== 'All' && (
                                <span style={{ fontSize: 11, background: '#ecfdf5', color: '#10b981', border: '1px solid #a7f3d0', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Status: {filterStatus}
                                    <button type="button" onClick={() => setFilterStatus('All')} style={{ border: 'none', background: 'transparent', color: '#10b981', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterType !== 'All' && (
                                <span style={{ fontSize: 11, background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Segment: {filterType}
                                    <button type="button" onClick={() => setFilterType('All')} style={{ border: 'none', background: 'transparent', color: '#d97706', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterTier !== 'All' && (
                                <span style={{ fontSize: 11, background: '#f5f3ff', color: '#7c3aed', border: '1px solid #ddd6fe', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Tier: {filterTier}
                                    <button type="button" onClick={() => setFilterTier('All')} style={{ border: 'none', background: 'transparent', color: '#7c3aed', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterPoints !== 'All' && (
                                <span style={{ fontSize: 11, background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Points: {filterPoints === 'with_points' ? 'With Points' : filterPoints === 'zero_points' ? 'Zero Points' : filterPoints}
                                    <button type="button" onClick={() => setFilterPoints('All')} style={{ border: 'none', background: 'transparent', color: '#d97706', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterCity !== 'All' && (
                                <span style={{ fontSize: 11, background: '#f0f9ff', color: '#0ea5e9', border: '1px solid #bae6fd', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    City: {filterCity}
                                    <button type="button" onClick={() => setFilterCity('All')} style={{ border: 'none', background: 'transparent', color: '#0ea5e9', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Directory Table with Smooth Horizontal Scrolling and Sticky Headers */}
                <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 'calc(100vh - 270px)', minHeight: 400, position: 'relative', scrollBehavior: 'smooth' }} className="custom-scrollbar">
                    <table style={{ width: '100%', minWidth: 1360, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 8px', width: 55, minWidth: 55, textAlign: 'center' }}>Sr. No.</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', minWidth: 250, width: 270 }}>Customer Name</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', minWidth: 175, whiteSpace: 'nowrap' }}>Segment & Tier</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', minWidth: 135, whiteSpace: 'nowrap' }}>Phone</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', minWidth: 170, width: 180 }}>Address</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 12px', width: 80, minWidth: 80, textAlign: 'center', whiteSpace: 'nowrap' }}>Orders</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', width: 120, minWidth: 120, maxWidth: 120, textAlign: 'right', whiteSpace: 'nowrap' }}>Total Spent</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', width: 165, minWidth: 165, maxWidth: 165, textAlign: 'left', whiteSpace: 'nowrap' }}>Loyalty Balance</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', width: 130, minWidth: 130, maxWidth: 130, textAlign: 'right', whiteSpace: 'nowrap' }}>Wallet Balance</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', width: 110, minWidth: 110, textAlign: 'center', whiteSpace: 'nowrap' }}>Status</th>
                                <th style={{ position: 'sticky', top: 0, zIndex: 20, background: '#f9fafb', borderBottom: '1px solid #e5e7eb', boxShadow: '0 1px 0 #e5e7eb', padding: '9px 14px', width: 220, minWidth: 220, textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <>
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                </>
                            ) : paginatedCustomers.length === 0 ? (
                                <tr>
                                    <td colSpan={11} style={{ textAlign: 'center', padding: '40px 20px', color: '#9ca3af' }}>
                                        <p style={{ fontSize: 15, fontWeight: 700, color: '#374151', margin: 0 }}>No Customers Found</p>
                                        <p style={{ fontSize: 12.5, marginTop: 4 }}>Try adjusting your search filter or add a new customer.</p>
                                    </td>
                                </tr>
                            ) : (
                                paginatedCustomers.map((cust, idx) => {
                                    const custId = cust.backendId || cust.id;
                                    const serialNumber = (page - 1) * pageSize + idx + 1;
                                    const points = Number(cust.loyaltyPoints) || 0;
                                    const rupeeVal = points * POINTS_TO_INR_RATE;
                                    const tierInfo = resolveCustomerTier(cust);
                                    const locationText = cust.location || cust.city || '—';

                                    return (
                                        <tr
                                            key={cust.id}
                                            style={{
                                                borderBottom: '1px solid #f3f4f6',
                                                background: '#ffffff',
                                                transition: 'background 0.15s ease'
                                            }}
                                            className="table-row-hover"
                                        >
                                            <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55, borderBottom: '1px solid #f3f4f6' }}>
                                                {serialNumber}
                                            </td>

                                            <td style={{ padding: '9px 14px', borderBottom: '1px solid #f3f4f6' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                    <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                        {cust.name?.[0]?.toUpperCase() || '?'}
                                                    </div>
                                                    <div style={{ minWidth: 0 }}>
                                                        <p
                                                            style={{ fontWeight: 700, color: '#111827', margin: 0, fontSize: 13, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 200 }}
                                                            title={cust.name}
                                                        >
                                                            {cust.name}
                                                        </p>
                                                        <p
                                                            style={{ fontSize: 11.5, color: '#6b7280', margin: '2px 0 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 200 }}
                                                            title={cust.email || 'No email registered'}
                                                        >
                                                            {cust.email || 'No email'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Segment & Tier */}
                                            <td style={{ padding: '9px 14px', borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
                                                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 12, background: typeCfg[cust.type]?.bg || '#eef2ff', color: typeCfg[cust.type]?.color || '#6366f1', textTransform: 'capitalize' }}>
                                                        {cust.type}
                                                    </span>
                                                    <span
                                                        style={{
                                                            fontSize: 11,
                                                            fontWeight: 700,
                                                            padding: '2px 8px',
                                                            borderRadius: 12,
                                                            background: tierInfo.bg,
                                                            color: tierInfo.color,
                                                            border: `1px solid ${tierInfo.border}`,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4
                                                        }}
                                                        title={`Loyalty Tier: ${tierInfo.name}`}
                                                    >
                                                        <span>{tierInfo.icon}</span> {tierInfo.badge}
                                                    </span>
                                                </div>
                                            </td>

                                            <td style={{ padding: '9px 14px', color: '#374151', fontWeight: 500, fontSize: 13, whiteSpace: 'nowrap', borderBottom: '1px solid #f3f4f6' }}>
                                                {cust.phone || '—'}
                                            </td>

                                            <td style={{ padding: '9px 14px', color: '#374151', fontSize: 13, borderBottom: '1px solid #f3f4f6' }}>
                                                <span
                                                    style={{ display: 'inline-block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: locationText !== '—' ? 'help' : 'default' }}
                                                    title={`Full Location: ${locationText}`}
                                                >
                                                    {locationText}
                                                </span>
                                            </td>

                                            <td style={{ padding: '9px 12px', textAlign: 'center', fontWeight: 700, color: '#111827', fontSize: 13, whiteSpace: 'nowrap', borderBottom: '1px solid #f3f4f6' }}>
                                                {cust.orders ?? 0}
                                            </td>

                                            <td
                                                title={fmtExact(cust.totalSpent)}
                                                style={{ padding: '9px 14px', fontWeight: 800, color: '#10b981', fontSize: 13, width: 120, minWidth: 120, maxWidth: 120, borderBottom: '1px solid #f3f4f6', ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                {fmt(cust.totalSpent)}
                                            </td>

                                            {/* Loyalty Points Balance */}
                                            <td style={{ padding: '9px 14px', width: 165, minWidth: 165, maxWidth: 165, borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontSize: 12.5 }}>
                                                    {points === 0 ? (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 7px', borderRadius: 6, background: '#f3f4f6', color: '#9ca3af', fontWeight: 600, fontSize: 11.5 }}>
                                                            <BsCoin size={12} color="#cbd5e1" />
                                                            <span>0 pts</span>
                                                        </div>
                                                    ) : points >= 100 ? (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 7px', borderRadius: 6, background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontWeight: 800, fontSize: 11.5 }}>
                                                            <BsCoin size={13} color="#d97706" />
                                                            <span>{points.toLocaleString('en-IN')} pts</span>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 7px', borderRadius: 6, background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontWeight: 700, fontSize: 11.5 }}>
                                                            <BsCoin size={13} color="#10b981" />
                                                            <span>{points.toLocaleString('en-IN')} pts</span>
                                                        </div>
                                                    )}
                                                    <div
                                                        title={points > 0 ? fmtExact(rupeeVal) : undefined}
                                                        style={{ fontSize: 11, color: points > 0 ? '#059669' : '#9ca3af', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap' }}
                                                    >
                                                        {points > 0 ? `Worth ${fmt(rupeeVal)}` : 'No points yet'}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Wallet Balance Column */}
                                            <td
                                                title={fmtExact(cust.credit || cust.wallet_balance || 0)}
                                                style={{ padding: '9px 14px', fontWeight: 700, color: '#0f172a', fontSize: 13, width: 130, minWidth: 130, maxWidth: 130, borderBottom: '1px solid #f3f4f6', ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                {fmt(cust.credit || cust.wallet_balance || 0)}
                                            </td>

                                            {/* Status Badge */}
                                            <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' }}>
                                                {(() => {
                                                    const isAct = cust.status === 'Active';
                                                    const bg = isAct ? '#ecfdf5' : '#f3f4f6';
                                                    const color = isAct ? '#059669' : '#4b5563';
                                                    const border = isAct ? '#a7f3d0' : '#e5e7eb';
                                                    const dotBg = isAct ? '#10b981' : '#9ca3af';
                                                    const label = isAct ? 'Active' : 'Inactive';

                                                    return (
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 5,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                padding: '2px 8px',
                                                                borderRadius: 12,
                                                                background: bg,
                                                                color: color,
                                                                border: `1px solid ${border}`,
                                                            }}
                                                        >
                                                            <span
                                                                style={{
                                                                    width: 5,
                                                                    height: 5,
                                                                    borderRadius: '50%',
                                                                    background: dotBg,
                                                                }}
                                                            />
                                                            {label}
                                                        </span>
                                                    );
                                                })()}
                                            </td>

                                            {/* Actions Column */}
                                            <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' }}>
                                                <ActionButtonGroup align="center">
                                                    {/* Status Toggle */}
                                                    <span title={cust.status === 'Active' ? 'Deactivate customer account' : 'Activate customer account'}>
                                                        <CustomerStatusToggle
                                                            isActive={cust.status === 'Active'}
                                                            loading={updatingStatusId === custId}
                                                            onToggle={() => handleStatusToggle(custId, cust.status)}
                                                        />
                                                    </span>

                                                    {/* View Profile Details */}
                                                    <ActionButton
                                                        intent="view"
                                                        iconOnly
                                                        title="View customer profile and loyalty details"
                                                        onClick={() => handleViewCustomerProfile(custId)}
                                                        icon={<BsEye size={14} />}
                                                    />

                                                    {/* Edit Customer */}
                                                    <ActionButton
                                                        intent="edit"
                                                        iconOnly
                                                        title="Edit customer information"
                                                        onClick={() => setEditingCustomer(cust)}
                                                        icon={<BsPencilSquare size={13} />}
                                                    />

                                                    {/* Earn Loyalty Points */}
                                                    <ActionButton
                                                        intent="whatsapp"
                                                        iconOnly
                                                        title="Credit / Add loyalty points to customer"
                                                        onClick={() => handleOpenModal('earn', cust)}
                                                        icon={<BsPlusCircle size={14} />}
                                                    />

                                                    {/* Redeem Loyalty Points */}
                                                    <ActionButton
                                                        intent="view"
                                                        iconOnly
                                                        title={points > 0 ? `Redeem ${points.toLocaleString('en-IN')} loyalty points` : 'No loyalty points available to redeem'}
                                                        onClick={() => handleOpenModal('redeem', cust)}
                                                        disabled={points <= 0}
                                                        icon={<BsGift size={13} />}
                                                    />

                                                    {/* Points Transaction Ledger */}
                                                    <ActionButton
                                                        intent="neutral"
                                                        iconOnly
                                                        title="View loyalty points transaction history"
                                                        onClick={() => handleOpenHistory(cust)}
                                                        icon={<BsClockHistory size={13} />}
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
                    page={page}
                    pageSize={pageSize}
                    totalCount={filteredCustomers.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                />
            </div>

            {/* ── EARN / REDEEM MODAL (Exact Matching ec-modal CSS) ── */}
            {modalMode && (
                <div className="ec-modal-overlay" onClick={handleCloseModal}>
                    <div className="ec-modal" style={{ maxWidth: 500 }} onClick={e => e.stopPropagation()}>
                        <div className="ec-modal-header">
                            <div>
                                <h3 style={{ fontWeight: 700, fontSize: 17, color: '#111827' }}>
                                    {modalMode === 'earn' ? 'Earn Loyalty Points' : modalMode === 'redeem' ? 'Redeem Customer Points' : 'Adjust Loyalty Balance'}
                                </h3>
                                <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 3 }}>
                                    {modalMode === 'earn'
                                        ? 'Credit points against shopping invoices or promotional bonuses'
                                        : modalMode === 'redeem'
                                            ? 'Convert points into instant invoice discounts'
                                            : 'Update customer point ledger'}
                                </p>
                            </div>
                            <button type="button" className="ec-modal-close" onClick={handleCloseModal}>✕</button>
                        </div>

                        <form onSubmit={handleFormSubmit} noValidate style={{ marginTop: 14 }}>
                            {/* Customer Select */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    Customer <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    className="ec-input"
                                    value={modalTargetCustomer?.backendId || modalTargetCustomer?.id || ''}
                                    onChange={(e) => {
                                        const cust = customers.find(c => (c.backendId || c.id) === Number(e.target.value));
                                        setModalTargetCustomer(cust);
                                        setFormFieldErrors(prev => ({ ...prev, customer_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(formFieldErrors.customer_id))}
                                >
                                    <option value="">Select Customer…</option>
                                    {customers.map((c) => {
                                        const t = resolveCustomerTier(c);
                                        return (
                                            <option key={c.backendId || c.id} value={c.backendId || c.id}>
                                                {c.name} ({c.phone || c.id}) • {t.name} — Balance: {c.loyaltyPoints || 0} pts
                                            </option>
                                        );
                                    })}
                                </select>
                                <FieldError error={formFieldErrors.customer_id} />
                            </div>

                            {/* Customer Balance & Tier Preview Box */}
                            {modalTargetCustomer && (() => {
                                const t = resolveCustomerTier(modalTargetCustomer);
                                return (
                                    <div style={{ background: '#f9fafb', padding: '10px 14px', borderRadius: 8, border: '1px solid #e5e7eb', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                                <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Balance:</span>
                                                <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 10, background: t.bg, color: t.color, border: `1px solid ${t.border}` }}>
                                                    {t.icon} {t.badge}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 15, fontWeight: 800, color: '#d97706', display: 'flex', alignItems: 'center', gap: 5 }}>
                                                <BsCoin /> {(modalTargetCustomer.loyaltyPoints || 0).toLocaleString('en-IN')} pts
                                            </div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>Rupee Value:</span>
                                            <div title={fmtExact((modalTargetCustomer.loyaltyPoints || 0) * POINTS_TO_INR_RATE)} style={{ fontSize: 15, fontWeight: 800, color: '#10b981', whiteSpace: 'nowrap' }}>
                                                {fmtExact((modalTargetCustomer.loyaltyPoints || 0) * POINTS_TO_INR_RATE)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* Points Input */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    {modalMode === 'earn' ? 'Points to Earn' : modalMode === 'redeem' ? 'Points to Redeem' : 'Points to Add'} <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    className="ec-input"
                                    type="number"
                                    min="1"
                                    max={modalMode === 'redeem' ? (modalTargetCustomer?.loyaltyPoints || 1) : 10000}
                                    placeholder="Enter points (e.g. 50)"
                                    value={formPoints}
                                    onChange={(e) => {
                                        setFormPoints(e.target.value);
                                        setFormFieldErrors(prev => ({ ...prev, points: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(formFieldErrors.points))}
                                />
                                <FieldError error={formFieldErrors.points} />
                                {formPoints && !isNaN(parseInt(formPoints, 10)) && (
                                    <p style={{ fontSize: 11, color: modalMode === 'redeem' ? '#10b981' : '#6366f1', fontWeight: 600, marginTop: 4 }}>
                                        {modalMode === 'redeem'
                                            ? `Redeeming ${formPoints} pts will apply a ${fmtExact(parseInt(formPoints, 10) * POINTS_TO_INR_RATE)} bill discount.`
                                            : `Worth ${fmtExact(parseInt(formPoints, 10) * POINTS_TO_INR_RATE)} in customer rewards value.`}
                                    </p>
                                )}
                            </div>

                            {/* Invoice ID */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    Invoice ID <span style={{ color: '#9ca3af', fontWeight: 400 }}>(Optional)</span>
                                </label>
                                <input
                                    className="ec-input"
                                    type="number"
                                    placeholder="e.g. 1024"
                                    value={formInvoiceId}
                                    onChange={(e) => {
                                        setFormInvoiceId(e.target.value);
                                        setFormFieldErrors(prev => ({ ...prev, invoice_id: '' }));
                                    }}
                                    style={getFieldInputStyle(Boolean(formFieldErrors.invoice_id))}
                                />
                                <FieldError error={formFieldErrors.invoice_id} />
                            </div>

                            {/* Reason for Earn */}
                            {modalMode === 'earn' && (
                                <div style={{ marginBottom: 18 }}>
                                    <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                        Reason / Remark <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        className="ec-input"
                                        type="text"
                                        placeholder="e.g. Purchase bonus reward"
                                        value={formReason}
                                        onChange={(e) => {
                                            setFormReason(e.target.value);
                                            setFormFieldErrors(prev => ({ ...prev, reason: '' }));
                                        }}
                                        style={getFieldInputStyle(Boolean(formFieldErrors.reason))}
                                    />
                                    <FieldError error={formFieldErrors.reason} />
                                </div>
                            )}

                            {/* WhatsApp Notification Option */}
                            {modalTargetCustomer?.phone && (
                                <div
                                    style={{
                                        marginBottom: 16,
                                        padding: '10px 14px',
                                        background: '#f0fdf4',
                                        border: '1px solid #bbf7d0',
                                        borderRadius: 8,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        cursor: 'pointer'
                                    }}
                                    onClick={() => setFormSendWhatsapp(!formSendWhatsapp)}
                                >
                                    <input
                                        type="checkbox"
                                        id="formSendWhatsappCheck"
                                        checked={formSendWhatsapp}
                                        onChange={(e) => setFormSendWhatsapp(e.target.checked)}
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#16a34a' }}
                                    />
                                    <label
                                        htmlFor="formSendWhatsappCheck"
                                        style={{ fontSize: 12, color: '#166534', fontWeight: 600, cursor: 'pointer', margin: 0, userSelect: 'none' }}
                                    >
                                        📲 Send instant WhatsApp points confirmation to {modalTargetCustomer.phone}
                                    </label>
                                </div>
                            )}

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                                <button type="button" className="adm-btn-secondary" onClick={handleCloseModal} disabled={actionLoading}>
                                    Cancel
                                </button>
                                <button type="submit" className="adm-btn-primary" disabled={actionLoading}>
                                    {actionLoading ? 'Processing...' : modalMode === 'earn' ? 'Credit Points' : modalMode === 'redeem' ? 'Confirm Redemption' : 'Save Adjustment'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── CUSTOMER LOYALTY HISTORY MODAL (Matching ec-modal CSS) ── */}
            {historyOpen && (
                <div className="ec-modal-overlay" onClick={() => setHistoryOpen(false)}>
                    <div className="ec-modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
                        <div className="ec-modal-header">
                            <div>
                                <h3 style={{ fontWeight: 700, fontSize: 17, color: '#111827' }}>
                                    Points History: {historyCustomer?.name}
                                </h3>
                                <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 3 }}>
                                    Balance: <strong>{(historyCustomer?.loyaltyPoints || 0).toLocaleString('en-IN')} pts</strong> ({fmt((historyCustomer?.loyaltyPoints || 0) * POINTS_TO_INR_RATE)})
                                </p>
                            </div>
                            <button type="button" className="ec-modal-close" onClick={() => setHistoryOpen(false)}>✕</button>
                        </div>

                        <div style={{ maxHeight: 380, overflowY: 'auto', marginTop: 14 }}>
                            {historyLoading ? (
                                <p style={{ padding: '30px 20px', textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                                    Loading points transaction ledger...
                                </p>
                            ) : historyList.length === 0 ? (
                                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#9ca3af' }}>
                                    <div style={{ fontSize: 28, marginBottom: 6 }}>📜</div>
                                    <p style={{ fontSize: 14, fontWeight: 700, color: '#374151', margin: 0 }}>No Loyalty Transactions</p>
                                    <p style={{ fontSize: 12, marginTop: 4 }}>Earn or redeem transactions for this customer will be logged here.</p>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {historyList.map((item, idx) => {
                                        const isRedeemed = (Number(item.points_redeemed) || 0) > 0;
                                        const pts = item.points_earned || item.points_redeemed || item.points || 0;
                                        const dateStr = item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : 'Recent';

                                        return (
                                            <div
                                                key={item.id || idx}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    padding: '10px 14px',
                                                    borderRadius: 8,
                                                    border: '1px solid #e5e7eb',
                                                    background: '#ffffff'
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                    <div
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 6,
                                                            background: isRedeemed ? '#fee2e2' : '#ecfdf5',
                                                            color: isRedeemed ? '#dc2626' : '#059669',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontSize: 14
                                                        }}
                                                    >
                                                        {isRedeemed ? <BsArrowDownLeft /> : <BsArrowUpRight />}
                                                    </div>
                                                    <div>
                                                        <p style={{ fontWeight: 700, fontSize: 13, color: '#111827', margin: 0 }}>
                                                            {isRedeemed ? 'Points Redeemed' : 'Points Earned'}
                                                            {item.invoice_id && (
                                                                <span style={{ fontSize: 11, color: '#6366f1', marginLeft: 6 }}>
                                                                    (Invoice #{item.invoice_id})
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p style={{ fontSize: 11, color: '#6b7280', margin: '2px 0 0 0' }}>
                                                            {dateStr} {item.expiry_date ? `• Expires: ${item.expiry_date}` : ''}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div style={{ textAlign: 'right' }}>
                                                    <span style={{ fontWeight: 800, fontSize: 14, color: isRedeemed ? '#dc2626' : '#059669' }}>
                                                        {isRedeemed ? `-${pts}` : `+${pts}`} pts
                                                    </span>
                                                    {item.balance_points !== undefined && item.balance_points !== null && (
                                                        <p style={{ fontSize: 11, color: '#9ca3af', margin: '2px 0 0 0' }}>
                                                            Bal: {item.balance_points} pts
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
                            <button type="button" className="adm-btn-secondary" onClick={() => setHistoryOpen(false)}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── EDIT CUSTOMER MODAL (Exact same EditCustomerModal as Customer Directory) ── */}
            {editingCustomer && (
                <EditCustomerModal
                    customer={editingCustomer}
                    onClose={() => setEditingCustomer(null)}
                    onSaved={async (updatedData) => {
                        if (updatedData) {
                            setCustomers(prev => prev.map(c =>
                                (c.backendId === updatedData.backendId || c.id === updatedData.id)
                                    ? { ...c, ...updatedData }
                                    : c
                            ));
                            if (selectedCustomer && (selectedCustomer.backendId === updatedData.backendId || selectedCustomer.id === updatedData.id)) {
                                setSelectedCustomer(prev => prev ? { ...prev, ...updatedData } : prev);
                            }
                            showNotification('Customer updated successfully!', 'success');
                        }
                        await loadLoyaltyDashboard(true);
                    }}
                />
            )}

            {/* ── CUSTOMER PROFILE DETAIL DRAWER (Loyalty & Rewards Focus) ── */}
            {selectedCustomer && (
                <CustomerDetailPanel
                    customer={selectedCustomer}
                    detailExtras={customerInsights}
                    onClose={() => setSelectedCustomer(null)}
                    onStatusChange={handleStatusToggle}
                    onRefresh={handleViewCustomerProfile}
                    onCustomerUpdated={loadLoyaltyDashboard}
                    showFeedback={true}
                    allowedTabs={['Overview', 'Loyalty', 'Wallet', 'Orders', 'Actions']}
                    hideLoyalty={false}
                    hideWallet={false}
                />
            )}
        </BillingPageShell>
    );
};

export default CustomerLoyaltyPage;
