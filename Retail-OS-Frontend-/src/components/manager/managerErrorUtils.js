/**
 * Extract readable error message + FastAPI 422 field-level validation errors
 * matching Retail-OS Manager UI error handling contracts (403, 409/400, 422).
 */
export const parseManagerApiError = async (err, fallback = 'Request failed. Please try again.') => {
    const status = err?.response?.status ?? null;
    let data = err?.response?.data;

    if (data instanceof Blob) {
        try {
            const text = await data.text();
            data = JSON.parse(text);
        } catch {
            data = null;
        }
    }

    const fieldErrors = {};
    let message = '';

    if (data) {
        if (Array.isArray(data.detail)) {
            const parts = [];
            data.detail.forEach((item) => {
                if (typeof item === 'string') {
                    parts.push(item);
                    return;
                }
                const loc = Array.isArray(item?.loc) ? item.loc : [];
                const fieldKey = loc.length > 0 ? String(loc[loc.length - 1]) : '';
                const msg = item?.msg || item?.message || 'Invalid value';
                if (fieldKey && !['body', 'query', 'path'].includes(fieldKey)) {
                    fieldErrors[fieldKey] = msg;
                }
                parts.push(fieldKey ? `${fieldKey}: ${msg}` : msg);
            });
            message = parts.join('; ');
        } else if (typeof data.detail === 'string' && data.detail.trim()) {
            message = data.detail;
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || data.detail.msg || JSON.stringify(data.detail);
        } else if (typeof data.message === 'string' && data.message.trim()) {
            message = data.message;
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
            message = data.errors.map((e) => e.message || e.msg || String(e)).join('; ');
        }
    }

    if (!message) {
        message = err?.message || fallback;
    }

    return {
        status,
        message,
        fieldErrors,
        isForbidden: status === 403,
        isConflict: status === 409,
        isValidation: status === 422,
    };
};

/**
 * Synchronous error parser for standard JSON Axios errors.
 */
export const extractManagerError = (err, fallback = 'Request failed. Please try again.') => {
    const status = err?.response?.status ?? null;
    const data = err?.response?.data;
    const fieldErrors = {};
    let message = '';

    if (data) {
        if (Array.isArray(data.detail)) {
            const parts = [];
            data.detail.forEach((item) => {
                if (typeof item === 'string') {
                    parts.push(item);
                    return;
                }
                const loc = Array.isArray(item?.loc) ? item.loc : [];
                const fieldKey = loc.length > 0 ? String(loc[loc.length - 1]) : '';
                const msg = item?.msg || item?.message || 'Invalid value';
                if (fieldKey && !['body', 'query', 'path'].includes(fieldKey)) {
                    fieldErrors[fieldKey] = msg;
                }
                parts.push(fieldKey ? `${fieldKey}: ${msg}` : msg);
            });
            message = parts.join('; ');
        } else if (typeof data.detail === 'string' && data.detail.trim()) {
            message = data.detail;
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || data.detail.msg || JSON.stringify(data.detail);
        } else if (typeof data.message === 'string' && data.message.trim()) {
            message = data.message;
        }
    }

    return {
        status,
        message: message || err?.message || fallback,
        fieldErrors,
        isForbidden: status === 403,
        isConflict: status === 409,
        isValidation: status === 422,
    };
};

/**
 * Normalize ListWithCountsResponse or plain array API responses.
 */
export const normalizeListResponse = (payload, fallbackPageSize = 20) => {
    if (Array.isArray(payload)) {
        return {
            items: payload,
            total: payload.length,
            page: 1,
            pageSize: fallbackPageSize,
            totalPages: Math.max(1, Math.ceil(payload.length / fallbackPageSize)),
            counts: {},
        };
    }
    const items =
        (Array.isArray(payload?.items) && payload.items) ||
        (Array.isArray(payload?.data) && payload.data) ||
        (Array.isArray(payload?.results) && payload.results) ||
        (Array.isArray(payload?.logs) && payload.logs) ||
        (Array.isArray(payload?.shifts) && payload.shifts) ||
        (Array.isArray(payload?.expenses) && payload.expenses) ||
        (Array.isArray(payload?.reviews) && payload.reviews) ||
        (Array.isArray(payload?.staff) && payload.staff) ||
        [];

    const total = Number(payload?.total ?? payload?.counts?.total ?? items.length) || 0;
    const page = Number(payload?.page ?? 1) || 1;
    const pageSize = Number(payload?.page_size ?? fallbackPageSize) || fallbackPageSize;
    const totalPages = Number(payload?.total_pages ?? Math.max(1, Math.ceil(total / Math.max(1, pageSize))));

    return {
        items,
        total,
        page,
        pageSize,
        totalPages,
        counts: payload?.counts || {},
    };
};
