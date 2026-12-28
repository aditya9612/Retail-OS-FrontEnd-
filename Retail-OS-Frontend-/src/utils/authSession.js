import { clearTokens, decodeToken, getAccessToken, getRefreshToken, isTokenValid, setTokens } from './tokenStorage';

const PUBLIC_AUTH_PATH_PREFIXES = [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/logout',
    '/auth/forgot-password',
    '/auth/verify-otp',
    '/auth/reset-password',
    '/auth/pin/reset',
];

const SELECTED_STORE_KEY = 'selected_store_id';
const LEGACY_STORE_KEY = 'selectedStoreId';
const MANAGER_ROLE_NAMES = new Set(['manager', 'store_manager']);
const ADMIN_ROLE_NAMES = new Set(['admin', 'owner', 'superadmin', 'super_admin']);
let authoritativeUserSnapshot = null;
let sessionVerifiedSnapshot = false;
let sharedRefreshPromise = null;
let sessionExpiredRedirectLock = false;

export const isSessionVerified = () => sessionVerifiedSnapshot;

export const setSessionVerified = (verified) => {
    sessionVerifiedSnapshot = Boolean(verified);
};

/**
 * Safely parse the persisted user object from localStorage, preferring the in-memory
 * authoritative snapshot when hydrated so DevTools storage edits cannot spoof role/store_id.
 * Returns null if no access or refresh token exists.
 * @returns {Object|null}
 */
