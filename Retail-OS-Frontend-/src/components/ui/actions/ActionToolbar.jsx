import React from 'react';
import { ActionDropdown } from './ActionDropdown';
import { ActionGroup } from './ActionGroup';
import './actions.css';

/**
 * Responsive toolbar layout combining left-side filters/search/context,
 * primary action buttons on the right, and optional overflow dropdown actions.
 */
export const ActionToolbar = ({
    left = null,
    right = null,
    actions = null,
    dropdownItems = null,
    dropdownLabel = 'More',
    className = '',
    style = {},
    children,
}) => (
    <div className={`ros-action-toolbar ${className}`.trim()} style={style}>
        {left !== null && left !== undefined && (
            <div className="ros-action-toolbar-left">{left}</div>
        )}

        <div className="ros-action-toolbar-right">
            {actions}
            {right}
            {children && <ActionGroup wrap>{children}</ActionGroup>}
            {Array.isArray(dropdownItems) && dropdownItems.length > 0 && (
                <ActionDropdown
                    items={dropdownItems}
                    label={dropdownLabel}
                    variant="secondary"
                    size="md"
                />
            )}
        </div>
    </div>
);

export default ActionToolbar;
