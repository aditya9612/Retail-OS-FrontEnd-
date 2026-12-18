import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BsBell, BsBoxArrowRight, BsList, BsShieldCheck, BsShop } from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { getManagerOverview } from '../services/managerService';
import { getInitials } from '../utils/userHelpers';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import ManagerSidebar from './ManagerSidebar';
import '../components/Common/PageComponents.css';
import '../components/BillingGst/billingGst.css';
import './ManagerLayout.css';

const ManagerLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, storeId, clearAuthSession, hasAnyPermission } = useAuth();
    const { selectedStore } = useStore();

    const [collapsed, setCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth <= 1024 : false
    );
    const [mobileOpen, setMobileOpen] = useState(false);
    const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mql = window.matchMedia('(max-width: 1024px)');
        const update = () => {
            setIsMobile(mql.matches);
            if (!mql.matches) setMobileOpen(false);
        };
        update();
        mql.addEventListener('change', update);
        return () => mql.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        setMobileOpen(false);
    }, [location.pathname]);

    const refreshApprovalBadge = useCallback(async () => {
        if (!storeId || !hasAnyPermission(['dashboard:read', 'dashboard:view'])) return;
        try {
            const overview = await getManagerOverview({
                period: 'this_month',
                overview_period: 'this_year',
                top_products_limit: 5,
            });
            const ms = overview?.manager_summary || {};
            const totalPending =
                Number(ms.pending_refunds_count || 0) +
                Number(ms.pending_returns_count || 0) +
                Number(ms.pending_transfers_count || 0);
            setPendingApprovalsCount(totalPending);
        } catch {
            // Non-blocking badge refresh
        }
    }, [storeId, hasAnyPermission]);

    useEffect(() => {
        refreshApprovalBadge();
    }, [refreshApprovalBadge, location.pathname]);

    const handleLogoutConfirm = async () => {
        setLogoutLoading(true);
        try {
            await clearAuthSession();
            navigate('/login', { replace: true });
        } finally {
            setLogoutLoading(false);
            setShowLogoutModal(false);
        }
    };

    const storeDisplay = selectedStore?.name
        ? `${selectedStore.name} (#${storeId})`
        : `Store #${storeId || '—'}`;
    const displayName = user?.full_name || user?.name || 'Store Manager';

    const handleHeaderToggle = () => {
        if (isMobile) {
            setMobileOpen((prev) => !prev);
        } else {
            setCollapsed((prev) => !prev);
        }
    };

    return (
        <div className="app-shell mgr-shell">
            {isMobile && mobileOpen && (
                <div className="mgr-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            )}

            <ManagerSidebar
                collapsed={collapsed}
                isMobile={isMobile}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
                pendingApprovalsCount={pendingApprovalsCount}
            />

            <div className="dashboard-main-col mgr-main-col">
                <header
                    className="pos-header"
                    style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto 1fr',
                        alignItems: 'center',
                        gap: 12,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <button
                            type="button"
                            onClick={handleHeaderToggle}
                            aria-label={isMobile ? 'Open manager sidebar' : 'Toggle sidebar width'}
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: 8,
                                border: '1px solid #e2e8f0',
                                background: '#ffffff',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0,
                            }}
                        >
                            <BsList size={18} />
                        </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}>
                        <div
                            data-testid="manager-locked-store-badge"
                            className="mgr-store-lock-pill"
                            title="Store context is locked to your assigned branch"
                        >
                            <BsShop size={13} color="#4f46e5" style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {storeDisplay}
                            </span>
                            <span className="mgr-store-lock-tag">
                                <BsShieldCheck size={11} /> Locked
                            </span>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
                        <button
                            type="button"
                            onClick={() => navigate('/manager/approvals')}
                            className="mgr-header-bell-btn"
                            title="View pending branch approvals"
                            aria-label="View pending branch approvals"
                        >
                            <BsBell size={16} />
                            {pendingApprovalsCount > 0 && (
                                <span className="mgr-header-bell-badge">
                                    {pendingApprovalsCount > 99 ? '99+' : pendingApprovalsCount}
                                </span>
                            )}
                        </button>

                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '4px 6px',
                            }}
                            title={`${displayName} · Store Manager`}
                        >
                            <div
                                style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                    color: '#ffffff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    flexShrink: 0,
                                }}
                            >
                                {getInitials(displayName)}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowLogoutModal(true)}
                            className="adm-btn-secondary"
                            style={{
                                padding: '6px 11px',
                                height: 34,
                                color: '#dc2626',
                                borderColor: '#fecaca',
                                background: '#ffffff',
                            }}
                            title="Sign out"
                        >
                            <BsBoxArrowRight size={14} />
                            {!isMobile && <span>Exit</span>}
                        </button>
                    </div>
                </header>

                <main className="mgr-main-content custom-scrollbar">
                    <div className="page-container mgr-page-container">
                        <Outlet context={{ refreshApprovalBadge }} />
                    </div>
                </main>
            </div>

            <LogoutConfirmModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
                onConfirm={handleLogoutConfirm}
                isLoading={logoutLoading}
            />
        </div>
    );
};

export default ManagerLayout;
