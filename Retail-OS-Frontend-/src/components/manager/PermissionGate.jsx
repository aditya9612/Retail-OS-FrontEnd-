import React from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * Renders children only when the current user holds the required permission(s).
 * Supports single `permission`, `anyOf: string[]`, or optional `fallback`.
 */
const PermissionGate = ({ permission, anyOf, fallback = null, children }) => {
    const { hasPermission, hasAnyPermission } = useAuth();

    if (permission && !hasPermission(permission)) {
        return fallback;
    }

    if (Array.isArray(anyOf) && anyOf.length > 0 && !hasAnyPermission(anyOf)) {
        return fallback;
    }

    return <>{children}</>;
};

export default PermissionGate;
