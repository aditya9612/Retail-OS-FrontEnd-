import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { isAuthenticated as hasValidToken } from '../utils/tokenStorage';
import { useAuth } from '../context/AuthContext';
import { getDefaultHomeRoute } from '../utils/authSession';
import AuthLoadingScreen from './AuthLoadingScreen';
import AuthSessionErrorScreen from './AuthSessionErrorScreen';

const ProtectedRoute = () => {
    const {
        user,
        isAuthenticated,
        sessionValidated,
        sessionFailureKind,
        authError,
        isManager,
        hydrating,
        hydrateUser,
        clearAuthSession,
    } = useAuth();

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
        if (sessionFailureKind === 'network' || sessionFailureKind === 'forbidden') {
            return (
                <AuthSessionErrorScreen
                    kind={sessionFailureKind}
                    message={authError}
                    onRetry={() => hydrateUser()}
                    onSignOut={clearAuthSession}
                />
            );
        }
        return <Navigate to="/login" replace />;
    }

    // Store Managers use the isolated /manager/* portal instead of Admin/Cashier root routes
    if (isManager) {
        return <Navigate to={getDefaultHomeRoute(user)} replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;
