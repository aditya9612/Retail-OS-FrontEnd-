import React, { useState, useEffect } from 'react';
import { Outlet, useLocation, Navigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import { useStore } from '../context/StoreContext';

const DashboardLayout = () => {
    const location = useLocation();
    const currentPath = location.pathname;
    const { selectedStoreId, storeWarningOpen, openStoreWarning, closeStoreWarning } = useStore();
    const isDashboardRoute = currentPath === '/dashboard' || currentPath === '/';
    const isBlockedByMissingStore = !isDashboardRoute && !selectedStoreId;

    useEffect(() => {
        if (isBlockedByMissingStore) {
            openStoreWarning();
        }
    }, [isBlockedByMissingStore, openStoreWarning]);

    const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
        typeof window !== 'undefined' && currentPath === '/billing' && window.innerWidth <= 1280 && window.innerWidth > 1024
    );
    const [isMobileViewport, setIsMobileViewport] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth <= 1024 : false
    );
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mobileMql = window.matchMedia('(max-width: 1024px)');
        const compactBillingMql = window.matchMedia('(max-width: 1280px)');
        const updateViewport = () => {
            setIsMobileViewport(mobileMql.matches);
            if (!mobileMql.matches) {
                setMobileSidebarOpen(false);
            }
            if (currentPath === '/billing' && !mobileMql.matches) {
                setSidebarCollapsed(compactBillingMql.matches);
            }
        };
        updateViewport();
        if (mobileMql.addEventListener) {
            mobileMql.addEventListener('change', updateViewport);
            compactBillingMql.addEventListener('change', updateViewport);
            return () => {
                mobileMql.removeEventListener('change', updateViewport);
                compactBillingMql.removeEventListener('change', updateViewport);
            };
        }
        mobileMql.addListener(updateViewport);
        compactBillingMql.addListener(updateViewport);
        return () => {
            mobileMql.removeListener(updateViewport);
            compactBillingMql.removeListener(updateViewport);
        };
    }, [currentPath]);

    useEffect(() => {
        setMobileSidebarOpen(false);
    }, [currentPath]);

    const effectiveCollapsed = isMobileViewport ? false : sidebarCollapsed;
    const handleToggleSidebar = () => {
        if (isMobileViewport) {
            setMobileSidebarOpen(prev => !prev);
            return;
        }
        setSidebarCollapsed(prev => !prev);
    };

    return (
        <div className="dashboard-shell" style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-bg)' }}>
            {isMobileViewport && mobileSidebarOpen && (
                <div
                    className="sidebar-mobile-backdrop"
                    onClick={() => setMobileSidebarOpen(false)}
                    aria-hidden="true"
                />
            )}
            <Sidebar
                collapsed={effectiveCollapsed}
                onToggle={handleToggleSidebar}
                isMobile={isMobileViewport}
                mobileOpen={mobileSidebarOpen}
                onCloseMobile={() => setMobileSidebarOpen(false)}
            />
            <div className="dashboard-main-col" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
                <Header
                    sidebarCollapsed={isMobileViewport ? !mobileSidebarOpen : effectiveCollapsed}
                    onToggleSidebar={handleToggleSidebar}
                />
                <main
                    style={{
                        flex: 1,
                        minHeight: 0,
                        minWidth: 0,
                        overflowY: currentPath === '/billing' ? 'hidden' : 'auto',
                    }}
                    className="custom-scrollbar"
                >
                    {isBlockedByMissingStore ? <Navigate to="/dashboard" replace /> : <Outlet key={selectedStoreId || 'all'} />}
                </main>
            </div>

            {storeWarningOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="store-warning-title"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 9999,
                        backgroundColor: 'rgba(15, 23, 42, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                    }}
                >
                    <div
                        style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '12px',
                            maxWidth: '420px',
                            width: '100%',
                            padding: '24px',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                            border: '1px solid #e2e8f0',
                        }}
                    >
                        <h3
                            id="store-warning-title"
                            style={{
                                margin: '0 0 8px 0',
                                fontSize: '18px',
                                fontWeight: 600,
                                color: '#0f172a',
                            }}
                        >
                            Store Selection Required
                        </h3>
                        <p
                            style={{
                                margin: '0 0 20px 0',
                                fontSize: '14px',
                                lineHeight: 1.5,
                                color: '#475569',
                            }}
                        >
                            Please select a store first to access this module.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                onClick={closeStoreWarning}
                                style={{
                                    padding: '8px 20px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: '#2563eb',
                                    color: '#ffffff',
                                    fontSize: '14px',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                }}
                            >
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DashboardLayout;
