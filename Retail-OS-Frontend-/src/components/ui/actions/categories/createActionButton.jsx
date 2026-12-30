import React from 'react';
import { ActionButton } from '../ActionButton';
import { ACTION_CONFIG } from '../actionConfig';

/**
 * Factory helper that turns an entry in ACTION_CONFIG into a zero-boilerplate
 * React component while keeping all ActionButton props fully customizable.
 */
export const createActionButton = (actionKey, overrides = {}) => {
    const config = ACTION_CONFIG[actionKey] || {};
    const displayLabel = overrides.label ?? config.label ?? actionKey;

    const PresetActionButton = ({
        label = displayLabel,
        variant = overrides.variant ?? config.variant ?? 'secondary',
        iconKey = overrides.iconKey ?? config.iconKey,
        iconPosition = overrides.iconPosition ?? config.iconPosition ?? 'left',
        tooltip = overrides.tooltip ?? config.tooltip ?? displayLabel,
        confirm = config.confirm ?? false,
        confirmTitle = config.confirmTitle,
        confirmMessage = config.confirmMessage,
        confirmVariant = config.confirmVariant,
        children,
        ...props
    }) => (
        <ActionButton
            variant={variant}
            iconKey={iconKey}
            iconPosition={iconPosition}
            label={children !== undefined ? undefined : label}
            tooltip={tooltip}
            confirm={confirm}
            confirmTitle={confirmTitle}
            confirmMessage={confirmMessage}
            confirmVariant={confirmVariant}
            {...props}
        >
            {children}
        </ActionButton>
    );

    const pascalName = `${actionKey.charAt(0).toUpperCase()}${actionKey.slice(1)}Button`;
    PresetActionButton.displayName = pascalName;
    PresetActionButton.actionKey = actionKey;
    PresetActionButton.category = config.category || 'utilities';

    return PresetActionButton;
};

export default createActionButton;
