import apiClient from './api.js';

/**
 * Extract meaningful error message from backend error responses
 */
export const handleApiError = async (error) => {
    let message = null;

    // Handle Blob response errors (such as PDF endpoint returning JSON error)
    if (error?.response?.data instanceof Blob) {
        try {
            const text = await error.response.data.text();
            const json = JSON.parse(text);
            if (json.message) message = json.message;
            else if (json.detail) {
                message = typeof json.detail === 'string' ? json.detail : (json.detail.message || JSON.stringify(json.detail));
            }
        } catch (_) {
            // Not JSON in blob, fall through
        }
    }

    const data = error?.response?.data;
    if (!message && data) {
        if (typeof data.message === 'string' && data.message) {
            message = data.message;
        } else if (typeof data.detail === 'string' && data.detail) {
            message = data.detail;
        } else if (Array.isArray(data.detail) && data.detail.length > 0) {
            message = data.detail.map(d => d.msg || `${d.loc?.join('.')}: ${d.type}`).join('; ');
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
            message = data.errors.map(e => e.message || e.msg).join('; ');
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || JSON.stringify(data.detail);
        }
    }

    if (!message) {
        message = error?.message || 'An unexpected error occurred with the Credit Notes API.';
    }

    throw new Error(message);
};

/* ==========================================================================
   CREDIT NOTES MODULE APIS (/api/v1/credit-notes)
   Strictly aligned with OpenAPI specifications
   ========================================================================== */

/**
 * 1. GET /api/v1/credit-notes - List Credit Notes
 * @param {Object} [params]
 * @param {number} [params.invoice_id] - Optional filter by original invoice ID
 * @returns {Promise<Array>} List of CreditNoteResponse
 */
