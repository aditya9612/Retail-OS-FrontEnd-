import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
    BsArrowLeftRight,
    BsArrowRepeat,
    BsArrowReturnLeft,
    BsBagCheck,
    BsBarChartFill,
    BsBoxes,
    BsBullseye,
    BsCalendarCheck,
    BsCalendarWeek,
    BsCartDash,
    BsCashStack,
    BsChatQuote,
    BsCheck2Square,
    BsChevronDown,
    BsClipboardCheck,
    BsClockHistory,
    BsExclamationTriangle,
    BsFileEarmarkPdf,
    BsGrid1X2Fill,
    BsPeopleFill,
    BsPersonBadge,
    BsPersonCheckFill,
    BsReceiptCutoff,
    BsSearch,
    BsShieldCheck,
    BsSlashCircle,
    BsTicketPerforated,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/userHelpers';
import { AppSidebar } from '../components/ui';

/**
 * 9 Core Manager Modules (canonical route + permission metadata for Profile & default redirect).
 */
export const MANAGER_NAV_ITEMS = [
    {
        id: 'dashboard',
        label: 'Manager Dashboard',
        path: '/manager/dashboard',
        icon: <BsGrid1X2Fill />,
        permissions: ['dashboard:read', 'dashboard:view'],
    },
    {
        id: 'shifts',
        label: 'POS Shifts',
        path: '/manager/shifts',
        icon: <BsClockHistory />,
        permissions: ['pos:shift_manage'],
    },
    {
        id: 'approvals',
        label: 'Approvals Queue',
        path: '/manager/approvals',
        icon: <BsCheck2Square />,
        permissions: ['billing:refund', 'inventory:update'],
    },
    {
        id: 'inventory',
        label: 'Inventory & GRN',
        path: '/manager/inventory',
        icon: <BsBoxes />,
        permissions: ['inventory:read', 'grn:read'],
    },
    {
        id: 'sales',
        label: 'Sales & Invoices',
        path: '/manager/sales',
        icon: <BsReceiptCutoff />,
        permissions: ['sales:read', 'orders:read', 'invoices:read'],
    },
    {
        id: 'staff',
        label: 'Branch Staff',
        path: '/manager/staff',
        icon: <BsPeopleFill />,
        permissions: ['users:read'],
    },
    {
        id: 'finance',
        label: 'Expenses & Targets',
        path: '/manager/finance',
        icon: <BsCashStack />,
        permissions: ['store_expenses:read', 'stores:read', 'store_targets:read'],
    },
    {
        id: 'customers',
        label: 'Customers & Reviews',
        path: '/manager/customers',
        icon: <BsPersonCheckFill />,
        permissions: ['customers:read', 'reviews:read'],
    },
    {
        id: 'reports',
        label: 'Reports & Audit',
        path: '/manager/reports',
        icon: <BsBarChartFill />,
        permissions: ['reports:read', 'analytics:read'],
    },
];

/**
 * Manager Sidebar Navigation Groups — structured identically to Admin Sidebar:
 * Collapsible Group Header -> Direct `.sidebar-item` Submodule Links with icons.
 */
