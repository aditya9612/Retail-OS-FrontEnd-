import apiClient, { extractApiError } from './api';

export const discoverPrinters = async (config = {}) => {
    try {
        const res = await apiClient.get('/printer/discover', config);
        return res?.data?.data ?? res?.data ?? [];
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to discover printers'));
    }
};

export const listPrinters = async (params = {}, config = {}) => {
    try {
        const res = await apiClient.get('/printer', { ...config, params });
        return res?.data?.data ?? res?.data ?? [];
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to fetch printers'));
    }
};

export const createPrinter = async (payload, config = {}) => {
    try {
        const res = await apiClient.post('/printer', payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to create printer'));
    }
};

export const updatePrinter = async (id, payload, config = {}) => {
    try {
        const res = await apiClient.put(`/printer/${id}`, payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to update printer'));
    }
};

export const setDefaultPrinter = async (printerId, config = {}) => {
    try {
        const res = await apiClient.post('/printer/set-default', { printer_id: printerId }, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to set default printer'));
    }
};

export const testPrinter = async (id, payload = {}, config = {}) => {
    try {
        const res = await apiClient.post(`/printer/${id}/test`, payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Test print failed'));
    }
};

export const deletePrinter = async (id, config = {}) => {
    try {
        const res = await apiClient.delete(`/printer/${id}`, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to delete printer'));
    }
};

export const getPrintJobHistory = async ({ page = 1, page_size = 20 } = {}, config = {}) => {
    try {
        const res = await apiClient.get('/printer/jobs/history', {
            ...config,
            params: { page, page_size },
        });
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to fetch print job history'));
    }
};

export const printCartReceipt = async (payload, config = {}) => {
    try {
        const res = await apiClient.post('/billing/cart/print', payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to print cart receipt'));
    }
};

export const printInvoice = async (invoiceId, payload = {}, config = {}) => {
    try {
        const res = await apiClient.post(`/invoices/${invoiceId}/print`, payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to print invoice'));
    }
};

export const reprintInvoice = async (invoiceId, payload = {}, config = {}) => {
    try {
        const res = await apiClient.post(`/invoices/${invoiceId}/reprint`, payload, config);
        return res?.data?.data ?? res?.data;
    } catch (err) {
        throw new Error(extractApiError(err, 'Failed to reprint invoice'));
    }
};

export default {
    discoverPrinters,
    listPrinters,
    createPrinter,
    updatePrinter,
    setDefaultPrinter,
    testPrinter,
    deletePrinter,
    getPrintJobHistory,
    printCartReceipt,
    printInvoice,
    reprintInvoice,
};
