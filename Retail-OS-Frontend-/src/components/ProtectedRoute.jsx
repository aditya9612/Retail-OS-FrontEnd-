import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { isAuthenticated as hasValidToken } from '../utils/tokenStorage';
import { useAuth } from '../context/AuthContext';
import AuthLoadingScreen from './AuthLoadingScreen';

const ProtectedRoute = () => {
    const { user, isAuthenticated, sessionValidated, isManager, hydrating } = useAuth();

    if (!hasValidToken()) {
        return <Navigate to="/login" replace />;
    }

    // Hold rendering protected routes until /users/me confirms token validity and user role
    if (hydrating) {
        return (
            <AuthLoadingScreen
                title="Validating session…"
                subtitle="Verifying your account access and role permissions."
            />
        );
    }

    if (!isAuthenticated || !sessionValidated || !user) {
        return <Navigate to="/login" replace />;
    }

    // Store Managers use the isolated /manager/* portal instead of Admin/Cashier root routes
    if (isManager) {
        return <Navigate to="/manager/dashboard" replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;