export const MANAGER_NAV_GROUPS = [
    {
        id: 'overview',
        label: 'OVERVIEW',
        items: [
            {
                id: 'dashboard',
                label: 'Manager Dashboard',
                basePath: '/manager/dashboard',
                tab: '',
                path: '/manager/dashboard',
                icon: <BsGrid1X2Fill />,
                permissions: ['dashboard:read', 'dashboard:view'],
            },
            {
                id: 'shifts',
                label: 'Live POS Shifts',
                basePath: '/manager/shifts',
                tab: '',
                path: '/manager/shifts',
                icon: <BsClockHistory />,
                permissions: ['pos:shift_manage'],
            },
        ],
    },
    {
        id: 'approvals',
        label: 'APPROVALS QUEUE',
        items: [
            {
                id: 'approvals-refunds',
                label: 'Pending Refunds',
                basePath: '/manager/approvals',
                tab: 'refunds',
                path: '/manager/approvals?tab=refunds',
                icon: <BsReceiptCutoff />,
                permissions: ['billing:refund'],
                hasBadge: true,
            },
            {
                id: 'approvals-returns',
                label: 'Order Returns',
                basePath: '/manager/approvals',
                tab: 'returns',
                path: '/manager/approvals?tab=returns',
                icon: <BsArrowReturnLeft />,
                permissions: ['billing:refund'],
            },
            {
                id: 'approvals-transfers',
                label: 'Pending Transfers',
                basePath: '/manager/approvals',
                tab: 'transfers',
                path: '/manager/approvals?tab=transfers',
                icon: <BsArrowLeftRight />,
                permissions: ['inventory:update'],
            },
        ],
    },
    {
        id: 'sales',
        label: 'SALES & INVOICES',
        items: [
            {
                id: 'sales-invoices',
                label: 'Invoices',
                basePath: '/manager/sales',
                tab: 'invoices',
                path: '/manager/sales?tab=invoices',
                icon: <BsReceiptCutoff />,
                permissions: ['invoices:read', 'sales:read'],
            },
            {
                id: 'sales-orders',
                label: 'Orders',
                basePath: '/manager/sales',
                tab: 'orders',
                path: '/manager/sales?tab=orders',
                icon: <BsBagCheck />,
                permissions: ['orders:read', 'sales:read'],
            },
            {
                id: 'sales-void',
                label: 'POS Sales & Void',
                basePath: '/manager/sales',
                tab: 'sales',
                path: '/manager/sales?tab=sales',
                icon: <BsSlashCircle />,
                permissions: ['sales:read'],
            },
            {
                id: 'sales-held',
                label: 'Held POS Carts',
                basePath: '/manager/sales',
                tab: 'held',
                path: '/manager/sales?tab=held',
                icon: <BsCartDash />,
                permissions: ['sales:read', 'billing:read', 'billing:write'],
            },
            {
                id: 'sales-credit-notes',
                label: 'Credit Notes',
                basePath: '/manager/sales',
                tab: 'credit_notes',
                path: '/manager/sales?tab=credit_notes',
                icon: <BsFileEarmarkPdf />,
                permissions: ['credit_notes:read', 'billing:refund', 'invoices:read', 'sales:read'],
            },
        ],
    },
    {
        id: 'inventory',
        label: 'INVENTORY & GRN',
        items: [
            {
                id: 'inv-stock',
                label: 'Branch Stock',
                basePath: '/manager/inventory',
                tab: 'stock',
                path: '/manager/inventory?tab=stock',
                icon: <BsBoxes />,
                permissions: ['inventory:read'],
            },
            {
                id: 'inv-low',
                label: 'Low Stock Alerts',
                basePath: '/manager/inventory',
                tab: 'low',
                path: '/manager/inventory?tab=low',
                icon: <BsExclamationTriangle />,
                permissions: ['inventory:read'],
            },
            {
                id: 'inv-expiry',
                label: 'Expiring Batches',
                basePath: '/manager/inventory',
                tab: 'expiry',
                path: '/manager/inventory?tab=expiry',
                icon: <BsClockHistory />,
                permissions: ['inventory:read', 'batches:read'],
            },
            {
                id: 'inv-movements',
                label: 'Stock Movements',
                basePath: '/manager/inventory',
                tab: 'movements',
                path: '/manager/inventory?tab=movements',
                icon: <BsArrowRepeat />,
                permissions: ['inventory:read'],
            },
            {
                id: 'inv-grn',
                label: 'GRN Receiving',
                basePath: '/manager/inventory',
                tab: 'grn',
                path: '/manager/inventory?tab=grn',
                icon: <BsClipboardCheck />,
                permissions: ['grn:read', 'inventory:read'],
            },
            {
                id: 'inv-transfers',
                label: 'Store Transfers',
                basePath: '/manager/inventory',
                tab: 'transfers',
                path: '/manager/inventory?tab=transfers',
                icon: <BsArrowLeftRight />,
                permissions: ['inventory:read'],
            },
        ],
    },
    {
        id: 'staff',
        label: 'BRANCH STAFF',
        items: [
            {
                id: 'staff-directory',
                label: 'Staff Directory',
                basePath: '/manager/staff',
                tab: 'directory',
                path: '/manager/staff?tab=directory',
                icon: <BsPeopleFill />,
                permissions: ['users:read'],
            },
            {
                id: 'staff-attendance',
                label: 'Staff Attendance',
                basePath: '/manager/staff',
                tab: 'attendance',
                path: '/manager/staff?tab=attendance',
                icon: <BsCalendarCheck />,
                permissions: ['users:read'],
            },
            {
                id: 'staff-rosters',
                label: 'Shift Rosters',
                basePath: '/manager/staff',
                tab: 'rosters',
                path: '/manager/staff?tab=rosters',
                icon: <BsCalendarWeek />,
                permissions: ['users:read'],
            },
        ],
    },
    {
        id: 'customers',
        label: 'CUSTOMERS & REVIEWS',
        items: [
            {
                id: 'cust-list',
                label: 'Store Customers',
                basePath: '/manager/customers',
                tab: 'customers',
                path: '/manager/customers?tab=customers',
                icon: <BsPeopleFill />,
                permissions: ['customers:read'],
            },
            {
                id: 'cust-coupons',
                label: 'Branch Coupons',
                basePath: '/manager/customers',
                tab: 'coupons',
                path: '/manager/customers?tab=coupons',
                icon: <BsTicketPerforated />,
                permissions: ['customers:read', 'coupons:read'],
            },
            {
                id: 'cust-reviews',
                label: 'Customer Reviews',
                basePath: '/manager/customers',
                tab: 'reviews',
                path: '/manager/customers?tab=reviews',
                icon: <BsChatQuote />,
                permissions: ['reviews:read'],
            },
        ],
    },
    {
        id: 'finance',
        label: 'EXPENSES, TARGETS & EOD',
        items: [
            {
                id: 'fin-expenses',
                label: 'Store Expenses',
                basePath: '/manager/finance',
                tab: 'expenses',
                path: '/manager/finance?tab=expenses',
                icon: <BsCashStack />,
                permissions: ['store_expenses:read'],
            },
            {
                id: 'fin-targets',
                label: 'Targets & Leaderboard',
                basePath: '/manager/finance',
                tab: 'targets',
                path: '/manager/finance?tab=targets',
                icon: <BsBullseye />,
                permissions: ['store_targets:read', 'stores:read'],
            },
            {
                id: 'fin-eod',
                label: 'EOD Close History',
                basePath: '/manager/finance',
                tab: 'eod',
                path: '/manager/finance?tab=eod',
                icon: <BsCalendarCheck />,
                permissions: ['store_expenses:read', 'stores:read', 'store_targets:read'],
            },
        ],
    },
    {
        id: 'reports',
        label: 'REPORTS & AUDIT',
        items: [
            {
                id: 'rep-branch',
                label: 'Branch Reports',
                basePath: '/manager/reports',
                tab: 'reports',
                path: '/manager/reports?tab=reports',
                icon: <BsBarChartFill />,
                permissions: ['reports:read', 'analytics:read'],
            },
            {
                id: 'rep-cashier',
                label: 'Cashier Performance',
                basePath: '/manager/reports',
                tab: 'cashier',
                path: '/manager/reports?tab=cashier',
                icon: <BsPersonBadge />,
                permissions: ['reports:read', 'analytics:read'],
            },
            {
                id: 'rep-audit',
                label: 'Audit Logs',
                basePath: '/manager/reports',
                tab: 'audit',
                path: '/manager/reports?tab=audit',
                icon: <BsShieldCheck />,
                permissions: ['reports:read', 'analytics:read'],
            },
        ],
    },
];

