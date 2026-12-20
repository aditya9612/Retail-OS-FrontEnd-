import apiClient from './api';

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
 * GET /api/v1/pos/shifts
 */
export const getPosShifts = async (params = {}) => {
    const res = await apiClient.get('/pos/shifts', { params: cleanParams(params) });
    return res.data;
};

/**
 * GET /api/v1/pos/shifts/{shift_id}
 */
export const getPosShiftById = async (shiftId) => {
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}`);
    return res.data;
};

/**
 * GET /api/v1/pos/shifts/{shift_id}/x-report
 */
export const getPosShiftXReport = async (shiftId) => {
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}/x-report`);
    return res.data;
};

/**
 * GET /api/v1/pos/shifts/{shift_id}/cash-movements
 */
export const getPosShiftCashMovements = async (shiftId) => {
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}/cash-movements`);
    return res.data;
};

/**
 * POST /api/v1/pos/shifts/{shift_id}/force-close
 * @param {number|string} shiftId
 * @param {Object} payload - { closing_cash_counted, reason, denominations?, notes? }
 */
export const forceClosePosShift = async (shiftId, payload) => {
    const res = await apiClient.post(`/pos/shifts/${encodeURIComponent(shiftId)}/force-close`, payload);
    return res.data;
};

/**
 * GET /api/v1/pos/shifts/{shift_id}/z-report
 */
export const getPosShiftZReport = async (shiftId) => {
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}/z-report`);
    return res.data;
};

/**
 * GET /api/v1/pos/shifts/{shift_id}/z-report/pdf
 */
export const getPosShiftZReportPdf = async (shiftId, { format = 'pdf', mode = 'preview' } = {}) => {
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}/z-report/pdf`, {
        params: { format, mode },
        responseType: 'blob',
    });
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    return {
        success: true,
        url,
        blob,
        mimeType: blob.type || 'application/pdf',
        filename: `Z_Report_Shift_${shiftId}.${format === 'csv' ? 'csv' : 'pdf'}`,
    };
};

/**
 * GET /api/v1/pos/shifts/{shift_id}/z-report/thermal
 */
export const getPosShiftZReportThermal = async (shiftId, { mode = 'view' } = {}) => {
    const isBinary = mode === 'preview' || mode === 'pdf';
    const res = await apiClient.get(`/pos/shifts/${encodeURIComponent(shiftId)}/z-report/thermal`, {
        params: { mode },
        responseType: isBinary ? 'blob' : 'json',
    });
    if (isBinary) {
        const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: mode === 'pdf' ? 'application/pdf' : 'image/png' });
        const url = window.URL.createObjectURL(blob);
        return {
            success: true,
            url,
            blob,
            mimeType: blob.type || (mode === 'pdf' ? 'application/pdf' : 'image/png'),
            mode,
        };
    }
    return res.data;
};

export default {
    getPosShifts,
    getPosShiftById,
    getPosShiftXReport,
    getPosShiftCashMovements,
    forceClosePosShift,
    getPosShiftZReport,
    getPosShiftZReportPdf,
    getPosShiftZReportThermal,
};
