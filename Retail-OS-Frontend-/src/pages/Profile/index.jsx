import React, { useState, useMemo, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    BsPerson,
    BsEnvelope,
    BsPhone,
    BsGeoAlt,
    BsKeyFill,
    BsCheckCircleFill,
    BsPersonBadge,
    BsShieldLock,
    BsLock,
    BsEye,
    BsEyeSlash,
    BsShop,
    BsShieldCheck,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import storeService from '../../services/storeService';
import { MANAGER_NAV_ITEMS } from '../../layouts/ManagerSidebar';
import { getInitials, resolveUserInfo } from '../../utils/userHelpers';
import { auth } from '../../services/auth';
import { updateUser } from '../../services/user';
import { Button, PageContainer, PageHeader } from '../../components/Common';
import { toast } from 'react-toastify';
import { extractApiValidation, FieldError, getFieldInputStyle, validateEmail, validateIndianPhone, validateRequiredText } from '../../utils/formValidation';

const Profile = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { storeId, permissions, hasAnyPermission } = useAuth();
    const { selectedStore } = useStore();
    const isManagerPortal = location.pathname.startsWith('/manager');
    const fallbackDashboardRoute = isManagerPortal ? '/manager/dashboard' : '/dashboard';
    const [assignedStoreDetails, setAssignedStoreDetails] = useState(null);
    const [storeInfoLoading, setStoreInfoLoading] = useState(false);

    useEffect(() => {
        if (!isManagerPortal || !storeId) return undefined;
        let mounted = true;
        setStoreInfoLoading(true);
        storeService
            .getStore(storeId, true)
            .then((res) => {
                if (!mounted) return;
                const data = res?.data && !res?.id ? res.data : res;
                if (data && typeof data === 'object') {
                    setAssignedStoreDetails(data);
                }
            })
            .catch(() => {
                // Fallback safely to StoreContext selectedStore if /stores/{id} is restricted
            })
            .finally(() => {
                if (mounted) setStoreInfoLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, [isManagerPortal, storeId]);

    const managerStore = assignedStoreDetails || selectedStore || null;

    const handleClose = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(fallbackDashboardRoute);
        }
    };

    const [storedUser, setStoredUser] = useState(() => {
        try {
            const current = JSON.parse(localStorage.getItem('user')) || {};
            const userKey = (current?.email || current?.identifier || '').toLowerCase().trim();
            const persistentRaw = (userKey && localStorage.getItem(`retail_profile_${userKey}`)) || localStorage.getItem('retail_last_saved_profile');
            const persistent = persistentRaw ? JSON.parse(persistentRaw) : null;
            return {
                ...current,
                ...(persistent || {}),
            };
        } catch {
            return {};
        }
    });

    const resolved = useMemo(() => resolveUserInfo(storedUser), [storedUser]);

    const [userForm, setUserForm] = useState({
        name: storedUser?.full_name || storedUser?.name || resolved.name,
        email: storedUser?.email || resolved.email,
        phone: storedUser?.phone || '',
        address: storedUser?.address || '',
        role: resolved.role,
    });

    // Keep form in sync when user data updates
    useEffect(() => {
        setUserForm(prev => ({
            ...prev,
            name: storedUser?.full_name || storedUser?.name || resolved.name,
            email: storedUser?.email || resolved.email,
            phone: storedUser?.phone !== undefined ? storedUser.phone : prev.phone,
            address: storedUser?.address !== undefined ? storedUser.address : prev.address,
            role: resolved.role,
        }));
    }, [storedUser, resolved.name, resolved.email, resolved.role]);

    useEffect(() => {
        const handleUserUpdate = (e) => {
            try {
                const updated = e?.detail || JSON.parse(localStorage.getItem('user')) || {};
                const userKey = (updated?.email || updated?.identifier || '').toLowerCase().trim();
                const persistentRaw = (userKey && localStorage.getItem(`retail_profile_${userKey}`)) || localStorage.getItem('retail_last_saved_profile');
                const persistent = persistentRaw ? JSON.parse(persistentRaw) : null;
                setStoredUser({
                    ...updated,
                    ...(persistent || {}),
                });
            } catch {
                setStoredUser({});
            }
        };

        window.addEventListener('storage', handleUserUpdate);
        window.addEventListener('userProfileUpdated', handleUserUpdate);
        return () => {
            window.removeEventListener('storage', handleUserUpdate);
            window.removeEventListener('userProfileUpdated', handleUserUpdate);
        };
    }, []);

    const [showPinModal, setShowPinModal] = useState(false);
    const [currentPin, setCurrentPin] = useState('');
    const [newPin, setNewPin] = useState('');
    const [pinLoading, setPinLoading] = useState(false);
    const [pinError, setPinError] = useState('');
    const [pinSuccess, setPinSuccess] = useState('');
    const [saveSuccess, setSaveSuccess] = useState(false);

    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [passwordForm, setPasswordForm] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [showPasswords, setShowPasswords] = useState(false);
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordError, setPasswordError] = useState('');
    const [passwordSuccess, setPasswordSuccess] = useState('');
    const [profileFieldErrors, setProfileFieldErrors] = useState({});
    const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
    const [pinFieldErrors, setPinFieldErrors] = useState({});

    const userInitials = useMemo(() => getInitials(userForm.name), [userForm.name]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setUserForm(prev => ({ ...prev, [name]: value }));
        setProfileFieldErrors(prev => (prev[name] ? { ...prev, [name]: '' } : prev));
    };

    const handleSaveProfile = (e) => {
        e.preventDefault();
        const errs = {};
        const nameErr = validateRequiredText(userForm.name, 'Full name', { min: 2, max: 100 });
        if (nameErr) errs.name = nameErr;
        const emailErr = validateEmail(userForm.email, { required: true, label: 'Email address' });
        if (emailErr) errs.email = emailErr;
        if (userForm.phone && String(userForm.phone).trim()) {
            const phoneErr = validateIndianPhone(userForm.phone, { required: false, label: 'Phone number' });
            if (phoneErr) errs.phone = phoneErr;
        }
        if (Object.keys(errs).length > 0) {
            setProfileFieldErrors(errs);
            return;
        }
        setProfileFieldErrors({});
        const updated = {
            ...storedUser,
            full_name: userForm.name.trim(),
            name: userForm.name.trim(),
            email: userForm.email.trim(),
            phone: userForm.phone,
            address: userForm.address,
            is_custom_name: true,
        };

        // 1. Update active session user storage
        localStorage.setItem('user', JSON.stringify(updated));

        // 2. Persist to account-specific storage that persists across logouts
        const userKey = (userForm.email || storedUser?.email || storedUser?.identifier || '').toLowerCase().trim();
        if (userKey) {
            localStorage.setItem(`retail_profile_${userKey}`, JSON.stringify(updated));
        }
        localStorage.setItem('retail_last_saved_profile', JSON.stringify(updated));

        // 3. Broadcast updates across header and active views
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('userProfileUpdated', { detail: updated }));

        // 4. Asynchronously sync to backend API
        if (storedUser?.id) {
            updateUser(storedUser.id, {
                full_name: userForm.name,
                phone: userForm.phone || null,
            }).catch(err => {
                console.warn('[Profile] Backend user patch note:', err);
            });
        }

        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
    };

    const handleChangePin = async (e) => {
        e.preventDefault();
        setPinError('');
        setPinSuccess('');
        const errs = {};

        const formattedNewPin = newPin.trim().replace(/\D/g, '');
        const formattedCurrentPin = currentPin.trim().replace(/\D/g, '');

        if (formattedCurrentPin && formattedCurrentPin.length !== 4) {
            errs.currentPin = 'Current PIN must be 4 digits.';
        }
        if (formattedNewPin.length !== 4) {
            errs.newPin = 'Security PIN must be exactly 4 digits.';
        }
        if (Object.keys(errs).length > 0) {
            setPinFieldErrors(errs);
            return;
        }
        setPinFieldErrors({});

        setPinLoading(true);
        try {
            if (formattedCurrentPin && formattedCurrentPin.length === 4) {
                await auth.changePin(formattedCurrentPin, formattedNewPin);
                setPinSuccess('Security PIN changed successfully!');
            } else {
                try {
                    await auth.setupPin(formattedNewPin);
                    setPinSuccess('Security PIN setup successfully!');
                } catch (setupErr) {
                    const msg = setupErr.response?.data?.message || setupErr.response?.data?.detail;
                    if (typeof msg === 'string' && msg.toLowerCase().includes('already')) {
                        setPinFieldErrors({ currentPin: 'Security PIN is already set. Enter your Current PIN to change it.' });
                        setPinLoading(false);
                        return;
                    }
                    throw setupErr;
                }
            }

            setTimeout(() => {
                setShowPinModal(false);
                setNewPin('');
                setCurrentPin('');
                setPinSuccess('');
            }, 1800);
        } catch (err) {
            const parsed = extractApiValidation(err, 'Failed to update security PIN.');
            if (parsed.hasFieldErrors) {
                setPinFieldErrors(parsed.fieldErrors);
            } else {
                toast.error(parsed.message);
            }
        } finally {
            setPinLoading(false);
        }
    };

    const handleChangePasswordSubmit = async (e) => {
        e.preventDefault();
        setPasswordError('');
        setPasswordSuccess('');
        const errs = {};

        const { currentPassword, newPassword, confirmPassword } = passwordForm;

        if (!currentPassword.trim()) errs.currentPassword = 'Current password is required.';
        if (!newPassword.trim()) {
            errs.newPassword = 'New password is required.';
        } else if (newPassword.length < 6) {
            errs.newPassword = 'New password must be at least 6 characters.';
        }
        if (!confirmPassword.trim()) {
            errs.confirmPassword = 'Confirm password is required.';
        } else if (newPassword && newPassword !== confirmPassword) {
            errs.confirmPassword = 'Passwords do not match.';
        }

        if (Object.keys(errs).length > 0) {
            setPasswordFieldErrors(errs);
            return;
        }
        setPasswordFieldErrors({});

        setPasswordLoading(true);

        try {
            await auth.changePassword(currentPassword, newPassword, confirmPassword);
            setPasswordSuccess('Password changed successfully!');
            setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setTimeout(() => {
                setShowPasswordModal(false);
                setPasswordSuccess('');
            }, 1800);
        } catch (error) {
            const parsed = extractApiValidation(error, 'Failed to change password. Verify current password.');
            if (parsed.hasFieldErrors) {
                setPasswordFieldErrors(parsed.fieldErrors);
            } else {
                toast.error(parsed.message);
            }
        } finally {
            setPasswordLoading(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsPersonBadge />}
                title={isManagerPortal ? 'Manager Profile' : 'Admin Profile'}
                subtitle={
                    isManagerPortal
                        ? 'Manage your store manager account details and security credentials.'
                        : 'Manage your administrator account details and security credentials.'
                }
                actions={
                    <Button
                        variant="secondary"
                        onClick={handleClose}
                        icon={<BsX size={18} />}
                        title={isManagerPortal ? 'Close Manager Profile and return back' : 'Close Admin Profile and return back'}
                    >
                        Close
                    </Button>
                }
            />

            {/* Main Profile & Details Card */}
            <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', marginBottom: 20 }}>
                {/* Header Banner Section */}
                <div style={{ background: 'linear-gradient(135deg, #eef2ff, #f5f3ff)', borderBottom: '1px solid #e5e7eb', padding: '24px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                        {/* Avatar Initials Badge */}
                        <div
                            style={{
                                width: 72,
                                height: 72,
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                                color: '#ffffff',
                                fontWeight: 800,
                                fontSize: 26,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)',
                                flexShrink: 0,
                            }}
                        >
                            {userInitials}
                        </div>

                        {/* Admin Header Title */}
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <h2 style={{ fontSize: 20, fontWeight: 800, color: '#111827', margin: 0 }}>
                                    {userForm.name}
                                </h2>
                                <span style={{ background: '#eef2ff', color: '#6366f1', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, border: '1px solid #c7d2fe' }}>
                                    {userForm.role}
                                </span>
                            </div>
                            <p style={{ fontSize: 12, color: '#6b7280', margin: '4px 0 0 0', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <BsEnvelope style={{ color: '#6366f1' }} /> {userForm.email}
                            </p>
                        </div>
                    </div>

                    {/* Quick Close Cross Button */}
                    <button
                        type="button"
                        onClick={handleClose}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            border: '1px solid #c7d2fe',
                            background: '#ffffff',
                            color: '#4f46e5',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            flexShrink: 0,
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.background = '#eef2ff';
                            e.currentTarget.style.transform = 'scale(1.05)';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.background = '#ffffff';
                            e.currentTarget.style.transform = 'scale(1)';
                        }}
                        title="Close Profile"
                    >
                        <BsX size={20} />
                    </button>
                </div>

                {/* Profile Information Form */}
                <div style={{ padding: '24px 28px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                        <h3 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsPerson style={{ color: '#6366f1' }} /> Account Details
                        </h3>

                        {saveSuccess && (
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 6, background: '#ecfdf5', padding: '4px 12px', borderRadius: 20, border: '1px solid #a7f3d0' }}>
                                <BsCheckCircleFill size={13} /> Saved successfully!
                            </span>
                        )}
                    </div>

                    <form onSubmit={handleSaveProfile} noValidate>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginBottom: 20 }}>
                            {/* Full Name */}
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6, display: 'block' }}>
                                    Full Name <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="text"
                                    name="name"
                                    className="ec-input"
                                    value={userForm.name}
                                    onChange={handleInputChange}
                                    style={getFieldInputStyle(Boolean(profileFieldErrors.name), { width: '100%', height: 38 })}
                                />
                                <FieldError error={profileFieldErrors.name} />
                            </div>

                            {/* Email Address */}
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6, display: 'block' }}>
                                    Email Address <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    className="ec-input"
                                    value={userForm.email}
                                    onChange={handleInputChange}
                                    style={getFieldInputStyle(Boolean(profileFieldErrors.email), { width: '100%', height: 38 })}
                                />
                                <FieldError error={profileFieldErrors.email} />
                            </div>

                            {/* Phone Number */}
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6, display: 'block' }}>
                                    Phone Number
                                </label>
                                <input
                                    type="text"
                                    name="phone"
                                    className="ec-input"
                                    value={userForm.phone}
                                    onChange={handleInputChange}
                                    style={getFieldInputStyle(Boolean(profileFieldErrors.phone), { width: '100%', height: 38 })}
                                />
                                <FieldError error={profileFieldErrors.phone} />
                            </div>

                            {/* Address / Location */}
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6, display: 'block' }}>
                                    Store Location / Address
                                </label>
                                <input
                                    type="text"
                                    name="address"
                                    className="ec-input"
                                    value={userForm.address}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', height: 38 }}
                                />
                            </div>
                        </div>

                        {/* Form Action */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingTop: 10, borderTop: '1px solid #f3f4f6' }}>
                            <button
                                type="button"
                                onClick={handleClose}
                                className="adm-btn-secondary"
                                style={{
                                    padding: '8px 18px',
                                    fontSize: 13,
                                    borderRadius: 8,
                                    border: '1px solid #d1d5db',
                                    background: '#ffffff',
                                    color: '#4b5563',
                                    cursor: 'pointer',
                                    fontWeight: 600,
                                }}
                            >
                                Close
                            </button>
                            <button type="submit" className="adm-btn-primary">
                                Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Security Cards Grid (PIN & Password) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {/* Change Password Card */}
                <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 16, padding: '20px 24px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eef2ff', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                            <BsLock />
                        </div>
                        <div>
                            <p style={{ fontSize: 14, fontWeight: 700, color: '#111827', margin: 0 }}>
                                Change Account Password
                            </p>
                            <p style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 0 0' }}>
                                Update your account password for secure login access.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="adm-btn-primary"
                        onClick={() => { setShowPasswordModal(true); setPasswordError(''); setPasswordSuccess(''); }}
                        style={{ fontSize: 12, padding: '7px 16px', display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                    >
                        <BsLock size={14} /> Change Password
                    </button>
                </div>

                {/* Security PIN Card */}
                <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 16, padding: '20px 24px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eef2ff', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                            <BsKeyFill />
                        </div>
                        <div>
                            <p style={{ fontSize: 14, fontWeight: 700, color: '#111827', margin: 0 }}>
                                Security & Terminal PIN
                            </p>
                            <p style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 0 0' }}>
                                Update your security PIN for register lock.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="adm-btn-secondary"
                        onClick={() => setShowPinModal(true)}
                        style={{ fontSize: 12, padding: '7px 16px', display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                    >
                        <BsShieldLock size={14} /> Update PIN
                    </button>
                </div>
            </div>

            {isManagerPortal && (
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                        gap: 16,
                        marginTop: 20,
                    }}
                >
                    {/* Assigned Store Details (Read-Only) */}
                    <div
                        style={{
                            background: '#ffffff',
                            border: '1px solid #e5e7eb',
                            borderRadius: 16,
                            padding: '20px 24px',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsShop style={{ color: '#6366f1' }} /> Assigned Store Details
                            </h3>
                            <span
                                style={{
                                    padding: '2px 10px',
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: managerStore?.is_active === false ? '#fef2f2' : '#ecfdf5',
                                    color: managerStore?.is_active === false ? '#dc2626' : '#059669',
                                }}
                            >
                                {managerStore?.is_active === false ? 'Inactive' : 'Locked Branch'}
                            </span>
                        </div>

                        {storeInfoLoading && !managerStore ? (
                            <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>Loading assigned store information…</p>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' }}>Store Name</div>
                                    <div style={{ fontWeight: 700, color: '#111827', marginTop: 2 }}>{managerStore?.name || '—'}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' }}>Store Code</div>
                                    <div style={{ fontWeight: 600, color: '#111827', marginTop: 2 }}>{managerStore?.code || '—'}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' }}>Branch Phone</div>
                                    <div style={{ color: '#374151', marginTop: 2 }}>{managerStore?.phone || '—'}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' }}>GSTIN</div>
                                    <div style={{ color: '#374151', fontFamily: 'monospace', marginTop: 2 }}>{managerStore?.gstin || '—'}</div>
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase' }}>Branch Address</div>
                                    <div style={{ color: '#374151', marginTop: 2 }}>
                                        {[managerStore?.address, managerStore?.city, managerStore?.state, managerStore?.pincode]
                                            .filter(Boolean)
                                            .join(', ') || '—'}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Read-Only Module & Permission Summary */}
                    <div
                        style={{
                            background: '#ffffff',
                            border: '1px solid #e5e7eb',
                            borderRadius: 16,
                            padding: '20px 24px',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <BsShieldCheck style={{ color: '#6366f1' }} /> Assigned Module Access
                            </h3>
                            <span style={{ fontSize: 11.5, color: '#6b7280', fontWeight: 600 }}>Read-only</span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8, marginBottom: 14 }}>
                            {MANAGER_NAV_ITEMS.map((item) => {
                                const granted = !item.permissions?.length || hasAnyPermission(item.permissions);
                                return (
                                    <div
                                        key={item.id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 6,
                                            padding: '6px 10px',
                                            borderRadius: 8,
                                            background: granted ? '#f0fdf4' : '#f8fafc',
                                            border: `1px solid ${granted ? '#bbf7d0' : '#e2e8f0'}`,
                                            fontSize: 12,
                                        }}
                                    >
                                        <span style={{ fontWeight: 600, color: granted ? '#166534' : '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {item.label}
                                        </span>
                                        <span style={{ fontSize: 10.5, fontWeight: 700, color: granted ? '#15803d' : '#94a3b8' }}>
                                            {granted ? 'Allowed' : 'Hidden'}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', marginBottom: 6 }}>
                                Assigned Permission Codes ({Array.isArray(permissions) ? permissions.length : 0})
                            </div>
                            {Array.isArray(permissions) && permissions.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 110, overflowY: 'auto' }}>
                                    {permissions.map((code) => (
                                        <span
                                            key={code}
                                            style={{
                                                padding: '2px 7px',
                                                borderRadius: 5,
                                                fontSize: 11,
                                                fontWeight: 600,
                                                fontFamily: 'monospace',
                                                background: '#eef2ff',
                                                color: '#4338ca',
                                                border: '1px solid #c7d2fe',
                                            }}
                                        >
                                            {code}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>No granular permission codes returned in session.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Change Password Modal */}
            {showPasswordModal && (
                <div className="ec-modal-overlay" onClick={() => setShowPasswordModal(false)}>
                    <div className="ec-modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
                        <div className="ec-modal-header">
                            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>Change Account Password</h3>
                            <button className="ec-modal-close" onClick={() => setShowPasswordModal(false)}>✕</button>
                        </div>

                        {passwordError && (
                            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginTop: 12 }}>
                                {passwordError}
                            </div>
                        )}

                        {passwordSuccess && (
                            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#16a34a', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginTop: 12 }}>
                                {passwordSuccess}
                            </div>
                        )}

                        <form onSubmit={handleChangePasswordSubmit} noValidate style={{ marginTop: 16 }}>
                            <div style={{ marginBottom: 12 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    Current Password <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        type={showPasswords ? "text" : "password"}
                                        placeholder="Enter current password"
                                        value={passwordForm.currentPassword}
                                        onChange={e => {
                                            setPasswordForm(p => ({ ...p, currentPassword: e.target.value }));
                                            setPasswordFieldErrors(prev => ({ ...prev, currentPassword: '' }));
                                        }}
                                        className="ec-input"
                                        style={getFieldInputStyle(Boolean(passwordFieldErrors.currentPassword), { width: '100%', height: 38, paddingRight: 36 })}
                                        disabled={passwordLoading}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPasswords(prev => !prev)}
                                        style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', color: '#9ca3af' }}
                                    >
                                        {showPasswords ? <BsEyeSlash size={14} /> : <BsEye size={14} />}
                                    </button>
                                </div>
                                <FieldError error={passwordFieldErrors.currentPassword} />
                            </div>

                            <div style={{ marginBottom: 12 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    New Password <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type={showPasswords ? "text" : "password"}
                                    placeholder="Enter new password (min 6 chars)"
                                    value={passwordForm.newPassword}
                                    onChange={e => {
                                        setPasswordForm(p => ({ ...p, newPassword: e.target.value }));
                                        setPasswordFieldErrors(prev => ({ ...prev, newPassword: '', confirmPassword: '' }));
                                    }}
                                    className="ec-input"
                                    style={getFieldInputStyle(Boolean(passwordFieldErrors.newPassword), { width: '100%', height: 38 })}
                                    disabled={passwordLoading}
                                />
                                <FieldError error={passwordFieldErrors.newPassword} />
                            </div>

                            <div style={{ marginBottom: 16 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    Confirm New Password <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type={showPasswords ? "text" : "password"}
                                    placeholder="Confirm new password"
                                    value={passwordForm.confirmPassword}
                                    onChange={e => {
                                        setPasswordForm(p => ({ ...p, confirmPassword: e.target.value }));
                                        setPasswordFieldErrors(prev => ({ ...prev, confirmPassword: '' }));
                                    }}
                                    className="ec-input"
                                    style={getFieldInputStyle(Boolean(passwordFieldErrors.confirmPassword), { width: '100%', height: 38 })}
                                    disabled={passwordLoading}
                                />
                                <FieldError error={passwordFieldErrors.confirmPassword} />
                            </div>

                            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                                <button type="button" className="adm-btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setShowPasswordModal(false)} disabled={passwordLoading}>
                                    Cancel
                                </button>
                                <button type="submit" className="adm-btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={passwordLoading}>
                                    {passwordLoading ? 'Updating...' : 'Update Password'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Change PIN Modal */}
            {showPinModal && (
                <div className="ec-modal-overlay" onClick={() => setShowPinModal(false)}>
                    <div className="ec-modal" style={{ maxWidth: 380 }} onClick={e => e.stopPropagation()}>
                        <div className="ec-modal-header">
                            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>Update Security PIN</h3>
                            <button className="ec-modal-close" onClick={() => setShowPinModal(false)} disabled={pinLoading}>✕</button>
                        </div>

                        {pinError && (
                            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginTop: 12 }}>
                                {pinError}
                            </div>
                        )}

                        {pinSuccess && (
                            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#16a34a', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginTop: 12 }}>
                                {pinSuccess}
                            </div>
                        )}

                        <form onSubmit={handleChangePin} noValidate style={{ marginTop: 16 }}>
                            <div style={{ marginBottom: 12 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    Current PIN (leave blank if first time setup)
                                </label>
                                <input
                                    type="password"
                                    maxLength={4}
                                    placeholder="Enter current 4-digit PIN"
                                    value={currentPin}
                                    onChange={e => {
                                        setCurrentPin(e.target.value.replace(/\D/g, ''));
                                        setPinFieldErrors(prev => ({ ...prev, currentPin: '' }));
                                    }}
                                    className="ec-input"
                                    style={getFieldInputStyle(Boolean(pinFieldErrors.currentPin), { width: '100%', padding: '10px 14px', fontSize: 16, textAlign: 'center', letterSpacing: '4px', height: 40 })}
                                    disabled={pinLoading}
                                />
                                <FieldError error={pinFieldErrors.currentPin} />
                            </div>

                            <div style={{ marginBottom: 14 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                    New Security PIN (4 digits) <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="password"
                                    maxLength={4}
                                    placeholder="Enter new 4-digit PIN"
                                    value={newPin}
                                    onChange={e => {
                                        setNewPin(e.target.value.replace(/\D/g, ''));
                                        setPinFieldErrors(prev => ({ ...prev, newPin: '' }));
                                    }}
                                    className="ec-input"
                                    style={getFieldInputStyle(Boolean(pinFieldErrors.newPin), { width: '100%', padding: '10px 14px', fontSize: 16, textAlign: 'center', letterSpacing: '4px', height: 40 })}
                                    disabled={pinLoading}
                                />
                                <FieldError error={pinFieldErrors.newPin} />
                            </div>

                            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                                <button type="button" className="adm-btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setShowPinModal(false)} disabled={pinLoading}>
                                    Cancel
                                </button>
                                <button type="submit" className="adm-btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={pinLoading}>
                                    {pinLoading ? 'Updating...' : 'Update PIN'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </PageContainer>
    );
};

export default Profile;
