import React, { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { BsArrowRepeat, BsBoxArrowRight, BsExclamationTriangleFill, BsShieldLockFill } from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';
import { isAuthenticated as hasValidToken } from '../utils/tokenStorage';
import { getDefaultHomeRoute, syncManagerStoreLockStorage } from '../utils/authSession';
import AuthLoadingScreen from '../components/AuthLoadingScreen';
import AuthSessionErrorScreen from '../components/AuthSessionErrorScreen';

const ManagerGuard = () => {
    const {
        user,
        hydrating,
        isAuthenticated,
        sessionValidated,
        sessionFailureKind,
        authError,
        isManager,
        isAdminOrOwner,
        hasAssignedStore,
        hydrateUser,
        clearAuthSession,
    } = useAuth();

    useEffect(() => {
        if (!hydrating && sessionValidated && isManager) {
            syncManagerStoreLockStorage(user);
        }
    }, [hydrating, sessionValidated, isManager, user]);

    if (!hasValidToken()) {
        return <Navigate to="/login" replace />;
    }

    if (hydrating) {
        return (
            <AuthLoadingScreen
                title="Verifying store manager workspace…"
                subtitle="Loading branch permissions and store scope."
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

    // Block non-manager / non-admin roles (e.g., cashiers) from accessing /manager/*
    if (!isManager && !isAdminOrOwner) {
        return <Navigate to={getDefaultHomeRoute(user)} replace />;
    }

    // Block Managers who do not have an assigned store (store_id === null)
    // Intentionally stops before rendering <Outlet /> so zero store-scoped APIs fire.
    if (isManager && !hasAssignedStore) {
        return (
            <div
                data-testid="manager-no-store-assigned"
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
                    padding: 24,
                }}
            >
                <div
                    style={{
                        maxWidth: 460,
                        width: '100%',
                        background: '#ffffff',
                        borderRadius: 16,
                        border: '1px solid #fecaca',
                        boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.14)',
                        padding: '32px 28px',
                        textAlign: 'center',
                    }}
                >
                    <div
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: 14,
                            background: '#fef2f2',
                            color: '#dc2626',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 16px',
                        }}
                    >
                        <BsExclamationTriangleFill size={26} />
                    </div>
                    <h1 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#0f172a' }}>
                        No Store Assigned — Contact Admin
                    </h1>
                    <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
                        Your Store Manager account does not have an assigned branch (`store_id` is unassigned).
                        Branch operations remain locked until a Tenant Admin assigns your account to a store.
                    </p>

                    {user?.email && (
                        <div
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 12px',
                                borderRadius: 999,
                                background: '#f1f5f9',
                                color: '#334155',
                                fontSize: 12,
                                fontWeight: 600,
                                marginBottom: 18,
                            }}
                        >
                            <BsShieldLockFill size={12} color="#64748b" />
                            {user.email}
                        </div>
                    )}

                    {authError && (
                        <div
                            style={{
                                marginBottom: 16,
                                padding: '8px 12px',
                                borderRadius: 8,
                                background: '#fff7ed',
                                color: '#c2410c',
                                fontSize: 12,
                            }}
                        >
                            {authError}
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            onClick={() => hydrateUser()}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 16px',
                                borderRadius: 8,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            <BsArrowRepeat size={14} /> Refresh Access
                        </button>
                        <button
                            type="button"
                            onClick={clearAuthSession}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                borderRadius: 8,
                                border: 'none',
                                background: '#dc2626',
                                color: '#ffffff',
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            <BsBoxArrowRight size={14} /> Sign Out
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return <Outlet />;
};

export default ManagerGuard;
