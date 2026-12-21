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

export const STORE_EXPENSE_CATEGORIES = [
    'Rent',
    'Utilities',
    'Salary',
    'Maintenance',
    'Travel',
    'Office Supplies',
    'Office',
    'Marketing',
    'Other',
];

export const STORE_EXPENSE_PAYMENT_METHODS = [
    { value: 'cash', label: 'Cash' },
    { value: 'upi', label: 'UPI' },
    { value: 'card', label: 'Card' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'cheque', label: 'Cheque' },
    { value: 'other', label: 'Other' },
];

/**
 * GET /api/v1/store-expenses
 */
export const getStoreExpenses = async (params = {}) => {
    const res = await apiClient.get('/store-expenses', { params: cleanParams(params) });
    return res.data;
};

/**
 * POST /api/v1/store-expenses
 */
export const createStoreExpense = async (payload) => {
    const res = await apiClient.post('/store-expenses', payload);
    return res.data;
};

/**
 * PUT /api/v1/store-expenses/{expense_id}
 */
export const updateStoreExpense = async (expenseId, payload) => {
    const res = await apiClient.put(`/store-expenses/${encodeURIComponent(expenseId)}`, payload);
    return res.data;
};

/**
 * DELETE /api/v1/store-expenses/{expense_id}
 */
export const deleteStoreExpense = async (expenseId) => {
    const res = await apiClient.delete(`/store-expenses/${encodeURIComponent(expenseId)}`);
    return res.data;
};

/**
 * GET /api/v1/store-expenses/summary
 */
export const getStoreExpenseSummary = async (params = {}) => {
    const res = await apiClient.get('/store-expenses/summary', { params: cleanParams(params) });
    return res.data;
};

/**
 * GET /api/v1/store-expenses/daily-report
 */
export const getStoreExpenseDailyReport = async (params = {}) => {
    const res = await apiClient.get('/store-expenses/daily-report', { params: cleanParams(params) });
    return res.data;
};

export default {
    getStoreExpenses,
    createStoreExpense,
    updateStoreExpense,
    deleteStoreExpense,
    getStoreExpenseSummary,
    getStoreExpenseDailyReport,
    STORE_EXPENSE_CATEGORIES,
    STORE_EXPENSE_PAYMENT_METHODS,
};
