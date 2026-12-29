import api from './api';

const staffAttendanceService = {
    // ── Staff Attendance ──────────────────────────────────────────────────
    checkIn: async (payload = {}) => {
        const res = await api.post('/staff-attendance/check-in', payload);
        return res.data;
    },

    checkOut: async (payload = {}) => {
        const res = await api.post('/staff-attendance/check-out', payload);
        return res.data;
    },

    listAttendance: async (params = {}) => {
        const res = await api.get('/staff-attendance', { params });
        return res.data;
    },

    getAttendanceSummary: async (params = {}) => {
        const res = await api.get('/staff-attendance/summary', { params });
        return res.data;
    },

    getAttendanceDetail: async (attendanceId) => {
        const res = await api.get(`/staff-attendance/${attendanceId}`);
        return res.data;
    },

    markAttendance: async (payload) => {
        const res = await api.post('/staff-attendance/mark', payload);
        return res.data;
    },

    // ── Shift Management / Rosters ────────────────────────────────────────
    listRosters: async (params = {}) => {
        const res = await api.get('/staff-attendance/rosters', { params });
        return res.data;
    },

    createRoster: async (payload) => {
        const res = await api.post('/staff-attendance/rosters', payload);
        return res.data;
    },

    updateRoster: async (scheduleId, payload) => {
        const res = await api.put(`/staff-attendance/rosters/${scheduleId}`, payload);
        return res.data;
    },

    deleteRoster: async (scheduleId) => {
        const res = await api.delete(`/staff-attendance/rosters/${scheduleId}`);
        return res.data;
    },

    // ── Cashier Performance & Staff Activity ──────────────────────────────
    getCashierPerformance: async (params = {}) => {
        const res = await api.get('/reports/cashier-performance', { params });
        return res.data;
    },

    getStaffActivityReport: async (params = {}) => {
        const res = await api.get('/reports/staff-activity', { params });
        return res.data;
    },

    getAuditLogs: async (params = {}) => {
        const res = await api.get('/audit-logs', { params });
        return res.data;
    },

    getSales: async (params = {}) => {
        const res = await api.get('/sales', { params });
        return res.data;
    },
};

export default staffAttendanceService;
