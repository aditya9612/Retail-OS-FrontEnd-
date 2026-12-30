import React from 'react';
import { ActionButton as SharedActionButton } from './actions/ActionButton';
import { ActionGroup } from './actions/ActionGroup';

const LEGACY_INTENT_MAP = {
    neutral: 'neutral',
    default: 'neutral',
    view: 'view',
    edit: 'edit',
    delete: 'delete',
    danger: 'delete',
    cancel: 'delete',
    approve: 'approve',
    success: 'approve',
    whatsapp: 'whatsapp',
    download: 'download',
    reject: 'reject',
    warning: 'reject',
    info: 'info',
    print: 'info',
    pdf: 'pdf',
    more: 'neutral',
};

/**
 * Backward-compatible adapter over ./actions/ActionButton for legacy ui / Common callers.
 * Preserves original defaults: size="sm" (28x28), intent="neutral", and subtle legacy intents.
 */
export const ActionButton = ({
    intent,
    tone,
    variant,
    size = 'sm',
    ...props
}) => {
    const resolvedVariant =
        variant !== undefined
            ? variant
            : LEGACY_INTENT_MAP[intent || tone || 'neutral'] || 'neutral';

    return (
        <SharedActionButton
            variant={resolvedVariant}
            size={size}
            {...props}
        />
    );
};

/**
 * Backward-compatible wrapper over ./actions/ActionGroup.
 * Preserves wrap={false} default expected by table action columns.
 */
export const ActionButtonGroup = ({
    wrap = false,
    ...props
}) => (
    <ActionGroup wrap={wrap} {...props} />
);

export default ActionButton;