export const getStoredUser = () => {
    if (!getAccessToken() && !getRefreshToken()) {
        authoritativeUserSnapshot = null;
        return null;
    }
    if (authoritativeUserSnapshot) {
        return authoritativeUserSnapshot;
    }
    if (typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem('user');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
};

/**
 * Return true if storeId is a valid positive integer store ID.
 * Preserves null/undefined/0 as invalid (never falls back to 1).
 * @param {number|string|null|undefined} storeId
 * @returns {boolean}
 */
export const hasValidStoreId = (storeId) => {
    if (storeId === null || storeId === undefined || storeId === '') return false;
    const num = Number(storeId);
    return Number.isInteger(num) && num > 0;
};

/**
 * Normalize role name from user payload or active JWT claims.
 * @param {Object|null} [userObj]
 * @returns {string}
 */
export const getUserRoleName = (userObj = null) => {
    const activeUser = userObj || getStoredUser();
    const roleFromUser =
        activeUser?.role?.name ||
        (typeof activeUser?.role === 'string' ? activeUser.role : null) ||
        activeUser?.role_name ||
        null;

    if (roleFromUser && String(roleFromUser).trim()) {
        return String(roleFromUser).trim().toLowerCase();
    }

    const tokenPayload = decodeToken(getAccessToken());
    const roleFromToken =
        tokenPayload?.role?.name ||
        (typeof tokenPayload?.role === 'string' ? tokenPayload.role : null) ||
        tokenPayload?.role_name ||
        '';
    return String(roleFromToken).trim().toLowerCase();
};

/**
 * @param {Object|null} [userObj]
 * @returns {boolean}
 */
export const isManagerRole = (userObj = null) => {
    const roleName = getUserRoleName(userObj);
    return MANAGER_ROLE_NAMES.has(roleName);
};

/**
 * @param {Object|null} [userObj]
 * @returns {boolean}
 */
export const isAdminOrOwnerRole = (userObj = null) => {
    const roleName = getUserRoleName(userObj);
    return ADMIN_ROLE_NAMES.has(roleName);
};

/**
 * Extract permission codes while preserving nested role.permissions[].
 * @param {Object|null} [userObj]
 * @returns {string[]}
 */
export const getUserPermissions = (userObj = null) => {
    const activeUser = userObj || getStoredUser();
    const rolePerms = Array.isArray(activeUser?.role?.permissions) ? activeUser.role.permissions : [];
    const topPerms = Array.isArray(activeUser?.permissions) ? activeUser.permissions : [];
    return Array.from(new Set([...rolePerms, ...topPerms].filter((p) => typeof p === 'string' && p.trim())));
};

/**
 * Check whether the user holds a specific permission code.
 * Supports global '*', '<module>:*' module wildcards, and exact '<module>:<action>' codes.
 * @param {Object|null} userObj
 * @param {string} permissionCode
 * @returns {boolean}
 */
export const hasUserPermission = (userObj, permissionCode) => {
    if (!permissionCode) return true;
    const perms = getUserPermissions(userObj).map((p) => p.trim().toLowerCase());
    if (perms.includes('*')) return true;
    if (isAdminOrOwnerRole(userObj)) return true;

    const normalizedTarget = String(permissionCode).trim().toLowerCase();
    if (perms.includes(normalizedTarget)) return true;

    const colonIdx = normalizedTarget.indexOf(':');
    if (colonIdx > 0) {
        const moduleWildcard = `${normalizedTarget.slice(0, colonIdx)}:*`;
        if (perms.includes(moduleWildcard)) return true;
    }

    return false;
};

/**
 * Normalize an authenticated user object while strictly preserving store_id (including null)
 * and role.permissions[].
 * @param {Object} rawUser
 * @param {Object|null} [existingFallback]
 * @returns {Object}
 */
export const normalizeAuthenticatedUser = (rawUser = {}, existingFallback = null) => {
    const tokenPayload = decodeToken(getAccessToken()) || {};
    const base = existingFallback && typeof existingFallback === 'object' ? existingFallback : {};
    const merged = { ...base, ...rawUser };

    const resolvedStoreId =
        rawUser?.store_id !== undefined
            ? rawUser.store_id
            : (base?.store_id !== undefined
                ? base.store_id
                : (tokenPayload?.store_id !== undefined ? tokenPayload.store_id : null));

    const normalizedStoreId = hasValidStoreId(resolvedStoreId) ? Number(resolvedStoreId) : null;

    const rawRole = rawUser?.role ?? base?.role ?? tokenPayload?.role ?? null;
    let normalizedRole;
    if (rawRole && typeof rawRole === 'object' && !Array.isArray(rawRole)) {
        const perms = Array.isArray(rawRole.permissions)
            ? rawRole.permissions
            : getUserPermissions(merged);
        normalizedRole = {
            ...rawRole,
            name: String(rawRole.name || tokenPayload?.role || '').trim(),
            permissions: perms,
        };
    } else {
        const roleName = String(rawRole || tokenPayload?.role || '').trim();
        normalizedRole = {
            ...(rawUser?.role_id ? { id: rawUser.role_id } : {}),
            name: roleName,
            permissions: getUserPermissions(merged),
        };
    }

    const permissions = Array.isArray(normalizedRole.permissions) ? normalizedRole.permissions : [];

    return {
        ...merged,
        id: rawUser?.id ?? base?.id ?? tokenPayload?.sub ?? null,
        tenant_id: rawUser?.tenant_id ?? base?.tenant_id ?? tokenPayload?.tenant_id ?? null,
        store_id: normalizedStoreId,
        role_id: rawUser?.role_id ?? normalizedRole?.id ?? base?.role_id ?? null,
        role: normalizedRole,
        permissions,
    };
};

/**
 * Persist normalized user state and notify listeners.
 * @param {Object|null} userObj
 */
export const setStoredUser = (userObj, { markVerified = Boolean(userObj), broadcast = true } = {}) => {
    authoritativeUserSnapshot = userObj && typeof userObj === 'object' ? userObj : null;
    sessionVerifiedSnapshot = Boolean(markVerified && authoritativeUserSnapshot);
    if (typeof localStorage !== 'undefined') {
        try {
            if (userObj && typeof userObj === 'object') {
                localStorage.setItem('user', JSON.stringify(userObj));
            } else {
                localStorage.removeItem('user');
            }
        } catch {
            // ignore storage errors
        }
    }

    if (broadcast && typeof window !== 'undefined') {
        try {
            window.dispatchEvent(new CustomEvent('retail-os:auth-change', { detail: userObj }));
            if (userObj) {
                window.dispatchEvent(new CustomEvent('userProfileUpdated', { detail: userObj }));
            }
        } catch {
            // ignore dispatch errors
        }
    }
};

/**
 * Clear all client-side authentication tokens, user snapshot, and store selections.
 * @param {{ broadcast?: boolean }} [options]
 */
export const clearClientSession = ({ broadcast = true } = {}) => {
    clearTokens();
    authoritativeUserSnapshot = null;
    sessionVerifiedSnapshot = false;

    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.removeItem('user');
            localStorage.removeItem(SELECTED_STORE_KEY);
        } catch {
            // ignore storage errors
        }
    }
    if (typeof sessionStorage !== 'undefined') {
        try {
            sessionStorage.removeItem(LEGACY_STORE_KEY);
        } catch {
            // ignore storage errors
        }
    }

    if (broadcast && typeof window !== 'undefined') {
        try {
            window.dispatchEvent(new CustomEvent('retail-os:auth-change', { detail: null }));
        } catch {
            // ignore dispatch errors
        }
    }
};