export const getFirstPermittedManagerRoute = (hasAnyPermission) => {
    if (typeof hasAnyPermission !== 'function') return '/manager/dashboard';
    const match = MANAGER_NAV_ITEMS.find(
        (item) => !item.permissions?.length || hasAnyPermission(item.permissions)
    );
    return match ? match.path : '/manager/profile';
};

const ManagerSidebar = ({
    collapsed = false,
    onToggle,
    isMobile = false,
    mobileOpen = false,
    onCloseMobile,
    pendingApprovalsCount = 0,
}) => {
    const location = useLocation();
    const { user, hasAnyPermission } = useAuth();
    const isEffectiveCollapsed = collapsed && !isMobile;
    const displayName = user?.full_name || user?.name || 'Store Manager';

    const currentPath = (location.pathname || '/').replace(/\/+$/, '') || '/';
    const currentTab = useMemo(() => {
        const sp = new URLSearchParams(location.search || '');
        return sp.get('tab') || '';
    }, [location.search]);

    const [searchQuery, setSearchQuery] = useState('');
    const [collapsedGroups, setCollapsedGroups] = useState({});
    const [hoveredItem, setHoveredItem] = useState(null);

    const permittedGroups = useMemo(() => {
        return MANAGER_NAV_GROUPS.map((group) => ({
            ...group,
            items: group.items.filter(
                (item) => !item.permissions?.length || hasAnyPermission(item.permissions)
            ),
        })).filter((group) => group.items.length > 0);
    }, [hasAnyPermission]);

    const filteredGroups = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return permittedGroups;
        return permittedGroups
            .map((group) => {
                const groupMatches = group.label.toLowerCase().includes(query);
                const matchingItems = group.items.filter(
                    (item) => item.label.toLowerCase().includes(query) || groupMatches
                );
                return { ...group, items: matchingItems };
            })
            .filter((group) => group.items.length > 0);
    }, [permittedGroups, searchQuery]);

    // Determine single active item ID matching Admin Sidebar activeItemPath logic
    const activeItemId = useMemo(() => {
        const allItems = permittedGroups.flatMap((g) => g.items);
        const matchingPathItems = allItems.filter(
            (item) => currentPath === item.basePath || currentPath.startsWith(`${item.basePath}/`)
        );
        if (matchingPathItems.length === 0) return null;

        if (currentTab) {
            const tabMatch = matchingPathItems.find((item) => item.tab === currentTab);
            if (tabMatch) return tabMatch.id;
        }
        return matchingPathItems[0].id;
    }, [permittedGroups, currentPath, currentTab]);

    // Auto-open group containing active item
    useEffect(() => {
        if (!activeItemId) return;
        permittedGroups.forEach((group) => {
            if (group.items.some((item) => item.id === activeItemId)) {
                setCollapsedGroups((prev) => (prev[group.id] ? { ...prev, [group.id]: false } : prev));
            }
        });
    }, [activeItemId, permittedGroups]);

    const toggleGroup = (groupId) => {
        setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
    };

    return (
        <AppSidebar
            collapsed={collapsed}
            onToggle={onToggle}
            isMobile={isMobile}
            mobileOpen={mobileOpen}
            onCloseMobile={onCloseMobile}
            brandTitle="RetailOS"
            roleBadge={null}
            footerTo="/manager/profile"
            userName={displayName}
            userInitials={getInitials(displayName)}
            userSubtitle="Store Manager"
            userTitle={`${displayName} · Store Manager`}
            className="mgr-sidebar"
            ariaLabel="Store Manager Navigation"
            searchSlot={
                <div className="sidebar-search-box">
                    <div className="sidebar-search-inner">
                        <BsSearch className="sidebar-search-icon" />
                        <input
                            type="text"
                            className="sidebar-search-input"
                            placeholder="Filter modules..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className="sidebar-search-clear"
                                onClick={() => setSearchQuery('')}
                                title="Clear search"
                                aria-label="Clear search"
                            >
                                <BsX />
                            </button>
                        )}
                    </div>
                </div>
            }
        >
            {filteredGroups.length === 0 ? (
                <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
                    <p style={{ margin: 0 }}>No modules found</p>
                    <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        style={{
                            marginTop: 6,
                            background: 'transparent',
                            border: 'none',
                            color: '#6366f1',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        Reset filter
                    </button>
                </div>
            ) : (
                filteredGroups.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.id] && !searchQuery.trim());
                    return (
                        <div key={group.id} className="sidebar-group">
                            {!isEffectiveCollapsed ? (
                                <button
                                    type="button"
                                    className="sidebar-group-btn"
                                    onClick={() => toggleGroup(group.id)}
                                    title={`Toggle ${group.label}`}
                                    aria-expanded={!isCollapsed}
                                >
                                    <div className="sidebar-group-label-wrap">
                                        <span className="sidebar-group-label">{group.label}</span>
                                    </div>
                                    <BsChevronDown
                                        className={`sidebar-group-chevron ${!isCollapsed ? 'sidebar-group-chevron--open' : ''}`}
                                    />
                                </button>
                            ) : (
                                <div className="sidebar-group-divider" />
                            )}

                            {(!isCollapsed || isEffectiveCollapsed) && (
                                <div className="sidebar-group-items">
                                    {group.items.map((item) => {
                                        const active = activeItemId === item.id;
                                        return (
                                            <div
                                                key={item.id}
                                                style={{ position: 'relative' }}
                                                onMouseEnter={() => setHoveredItem(item.id)}
                                                onMouseLeave={() => setHoveredItem(null)}
                                            >
                                                <NavLink
                                                    to={item.path}
                                                    className={() => `sidebar-item ${active ? 'sidebar-item--active' : ''}`}
                                                    onClick={() => {
                                                        if (isMobile && onCloseMobile) {
                                                            onCloseMobile();
                                                        }
                                                    }}
                                                >
                                                    <span className="sidebar-item-icon">{item.icon}</span>
                                                    {!isEffectiveCollapsed && (
                                                        <>
                                                            <span className="sidebar-item-label">{item.label}</span>
                                                            {item.hasBadge && pendingApprovalsCount > 0 && (
                                                                <span className="sidebar-item-badge sidebar-item-badge--beta">
                                                                    {pendingApprovalsCount}
                                                                </span>
                                                            )}
                                                        </>
                                                    )}
                                                </NavLink>

                                                {isEffectiveCollapsed && hoveredItem === item.id && (
                                                    <div
                                                        style={{
                                                            position: 'absolute',
                                                            left: 'calc(100% + 10px)',
                                                            top: '50%',
                                                            transform: 'translateY(-50%)',
                                                            background: '#1f2937',
                                                            color: '#ffffff',
                                                            padding: '6px 10px',
                                                            borderRadius: 6,
                                                            fontSize: 12,
                                                            fontWeight: 600,
                                                            whiteSpace: 'nowrap',
                                                            zIndex: 100,
                                                            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                                            pointerEvents: 'none',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 6,
                                                        }}
                                                    >
                                                        <span>{item.label}</span>
                                                        <span style={{ fontSize: 10, color: '#9ca3af', textTransform: 'uppercase' }}>
                                                            • {group.label}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })
            )}
        </AppSidebar>
    );
};

export default ManagerSidebar;
