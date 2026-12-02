import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { getStores } from '../services/dashboard';
import { isAuthenticated } from '../utils/tokenStorage';

const SELECTED_STORE_KEY = 'selectedStoreId';

const StoreContext = createContext(null);

export const getSelectedStoreId = () => {
    try {
        return sessionStorage.getItem(SELECTED_STORE_KEY) || '';
    } catch {
        return '';
    }
};

export const clearStoredStoreId = () => {
    try {
        sessionStorage.removeItem(SELECTED_STORE_KEY);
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
        const nextId = id ? String(id) : '';
        setSelectedStoreIdState(nextId);
        try {
            if (nextId) {
                sessionStorage.setItem(SELECTED_STORE_KEY, nextId);
            } else {
                sessionStorage.removeItem(SELECTED_STORE_KEY);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const clearSelectedStore = useCallback(() => {
        setSelectedStoreIdState('');
        clearStoredStoreId();
    }, []);

    const refreshStores = useCallback(async () => {
        if (!isAuthenticated()) {
            setStores([]);
            return [];
        }
        setStoresLoading(true);
        try {
            const list = await getStores();
            const normalized = Array.isArray(list) ? list : [];
            setStores(normalized);
            return normalized;
        } catch {
            return [];
        } finally {
            setStoresLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isAuthenticated()) {
            refreshStores();
        }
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