/**
 * Return true when a request URL targets a public/auth endpoint that must not trigger
 * token refresh or session-expired redirects on 401.
 * @param {string|undefined|null} url
 * @returns {boolean}
 */
export const isPublicAuthEndpoint = (url) => {
    if (!url || typeof url !== 'string') return false;
    const cleanPath = url.split('?')[0].toLowerCase();
    return PUBLIC_AUTH_PATH_PREFIXES.some((prefix) => cleanPath.includes(prefix));
};

/**
 * Return true only when a token-refresh failure indicates the session itself is invalid or
 * expired (missing/expired refresh token, 400/401/403 from /auth/refresh, or missing access_token),
 * avoiding forced logouts on temporary network errors or 5xx outages.
 * @param {any} error
 * @returns {boolean}
 */
export const isSessionExpiredError = (error) => {
    if (!error) return false;
    if (error.isSessionExpired) return true;
    const status = error?.response?.status;
    return status === 400 || status === 401 || status === 403 || status === 422;
};

/**
 * Extract the raw Bearer token from Axios request headers (AxiosHeaders or plain object).
 * @param {any} headers
 * @returns {string|null}
 */
export const extractRequestBearerToken = (headers) => {
    if (!headers) return null;
    const rawHeader = typeof headers.get === 'function'
        ? (headers.get('Authorization') || headers.get('authorization'))
        : (headers.Authorization || headers.authorization);
    if (!rawHeader || typeof rawHeader !== 'string') return null;
    const match = rawHeader.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
};

/**
 * Single-flight token refresh shared across apiClient and axiosInstance so concurrent
 * 401 responses never trigger duplicate /auth/refresh calls or race on token rotation.
 * Persists refreshed tokens atomically inside the shared promise before resolving/releasing.
 * If the failed request carried an older access token and a newer token is already stored,
 * returns the newer token immediately without calling /auth/refresh again.
 * @param {Function} refreshFetcher async (refreshToken) => response.data
 * @param {any} [failedRequestHeaders]
 * @returns {Promise<{ access_token: string, refresh_token: string|null, token_type: string }>}
 */
