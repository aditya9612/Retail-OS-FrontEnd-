import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDefaultHomeRoute } from '../utils/authSession';
import AuthLoadingScreen from './AuthLoadingScreen';

const GuestRoute = ({ children }) => {
    const { user, hydrating, isAuthenticated, sessionValidated } = useAuth();

    if (hydrating) {
        return (
            <AuthLoadingScreen
                title="Verifying session…"
                subtitle="Checking your authentication status before continuing."
            />
        );
    }

    if (isAuthenticated && sessionValidated && user) {
        return <Navigate to={getDefaultHomeRoute(user)} replace />;
    }

    return children;
};

export default GuestRoute;

