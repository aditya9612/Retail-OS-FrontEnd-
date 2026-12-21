import apiClient from './api';

export const ATTENDANCE_STATUS_OPTIONS = [
    { value: 'present', label: 'Present' },
    { value: 'late', label: 'Late' },
    { value: 'half_day', label: 'Half Day' },
    { value: 'absent', label: 'Absent' },
    { value: 'on_leave', label: 'On Leave' },
];

export const ROSTER_STATUS_OPTIONS = [
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'absent', label: 'Absent' },
];

const cleanParams = (obj = {}) => {
    const out = {};
    Object.entries(obj).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '' && val !== 'all') {
            out[key] = val;
        }
    });
    return out;
};

/**
 * Inspect dynamic backend permission catalog & role matrix (no invented permission names).
 * Gracefully returns null on 403 if current role cannot read /roles/permissions or /roles/matrix.
 */
export const inspectAttendanceBackendPermissions = async () => {
    const [permCatalog, matrixCatalog] = await Promise.all([
        apiClient.get('/roles/permissions').then((r) => r.data).catch(() => null),
        apiClient.get('/roles/matrix').then((r) => r.data).catch(() => null),
    ]);

    const discoveredCodes = new Set();
    if (permCatalog && typeof permCatalog === 'object') {
        Object.entries(permCatalog).forEach(([groupKey, codes]) => {
            if (Array.isArray(codes)) {
                codes.forEach((code) => {
                    const lower = String(code || '').toLowerCase();
                    const groupLower = String(groupKey || '').toLowerCase();
                    if (
                        groupLower.includes('attendance') ||
                        groupLower.includes('roster') ||
                        lower.includes('attendance') ||
                        lower.includes('roster') ||
                        lower.includes('schedule')
                    ) {
                        discoveredCodes.add(code);
                    }
                });
            }
        });
    }

    const matrixGroups = Array.isArray(matrixCatalog?.modules) ? matrixCatalog.modules : [];
    const managerMatrixAccess = {};
    matrixGroups.forEach((grp) => {
        const list = Array.isArray(grp?.permissions) ? grp.permissions : [];
        list.forEach((row) => {
            const code = String(row?.code || '');
            const lower = code.toLowerCase();
            if (lower.includes('attendance') || lower.includes('roster') || lower.includes('schedule')) {
                discoveredCodes.add(code);
                if (row?.role_access && typeof row.role_access === 'object') {
                    managerMatrixAccess[code] = row.role_access;
                }
            }
        });
    });

    return {
        permCatalog,
        matrixCatalog,
        discoveredCodes: Array.from(discoveredCodes),
        managerMatrixAccess,
    };
};

/**
 * 1. POST /api/v1/staff-attendance/check-in (StaffCheckInRequest: store_id?, notes?)
 */
export const checkInStaffAttendance = async ({ store_id, notes = null } = {}) => {
    const body = {};
    if (store_id != null && Number(store_id) > 0) body.store_id = Number(store_id);
    if (typeof notes === 'string' && notes.trim()) body.notes = notes.trim().slice(0, 500);
    const res = await apiClient.post('/staff-attendance/check-in', body);
    return res.data;
};

/**
 * 2. POST /api/v1/staff-attendance/check-out (StaffCheckOutRequest: notes?)
 */
export const checkOutStaffAttendance = async ({ notes = null } = {}) => {
    const body = {};
    if (typeof notes === 'string' && notes.trim()) body.notes = notes.trim().slice(0, 500);
    const res = await apiClient.post('/staff-attendance/check-out', body);
    return res.data;
};

/**
 * 3. GET /api/v1/staff-attendance (StaffAttendanceListResponse)
 */
export const getStaffAttendance = async ({
    store_id,
    user_id,
    date_from,
    date_to,
    status,
    page = 1,
    page_size = 20,
} = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        user_id: user_id ? Number(user_id) : undefined,
        date_from,
        date_to,
        status,
        page: Math.max(1, Number(page) || 1),
        page_size: Math.min(100, Math.max(1, Number(page_size) || 20)),
    });
    const res = await apiClient.get('/staff-attendance', { params });
    return res.data;
};

