import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { getStores } from '../services/dashboard';
import { isAuthenticated } from '../utils/tokenStorage';
import {
    getStoredUser,
    hasValidStoreId,
    isAdminOrOwnerRole,
    isManagerRole,
    isSessionVerified,
    resolveStoreIdForRequest,
    syncAssignedStoreStorage,
    syncManagerStoreLockStorage,
} from '../utils/authSession';

const SELECTED_STORE_KEY = 'selected_store_id';

const StoreContext = createContext(null);

export const getSelectedStoreId = () => {
    try {
        const storedUser = getStoredUser();
        if (isManagerRole(storedUser)) {
            return resolveStoreIdForRequest('') || '';
        }
        const val = localStorage.getItem(SELECTED_STORE_KEY) || sessionStorage.getItem('selectedStoreId') || '';
        const num = Number(val);
        if (val && Number.isInteger(num) && num > 0) {
            return String(num);
        }
        if (storedUser && !isAdminOrOwnerRole(storedUser) && hasValidStoreId(storedUser?.store_id)) {
            return String(Number(storedUser.store_id));
        }
        return '';
    } catch {
        return '';
    }
};

export const clearStoredStoreId = () => {
    try {
        localStorage.removeItem(SELECTED_STORE_KEY);
        sessionStorage.removeItem('selectedStoreId');
    } catch {
        // ignore storage errors
    }
};

export const StoreProvider = ({ children }) => {
    const [selectedStoreId, setSelectedStoreIdState] = useState(() => getSelectedStoreId());
    const [stores, setStores] = useState([]);
    const [storesLoading, setStoresLoading] = useState(false);
    const [storeWarningOpen, setStoreWarningOpen] = useState(false);

    const setSelectedStoreId = useCallback((id) => {
        const storedUser = getStoredUser();
        if (isManagerRole(storedUser)) {
            const lockedId = hasValidStoreId(storedUser?.store_id) ? String(Number(storedUser.store_id)) : '';
            syncManagerStoreLockStorage(storedUser);
            setSelectedStoreIdState(lockedId);
            return;
        }
        const num = Number(id);
        const nextId = id && Number.isInteger(num) && num > 0 ? String(num) : '';
        setSelectedStoreIdState(nextId);
        try {
            if (nextId) {
                localStorage.setItem(SELECTED_STORE_KEY, nextId);
            } else {
                localStorage.removeItem(SELECTED_STORE_KEY);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const clearSelectedStore = useCallback(() => {
        setSelectedStoreIdState('');
        clearStoredStoreId();
    }, []);

    const storesPromiseRef = React.useRef(null);

    const refreshStores = useCallback(async () => {
        if (!isAuthenticated()) {
            setStores([]);
            return [];
        }
        const storedUser = getStoredUser();
        if (isManagerRole(storedUser) && !hasValidStoreId(storedUser?.store_id)) {
            setStores([]);
            return [];
        }
        if (storesPromiseRef.current) {
            return storesPromiseRef.current;
        }
        setStoresLoading(true);
        const promise = (async () => {
            try {
                const list = await getStores({ include_inactive: false });
                const rawList = Array.isArray(list) ? list : (list?.items ?? list?.data ?? []);
                const normalized = rawList.filter((s) => s && s.is_active === true);
                setStores(normalized);
                return normalized;
            } catch {
                return [];
            } finally {
                setStoresLoading(false);
                storesPromiseRef.current = null;
            }
        })();
        storesPromiseRef.current = promise;
        return promise;
    }, []);

    useEffect(() => {
        if (isAuthenticated() && isSessionVerified()) {
            refreshStores();
        }
    }, [refreshStores]);

    useEffect(() => {
        const syncStoreLockFromAuth = (event) => {
            if (!isAuthenticated() || event?.detail === null) {
                setSelectedStoreIdState('');
                setStores([]);
                return;
            }
            if (!isSessionVerified()) {
                return;
            }
            const nextUser = event?.detail && typeof event.detail === 'object' ? event.detail : getStoredUser();
            if (isManagerRole(nextUser)) {
                syncManagerStoreLockStorage(nextUser);
                const lockedId = hasValidStoreId(nextUser?.store_id) ? String(Number(nextUser.store_id)) : '';
                setSelectedStoreIdState(lockedId);
                if (lockedId) {
                    refreshStores();
                } else {
                    setStores([]);
                }
            } else {
                syncAssignedStoreStorage(nextUser);
                setSelectedStoreIdState(getSelectedStoreId());
                refreshStores();
            }
        };

        window.addEventListener('retail-os:auth-change', syncStoreLockFromAuth);
        window.addEventListener('storage', syncStoreLockFromAuth);
        return () => {
            window.removeEventListener('retail-os:auth-change', syncStoreLockFromAuth);
            window.removeEventListener('storage', syncStoreLockFromAuth);
        };
    }, [refreshStores]);

    const selectedStore = useMemo(() => {
        if (!selectedStoreId) return null;
        return stores.find((s) => String(s.id) === String(selectedStoreId)) || null;
    }, [selectedStoreId, stores]);

    const openStoreWarning = useCallback(() => setStoreWarningOpen(true), []);
    const closeStoreWarning = useCallback(() => setStoreWarningOpen(false), []);

    const value = useMemo(
        () => ({
            selectedStoreId,
            setSelectedStoreId,
            clearSelectedStore,
            stores,
            setStores,
            storesLoading,
            refreshStores,
            selectedStore,
            storeWarningOpen,
            openStoreWarning,
            closeStoreWarning,
        }),
        [
            selectedStoreId,
            setSelectedStoreId,
            clearSelectedStore,
            stores,
            storesLoading,
            refreshStores,
            selectedStore,
            storeWarningOpen,
            openStoreWarning,
            closeStoreWarning,
        ]
    );

    return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export const useStore = () => {
    const ctx = useContext(StoreContext);
    if (!ctx) {
        throw new Error('useStore must be used within a StoreProvider');
    }
    return ctx;
};
