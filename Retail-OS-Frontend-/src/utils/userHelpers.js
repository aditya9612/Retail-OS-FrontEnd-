import { getStoredTokenPayload } from './tokenStorage';

/**
 * Generate user initials from a full name string.
 * Examples:
 * - "Rahul Patil"  -> "RP"
 * - "Admin User"   -> "AU"
 * - "Super Admin"  -> "SA"
 * - "Admin"        -> "A"
 * - ""             -> "A"
 */
export const getInitials = (name) => {
    if (!name || typeof name !== 'string') return 'A';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'A';
    if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
};

/**
 * Format a human-readable display name from an identifier (email, username, or phone).
 * Examples:
 * - "rahul.patil@example.com" -> "Rahul Patil"
 * - "admin@retailos.com"      -> "Admin"
 * - "john.doe@company.com"    -> "John Doe"
 * - "super_admin@gmail.com"   -> "Super Admin"
 * - "admin"                   -> "Admin"
 */
export const formatNameFromIdentifier = (identifier, fallback = 'Admin') => {
    if (!identifier || typeof identifier !== 'string') return fallback;
    const trimmed = identifier.trim();
    if (!trimmed) return fallback;

    // If identifier is email
    if (trimmed.includes('@')) {
        const local = trimmed.split('@')[0];
        if (!local) return fallback;
        const cleaned = local.replace(/[._\-+]+/g, ' ').trim();
        if (!cleaned) return fallback;
        return cleaned
            .split(/\s+/)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
    }

    // If pure number (phone)
    if (/^\+?\d+$/.test(trimmed)) {
        return fallback;
    }

    // Alphanumeric identifier / username
    const cleaned = trimmed.replace(/[._\-+]+/g, ' ').trim();
    return (
        cleaned
            .split(/\s+/)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ') || fallback
    );
};

/**
 * Resolve display user info (name, email, role, initials) from stored user, token payload, and credentials.
 */
export const resolveUserInfo = (user = {}, fallbackIdentifier = '') => {
    const id = user?.email || user?.identifier || fallbackIdentifier || '';

    // 1. Resolve Name
    let rawName =
        user?.full_name ||
        user?.name ||
        user?.username ||
        user?.user_name ||
        user?.admin_name;

    const credentialsName = id
        ? formatNameFromIdentifier(id, 'Admin')
        : 'Admin';

    let name;
    if (user?.is_custom_name && rawName && rawName.trim()) {
        name = rawName.trim();
    } else if (rawName && rawName.trim()) {
        name = rawName.trim();
    } else {
        name = credentialsName;
    }

    // 2. Resolve Email
    let email = user?.email;
    if (!email) {
        if (user?.identifier && user.identifier.includes('@')) {
            email = user.identifier;
        } else if (fallbackIdentifier && fallbackIdentifier.includes('@')) {
            email = fallbackIdentifier;
        } else {
            email = 'admin@retailos.com';
        }
    }

    // 3. Resolve Role
    let role =
        user?.role?.name ||
        (typeof user?.role === 'string' ? user.role : null);

    if (!role || role.toLowerCase() === 'employee' || role.toLowerCase() === 'user') {
        const idLower = (email || user?.identifier || fallbackIdentifier || '').toLowerCase();
        if (idLower.includes('admin')) {
            role = 'Admin';
        } else if (!role) {
            role = 'Admin';
        }
    }

    // 4. Initials
    const initials = getInitials(name);

    return { name, email, role, initials };
};

/**
 * Reads active session user metadata combined with decoded JWT claims.
 */
export const getSessionUserWithClaims = () => {
    let storedUser = null;
    try {
        if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem('user');
            if (raw) storedUser = JSON.parse(raw);
        }
    } catch {
        storedUser = null;
    }
    const tokenClaims = typeof getStoredTokenPayload === 'function' ? getStoredTokenPayload() : null;
    if (!storedUser && !tokenClaims) return null;
    return {
        ...(tokenClaims && typeof tokenClaims === 'object' ? tokenClaims : {}),
        ...(storedUser && typeof storedUser === 'object' ? storedUser : {}),
        permissions: Array.isArray(storedUser?.permissions)
            ? storedUser.permissions
            : (Array.isArray(tokenClaims?.permissions) ? tokenClaims.permissions : []),
    };
};

/**
 * Resolves Product Master RBAC permissions from current session role & claims.
 */
export const resolveProductPermissions = (sessionUser = getSessionUserWithClaims()) => {
    if (!sessionUser) {
        return { canView: true, canCreate: true, canEdit: true, canDelete: true, role: 'admin' };
    }

    const roleVal =
        sessionUser.role?.name ||
        sessionUser.role_name ||
        (typeof sessionUser.role === 'string' ? sessionUser.role : '') ||
        sessionUser.role_title ||
        '';
    const roleLower = String(roleVal).trim().toLowerCase();
    const roleId = Number(sessionUser.role_id || sessionUser.role?.id);
    const perms = (Array.isArray(sessionUser.permissions) ? sessionUser.permissions : [])
        .map((p) => String(p || '').trim().toLowerCase())
        .filter(Boolean);

    const isPrivileged =
        roleId === 1 ||
        Boolean(sessionUser.is_admin || sessionUser.isAdmin || sessionUser.is_superuser) ||
        roleLower.includes('admin') ||
        roleLower.includes('owner') ||
        roleLower.includes('super') ||
        roleLower.includes('manager') ||
        perms.includes('*');

    if (isPrivileged) {
        return { canView: true, canCreate: true, canEdit: true, canDelete: true, role: roleLower || 'admin' };
    }

    if (perms.length > 0) {
        const hasAny = (targets) => perms.some((p) => targets.includes(p));
        const canCreate = hasAny(['products:write', 'products:create', 'catalog:write', 'inventory:write']);
        const canEdit = hasAny(['products:write', 'products:update', 'products:edit', 'catalog:write', 'inventory:write']);
        const canDelete = hasAny(['products:delete', 'inventory:delete']);
        const canView = canCreate || canEdit || canDelete || hasAny(['products:read', 'products:view', 'catalog:read', 'inventory:read']);
        return { canView, canCreate, canEdit, canDelete, role: roleLower || 'user' };
    }

    if (['customer', 'guest', 'blocked'].includes(roleLower)) {
        return { canView: false, canCreate: false, canEdit: false, canDelete: false, role: roleLower };
    }

    if (['viewer', 'readonly', 'read_only', 'audit', 'auditor', 'cashier', 'pos_operator', 'pos'].includes(roleLower)) {
        return { canView: true, canCreate: false, canEdit: false, canDelete: false, role: roleLower };
    }

    return { canView: true, canCreate: true, canEdit: true, canDelete: true, role: roleLower || 'staff' };
};
