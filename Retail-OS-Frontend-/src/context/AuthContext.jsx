import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentUser } from '../services/user';
import { auth as authApi, logoutUser } from '../services/auth';
import { isAuthenticated as hasValidToken } from '../utils/tokenStorage';
import {
    clearClientSession,
    getStoredUser,
    getUserPermissions,
    getUserRoleName,
    hasUserPermission,
    hasValidStoreId,
    isAdminOrOwnerRole,
    isManagerRole,
    isSessionVerified,
    normalizeAuthenticatedUser,
    setStoredUser,
    syncManagerStoreLockStorage,
} from '../utils/authSession';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(() => (hasValidToken() ? getStoredUser() : null));
    const [hydrating, setHydrating] = useState(() => hasValidToken());
    const [sessionValidated, setSessionValidated] = useState(false);
    const [sessionFailureKind, setSessionFailureKind] = useState(null); // null | 'network' | 'forbidden'
    const [authError, setAuthError] = useState('');
    const inFlightHydrationRef = useRef(null);
    const inFlightLogoutRef = useRef(null);

    const applyAuthenticatedUser = useCallback((rawUser, { preserveExisting = false } = {}) => {
        const existing = preserveExisting ? getStoredUser() : null;
        const normalized = normalizeAuthenticatedUser(rawUser, existing);
        if (isManagerRole(normalized)) {
            syncManagerStoreLockStorage(normalized);
        }
        setStoredUser(normalized, { markVerified: true, broadcast: true });
        setUser(normalized);
        setSessionValidated(true);
        setSessionFailureKind(null);
        setAuthError('');
        return normalized;
    }, []);

    const clearAuthSession = useCallback(async () => {
        if (inFlightLogoutRef.current) {
            return inFlightLogoutRef.current;
        }
        const promise = (async () => {
            try {
                await logoutUser();
            } catch {
                clearClientSession({ broadcast: true });
            }
            setUser(null);
            setSessionValidated(false);
            setSessionFailureKind(null);
            setHydrating(false);
            setAuthError('');
        })().finally(() => {
            inFlightLogoutRef.current = null;
        });

        inFlightLogoutRef.current = promise;
        return promise;
    }, []);

    /**
     * Hydrate & validate authenticated profile from GET /api/v1/users/me, preserving
     * exact store_id (including null) and role.permissions[].
     */
    const hydrateUser = useCallback(async ({ silent = false } = {}) => {
        if (!hasValidToken()) {
            clearClientSession({ broadcast: false });
            setUser(null);
            setSessionValidated(false);
            setSessionFailureKind(null);
            setHydrating(false);
            return null;
        }

        if (inFlightHydrationRef.current) {
            return inFlightHydrationRef.current;
        }

        if (!silent) {
            setHydrating(true);
            setSessionFailureKind(null);
        }

        const promise = (async () => {
            try {
                const me = await getCurrentUser();
                const resolvedPayload = me?.user || me?.data || me;
                if (
                    !resolvedPayload ||
                    typeof resolvedPayload !== 'object' ||
                    Array.isArray(resolvedPayload) ||
                    (!resolvedPayload.id && !resolvedPayload.email && !resolvedPayload.role && !resolvedPayload.role_id)
                ) {
                    const invalidErr = new Error('Invalid user profile response from /users/me.');
                    invalidErr.isInvalidProfile = true;
                    throw invalidErr;
                }
                const stored = getStoredUser();
                // Keep non-security profile display preferences only; always take store_id and role from /users/me
                const merged = {
                    ...(stored || {}),
                    ...resolvedPayload,
                    store_id: resolvedPayload.store_id ?? null,
                    role: resolvedPayload.role,
                    role_id: resolvedPayload.role_id ?? resolvedPayload?.role?.id ?? stored?.role_id ?? null,
                };
                return applyAuthenticatedUser(merged);
            } catch (err) {
                const status = err?.response?.status;
                if (status === 401 || err?.isInvalidProfile || err?.isSessionExpired) {
                    clearClientSession({ broadcast: true });
                    setUser(null);
                    setSessionValidated(false);
                    setSessionFailureKind(null);
                    setAuthError('');
                } else if (status === 403) {
                    // Only preserve validated state if the session had already been verified in this session;
                    // never promote an unverified localStorage snapshot to sessionValidated=true.
                    if (isSessionVerified()) {
                        setSessionValidated(true);
                        setSessionFailureKind(null);
                    } else {
                        setSessionValidated(false);
                        setSessionFailureKind('forbidden');
                    }
                    setAuthError(
                        err?.response?.data?.detail?.message ||
                        err?.response?.data?.detail ||
                        err?.message ||
                        'Access forbidden for your current role.'
                    );
                } else {
                    // Temporary network error or 5xx: preserve stored tokens without redirecting to login.
                    if (isSessionVerified()) {
                        setSessionValidated(true);
                        setSessionFailureKind(null);
                    } else {
                        setSessionValidated(false);
                        setSessionFailureKind('network');
                    }
                    setAuthError(err?.response?.data?.detail?.message || err?.message || 'Unable to verify user profile.');
                }
                return null;
            } finally {
                setHydrating(false);
                inFlightHydrationRef.current = null;
            }
        })();

        inFlightHydrationRef.current = promise;
        return promise;
    }, [applyAuthenticatedUser]);

    useEffect(() => {
        if (hasValidToken()) {
            hydrateUser();
        } else {
            clearClientSession({ broadcast: false });
            setUser(null);
            setSessionValidated(false);
            setSessionFailureKind(null);
            setHydrating(false);
        }
    }, [hydrateUser]);

    useEffect(() => {
        const handleAuthSync = (event) => {
            if (!hasValidToken() || event?.detail === null) {
                if (!hasValidToken()) {
                    clearClientSession({ broadcast: false });
                }
                setUser(null);
                setSessionValidated(false);
                setSessionFailureKind(null);
                setHydrating(false);
                return;
            }
            const nextUser = event?.detail && typeof event.detail === 'object' ? event.detail : getStoredUser();
            if (nextUser && isSessionVerified()) {
                if (isManagerRole(nextUser)) {
                    syncManagerStoreLockStorage(nextUser);
                }
                setUser(nextUser);
                setSessionValidated(true);
                setSessionFailureKind(null);
                setHydrating(false);
            } else if (event?.type === 'storage') {
                hydrateUser({ silent: false });
            }
        };

        window.addEventListener('retail-os:auth-change', handleAuthSync);
        window.addEventListener('storage', handleAuthSync);
        return () => {
            window.removeEventListener('retail-os:auth-change', handleAuthSync);
            window.removeEventListener('storage', handleAuthSync);
        };
    }, [hydrateUser]);

    const authenticated = hasValidToken() && sessionValidated && Boolean(user);
    const roleName = useMemo(() => getUserRoleName(user), [user]);
    const isManager = useMemo(() => isManagerRole(user), [user]);
    const isAdminOrOwner = useMemo(() => isAdminOrOwnerRole(user), [user]);
    const storeId = hasValidStoreId(user?.store_id) ? Number(user.store_id) : null;
    const hasAssignedStore = hasValidStoreId(storeId);
    const permissions = useMemo(() => getUserPermissions(user), [user]);

    const hasPermission = useCallback((code) => hasUserPermission(user, code), [user]);
    const hasAnyPermission = useCallback(
        (codes = []) => {
            if (!Array.isArray(codes) || codes.length === 0) return true;
            return codes.some((code) => hasUserPermission(user, code));
        },
        [user]
    );

    const value = useMemo(
        () => ({
            user,
            isAuthenticated: authenticated,
            sessionValidated,
            sessionFailureKind,
            hydrating,
            authError,
            roleName,
            isManager,
            isAdminOrOwner,
            storeId,
            hasAssignedStore,
            permissions,
            hasPermission,
            hasAnyPermission,
            hydrateUser,
            applyAuthenticatedUser,
            clearAuthSession,
            authApi,
        }),
        [
            user,
            authenticated,
            sessionValidated,
            sessionFailureKind,
            hydrating,
            authError,
            roleName,
            isManager,
            isAdminOrOwner,
            storeId,
            hasAssignedStore,
            permissions,
            hasPermission,
            hasAnyPermission,
            hydrateUser,
            applyAuthenticatedUser,
            clearAuthSession,
        ]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return ctx;
};

export default AuthContext;
