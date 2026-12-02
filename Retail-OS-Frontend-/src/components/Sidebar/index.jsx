import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { resolveUserInfo } from '../../utils/userHelpers';
import {
    BsGrid1X2Fill,
    BsCartCheck,
    BsFileEarmarkText,
    BsReceiptCutoff,
    BsPercent,
    BsCreditCard2Front,
    BsBoxSeam,
    BsUpcScan,
    BsTagFill,
    BsBoxes,
    BsBuilding,
    BsBagCheck,
    BsTruck,
    BsClipboardCheck,
    BsArrowCounterclockwise,
    BsArrowLeftRight,
    BsPeopleFill,
    BsAwardFill,
    BsCart3,
    BsShopWindow,
    BsCollection,
    BsBagCheckFill,
    BsTicketPerforated,
    BsTruckFlatbed,
    BsStarHalf,
    BsArrowReturnRight,
    BsPersonBadge,
    BsShieldLock,
    BsShop,
    BsBullseye,
    BsMegaphone,
    BsChatDots,
    BsBarChartFill,
    BsStars,
    BsGearFill,
    BsPlug,
    BsDisplay,
    BsChevronDown,
    BsSearch,
    BsX,
    BsLayoutSidebarInset,
} from 'react-icons/bs';

export const menuGroups = [
    {
        id: 'overview',
        label: 'OVERVIEW',
        items: [
            { name: 'Dashboard', icon: <BsGrid1X2Fill />, path: '/dashboard' },
        ],
    },
    {
        id: 'billing_gst',
        label: 'BILLING & GST',
        items: [
            { name: 'POS Billing', icon: <BsCartCheck />, path: '/billing' },
            { name: 'Invoices', icon: <BsFileEarmarkText />, path: '/invoices', aliasPaths: ['/billing-management'] },
            { name: 'Credit Notes', icon: <BsReceiptCutoff />, path: '/billing/credit-notes' },
            { name: 'GST Rates', icon: <BsPercent />, path: '/gst-management' },
            { name: 'Payments', icon: <BsCreditCard2Front />, path: '/billing/payments' },
        ],
    },
    {
        id: 'products',
        label: 'PRODUCTS',
        items: [
            { name: 'Product Master', icon: <BsBoxSeam />, path: '/products' },
            { name: 'Barcode Management', icon: <BsUpcScan />, path: '/products/barcode' },
            { name: 'Category Management', icon: <BsTagFill />, path: '/categories' },
        ],
    },
    {
        id: 'inventory',
        label: 'INVENTORY',
        items: [
            { name: 'Stock', icon: <BsBoxes />, path: '/inventory', aliasPaths: ['/inventory/dashboard', '/inventory/stock'] },
            { name: 'Warehouses', icon: <BsBuilding />, path: '/inventory/warehouses' },
            { name: 'Purchases', icon: <BsBagCheck />, path: '/purchases' },
            { name: 'Suppliers', icon: <BsTruck />, path: '/suppliers' },
            { name: 'GRN', icon: <BsClipboardCheck />, path: '/inventory/grn' },
            { name: 'Purchase Returns', icon: <BsArrowCounterclockwise />, path: '/inventory/purchase-returns', aliasPaths: ['/returns', '/purchase-order-returns'] },
            { name: 'Store Transfer', icon: <BsArrowLeftRight />, path: '/inventory/store-transfers' },
        ],
    },
    {
        id: 'customers',
        label: 'CUSTOMERS',
        items: [
            { name: 'Customers', icon: <BsPeopleFill />, path: '/customers' },
            { name: 'Loyalty', icon: <BsAwardFill />, path: '/customers/loyalty' },
        ],
    },
    {
        id: 'ecommerce',
        label: 'E-COMMERCE',
        items: [
            { name: 'EC Dashboard', icon: <BsCart3 />, path: '/ecommerce', end: true },
            { name: 'Storefront Settings', icon: <BsShopWindow />, path: '/ecommerce/store', end: true, aliasPaths: ['/ecommerce/store', '/ecommerce/storefront'] },
            { name: 'Online Catalog', icon: <BsCollection />, path: '/ecommerce/products', end: true, aliasPaths: ['/ecommerce/products', '/ecommerce/catalog', '/ecommerce/product-catalog'] },
            { name: 'Online Orders', icon: <BsBagCheckFill />, path: '/ecommerce/orders', end: true, badge: 'Live', badgeType: 'live', aliasPaths: ['/ecommerce/orders'] },
            { name: 'Coupons', icon: <BsTicketPerforated />, path: '/ecommerce/coupons', end: true, aliasPaths: ['/ecommerce/coupons'] },
            { name: 'Delivery', icon: <BsTruckFlatbed />, path: '/ecommerce/delivery', end: true, aliasPaths: ['/ecommerce/delivery'] },
            { name: 'Reviews', icon: <BsStarHalf />, path: '/ecommerce/reviews', end: true, aliasPaths: ['/ecommerce/reviews'] },
            { name: 'Order Returns', icon: <BsArrowReturnRight />, path: '/ecommerce/returns', end: true, aliasPaths: ['/ecommerce/returns'] },
        ],
    },
    {
        id: 'people',
        label: 'PEOPLE',
        items: [
            { name: 'Staff', icon: <BsPersonBadge />, path: '/employees' },
            { name: 'Roles & Permissions', icon: <BsShieldLock />, path: '/roles-permissions' },
        ],
    },
    {
        id: 'multi_store',
        label: 'MULTI-STORE',
        items: [
            { name: 'Store', icon: <BsShop />, path: '/stores' },
            { name: 'Store Targets', icon: <BsBullseye />, path: '/stores/targets' },
        ],
    },
    {
        id: 'whatsapp',
        label: 'WHATSAPP',
        items: [
            { name: 'Campaigns', icon: <BsMegaphone />, path: '/whatsapp/campaigns' },
            { name: 'Support Chat', icon: <BsChatDots />, path: '/whatsapp/chat', badge: 'Chat', badgeType: 'beta' },
        ],
    },
    {
        id: 'analytics',
        label: 'ANALYTICS',
        items: [
            { name: 'Reports', icon: <BsBarChartFill />, path: '/reports' },
            { name: 'AI Insights', icon: <BsStars />, path: '/analytics/ai-insights', badge: 'AI', badgeType: 'ai' },
        ],
    },
    {
        id: 'settings',
        label: 'SETTINGS',
        items: [
            { name: 'Business', icon: <BsGearFill />, path: '/settings', aliasPaths: ['/settings/business'] },
            { name: 'Integrations', icon: <BsPlug />, path: '/settings/integrations' },
            { name: 'Devices', icon: <BsDisplay />, path: '/settings/devices' },
        ],
    },
];

