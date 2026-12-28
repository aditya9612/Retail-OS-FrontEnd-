import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { storeService } from '../../../services/storeService';
import userService from '../../../services/userService';
import { inspectAttendanceBackendPermissions } from '../../../services/staffAttendanceService';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';

export const EXCLUDED_STAFF_ROLES = new Set([
    'superadmin',
    'super_admin',
    'owner',
    'admin',
    'manager',
    'store_manager',
    'customer',
]);

export const ATTENDANCE_BADGE_STYLES = {
    present: { bg: '#ecfdf5', color: '#047857' },
    late: { bg: '#fffbeb', color: '#b45309' },
    half_day: { bg: '#eef2ff', color: '#4338ca' },
    absent: { bg: '#fef2f2', color: '#dc2626' },
    on_leave: { bg: '#f1f5f9', color: '#475569' },
};

export const ROSTER_BADGE_STYLES = {
    scheduled: { bg: '#eef2ff', color: '#4338ca' },
    completed: { bg: '#ecfdf5', color: '#047857' },
    cancelled: { bg: '#f1f5f9', color: '#64748b' },
    absent: { bg: '#fef2f2', color: '#dc2626' },
};

export const extractTimeHHMM = (isoOrTime) => {
    if (!isoOrTime) return '';
    const str = String(isoOrTime);
    const tMatch = str.match(/T(\d{2}:\d{2})/);
    if (tMatch) return tMatch[1];
    const hMatch = str.match(/^(\d{2}:\d{2})/);
    return hMatch ? hMatch[1] : '';
};

export const toIsoDateTime = (dateStr, hhmm) => {
    if (!dateStr || !hhmm) return null;
    const clean = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
    return `${dateStr}T${clean}`;
};

export const toApiTime = (hhmm) => {
    if (!hhmm) return '';
    return hhmm.length === 5 ? `${hhmm}:00` : hhmm;
};

export const formatWorkedMinutes = (mins) => {
    if (mins === null || mins === undefined) return '—';
    const num = Number(mins);
    if (!Number.isFinite(num) || num < 0) return '—';
    const hrs = Math.floor(num / 60);
    const rem = num % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
};

/**
 * Shared hook providing branch staff list, assignable roles, staff name lookup,
 * and discovered attendance/roster permissions.
 */
export const useBranchStaffDirectory = ({ includeRoles = false } = {}) => {
    const { storeId, user, hasAnyPermission } = useAuth();
    const [staff, setStaff] = useState([]);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [permAudit, setPermAudit] = useState({ discoveredCodes: [], loaded: false });

    const loadStaffAndRoles = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [staffRes, rolesRes] = await Promise.all([
                storeService.getStoreStaff(storeId).catch(async () => {
                    const fallback = await userService.getUsersByStore({ store_id: storeId });
                    return fallback?.data || fallback;
                }),
                includeRoles ? userService.getRoles().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
            ]);

            const rawStaff = Array.isArray(staffRes)
                ? staffRes
                : (staffRes?.staff || staffRes?.items || staffRes?.data || []);
            setStaff(rawStaff);

            if (includeRoles) {
                const rawRolesData = rolesRes?.data || rolesRes;
                const rawRoles = Array.isArray(rawRolesData)
                    ? rawRolesData
                    : (rawRolesData?.items || rawRolesData?.roles || rawRolesData?.data || []);
                setRoles(
                    rawRoles.filter((r) => !EXCLUDED_STAFF_ROLES.has(String(r?.name || '').trim().toLowerCase()))
                );
            }
        } catch (err) {
            setError(extractManagerError(err, 'Failed to fetch branch staff directory.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId, includeRoles]);

    useEffect(() => {
        loadStaffAndRoles();
    }, [loadStaffAndRoles]);

    useEffect(() => {
        let active = true;
        inspectAttendanceBackendPermissions()
            .then((res) => {
                if (active) setPermAudit({ discoveredCodes: res.discoveredCodes || [], loaded: true });
            })
            .catch(() => {
                if (active) setPermAudit({ discoveredCodes: [], loaded: true });
            });
        return () => { active = false; };
    }, []);

    const checkDiscoveredPerm = useCallback(
        (regex) => {
            const matching = permAudit.discoveredCodes.filter((c) => regex.test(String(c).toLowerCase()));
            if (matching.length > 0) return hasAnyPermission(matching);
            return true;
        },
        [permAudit.discoveredCodes, hasAnyPermission]
    );

    const canSelfCheckInOut = useMemo(() => {
        if (!user?.id || !storeId) return false;
        const selfCodes = permAudit.discoveredCodes.filter((c) =>
            /check.?in|self|attendance/.test(String(c).toLowerCase())
        );
        if (selfCodes.length > 0) return hasAnyPermission(selfCodes);
        return true;
    }, [user?.id, storeId, permAudit.discoveredCodes, hasAnyPermission]);

    const staffById = useMemo(() => {
        const map = new Map();
        staff.forEach((m) => {
            if (m?.id != null) map.set(Number(m.id), m);
        });
        if (user?.id != null && !map.has(Number(user.id))) {
            map.set(Number(user.id), user);
        }
        return map;
    }, [staff, user]);

    const resolveStaffLabel = useCallback(
        (uid) => {
            const member = staffById.get(Number(uid));
            return member?.full_name || member?.name || 'Staff Member';
        },
        [staffById]
    );

    return {
        storeId,
        user,
        staff,
        roles,
        loading,
        error,
        loadStaffAndRoles,
        checkDiscoveredPerm,
        canSelfCheckInOut,
        resolveStaffLabel,
    };
};
