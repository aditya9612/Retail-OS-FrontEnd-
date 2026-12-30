import React from 'react';
import '../ui.css';
import './actions.css';

/**
 * Responsive horizontal or wrapped container for grouping action buttons
 * inside table action cells, card headers, modals, and toolbars.
 */
export const ActionGroup = ({
    children,
    align = 'start', // 'start' | 'center' | 'end' | 'between'
    gap = 'sm', // 'xs' | 'sm' | 'md'
    wrap = true,
    stackOnMobile = false,
    fullWidthOnMobile = false,
    className = '',
    style = {},
    role = 'group',
    ...props
}) => {
    const alignClass =
        align === 'end'
            ? 'ros-action-group--end'
            : align === 'center'
            ? 'ros-action-group--center'
            : align === 'between'
            ? 'ros-action-group--between'
            : '';

    const gapClass =
        gap === 'xs'
            ? 'ros-action-group--gap-xs'
            : gap === 'md'
            ? 'ros-action-group--gap-md'
            : 'ros-action-group--gap-sm';

    return (
        <div
            role={role}
            className={[
                'ros-action-group',
                alignClass,
                gapClass,
                wrap ? 'ros-action-group--wrap' : '',
                stackOnMobile ? 'ros-action-group--stack-mobile' : '',
                fullWidthOnMobile ? 'ros-action-group--full-mobile' : '',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            style={style}
            {...props}
        >
            {children}
        </div>
    );
};

export default ActionGroup;
