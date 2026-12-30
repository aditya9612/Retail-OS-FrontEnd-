import React from 'react';
import WhatsAppWorkspace from './pages/WhatsApp/WhatsAppWorkspace';
import SmsWorkspace from './pages/SMS/SmsWorkspace';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
    BrowserRouter as Router,
    Routes,
    Route,
    Navigate,
    useSearchParams,
} from 'react-router-dom';

import { NotificationProvider } from './context/NotificationContext';
import { StoreProvider } from './context/StoreContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getDefaultHomeRoute } from './utils/authSession';
import { getFirstPermittedManagerRoute } from './layouts/ManagerSidebar';
import DashboardLayout from './layouts/DashboardLayout';

// Core Pages
import Dashboard from './pages/Dashboard';
import Billing from './pages/Billing';
import BillingManagement from './pages/BillingManagement';
import GSTManagement from './pages/GSTManagement';

import Products from './pages/Products';
import Supplier from './pages/Supplier';
import Inventory from './pages/Inventory';
import CategoryManagement from './pages/Categories/CategoryManagement';
import Purchases from './pages/Purchases';
import Customers from './pages/Customers';
import Stores from './pages/Stores';
import UserManagement from './pages/Stores/UserManagement';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import PrinterSettings from './pages/Settings/PrinterSettings';
import Profile from './pages/Profile';
import LowStockAlerts from './pages/LowStockAlerts';
import PurchaseOrderReturns from './pages/PurchaseOrderReturns';

// E-Commerce Pages
import ECommerceDashboard from './pages/ECommerce/ECommerceDashboard';
import StoreManagement from './pages/ECommerce/StoreManagement';
import OrderManagement from './pages/ECommerce/OrderManagement';
import CouponManagement from './pages/ECommerce/CouponManagement';
import DeliveryManagement from './pages/ECommerce/DeliveryManagement';
import ProductCatalog from './pages/ECommerce/ProductCatalog';
import ReviewManagement from './pages/ECommerce/ReviewManagement';
import ReturnManagement from './pages/ECommerce/ReturnManagement';

// New Retail-OS Modules
import {
    ReturnsRefundsPage,
    CreditNotesPage,
    BillingPaymentsPage,
    BarcodePage,
    WarehousesPage,
    GRNPage,
    PurchaseReturnsPage,
    StoreTransfersPage,
    CustomerLoyaltyPage,
    RolesPermissionsPage,
    WhatsAppCampaignsPage,
    WhatsAppChatPage,
    AIInsightsPage,
    IntegrationsPage,
    DevicesPage,
} from './pages/RetailModules';

