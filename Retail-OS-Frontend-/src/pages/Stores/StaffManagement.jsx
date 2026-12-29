import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    BsPeopleFill,
    BsCheckCircleFill,
    BsShieldX,
    BsPlus,
    BsSearch,
    BsEye,
    BsPencilFill,
    BsToggleOn,
    BsToggleOff,
    BsTrashFill,
    BsExclamationTriangle,
    BsX,
    BsChevronLeft,
    BsChevronRight,
    BsShop,
    BsEnvelope,
    BsTelephone,
    BsShieldCheck,
} from 'react-icons/bs';
import storeService from '../../services/storeService';
import userService from '../../services/userService';
import { useStore } from '../../context/StoreContext';
import notificationService from '../../utils/notificationService';
import { PageContainer, PageHeader, KpiGrid, KpiCard, Pagination } from '../../components/Common/PageComponents';
import { extractApiValidation, FieldError, getFieldInputStyle, validateEmail, validateIndianPhone, validateRequiredText, validateStrongPassword } from '../../utils/formValidation';
import '../../components/Common/PageComponents.css';
import './StaffManagement.css';

const SPECIAL_CHARS_REGEX = /[!@#$%^&*(),.?":{}|<>_\-\\[\]/+=~`';]/;
const FULL_NAME_REGEX = /^[A-Za-z\s.'-]+$/;
const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export const extractErrorMessage = (err, fallback = 'An unexpected error occurred.') => {
    const detail = err?.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) {
        return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
        return detail
            .map((d) => {
                if (typeof d === 'string') return d;
                const loc = Array.isArray(d?.loc) ? d.loc.slice(1).join(' -> ') : '';
                return loc ? `${loc}: ${d.msg}` : (d?.msg || JSON.stringify(d));
            })
            .join(', ');
    }
    if (detail && typeof detail === 'object') {
        return detail.message || fallback;
    }
    return err?.response?.data?.message || err?.message || fallback;
};

export const extractStaffListResponse = (rawData) => {
    const payload = rawData?.data && !Array.isArray(rawData.data) && Array.isArray(rawData.data.staff)
        ? rawData.data
        : (rawData && typeof rawData === 'object' ? rawData : {});

    const rawStaff = Array.isArray(payload.staff)
        ? payload.staff
        : (Array.isArray(payload.items)
            ? payload.items
            : (Array.isArray(rawData) ? rawData : []));

    const staff = rawStaff
        .filter((member) => member && typeof member === 'object')
        .map((member) => {
            const rawRole = typeof member.role === 'object' && member.role !== null
                ? (member.role.name || '')
                : (member.role || member.role_name || '');
            return {
                id: member.id,
                full_name: String(member.full_name || '').trim(),
                email: String(member.email || '').trim(),
                phone: member.phone != null ? String(member.phone).trim() : '',
                role: String(rawRole || '').trim(),
                role_id: member.role_id ?? (typeof member.role === 'object' ? member.role?.id : null) ?? null,
                is_active: Boolean(member.is_active),
                ...(member.employee_id !== undefined && member.employee_id !== null && String(member.employee_id).trim() !== ''
                    ? { employee_id: String(member.employee_id).trim() }
                    : {}),
                ...(member.joining_date !== undefined && member.joining_date !== null && String(member.joining_date).trim() !== ''
                    ? { joining_date: member.joining_date }
                    : {}),
            };
        });

    const totalStaff = typeof payload.total_staff === 'number' && !Number.isNaN(payload.total_staff)
        ? payload.total_staff
        : staff.length;

    return {
        storeId: payload.store_id ?? null,
        storeName: payload.store_name ?? '',
        totalStaff,
        staff,
    };
};

export const extractRolesList = (rolesRes) => {
    const payload = rolesRes?.data ?? rolesRes;
    const list = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.items)
            ? payload.items
            : (Array.isArray(payload?.roles)
                ? payload.roles
                : (Array.isArray(payload?.data) ? payload.data : null)));
    if (!Array.isArray(list)) return null;
    return list.filter((r) => r && typeof r === 'object' && r.id != null && r.name);
};

export const computeStaffSummary = (staffList = [], totalStaffFromApi = null) => {
    const list = Array.isArray(staffList) ? staffList : [];
    const active = list.filter((s) => s.is_active === true).length;
    const inactive = list.filter((s) => s.is_active === false).length;
    const total = typeof totalStaffFromApi === 'number' && totalStaffFromApi >= list.length
        ? totalStaffFromApi
        : list.length;
    return { total, active, inactive };
};

export const formatStaffName = (name) => {
    if (!name || typeof name !== 'string') return '';
    return name.trim().replace(/\s+/g, ' ');
};

