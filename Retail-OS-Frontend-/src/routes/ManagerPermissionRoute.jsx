import React from 'react';
import { BsShieldExclamation } from 'react-icons/bs';
import { useAuth } from '../context/AuthContext';

const ManagerPermissionRoute = ({ anyOf = [], children }) => {
    const { hasAnyPermission } = useAuth();

    if (Array.isArray(anyOf) && anyOf.length > 0 && !hasAnyPermission(anyOf)) {
        return (
            <div
                style={{
                    background: '#ffffff',
                    borderRadius: 14,
                    border: '1px solid #fecaca',
                    padding: '36px 24px',
                    textAlign: 'center',
                    maxWidth: 520,
                    margin: '40px auto',
                }}
            >
                <BsShieldExclamation size={32} color="#dc2626" />
                <h2 style={{ margin: '12px 0 6px', fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
                    Permission Required
                </h2>
                <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                    Your role does not currently hold permission ({anyOf.join(' or ')}) to view this screen.
                </p>
            </div>
        );
    }

    return children;
};

export default ManagerPermissionRoute;
