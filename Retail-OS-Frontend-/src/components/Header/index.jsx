import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
    BsSearch,
    BsBell,
    BsBoxArrowRight,
    BsPerson,
    BsChevronDown,
    BsList,
    BsBoxSeam,
    BsTagFill,
    BsPeopleFill,
    BsReceiptCutoff,
    BsGrid1X2Fill,
    BsX,
    BsCheckCircleFill,
    BsExclamationCircleFill,
    BsArrowRight,
    BsCheck2All,
    BsCheck,
    BsShop,
} from 'react-icons/bs';
import { useNotifications } from '../../context/NotificationContext';
import { useStore } from '../../context/StoreContext';
import { getDashboardSummary } from '../../services/dashboard';
import { logoutUser } from '../../services/auth';
import LogoutConfirmModal from '../LogoutConfirmModal';
import { getInitials, resolveUserInfo } from '../../utils/userHelpers';
import { getCurrentUser } from '../../services/user';
import productService from '../../services/product';
import category from '../../services/categoryService';
import { getCustomers } from '../../services/customer';
import { getOrders } from '../../services/orderService';
import { menuGroups } from '../Sidebar';

const formatPrice = (val) => {
    if (val === null || val === undefined || val === '') return '';
    const num = Number(val);
    return isNaN(num) ? String(val) : `₹${num.toLocaleString('en-IN')}`;
};

