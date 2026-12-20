import React from 'react';
import { BsArrowRepeat, BsBoxArrowRight, BsExclamationTriangleFill, BsShieldExclamation } from 'react-icons/bs';

const AuthSessionErrorScreen = ({
    kind = 'network',
    message = '',
    onRetry,
    onSignOut,
}) => {
    const isForbidden = kind === 'forbidden';

    return (
        <div
            data-testid="auth-session-error-screen"
            style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
                padding: 24,
            }}
        >
            <div
                style={{
                    maxWidth: 460,
                    width: '100%',
                    background: '#ffffff',
                    borderRadius: 16,
                    border: `1px solid ${isForbidden ? '#fecaca' : '#fde68a'}`,
                    boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.14)',
                    padding: '32px 28px',
                    textAlign: 'center',
                }}
            >
                <div
                    style={{
                        width: 56,
                        height: 56,
                        borderRadius: 14,
                        background: isForbidden ? '#fef2f2' : '#fffbeb',
                        color: isForbidden ? '#dc2626' : '#d97706',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 16px',
                    }}
                >
                    {isForbidden ? <BsShieldExclamation size={26} /> : <BsExclamationTriangleFill size={26} />}
                </div>

                <h1 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#0f172a' }}>
                    {isForbidden ? 'Access Denied' : 'Unable to Verify Session'}
                </h1>

                <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
                    {isForbidden
                        ? 'Your account could not be verified for this workspace (HTTP 403). Your existing session has been preserved.'
                        : 'A temporary network or server error prevented session verification. Your session has been preserved — please retry.'}
                </p>

                {message && (
                    <div
                        style={{
                            marginBottom: 18,
                            padding: '8px 12px',
                            borderRadius: 8,
                            background: isForbidden ? '#fef2f2' : '#fff7ed',
                            color: isForbidden ? '#b91c1c' : '#c2410c',
                            fontSize: 12,
                        }}
                    >
                        {message}
                    </div>
                )}

                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 16px',
                                borderRadius: 8,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            <BsArrowRepeat size={14} /> Retry Verification
                        </button>
                    )}
                    {onSignOut && (
                        <button
                            type="button"
                            onClick={onSignOut}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 18px',
                                borderRadius: 8,
                                border: 'none',
                                background: '#dc2626',
                                color: '#ffffff',
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            <BsBoxArrowRight size={14} /> Sign Out
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AuthSessionErrorScreen;
