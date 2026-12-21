import React from 'react';
import { BsBoxArrowRight, BsShieldCheck, BsShop } from 'react-icons/bs';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';

const ManagerPhase1Landing = () => {
    const { user, roleName, storeId, permissions, clearAuthSession } = useAuth();
    const { selectedStore } = useStore();

    return (
        <div
            data-testid="manager-dashboard-shell"
            style={{
                minHeight: '100vh',
                background: '#f8fafc',
                padding: '28px 24px',
            }}
        >
            <div style={{ maxWidth: 960, margin: '0 auto' }}>
                <div
                    style={{
                        background: '#ffffff',
                        borderRadius: 16,
                        border: '1px solid #e2e8f0',
                        padding: '24px 28px',
                        boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 12,
                            borderBottom: '1px solid #e2e8f0',
                            paddingBottom: 18,
                            marginBottom: 20,
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div
                                style={{
                                    width: 44,
                                    height: 44,
                                    borderRadius: 12,
                                    background: '#eef2ff',
                                    color: '#4f46e5',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <BsShop size={22} />
                            </div>
                            <div>
                                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#0f172a' }}>
                                    Store Manager Portal
                                </h1>
                                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>
                                    Phase 1 verified: Authenticated &amp; locked to assigned store
                                </p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span
                                data-testid="manager-locked-store-badge"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '6px 12px',
                                    borderRadius: 999,
                                    background: '#ecfdf5',
                                    border: '1px solid #a7f3d0',
                                    color: '#047857',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                }}
                            >
                                <BsShieldCheck size={14} />
                                Locked Branch: {selectedStore?.name ? `${selectedStore.name} (#${storeId})` : `Store #${storeId}`}
                            </span>

                            <button
                                type="button"
                                onClick={clearAuthSession}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '7px 14px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#334155',
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                <BsBoxArrowRight size={14} /> Sign Out
                            </button>
                        </div>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: 14,
                            marginBottom: 20,
                        }}
                    >
                        <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>MANAGER ACCOUNT</div>
                            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                                {user?.full_name || user?.name || 'Store Manager'}
                            </div>
                            <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>{user?.email || '—'}</div>
                        </div>

                        <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>HYDRATED ROLE &amp; STORE</div>
                            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                                {roleName || 'manager'}
                            </div>
                            <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                                Assigned store_id: <strong>{storeId}</strong>
                            </div>
                        </div>

                        <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>PERMISSIONS HYDRATED</div>
                            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                                {permissions.length} permission{permissions.length === 1 ? '' : 's'}
                            </div>
                            <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                                Phase 2–3 Manager screens pending approval
                            </div>
                        </div>
                    </div>

                    {permissions.length > 0 && (
                        <div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                                Active `role.permissions`
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {permissions.map((perm) => (
                                    <span
                                        key={perm}
                                        style={{
                                            fontSize: 11.5,
                                            padding: '3px 9px',
                                            borderRadius: 6,
                                            background: '#eef2ff',
                                            color: '#4338ca',
                                            fontWeight: 600,
                                        }}
                                    >
                                        {perm}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ManagerPhase1Landing;