export const performSharedTokenRefresh = async (refreshFetcher, failedRequestHeaders = null) => {
    if (sharedRefreshPromise) {
        return sharedRefreshPromise;
    }

    const failedToken = extractRequestBearerToken(failedRequestHeaders);
    const currentAccessToken = getAccessToken();
    if (
        failedToken &&
        currentAccessToken &&
        failedToken !== currentAccessToken &&
        (!decodeToken(currentAccessToken) || isTokenValid(currentAccessToken))
    ) {
        return {
            access_token: currentAccessToken,
            refresh_token: getRefreshToken(),
            token_type: 'bearer',
        };
    }

    const refreshToken = getRefreshToken();
    const decodedRefresh = refreshToken ? decodeToken(refreshToken) : null;
    if (!refreshToken || (decodedRefresh?.exp && !isTokenValid(refreshToken))) {
        const err = new Error('Refresh token missing or expired.');
        err.isSessionExpired = true;
        throw err;
    }

    sharedRefreshPromise = (async () => {
        const data = await refreshFetcher(refreshToken);
        const accessToken = data?.access_token;
        if (!accessToken) {
            const err = new Error('Refresh endpoint did not return an access_token.');
            err.isSessionExpired = true;
            throw err;
        }
        const tokenPayload = {
            access_token: accessToken,
            refresh_token: data?.refresh_token || refreshToken,
            token_type: data?.token_type || 'bearer',
        };
        setTokens(tokenPayload);
        return tokenPayload;
    })().finally(() => {
        sharedRefreshPromise = null;
    });

    return sharedRefreshPromise;
};

/**
 * Clear expired session and perform a guarded single redirect to /login,
 * preventing redirect loops and multiple simultaneous redirects across parallel requests.
 */
export const handleSessionExpiredRedirect = () => {
    clearClientSession({ broadcast: true });
    if (typeof window === 'undefined') return;
    const pathname = window.location?.pathname || '';
    if (pathname === '/login' || pathname === '/register') {
        return;
    }
    if (sessionExpiredRedirectLock) {
        return;
    }
    sessionExpiredRedirectLock = true;
    if (typeof setTimeout === 'function') {
        setTimeout(() => {
            sessionExpiredRedirectLock = false;
        }, 1500);
    }
    if (typeof window.location.replace === 'function') {
        window.location.replace('/login');
    } else {
        window.location.href = '/login';
    }
};

export const syncAssignedStoreStorage = (userObj = null) => {
    const activeUser = userObj || getStoredUser();
    if (!activeUser || isAdminOrOwnerRole(activeUser)) return;
    if (!hasValidStoreId(activeUser?.store_id)) return;

    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(SELECTED_STORE_KEY, String(Number(activeUser.store_id)));
        }
    } catch {
        // ignore storage errors
    }
};

/**
 * Lock or clear selected-store storage for Manager sessions so stale Admin store selections
 * never bleed into Manager requests. Also seeds assigned store_id for Cashiers/Staff.
 * @param {Object|null} userObj
 */
export const syncManagerStoreLockStorage = (userObj = null) => {
    const activeUser = userObj || getStoredUser();
    if (!activeUser) return;
    if (!isManagerRole(activeUser)) {
        syncAssignedStoreStorage(activeUser);
        return;
    }

    try {
        if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(LEGACY_STORE_KEY);
        }
        if (typeof localStorage !== 'undefined') {
            if (hasValidStoreId(activeUser?.store_id)) {
                localStorage.setItem(SELECTED_STORE_KEY, String(Number(activeUser.store_id)));
            } else {
                localStorage.removeItem(SELECTED_STORE_KEY);
            }
        }
    } catch {
        // ignore storage errors
    }
};

/**
 * Resolve X-Store-Id header value for Axios request interceptors.
 * - For Manager role: ALWAYS returns user.store_id (or null if unassigned), ignoring stale storage.
 * - For Admin/Owner: returns existing StoreContext fallback unchanged.
 * - For store-assigned Cashier/Staff: uses StoreContext fallback or assigned user.store_id.
 * @param {string|null|undefined} storeContextFallback
 * @returns {string|null}
 */
export const resolveStoreIdForRequest = (storeContextFallback = '') => {
    const storedUser = getStoredUser();
    if (isManagerRole(storedUser)) {
        const tokenPayload = decodeToken(getAccessToken()) || {};
        const effectiveStoreId =
            authoritativeUserSnapshot?.store_id !== undefined
                ? authoritativeUserSnapshot.store_id
                : (tokenPayload?.store_id !== undefined ? tokenPayload.store_id : storedUser?.store_id);
        return hasValidStoreId(effectiveStoreId) ? String(Number(effectiveStoreId)) : null;
    }

    if (hasValidStoreId(storeContextFallback)) {
        return String(Number(storeContextFallback));
    }

    if (storedUser && !isAdminOrOwnerRole(storedUser) && hasValidStoreId(storedUser?.store_id)) {
        return String(Number(storedUser.store_id));
    }

    return null;
};

