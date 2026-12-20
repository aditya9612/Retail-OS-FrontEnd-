import React, { useState, useEffect } from 'react';
import { Outlet, useLocation, Navigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import { AppShell } from '../components/ui';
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

    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window === 'undefined') return false;
        if (window.innerWidth >= 768 && window.innerWidth < 1024) return true;
        return currentPath === '/billing' && window.innerWidth <= 1280 && window.innerWidth >= 1024;
    });
    const [isMobileViewport, setIsMobileViewport] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 768 : false
    );
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mobileMql = window.matchMedia('(max-width: 767px)');
        const tabletMql = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
        const compactBillingMql = window.matchMedia('(max-width: 1280px)');
        const updateViewport = () => {
            setIsMobileViewport(mobileMql.matches);
            if (!mobileMql.matches) {
                setMobileSidebarOpen(false);
            }
            if (tabletMql.matches) {
                setSidebarCollapsed(true);
            } else if (!mobileMql.matches) {
                setSidebarCollapsed(currentPath === '/billing' ? compactBillingMql.matches : false);
            }
        };
        updateViewport();
        if (mobileMql.addEventListener) {
            mobileMql.addEventListener('change', updateViewport);
            tabletMql.addEventListener('change', updateViewport);
            compactBillingMql.addEventListener('change', updateViewport);
            return () => {
                mobileMql.removeEventListener('change', updateViewport);
                tabletMql.removeEventListener('change', updateViewport);
                compactBillingMql.removeEventListener('change', updateViewport);
            };
        }
        mobileMql.addListener(updateViewport);
        tabletMql.addListener(updateViewport);
        compactBillingMql.addListener(updateViewport);
        return () => {
            mobileMql.removeListener(updateViewport);
            tabletMql.removeListener(updateViewport);
            compactBillingMql.removeListener(updateViewport);
        };
    }, [currentPath]);

    useEffect(() => {
        setMobileSidebarOpen(false);
    }, [currentPath]);

    const effectiveCollapsed = isMobileViewport ? false : sidebarCollapsed;
    const handleToggleSidebar = () => {
        if (isMobileViewport) {
            setMobileSidebarOpen((prev) => !prev);
            return;
        }
        setSidebarCollapsed((prev) => !prev);
    };

    return (
        <AppShell
            isMobile={isMobileViewport}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            mainStyle={{
                overflowY: currentPath === '/billing' ? 'hidden' : 'auto',
            }}
            sidebar={
                <Sidebar
                    collapsed={effectiveCollapsed}
                    onToggle={handleToggleSidebar}
                    isMobile={isMobileViewport}
                    mobileOpen={mobileSidebarOpen}
                    onCloseMobile={() => setMobileSidebarOpen(false)}
                />
            }
            header={
                <Header
                    sidebarCollapsed={isMobileViewport ? !mobileSidebarOpen : effectiveCollapsed}
                    onToggleSidebar={handleToggleSidebar}
                />
            }
            modals={
                storeWarningOpen && (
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
                )
            }
        >
            {isBlockedByMissingStore ? <Navigate to="/dashboard" replace /> : <Outlet key={selectedStoreId || 'all'} />}
        </AppShell>
    );
};

export default DashboardLayout;
