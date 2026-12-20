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
import { AppSidebar } from '../components/ui';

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
        <AppSidebar
            collapsed={collapsed}
            isMobile={isMobile}
            mobileOpen={mobileOpen}
            onCloseMobile={onCloseMobile}
            brandTitle="RetailOS"
            roleBadge={null}
            sectionLabel="BRANCH OPERATIONS"
            footerTo="/manager/profile"
            userName={displayName}
            userInitials={getInitials(displayName)}
            userSubtitle="Store Manager"
            userTitle={`${displayName} · Store Manager`}
            className="mgr-sidebar"
            ariaLabel="Store Manager Navigation"
        >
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
        </AppSidebar>
    );
};

export default ManagerSidebar;
