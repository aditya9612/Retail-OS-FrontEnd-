import React from 'react';

/**
 * Accessible sliding ON/OFF toggle switch for active/inactive status in Manager tables.
 */
const StatusToggle = ({
    checked = false,
    disabled = false,
    onChange,
    title,
    ariaLabel,
}) => {
    const label = ariaLabel || title || (checked ? 'Deactivate' : 'Activate');

    return (
        <button
            type="button"
            role="switch"
            aria-checked={Boolean(checked)}
            aria-label={label}
            title={title || label}
            disabled={disabled}
            onClick={onChange}
            style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                width: 38,
                height: 22,
                padding: 2,
                borderRadius: 999,
                border: 'none',
                background: checked ? '#10b981' : '#cbd5e1',
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.55 : 1,
                transition: 'background-color 0.2s ease',
                flexShrink: 0,
            }}
        >
            <span
                style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: '#ffffff',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.25)',
                    transform: checked ? 'translateX(16px)' : 'translateX(0)',
                    transition: 'transform 0.2s ease',
                }}
            />
        </button>
    );
};

export default StatusToggle;
