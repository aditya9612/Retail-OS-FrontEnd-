import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsBoxArrowRight,
    BsCheckCircleFill,
    BsExclamationTriangleFill,
    BsEye,
    BsFileEarmarkPdf,
    BsPencilFill,
    BsPeopleFill,
    BsPersonBadge,
    BsPersonCheckFill,
    BsPersonPlusFill,
    BsPlus,
    BsSearch,
    BsShieldCheck,
    BsShop,
    BsTrash,
    BsTrashFill,
    BsUpload,
    BsX,
    BsXCircleFill,
} from 'react-icons/bs';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import userService from '../../services/userService';
import {
    extractApiValidation,
    normalizePhone10,
    validateAadhaar,
    validateEmail,
    validateIndianPhone,
    validatePan,
    validateRequiredText,
    validateStrongPassword,
} from '../../utils/formValidation';
import {
    BillingKpiCard,
    BillingKpiGrid,
    BillingPageHeader,
    BillingPageShell,
    BillingPagination,
} from '../../components/BillingGst/BillingGstCommon';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    ConfirmDialog,
    FormField,
    FormGrid,
    InlineAlert,
    Modal,
    SearchInput,
    SelectInput,
    StatusBadge,
    TextInput,
} from '../../components/ui';

const FULL_NAME_REGEX = /^[A-Za-z\s.'-]+$/;
const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const AADHAAR_REGEX = /^\d{12}$/;
const PASSWORD_SPECIAL_REGEX = /[!@#$%^&*(),.?":{}|<>_\-\\[\]/+=~`';]/;

const ALLOWED_ROLE_FILTER_OPTIONS = [
    { value: 'cashier', label: 'Cashier' },
    { value: 'manager', label: 'Manager' },
    { value: 'admin', label: 'Admin' },
    { value: 'accountant', label: 'Accountant' },
    { value: 'staff', label: 'Staff' },
];

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_DOC_BYTES = 5 * 1024 * 1024;

const formatRoleLabel = (role) => {
    if (!role || typeof role !== 'string') return '—';
    return role
        .trim()
        .replace(/[_-]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
};

const getUserRoleName = (u) => {
    const raw =
        (u?.role && typeof u.role === 'object' ? u.role.name : u?.role) ||
        u?.role_name ||
        '';
    return String(raw).trim();
};

const getUserRoleId = (u) => u?.role_id ?? (u?.role && typeof u.role === 'object' ? u.role.id : null) ?? '';

const normalizePhone = (raw) => {
    const clean = String(raw || '').trim().replace(/[\s-]/g, '');
    if (!INDIAN_PHONE_REGEX.test(clean)) return clean;
    return clean.slice(-10);
};

const formatBytes = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const parseApiError = (err, fallback = 'Request failed. Please try again.') => {
    const data = err?.response?.data;
    const fieldErrors = {};
    let message = '';

    if (data) {
        if (Array.isArray(data.detail)) {
            const parts = [];
            data.detail.forEach((item) => {
                if (typeof item === 'string') {
                    parts.push(item);
                    return;
                }
                const loc = Array.isArray(item?.loc) ? item.loc : [];
                const key = loc.length > 0 ? String(loc[loc.length - 1]) : '';
                const msg = item?.msg || item?.message || 'Invalid value';
                if (key && !['body', 'query', 'path'].includes(key)) {
                    fieldErrors[key] = msg;
                }
                parts.push(key ? `${key}: ${msg}` : msg);
            });
            message = parts.join('; ');
        } else if (typeof data.detail === 'string' && data.detail.trim()) {
            message = data.detail;
        } else if (data.detail && typeof data.detail === 'object') {
            message = data.detail.message || data.detail.msg || JSON.stringify(data.detail);
        } else if (typeof data.message === 'string' && data.message.trim()) {
            message = data.message;
        }
    }

    return {
        message: message || err?.message || fallback,
        fieldErrors,
    };
};

const extractRolesArray = (res) => {
    const payload = res?.data ?? res;
    const list = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.items)
            ? payload.items
            : (Array.isArray(payload?.roles)
                ? payload.roles
                : (Array.isArray(payload?.data) ? payload.data : [])));
    return list.filter((r) => r && typeof r === 'object' && r.id != null && r.name);
};

const createEmptyForm = () => ({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: '',
    role_id: '',
    is_active: true,
    pan_number: '',
    addhar_number: '',
    pancard: null,
    addhar_card: null,
    profile_photo: null,
});

const UserManagement = () => {
    const { selectedStoreId, selectedStore, openStoreWarning } = useStore();
    const { user: currentUser } = useAuth();

    const activeStoreName = selectedStore?.name || 'Selected Store';

    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Invoice-style Search, Filters & Pagination
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // View User Modal
    const [viewModalOpen, setViewModalOpen] = useState(false);
    const [viewLoading, setViewLoading] = useState(false);
    const [viewError, setViewError] = useState('');
    const [viewedUser, setViewedUser] = useState(null);

    // Create / Edit User Modal
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [form, setForm] = useState(createEmptyForm);
    const [formLoading, setFormLoading] = useState(false);
    const [formSaving, setFormSaving] = useState(false);
    const [formFieldErrors, setFormFieldErrors] = useState({});
    const [formSessionKey, setFormSessionKey] = useState(0);
    const [createAutofillUnlocked, setCreateAutofillUnlocked] = useState(false);
    const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
    const [panPreviewUrl, setPanPreviewUrl] = useState('');
    const [aadhaarPreviewUrl, setAadhaarPreviewUrl] = useState('');

    // Assign Store Modal
    const [assignModalOpen, setAssignModalOpen] = useState(false);
    const [assignCandidates, setAssignCandidates] = useState([]);
    const [assignSearch, setAssignSearch] = useState('');
    const [assignLoading, setAssignLoading] = useState(false);
    const [assignError, setAssignError] = useState('');
    const [selectedCandidateId, setSelectedCandidateId] = useState('');
    const [assignBusy, setAssignBusy] = useState(false);

    // Delete & Remove Store Confirmations
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [removeStoreTarget, setRemoveStoreTarget] = useState(null);
    const [removeStoreBusy, setRemoveStoreBusy] = useState(false);

    const fetchSeqRef = useRef(0);

    // Preview URL lifecycle cleanup for file uploads
    useEffect(() => {
        if (!form.profile_photo) {
            setPhotoPreviewUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(form.profile_photo);
        setPhotoPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [form.profile_photo]);

    useEffect(() => {
        if (!form.pancard || !form.pancard.type?.startsWith('image/')) {
            setPanPreviewUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(form.pancard);
        setPanPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [form.pancard]);

    useEffect(() => {
        if (!form.addhar_card || !form.addhar_card.type?.startsWith('image/')) {
            setAadhaarPreviewUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(form.addhar_card);
        setAadhaarPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [form.addhar_card]);

    const loadRoles = useCallback(async () => {
        if (!selectedStoreId) return [];
        try {
            const res = await userService.getRoles({ limit: 100 });
            const list = extractRolesArray(res);
            setRoles(list);
            return list;
        } catch {
            return [];
        }
    }, [selectedStoreId]);

    const loadStoreUsers = useCallback(async () => {
        if (!selectedStoreId) {
            setUsers([]);
            setErrorMsg('');
            setLoading(false);
            return;
        }

        const seq = ++fetchSeqRef.current;
        const targetStoreNum = Number(selectedStoreId);
        setLoading(true);
        setErrorMsg('');

        try {
            const firstRes = await userService.getAll({
                store_id: targetStoreNum,
                include_inactive: true,
                page: 1,
                page_size: 100,
            });
            if (seq !== fetchSeqRef.current) return;

            const payload = firstRes?.data ?? firstRes;
            let allItems = Array.isArray(payload)
                ? payload
                : (Array.isArray(payload?.items) ? payload.items : []);

            const totalPages = Number(payload?.total_pages ?? 1) || 1;
            if (totalPages > 1) {
                const extraRequests = [];
                for (let p = 2; p <= totalPages; p += 1) {
                    extraRequests.push(
                        userService.getAll({
                            store_id: targetStoreNum,
                            include_inactive: true,
                            page: p,
                            page_size: 100,
                        })
                    );
                }
                const extraResults = await Promise.all(extraRequests);
                if (seq !== fetchSeqRef.current) return;
                extraResults.forEach((r) => {
                    const d = r?.data ?? r;
                    const pageItems = Array.isArray(d) ? d : (Array.isArray(d?.items) ? d.items : []);
                    allItems = allItems.concat(pageItems);
                });
            }

            // Strictly show only users belonging to the currently selected Dashboard store
            const storeScopedUsers = allItems.filter(
                (u) => u && u.store_id != null && Number(u.store_id) === targetStoreNum
            );
            setUsers(storeScopedUsers);
        } catch (err) {
            if (seq !== fetchSeqRef.current) return;
            setUsers([]);
            setErrorMsg(parseApiError(err, 'Failed to load users for the selected store.').message);
        } finally {
            if (seq === fetchSeqRef.current) {
                setLoading(false);
            }
        }
    }, [selectedStoreId]);

    useEffect(() => {
        setUsers([]);
        setErrorMsg('');
        setSearchQuery('');
        setRoleFilter('all');
        setStatusFilter('all');
        setPage(1);
        setViewModalOpen(false);
        setViewedUser(null);
        setFormModalOpen(false);
        setEditingUser(null);
        setAssignModalOpen(false);
        setDeleteTarget(null);
        setRemoveStoreTarget(null);

        if (!selectedStoreId) {
            setRoles([]);
            setLoading(false);
            return;
        }

        loadStoreUsers();
        loadRoles();
    }, [selectedStoreId, loadStoreUsers, loadRoles]);

    // KPI Metrics computed strictly from fetched selected-store users
    const kpiMetrics = useMemo(() => {
        let cashiersCount = 0;
        let managersCount = 0;
        let staffCount = 0;

        users.forEach((u) => {
            const roleLower = getUserRoleName(u).toLowerCase();
            if (roleLower === 'cashier') {
                cashiersCount += 1;
            } else if (roleLower === 'manager' || roleLower === 'store_manager') {
                managersCount += 1;
            } else if (roleLower === 'staff') {
                staffCount += 1;
            }
        });

        return {
            total: users.length,
            cashiers: cashiersCount,
            managers: managersCount,
            staff: staffCount,
        };
    }, [users]);

    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return users.filter((u) => {
            if (statusFilter === 'active' && u.is_active !== true) return false;
            if (statusFilter === 'inactive' && u.is_active !== false) return false;

            if (roleFilter !== 'all') {
                const roleLower = getUserRoleName(u).toLowerCase();
                if (roleFilter === 'manager') {
                    if (roleLower !== 'manager' && roleLower !== 'store_manager') return false;
                } else if (roleLower !== roleFilter) {
                    return false;
                }
            }

            if (q) {
                const hay = [
                    u.full_name,
                    u.email,
                    u.phone,
                    getUserRoleName(u),
                    u.pan_number,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [users, statusFilter, roleFilter, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedUsers = useMemo(() => {
        const startIdx = (safePage - 1) * pageSize;
        return filteredUsers.slice(startIdx, startIdx + pageSize);
    }, [filteredUsers, safePage, pageSize]);

    const hasActiveFilters = Boolean(
        searchQuery.trim() || roleFilter !== 'all' || statusFilter !== 'all'
    );

    const handleResetFilters = () => {
        setSearchQuery('');
        setRoleFilter('all');
        setStatusFilter('all');
        setPage(1);
    };

    // ── View User (GET /api/v1/users/{user_id}) ──
    const handleOpenView = async (u) => {
        if (!u?.id) return;
        setViewModalOpen(true);
        setViewLoading(true);
        setViewError('');
        setViewedUser(u);
        try {
            const res = await userService.getById(u.id);
            const detail = res?.data ?? res;
            if (detail && typeof detail === 'object') {
                setViewedUser(detail);
            }
        } catch (err) {
            setViewError(parseApiError(err, 'Failed to load full user profile details.').message);
        } finally {
            setViewLoading(false);
        }
    };

    // ── Open Create User Modal ──
    const handleOpenCreate = async () => {
        if (!selectedStoreId) {
            openStoreWarning();
            return;
        }
        setEditingUser(null);
        setFormFieldErrors({});
        setCreateAutofillUnlocked(false);
        setFormSessionKey((k) => k + 1);
        setForm(createEmptyForm());
        setFormModalOpen(true);

        let currentRoles = roles;
        if (currentRoles.length === 0) {
            currentRoles = await loadRoles();
        }
        const defaultRole =
            currentRoles.find((r) => String(r.name || '').toLowerCase() === 'cashier') ||
            currentRoles[0] ||
            null;
        setForm((prev) => ({
            ...prev,
            role: prev.role || defaultRole?.name || '',
            role_id: prev.role_id || (defaultRole?.id != null ? String(defaultRole.id) : ''),
        }));
    };

    // ── Open Edit User Modal ──
    const handleOpenEdit = async (u) => {
        if (!selectedStoreId || !u?.id) return;
        setEditingUser(u);
        setFormFieldErrors({});
        setCreateAutofillUnlocked(true);
        setFormSessionKey((k) => k + 1);
        setFormModalOpen(true);
        setFormLoading(true);

        let currentRoles = roles;
        if (currentRoles.length === 0) {
            currentRoles = await loadRoles();
        }

        let detail = u;
        try {
            const res = await userService.getById(u.id);
            const fetched = res?.data ?? res;
            if (fetched && fetched.id) detail = fetched;
        } catch {
            // Fall back to row payload if single GET fails
        } finally {
            setFormLoading(false);
        }

        const resolvedRoleId = getUserRoleId(detail);
        const resolvedRoleName = getUserRoleName(detail);
        const matchedRole = currentRoles.find(
            (r) =>
                (resolvedRoleId && Number(r.id) === Number(resolvedRoleId)) ||
                (resolvedRoleName && String(r.name || '').toLowerCase() === resolvedRoleName.toLowerCase())
        );

        setForm({
            full_name: detail.full_name || '',
            email: detail.email || '',
            phone: detail.phone || '',
            password: '',
            role: matchedRole?.name || resolvedRoleName || '',
            role_id: matchedRole?.id != null ? String(matchedRole.id) : String(resolvedRoleId || ''),
            is_active: detail.is_active !== undefined ? Boolean(detail.is_active) : true,
            pan_number: detail.pan_number || '',
            addhar_number: detail.addhar_number || '',
            pancard: null,
            addhar_card: null,
            profile_photo: null,
        });
    };

    const handleFileSelect = (fieldKey, file, maxBytes, label) => {
        if (!file) {
            setForm((p) => ({ ...p, [fieldKey]: null }));
            setFormFieldErrors((prev) => ({ ...prev, [fieldKey]: '' }));
            return;
        }
        if (file.size > maxBytes) {
            setFormFieldErrors((prev) => ({
                ...prev,
                [fieldKey]: `${label} must be under ${formatBytes(maxBytes)}.`,
            }));
            return;
        }
        setFormFieldErrors((prev) => ({ ...prev, [fieldKey]: '' }));
        setForm((p) => ({ ...p, [fieldKey]: file }));
    };

    const clearFieldError = (key) => {
        setFormFieldErrors((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    // ── Submit Create (POST /api/v1/users) or Edit (PUT /api/v1/users/{user_id}) ──
    const handleSubmitForm = async (e) => {
        e.preventDefault();
        if (formSaving || !selectedStoreId) return;

        const isEdit = Boolean(editingUser?.id);
        const errs = {};
        const cleanName = form.full_name.trim();
        const cleanEmail = form.email.trim().toLowerCase();
        const cleanPhone = normalizePhone10(form.phone);
        const cleanPan = form.pan_number.trim().toUpperCase();
        const cleanAadhaar = form.addhar_number.trim();
        const pwd = form.password;

        const nameReqErr = validateRequiredText(cleanName, 'Full name', { min: 2, max: 100 });
        if (nameReqErr) {
            errs.full_name = nameReqErr;
        } else if (!FULL_NAME_REGEX.test(cleanName)) {
            errs.full_name = 'Full name may contain only letters, spaces, dots, hyphens, or apostrophes.';
        }

        if (!isEdit) {
            const emailErr = validateEmail(cleanEmail, { required: true, label: 'Email address' });
            if (emailErr) errs.email = emailErr;
        }

        const phoneErr = validateIndianPhone(form.phone, { required: true, label: 'Mobile number' });
        if (phoneErr) errs.phone = phoneErr;

        const pwdErr = validateStrongPassword(pwd, { required: !isEdit });
        if (pwdErr) errs.password = pwdErr;

        if (isEdit && !form.role_id) {
            errs.role_id = 'Role is required.';
        } else if (!isEdit && !form.role) {
            errs.role = 'Role is required.';
        }

        const panErr = validatePan(cleanPan, { required: false });
        if (panErr) errs.pan_number = panErr;

        const aadhaarErr = validateAadhaar(cleanAadhaar, { required: false });
        if (aadhaarErr) errs.addhar_number = aadhaarErr;

        if (Object.keys(errs).length > 0) {
            setFormFieldErrors(errs);
            return;
        }

        setFormSaving(true);
        setFormFieldErrors({});

        try {
            if (isEdit) {
                const updatePayload = {
                    full_name: cleanName,
                    phone: cleanPhone,
                    store_id: Number(selectedStoreId),
                    role_id: Number(form.role_id),
                    is_active: Boolean(form.is_active),
                    ...(pwd ? { password: pwd } : {}),
                    ...(cleanPan ? { pan_number: cleanPan } : {}),
                    ...(cleanAadhaar ? { addhar_number: cleanAadhaar } : {}),
                };
                await userService.updateUser(editingUser.id, updatePayload);
                toast.success(`User "${cleanName}" updated.`);
            } else {
                const fd = new FormData();
                fd.append('email', cleanEmail);
                fd.append('full_name', cleanName);
                fd.append('password', pwd);
                fd.append('phone', cleanPhone);
                if (form.role) fd.append('role', form.role);
                fd.append('store_id', String(Number(selectedStoreId)));
                if (cleanPan) fd.append('pan_number', cleanPan);
                if (cleanAadhaar) fd.append('addhar_number', cleanAadhaar);
                if (form.pancard) fd.append('pancard', form.pancard);
                if (form.addhar_card) fd.append('addhar_card', form.addhar_card);
                if (form.profile_photo) fd.append('profile_photo', form.profile_photo);

                await userService.createUser(fd);
                toast.success(`User "${cleanName}" created for ${activeStoreName}.`);
            }

            setFormModalOpen(false);
            await loadStoreUsers();
        } catch (err) {
            const parsed = extractApiValidation(err, `Failed to ${isEdit ? 'update' : 'create'} user.`);
            const nextFieldErrs = { ...(parsed.fieldErrors || {}) };
            const lowerMsg = String(parsed.message || '').toLowerCase();
            if (Object.keys(nextFieldErrs).length === 0) {
                if (lowerMsg.includes('email') && (lowerMsg.includes('exist') || lowerMsg.includes('registered') || lowerMsg.includes('already'))) {
                    nextFieldErrs.email = parsed.message;
                } else if (lowerMsg.includes('phone') && (lowerMsg.includes('exist') || lowerMsg.includes('registered') || lowerMsg.includes('already'))) {
                    nextFieldErrs.phone = parsed.message;
                } else if (lowerMsg.includes('pan')) {
                    nextFieldErrs.pan_number = parsed.message;
                } else if (lowerMsg.includes('aadhaar') || lowerMsg.includes('addhar')) {
                    nextFieldErrs.addhar_number = parsed.message;
                }
            }
            if (Object.keys(nextFieldErrs).length > 0) {
                setFormFieldErrors(nextFieldErrs);
            } else {
                toast.error(parsed.message);
            }
        } finally {
            setFormSaving(false);
        }
    };

    // ── Assign Existing User to Selected Store (GET /users/by-store + fallback GET /users) ──
    const handleOpenAssignModal = async () => {
        if (!selectedStoreId) {
            openStoreWarning();
            return;
        }
        setAssignModalOpen(true);
        setAssignLoading(true);
        setAssignError('');
        setAssignSearch('');
        setSelectedCandidateId('');
        setAssignCandidates([]);

        const activeNum = Number(selectedStoreId);
        const byUserId = new Map();

        try {
            const [byStoreRes, allUsersRes] = await Promise.all([
                userService.getUsersByStore({ include_unassigned: true }).catch(() => null),
                userService.getAll({ include_inactive: true, page: 1, page_size: 100 }).catch(() => null),
            ]);

            const byStorePayload = byStoreRes?.data ?? byStoreRes;
            const storesGroup = Array.isArray(byStorePayload?.stores) ? byStorePayload.stores : [];
            storesGroup.forEach((sg) => {
                if (sg.store_id != null && Number(sg.store_id) === activeNum) {
                    return;
                }
                const storeLabel = sg.store_id == null ? 'Unassigned' : (sg.store_name || 'Other Store');
                const sgUsers = Array.isArray(sg.users) ? sg.users : [];
                sgUsers.forEach((u) => {
                    if (u?.id == null) return;
                    byUserId.set(Number(u.id), {
                        id: u.id,
                        full_name: u.full_name,
                        email: u.email,
                        roleName: formatRoleLabel(u.role_name || getUserRoleName(u)),
                        currentStoreLabel: storeLabel,
                    });
                });
            });

            const allPayload = allUsersRes?.data ?? allUsersRes;
            const flatUsers = Array.isArray(allPayload)
                ? allPayload
                : (Array.isArray(allPayload?.items) ? allPayload.items : []);
            flatUsers.forEach((u) => {
                if (u?.id == null) return;
                if (u.store_id != null && Number(u.store_id) === activeNum) return;
                if (!byUserId.has(Number(u.id))) {
                    byUserId.set(Number(u.id), {
                        id: u.id,
                        full_name: u.full_name,
                        email: u.email,
                        roleName: formatRoleLabel(getUserRoleName(u)),
                        currentStoreLabel: u.store_id == null ? 'Unassigned' : 'Other Store',
                    });
                }
            });

            const candidateList = Array.from(byUserId.values()).sort((a, b) => {
                if (a.currentStoreLabel === 'Unassigned' && b.currentStoreLabel !== 'Unassigned') return -1;
                if (a.currentStoreLabel !== 'Unassigned' && b.currentStoreLabel === 'Unassigned') return 1;
                return String(a.full_name || '').localeCompare(String(b.full_name || ''));
            });
            setAssignCandidates(candidateList);
        } catch (err) {
            setAssignError(parseApiError(err, 'Failed to load available users for assignment.').message);
        } finally {
            setAssignLoading(false);
        }
    };

    const filteredAssignCandidates = useMemo(() => {
        const q = assignSearch.trim().toLowerCase();
        if (!q) return assignCandidates;
        return assignCandidates.filter((c) =>
            `${c.full_name || ''} ${c.email || ''} ${c.roleName || ''} ${c.currentStoreLabel || ''}`
                .toLowerCase()
                .includes(q)
        );
    }, [assignCandidates, assignSearch]);

    const handleConfirmAssignStore = async () => {
        if (assignBusy || !selectedStoreId) return;
        if (!selectedCandidateId) {
            setAssignError('Please select a user to assign.');
            return;
        }
        setAssignBusy(true);
        setAssignError('');
        try {
            await userService.assignStore(Number(selectedCandidateId), Number(selectedStoreId));
            toast.success(`User assigned to ${activeStoreName}.`);
            setAssignModalOpen(false);
            await loadStoreUsers();
        } catch (err) {
            setAssignError(parseApiError(err, 'Failed to assign user to selected store.').message);
        } finally {
            setAssignBusy(false);
        }
    };

    // ── Remove User from Selected Store (POST /api/v1/users/{id}/remove-store) ──
    const handleConfirmRemoveStore = async () => {
        if (!removeStoreTarget || removeStoreBusy || !selectedStoreId) return;
        setRemoveStoreBusy(true);
        try {
            await userService.removeStore(removeStoreTarget.id, Number(selectedStoreId));
            toast.success(`"${removeStoreTarget.full_name}" removed from ${activeStoreName}.`);
            setRemoveStoreTarget(null);
            await loadStoreUsers();
        } catch (err) {
            toast.error(parseApiError(err, 'Failed to remove user from store.').message);
        } finally {
            setRemoveStoreBusy(false);
        }
    };

    // ── Delete User (DELETE /api/v1/users/{user_id}) ──
    const handleConfirmDelete = async () => {
        if (!deleteTarget || deleteBusy) return;
        setDeleteBusy(true);
        try {
            await userService.deleteUser(deleteTarget.id);
            toast.success(`User "${deleteTarget.full_name}" deleted.`);
            setDeleteTarget(null);
            await loadStoreUsers();
        } catch (err) {
            toast.error(parseApiError(err, 'Failed to delete user.').message);
        } finally {
            setDeleteBusy(false);
        }
    };

    const renderUploadCard = ({
        fieldKey,
        label,
        accept,
        maxBytes,
        helperText,
        previewUrl,
        fileObj,
    }) => (
        <div
            style={{
                border: `1px dashed ${formFieldErrors[fieldKey] ? '#ef4444' : '#cbd5e1'}`,
                borderRadius: 10,
                background: '#f8fafc',
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
            }}
        >
            <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                    {label}
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{helperText}</div>
            </div>

            {fileObj ? (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 8,
                        padding: '6px 8px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        {previewUrl ? (
                            <img
                                src={previewUrl}
                                alt={label}
                                style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                            />
                        ) : (
                            <BsFileEarmarkPdf size={20} color="#dc2626" style={{ flexShrink: 0 }} />
                        )}
                        <div style={{ minWidth: 0 }}>
                            <div
                                style={{
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    color: '#0f172a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}
                                title={fileObj.name}
                            >
                                {fileObj.name}
                            </div>
                            <div style={{ fontSize: 10.5, color: '#64748b' }}>{formatBytes(fileObj.size)}</div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleFileSelect(fieldKey, null, maxBytes, label)}
                        title={`Remove ${label}`}
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: 4,
                            display: 'flex',
                            alignItems: 'center',
                            flexShrink: 0,
                        }}
                    >
                        <BsTrash size={13} />
                    </button>
                </div>
            ) : (
                <label
                    style={{
                        height: 36,
                        padding: '0 12px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#334155',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        userSelect: 'none',
                    }}
                >
                    <BsUpload size={12} />
                    <span>Choose File</span>
                    <input
                        type="file"
                        accept={accept}
                        style={{ display: 'none' }}
                        onChange={(e) => {
                            const selectedFile = e.target.files?.[0] || null;
                            handleFileSelect(fieldKey, selectedFile, maxBytes, label);
                            e.target.value = '';
                        }}
                    />
                </label>
            )}

            {formFieldErrors[fieldKey] && (
                <div style={{ fontSize: 11, color: '#dc2626', fontWeight: 500 }}>
                    {formFieldErrors[fieldKey]}
                </div>
            )}
        </div>
    );

    return (
        <BillingPageShell>
            <BillingPageHeader
                icon={<BsPersonBadge />}
                title="User Management"
                subtitle="Manage store users, role assignments, store allocation, and KYC records for the selected store"
                badge={
                    selectedStoreId ? (
                        <StatusBadge
                            variant="indigo"
                            label={
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <BsShop size={11} /> {activeStoreName}
                                </span>
                            }
                        />
                    ) : null
                }
                actions={
                    <>
                        <button
                            type="button"
                            className="bgst-btn-secondary"
                            onClick={handleOpenAssignModal}
                            disabled={!selectedStoreId}
                        >
                            <BsPersonPlusFill size={14} />
                            <span>Assign Store</span>
                        </button>
                        <button
                            type="button"
                            className="bgst-btn-primary"
                            onClick={handleOpenCreate}
                            disabled={!selectedStoreId}
                        >
                            <BsPlus size={18} />
                            <span>Create User</span>
                        </button>
                    </>
                }
            />

            {!selectedStoreId ? (
                <InlineAlert
                    variant="warning"
                    title="Store Selection Required:"
                    message="Please select a Store in the Dashboard first to view and manage users for that store."
                    action={
                        <Button variant="primary" size="sm" onClick={openStoreWarning}>
                            OK
                        </Button>
                    }
                />
            ) : (
                <>
                    {/* Minimal Invoice-Style KPI Cards */}
                    <BillingKpiGrid columns={4}>
                        <BillingKpiCard
                            title="TOTAL USERS"
                            value={loading ? '—' : kpiMetrics.total}
                            icon={<BsPeopleFill />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="CASHIERS"
                            value={loading ? '—' : kpiMetrics.cashiers}
                            icon={<BsPersonBadge />}
                            iconBg="#e0f2fe"
                            iconColor="#0284c7"
                        />
                        <BillingKpiCard
                            title="MANAGERS"
                            value={loading ? '—' : kpiMetrics.managers}
                            icon={<BsShieldCheck />}
                            iconBg="#fef3c7"
                            iconColor="#d97706"
                        />
                        <BillingKpiCard
                            title="STAFF"
                            value={loading ? '—' : kpiMetrics.staff}
                            icon={<BsPersonCheckFill />}
                            iconBg="#dcfce7"
                            iconColor="#15803d"
                        />
                    </BillingKpiGrid>

                    {/* Invoice-Style Search, Filters & Users Table Card */}
                    <div
                        style={{
                            background: '#ffffff',
                            border: '1px solid #e5e7eb',
                            borderRadius: 12,
                            overflow: 'hidden',
                            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                        }}
                    >
                        {/* Search & Filter Toolbar */}
                        <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6' }}>
                            <div className="bgst-toolbar-row">
                                <div className="bgst-search-box">
                                    <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                        <BsSearch
                                            size={14}
                                            style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }}
                                        />
                                        <input
                                            type="text"
                                            placeholder="Search by user name, email, phone, or PAN…"
                                            value={searchQuery}
                                            onChange={(e) => {
                                                setSearchQuery(e.target.value);
                                                setPage(1);
                                            }}
                                            style={{
                                                width: '100%',
                                                height: 40,
                                                padding: searchQuery ? '0 36px 0 38px' : '0 14px 0 38px',
                                                borderRadius: 10,
                                                border: '1px solid #cbd5e1',
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#ffffff',
                                                color: '#0f172a',
                                                boxSizing: 'border-box',
                                            }}
                                        />
                                        {Boolean(searchQuery) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearchQuery('');
                                                    setPage(1);
                                                }}
                                                title="Clear search"
                                                style={{
                                                    position: 'absolute',
                                                    right: 10,
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#94a3b8',
                                                    cursor: 'pointer',
                                                    padding: 2,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                }}
                                            >
                                                <BsX size={16} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="bgst-filter-group">
                                    <select
                                        aria-label="Filter by role"
                                        className="bgst-filter-select"
                                        value={roleFilter}
                                        onChange={(e) => {
                                            setRoleFilter(e.target.value);
                                            setPage(1);
                                        }}
                                        style={{ minWidth: 155 }}
                                    >
                                        <option value="all">All Roles</option>
                                        {ALLOWED_ROLE_FILTER_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>

                                    <select
                                        aria-label="Filter by status"
                                        className="bgst-filter-select"
                                        value={statusFilter}
                                        onChange={(e) => {
                                            setStatusFilter(e.target.value);
                                            setPage(1);
                                        }}
                                        style={{ minWidth: 145 }}
                                    >
                                        <option value="all">All Statuses</option>
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>

                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            onClick={handleResetFilters}
                                            className="bgst-btn-secondary"
                                            style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                        >
                                            <BsX size={14} /> Clear Filters
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Error Banner */}
                        {errorMsg && (
                            <div
                                style={{
                                    margin: '12px 16px 0',
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: 8,
                                    padding: '10px 14px',
                                    color: '#b91c1c',
                                    fontSize: 12.5,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <BsExclamationTriangleFill size={14} />
                                    <span>{errorMsg}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={loadStoreUsers}
                                    className="bgst-btn-secondary"
                                    style={{ height: 30, padding: '0 10px', fontSize: 11.5, borderColor: '#fca5a5', color: '#b91c1c' }}
                                >
                                    Retry
                                </button>
                            </div>
                        )}

                        {/* Invoice-Style Data Table */}
                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead>
                                    <tr
                                        style={{
                                            background: '#f9fafb',
                                            borderBottom: '1px solid #e5e7eb',
                                            color: '#4b5563',
                                            fontSize: 11,
                                            fontWeight: 700,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.05em',
                                        }}
                                    >
                                        <th style={{ padding: '11px 8px', width: 55, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>User</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Phone</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Role</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Status</th>
                                        <th style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>Created Date</th>
                                        <th style={{ padding: '11px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={7} style={{ textAlign: 'center', padding: '48px 0', color: '#64748b' }}>
                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                                    <BsArrowRepeat size={24} className="spin" color="#4f46e5" />
                                                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>Fetching store users…</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : pagedUsers.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} style={{ textAlign: 'center', padding: '48px 16px', color: '#94a3b8' }}>
                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                                    <BsPeopleFill size={30} color="#cbd5e1" />
                                                    <div>
                                                        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#334155' }}>
                                                            No users found
                                                        </p>
                                                        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#94a3b8' }}>
                                                            {hasActiveFilters
                                                                ? 'No users matched your search or role filters.'
                                                                : `No users are currently assigned to ${activeStoreName}.`}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        pagedUsers.map((r, idx) => {
                                            const serialNumber = (safePage - 1) * pageSize + idx + 1;
                                            const isSelf = currentUser?.id != null && Number(currentUser.id) === Number(r.id);
                                            const roleLabel = formatRoleLabel(getUserRoleName(r));
                                            return (
                                                <tr
                                                    key={r.id || idx}
                                                    style={{
                                                        borderBottom: '1px solid #f3f4f6',
                                                        transition: 'background-color 0.15s ease',
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        e.currentTarget.style.background = '#f9fafb';
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        e.currentTarget.style.background = 'transparent';
                                                    }}
                                                >
                                                    <td style={{ padding: '11px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12 }}>
                                                        {serialNumber}
                                                    </td>
                                                    <td style={{ padding: '11px 14px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                            <div
                                                                style={{
                                                                    width: 34,
                                                                    height: 34,
                                                                    borderRadius: '50%',
                                                                    background: '#eef2ff',
                                                                    color: '#4f46e5',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    fontWeight: 700,
                                                                    fontSize: 13,
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                {String(r.full_name || 'U').charAt(0).toUpperCase()}
                                                            </div>
                                                            <div>
                                                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{r.full_name || '—'}</div>
                                                                <div style={{ fontSize: 12, color: '#64748b' }}>{r.email || '—'}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '11px 14px', color: '#334155' }}>
                                                        {r.phone || '—'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px' }}>
                                                        <span
                                                            className="dash-badge"
                                                            style={{
                                                                background: '#eef2ff',
                                                                color: '#4f46e5',
                                                                fontWeight: 600,
                                                                fontSize: 11.5,
                                                                padding: '3px 9px',
                                                                borderRadius: 6,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                            }}
                                                        >
                                                            {roleLabel}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '11px 14px' }}>
                                                        <span
                                                            className="dash-badge"
                                                            style={{
                                                                background: r.is_active ? '#ecfdf5' : '#fef2f2',
                                                                color: r.is_active ? '#10b981' : '#ef4444',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 5,
                                                                fontWeight: 600,
                                                                fontSize: 11,
                                                                padding: '3px 8px',
                                                                borderRadius: 6,
                                                            }}
                                                        >
                                                            {r.is_active ? <BsCheckCircleFill size={11} /> : <BsXCircleFill size={11} />}
                                                            {r.is_active ? 'Active' : 'Inactive'}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '11px 14px', color: '#475569' }}>
                                                        {r.created_at
                                                            ? new Date(r.created_at).toLocaleDateString('en-IN', {
                                                                  day: '2-digit',
                                                                  month: 'short',
                                                                  year: 'numeric',
                                                              })
                                                            : '—'}
                                                    </td>
                                                    <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                                                        <ActionButtonGroup align="center">
                                                            <ActionButton
                                                                intent="view"
                                                                iconOnly
                                                                tooltip="View User"
                                                                onClick={() => handleOpenView(r)}
                                                                icon={<BsEye size={13} />}
                                                            />
                                                            <ActionButton
                                                                intent="edit"
                                                                iconOnly
                                                                tooltip="Edit User"
                                                                onClick={() => handleOpenEdit(r)}
                                                                icon={<BsPencilFill size={12} />}
                                                            />
                                                            <ActionButton
                                                                intent="reject"
                                                                iconOnly
                                                                disabled={isSelf}
                                                                tooltip={isSelf ? 'Cannot remove your active account from store' : 'Remove from Selected Store'}
                                                                onClick={() => setRemoveStoreTarget(r)}
                                                                icon={<BsBoxArrowRight size={13} />}
                                                            />
                                                            <ActionButton
                                                                intent="delete"
                                                                iconOnly
                                                                disabled={isSelf}
                                                                tooltip={isSelf ? 'Cannot delete your active account' : 'Delete User'}
                                                                onClick={() => setDeleteTarget(r)}
                                                                icon={<BsTrashFill size={12} />}
                                                            />
                                                        </ActionButtonGroup>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Invoice-Style 3-Zone Pagination */}
                        <BillingPagination
                            page={safePage}
                            pageSize={pageSize}
                            totalCount={filteredUsers.length}
                            onPageChange={setPage}
                            onPageSizeChange={(sz) => {
                                setPageSize(sz);
                                setPage(1);
                            }}
                            pageSizeOptions={[10, 20, 50, 100]}
                            recordLabel="users"
                        />
                    </div>
                </>
            )}

            {/* View User Modal (No raw IDs shown) */}
            <Modal
                open={viewModalOpen}
                onClose={() => setViewModalOpen(false)}
                title={viewedUser ? `User Profile — ${viewedUser.full_name}` : 'User Details'}
                size="md"
                footer={
                    <>
                        {viewedUser && (
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    const target = viewedUser;
                                    setViewModalOpen(false);
                                    handleOpenEdit(target);
                                }}
                                icon={<BsPencilFill size={12} />}
                            >
                                Edit User
                            </Button>
                        )}
                        <Button variant="primary" onClick={() => setViewModalOpen(false)}>
                            Close
                        </Button>
                    </>
                }
            >
                {viewLoading && !viewedUser ? (
                    <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>Loading user details…</div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <InlineAlert variant="error" message={viewError} />
                        {viewedUser && (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                                    {[
                                        ['Full Name', viewedUser.full_name || '—'],
                                        ['Email', viewedUser.email || '—'],
                                        ['Phone', viewedUser.phone || '—'],
                                        ['Role', formatRoleLabel(getUserRoleName(viewedUser))],
                                        ['Assigned Store', viewedUser.store_id ? activeStoreName : 'Unassigned'],
                                        ['Status', viewedUser.is_active ? 'Active' : 'Inactive'],
                                        ['PAN Number', viewedUser.pan_number || '—'],
                                        ['Aadhaar Number', viewedUser.addhar_number || '—'],
                                        ['Created At', viewedUser.created_at ? new Date(viewedUser.created_at).toLocaleString('en-IN') : '—'],
                                    ].map(([label, val]) => (
                                        <div
                                            key={label}
                                            style={{
                                                padding: '9px 12px',
                                                borderRadius: 8,
                                                background: '#f8fafc',
                                                border: '1px solid #e2e8f0',
                                            }}
                                        >
                                            <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>{label}</div>
                                            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2, wordBreak: 'break-word' }}>
                                                {val}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {(viewedUser.profile_photo || viewedUser.pancard || viewedUser.addhar_card) && (
                                    <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>
                                            Uploaded Documents
                                        </div>
                                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12.5 }}>
                                            {viewedUser.profile_photo && (
                                                <a href={viewedUser.profile_photo} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', fontWeight: 600 }}>
                                                    View Profile Photo
                                                </a>
                                            )}
                                            {viewedUser.pancard && (
                                                <a href={viewedUser.pancard} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', fontWeight: 600 }}>
                                                    View PAN Document
                                                </a>
                                            )}
                                            {viewedUser.addhar_card && (
                                                <a href={viewedUser.addhar_card} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', fontWeight: 600 }}>
                                                    View Aadhaar Document
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </Modal>

            {/* Create / Edit User Modal */}
            <Modal
                open={formModalOpen}
                onClose={() => !formSaving && setFormModalOpen(false)}
                title={editingUser ? `Edit User — ${editingUser.full_name}` : 'Create Store User'}
                subtitle={`Selected Store: ${activeStoreName}`}
                size="lg"
                disableBackdropClose={formSaving}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setFormModalOpen(false)} disabled={formSaving}>
                            Cancel
                        </Button>
                        <Button type="submit" form="admin-user-mgmt-form" variant="primary" loading={formSaving || formLoading}>
                            {formSaving ? 'Saving…' : editingUser ? 'Save Changes' : 'Create User'}
                        </Button>
                    </>
                }
            >
                {formLoading ? (
                    <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>Loading user details…</div>
                ) : (
                    <form
                        key={`admin-user-mgmt-form-${editingUser?.id || 'new'}-${formSessionKey}`}
                        id="admin-user-mgmt-form"
                        onSubmit={handleSubmitForm}
                        autoComplete="off"
                        noValidate
                        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
                    >
                        <FormGrid columns={2}>
                            <FormField label="Full Name" required error={formFieldErrors.full_name}>
                                <TextInput
                                    type="text"
                                    required
                                    hasError={Boolean(formFieldErrors.full_name)}
                                    value={form.full_name}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, full_name: e.target.value }));
                                        clearFieldError('full_name');
                                    }}
                                    placeholder="e.g. Amit Sharma"
                                />
                            </FormField>

                            <FormField label="Email Address" required={!editingUser} error={formFieldErrors.email}>
                                <TextInput
                                    type="email"
                                    name={!editingUser ? `new_user_email_${formSessionKey}` : 'edit_user_email'}
                                    autoComplete="off"
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    data-form-type="other"
                                    readOnly={!editingUser && !createAutofillUnlocked}
                                    onFocus={() => {
                                        if (!editingUser) setCreateAutofillUnlocked(true);
                                    }}
                                    onMouseDown={() => {
                                        if (!editingUser) setCreateAutofillUnlocked(true);
                                    }}
                                    required={!editingUser}
                                    disabled={Boolean(editingUser)}
                                    hasError={Boolean(formFieldErrors.email)}
                                    value={form.email}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, email: e.target.value }));
                                        clearFieldError('email');
                                    }}
                                    placeholder="user@retailmart.com"
                                />
                            </FormField>

                            <FormField label="Phone Number" required error={formFieldErrors.phone}>
                                <TextInput
                                    type="text"
                                    name={!editingUser ? `new_user_phone_${formSessionKey}` : 'edit_user_phone'}
                                    autoComplete="off"
                                    required
                                    hasError={Boolean(formFieldErrors.phone)}
                                    value={form.phone}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, phone: e.target.value }));
                                        clearFieldError('phone');
                                    }}
                                    placeholder="10-digit mobile number"
                                />
                            </FormField>

                            <FormField label="Role" required error={formFieldErrors.role_id || formFieldErrors.role}>
                                <SelectInput
                                    required
                                    hasError={Boolean(formFieldErrors.role_id || formFieldErrors.role)}
                                    value={editingUser ? form.role_id : form.role}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        clearFieldError('role_id');
                                        clearFieldError('role');
                                        if (editingUser) {
                                            const matched = roles.find((r) => String(r.id) === String(val));
                                            setForm((p) => ({
                                                ...p,
                                                role_id: val,
                                                role: matched?.name || p.role,
                                            }));
                                        } else {
                                            const matched = roles.find((r) => String(r.name) === String(val));
                                            setForm((p) => ({
                                                ...p,
                                                role: val,
                                                role_id: matched?.id != null ? String(matched.id) : '',
                                            }));
                                        }
                                    }}
                                >
                                    <option value="">Select role…</option>
                                    {roles.map((r) => (
                                        <option key={r.id} value={editingUser ? String(r.id) : r.name}>
                                            {formatRoleLabel(r.name)}
                                        </option>
                                    ))}
                                </SelectInput>
                            </FormField>

                            <FormField
                                label={editingUser ? 'New Password (Optional)' : 'Password'}
                                required={!editingUser}
                                error={formFieldErrors.password}
                                hint="Min 8 chars: uppercase, lowercase, number, special char"
                            >
                                <TextInput
                                    type="password"
                                    name={!editingUser ? `new_user_password_${formSessionKey}` : 'edit_user_password'}
                                    autoComplete="new-password"
                                    data-lpignore="true"
                                    data-1p-ignore="true"
                                    data-form-type="other"
                                    readOnly={!editingUser && !createAutofillUnlocked}
                                    onFocus={() => {
                                        if (!editingUser) setCreateAutofillUnlocked(true);
                                    }}
                                    onMouseDown={() => {
                                        if (!editingUser) setCreateAutofillUnlocked(true);
                                    }}
                                    required={!editingUser}
                                    hasError={Boolean(formFieldErrors.password)}
                                    value={form.password}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, password: e.target.value }));
                                        clearFieldError('password');
                                    }}
                                    placeholder={editingUser ? 'Leave blank to keep existing' : 'Strong password'}
                                />
                            </FormField>

                            <FormField label="Assigned Store">
                                <TextInput type="text" disabled value={activeStoreName} />
                            </FormField>

                            {editingUser && (
                                <FormField label="Account Status">
                                    <SelectInput
                                        value={form.is_active ? 'true' : 'false'}
                                        onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.value === 'true' }))}
                                    >
                                        <option value="true">Active</option>
                                        <option value="false">Inactive</option>
                                    </SelectInput>
                                </FormField>
                            )}

                            <FormField label="PAN Number" error={formFieldErrors.pan_number}>
                                <TextInput
                                    type="text"
                                    maxLength={10}
                                    hasError={Boolean(formFieldErrors.pan_number)}
                                    value={form.pan_number}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, pan_number: e.target.value.toUpperCase() }));
                                        clearFieldError('pan_number');
                                    }}
                                    placeholder="ABCDE1234F (Optional)"
                                />
                            </FormField>

                            <FormField label="Aadhaar Number" error={formFieldErrors.addhar_number}>
                                <TextInput
                                    type="text"
                                    maxLength={12}
                                    hasError={Boolean(formFieldErrors.addhar_number)}
                                    value={form.addhar_number}
                                    onChange={(e) => {
                                        setForm((p) => ({ ...p, addhar_number: e.target.value.replace(/\D/g, '') }));
                                        clearFieldError('addhar_number');
                                    }}
                                    placeholder="12 digits (Optional)"
                                />
                            </FormField>
                        </FormGrid>

                        {!editingUser && (
                            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1e293b', marginBottom: 8 }}>
                                    Profile Photo &amp; KYC Documents (Optional)
                                </div>
                                <FormGrid columns={3}>
                                    {renderUploadCard({
                                        fieldKey: 'profile_photo',
                                        label: 'Profile Photo',
                                        accept: '.jpg,.jpeg,.png,.webp',
                                        maxBytes: MAX_PHOTO_BYTES,
                                        helperText: 'JPG / PNG / WEBP (Max 2 MB)',
                                        previewUrl: photoPreviewUrl,
                                        fileObj: form.profile_photo,
                                    })}
                                    {renderUploadCard({
                                        fieldKey: 'pancard',
                                        label: 'PAN Card Document',
                                        accept: '.pdf,.jpg,.jpeg,.png',
                                        maxBytes: MAX_DOC_BYTES,
                                        helperText: 'PDF / JPG / PNG (Max 5 MB)',
                                        previewUrl: panPreviewUrl,
                                        fileObj: form.pancard,
                                    })}
                                    {renderUploadCard({
                                        fieldKey: 'addhar_card',
                                        label: 'Aadhaar Card Document',
                                        accept: '.pdf,.jpg,.jpeg,.png',
                                        maxBytes: MAX_DOC_BYTES,
                                        helperText: 'PDF / JPG / PNG (Max 5 MB)',
                                        previewUrl: aadhaarPreviewUrl,
                                        fileObj: form.addhar_card,
                                    })}
                                </FormGrid>
                            </div>
                        )}
                    </form>
                )}
            </Modal>

            {/* Assign Store Modal (Interactive user picker, zero raw IDs) */}
            <Modal
                open={assignModalOpen}
                onClose={() => !assignBusy && setAssignModalOpen(false)}
                title="Assign User to Store"
                subtitle={`Target Store: ${activeStoreName}`}
                size="md"
                disableBackdropClose={assignBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setAssignModalOpen(false)} disabled={assignBusy}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            loading={assignBusy}
                            disabled={assignLoading || !selectedCandidateId}
                            onClick={handleConfirmAssignStore}
                        >
                            {assignBusy ? 'Assigning…' : `Assign to ${activeStoreName}`}
                        </Button>
                    </>
                }
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <SearchInput
                        value={assignSearch}
                        onChange={(e) => setAssignSearch(e.target.value)}
                        onClear={() => setAssignSearch('')}
                        placeholder="Search user by name, email, role, or current store…"
                        disabled={assignLoading}
                    />

                    {assignLoading ? (
                        <div style={{ padding: 28, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                            Loading available users…
                        </div>
                    ) : filteredAssignCandidates.length === 0 ? (
                        <div
                            style={{
                                padding: 24,
                                textAlign: 'center',
                                background: '#f8fafc',
                                borderRadius: 10,
                                border: '1px solid #e2e8f0',
                                color: '#64748b',
                                fontSize: 13,
                            }}
                        >
                            {assignCandidates.length === 0
                                ? `All available users are already assigned to ${activeStoreName}.`
                                : 'No users match your search filter.'}
                        </div>
                    ) : (
                        <div
                            style={{
                                maxHeight: 260,
                                overflowY: 'auto',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                            }}
                        >
                            {filteredAssignCandidates.map((c) => {
                                const selected = String(selectedCandidateId) === String(c.id);
                                return (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => setSelectedCandidateId(String(c.id))}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '10px 12px',
                                            borderRadius: 10,
                                            border: selected ? '1.5px solid #4f46e5' : '1px solid #e2e8f0',
                                            background: selected ? '#eef2ff' : '#ffffff',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 10,
                                        }}
                                    >
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>
                                                {c.full_name}
                                            </div>
                                            <div style={{ fontSize: 12, color: '#64748b' }}>
                                                {c.email}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                            <StatusBadge variant="indigo" label={c.roleName} />
                                            <StatusBadge
                                                variant={c.currentStoreLabel === 'Unassigned' ? 'warning' : 'neutral'}
                                                label={c.currentStoreLabel}
                                            />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <InlineAlert variant="error" message={assignError} />
                </div>
            </Modal>

            {/* Remove Store Confirmation */}
            <ConfirmDialog
                open={Boolean(removeStoreTarget)}
                onClose={() => !removeStoreBusy && setRemoveStoreTarget(null)}
                onConfirm={handleConfirmRemoveStore}
                title="Remove User from Store"
                message={
                    removeStoreTarget
                        ? `Remove "${removeStoreTarget.full_name}" from ${activeStoreName}? Their assigned store will be cleared.`
                        : ''
                }
                confirmText="Remove from Store"
                variant="danger"
                loading={removeStoreBusy}
            />

            {/* Delete User Confirmation */}
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => !deleteBusy && setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title="Delete User"
                message={
                    deleteTarget
                        ? `Permanently delete user "${deleteTarget.full_name}" (${deleteTarget.email})? This action cannot be undone.`
                        : ''
                }
                confirmText="Delete User"
                variant="danger"
                loading={deleteBusy}
            />
        </BillingPageShell>
    );
};

export default UserManagement;