const Header = ({ sidebarCollapsed, onToggleSidebar }) => {
    const navigate = useNavigate();
    const location = useLocation();
<<<<<<< HEAD
    const currentPath = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    const hideHeaderSearch =
        currentPath === '/ecommerce' ||
        currentPath.includes('/ecommerce/returns') ||
        currentPath.endsWith('/returns');
=======
    const currentPath = location.pathname;

    // Global search bar is hidden on:
    // 1. Customer module (/customers) - [from t1]
    // 2. Billing & GST module (/billing, /invoices, /billing-management, /gst-management) - [from t1]
    // 3. Dashboard (/dashboard, /) - [from t1 & Punam]
    // 4. Store Transfers (/inventory/store-transfers) - [from t1 & Shital]
    // 5. Product Master (/products) & Barcode (/products/barcode) - [from Punam]
    // 6. Category Management (/categories) - [from Punam]
    // 7. Store Management & Targets (/stores, /stores/targets, /ecommerce/store) - [from Punam]
    // 8. Warehouses, Purchases, Suppliers, GRN, Purchase Returns, Stock - [from Shital]
    // 9. Order Returns (/ecommerce/returns, /returns) - [from Priya]
    const isCustomerModule = currentPath.startsWith('/customers');
    const isBillingGstModule = (
        currentPath.startsWith('/billing') ||
        currentPath.startsWith('/invoices') ||
        currentPath.startsWith('/billing-management') ||
        currentPath.startsWith('/gst-management')
    );
    const isProfileModule = currentPath.startsWith('/profile');
    const isDashboard = currentPath === '/dashboard' || currentPath === '/';
    const isStoreTransfers = currentPath === '/inventory/store-transfers' || currentPath.startsWith('/inventory/store-transfers/');
    const isWarehouses = currentPath === '/inventory/warehouses' || currentPath.startsWith('/inventory/warehouses/') || currentPath === '/warehouses' || currentPath.startsWith('/warehouses/');
    const isPurchases = currentPath === '/purchases' || currentPath.startsWith('/purchases/') || currentPath === '/inventory/purchases' || currentPath.startsWith('/inventory/purchases/');
    const isSuppliers = currentPath === '/suppliers' || currentPath.startsWith('/suppliers/') || currentPath === '/inventory/suppliers' || currentPath.startsWith('/inventory/suppliers/');
    const isGRN = currentPath === '/inventory/grn' || currentPath.startsWith('/inventory/grn/') || currentPath === '/grn' || currentPath.startsWith('/grn/');
    const isPurchaseReturns = currentPath === '/inventory/purchase-returns' || currentPath.startsWith('/inventory/purchase-returns/') || currentPath === '/purchase-order-returns' || currentPath.startsWith('/purchase-order-returns/') || currentPath === '/returns' || currentPath.startsWith('/returns/');
    const isInventoryStock = currentPath === '/inventory' || currentPath === '/inventory/' || currentPath === '/inventory/dashboard' || currentPath === '/inventory/stock' || currentPath === '/stock';
    const isProductModule = currentPath.startsWith('/products');
    const isCategoryModule = currentPath.startsWith('/categories');
    const isStoreModule = currentPath.startsWith('/stores') || currentPath.startsWith('/staff') || currentPath === '/ecommerce/store';
    const isOrderReturns = currentPath.toLowerCase().includes('/ecommerce/returns') || currentPath.toLowerCase().endsWith('/returns');

    const shouldHideSearchBar = (
        isCustomerModule ||
        isBillingGstModule ||
        isProfileModule ||
        isDashboard ||
        isStoreTransfers ||
        isWarehouses ||
        isPurchases ||
        isSuppliers ||
        isGRN ||
        isPurchaseReturns ||
        isInventoryStock ||
        isProductModule ||
        isCategoryModule ||
        isStoreModule ||
        isOrderReturns
    );
    const isSearchHidden = shouldHideSearchBar;
    const hideSearch = shouldHideSearchBar;
    const hideHeaderSearch = shouldHideSearchBar;
>>>>>>> c072f72b315dd03a77c14aac9dc4f8390d7e6fe0
    const [showProfileMenu, setShowProfileMenu] = useState(false);

    // ── Global Notifications Context ──
    const {
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        clearReadNotifications,
        syncBackendAlerts
    } = useNotifications();

    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [notificationTab, setNotificationTab] = useState('all'); // 'all' | 'unread'
    const bellButtonRef = useRef(null);
    const notificationDropdownRef = useRef(null);

    // Refresh notifications / alerts handled by NotificationContext polling

    // Filter items based on active tab
    const displayNotificationItems = useMemo(() => {
        if (notificationTab === 'unread') {
            return notifications.filter(n => !n.isRead);
        }
        return notifications;
    }, [notifications, notificationTab]);

    // Automatically close notification popup on navigation between pages
    useEffect(() => {
        setIsNotificationOpen(false);
    }, [location.pathname]);

    // Close notification panel on outside click or Escape key
    useEffect(() => {
        if (!isNotificationOpen) return;

        const handleClickOutside = (e) => {
            if (
                notificationDropdownRef.current &&
                !notificationDropdownRef.current.contains(e.target) &&
                bellButtonRef.current &&
                !bellButtonRef.current.contains(e.target)
            ) {
                setIsNotificationOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setIsNotificationOpen(false);
                if (bellButtonRef.current) bellButtonRef.current.focus();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isNotificationOpen]);

    // Handle clicking a notification item: mark as read, close popup and navigate
    const handleNotificationItemClick = (item) => {
        markAsRead(item.id);
        setIsNotificationOpen(false);
        if (item.link) {
            navigate(item.link);
        }
    };

    // Handle inline mark as read
    const handleInlineMarkRead = (e, item) => {
        e.stopPropagation();
        markAsRead(item.id);
    };

    // Handle mark all as read
    const handleMarkAllAsRead = (e) => {
        e.stopPropagation();
        markAllAsRead();
    };
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);

    // ── Global Search Bar State ──
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [matchedModules, setMatchedModules] = useState([]);
    const [matchedProducts, setMatchedProducts] = useState([]);
    const [matchedCategories, setMatchedCategories] = useState([]);
    const [matchedCustomers, setMatchedCustomers] = useState([]);
    const [matchedOrders, setMatchedOrders] = useState([]);
    const [selectedIndex, setSelectedIndex] = useState(-1);

    const searchWrapRef = useRef(null);
    const searchInputRef = useRef(null);
    const searchTimerRef = useRef(null);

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
        return () => {
            window.removeEventListener('storage', handleUserUpdate);
            window.removeEventListener('userProfileUpdated', handleUserUpdate);
        };
    }, []);

    // Auto-correct any mismatched stored user and synchronize in background
    useEffect(() => {
        let isMounted = true;
        const syncUser = async () => {
            try {
                const currentStored = JSON.parse(localStorage.getItem('user') || '{}');
                const resolved = resolveUserInfo(currentStored);

                if (
                    currentStored?.email &&
                    (currentStored.full_name !== resolved.name || currentStored.name !== resolved.name)
                ) {
                    const corrected = {
                        ...currentStored,
                        full_name: resolved.name,
                        name: resolved.name,
                        email: resolved.email,
                        role: typeof resolved.role === 'object' ? resolved.role : { name: resolved.role },
                    };
                    localStorage.setItem('user', JSON.stringify(corrected));
                    if (isMounted) setUser(corrected);
                }

                if (!currentStored?.full_name || currentStored.full_name === 'Akshay Chavan') {
                    const currentUser = await getCurrentUser();
                    const u = currentUser?.user || currentUser?.data || currentUser;
                    if (isMounted && u && typeof u === 'object') {
                        const merged = {
                            ...currentStored,
                            ...u,
                        };
                        const freshResolved = resolveUserInfo(merged);
                        merged.full_name = freshResolved.name;
                        merged.name = freshResolved.name;
                        merged.email = freshResolved.email;
                        merged.role = typeof freshResolved.role === 'object' ? freshResolved.role : { name: freshResolved.role };
                        localStorage.setItem('user', JSON.stringify(merged));
                        setUser(merged);
                        window.dispatchEvent(new CustomEvent('userProfileUpdated', { detail: merged }));
                    }
                }
            } catch {
                // Silently ignore if offline; resolveUserInfo will provide clean fallback
            }
        };

        syncUser();
        return () => {
            isMounted = false;
        };
    }, []);

    const { name: userName, email: userEmail, role: userRole, initials: userInitials } = useMemo(
        () => resolveUserInfo(user),
        [user]
    );

    const {
        selectedStoreId,
        setSelectedStoreId,
        stores,
        selectedStore,
        clearSelectedStore,
        refreshStores,
    } = useStore();

    useEffect(() => {
        if (stores.length === 0 && typeof refreshStores === 'function') {
            refreshStores();
        }
    }, [location.pathname, stores.length, refreshStores]);
    const isDashboardRoute = location.pathname === '/dashboard' || location.pathname === '/';
    const normalizedRole = String(user?.role?.name || user?.role || '').toLowerCase();
    const hasWildcardPerm = Array.isArray(user?.permissions) && user.permissions.includes('*');
    const canEditStore = isDashboardRoute && (!user?.store_id || ['admin', 'owner', 'superadmin'].includes(normalizedRole) || hasWildcardPerm);
    const handleLogoutConfirm = async () => {
        setLogoutLoading(true);
        try {
            await logoutUser();
        } catch (err) {
            console.error('Logout error:', err);
        } finally {
            clearSelectedStore();
            setLogoutLoading(false);
            setShowLogoutModal(false);
            navigate('/login', { replace: true });
        }
    };

    // Search modules helper
    const searchModules = useCallback((q) => {
        if (!q) return [];
        const lower = q.toLowerCase();
        const list = [];
        menuGroups.forEach((group) => {
            if (group.hidden || group.id === 'settings') return;
            group.items.forEach((item) => {
                const nameMatch = item.name.toLowerCase().includes(lower);
                const groupMatch = group.label.toLowerCase().includes(lower);
                if (nameMatch || groupMatch) {
                    list.push({
                        key: `mod-${item.path}`,
                        type: 'module',
                        name: item.name,
                        groupLabel: group.label,
                        path: item.path,
                        icon: item.icon,
                    });
                }
            });
        });
        return list;
    }, []);

    // Search APIs
    const searchProducts = async (q) => {
        const trimmed = (q || '').trim();
        if (trimmed.length < 2) return [];
        try {
            let res = await productService.search(trimmed);
            let items = res?.data ?? res;
            let list = Array.isArray(items) ? items : Array.isArray(items?.items) ? items.items : Array.isArray(items?.data) ? items.data : [];

            // If text search returned no matches and input matches barcode format, check exact barcode lookup
            if (list.length === 0 && /^[a-zA-Z0-9_-]{3,}$/.test(trimmed)) {
                try {
                    const bcRes = await productService.getByBarcode(trimmed);
                    const bcItem = bcRes?.data;
                    if (bcItem && (bcItem.id || bcItem.name || bcItem.product_name)) {
                        list = [bcItem];
                    }
                } catch {
                    // Not found by barcode
                }
            }

            return list.slice(0, 5).map((p) => ({
                key: `prod-${p.id}`,
                type: 'product',
                id: p.id,
                name: p.name || p.product_name || 'Product',
                barcode: p.barcode,
                sku: p.sku,
                price: p.selling_price ?? p.price ?? p.mrp,
                category: p.category || p.category_name,
                path: '/products',
            }));
        } catch {
            return [];
        }
    };

    const searchCategories = async (q) => {
        const trimmed = (q || '').trim();
        if (trimmed.length < 2) return [];
        try {
            const res = await category.getAll();
            const data = res?.data ?? res;
            const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
            return list
                .filter((c) => {
                    const name = (c.name || c.category_name || '').toLowerCase();
                    const desc = (c.description || '').toLowerCase();
                    return name.includes(trimmed.toLowerCase()) || desc.includes(trimmed.toLowerCase());
                })
                .slice(0, 5)
                .map((c) => ({
                    key: `cat-${c.id}`,
                    type: 'category',
                    id: c.id,
                    name: c.name || c.category_name || 'Category',
                    count: c.product_count ?? c.total_products,
                    path: '/categories',
                }));
        } catch {
            return [];
        }
    };

    const searchCustomers = async (q) => {
        const trimmed = (q || '').trim();
        if (trimmed.length < 2) return [];
        try {
            const res = await getCustomers();
            const data = res?.data ?? res;
            const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
            return list
                .filter((c) => {
                    const name = (c.name || c.full_name || `${c.first_name || ''} ${c.last_name || ''}`).toLowerCase();
                    const phone = (c.phone || c.mobile || '').toLowerCase();
                    const email = (c.email || '').toLowerCase();
                    return name.includes(trimmed.toLowerCase()) || phone.includes(trimmed.toLowerCase()) || email.includes(trimmed.toLowerCase());
                })
                .slice(0, 5)
                .map((c) => ({
                    key: `cust-${c.id}`,
                    type: 'customer',
                    id: c.id,
                    name: c.name || c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Customer',
                    phone: c.phone || c.mobile,
                    email: c.email,
                    path: '/customers',
                }));
        } catch {
            return [];
        }
    };

    const searchOrders = async (q) => {
        const trimmed = (q || '').trim();
        if (trimmed.length < 2) return [];
        try {
            const res = await getOrders({ page: 1, page_size: 20 });
            const data = res?.data ?? res;
            const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
            return list
                .filter((o) => {
                    const idStr = String(o.id || '');
                    const num = String(o.order_number || o.invoice_no || '').toLowerCase();
                    const cust = String(o.customer_name || '').toLowerCase();
                    return idStr.includes(trimmed.toLowerCase()) || num.includes(trimmed.toLowerCase()) || cust.includes(trimmed.toLowerCase());
                })
                .slice(0, 5)
                .map((o) => ({
                    key: `ord-${o.id}`,
                    type: 'order',
                    id: o.id,
                    orderNumber: o.order_number || o.invoice_no || `Order #${o.id}`,
                    amount: o.total_amount ?? o.grand_total,
                    customer: o.customer_name,
                    path: '/invoices',
                }));
        } catch {
            return [];
        }
    };

    // Flattened results for keyboard navigation
    const flatResults = useMemo(() => {
        return [
            ...matchedModules,
            ...matchedProducts,
            ...matchedCategories,
            ...matchedCustomers,
            ...matchedOrders,
        ];
    }, [matchedModules, matchedProducts, matchedCategories, matchedCustomers, matchedOrders]);

    // Handle selecting result item
    const handleSelectResult = (item) => {
        setIsSearchOpen(false);
        setSearchQuery('');
        setSelectedIndex(-1);
        if (item.path) {
            navigate(item.path);
        }
    };

    // Keyboard navigation
    const handleSearchKeyDown = (e) => {
        if (!isSearchOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter') {
                setIsSearchOpen(true);
            }
            return;
        }

        if (e.key === 'Escape') {
            e.preventDefault();
            setIsSearchOpen(false);
            setSelectedIndex(-1);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((prev) => (prev < flatResults.length - 1 ? prev + 1 : 0));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((prev) => (prev > 0 ? prev - 1 : flatResults.length - 1));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (selectedIndex >= 0 && flatResults[selectedIndex]) {
                handleSelectResult(flatResults[selectedIndex]);
            } else if (flatResults.length > 0) {
                handleSelectResult(flatResults[0]);
            }
        }
    };

    // Close on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
                setIsSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Search query watcher with debounce
    useEffect(() => {
        const trimmed = searchQuery.trim();
        if (hideHeaderSearch || !trimmed || trimmed.length < 2) {
            setMatchedModules([]);
            setMatchedProducts([]);
            setMatchedCategories([]);
            setMatchedCustomers([]);
            setMatchedOrders([]);
            setIsLoading(false);
            setSelectedIndex(-1);
            if (hideHeaderSearch) {
                setIsSearchOpen(false);
            }
            if (searchTimerRef.current) {
                clearTimeout(searchTimerRef.current);
            }
            return;
        }

        // Immediate module search
        setMatchedModules(searchModules(trimmed));
        setSelectedIndex(-1);

        // Debounced API search
        setIsLoading(true);
        if (searchTimerRef.current) {
            clearTimeout(searchTimerRef.current);
        }

        searchTimerRef.current = setTimeout(async () => {
            const [prods, cats, custs, ords] = await Promise.all([
                searchProducts(trimmed),
                searchCategories(trimmed),
                searchCustomers(trimmed),
                searchOrders(trimmed),
            ]);
            setMatchedProducts(prods);
            setMatchedCategories(cats);
            setMatchedCustomers(custs);
            setMatchedOrders(ords);
            setIsLoading(false);
        }, 250);

        return () => {
            if (searchTimerRef.current) {
                clearTimeout(searchTimerRef.current);
            }
        };
    }, [searchQuery, searchModules, hideHeaderSearch]);

    return (
<<<<<<< HEAD
        <header className="pos-header">
            {/* Search Bar (hidden on E-Commerce Dashboard & Order Returns page) */}
            {!hideHeaderSearch ? (
                <div className="header-search-wrap" ref={searchWrapRef} style={{ flex: 1, position: 'relative' }}>
=======
        <header
            className="pos-header"
            style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: '16px',
            }}
        >
            {/* Left Column: Hamburger Toggle + Search Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', justifySelf: 'start', width: '100%' }}>
                <button
                    type="button"
                    id="header-sidebar-toggle"
                    onClick={onToggleSidebar}
                    aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#ffffff',
                        color: '#475569',
                        cursor: 'pointer',
                        flexShrink: 0,
                    }}
                >
                    <BsList size={20} />
                </button>
                {!shouldHideSearchBar && (
                    <div className="header-search-wrap" ref={searchWrapRef} style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
>>>>>>> c072f72b315dd03a77c14aac9dc4f8390d7e6fe0
                <BsSearch className="header-search-icon" size={14} />
                <input
                    ref={searchInputRef}
                    className="header-search"
                    type="text"
                    placeholder="Search here..."
                    value={searchQuery}
                    onChange={(e) => {
                        const val = e.target.value;
                        setSearchQuery(val);
                        if (!val.trim()) {
                            setIsSearchOpen(false);
                        } else {
                            setIsSearchOpen(true);
                        }
                    }}
                    onFocus={() => {
                        if (searchQuery.trim()) setIsSearchOpen(true);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    aria-label="Global Search"
                    aria-autocomplete="list"
                    aria-expanded={isSearchOpen && Boolean(searchQuery.trim())}
                />

                {/* Clear Input Button */}
                {searchQuery && (
                    <button
                        type="button"
                        className="header-search-clear"
                        onClick={() => {
                            setSearchQuery('');
                            setIsSearchOpen(false);
                            searchInputRef.current?.focus();
                        }}
                        title="Clear search"
                        aria-label="Clear search"
                    >
                        <BsX size={16} />
                    </button>
                )}

                {/* Dropdown Results */}
                {isSearchOpen && searchQuery.trim() && (
                    <div className="header-search-dropdown" role="listbox">
                        {searchQuery.trim().length < 2 ? (
                            <div className="header-search-empty">
                                <BsSearch className="header-search-empty-icon" />
                                <p className="header-search-empty-title">
                                    Type at least 2 characters to search
                                </p>
                                <p className="header-search-empty-desc">
                                    Search products, barcodes, categories, customers, and orders.
                                </p>
                            </div>
                        ) : isLoading && flatResults.length === 0 ? (
                            <div className="header-search-loading">
                                <span className="spinner-border spinner-border-sm" role="status" style={{ width: 14, height: 14, borderWidth: 2 }} />
                                <span>Searching RetailOS...</span>
                            </div>
                        ) : flatResults.length === 0 ? (
                            <div className="header-search-empty">
                                <BsSearch className="header-search-empty-icon" />
                                <p className="header-search-empty-title">
                                    No results found for &ldquo;{searchQuery}&rdquo;
                                </p>
                                <p className="header-search-empty-desc">
                                    Try searching by product name, barcode, category, customer, or module.
                                </p>
                            </div>
                        ) : (
                            <div className="header-search-results-list custom-scrollbar">
                                {/* 1. Modules Section */}
                                {matchedModules.length > 0 && (
                                    <div className="header-search-group">
                                        <div className="header-search-group-title">
                                            <span>Modules & Navigation</span>
                                            <span>{matchedModules.length}</span>
                                        </div>
                                        {matchedModules.map((item) => {
                                            const flatIdx = flatResults.findIndex(r => r.key === item.key);
                                            return (
                                                <button
                                                    key={item.key}
                                                    type="button"
                                                    className={`header-search-item ${selectedIndex === flatIdx ? 'active' : ''}`}
                                                    onClick={() => handleSelectResult(item)}
                                                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                                                >
                                                    <div className="header-search-item-icon header-search-item-icon--module">
                                                        {item.icon || <BsGrid1X2Fill size={13} />}
                                                    </div>
                                                    <div className="header-search-item-info">
                                                        <div className="header-search-item-primary">{item.name}</div>
                                                        <div className="header-search-item-secondary">{item.groupLabel}</div>
                                                    </div>
                                                    <span className="header-search-item-badge">Module</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 2. Products Section */}
                                {matchedProducts.length > 0 && (
                                    <div className="header-search-group">
                                        <div className="header-search-group-title">
                                            <span>Products</span>
                                            <span>{matchedProducts.length}</span>
                                        </div>
                                        {matchedProducts.map((p) => {
                                            const flatIdx = flatResults.findIndex(r => r.key === p.key);
                                            return (
                                                <button
                                                    key={p.key}
                                                    type="button"
                                                    className={`header-search-item ${selectedIndex === flatIdx ? 'active' : ''}`}
                                                    onClick={() => handleSelectResult(p)}
                                                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                                                >
                                                    <div className="header-search-item-icon header-search-item-icon--product">
                                                        <BsBoxSeam size={14} />
                                                    </div>
                                                    <div className="header-search-item-info">
                                                        <div className="header-search-item-primary">{p.name}</div>
                                                        <div className="header-search-item-secondary">
                                                            {p.barcode && <span>Barcode: {p.barcode}</span>}
                                                            {p.sku && <span>SKU: {p.sku}</span>}
                                                            {p.price !== undefined && <span>{formatPrice(p.price)}</span>}
                                                        </div>
                                                    </div>
                                                    <span className="header-search-item-badge">Product</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 3. Categories Section */}
                                {matchedCategories.length > 0 && (
                                    <div className="header-search-group">
                                        <div className="header-search-group-title">
                                            <span>Categories</span>
                                            <span>{matchedCategories.length}</span>
                                        </div>
                                        {matchedCategories.map((c) => {
                                            const flatIdx = flatResults.findIndex(r => r.key === c.key);
                                            return (
                                                <button
                                                    key={c.key}
                                                    type="button"
                                                    className={`header-search-item ${selectedIndex === flatIdx ? 'active' : ''}`}
                                                    onClick={() => handleSelectResult(c)}
                                                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                                                >
                                                    <div className="header-search-item-icon header-search-item-icon--category">
                                                        <BsTagFill size={14} />
                                                    </div>
                                                    <div className="header-search-item-info">
                                                        <div className="header-search-item-primary">{c.name}</div>
                                                        <div className="header-search-item-secondary">
                                                            {c.count !== undefined ? `${c.count} products` : 'Category'}
                                                        </div>
                                                    </div>
                                                    <span className="header-search-item-badge">Category</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 4. Customers Section */}
                                {matchedCustomers.length > 0 && (
                                    <div className="header-search-group">
                                        <div className="header-search-group-title">
                                            <span>Customers</span>
                                            <span>{matchedCustomers.length}</span>
                                        </div>
                                        {matchedCustomers.map((cust) => {
                                            const flatIdx = flatResults.findIndex(r => r.key === cust.key);
                                            return (
                                                <button
                                                    key={cust.key}
                                                    type="button"
                                                    className={`header-search-item ${selectedIndex === flatIdx ? 'active' : ''}`}
                                                    onClick={() => handleSelectResult(cust)}
                                                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                                                >
                                                    <div className="header-search-item-icon header-search-item-icon--customer">
                                                        <BsPeopleFill size={14} />
                                                    </div>
                                                    <div className="header-search-item-info">
                                                        <div className="header-search-item-primary">{cust.name}</div>
                                                        <div className="header-search-item-secondary">
                                                            {cust.phone && <span>{cust.phone}</span>}
                                                            {cust.email && <span>{cust.email}</span>}
                                                        </div>
                                                    </div>
                                                    <span className="header-search-item-badge">Customer</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 5. Orders Section */}
                                {matchedOrders.length > 0 && (
                                    <div className="header-search-group">
                                        <div className="header-search-group-title">
                                            <span>Orders & Invoices</span>
                                            <span>{matchedOrders.length}</span>
                                        </div>
                                        {matchedOrders.map((ord) => {
                                            const flatIdx = flatResults.findIndex(r => r.key === ord.key);
                                            return (
                                                <button
                                                    key={ord.key}
                                                    type="button"
                                                    className={`header-search-item ${selectedIndex === flatIdx ? 'active' : ''}`}
                                                    onClick={() => handleSelectResult(ord)}
                                                    onMouseEnter={() => setSelectedIndex(flatIdx)}
                                                >
                                                    <div className="header-search-item-icon header-search-item-icon--order">
                                                        <BsReceiptCutoff size={14} />
                                                    </div>
                                                    <div className="header-search-item-info">
                                                        <div className="header-search-item-primary">{ord.orderNumber}</div>
                                                        <div className="header-search-item-secondary">
                                                            {ord.customer && <span>{ord.customer}</span>}
                                                            {ord.amount !== undefined && <span>{formatPrice(ord.amount)}</span>}
                                                        </div>
                                                    </div>
                                                    <span className="header-search-item-badge">Order</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
                )}
            </div>

            {/* Center: Global Store Selector (Editable ONLY on Dashboard for Admin, read-only elsewhere) */}
            {stores.length > 0 && (
                <div
                    className="header-store-selector-center"
                    style={{
                        flex: '0 0 auto',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 12px',
                    }}
                >
                    {canEditStore ? (
                        <div
                            className="dashboard-header-control-item store-selector-wrapper"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 12px',
                                borderRadius: 10,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                            }}
                        >
                            <BsShop className="control-icon" size={14} color="#4f46e5" />
                            <select
                                className="dashboard-header-select"
                                value={selectedStoreId}
                                onChange={(e) => setSelectedStoreId(e.target.value)}
                                aria-label="Select Store"
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    outline: 'none',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: '#0f172a',
                                    cursor: 'pointer',
                                    minWidth: 140,
                                    maxWidth: 220,
                                }}
                            >
                                <option value="">Select Store</option>
                                {stores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <div
                            className="header-store-readonly"
                            title="Store selection can only be changed on the Dashboard"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '6px 14px',
                                borderRadius: 10,
                                border: '1px solid #e2e8f0',
                                background: '#f8fafc',
                                color: '#334155',
                                fontSize: 13,
                                fontWeight: 600,
                                userSelect: 'none',
                                cursor: 'default',
                            }}
                        >
                            <BsShop size={14} color="#64748b" />
                            <span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {selectedStore?.name || 'All Stores'}
                            </span>
                        </div>
                    )}
                </div>
            )}

            {/* Right side controls */}
            <div className="header-right" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14 }}>
                {/* [Notifications] Bell Icon Button with Count Badge */}
                <div style={{ position: 'relative' }}>
                    <button
                        ref={bellButtonRef}
                        type="button"
                        className={`header-icon-btn header-icon-btn--bell ${isNotificationOpen ? 'active' : ''}`}
                        title={unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : "Notifications (All caught up)"}
                        aria-haspopup="dialog"
                        aria-expanded={isNotificationOpen ? 'true' : 'false'}
                        aria-controls="dashboard-notification-panel"
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsNotificationOpen((prev) => !prev);
                        }}
                        style={{
                            position: 'relative',
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            border: isNotificationOpen ? '1px solid #6366f1' : '1px solid #e5e7eb',
                            background: isNotificationOpen ? '#eef2ff' : '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            boxShadow: isNotificationOpen ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : '0 1px 2px rgba(0,0,0,0.04)',
                            outline: 'none',
                        }}
                    >
                        <BsBell size={17} color="#6366f1" />
                        {unreadCount > 0 && (
                            <span
                                className="dashboard-notification-counter-badge"
                                style={{
                                    position: 'absolute',
                                    top: -3,
                                    right: -3,
                                    background: '#ef4444',
                                    color: '#ffffff',
                                    fontSize: 10,
                                    fontWeight: 800,
                                    width: 17,
                                    height: 17,
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    border: '2px solid #ffffff',
                                    boxShadow: '0 2px 4px rgba(239, 68, 68, 0.35)',
                                    lineHeight: 1,
                                }}
                            >
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        )}
                    </button>

                    {/* Notification Dropdown Panel */}
                    {isNotificationOpen && (
                        <div
                            id="dashboard-notification-panel"
                            ref={notificationDropdownRef}
                            className="dashboard-notification-panel"
                            style={{
                                position: 'absolute',
                                right: 0,
                                top: 'calc(100% + 8px)',
                                zIndex: 1000,
                            }}
                            role="dialog"
                            aria-label="Notifications"
                            aria-modal="false"
                        >
                            {/* Header Banner */}
                            <div className="dashboard-notification-header">
                                <div className="dashboard-notification-title-wrap">
                                    <BsBell className="dashboard-notification-header-icon" />
                                    <h3 className="dashboard-notification-title">Notifications</h3>
                                    <span
                                        className="dashboard-notification-badge"
                                        style={{
                                            background: unreadCount > 0 ? '#ef4444' : '#10b981',
                                            color: '#ffffff',
                                            fontSize: 10,
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: 10,
                                        }}
                                    >
                                        {unreadCount > 0 ? `${unreadCount} New` : 'All Caught Up'}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {unreadCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleMarkAllAsRead}
                                            title="Mark all notifications as read"
                                            style={{
                                                background: '#e0e7ff',
                                                border: 'none',
                                                color: '#4338ca',
                                                fontSize: 11,
                                                fontWeight: 700,
                                                padding: '4px 8px',
                                                borderRadius: 6,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                transition: 'background 0.15s ease'
                                            }}
                                        >
                                            <BsCheck2All size={14} />
                                            <span>Mark read</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="dashboard-notification-close-btn"
                                        onClick={() => {
                                            setIsNotificationOpen(false);
                                            if (bellButtonRef.current) bellButtonRef.current.focus();
                                        }}
                                        title="Close notifications"
                                        aria-label="Close notifications"
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            </div>

                            {/* Filter Tabs: All vs Unread */}
                            {notifications.length > 0 && (
                                <div style={{
                                    display: 'flex',
                                    borderBottom: '1px solid #f1f5f9',
                                    background: '#f8fafc',
                                    padding: '4px 8px',
                                    gap: 4
                                }}>
                                    <button
                                        type="button"
                                        onClick={() => setNotificationTab('all')}
                                        style={{
                                            flex: 1,
                                            padding: '5px 8px',
                                            fontSize: 11.5,
                                            fontWeight: notificationTab === 'all' ? 700 : 500,
                                            color: notificationTab === 'all' ? '#1e293b' : '#64748b',
                                            background: notificationTab === 'all' ? '#ffffff' : 'transparent',
                                            border: notificationTab === 'all' ? '1px solid #e2e8f0' : '1px solid transparent',
                                            borderRadius: 6,
                                            cursor: 'pointer',
                                            boxShadow: notificationTab === 'all' ? '0 1px 2px rgba(0,0,0,0.04)' : 'none'
                                        }}
                                    >
                                        All ({notifications.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNotificationTab('unread')}
                                        style={{
                                            flex: 1,
                                            padding: '5px 8px',
                                            fontSize: 11.5,
                                            fontWeight: notificationTab === 'unread' ? 700 : 500,
                                            color: notificationTab === 'unread' ? '#1e293b' : '#64748b',
                                            background: notificationTab === 'unread' ? '#ffffff' : 'transparent',
                                            border: notificationTab === 'unread' ? '1px solid #e2e8f0' : '1px solid transparent',
                                            borderRadius: 6,
                                            cursor: 'pointer',
                                            boxShadow: notificationTab === 'unread' ? '0 1px 2px rgba(0,0,0,0.04)' : 'none'
                                        }}
                                    >
                                        Unread ({unreadCount})
                                    </button>
                                </div>
                            )}

                            {/* Notifications List */}
                            <div className="dashboard-notification-list">
                                {displayNotificationItems.length === 0 ? (
                                    <div className="dashboard-notification-empty">
                                        <div className="dashboard-notification-empty-icon-wrap">
                                            <BsCheckCircleFill size={22} color="#10b981" />
                                        </div>
                                        <p className="dashboard-notification-empty-title">
                                            {notificationTab === 'unread' ? 'No unread notifications' : 'All caught up!'}
                                        </p>
                                        <p className="dashboard-notification-empty-desc">
                                            {notificationTab === 'unread'
                                                ? 'All alerts have been reviewed.'
                                                : 'No active inventory alerts or urgent notifications.'}
                                        </p>
                                    </div>
                                ) : (
                                    displayNotificationItems.map((item) => (
                                        <div
                                            key={item.id}
                                            className={`dashboard-notification-card ${item.type} ${item.isRead ? 'read' : 'unread'}`}
                                            onClick={() => handleNotificationItemClick(item)}
                                            style={{
                                                cursor: 'pointer',
                                                background: item.isRead ? '#ffffff' : '#f8fafc',
                                                borderColor: item.isRead ? '#f1f5f9' : '#cbd5e1',
                                                position: 'relative'
                                            }}
                                        >
                                            <div className="dashboard-notification-card-icon">
                                                {item.type === 'error' ? (
                                                    <BsExclamationCircleFill size={16} />
                                                ) : (
                                                    <BsBoxSeam size={16} />
                                                )}
                                            </div>
                                            <div className="dashboard-notification-card-body">
                                                <div className="dashboard-notification-card-header">
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                                                        {!item.isRead && (
                                                            <span
                                                                title="Unread notification"
                                                                style={{
                                                                    width: 7,
                                                                    height: 7,
                                                                    borderRadius: '50%',
                                                                    background: '#ef4444',
                                                                    display: 'inline-block',
                                                                    flexShrink: 0
                                                                }}
                                                            />
                                                        )}
                                                        <span
                                                            className="dashboard-notification-card-title"
                                                            style={{
                                                                fontWeight: item.isRead ? 600 : 800,
                                                                color: item.isRead ? '#475569' : '#0f172a'
                                                            }}
                                                        >
                                                            {item.title}
                                                        </span>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                                        <span className="dashboard-notification-card-time">{item.time}</span>
                                                        {!item.isRead && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleInlineMarkRead(e, item)}
                                                                title="Mark as read"
                                                                style={{
                                                                    background: 'none',
                                                                    border: 'none',
                                                                    cursor: 'pointer',
                                                                    padding: 0,
                                                                    color: '#94a3b8',
                                                                    display: 'flex',
                                                                    alignItems: 'center'
                                                                }}
                                                                onMouseEnter={e => e.currentTarget.style.color = '#10b981'}
                                                                onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
                                                            >
                                                                <BsCheck size={18} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                <p
                                                    className="dashboard-notification-card-msg"
                                                    style={{ color: item.isRead ? '#64748b' : '#334155' }}
                                                >
                                                    {item.message}
                                                </p>
                                                {item.link && (
                                                    <Link
                                                        to={item.link}
                                                        className="dashboard-notification-card-link"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            markAsRead(item.id);
                                                            setIsNotificationOpen(false);
                                                        }}
                                                    >
                                                        <span>{item.linkText || 'View Details'}</span>
                                                        <BsArrowRight size={12} />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Footer */}
                            {notifications.length > 0 && (
                                <div
                                    className="dashboard-notification-footer"
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '10px 16px'
                                    }}
                                >
                                    <Link
                                        to="/inventory"
                                        className="dashboard-notification-footer-link"
                                        onClick={() => setIsNotificationOpen(false)}
                                    >
                                        View inventory alerts
                                    </Link>
                                    {notifications.some(n => n.isRead) && (
                                        <button
                                            type="button"
                                            onClick={clearReadNotifications}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                color: '#94a3b8',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                padding: 0
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                                            onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
                                        >
                                            Clear read
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Profile Trigger Button */}
                <div style={{ position: 'relative' }}>
                    <button
                        type="button"
                        onClick={() => setShowProfileMenu(prev => !prev)}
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

                        {/* Online Status Green Indicator */}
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

                    {/* Profile Dropdown Menu Card (RetailOS Theme) */}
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
                                    width: 270,
                                    background: '#ffffff',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: 14,
                                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                                    overflow: 'hidden',
                                    zIndex: 100,
                                    animation: 'fadeIn 0.15s ease-out',
                                }}
                            >
                                {/* Top Banner Header */}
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
                                            {userName}
                                        </p>
                                        <p style={{ fontSize: 11, color: '#6b7280', margin: '2px 0 5px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {userEmail}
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
                                            {userRole}
                                        </span>
                                    </div>
                                </div>

                                {/* Menu Action Buttons */}
                                <div style={{ padding: '6px 8px' }}>
                                    {/* Profile Option */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowProfileMenu(false);
                                            navigate('/profile');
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
                                        onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
                                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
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
                                        <span>Admin Profile </span>
                                    </button>

                                    {/* Logout Option */}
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
                                        onMouseEnter={e => e.currentTarget.style.background = '#fef2f2'}
                                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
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
            </div>

            {/* Logout Confirmation Modal */}
            <LogoutConfirmModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
                onConfirm={handleLogoutConfirm}
                loading={logoutLoading}
            />
        </header>
    );
};

export default Header;