export const getCreditNotes = async (params = {}) => {
    try {
        const cleanParams = {};
        if (params.invoice_id && Number(params.invoice_id) > 0) {
            cleanParams.invoice_id = Number(params.invoice_id);
        }

        const response = await apiClient.get('/credit-notes', {
            params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
        });

        return Array.isArray(response.data)
            ? response.data
            : (response.data?.data || response.data?.items || response.data?.credit_notes || []);
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 2. POST /api/v1/credit-notes - Create Credit Note
 * Matches backend CreditNoteCreate OpenAPI schema (additionalProperties: false).
 * @param {Object} payload
 * @param {number|string} payload.invoice_id - Required positive integer Invoice ID
 * @param {number|string} payload.refund_amount - Required positive refund amount (<= 999999.99)
 * @param {string} [payload.reason] - Optional cancellation/refund reason (3–500 chars)
 * @param {string} [payload.refund_method] - Optional refund method: store_credit, cash, upi
 * @param {number|string} [payload.valid_days=90] - Optional validity period in days (1–365)
 * @param {string} [payload.notes] - Optional internal notes (3–500 chars)
 * @returns {Promise<Object>} CreditNoteResponse
 */
export const createCreditNote = async (payload = {}) => {
    try {
        const invoiceId = !isNaN(Number(payload.invoice_id)) ? Number(payload.invoice_id) : payload.invoice_id;
        const refundAmount = Number(payload.refund_amount != null ? payload.refund_amount : payload.amount);

        if (!invoiceId || Number(invoiceId) <= 0) {
            throw new Error('A valid Invoice ID is required to generate a credit note.');
        }

        if (isNaN(refundAmount) || refundAmount <= 0 || refundAmount > 999999.99) {
            throw new Error('Refund amount must be greater than 0 and up to ₹9,99,999.99.');
        }

        const sanitizedPayload = {
            invoice_id: Number(invoiceId),
            refund_amount: refundAmount,
        };

        if (payload.reason && String(payload.reason).trim().length >= 3) {
            sanitizedPayload.reason = String(payload.reason).trim().slice(0, 500);
        }
        if (payload.refund_method && String(payload.refund_method).trim()) {
            sanitizedPayload.refund_method = String(payload.refund_method).trim();
        }
        if (payload.valid_days !== undefined && payload.valid_days !== '' && payload.valid_days !== null) {
            const days = parseInt(payload.valid_days, 10);
            if (!isNaN(days) && days >= 1 && days <= 365) {
                sanitizedPayload.valid_days = days;
            }
        }
        if (payload.notes && String(payload.notes).trim().length >= 3) {
            sanitizedPayload.notes = String(payload.notes).trim().slice(0, 500);
        }

        const response = await apiClient.post('/credit-notes', sanitizedPayload);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 3. GET /api/v1/credit-notes/{credit_note_id} - Get Credit Note Details
 * @param {number|string} creditNoteId - Positive integer Credit Note ID
 * @returns {Promise<Object>} CreditNoteResponse
 */
export const getCreditNoteById = async (creditNoteId) => {
    try {
        if (!creditNoteId) {
            throw new Error('Credit Note ID is required.');
        }

        const response = await apiClient.get(`/credit-notes/${encodeURIComponent(creditNoteId)}`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 4. GET /api/v1/credit-notes/{credit_note_id}/pdf - Download or Preview Credit Note PDF
 * @param {number|string} creditNoteId - Positive integer Credit Note ID
 * @param {Object} [options]
 * @param {'download'|'preview'} [options.mode='download'] - Delivery mode: download or preview
 * @returns {Promise<{ success: boolean, url: string, blob?: Blob }>}
 */
export const getCreditNotePdf = async (creditNoteId, { mode = 'download' } = {}) => {
    try {
        if (!creditNoteId) {
            throw new Error('Credit Note ID is required to fetch PDF.');
        }

        const response = await apiClient.get(
            `/credit-notes/${encodeURIComponent(creditNoteId)}/pdf`,
            {
                params: { mode: mode === 'preview' ? 'preview' : 'download' },
                responseType: 'blob',
                headers: {
                    Accept: 'application/pdf, application/json',
                },
            }
        );

        // Verify response content-type is PDF
        const contentType = response.headers['content-type'] || '';
        if (!contentType.includes('application/pdf')) {
            // Might be JSON error returned as Blob
            if (response.data instanceof Blob) {
                const text = await response.data.text();
                let parsed = null;
                try {
                    parsed = JSON.parse(text);
                } catch (_) {
                    parsed = null;
                }
                if (parsed) {
                    throw new Error(parsed.message || parsed.detail || 'Received non-PDF response from server.');
                }
                throw new Error('Invalid PDF response received.');
            }
        }

        const blob = response.data instanceof Blob
            ? response.data
            : new Blob([response.data], { type: 'application/pdf' });

        const blobUrl = typeof window !== 'undefined' && window.URL
            ? window.URL.createObjectURL(blob)
            : null;

        if (mode === 'download' && typeof document !== 'undefined' && blobUrl) {
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = `Credit_Note_${creditNoteId}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
            return { success: true, url: blobUrl };
        }

        return { success: true, url: blobUrl, blob };
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * Convenient alias for downloading Credit Note PDF
 */
export const downloadCreditNotePdf = async (creditNoteId) => {
    return getCreditNotePdf(creditNoteId, { mode: 'download' });
};

/**
 * Convenient alias for previewing Credit Note PDF
 */
/**
 * Convenient alias for previewing Credit Note PDF
 */
export const previewCreditNotePdf = async (creditNoteId) => {
    return getCreditNotePdf(creditNoteId, { mode: 'preview' });
};

/**
 * 5. POST /api/v1/credit-notes/validate - Validate Credit Note at POS Checkout
 * @param {string} creditNoteNo - e.g. 'CN-2026-000001'
 * @param {number|string} billAmount - positive total bill amount
 */
export const validateCreditNote = async (creditNoteNo, billAmount) => {
    try {
        if (!creditNoteNo) throw new Error('Credit Note number is required.');
        const cleanNo = String(creditNoteNo).trim();
        const cleanAmt = Number(billAmount) || 0;
        const response = await apiClient.post('/credit-notes/validate', {
            credit_note_no: cleanNo,
            bill_amount: cleanAmt,
        });
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 6. POST /api/v1/credit-notes/redeem - Redeem Credit Note towards Bill
 * @param {Object} payload
 * @param {string} payload.credit_note_no
 * @param {number} payload.amount_to_redeem
 * @param {number} [payload.invoice_id]
 * @param {number} [payload.order_id]
 * @param {string} [payload.notes]
 */
export const redeemCreditNote = async (payload) => {
    try {
        const creditNoteNo = String(payload.credit_note_no || payload.credit_note_number || '').trim();
        const redeemAmt = Number(
            payload.amount_to_redeem != null 
                ? payload.amount_to_redeem 
                : payload.redeem_amount != null 
                    ? payload.redeem_amount 
                    : payload.amount
        );

        if (!creditNoteNo) throw new Error('Credit Note number is required.');
        if (isNaN(redeemAmt) || redeemAmt <= 0) {
            throw new Error('A positive redemption amount is required.');
        }

        const body = {
            credit_note_no: creditNoteNo,
            amount_to_redeem: redeemAmt,
        };
        if (payload.invoice_id) body.invoice_id = Number(payload.invoice_id) || payload.invoice_id;
        if (payload.order_id) body.order_id = Number(payload.order_id) || payload.order_id;
        if (payload.notes && String(payload.notes).trim().length >= 3) {
            body.notes = String(payload.notes).trim().slice(0, 255);
        }

        const response = await apiClient.post('/credit-notes/redeem', body);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 7. GET /api/v1/credit-notes/by-number/{credit_note_no} - Lookup Credit Note by Number
 * @param {string} creditNoteNo
 */
export const getCreditNoteByNumber = async (creditNoteNo) => {
    try {
        if (!creditNoteNo) throw new Error('Credit Note number is required.');
        const response = await apiClient.get(`/credit-notes/by-number/${encodeURIComponent(String(creditNoteNo).trim())}`);
        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

/**
 * 8. GET /api/v1/credit-notes/{credit_note_id}/thermal - Export Credit Note Thermal Slip (80mm ESC/POS)
 * @param {number|string} creditNoteId
 * @param {Object} [options]
 * @param {'preview'|'download'|'raw'} [options.mode='preview']
 */
export const getCreditNoteThermal = async (creditNoteId, { mode = 'preview' } = {}) => {
    try {
        if (!creditNoteId) throw new Error('Credit Note ID is required.');
        const isBinaryMode = mode === 'preview' || mode === 'pdf' || mode === 'download';
        const response = await apiClient.get(`/credit-notes/${encodeURIComponent(creditNoteId)}/thermal`, {
            params: { mode },
            responseType: isBinaryMode ? 'blob' : 'json',
        });

        if (isBinaryMode) {
            const contentType = (response.headers?.['content-type'] || '').toLowerCase();
            if (contentType.includes('application/json') && response.data instanceof Blob) {
                const text = await response.data.text();
                let parsed = null;
                try {
                    parsed = JSON.parse(text);
                } catch (_) {
                    parsed = null;
                }
                if (parsed && (parsed.detail || parsed.message)) {
                    throw new Error(parsed.message || (typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail)));
                }
                return parsed ?? text;
            }
            const resolvedType = contentType || (mode === 'pdf' ? 'application/pdf' : 'image/png');
            const blob = response.data instanceof Blob
                ? response.data
                : new Blob([response.data], { type: resolvedType });
            const url = window.URL.createObjectURL(blob);
            return { success: true, url, blob, contentType: resolvedType };
        }

        return response.data;
    } catch (e) {
        return await handleApiError(e);
    }
};

export default {
    getCreditNotes,
    createCreditNote,
    getCreditNoteById,
    getCreditNoteByNumber,
    getCreditNotePdf,
    downloadCreditNotePdf,
    previewCreditNotePdf,
    validateCreditNote,
    redeemCreditNote,
    getCreditNoteThermal,
};