const CASHIER_ROLE_NAMES = new Set(['cashier', 'pos_operator', 'pos']);

const MANAGER_LANDING_CANDIDATES = [
    { path: '/manager/dashboard', anyOf: ['dashboard:read', 'dashboard:view'] },
    { path: '/manager/shifts', anyOf: ['pos:shift_manage'] },
    { path: '/manager/approvals/refunds', anyOf: ['billing:refund'] },
    { path: '/manager/approvals/transfers', anyOf: ['inventory:update'] },
    { path: '/manager/sales/invoices', anyOf: ['invoices:read', 'sales:read'] },
    { path: '/manager/sales/orders', anyOf: ['orders:read', 'sales:read'] },
    { path: '/manager/inventory/stock', anyOf: ['inventory:read'] },
    { path: '/manager/inventory/grn', anyOf: ['grn:read', 'inventory:read'] },
    { path: '/manager/staff/directory', anyOf: ['users:read'] },
    { path: '/manager/customers/list', anyOf: ['customers:read'] },
    { path: '/manager/customers/reviews', anyOf: ['reviews:read'] },
    { path: '/manager/finance/expenses', anyOf: ['store_expenses:read'] },
    { path: '/manager/finance/targets', anyOf: ['store_targets:read', 'stores:read'] },
    { path: '/manager/reports/branch', anyOf: ['reports:read', 'analytics:read'] },
];

const STAFF_LANDING_CANDIDATES = [
    { path: '/billing', anyOf: ['billing:create', 'billing:write', 'billing:read', 'pos:create', 'pos:shift_manage', 'sales:create'] },
    { path: '/invoices', anyOf: ['invoices:read', 'orders:read'] },
    { path: '/inventory', anyOf: ['inventory:read', 'grn:read'] },
    { path: '/products', anyOf: ['products:read', 'catalog:read'] },
    { path: '/customers', anyOf: ['customers:read'] },
    { path: '/reports', anyOf: ['reports:read', 'analytics:read'] },
];

/**
 * Resolve post-login / default landing route by verified role and permissions.
 * - Admin/Owner -> '/dashboard'
 * - Manager -> '/manager/dashboard' (or first permitted '/manager/*' screen)
 * - Cashier / non-dashboard Staff -> '/billing' or first permitted screen; otherwise '/dashboard'
 * @param {Object|null} [userObj]
 * @returns {string}
 */
export const getDefaultHomeRoute = (userObj = null) => {
    const perms = getUserPermissions(userObj);

    if (isManagerRole(userObj)) {
        if (perms.length === 0) return '/manager/dashboard';
        const match = MANAGER_LANDING_CANDIDATES.find((candidate) =>
            candidate.anyOf.some((code) => hasUserPermission(userObj, code))
        );
        return match ? match.path : '/manager/profile';
    }

    if (isAdminOrOwnerRole(userObj)) {
        return '/dashboard';
    }

    const hasDashboardPerm =
        hasUserPermission(userObj, 'dashboard:read') ||
        hasUserPermission(userObj, 'dashboard:view');
    if (hasDashboardPerm) {
        return '/dashboard';
    }

    const roleName = getUserRoleName(userObj);
    if (CASHIER_ROLE_NAMES.has(roleName)) {
        return '/billing';
    }

    if (perms.length > 0) {
        const match = STAFF_LANDING_CANDIDATES.find((candidate) =>
            candidate.anyOf.some((code) => hasUserPermission(userObj, code))
        );
        if (match) return match.path;
        return '/profile';
    }

    return '/dashboard';
};
