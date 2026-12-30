import React from 'react';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const NAME_REGEX = /^[A-Za-z\s.'-]+$/;
export const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const AADHAAR_REGEX = /^\d{12}$/;
export const HSN_REGEX = /^\d{4,8}$/;
export const PASSWORD_SPECIAL_REGEX = /[!@#$%^&*(),.?":{}|<>_\-\\[\]/+=~`';]/;

export const normalizePhone10 = (raw) => {
    const clean = String(raw || '').trim().replace(/[\s-]/g, '');
    if (!INDIAN_PHONE_REGEX.test(clean)) return clean;
    return clean.slice(-10);
};

export const validateEmail = (value, { required = true, label = 'Email address' } = {}) => {
    const clean = String(value || '').trim();
    if (!clean) return required ? `${label} is required.` : '';
    if (!EMAIL_REGEX.test(clean)) return 'Enter a valid email address.';
    return '';
};

export const validateIndianPhone = (value, { required = true, label = 'Mobile number' } = {}) => {
    const raw = String(value || '').trim().replace(/[\s-]/g, '');
    if (!raw) return required ? `${label} is required.` : '';
    if (!INDIAN_PHONE_REGEX.test(raw)) return 'Enter a valid 10-digit Indian mobile number.';
    return '';
};

export const validateRequiredText = (value, label, { min = 1, max } = {}) => {
    const clean = String(value || '').trim();
    if (!clean) return `${label} is required.`;
    if (min > 1 && clean.length < min) return `${label} must be at least ${min} characters.`;
    if (max && clean.length > max) return `${label} cannot exceed ${max} characters.`;
    return '';
};

export const validatePositiveNumber = (value, label, { required = true, min = 0.01, max } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return required ? `${label} is required.` : '';
    const num = Number(raw);
    if (!Number.isFinite(num)) return `Enter a valid ${label.toLowerCase()}.`;
    if (num < min) return min === 0 ? `${label} cannot be negative.` : `${label} must be at least ${min}.`;
    if (max != null && num > max) return `${label} cannot exceed ${max}.`;
    return '';
};

export const validatePositiveInt = (value, label, { required = true, min = 1, max } = {}) => {
    const raw = String(value ?? '').trim();
    if (!raw) return required ? `${label} is required.` : '';
    const num = Number(raw);
    if (!Number.isInteger(num) || num < min) return `${label} must be a whole number (${min}+).`;
    if (max != null && num > max) return `${label} cannot exceed ${max}.`;
    return '';
};

export const validateGstin = (value, { required = false } = {}) => {
    const clean = String(value || '').trim().toUpperCase();
    if (!clean) return required ? 'GSTIN is required.' : '';
    if (!GSTIN_REGEX.test(clean)) return 'Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5).';
    return '';
};

export const validatePan = (value, { required = false } = {}) => {
    const clean = String(value || '').trim().toUpperCase();
    if (!clean) return required ? 'PAN number is required.' : '';
    if (!PAN_REGEX.test(clean)) return 'Invalid PAN format (e.g. ABCDE1234F).';
    return '';
};

export const validateAadhaar = (value, { required = false } = {}) => {
    const clean = String(value || '').trim();
    if (!clean) return required ? 'Aadhaar number is required.' : '';
    if (!AADHAAR_REGEX.test(clean)) return 'Aadhaar number must be 12 digits.';
    return '';
};

export const validateHsnCode = (value) => {
    const clean = String(value || '').trim();
    if (!clean) return 'HSN/SAC code is required.';
    if (!HSN_REGEX.test(clean)) return 'HSN/SAC code must be 4 to 8 digits.';
    return '';
};

export const validateStrongPassword = (value, { required = true, label = 'Password' } = {}) => {
    const pwd = String(value || '');
    if (!pwd) return required ? `${label} is required.` : '';
    if (
        pwd.length < 8 ||
        !/[A-Z]/.test(pwd) ||
        !/[a-z]/.test(pwd) ||
        !/\d/.test(pwd) ||
        !PASSWORD_SPECIAL_REGEX.test(pwd)
    ) {
        return 'Min 8 chars with uppercase, lowercase, number, and special character.';
    }
    return '';
};

/**
 * Normalize backend error (especially FastAPI 422 Pydantic validation arrays)
 * into a concise message plus field-keyed validation errors.
 */
export const extractApiValidation = (err, fallback = 'Request failed. Please try again.') => {
    const status = err?.response?.status ?? err?.status ?? null;
    const data = err?.response?.data;
    const fieldErrors = {};
    let message = '';

    const isNetworkError = Boolean(
        !err?.response &&
        (err?.isAxiosError || err?.code === 'ERR_NETWORK' || /network|timeout/i.test(err?.message || ''))
    );

    if (data) {
        if (Array.isArray(data.detail)) {
            const parts = [];
            data.detail.forEach((item) => {
                if (typeof item === 'string') {
                    parts.push(item);
                    return;
                }
                const loc = Array.isArray(item?.loc) ? item.loc : [];
                const rawKey = loc.length > 0 ? String(loc[loc.length - 1]) : '';
                const msg = item?.msg || item?.message || 'Invalid value';
                if (rawKey && !['body', 'query', 'path'].includes(rawKey)) {
                    fieldErrors[rawKey] = msg.replace(/^Value error,\s*/i, '');
                }
                parts.push(rawKey ? `${rawKey}: ${msg}` : msg);
            });
            message = parts.join('; ');
        } else if (typeof data.detail === 'string' && data.detail.trim()) {
            message = data.detail.trim();
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || data.detail.msg || '';
        } else if (typeof data.message === 'string' && data.message.trim()) {
            message = data.message.trim();
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
            message = data.errors.map((e) => e.message || e.msg || String(e)).join('; ');
        }
    }

    if (!message) {
        message = isNetworkError
            ? 'Network unavailable. Please check your connection and try again.'
            : (err?.message || fallback);
    }

    return {
        status,
        message,
        fieldErrors,
        isNetworkError,
        hasFieldErrors: Object.keys(fieldErrors).length > 0,
    };
};

export const getFieldInputStyle = (hasError, baseStyle = {}) => (
    hasError
        ? {
              ...baseStyle,
              borderColor: '#ef4444',
              boxShadow: '0 0 0 1px rgba(239, 68, 68, 0.22)',
          }
        : baseStyle
);

export const FieldError = ({ error }) => {
    if (!error) return null;
    return React.createElement(
        'span',
        {
            role: 'alert',
            style: {
                display: 'block',
                fontSize: 11.5,
                lineHeight: 1.35,
                color: '#dc2626',
                fontWeight: 500,
                marginTop: 4,
            },
        },
        error
    );
};
