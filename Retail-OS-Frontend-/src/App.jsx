import React from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
    BrowserRouter as Router,
    Routes,
    Route,
    Navigate,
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
import ManagerApprovalsPage from './features/manager/approvals/ManagerApprovalsPage';
import ManagerInventoryPage from './features/manager/inventory/ManagerInventoryPage';
import ManagerSalesPage from './features/manager/sales/ManagerSalesPage';
import ManagerStaffPage from './features/manager/staff/ManagerStaffPage';
import ManagerFinancePage from './features/manager/finance/ManagerFinancePage';
import ManagerCustomersPage from './features/manager/customers/ManagerCustomersPage';
import ManagerReportsPage from './features/manager/reports/ManagerReportsPage';
import SmsPage from './pages/Communication/SmsPage';

const ManagerDefaultRedirect = () => {
    const { hasAnyPermission } = useAuth();
    return <Navigate to={getFirstPermittedManagerRoute(hasAnyPermission)} replace />;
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
                        <Route
                            path="approvals"
                            element={
                                <ManagerPermissionRoute anyOf={['billing:refund', 'inventory:update']}>
                                    <ManagerApprovalsPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="inventory"
                            element={
                                <ManagerPermissionRoute anyOf={['inventory:read', 'grn:read']}>
                                    <ManagerInventoryPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="sales"
                            element={
                                <ManagerPermissionRoute anyOf={['sales:read', 'orders:read', 'invoices:read']}>
                                    <ManagerSalesPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="staff"
                            element={
                                <ManagerPermissionRoute anyOf={['users:read']}>
                                    <ManagerStaffPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="finance"
                            element={
                                <ManagerPermissionRoute anyOf={['store_expenses:read', 'stores:read', 'store_targets:read']}>
                                    <ManagerFinancePage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="customers"
                            element={
                                <ManagerPermissionRoute anyOf={['customers:read', 'reviews:read']}>
                                    <ManagerCustomersPage />
                                </ManagerPermissionRoute>
                            }
                        />
                        <Route
                            path="reports"
                            element={
                                <ManagerPermissionRoute anyOf={['reports:read', 'analytics:read']}>
                                    <ManagerReportsPage />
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
                        <Route path="/whatsapp/campaigns" element={<WhatsAppCampaignsPage />} />
                        <Route path="/whatsapp/chat" element={<WhatsAppChatPage />} />
                        <Route path="/communication/sms" element={<SmsPage />} />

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