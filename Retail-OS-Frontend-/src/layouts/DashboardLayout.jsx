import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, { NO_COLLAPSE_ROUTES } from '../components/Sidebar';
import Header from '../components/Header';

const DashboardLayout = () => {
    const location = useLocation();
    const currentPath = location.pathname;

    const isNoCollapseModule = NO_COLLAPSE_ROUTES.some(r =>
        currentPath === r || currentPath.startsWith(r + '/')
    );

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

    const effectiveCollapsed = isMobileViewport ? false : (isNoCollapseModule ? false : sidebarCollapsed);
    const handleToggleSidebar = () => {
        if (isMobileViewport) {
            setMobileSidebarOpen(prev => !prev);
            return;
        }
        if (!isNoCollapseModule) {
            setSidebarCollapsed(prev => !prev);
        }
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
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

export default DashboardLayout;