import Login from './pages/Login';
import Register from './pages/Register';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import RootRoute from './components/RootRoute';
import ErrorBoundary from './components/ErrorBoundary';
import ManagerGuard from './routes/ManagerGuard';
import ManagerPermissionRoute from './routes/ManagerPermissionRoute';
import ManagerLayout from './layouts/ManagerLayout';
import ManagerDashboardPage from './features/manager/dashboard/ManagerDashboardPage';
import ManagerShiftsPage from './features/manager/shifts/ManagerShiftsPage';
import ManagerPendingRefundsPage from './features/manager/approvals/ManagerPendingRefundsPage';
import ManagerOrderReturnsPage from './features/manager/approvals/ManagerOrderReturnsPage';
import ManagerPendingTransfersPage from './features/manager/approvals/ManagerPendingTransfersPage';
import ManagerInvoicesPage from './features/manager/sales/ManagerInvoicesPage';
import ManagerOrdersPage from './features/manager/sales/ManagerOrdersPage';
import ManagerPosSalesPage from './features/manager/sales/ManagerPosSalesPage';
import ManagerHeldCartsPage from './features/manager/sales/ManagerHeldCartsPage';
import ManagerCreditNotesPage from './features/manager/sales/ManagerCreditNotesPage';
import ManagerBranchStockPage from './features/manager/inventory/ManagerBranchStockPage';
import ManagerLowStockPage from './features/manager/inventory/ManagerLowStockPage';
import ManagerExpiringBatchesPage from './features/manager/inventory/ManagerExpiringBatchesPage';
import ManagerStockMovementsPage from './features/manager/inventory/ManagerStockMovementsPage';
import ManagerGrnReceivingPage from './features/manager/inventory/ManagerGrnReceivingPage';
import ManagerStoreTransfersPage from './features/manager/inventory/ManagerStoreTransfersPage';
import ManagerStaffDirectoryPage from './features/manager/staff/ManagerStaffDirectoryPage';
import ManagerStaffAttendancePage from './features/manager/staff/ManagerStaffAttendancePage';
import ManagerShiftRostersPage from './features/manager/staff/ManagerShiftRostersPage';
import ManagerStoreCustomersPage from './features/manager/customers/ManagerStoreCustomersPage';
import ManagerBranchCouponsPage from './features/manager/customers/ManagerBranchCouponsPage';
import ManagerCustomerReviewsPage from './features/manager/customers/ManagerCustomerReviewsPage';
import ManagerStoreExpensesPage from './features/manager/finance/ManagerStoreExpensesPage';
import ManagerTargetsPage from './features/manager/finance/ManagerTargetsPage';
import ManagerEodHistoryPage from './features/manager/finance/ManagerEodHistoryPage';
import ManagerBranchReportsPage from './features/manager/reports/ManagerBranchReportsPage';
import ManagerCashierPerformancePage from './features/manager/reports/ManagerCashierPerformancePage';
import ManagerAuditLogsPage from './features/manager/reports/ManagerAuditLogsPage';

const ManagerDefaultRedirect = () => {
    const { hasAnyPermission } = useAuth();
    return <Navigate to={getFirstPermittedManagerRoute(hasAnyPermission)} replace />;
};

const ManagerLegacyTabRedirect = ({ routes = [] }) => {
    const [searchParams] = useSearchParams();
    const { hasAnyPermission } = useAuth();
    const tab = searchParams.get('tab') || '';
    const canAccess = (item) => !item.anyOf?.length || hasAnyPermission(item.anyOf);

    const exact = tab ? routes.find((r) => r.tab === tab && canAccess(r)) : null;
    const firstPermitted = routes.find(canAccess);
    const target = exact?.to || firstPermitted?.to || '/manager/profile';
    return <Navigate to={target} replace />;
};

const AdminOnlyRolesRoute = ({ children }) => {
    const { isAdminOrOwner, user } = useAuth();
    if (!isAdminOrOwner) {
        return <Navigate to={getDefaultHomeRoute(user)} replace />;
    }
    return children;
};

