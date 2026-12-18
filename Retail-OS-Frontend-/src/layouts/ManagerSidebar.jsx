import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    BsBarChartFill,
    BsBoxes,
    BsCashStack,
    BsCheck2Square,
    BsClockHistory,
    BsGrid1X2Fill,
    BsPeopleFill,
    BsPersonCheckFill,
    BsReceiptCutoff,
    BsShop,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/userHelpers';

export const MANAGER_NAV_ITEMS = [
    {
        id: 'dashboard',
        label: 'Command Center',
        path: '/manager/dashboard',
        icon: <BsGrid1X2Fill size={16} />,
        permissions: ['dashboard:read', 'dashboard:view'],
    },
    {
        id: 'shifts',
        label: 'Live POS Shifts',
        path: '/manager/shifts',
        icon: <BsClockHistory size={16} />,
        permissions: ['pos:shift_manage'],
    },
    {
        id: 'approvals',
        label: 'Approvals Queue',
        path: '/manager/approvals',
        icon: <BsCheck2Square size={16} />,
        permissions: ['billing:refund', 'inventory:update'],
        hasBadge: true,
    },
    {
        id: 'inventory',
        label: 'Inventory & GRN',
        path: '/manager/inventory',
        icon: <BsBoxes size={16} />,
        permissions: ['inventory:read', 'grn:read'],
    },
    {
        id: 'sales',
        label: 'Sales & Invoices',
        path: '/manager/sales',
        icon: <BsReceiptCutoff size={16} />,
        permissions: ['sales:read', 'orders:read', 'invoices:read'],
    },
    {
        id: 'staff',
        label: 'Branch Staff',
        path: '/manager/staff',
        icon: <BsPeopleFill size={16} />,
        permissions: ['users:read'],
    },
    {
        id: 'finance',
        label: 'Expenses & Targets',
        path: '/manager/finance',
        icon: <BsCashStack size={16} />,
        permissions: ['store_expenses:read', 'stores:read', 'store_targets:read'],
    },
    {
        id: 'customers',
        label: 'Customers & Reviews',
        path: '/manager/customers',
        icon: <BsPersonCheckFill size={16} />,
        permissions: ['customers:read', 'reviews:read'],
    },
    {
        id: 'reports',
        label: 'Reports & Audit',
        path: '/manager/reports',
        icon: <BsBarChartFill size={16} />,
        permissions: ['reports:read', 'analytics:read'],
    },
];

const ManagerSidebar = ({
    collapsed = false,
    isMobile = false,
    mobileOpen = false,
    onCloseMobile,
    pendingApprovalsCount = 0,
}) => {
    const { user, hasAnyPermission } = useAuth();
    const isEffectiveCollapsed = collapsed && !isMobile;
    const displayName = user?.full_name || user?.name || 'Store Manager';

    const visibleItems = MANAGER_NAV_ITEMS.filter((item) => hasAnyPermission(item.permissions));

    return (
        <aside
            className={`sidebar mgr-sidebar${isEffectiveCollapsed ? ' sidebar--collapsed collapsed' : ''}${isMobile ? ' sidebar--mobile' : ''}${isMobile && mobileOpen ? ' sidebar--mobile-open mobile-open' : ''}`}
            style={{
                width: isEffectiveCollapsed ? 'var(--sidebar-w-collapsed, 68px)' : 'var(--sidebar-w, 242px)',
            }}
            aria-label="Store Manager Navigation"
        >
            <div className="sidebar-logo" style={{ justifyContent: isEffectiveCollapsed ? 'center' : 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div
                        className="sidebar-logo-icon"
                        style={{
                            width: 32,
                            height: 32,
                            borderRadius: 9,
                            background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff',
                            flexShrink: 0,
                            boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
                        }}
                    >
                        <BsShop size={16} />
                    </div>
                    {!isEffectiveCollapsed && (
                        <div className="sidebar-brand-wrap">
                            <span className="sidebar-brand">RetailOS</span>
                            <span className="sidebar-pro-pill">MANAGER</span>
                        </div>
                    )}
                </div>

                {isMobile && (
                    <button
                        type="button"
                        onClick={onCloseMobile}
                        aria-label="Close navigation drawer"
                        style={{
                            background: 'none',
                            border: 'none',
                            color: '#64748b',
                            cursor: 'pointer',
                            padding: 4,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <BsX size={20} />
                    </button>
                )}
            </div>

            {!isEffectiveCollapsed && (
                <div className="mgr-sidebar-section-label">BRANCH OPERATIONS</div>
            )}

            <nav className="sidebar-nav custom-scrollbar">
                {visibleItems.map((item) => (
                    <NavLink
                        key={item.id}
                        to={item.path}
                        onClick={() => isMobile && onCloseMobile && onCloseMobile()}
                        className={({ isActive }) => `sidebar-item${isActive ? ' sidebar-item--active' : ''}`}
                        title={isEffectiveCollapsed ? item.label : undefined}
                    >
                        <span className="sidebar-item-icon">{item.icon}</span>
                        {!isEffectiveCollapsed && (
                            <span className="sidebar-item-label">{item.label}</span>
                        )}
                        {item.hasBadge && pendingApprovalsCount > 0 && !isEffectiveCollapsed && (
                            <span className="sidebar-item-badge sidebar-item-badge--beta">
                                {pendingApprovalsCount}
                            </span>
                        )}
                    </NavLink>
                ))}
            </nav>

            <div className="sidebar-footer">
                <div
                    className="sidebar-footer-admin"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        minWidth: 0,
                        width: '100%',
                        justifyContent: isEffectiveCollapsed ? 'center' : 'flex-start',
                    }}
                    title={`${displayName} · Store Manager`}
                >
                    <div
                        className="sidebar-footer-avatar"
                        style={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11.5,
                            fontWeight: 700,
                            flexShrink: 0,
                        }}
                    >
                        {getInitials(displayName)}
                    </div>
                    {!isEffectiveCollapsed && (
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                                style={{
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: '#0f172a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}
                            >
                                {displayName}
                            </div>
                            <div
                                style={{
                                    fontSize: 10.5,
                                    fontWeight: 600,
                                    color: '#059669',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    marginTop: 1,
                                }}
                            >
                                <span
                                    style={{
                                        width: 6,
                                        height: 6,
                                        borderRadius: '50%',
                                        background: '#10b981',
                                        display: 'inline-block',
                                        flexShrink: 0,
                                    }}
                                />
                                <span>manager · branch-locked</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
};

export default ManagerSidebar;
