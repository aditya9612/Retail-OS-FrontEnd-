import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    BsArrowRepeat,
    BsBell,
    BsBoxArrowRight,
    BsBoxes,
    BsCalendarCheck,
    BsCheck2Square,
    BsExclamationTriangle,
    BsPerson,
    BsReceiptCutoff,
    BsShop,
} from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useNotifications } from '../context/NotificationContext';
import { getManagerOverview, getStoreEodReports } from '../services/managerService';
import { resolveUserInfo } from '../utils/userHelpers';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import ManagerSidebar from './ManagerSidebar';
import { AppHeader, AppShell } from '../components/ui';
import '../components/Common/PageComponents.css';
import './ManagerLayout.css';

const ManagerLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, storeId, clearAuthSession, hasAnyPermission } = useAuth();
    const { selectedStore, clearSelectedStore } = useStore();

    const [collapsed, setCollapsed] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth < 1024 : false
    );
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 768 : false
    );
    const [mobileOpen, setMobileOpen] = useState(false);
    const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
    const [backendAlerts, setBackendAlerts] = useState([]);
    const [alertsLoading, setAlertsLoading] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [notifTab, setNotifTab] = useState('all'); // 'all' | 'pending_task' | 'stock' | 'eod'
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);

    const notifDropdownRef = useRef(null);
    const notifBellRef = useRef(null);
    const { notifications: systemNotifications } = useNotifications();

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mobileMql = window.matchMedia('(max-width: 767px)');
        const tabletMql = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
        const update = () => {
            setIsMobile(mobileMql.matches);
            if (!mobileMql.matches) setMobileOpen(false);
            if (tabletMql.matches) {
                setCollapsed(true);
            } else if (!mobileMql.matches) {
                setCollapsed(false);
            }
        };
        update();
        if (mobileMql.addEventListener) {
            mobileMql.addEventListener('change', update);
            tabletMql.addEventListener('change', update);
            return () => {
                mobileMql.removeEventListener('change', update);
                tabletMql.removeEventListener('change', update);
            };
        }
        mobileMql.addListener(update);
        tabletMql.addListener(update);
        return () => {
            mobileMql.removeListener(update);
            tabletMql.removeListener(update);
        };
    }, []);

    useEffect(() => {
        setMobileOpen(false);
        setShowProfileMenu(false);
        setNotifOpen(false);
    }, [location.pathname, location.search]);

    useEffect(() => {
        if (!notifOpen) return undefined;
        const handleOutside = (e) => {
            if (
                notifDropdownRef.current &&
                !notifDropdownRef.current.contains(e.target) &&
                notifBellRef.current &&
                !notifBellRef.current.contains(e.target)
            ) {
                setNotifOpen(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setNotifOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [notifOpen]);

    const refreshApprovalBadge = useCallback(async () => {
        if (!storeId) return;
        const canOverview = hasAnyPermission(['dashboard:read', 'dashboard:view']);
        const canEod = hasAnyPermission(['store_expenses:read', 'stores:read', 'store_targets:read']);
        if (!canOverview && !canEod) {
            setPendingApprovalsCount(0);
            setBackendAlerts([]);
            return;
        }

        setAlertsLoading(true);
        try {
            const [overview, eodRes] = await Promise.all([
                canOverview
                    ? getManagerOverview({
                          period: 'this_month',
                          overview_period: 'this_year',
                          top_products_limit: 5,
                      }).catch(() => null)
                    : Promise.resolve(null),
                canEod
                    ? getStoreEodReports(storeId, { page: 1, page_size: 1 }).catch(() => null)
                    : Promise.resolve(null),
            ]);

            const nextAlerts = [];
            if (overview && typeof overview === 'object') {
                const ms = overview.manager_summary || {};
                const pa = overview.pending_alerts || {};
                const pendingRefunds = Number(ms.pending_refunds_count || 0);
                const pendingReturns = Number(ms.pending_returns_count ?? pa.pending_returns ?? 0);
                const pendingTransfers = Number(ms.pending_transfers_count || 0);
                const lowStock = Number(ms.low_stock_count ?? overview.low_stock_products ?? 0);
                const outOfStock = Number(overview.out_of_stock_products || 0);
                const expiringSoon = Number(ms.expiring_soon_count ?? overview.near_expiry_products ?? 0);
                const unpaidOrders = Number(pa.unpaid_orders || 0);
                const pendingPOs = Number(pa.pending_purchase_orders || 0);

                const totalPending = pendingRefunds + pendingReturns + pendingTransfers;
                setPendingApprovalsCount(totalPending);

                if (pendingRefunds > 0 && hasAnyPermission(['billing:refund'])) {
                    nextAlerts.push({
                        id: `mgr-alert-refunds-${pendingRefunds}`,
                        category: 'pending_task',
                        tone: 'indigo',
                        title: 'Pending Refund Approvals',
                        message: `${pendingRefunds} refund request${pendingRefunds === 1 ? '' : 's'} waiting for authorization.`,
                        link: '/manager/approvals?tab=refunds',
                    });
                }
                if (pendingReturns > 0 && hasAnyPermission(['billing:refund'])) {
                    nextAlerts.push({
                        id: `mgr-alert-returns-${pendingReturns}`,
                        category: 'pending_task',
                        tone: 'indigo',
                        title: 'Pending Order Returns',
                        message: `${pendingReturns} customer return${pendingReturns === 1 ? '' : 's'} require branch review.`,
                        link: '/manager/approvals?tab=returns',
                    });
                }
                if (pendingTransfers > 0 && hasAnyPermission(['inventory:update'])) {
                    nextAlerts.push({
                        id: `mgr-alert-transfers-${pendingTransfers}`,
                        category: 'pending_task',
                        tone: 'info',
                        title: 'Pending Store Transfers',
                        message: `${pendingTransfers} inter-store stock transfer${pendingTransfers === 1 ? '' : 's'} awaiting action.`,
                        link: '/manager/approvals?tab=transfers',
                    });
                }
                if (lowStock > 0 && hasAnyPermission(['inventory:read'])) {
                    nextAlerts.push({
                        id: `mgr-alert-lowstock-${lowStock}`,
                        category: 'stock',
                        tone: 'warning',
                        title: 'Low Stock Alert',
                        message: `${lowStock} branch SKU${lowStock === 1 ? ' is' : 's are'} below reorder threshold.`,
                        link: '/manager/inventory?tab=low',
                    });
                }
                if (outOfStock > 0 && hasAnyPermission(['inventory:read'])) {
                    nextAlerts.push({
                        id: `mgr-alert-oos-${outOfStock}`,
                        category: 'stock',
                        tone: 'danger',
                        title: 'Out of Stock Products',
                        message: `${outOfStock} product${outOfStock === 1 ? ' has' : 's have'} zero stock at this branch.`,
                        link: '/manager/inventory?tab=stock',
                    });
                }
                if (expiringSoon > 0 && hasAnyPermission(['inventory:read', 'batches:read'])) {
                    nextAlerts.push({
                        id: `mgr-alert-expiry-${expiringSoon}`,
                        category: 'stock',
                        tone: 'warning',
                        title: 'Near-Expiry Batches',
                        message: `${expiringSoon} batch${expiringSoon === 1 ? '' : 'es'} approaching expiry date.`,
                        link: '/manager/inventory?tab=expiry',
                    });
                }
                if (unpaidOrders > 0 && hasAnyPermission(['orders:read', 'sales:read'])) {
                    nextAlerts.push({
                        id: `mgr-alert-unpaid-${unpaidOrders}`,
                        category: 'pending_task',
                        tone: 'warning',
                        title: 'Unpaid Branch Orders',
                        message: `${unpaidOrders} order${unpaidOrders === 1 ? '' : 's'} pending payment settlement.`,
                        link: '/manager/sales?tab=orders',
                    });
                }
                if (pendingPOs > 0 && hasAnyPermission(['grn:read', 'inventory:read'])) {
                    nextAlerts.push({
                        id: `mgr-alert-po-${pendingPOs}`,
                        category: 'pending_task',
                        tone: 'info',
                        title: 'Pending Purchase Orders',
                        message: `${pendingPOs} purchase order${pendingPOs === 1 ? '' : 's'} awaiting inward GRN.`,
                        link: '/manager/inventory?tab=grn',
                    });
                }
            }

            if (eodRes) {
                const eodItems = Array.isArray(eodRes)
                    ? eodRes
                    : (eodRes?.items || eodRes?.reports || eodRes?.data || []);
                const todayIso = new Date().toISOString().slice(0, 10);
                const latestBusinessDate = eodItems[0]?.business_date
                    ? String(eodItems[0].business_date).slice(0, 10)
                    : '';
                if (latestBusinessDate !== todayIso) {
                    nextAlerts.push({
                        id: `mgr-alert-eod-${todayIso}`,
                        category: 'eod',
                        tone: 'warning',
                        title: 'Daily EOD Close Pending',
                        message: `End-of-Day cash close for ${todayIso} has not been submitted yet.`,
                        link: '/manager/finance?tab=eod',
                    });
                }
            }

            setBackendAlerts(nextAlerts);
        } catch {
            // Non-blocking notification refresh
        } finally {
            setAlertsLoading(false);
        }
    }, [storeId, hasAnyPermission]);

    useEffect(() => {
        refreshApprovalBadge();
    }, [refreshApprovalBadge, location.pathname]);

    const combinedNotifications = useMemo(() => {
        const apiItems = backendAlerts.map((item) => ({
            ...item,
            source: 'backend',
        }));
        const sysItems = (Array.isArray(systemNotifications) ? systemNotifications : [])
            .filter((n) => !String(n.id || '').startsWith('low-stock-alert'))
            .map((n) => ({
                id: n.id,
                category: 'system',
                tone: n.type === 'error' ? 'danger' : n.type === 'warning' ? 'warning' : 'info',
                title: n.title || 'System Notification',
                message: n.message || '',
                link: n.link && String(n.link).startsWith('/manager') ? n.link : null,
                source: 'system',
            }));
        return [...apiItems, ...sysItems];
    }, [backendAlerts, systemNotifications]);

    const activeAlertCount = combinedNotifications.length;

    const visibleNotifications = useMemo(() => {
        if (notifTab === 'all') return combinedNotifications;
        return combinedNotifications.filter((n) => n.category === notifTab);
    }, [combinedNotifications, notifTab]);

    const handleNotificationClick = (item) => {
        setNotifOpen(false);
        if (item.link) {
            navigate(item.link);
        }
    };

    const handleLogoutConfirm = async () => {
        setLogoutLoading(true);
        try {
            await clearAuthSession();
        } finally {
            clearSelectedStore();
            setLogoutLoading(false);
            setShowLogoutModal(false);
            navigate('/login', { replace: true });
        }
    };

    const storeDisplay = selectedStore?.name || 'Assigned Store';
    const {
        name: displayName,
        email: displayEmail,
        role: roleLabel,
        initials: userInitials,
    } = resolveUserInfo(user);

    const handleHeaderToggle = () => {
        if (isMobile) {
            setMobileOpen((prev) => !prev);
        } else {
            setCollapsed((prev) => !prev);
        }
    };

    return (
        <AppShell
            isMobile={isMobile}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
            shellClassName="mgr-shell"
            mainColClassName="mgr-main-col"
            mainClassName="mgr-main-content"
            sidebar={
                <ManagerSidebar
                    collapsed={collapsed}
                    onToggle={handleHeaderToggle}
                    isMobile={isMobile}
                    mobileOpen={mobileOpen}
                    onCloseMobile={() => setMobileOpen(false)}
                    pendingApprovalsCount={pendingApprovalsCount}
                />
            }
            header={
                <AppHeader
                    onToggleSidebar={handleHeaderToggle}
                    toggleAriaLabel={isMobile ? 'Open manager sidebar' : 'Toggle sidebar width'}
                    toggleTitle={isMobile ? 'Open navigation menu' : 'Toggle sidebar'}
                    centerContent={
                        <div
                            data-testid="manager-locked-store-badge"
                            className="mgr-store-lock-pill"
                            title={storeDisplay}
                        >
                            <BsShop size={13} color="#4f46e5" style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {storeDisplay}
                            </span>
                        </div>
                    }
                    rightContent={
                        <>
                            <div style={{ position: 'relative' }}>
                                <button
                                    ref={notifBellRef}
                                    type="button"
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        setNotifOpen((prev) => !prev);
                                    }}
                                    className="mgr-header-bell-btn"
                                    title="Branch Notifications & Alerts"
                                    aria-label="Open branch notifications"
                                    aria-expanded={notifOpen}
                                >
                                    <BsBell size={16} />
                                    {activeAlertCount > 0 && (
                                        <span className="mgr-header-bell-badge">
                                            {activeAlertCount > 99 ? '99+' : activeAlertCount}
                                        </span>
                                    )}
                                </button>

                                {notifOpen && (
                                    <div ref={notifDropdownRef} className="mgr-notif-dropdown" role="dialog" aria-label="Manager Notifications">
                                        <div className="mgr-notif-header">
                                            <div>
                                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                                                    Branch Alerts &amp; Notifications
                                                </div>
                                                <div style={{ fontSize: 11, color: '#64748b' }}>
                                                    Live alerts resolved from assigned store APIs
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <button
                                                    type="button"
                                                    onClick={refreshApprovalBadge}
                                                    disabled={alertsLoading}
                                                    title="Refresh alerts"
                                                    style={{
                                                        border: '1px solid #e2e8f0',
                                                        background: '#ffffff',
                                                        borderRadius: 7,
                                                        width: 28,
                                                        height: 28,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: 'pointer',
                                                        color: '#475569',
                                                    }}
                                                >
                                                    <BsArrowRepeat size={13} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="mgr-notif-tabs">
                                            {[
                                                { id: 'all', label: `All (${combinedNotifications.length})` },
                                                {
                                                    id: 'pending_task',
                                                    label: `Tasks (${combinedNotifications.filter((n) => n.category === 'pending_task').length})`,
                                                },
                                                {
                                                    id: 'stock',
                                                    label: `Stock (${combinedNotifications.filter((n) => n.category === 'stock').length})`,
                                                },
                                                {
                                                    id: 'eod',
                                                    label: `EOD (${combinedNotifications.filter((n) => n.category === 'eod').length})`,
                                                },
                                            ].map((tab) => (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    className={`mgr-notif-tab${notifTab === tab.id ? ' is-active' : ''}`}
                                                    onClick={() => setNotifTab(tab.id)}
                                                >
                                                    {tab.label}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="mgr-notif-list custom-scrollbar">
                                            {visibleNotifications.length === 0 ? (
                                                <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748b', fontSize: 12.5 }}>
                                                    {alertsLoading
                                                        ? 'Checking live branch alerts…'
                                                        : 'No active branch alerts for this category.'}
                                                </div>
                                            ) : (
                                                visibleNotifications.map((item) => {
                                                    const iconEl =
                                                        item.category === 'stock' ? (
                                                            <BsBoxes size={14} />
                                                        ) : item.category === 'eod' ? (
                                                            <BsCalendarCheck size={14} />
                                                        ) : item.category === 'pending_task' ? (
                                                            <BsCheck2Square size={14} />
                                                        ) : item.tone === 'danger' ? (
                                                            <BsExclamationTriangle size={14} />
                                                        ) : (
                                                            <BsReceiptCutoff size={14} />
                                                        );
                                                    return (
                                                        <button
                                                            key={item.id}
                                                            type="button"
                                                            onClick={() => handleNotificationClick(item)}
                                                            className="mgr-notif-item is-unread"
                                                        >
                                                            <span className={`mgr-notif-icon mgr-notif-icon--${item.tone || 'info'}`}>
                                                                {iconEl}
                                                            </span>
                                                            <span style={{ flex: 1, minWidth: 0 }}>
                                                                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                                                    <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{item.title}</strong>
                                                                </span>
                                                                <span style={{ display: 'block', fontSize: 11.5, color: '#475569', marginTop: 2, lineHeight: 1.4 }}>
                                                                    {item.message}
                                                                </span>
                                                            </span>
                                                        </button>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div style={{ position: 'relative' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowProfileMenu((prev) => !prev)}
                                    title={`${displayName} · ${roleLabel || 'Store Manager'}`}
                                    aria-label="Open profile menu"
                                    aria-expanded={showProfileMenu}
                                    style={{
                                        position: 'relative',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 40,
                                        height: 40,
                                        borderRadius: '50%',
                                        background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                                        color: '#ffffff',
                                        fontWeight: 800,
                                        fontSize: 14,
                                        border: '2px solid #ffffff',
                                        boxShadow: '0 2px 8px rgba(99, 102, 241, 0.25)',
                                        cursor: 'pointer',
                                        outline: 'none',
                                    }}
                                >
                                    {userInitials}
                                    <span
                                        style={{
                                            position: 'absolute',
                                            bottom: 0,
                                            right: 0,
                                            width: 10,
                                            height: 10,
                                            borderRadius: '50%',
                                            background: '#10b981',
                                            border: '2px solid #ffffff',
                                        }}
                                    />
                                </button>

                                {showProfileMenu && (
                                    <>
                                        <div
                                            style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99 }}
                                            onClick={() => setShowProfileMenu(false)}
                                        />
                                        <div
                                            style={{
                                                position: 'absolute',
                                                right: 0,
                                                top: 'calc(100% + 10px)',
                                                width: 'min(270px, calc(100vw - 20px))',
                                                background: '#ffffff',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: 14,
                                                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                                                overflow: 'hidden',
                                                zIndex: 100,
                                                animation: 'fadeIn 0.15s ease-out',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    background: '#eef2ff',
                                                    padding: '14px 16px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 12,
                                                    borderBottom: '1px solid #c7d2fe',
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        width: 46,
                                                        height: 46,
                                                        borderRadius: '50%',
                                                        background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                                                        color: '#ffffff',
                                                        fontWeight: 800,
                                                        fontSize: 16,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        flexShrink: 0,
                                                        boxShadow: '0 4px 10px rgba(99, 102, 241, 0.3)',
                                                    }}
                                                >
                                                    {userInitials}
                                                </div>
                                                <div style={{ flex: 1, overflow: 'hidden' }}>
                                                    <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {displayName}
                                                    </p>
                                                    <p style={{ fontSize: 11, color: '#6b7280', margin: '2px 0 5px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {displayEmail}
                                                    </p>
                                                    <span
                                                        style={{
                                                            display: 'inline-block',
                                                            background: '#6366f1',
                                                            color: '#ffffff',
                                                            fontSize: 10,
                                                            fontWeight: 700,
                                                            padding: '2px 9px',
                                                            borderRadius: 12,
                                                            textTransform: 'capitalize',
                                                        }}
                                                    >
                                                        {roleLabel || 'Store Manager'}
                                                    </span>
                                                </div>
                                            </div>

                                            <div style={{ padding: '6px 8px' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setShowProfileMenu(false);
                                                        navigate('/manager/profile');
                                                    }}
                                                    style={{
                                                        width: '100%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 10,
                                                        padding: '9px 12px',
                                                        border: 'none',
                                                        borderRadius: 8,
                                                        background: 'transparent',
                                                        color: '#374151',
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        textAlign: 'left',
                                                        transition: 'background 0.15s ease',
                                                    }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f3f4f6'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <span
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 8,
                                                            background: '#eef2ff',
                                                            color: '#6366f1',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}
                                                    >
                                                        <BsPerson size={16} />
                                                    </span>
                                                    <span>Manager Profile</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setShowProfileMenu(false);
                                                        setShowLogoutModal(true);
                                                    }}
                                                    style={{
                                                        width: '100%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 10,
                                                        padding: '9px 12px',
                                                        border: 'none',
                                                        borderRadius: 8,
                                                        background: 'transparent',
                                                        color: '#ef4444',
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        textAlign: 'left',
                                                        marginTop: 2,
                                                        transition: 'background 0.15s ease',
                                                    }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <span
                                                        style={{
                                                            width: 30,
                                                            height: 30,
                                                            borderRadius: 8,
                                                            background: '#fef2f2',
                                                            color: '#ef4444',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}
                                                    >
                                                        <BsBoxArrowRight size={16} />
                                                    </span>
                                                    <span>Logout Account</span>
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        </>
                    }
                />
            }
            modals={
                <LogoutConfirmModal
                    isOpen={showLogoutModal}
                    onClose={() => setShowLogoutModal(false)}
                    onConfirm={handleLogoutConfirm}
                    loading={logoutLoading}
                />
            }
        >
            <Outlet context={{ refreshApprovalBadge }} />
        </AppShell>
    );
};

export default ManagerLayout;
