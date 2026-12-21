import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isAuthenticated as hasValidToken } from '../utils/tokenStorage';
import { getDefaultHomeRoute } from '../utils/authSession';
import AuthLoadingScreen from './AuthLoadingScreen';
import AuthSessionErrorScreen from './AuthSessionErrorScreen';

const RootRoute = () => {
    const {
        user,
        hydrating,
        isAuthenticated,
        sessionValidated,
        sessionFailureKind,
        authError,
        hydrateUser,
        clearAuthSession,
    } = useAuth();

    if (!hasValidToken()) {
        return <Navigate to="/login" replace />;
    }

    if (hydrating) {
        return (
            <AuthLoadingScreen
                title="Verifying session…"
                subtitle="Validating your account and permissions before continuing."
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

    return <Navigate to={getDefaultHomeRoute(user)} replace />;
};

export default RootRoute;
