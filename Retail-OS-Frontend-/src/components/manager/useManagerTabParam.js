import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Synchronizes a Manager page's active submodule tab with the URL `?tab=` query param.
 * Falls back cleanly to the first permitted tab if `?tab=` is missing, invalid, or unauthorized.
 */
export const useManagerTabParam = (allowedTabs = [], defaultTab = '') => {
    const [searchParams, setSearchParams] = useSearchParams();

    const safeAllowed = useMemo(
        () => (Array.isArray(allowedTabs) ? allowedTabs.filter(Boolean) : []),
        [allowedTabs]
    );

    const resolvedDefault = useMemo(() => {
        if (defaultTab && safeAllowed.includes(defaultTab)) return defaultTab;
        return safeAllowed[0] || defaultTab || '';
    }, [defaultTab, safeAllowed]);

    const urlTab = searchParams.get('tab') || '';
    const activeTab =
        urlTab && (safeAllowed.length === 0 || safeAllowed.includes(urlTab))
            ? urlTab
            : resolvedDefault;

    useEffect(() => {
        if (urlTab && safeAllowed.length > 0 && !safeAllowed.includes(urlTab) && resolvedDefault) {
            const next = new URLSearchParams(searchParams);
            next.set('tab', resolvedDefault);
            setSearchParams(next, { replace: true });
        }
    }, [urlTab, safeAllowed, resolvedDefault, searchParams, setSearchParams]);

    const setActiveTab = useCallback(
        (tabId) => {
            if (!tabId) return;
            if (safeAllowed.length > 0 && !safeAllowed.includes(tabId)) return;
            const next = new URLSearchParams(searchParams);
            next.set('tab', tabId);
            setSearchParams(next);
        },
        [safeAllowed, searchParams, setSearchParams]
    );

    return [activeTab, setActiveTab];
};

export default useManagerTabParam;