/**
 * 4. POST /api/v1/staff-attendance/mark (StaffAttendanceMarkRequest, additionalProperties: false)
 */
export const markStaffAttendance = async ({
    user_id,
    store_id,
    attendance_date,
    status,
    check_in_at = null,
    check_out_at = null,
    notes = null,
}) => {
    const body = {
        user_id: Number(user_id),
        attendance_date,
        status,
    };
    if (store_id != null && Number(store_id) > 0) body.store_id = Number(store_id);
    if (check_in_at) body.check_in_at = check_in_at;
    if (check_out_at) body.check_out_at = check_out_at;
    if (typeof notes === 'string' && notes.trim()) body.notes = notes.trim().slice(0, 500);

    const res = await apiClient.post('/staff-attendance/mark', body);
    return res.data;
};

/**
 * 5. POST /api/v1/staff-attendance/rosters (ShiftScheduleCreate, additionalProperties: false)
 */
export const createStaffRoster = async ({
    user_id,
    store_id,
    shift_date,
    shift_name = 'Regular',
    start_time,
    end_time,
    notes = null,
}) => {
    const body = {
        user_id: Number(user_id),
        shift_date,
        shift_name: String(shift_name || 'Regular').trim().slice(0, 50),
        start_time,
        end_time,
    };
    if (store_id != null && Number(store_id) > 0) body.store_id = Number(store_id);
    if (typeof notes === 'string' && notes.trim()) body.notes = notes.trim().slice(0, 500);

    const res = await apiClient.post('/staff-attendance/rosters', body);
    return res.data;
};

/**
 * 6. GET /api/v1/staff-attendance/rosters (ShiftScheduleListResponse)
 */
export const getStaffRosters = async ({
    store_id,
    user_id,
    date_from,
    date_to,
    status,
    page = 1,
    page_size = 20,
} = {}) => {
    const params = cleanParams({
        store_id: store_id ? Number(store_id) : undefined,
        user_id: user_id ? Number(user_id) : undefined,
        date_from,
        date_to,
        status,
        page: Math.max(1, Number(page) || 1),
        page_size: Math.min(100, Math.max(1, Number(page_size) || 20)),
    });
    const res = await apiClient.get('/staff-attendance/rosters', { params });
    return res.data;
};

/**
 * 7. PUT /api/v1/staff-attendance/rosters/{schedule_id} (ShiftScheduleUpdate, additionalProperties: false)
 * Note: ShiftScheduleUpdate accepts ONLY shift_date, shift_name, start_time, end_time, status, notes.
 */
export const updateStaffRoster = async (
    scheduleId,
    { shift_date, shift_name, start_time, end_time, status, notes }
) => {
    if (!scheduleId) throw new Error('Schedule ID is required to update roster.');
    const body = {};
    if (shift_date !== undefined && shift_date !== '') body.shift_date = shift_date;
    if (shift_name !== undefined && shift_name !== '') body.shift_name = String(shift_name).trim().slice(0, 50);
    if (start_time !== undefined && start_time !== '') body.start_time = start_time;
    if (end_time !== undefined && end_time !== '') body.end_time = end_time;
    if (status !== undefined && status !== '') body.status = status;
    if (notes !== undefined) body.notes = notes && String(notes).trim() ? String(notes).trim().slice(0, 500) : null;

    const res = await apiClient.put(`/staff-attendance/rosters/${encodeURIComponent(scheduleId)}`, body);
    return res.data;
};

/**
 * 8. DELETE /api/v1/staff-attendance/rosters/{schedule_id}
 */
export const deleteStaffRoster = async (scheduleId) => {
    if (!scheduleId) throw new Error('Schedule ID is required to delete roster.');
    const res = await apiClient.delete(`/staff-attendance/rosters/${encodeURIComponent(scheduleId)}`);
    return res.data;
};

export default {
    inspectAttendanceBackendPermissions,
    checkInStaffAttendance,
    checkOutStaffAttendance,
    getStaffAttendance,
    markStaffAttendance,
    createStaffRoster,
    getStaffRosters,
    updateStaffRoster,
    deleteStaffRoster,
    ATTENDANCE_STATUS_OPTIONS,
    ROSTER_STATUS_OPTIONS,
};
