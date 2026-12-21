import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BsBell, BsBoxArrowRight, BsPerson, BsShop } from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { getManagerOverview } from '../services/managerService';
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
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);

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
