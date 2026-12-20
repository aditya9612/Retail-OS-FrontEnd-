import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { BsList, BsX } from 'react-icons/bs';

/**
 * Shared Retail OS Sidebar shell for both Admin and Manager.
 * Guarantees identical width (242px / 68px collapsed / 260px mobile drawer),
 * logo header (58px), navigation scroll region, and footer user card.
 */
export const AppSidebar = ({
    collapsed = false,
    isMobile = false,
    mobileOpen = false,
    onCloseMobile,
    onToggle,
    brandTitle = 'RetailOS',
    roleBadge = null,
    brandIcon = null,
    searchSlot = null,
    sectionLabel = null,
    footerTo = null,
    userName = 'User',
    userInitials = 'U',
    userSubtitle = '',
    userTitle = '',
    className = '',
    ariaLabel = 'Primary Navigation',
    children,
}) => {
    const isEffectiveCollapsed = collapsed && !isMobile;

    const footerContent = (
        <>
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
                {userInitials}
            </div>
            {!isEffectiveCollapsed && (
                <div className="sidebar-footer-admin-details" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0, flex: 1 }}>
                    <span
                        className="sidebar-footer-admin-name"
                        style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: 'var(--ros-text, #0f172a)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            lineHeight: 1.3,
                        }}
                    >
                        {userName}
                    </span>
                    {userSubtitle && (
                        <span
                            className="sidebar-footer-admin-role"
                            style={{
                                fontSize: 10.5,
                                color: 'var(--ros-success, #059669)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 5,
                                fontWeight: 600,
                                lineHeight: 1.2,
                                marginTop: 1,
                            }}
                        >
                            <span
                                style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    background: 'var(--ros-success-bright, #10b981)',
                                    display: 'inline-block',
                                    flexShrink: 0,
                                }}
                            />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {userSubtitle}
                            </span>
                        </span>
                    )}
                </div>
            )}
        </>
    );

    return (
        <aside
            className={`sidebar ${isEffectiveCollapsed ? 'sidebar--collapsed collapsed' : ''} ${isMobile ? 'sidebar--mobile' : ''} ${isMobile && mobileOpen ? 'sidebar--mobile-open mobile-open' : ''} ${className}`.trim()}
            style={{
                width: isMobile
                    ? 'var(--ros-sidebar-mobile-w, 260px)'
                    : isEffectiveCollapsed
                    ? 'var(--ros-sidebar-w-collapsed, 68px)'
                    : 'var(--ros-sidebar-w, 242px)',
            }}
            aria-label={ariaLabel}
            aria-hidden={isMobile && !mobileOpen ? true : undefined}
            inert={isMobile && !mobileOpen ? '' : undefined}
        >
            <div
                className="sidebar-logo"
                style={{
                    cursor: isEffectiveCollapsed && onToggle ? 'pointer' : 'default',
                    justifyContent: isEffectiveCollapsed ? 'center' : 'space-between',
                }}
                onClick={isEffectiveCollapsed && onToggle ? onToggle : undefined}
                title={isEffectiveCollapsed && onToggle ? 'Expand sidebar rail' : undefined}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div className="sidebar-logo-icon">
                        {brandIcon || (
                            <img
                                src="/retailos-logo-transparent.png"
                                alt="RetailOS Logo"
                                className="sidebar-logo-img"
                            />
                        )}
                    </div>
                    {!isEffectiveCollapsed && (
                        <div className="sidebar-brand-wrap">
                            {brandTitle === 'RetailOS' ? (
                                <span className="sidebar-brand" aria-label="RetailOS">
                                    <span className="sidebar-brand-retail">Retail</span>
                                    <span className="sidebar-brand-os">OS</span>
                                </span>
                            ) : (
                                <span className="sidebar-brand">{brandTitle}</span>
                            )}
                            {roleBadge && <span className="sidebar-pro-pill">{roleBadge}</span>}
                        </div>
                    )}
                </div>

                {isMobile && onCloseMobile && (
                    <button
                        type="button"
                        data-ros-drawer-close="true"
                        className="sidebar-mobile-close-btn"
                        onClick={onCloseMobile}
                        title="Close navigation menu"
                        aria-label="Close navigation menu"
                    >
                        <BsX size={18} />
                    </button>
                )}
            </div>

            {!isEffectiveCollapsed && searchSlot}
            {!isEffectiveCollapsed && sectionLabel && (
                <div className="ros-sidebar-section-label">{sectionLabel}</div>
            )}

            <nav className="sidebar-nav custom-scrollbar">
                {children}
            </nav>

            {!isEffectiveCollapsed ? (
                <div className="sidebar-footer">
                    {footerTo ? (
                        <Link
                            to={footerTo}
                            className="sidebar-footer-admin"
                            title={userTitle || userName}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                textDecoration: 'none',
                                overflow: 'hidden',
                                minWidth: 0,
                                width: '100%',
                                flex: 1,
                            }}
                        >
                            {footerContent}
                        </Link>
                    ) : (
                        <div
                            className="sidebar-footer-admin"
                            title={userTitle || userName}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                minWidth: 0,
                                width: '100%',
                            }}
                        >
                            {footerContent}
                        </div>
                    )}
                </div>
            ) : (
                <div
                    style={{
                        padding: '12px 0',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 10,
                        borderTop: '1px solid var(--color-border)',
                        background: '#fafafa',
                    }}
                >
                    {footerTo ? (
                        <Link
                            to={footerTo}
                            title={userTitle || userName}
                            style={{ textDecoration: 'none' }}
                        >
                            {footerContent}
                        </Link>
                    ) : (
                        <div title={userTitle || userName}>{footerContent}</div>
                    )}
                </div>
            )}
        </aside>
    );
};