export const NO_COLLAPSE_ROUTES = [
    '/dashboard',
    '/products',
    '/products/barcode',
    '/categories',
    '/stores',
    '/inventory/store-transfers',
    // Billing & GST Module (/billing supports responsive/user collapse)
    '/invoices',
    '/billing-management',
    '/orders',
    '/gst-management',
    '/credit-notes',
    '/payments',
    // Customer Module
    '/customers',
    '/customer-loyalty',
    // Profile & Authentication Pages
    '/profile',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
];

const Sidebar = ({ collapsed, onToggle, isMobile = false, mobileOpen = false, onCloseMobile }) => {
    const location = useLocation();
    const currentPath = location.pathname;

    const isNoCollapseModule = NO_COLLAPSE_ROUTES.some(r =>
        currentPath === r || currentPath.startsWith(r + '/')
    );
    const isEffectiveCollapsed = isMobile ? false : (isNoCollapseModule ? false : collapsed);

    const [searchQuery, setSearchQuery] = useState('');
    const [collapsedGroups, setCollapsedGroups] = useState({});
    const [hoveredItem, setHoveredItem] = useState(null);

    // ── Logged-in Admin / User Info ──
    const [user, setUser] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('user')) || {};
        } catch {
            return {};
        }
    });

    useEffect(() => {
        const handleUserUpdate = (e) => {
            try {
                const updated = e?.detail || JSON.parse(localStorage.getItem('user')) || {};
                setUser(updated);
            } catch {
                setUser({});
            }
        };

        window.addEventListener('storage', handleUserUpdate);
        window.addEventListener('userProfileUpdated', handleUserUpdate);
        window.addEventListener('retail-os:auth-change', handleUserUpdate);
        return () => {
            window.removeEventListener('storage', handleUserUpdate);
            window.removeEventListener('userProfileUpdated', handleUserUpdate);
            window.removeEventListener('retail-os:auth-change', handleUserUpdate);
        };
    }, []);

    const userInfo = useMemo(() => {
        return resolveUserInfo(user);
    }, [user]);

    // Compute the single active item based on current route
    const activeItemPath = useMemo(() => {
        const allItems = menuGroups.flatMap(g => g.items);
        const normalizedCurrent = currentPath.length > 1 && currentPath.endsWith('/')
            ? currentPath.slice(0, -1)
            : currentPath;

        // 1. Check for exact match (by path or aliasPaths)
        const exactMatch = allItems.find(item => {
            const itemNorm = item.path.length > 1 && item.path.endsWith('/') ? item.path.slice(0, -1) : item.path;
            if (itemNorm === normalizedCurrent) return true;
            if (item.aliasPaths && item.aliasPaths.some(alias => {
                const aliasNorm = alias.length > 1 && alias.endsWith('/') ? alias.slice(0, -1) : alias;
                return aliasNorm === normalizedCurrent;
            })) {
                return true;
            }
            return false;
        });

        if (exactMatch) {
            return exactMatch.path;
        }

        // 2. If no exact match (e.g. detail sub-routes like /products/123 or /invoices/view/1),
        // pick the item with the longest matching prefix
        const prefixMatches = allItems.filter(item => {
            if (item.path === '/' || item.path === '/dashboard') return false;
            const itemNorm = item.path.length > 1 && item.path.endsWith('/') ? item.path.slice(0, -1) : item.path;
            if (normalizedCurrent.startsWith(itemNorm + '/')) return true;
            if (item.aliasPaths && item.aliasPaths.some(alias => {
                const aliasNorm = alias.length > 1 && alias.endsWith('/') ? alias.slice(0, -1) : alias;
                return normalizedCurrent.startsWith(aliasNorm + '/');
            })) {
                return true;
            }
            return false;
        });

        if (prefixMatches.length > 0) {
            prefixMatches.sort((a, b) => b.path.length - a.path.length);
            return prefixMatches[0].path;
        }

        return null;
    }, [currentPath]);

    // Auto-open group when active path matches
    useEffect(() => {
        if (!activeItemPath) return;
        menuGroups.forEach(group => {
            const hasActiveItem = group.items.some(item => item.path === activeItemPath);
            if (hasActiveItem && collapsedGroups[group.id]) {
                setCollapsedGroups(prev => ({ ...prev, [group.id]: false }));
            }
        });
    }, [activeItemPath]);

    const toggleGroup = (groupId) => {
        setCollapsedGroups(prev => ({
            ...prev,
            [groupId]: !prev[groupId]
        }));
    };

    // Filter groups based on search input
    const filteredGroups = useMemo(() => {
        if (!searchQuery.trim()) return menuGroups;

        const query = searchQuery.toLowerCase().trim();
        return menuGroups
            .map(group => {
                const groupMatches = group.label.toLowerCase().includes(query);
                const matchingItems = group.items.filter(item =>
                    item.name.toLowerCase().includes(query) || groupMatches
                );
                return {
                    ...group,
                    items: matchingItems,
                };
            })
            .filter(group => group.items.length > 0);
    }, [searchQuery]);

    // Flatten all items across menu groups for exact path checking
    const allMenuItems = useMemo(() => {
        return menuGroups.flatMap(group => group.items);
    }, []);

    const isItemActive = (item) => {
        // 1. Single active item resolution [from t1]
        if (activeItemPath) {
            return activeItemPath === item.path;
        }

        // 2. Direct path or alias match fallback [from Punam]
        if (currentPath === item.path) return true;
        if (item.aliasPaths && item.aliasPaths.includes(currentPath)) return true;

        // If another item in the sidebar matches currentPath exactly or via alias,
        // do not mark this broader parent item as active
        const hasExactMatchElsewhere = allMenuItems.some(
            other => other.path !== item.path &&
                (other.path === currentPath || (other.aliasPaths && other.aliasPaths.includes(currentPath)))
        );
        if (hasExactMatchElsewhere) {
            return false;
        }

        // Avoid marking root or broad paths as active for everything
        if (item.path !== '/' && item.path !== '/dashboard' && currentPath.startsWith(item.path + '/')) {
            // Ensure no other menu item has a longer/more specific matching prefix
            const hasMoreSpecificItem = allMenuItems.some(
                other => other.path !== item.path &&
                    other.path.length > item.path.length &&
                    currentPath.startsWith(other.path)
            );
            return !hasMoreSpecificItem;
        }
        return false;
    };

    return (
        <aside
            className={`sidebar ${isEffectiveCollapsed ? 'sidebar--collapsed' : ''} ${isMobile ? 'sidebar--mobile' : ''} ${isMobile && mobileOpen ? 'sidebar--mobile-open' : ''}`.trim()}
            style={{ width: isEffectiveCollapsed ? '68px' : '242px' }}
            aria-hidden={isMobile && !mobileOpen ? true : undefined}
        >
            {/* Sidebar Brand Header */}
            <div
                className="sidebar-logo"
                style={{ cursor: isEffectiveCollapsed ? 'pointer' : 'default' }}
                onClick={isEffectiveCollapsed ? onToggle : undefined}
                title={isEffectiveCollapsed ? 'Expand sidebar rail' : undefined}
            >
                <div className="sidebar-logo-icon">
                    <BsShop size={18} />
                </div>
                {!isEffectiveCollapsed && (
                    <div className="sidebar-brand-wrap">
                        <span className="sidebar-brand">RetailOS</span>
                        <span className="sidebar-pro-pill">PRO</span>
                    </div>
                )}
                {isMobile && onCloseMobile && (
                    <button
                        type="button"
                        className="sidebar-mobile-close-btn"
                        onClick={onCloseMobile}
                        title="Close navigation menu"
                        aria-label="Close navigation menu"
                    >
                        <BsX size={18} />
                    </button>
                )}
                {!isMobile && !isEffectiveCollapsed && !isNoCollapseModule && (
                    <button
                        type="button"
                        className="sidebar-toggle"
                        onClick={onToggle}
                        title="Collapse sidebar rail"
                    >
                        <BsLayoutSidebarInset size={15} />
                    </button>
                )}
            </div>

            {/* Quick Filter Search Bar (when expanded) */}
            {!isEffectiveCollapsed && (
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
                            >
                                <BsX />
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Navigation Groups */}
            <nav className="sidebar-nav custom-scrollbar">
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
                                {/* Group Header Accordion Trigger */}
                                {!isEffectiveCollapsed ? (
                                    <button
                                        type="button"
                                        className="sidebar-group-btn"
                                        onClick={() => toggleGroup(group.id)}
                                        title={`Toggle ${group.label}`}
                                    >
                                        <div className="sidebar-group-label-wrap">
                                            <span className="sidebar-group-label">{group.label}</span>
                                            <span className="sidebar-group-count">{group.items.length}</span>
                                        </div>
                                        <BsChevronDown
                                            className={`sidebar-group-chevron ${!isCollapsed ? 'sidebar-group-chevron--open' : ''}`}
                                        />
                                    </button>
                                ) : (
                                    <div className="sidebar-group-divider" />
                                )}

                                {/* Group Items */}
                                {(!isCollapsed || isEffectiveCollapsed) && (
                                    <div className="sidebar-group-items">
                                        {group.items.map((item) => {
                                            const active = isItemActive(item);
                                            return (
                                                <div
                                                    key={item.path}
                                                    style={{ position: 'relative' }}
                                                    onMouseEnter={() => setHoveredItem(item.name)}
                                                    onMouseLeave={() => setHoveredItem(null)}
                                                >
                                                    <NavLink
                                                        to={item.path}
                                                        end={Boolean(item.end || item.path === '/ecommerce' || item.path === '/dashboard' || item.path === '/')}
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
                                                                <span className="sidebar-item-label">{item.name}</span>
                                                                {item.badge && (
                                                                    <span
                                                                        className={`sidebar-item-badge sidebar-item-badge--${item.badgeType || 'live'}`}
                                                                    >
                                                                        {item.badge}
                                                                    </span>
                                                                )}
                                                            </>
                                                        )}
                                                    </NavLink>

                                                    {/* Tooltip for collapsed mode */}
                                                    {isEffectiveCollapsed && hoveredItem === item.name && (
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
                                                            <span>{item.name}</span>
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
            </nav>

            {/* Sidebar Footer Info */}
            {!isEffectiveCollapsed ? (
                <div className="sidebar-footer">
                    <Link
                        to="/profile"
                        className="sidebar-footer-admin"
                        title="View Admin Profile"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 9,
                            textDecoration: 'none',
                            overflow: 'hidden',
                            minWidth: 0,
                            flex: 1,
                        }}
                    >
                        <div
                            className="sidebar-footer-avatar"
                            style={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                color: '#ffffff',
                                fontSize: 11.5,
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)',
                            }}
                        >
                            {userInfo.initials}
                        </div>
                        <div className="sidebar-footer-admin-details" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
                            <span
                                className="sidebar-footer-admin-name"
                                style={{
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: '#0f172a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    lineHeight: 1.3,
                                }}
                            >
                                {userInfo.name}
                            </span>
                            <span
                                className="sidebar-footer-admin-role"
                                style={{
                                    fontSize: 10.5,
                                    color: '#059669',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontWeight: 600,
                                    lineHeight: 1.2,
                                }}
                            >
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                                {userInfo.role || 'Admin'}
                            </span>
                        </div>
                    </Link>
                    {!isNoCollapseModule && (
                        <button
                            type="button"
                            onClick={onToggle}
                            style={{
                                background: '#f1f5f9',
                                border: 'none',
                                color: '#64748b',
                                borderRadius: 6,
                                padding: '4px 6px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                flexShrink: 0,
                            }}
                            title="Collapse sidebar rail"
                        >
                            <BsLayoutSidebarInset size={14} />
                        </button>
                    )}
                </div>
            ) : (
                <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, borderTop: '1px solid var(--color-border)', background: '#fafafa' }}>
                    <Link
                        to="/profile"
                        style={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                            color: '#ffffff',
                            fontSize: 11.5,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textDecoration: 'none',
                            boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)',
                        }}
                        title={`${userInfo.name} (${userInfo.role || 'Admin'})`}
                    >
                        {userInfo.initials}
                    </Link>
                    {!isNoCollapseModule && (
                        <button
                            type="button"
                            onClick={onToggle}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                            title="Expand sidebar"
                        >
                            <BsLayoutSidebarInset size={16} />
                        </button>
                    )}
                </div>
            )}
        </aside>
    );
};

export default Sidebar;