function App() {
    return (
        <ErrorBoundary>
            <Router>
                <AuthProvider>
                <StoreProvider>
                <NotificationProvider>
                    <Routes>

                {/* Login page */}
                <Route
                    path="/login"
                    element={
                        <GuestRoute>
                            <Login />
                        </GuestRoute>
                    }
                />

                {/* Register page */}
                <Route
                    path="/register"
                    element={
                        <GuestRoute>
                            <Register />
                        </GuestRoute>
                    }
                />

                {/* Isolated Store Manager Portal routes (/manager/*) */}
                <Route path="/manager" element={<ManagerGuard />}>
                    <Route element={<ManagerLayout />}>
                        <Route index element={<ManagerDefaultRedirect />} />
                        <Route
                            path="dashboard"
                            element={
                                <ManagerPermissionRoute anyOf={['dashboard:read', 'dashboard:view']}>
                                    <ManagerDashboardPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="shifts"
                            element={
                                <ManagerPermissionRoute anyOf={['pos:shift_manage']}>
                                    <ManagerShiftsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        {/* APPROVALS QUEUE */}
                        <Route
                            path="approvals"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'refunds', to: '/manager/approvals/refunds', anyOf: ['billing:refund'] },
                                        { tab: 'returns', to: '/manager/approvals/returns', anyOf: ['billing:refund'] },
                                        { tab: 'transfers', to: '/manager/approvals/transfers', anyOf: ['inventory:update'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="approvals/refunds"
                            element={
                                <ManagerPermissionRoute anyOf={['billing:refund']}>
                                    <ManagerPendingRefundsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="approvals/returns"
                            element={
                                <ManagerPermissionRoute anyOf={['billing:refund']}>
                                    <ManagerOrderReturnsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="approvals/transfers"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:update']}>
                                    <ManagerPendingTransfersPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* SALES & INVOICES */}
                        <Route
                            path="sales"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'invoices', to: '/manager/sales/invoices', anyOf: ['invoices:read', 'sales:read'] },
                                        { tab: 'orders', to: '/manager/sales/orders', anyOf: ['orders:read', 'sales:read'] },
                                        { tab: 'sales', to: '/manager/sales/void', anyOf: ['sales:read'] },
                                        { tab: 'held', to: '/manager/sales/held', anyOf: ['sales:read', 'billing:read', 'billing:write'] },
                                        { tab: 'credit_notes', to: '/manager/sales/credit-notes', anyOf: ['credit_notes:read', 'billing:refund', 'invoices:read', 'sales:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="sales/invoices"
                            element={
                                <ManagerPermissionRoute anyOf={['invoices:read', 'sales:read']}>
                                    <ManagerInvoicesPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="sales/orders"
                            element={
                                <ManagerPermissionRoute anyOf={['orders:read', 'sales:read']}>
                                    <ManagerOrdersPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="sales/void"
                            element={
                                <ManagerPermissionRoute anyOf={['sales:read']}>
                                    <ManagerPosSalesPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="sales/held"
                            element={
                                <ManagerPermissionRoute anyOf={['sales:read', 'billing:read', 'billing:write']}>
                                    <ManagerHeldCartsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="sales/credit-notes"
                            element={
                                <ManagerPermissionRoute anyOf={['credit_notes:read', 'billing:refund', 'invoices:read', 'sales:read']}>
                                    <ManagerCreditNotesPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* INVENTORY & GRN */}
                        <Route
                            path="inventory"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'stock', to: '/manager/inventory/stock', anyOf: ['inventory:read'] },
                                        { tab: 'low', to: '/manager/inventory/low-stock', anyOf: ['inventory:read'] },
                                        { tab: 'expiry', to: '/manager/inventory/expiring', anyOf: ['inventory:read', 'batches:read'] },
                                        { tab: 'movements', to: '/manager/inventory/movements', anyOf: ['inventory:read'] },
                                        { tab: 'grn', to: '/manager/inventory/grn', anyOf: ['grn:read', 'inventory:read'] },
                                        { tab: 'transfers', to: '/manager/inventory/transfers', anyOf: ['inventory:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="inventory/stock"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read']}>
                                    <ManagerBranchStockPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory/low-stock"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read']}>
                                    <ManagerLowStockPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory/expiring"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read', 'batches:read']}>
                                    <ManagerExpiringBatchesPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory/movements"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read']}>
                                    <ManagerStockMovementsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory/grn"
                            element={
                                <ManagerPermissionRoute anyOf={['grn:read', 'inventory:read']}>
                                    <ManagerGrnReceivingPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory/transfers"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read']}>
                                    <ManagerStoreTransfersPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* BRANCH STAFF */}
                        <Route
                            path="staff"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'directory', to: '/manager/staff/directory', anyOf: ['users:read'] },
                                        { tab: 'attendance', to: '/manager/staff/attendance', anyOf: ['users:read'] },
                                        { tab: 'rosters', to: '/manager/staff/rosters', anyOf: ['users:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="staff/directory"
                            element={
                                <ManagerPermissionRoute anyOf={['users:read']}>
                                    <ManagerStaffDirectoryPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="staff/attendance"
                            element={
                                <ManagerPermissionRoute anyOf={['users:read']}>
                                    <ManagerStaffAttendancePage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="staff/rosters"
                            element={
                                <ManagerPermissionRoute anyOf={['users:read']}>
                                    <ManagerShiftRostersPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* CUSTOMERS & REVIEWS */}
                        <Route
                            path="customers"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'customers', to: '/manager/customers/list', anyOf: ['customers:read'] },
                                        { tab: 'coupons', to: '/manager/customers/coupons', anyOf: ['customers:read', 'coupons:read'] },
                                        { tab: 'reviews', to: '/manager/customers/reviews', anyOf: ['reviews:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="customers/list"
                            element={
                                <ManagerPermissionRoute anyOf={['customers:read']}>
                                    <ManagerStoreCustomersPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="customers/coupons"
                            element={
                                <ManagerPermissionRoute anyOf={['customers:read', 'coupons:read']}>
                                    <ManagerBranchCouponsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="customers/reviews"
                            element={
                                <ManagerPermissionRoute anyOf={['reviews:read']}>
                                    <ManagerCustomerReviewsPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* EXPENSES, TARGETS & EOD */}
                        <Route
                            path="finance"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'expenses', to: '/manager/finance/expenses', anyOf: ['store_expenses:read'] },
                                        { tab: 'targets', to: '/manager/finance/targets', anyOf: ['store_targets:read', 'stores:read'] },
                                        { tab: 'eod', to: '/manager/finance/eod', anyOf: ['store_expenses:read', 'stores:read', 'store_targets:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="finance/expenses"
                            element={
                                <ManagerPermissionRoute anyOf={['store_expenses:read']}>
                                    <ManagerStoreExpensesPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="finance/targets"
                            element={
                                <ManagerPermissionRoute anyOf={['store_targets:read', 'stores:read']}>
                                    <ManagerTargetsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="finance/eod"
                            element={
                                <ManagerPermissionRoute anyOf={['store_expenses:read', 'stores:read', 'store_targets:read']}>
                                    <ManagerEodHistoryPage />
                                </ManagerPermissionRoute>
                            }
                        />

                        {/* REPORTS & AUDIT */}
                        <Route
                            path="reports"
                            element={
                                <ManagerLegacyTabRedirect
                                    routes={[
                                        { tab: 'reports', to: '/manager/reports/branch', anyOf: ['reports:read', 'analytics:read'] },
                                        { tab: 'cashier', to: '/manager/reports/cashier', anyOf: ['reports:read', 'analytics:read'] },
                                        { tab: 'audit', to: '/manager/reports/audit', anyOf: ['reports:read', 'analytics:read'] },
                                    ]}
                                />
                            }
                        />
                        <Route
                            path="reports/branch"
                            element={
                                <ManagerPermissionRoute anyOf={['reports:read', 'analytics:read']}>
                                    <ManagerBranchReportsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="reports/cashier"
                            element={
                                <ManagerPermissionRoute anyOf={['reports:read', 'analytics:read']}>
                                    <ManagerCashierPerformancePage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="reports/audit"
                            element={
                                <ManagerPermissionRoute anyOf={['reports:read', 'analytics:read']}>
                                    <ManagerAuditLogsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route path="profile" element={<Profile />} />
                        <Route path="*" element={<ManagerDefaultRedirect />} />
                    </Route>
                </Route>

                {/* Protected dashboard routes */}
                <Route element={<ProtectedRoute />}>
                    <Route element={<DashboardLayout />}>

                        {/* 1. OVERVIEW & PROFILE */}
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/profile" element={<Profile />} />

                        {/* 2. BILLING & GST */}
                        <Route path="/billing" element={<Billing />} />
                        <Route path="/invoices" element={<BillingManagement />} />
                        <Route path="/billing-management" element={<BillingManagement />} />
                        <Route path="/orders" element={<BillingManagement />} />
                        <Route path="/orders/:id" element={<BillingManagement />} />
                        <Route path="/billing/returns" element={<ReturnsRefundsPage />} />
                        <Route path="/billing/credit-notes" element={<CreditNotesPage />} />
                        <Route path="/credit-notes" element={<CreditNotesPage />} />
                        <Route path="/gst-management" element={<GSTManagement />} />
                        <Route path="/billing/payments" element={<BillingPaymentsPage />} />

                        {/* 3. PRODUCTS */}
                        <Route path="/products" element={<Products />} />
                        <Route path="/products/barcode" element={<BarcodePage />} />
                        <Route path="/categories" element={<CategoryManagement />} />

                        {/* 4. INVENTORY */}
                        <Route path="/inventory" element={<Inventory />} />
                        <Route path="/inventory/dashboard" element={<Inventory />} />
                        <Route path="/inventory/stock" element={<Inventory />} />
                        <Route path="/inventory/warehouses" element={<WarehousesPage />} />
                        <Route path="/purchases" element={<Purchases />} />
                        <Route path="/suppliers" element={<Supplier />} />
                        <Route path="/inventory/suppliers" element={<Supplier />} />
                        <Route path="/inventory/grn" element={<GRNPage />} />
                        <Route path="/inventory/purchase-returns" element={<PurchaseOrderReturns />} />
                        <Route path="/purchase-order-returns" element={<PurchaseOrderReturns />} />
                        <Route path="/inventory/store-transfers" element={<StoreTransfersPage />} />
                        <Route path="/low-stock-alerts" element={<LowStockAlerts />} />
                        <Route path="/returns" element={<PurchaseOrderReturns />} />

                        {/* 5. CUSTOMERS */}
                        <Route path="/customers" element={<Customers />} />
                        <Route path="/customers/loyalty" element={<CustomerLoyaltyPage />} />

                        {/* 6. E-COMMERCE */}
                        <Route path="/ecommerce" element={<ECommerceDashboard />} />
                        <Route path="/ecommerce/store" element={<StoreManagement />} />
                        <Route path="/ecommerce/products" element={<ProductCatalog />} />
                        <Route path="/ecommerce/orders" element={<OrderManagement />} />
                        <Route path="/ecommerce/coupons" element={<CouponManagement />} />
                        <Route path="/ecommerce/delivery" element={<DeliveryManagement />} />
                        <Route path="/ecommerce/reviews" element={<ReviewManagement />} />
                        <Route path="/ecommerce/returns" element={<ReturnManagement />} />

                        {/* 8. MULTI-STORE */}
                        <Route path="/stores" element={<Stores />} />
                        <Route path="/staff" element={<Stores />} />
                        <Route path="/stores/users" element={<UserManagement />} />
                        <Route path="/user-management" element={<UserManagement />} />
                        <Route path="/stores/targets" element={<Stores />} />
                        <Route
                            path="/roles-permissions"
                            element={
                                <AdminOnlyRolesRoute>
                                    <RolesPermissionsPage />
                                </AdminOnlyRolesRoute>
                            }
                        />

                        {/* 9. COMMUNICATION CHANNELS */}
                        {/* 9. WHATSAPP */}
                        <Route path="/sms" element={<SmsWorkspace />} />
                        <Route path="/whatsapp/tools" element={<WhatsAppWorkspace />} />
                        <Route path="/whatsapp/campaigns" element={<WhatsAppCampaignsPage />} />
                        <Route path="/whatsapp/chat" element={<WhatsAppChatPage />} />
                        <Route path="/communication/sms" element={<SmsWorkspace />} />

                        {/* 10. ANALYTICS */}
                        <Route path="/reports" element={<Reports />} />
                        <Route path="/analytics/ai-insights" element={<AIInsightsPage />} />

                        {/* 11. SETTINGS */}
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/settings/business" element={<Settings />} />
                        <Route path="/settings/integrations" element={<IntegrationsPage />} />
                        <Route path="/settings/devices" element={<PrinterSettings />} />

                    </Route>
                </Route>

                {/* Default root */}
                <Route
                    path="/"
                    element={<RootRoute />}
                />

                {/* Unknown routes resolve through RootRoute (login if unauthenticated, role landing page if validated) */}
                <Route
                    path="*"
                    element={<RootRoute />}
                />

                </Routes>
                <ToastContainer
                    position="top-right"
                    autoClose={3000}
                    hideProgressBar={false}
                    newestOnTop
                    closeOnClick
                    pauseOnFocusLoss={false}
                    pauseOnHover
                    theme="colored"
                />
            </NotificationProvider>
            </StoreProvider>
            </AuthProvider>
        </Router>
        </ErrorBoundary>
    );
}

export default App;
