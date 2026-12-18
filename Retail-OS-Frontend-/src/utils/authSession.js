import { clearTokens, decodeToken, getAccessToken, getRefreshToken, isTokenValid } from './tokenStorage';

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
 * Single-flight token refresh shared across apiClient and axiosInstance so concurrent
 * 401 responses never trigger duplicate /auth/refresh calls or race on token rotation.
 * @param {Function} refreshFetcher async (refreshToken) => response.data
 * @returns {Promise<string>}
 */
export const performSharedTokenRefresh = async (refreshFetcher) => {
    if (sharedRefreshPromise) {
        return sharedRefreshPromise;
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
            throw new Error('Refresh endpoint did not return an access_token.');
        }
        return {
            access_token: accessToken,
            refresh_token: data?.refresh_token || refreshToken,
            token_type: data?.token_type || 'bearer',
        };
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

/**
 * Lock or clear selected-store storage for Manager sessions so stale Admin store selections
 * never bleed into Manager requests.
 * @param {Object|null} userObj
 */
export const syncManagerStoreLockStorage = (userObj = null) => {
    const activeUser = userObj || getStoredUser();
    if (!isManagerRole(activeUser)) return;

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
 * - For Admin/Cashier/other roles: returns existing StoreContext fallback unchanged.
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

    return hasValidStoreId(storeContextFallback) ? String(Number(storeContextFallback)) : null;
};

/**
 * Resolve post-login / default landing route by role.
 * Keeps Admin and Cashier landing routes unchanged ('/dashboard').
 * @param {Object|null} [userObj]
 * @returns {string}
 */
export const getDefaultHomeRoute = (userObj = null) => {
    return isManagerRole(userObj) ? '/manager/dashboard' : '/dashboard';
};