export const formatRoleLabel = (role) => {
    if (!role || typeof role !== 'string') return '—';
    return role
        .trim()
        .replace(/[_-]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
};

export const normalizeTenDigitPhone = (rawPhone) => {
    const trimmed = String(rawPhone || '').trim().replace(/[\s-]/g, '');
    if (!INDIAN_PHONE_REGEX.test(trimmed)) return trimmed;
    return trimmed.slice(-10);
};

export const validateStaffForm = (form, isEdit = false) => {
    const cleanName = String(form?.full_name || '').trim();
    const cleanPhone = String(form?.phone || '').trim().replace(/[\s-]/g, '');
    const cleanEmail = String(form?.email || '').trim().toLowerCase();
    const pwd = String(form?.password || '');

    if (cleanName.length < 2 || cleanName.length > 100) {
        return 'Staff Name must be between 2 and 100 characters.';
    }
    if (!FULL_NAME_REGEX.test(cleanName)) {
        return "Staff Name may contain only letters, spaces, dots, hyphens and apostrophes.";
    }
    if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
        return 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (!isEdit) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return 'Please enter a valid Email ID.';
        }
        if (!pwd) {
            return 'Password is required.';
        }
    }
    if (!form?.role_id) {
        return 'Please select a Role / Designation.';
    }
    if (pwd) {
        if (pwd.length < 8) {
            return 'Password must be at least 8 characters.';
        }
        if (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd) || !SPECIAL_CHARS_REGEX.test(pwd)) {
            return 'Password must include uppercase, lowercase, number, and special character.';
        }
    }
    return '';
};

export const buildCreateStaffPayload = (form, storeId) => ({
    full_name: String(form.full_name || '').trim(),
    phone: normalizeTenDigitPhone(form.phone),
    email: String(form.email || '').trim().toLowerCase(),
    password: String(form.password || ''),
    role_id: Number(form.role_id),
    store_id: Number(storeId),
});

export const buildUpdateStaffPayload = (form, storeId) => {
    const payload = {
        full_name: String(form.full_name || '').trim(),
        phone: normalizeTenDigitPhone(form.phone),
        role_id: Number(form.role_id),
        is_active: Boolean(form.is_active),
    };
    if (storeId) {
        payload.store_id = Number(storeId);
    }
    if (form.password && String(form.password).trim()) {
        payload.password = String(form.password);
    }
    return payload;
};

const createInitialFormState = () => ({
    full_name: '',
    phone: '',
    email: '',
    password: '',
    role_id: '',
    is_active: true,
});