/**
 * Shared Retail OS Header bar (58px, 3-column grid: left toggle/search | center pill | right actions).
 */
export const AppHeader = ({
    onToggleSidebar,
    toggleId,
    toggleAriaLabel = 'Toggle sidebar',
    toggleTitle = 'Toggle sidebar',
    leftContent = null,
    centerContent = null,
    rightContent = null,
    className = '',
}) => (
    <header className={`pos-header ros-app-header ${className}`.trim()}>
        <div className="ros-header-left">
            <button
                type="button"
                id={toggleId}
                onClick={onToggleSidebar}
                aria-label={toggleAriaLabel}
                title={toggleTitle}
                className="ros-header-toggle-btn"
            >
                <BsList size={20} />
            </button>
            {leftContent}
        </div>

        <div className="ros-header-center">
            {centerContent}
        </div>

        <div className="ros-header-right">
            {rightContent}
        </div>
    </header>
);

/**
 * Unified Retail OS Portal Shell used by both DashboardLayout (Admin) and ManagerLayout (Manager).
 */
export const AppShell = ({
    sidebar,
    header,
    isMobile = false,
    mobileOpen = false,
    onCloseMobile,
    shellClassName = '',
    mainColClassName = '',
    mainClassName = '',
    mainStyle = {},
    modals = null,
    children,
}) => {
    const shellRef = useRef(null);
    const prevFocusRef = useRef(null);
    const wasMobileOpenRef = useRef(false);

    useEffect(() => {
        if (!isMobile || typeof document === 'undefined') {
            wasMobileOpenRef.current = false;
            return undefined;
        }

        if (mobileOpen && !wasMobileOpenRef.current) {
            wasMobileOpenRef.current = true;
            prevFocusRef.current =
                document.activeElement instanceof HTMLElement ? document.activeElement : null;

            const closeBtn = shellRef.current?.querySelector('[data-ros-drawer-close="true"]');
            if (closeBtn instanceof HTMLElement) {
                closeBtn.focus();
            }
        } else if (!mobileOpen && wasMobileOpenRef.current) {
            wasMobileOpenRef.current = false;
            const prevEl = prevFocusRef.current;
            prevFocusRef.current = null;
            if (prevEl && prevEl.isConnected && typeof prevEl.focus === 'function') {
                prevEl.focus();
            } else {
                const toggleBtn = shellRef.current?.querySelector('.ros-header-toggle-btn');
                if (toggleBtn instanceof HTMLElement) {
                    toggleBtn.focus();
                }
            }
        }

        if (!mobileOpen) return undefined;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && onCloseMobile) {
                e.preventDefault();
                onCloseMobile();
            }
        };
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMobile, mobileOpen, onCloseMobile]);

    return (
        <div
            ref={shellRef}
            className={`app-shell dashboard-shell ${shellClassName}`.trim()}
            style={{ background: 'var(--ros-shell-bg, #f5f6fa)' }}
        >
            {isMobile && mobileOpen && (
                <div
                    className="sidebar-mobile-backdrop"
                    onClick={onCloseMobile}
                    aria-hidden="true"
                />
            )}

            {sidebar}

            <div
                className={`dashboard-main-col ${mainColClassName}`.trim()}
                style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            >
                {header}

                <main
                    className={`custom-scrollbar ros-main-scroll ${mainClassName}`.trim()}
                    style={{
                        flex: 1,
                        minHeight: 0,
                        minWidth: 0,
                        overflowY: 'auto',
                        background: 'var(--ros-page-bg, #f8fafc)',
                        ...mainStyle,
                    }}
                >
                    {children}
                </main>
            </div>

            {modals}
        </div>
    );
};

export default AppShell;
