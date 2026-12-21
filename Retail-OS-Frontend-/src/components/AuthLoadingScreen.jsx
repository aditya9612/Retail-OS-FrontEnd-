import React from 'react';
import { BsArrowRepeat } from 'react-icons/bs';

const AuthLoadingScreen = ({
    title = 'Verifying session…',
    subtitle = 'Validating your account credentials and permissions.',
}) => (
    <div
        data-testid="auth-loading-screen"
        style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#f8fafc',
            color: '#0f172a',
            gap: 12,
            padding: 24,
        }}
    >
        <BsArrowRepeat size={28} color="#6366f1" className="spin" />
        <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
        <div style={{ fontSize: 13, color: '#64748b' }}>{subtitle}</div>
    </div>
);

export default AuthLoadingScreen;