const StaffManagement = () => {
    const { selectedStoreId, selectedStore, openStoreWarning } = useStore();

    const [staffList, setStaffList] = useState([]);
    const [storeMeta, setStoreMeta] = useState({ storeId: null, storeName: '', totalStaff: 0 });
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Search, KPI & Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'

    // Pagination (Exact Product Master style)
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Roles lookup
    const [roles, setRoles] = useState([]);
    const [rolesLoading, setRolesLoading] = useState(false);
    const [rolesError, setRolesError] = useState('');

    // Modals: View / Add / Edit / Delete
    const [viewStaff, setViewStaff] = useState(null);
    const [viewDetailLoading, setViewDetailLoading] = useState(false);
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [formSessionKey, setFormSessionKey] = useState(0);
    const [editingStaff, setEditingStaff] = useState(null);
    const [staffForm, setStaffForm] = useState(createInitialFormState);
    const [formSaving, setFormSaving] = useState(false);
    const [staffFieldErrors, setStaffFieldErrors] = useState({});
    const [createAutofillUnlocked, setCreateAutofillUnlocked] = useState(false);

    const [togglingStaffId, setTogglingStaffId] = useState(null);
    const [staffToDelete, setStaffToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const fetchSeqRef = useRef(0);

    const showSuccess = useCallback((msg) => {
        setSuccessMsg(msg);
        notificationService.success(msg);
        setTimeout(() => setSuccessMsg(''), 4000);
    }, []);

    const showError = useCallback((msg) => {
        setErrorMsg(msg);
        notificationService.error(msg);
    }, []);

    const loadRoles = useCallback(async () => {
        setRolesLoading(true);
        setRolesError('');
        try {
            const res = await userService.getRoles();
            const parsed = extractRolesList(res);
            if (!parsed) {
                setRoles([]);
                setRolesError('Unexpected roles response from server.');
                return [];
            }
            setRoles(parsed);
            return parsed;
        } catch (err) {
            const msg = extractErrorMessage(err, 'Failed to load roles.');
            setRoles([]);
            setRolesError(msg);
            return [];
        } finally {
            setRolesLoading(false);
        }
    }, []);

    const fetchStoreStaff = useCallback(async (targetStoreId) => {
        if (!targetStoreId) {
            setStaffList([]);
            setStoreMeta({ storeId: null, storeName: '', totalStaff: 0 });
            setErrorMsg('');
            setLoading(false);
            return;
        }

        const reqSeq = ++fetchSeqRef.current;
        setLoading(true);
        setErrorMsg('');

        try {
            const res = await storeService.getStoreStaff(targetStoreId);
            if (reqSeq !== fetchSeqRef.current) return;

            const parsed = extractStaffListResponse(res);
            setStaffList(parsed.staff);
            setStoreMeta({
                storeId: parsed.storeId ?? Number(targetStoreId),
                storeName: parsed.storeName || '',
                totalStaff: parsed.totalStaff,
            });
        } catch (err) {
            if (reqSeq !== fetchSeqRef.current) return;
            setStaffList([]);
            setStoreMeta({ storeId: Number(targetStoreId), storeName: '', totalStaff: 0 });
            const status = err?.response?.status;
            if (status === 401 || status === 403) {
                setErrorMsg('You are not authorized to view staff records for this store.');
            } else {
                setErrorMsg(extractErrorMessage(err, 'Failed to load staff records for the selected store.'));
            }
        } finally {
            if (reqSeq === fetchSeqRef.current) {
                setLoading(false);
            }
        }
    }, []);

    // React strictly to Dashboard Store selection changes
    useEffect(() => {
        setStaffList([]);
        setStoreMeta({ storeId: null, storeName: '', totalStaff: 0 });
        setErrorMsg('');
        setViewStaff(null);
        setFormModalOpen(false);
        setEditingStaff(null);
        setStaffToDelete(null);
        setPage(1);

        if (!selectedStoreId) {
            openStoreWarning();
            return;
        }

        fetchStoreStaff(selectedStoreId);
        loadRoles();
    }, [selectedStoreId, openStoreWarning, fetchStoreStaff, loadRoles]);

    const summary = useMemo(
        () => computeStaffSummary(staffList, storeMeta.totalStaff),
        [staffList, storeMeta.totalStaff]
    );

    const roleFilterOptions = useMemo(() => {
        const map = new Map();
        roles.forEach((r) => {
            if (r?.name) {
                const key = r.name.trim().toLowerCase();
                if (!map.has(key)) map.set(key, formatRoleLabel(r.name));
            }
        });
        staffList.forEach((s) => {
            if (s?.role) {
                const key = s.role.trim().toLowerCase();
                if (!map.has(key)) map.set(key, formatRoleLabel(s.role));
            }
        });
        return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
    }, [roles, staffList]);

    const filteredStaff = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return staffList.filter((member) => {
            if (statusFilter === 'active' && member.is_active !== true) return false;
            if (statusFilter === 'inactive' && member.is_active !== false) return false;
            if (roleFilter !== 'all' && String(member.role || '').trim().toLowerCase() !== roleFilter) {
                return false;
            }
            if (q) {
                const matchName = (member.full_name || '').toLowerCase().includes(q);
                const matchPhone = (member.phone || '').toLowerCase().includes(q);
                const matchEmail = (member.email || '').toLowerCase().includes(q);
                const matchRole = (member.role || '').toLowerCase().includes(q);
                const matchEmpId = (member.employee_id || '').toLowerCase().includes(q);
                if (!matchName && !matchPhone && !matchEmail && !matchRole && !matchEmpId) {
                    return false;
                }
            }
            return true;
        });
    }, [staffList, statusFilter, roleFilter, searchQuery]);

    // Optional backend columns: render only if returned by backend
    const hasEmployeeIdColumn = useMemo(
        () => staffList.some((s) => Boolean(s.employee_id)),
        [staffList]
    );
    const hasJoiningDateColumn = useMemo(
        () => staffList.some((s) => Boolean(s.joining_date)),
        [staffList]
    );
    const totalColumnCount = 7 + (hasEmployeeIdColumn ? 1 : 0) + (hasJoiningDateColumn ? 1 : 0);

    useEffect(() => {
        setPage(1);
    }, [searchQuery, roleFilter, statusFilter]);

    const totalCount = filteredStaff.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const effectivePage = Math.min(page, totalPages);
    const start = totalCount === 0 ? 0 : (effectivePage - 1) * pageSize + 1;
    const end = Math.min(effectivePage * pageSize, totalCount);
    const paginatedStaff = useMemo(
        () => filteredStaff.slice(Math.max(0, start - 1), end),
        [filteredStaff, start, end]
    );

    const activeStoreName = storeMeta.storeName || selectedStore?.name || (selectedStoreId ? `Store #${selectedStoreId}` : 'No Store Selected');

    const resetFilters = () => {
        setSearchQuery('');
        setRoleFilter('all');
        setStatusFilter('all');
        setPage(1);
    };

    const handleOpenViewStaff = async (member) => {
        if (!member) return;
        setViewStaff(member);
        setViewDetailLoading(true);
        try {
            const res = await userService.getUser(member.id);
            const detail = res?.data ?? res;
            if (detail && typeof detail === 'object' && detail.id) {
                setViewStaff((prev) => ({
                    ...prev,
                    ...detail,
                    role: typeof detail.role === 'object' ? (detail.role?.name || prev?.role) : (detail.role || prev?.role),
                }));
            }
        } catch {
            // Keep existing row fields from /stores/{store_id}/staff when /users/{id} is unavailable
        } finally {
            setViewDetailLoading(false);
        }
    };

    const handleOpenAddModal = async () => {
        if (!selectedStoreId) {
            openStoreWarning();
            return;
        }
        setEditingStaff(null);
        setStaffFieldErrors({});
        setCreateAutofillUnlocked(false);
        setFormSaving(false);
        setStaffForm(createInitialFormState());
        setFormSessionKey((k) => k + 1);
        setFormModalOpen(true);
        if (roles.length === 0) {
            await loadRoles();
        }
    };

    const handleOpenEditModal = async (member) => {
        if (!selectedStoreId) {
            openStoreWarning();
            return;
        }
        if (!member) return;
        setEditingStaff(member);
        setFormSaving(false);

        let availableRoles = roles;
        if (availableRoles.length === 0) {
            availableRoles = await loadRoles();
        }

        let resolvedRoleId = member.role_id || '';
        let resolvedDetail = member;

        try {
            const res = await userService.getUser(member.id);
            const detail = res?.data ?? res;
            if (detail && typeof detail === 'object' && detail.id) {
                resolvedDetail = detail;
                resolvedRoleId = detail.role_id || detail.role?.id || resolvedRoleId;
            }
        } catch {
            // Fallback to role matching by name from list response
        }

        if (!resolvedRoleId && member.role && Array.isArray(availableRoles)) {
            const matchedRole = availableRoles.find(
                (r) => String(r.name || '').trim().toLowerCase() === String(member.role || '').trim().toLowerCase()
            );
            if (matchedRole) resolvedRoleId = matchedRole.id;
        }

        setStaffForm({
            full_name: resolvedDetail.full_name || member.full_name || '',
            phone: resolvedDetail.phone || member.phone || '',
            email: resolvedDetail.email || member.email || '',
            password: '',
            role_id: resolvedRoleId ? String(resolvedRoleId) : '',
            is_active: resolvedDetail.is_active !== undefined ? Boolean(resolvedDetail.is_active) : Boolean(member.is_active),
        });
        setStaffFieldErrors({});
        setCreateAutofillUnlocked(true);
        setFormSessionKey((k) => k + 1);
        setFormModalOpen(true);
    };

    const handleCloseFormModal = () => {
        setFormModalOpen(false);
        setEditingStaff(null);
        setStaffFieldErrors({});
        setCreateAutofillUnlocked(false);
        setFormSaving(false);
        setStaffForm(createInitialFormState());
        setFormSessionKey((k) => k + 1);
    };

    const clearStaffFieldError = (key) => {
        setStaffFieldErrors((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        if (formSaving || !selectedStoreId) return;

        const isEdit = Boolean(editingStaff?.id);
        const errs = {};
        const nameErr = validateRequiredText(staffForm.full_name, 'Staff name', { min: 2, max: 100 });
        if (nameErr) errs.full_name = nameErr;
        else if (!FULL_NAME_REGEX.test(staffForm.full_name.trim())) errs.full_name = 'Letters, spaces, dots, hyphens, or apostrophes only.';

        const phoneErr = validateIndianPhone(staffForm.phone, { required: true, label: 'Mobile number' });
        if (phoneErr) errs.phone = phoneErr;

        if (!isEdit) {
            const emailErr = validateEmail(staffForm.email, { required: true, label: 'Email ID' });
            if (emailErr) errs.email = emailErr;
        }
        if (!staffForm.role_id) errs.role_id = 'Role / Designation is required.';

        const pwdErr = validateStrongPassword(staffForm.password, { required: !isEdit });
        if (pwdErr) errs.password = pwdErr;

        if (Object.keys(errs).length > 0) {
            setStaffFieldErrors(errs);
            return;
        }
        setStaffFieldErrors({});

        setFormSaving(true);
        try {
            if (isEdit) {
                const payload = buildUpdateStaffPayload(staffForm, selectedStoreId);
                await userService.updateUser(editingStaff.id, payload);
                showSuccess(`Staff member "${payload.full_name}" updated successfully.`);
            } else {
                const payload = buildCreateStaffPayload(staffForm, selectedStoreId);
                const createdRes = await userService.createUser(payload);
                const createdUser = createdRes?.data ?? createdRes;
                if (!staffForm.is_active && createdUser?.id) {
                    try {
                        await userService.deactivateUser(createdUser.id);
                    } catch {
                        // Keep created active user if post-create deactivate is disallowed
                    }
                }
                showSuccess(`Staff member "${payload.full_name}" added successfully.`);
            }

            handleCloseFormModal();
            await fetchStoreStaff(selectedStoreId);
        } catch (err) {
            const parsed = extractApiValidation(err, `Failed to ${isEdit ? 'update' : 'create'} staff member.`);
            if (parsed.hasFieldErrors) {
                setStaffFieldErrors(parsed.fieldErrors);
            } else {
                showError(parsed.message);
            }
        } finally {
            setFormSaving(false);
        }
    };

    const handleToggleStatus = async (member) => {
        if (!member || togglingStaffId) return;
        setTogglingStaffId(member.id);
        setErrorMsg('');
        try {
            if (member.is_active) {
                await userService.deactivateUser(member.id);
                showSuccess(`Staff member "${member.full_name}" deactivated.`);
            } else {
                await userService.activateUser(member.id);
                showSuccess(`Staff member "${member.full_name}" activated.`);
            }
            await fetchStoreStaff(selectedStoreId);
        } catch (err) {
            showError(extractErrorMessage(err, 'Failed to update staff status.'));
        } finally {
            setTogglingStaffId(null);
        }
    };

    const handleConfirmDelete = async () => {
        if (!staffToDelete || deleting) return;
        setDeleting(true);
        setErrorMsg('');
        try {
            await userService.deleteUser(staffToDelete.id);
            const deletedName = staffToDelete.full_name;
            setStaffToDelete(null);
            showSuccess(`Staff member "${deletedName}" deleted successfully.`);
            await fetchStoreStaff(selectedStoreId);
        } catch (err) {
            showError(extractErrorMessage(err, 'Failed to delete staff member.'));
        } finally {
            setDeleting(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Staff Management"
                subtitle="Manage staff members, roles, and access for selected store."
                icon={<BsPeopleFill />}
                actions={
                    <button
                        type="button"
                        className="adm-btn-primary"
                        onClick={handleOpenAddModal}
                    >
                        <BsPlus size={18} />
                        <span>Add Staff</span>
                    </button>
                }
            />

            {!selectedStoreId ? (
                <div className="staff-alert staff-alert--warning">
                    <div className="staff-alert-content">
                        <BsExclamationTriangle size={20} color="#d97706" />
                        <div>
                            <div style={{ fontSize: 15, fontWeight: 700, color: '#92400e' }}>Store Selection Required</div>
                            <div style={{ fontSize: 13, color: '#b45309', marginTop: 2 }}>
                                Please select a Store on the Dashboard first to view and manage assigned staff.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="adm-btn-primary"
                        onClick={openStoreWarning}
                    >
                        OK
                    </button>
                </div>
            ) : (
                <>
                    {successMsg && (
                        <div className="staff-alert staff-alert--success">
                            <div className="staff-alert-content">
                                <BsCheckCircleFill color="#10b981" size={16} />
                                <span>{successMsg}</span>
                            </div>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="dashboard-error-banner">
                            <div className="dashboard-error-text">
                                <BsExclamationTriangle color="#dc2626" size={16} />
                                <span>{errorMsg}</span>
                            </div>
                            <button
                                type="button"
                                className="dashboard-retry-btn"
                                onClick={() => fetchStoreStaff(selectedStoreId)}
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {/* 3 Summary KPI Cards */}
                    <KpiGrid columns={3}>
                        <KpiCard
                            variant="revenue"
                            icon={<BsPeopleFill />}
                            title="Total Staff"
                            value={loading ? '—' : summary.total}
                            tooltip="Click to show all staff members"
                            active={statusFilter === 'all'}
                            onClick={() => setStatusFilter('all')}
                        />
                        <KpiCard
                            variant="profit"
                            icon={<BsCheckCircleFill />}
                            title="Active Staff"
                            value={loading ? '—' : summary.active}
                            tooltip={statusFilter === 'active' ? 'Click to show all staff' : 'Click to filter active staff'}
                            active={statusFilter === 'active'}
                            onClick={() => setStatusFilter((prev) => prev === 'active' ? 'all' : 'active')}
                        />
                        <KpiCard
                            variant="cost"
                            icon={<BsShieldX />}
                            title="Inactive Staff"
                            value={loading ? '—' : summary.inactive}
                            tooltip={statusFilter === 'inactive' ? 'Click to show all staff' : 'Click to filter inactive staff'}
                            active={statusFilter === 'inactive'}
                            onClick={() => setStatusFilter((prev) => prev === 'inactive' ? 'all' : 'inactive')}
                        />
                    </KpiGrid>

                    {/* Staff Details Card (Toolbar + Table joined like Payment page) */}
                    <div className="staff-table-card">
                        <div className="staff-toolbar" style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6', marginBottom: 0, borderRadius: 0, border: 'none', boxShadow: 'none' }}>
                        <div className="staff-toolbar-controls">
                            <div className="staff-search-box">
                                <BsSearch size={14} className="staff-search-icon" />
                                <input
                                    type="text"
                                    className="staff-search-input"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search by name, mobile, email, role..."
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        className="staff-search-clear"
                                        onClick={() => setSearchQuery('')}
                                        title="Clear search"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>

                            <div className="staff-filter-control">
                                <span className="staff-filter-label">Role:</span>
                                <div className="staff-select-wrap">
                                    <select
                                        className="staff-select"
                                        value={roleFilter}
                                        onChange={(e) => setRoleFilter(e.target.value)}
                                    >
                                        <option value="all">All Roles</option>
                                        {roleFilterOptions.map((opt) => (
                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="staff-filter-control">
                                <span className="staff-filter-label">Status:</span>
                                <div className="staff-select-wrap">
                                    <select
                                        className="staff-select"
                                        value={statusFilter}
                                        onChange={(e) => setStatusFilter(e.target.value)}
                                    >
                                        <option value="all">All Statuses</option>
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>
                                </div>
                            </div>

                            {(searchQuery || roleFilter !== 'all' || statusFilter !== 'all') && (
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={resetFilters}
                                    style={{ height: 40 }}
                                >
                                    Reset Filters
                                </button>
                            )}
                        </div>
                    </div>

                        <div className="staff-table-scroll custom-scrollbar">
                            <table className="staff-table">
                                <thead>
                                    <tr>
                                        <th className="staff-col-sr">Sr. No.</th>
                                        <th style={{ minWidth: 180 }}>Staff Name</th>
                                        {hasEmployeeIdColumn && (
                                            <th style={{ minWidth: 120 }}>Employee ID</th>
                                        )}
                                        <th style={{ minWidth: 135 }}>Mobile Number</th>
                                        <th style={{ minWidth: 210 }}>Email ID</th>
                                        <th style={{ minWidth: 135 }}>Role</th>
                                        {hasJoiningDateColumn && (
                                            <th style={{ minWidth: 120 }}>Joining Date</th>
                                        )}
                                        <th style={{ width: 120 }}>All Status</th>
                                        <th className="staff-col-actions">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={totalColumnCount} className="staff-empty-cell">
                                                Loading staff records…
                                            </td>
                                        </tr>
                                    ) : paginatedStaff.length === 0 ? (
                                        <tr>
                                            <td colSpan={totalColumnCount} className="staff-empty-cell">
                                                <BsPeopleFill size={34} style={{ opacity: 0.4 }} />
                                                <div className="staff-empty-title">No Staff Members Found</div>
                                                <div className="staff-empty-sub">
                                                    {staffList.length === 0
                                                        ? `No staff assigned to ${activeStoreName} yet.`
                                                        : 'No staff match the active search or filter criteria. Click "Reset Filters" to view all.'}
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedStaff.map((member, idx) => (
                                            <tr key={member.id}>
                                                <td className="staff-col-sr staff-row-sr">
                                                    {start + idx}
                                                </td>
                                                <td className="staff-row-name">
                                                    {formatStaffName(member.full_name) || '—'}
                                                </td>
                                                {hasEmployeeIdColumn && (
                                                    <td style={{ fontFamily: 'monospace', fontSize: 12, whiteSpace: 'nowrap' }}>
                                                        {member.employee_id || '—'}
                                                    </td>
                                                )}
                                                <td style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                                                    {member.phone || '—'}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap' }}>
                                                    {member.email || '—'}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap' }}>
                                                    <span className="adm-status-badge status-badge-indigo">
                                                        {formatRoleLabel(member.role)}
                                                    </span>
                                                </td>
                                                {hasJoiningDateColumn && (
                                                    <td style={{ whiteSpace: 'nowrap' }}>
                                                        {member.joining_date ? String(member.joining_date).slice(0, 10) : '—'}
                                                    </td>
                                                )}
                                                <td style={{ whiteSpace: 'nowrap' }}>
                                                    <span className={`adm-status-badge ${member.is_active ? 'status-badge-success' : 'status-badge-neutral'}`}>
                                                        <span
                                                            className="staff-status-dot"
                                                            style={{ background: member.is_active ? '#10b981' : '#64748b' }}
                                                        />
                                                        {member.is_active ? 'Active' : 'Inactive'}
                                                    </span>
                                                </td>
                                                <td className="staff-col-actions">
                                                    <div className="staff-actions-group">
                                                        <button
                                                            type="button"
                                                            className="adm-btn-secondary staff-action-btn"
                                                            onClick={() => handleOpenViewStaff(member)}
                                                            title="View Details"
                                                        >
                                                            <BsEye size={14} color="#4f46e5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="adm-btn-secondary staff-action-btn"
                                                            onClick={() => handleOpenEditModal(member)}
                                                            title="Edit Staff"
                                                        >
                                                            <BsPencilFill size={13} color="#6366f1" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="adm-btn-secondary staff-action-btn"
                                                            onClick={() => handleToggleStatus(member)}
                                                            disabled={togglingStaffId === member.id}
                                                            title={member.is_active ? 'Deactivate Staff' : 'Activate Staff'}
                                                            style={{
                                                                opacity: togglingStaffId === member.id ? 0.55 : 1,
                                                                cursor: togglingStaffId === member.id ? 'wait' : 'pointer',
                                                            }}
                                                        >
                                                            {member.is_active
                                                                ? <BsToggleOn size={16} color="#10b981" />
                                                                : <BsToggleOff size={16} color="#9ca3af" />}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="adm-btn-secondary staff-action-btn staff-action-btn--danger"
                                                            onClick={() => setStaffToDelete(member)}
                                                            title="Delete Staff"
                                                        >
                                                            <BsTrashFill size={13} color="#ef4444" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Standardized Pagination Footer */}
                        {!loading && totalCount > 0 && (
                            <Pagination
                                page={effectivePage}
                                totalPages={totalPages}
                                totalItems={totalCount}
                                pageSize={pageSize}
                                onPageChange={setPage}
                                onPageSizeChange={(sz) => {
                                    setPageSize(sz);
                                    setPage(1);
                                }}
                                pageSizeOptions={[10, 20, 50, 100]}
                                itemLabel="records"
                            />
                        )}
                    </div>
                </>
            )}

            {/* View Staff Modal */}
            {viewStaff && (
                <div className="staff-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="staff-modal-card">
                        <div className="staff-modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 38, height: 38, borderRadius: 10, background: '#eef2ff',
                                    color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>
                                    <BsPeopleFill size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                                        {formatStaffName(viewStaff.full_name) || 'Staff Details'}
                                    </h3>
                                    <span style={{ fontSize: 12, color: '#64748b' }}>
                                        {formatRoleLabel(viewStaff.role)}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="staff-modal-close"
                                onClick={() => setViewStaff(null)}
                            >
                                <BsX />
                            </button>
                        </div>

                        <div className="staff-modal-body">
                            {viewDetailLoading && (
                                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>Loading full profile…</div>
                            )}

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <div className="staff-detail-row">
                                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <BsShop size={13} /> Store
                                    </span>
                                    <strong style={{ color: '#0f172a' }}>{activeStoreName}</strong>
                                </div>
                                <div className="staff-detail-row">
                                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <BsTelephone size={13} /> Mobile Number
                                    </span>
                                    <strong style={{ color: '#0f172a' }}>{viewStaff.phone || '—'}</strong>
                                </div>
                                <div className="staff-detail-row">
                                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <BsEnvelope size={13} /> Email ID
                                    </span>
                                    <strong style={{ color: '#0f172a' }}>{viewStaff.email || '—'}</strong>
                                </div>
                                <div className="staff-detail-row">
                                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <BsShieldCheck size={13} /> Role
                                    </span>
                                    <strong style={{ color: '#0f172a' }}>{formatRoleLabel(viewStaff.role)}</strong>
                                </div>
                                <div className="staff-detail-row">
                                    <span style={{ color: '#64748b' }}>Status</span>
                                    <strong style={{ color: viewStaff.is_active ? '#059669' : '#64748b' }}>
                                        {viewStaff.is_active ? 'Active' : 'Inactive'}
                                    </strong>
                                </div>
                                {viewStaff.employee_id && (
                                    <div className="staff-detail-row">
                                        <span style={{ color: '#64748b' }}>Employee ID</span>
                                        <strong style={{ color: '#0f172a' }}>{viewStaff.employee_id}</strong>
                                    </div>
                                )}
                                {viewStaff.joining_date && (
                                    <div className="staff-detail-row">
                                        <span style={{ color: '#64748b' }}>Joining Date</span>
                                        <strong style={{ color: '#0f172a' }}>{String(viewStaff.joining_date).slice(0, 10)}</strong>
                                    </div>
                                )}
                                {viewStaff.pan_number && (
                                    <div className="staff-detail-row">
                                        <span style={{ color: '#64748b' }}>PAN Number</span>
                                        <strong style={{ color: '#0f172a' }}>{viewStaff.pan_number}</strong>
                                    </div>
                                )}
                            </div>

                            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={() => setViewStaff(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="adm-btn-primary"
                                    onClick={() => {
                                        const target = viewStaff;
                                        setViewStaff(null);
                                        handleOpenEditModal(target);
                                    }}
                                >
                                    Edit Staff
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Add / Edit Staff Modal */}
            {formModalOpen && (
                <div className="staff-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="staff-modal-card">
                        <div className="staff-modal-header">
                            <div>
                                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                                    {editingStaff ? 'Edit Staff' : 'Add Staff'}
                                </h3>
                                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                    Store: <strong style={{ color: '#0f172a' }}>{activeStoreName}</strong>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="staff-modal-close"
                                onClick={handleCloseFormModal}
                            >
                                <BsX />
                            </button>
                        </div>

                        <div className="staff-modal-body">
                            <form
                                key={`staff-modal-form-${editingStaff?.id || 'new'}-${formSessionKey}`}
                                onSubmit={handleFormSubmit}
                                autoComplete="off"
                                noValidate
                                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                            >
                                <div>
                                    <label className="staff-field-label">
                                        Staff Name <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        name={`staff_full_name_${formSessionKey}`}
                                        autoComplete="off"
                                        className="staff-field-input"
                                        value={staffForm.full_name}
                                        onChange={(e) => {
                                            setStaffForm((prev) => ({ ...prev, full_name: e.target.value }));
                                            clearStaffFieldError('full_name');
                                        }}
                                        placeholder="Enter full name"
                                        style={getFieldInputStyle(Boolean(staffFieldErrors.full_name))}
                                    />
                                    <FieldError error={staffFieldErrors.full_name} />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                                    <div>
                                        <label className="staff-field-label">
                                            Mobile Number <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="tel"
                                            name={`staff_phone_${formSessionKey}`}
                                            autoComplete="off"
                                            className="staff-field-input"
                                            value={staffForm.phone}
                                            onChange={(e) => {
                                                setStaffForm((prev) => ({ ...prev, phone: e.target.value }));
                                                clearStaffFieldError('phone');
                                            }}
                                            placeholder="10-digit mobile"
                                            style={getFieldInputStyle(Boolean(staffFieldErrors.phone))}
                                        />
                                        <FieldError error={staffFieldErrors.phone} />
                                    </div>
                                    <div>
                                        <label className="staff-field-label">
                                            Email ID {!editingStaff && <span style={{ color: '#ef4444' }}>*</span>}
                                        </label>
                                        <input
                                            type="email"
                                            name={`staff_email_${formSessionKey}`}
                                            autoComplete="off"
                                            data-lpignore="true"
                                            data-1p-ignore="true"
                                            data-form-type="other"
                                            readOnly={!editingStaff && !createAutofillUnlocked}
                                            onFocus={() => {
                                                if (!editingStaff) setCreateAutofillUnlocked(true);
                                            }}
                                            onMouseDown={() => {
                                                if (!editingStaff) setCreateAutofillUnlocked(true);
                                            }}
                                            disabled={Boolean(editingStaff)}
                                            className="staff-field-input"
                                            value={staffForm.email}
                                            onChange={(e) => {
                                                setStaffForm((prev) => ({ ...prev, email: e.target.value }));
                                                clearStaffFieldError('email');
                                            }}
                                            placeholder="staff@example.com"
                                            style={getFieldInputStyle(Boolean(staffFieldErrors.email))}
                                        />
                                        <FieldError error={staffFieldErrors.email} />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                                    <div>
                                        <label className="staff-field-label">
                                            Role / Designation <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <select
                                            className="staff-field-input"
                                            disabled={rolesLoading || Boolean(rolesError)}
                                            value={staffForm.role_id}
                                            onChange={(e) => {
                                                setStaffForm((prev) => ({ ...prev, role_id: e.target.value }));
                                                clearStaffFieldError('role_id');
                                            }}
                                            style={getFieldInputStyle(Boolean(staffFieldErrors.role_id))}
                                        >
                                            <option value="">
                                                {rolesLoading
                                                    ? 'Loading roles...'
                                                    : (rolesError
                                                        ? 'Unable to load roles'
                                                        : (!Array.isArray(roles) || roles.length === 0 ? 'No roles available' : 'Select Role'))}
                                            </option>
                                            {Array.isArray(roles) && roles.map((r) => (
                                                <option key={r.id} value={r.id}>{formatRoleLabel(r.name)}</option>
                                            ))}
                                        </select>
                                        <FieldError error={staffFieldErrors.role_id} />
                                        {rolesError && (
                                            <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11, color: '#dc2626' }}>
                                                <span>{rolesError}</span>
                                                <button
                                                    type="button"
                                                    onClick={loadRoles}
                                                    style={{ background: 'none', border: 'none', color: '#4f46e5', fontWeight: 600, fontSize: 11, cursor: 'pointer', padding: 0, textDecoration: 'underline', flexShrink: 0 }}
                                                >
                                                    Retry
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <div>
                                        <label className="staff-field-label">Status</label>
                                        <select
                                            className="staff-field-input"
                                            value={staffForm.is_active ? 'active' : 'inactive'}
                                            onChange={(e) => setStaffForm((prev) => ({ ...prev, is_active: e.target.value === 'active' }))}
                                        >
                                            <option value="active">Active</option>
                                            <option value="inactive">Inactive</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="staff-field-label">
                                        {editingStaff ? 'New Password (Optional)' : <>Password <span style={{ color: '#ef4444' }}>*</span></>}
                                    </label>
                                    <input
                                        type="password"
                                        name={`staff_password_${formSessionKey}`}
                                        autoComplete="new-password"
                                        data-lpignore="true"
                                        data-1p-ignore="true"
                                        data-form-type="other"
                                        readOnly={!editingStaff && !createAutofillUnlocked}
                                        onFocus={() => {
                                            if (!editingStaff) setCreateAutofillUnlocked(true);
                                        }}
                                        onMouseDown={() => {
                                            if (!editingStaff) setCreateAutofillUnlocked(true);
                                        }}
                                        className="staff-field-input"
                                        value={staffForm.password}
                                        onChange={(e) => {
                                            setStaffForm((prev) => ({ ...prev, password: e.target.value }));
                                            clearStaffFieldError('password');
                                        }}
                                        placeholder={editingStaff ? 'Leave blank to keep existing password' : 'Min 8 chars, upper, lower, number & symbol'}
                                        style={getFieldInputStyle(Boolean(staffFieldErrors.password))}
                                    />
                                    <FieldError error={staffFieldErrors.password} />
                                </div>

                                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                    <button
                                        type="button"
                                        className="adm-btn-secondary"
                                        onClick={handleCloseFormModal}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="adm-btn-primary"
                                        disabled={formSaving}
                                    >
                                        {formSaving ? 'Saving...' : (editingStaff ? 'Update Staff' : 'Save Staff')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Staff Confirmation Modal */}
            {staffToDelete && (
                <div className="staff-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="staff-modal-card staff-modal-card--sm">
                        <div className="staff-modal-header">
                            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                                Delete Staff Member
                            </h3>
                            <button
                                type="button"
                                className="staff-modal-close"
                                onClick={() => setStaffToDelete(null)}
                                disabled={deleting}
                            >
                                <BsX />
                            </button>
                        </div>
                        <div className="staff-modal-body">
                            <p style={{ margin: '0 0 18px 0', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
                                Are you sure you want to delete <strong style={{ color: '#0f172a' }}>{staffToDelete.full_name}</strong> ({formatRoleLabel(staffToDelete.role)}) from {activeStoreName}?
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={() => setStaffToDelete(null)}
                                    disabled={deleting}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmDelete}
                                    disabled={deleting}
                                    style={{
                                        padding: '8px 18px',
                                        borderRadius: 8,
                                        border: 'none',
                                        background: '#dc2626',
                                        color: '#fff',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: deleting ? 'wait' : 'pointer',
                                        opacity: deleting ? 0.7 : 1,
                                    }}
                                >
                                    {deleting ? 'Deleting...' : 'Delete'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </PageContainer>
    );
};

export default StaffManagement;
