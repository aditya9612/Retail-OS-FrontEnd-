import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsArrowRepeat,
    BsBoxArrowInRight,
    BsBoxArrowRight,
    BsCalendarWeek,
    BsClockHistory,
    BsPencilFill,
    BsPeopleFill,
    BsPlus,
    BsShieldCheck,
    BsToggleOff,
    BsToggleOn,
    BsTrashFill,
    BsX,
} from 'react-icons/bs';
import { useAuth } from '../../../context/AuthContext';
import { storeService } from '../../../services/storeService';
import userService from '../../../services/userService';
import {
    ATTENDANCE_STATUS_OPTIONS,
    ROSTER_STATUS_OPTIONS,
    checkInStaffAttendance,
    checkOutStaffAttendance,
    createStaffRoster,
    deleteStaffRoster,
    getStaffAttendance,
    getStaffRosters,
    inspectAttendanceBackendPermissions,
    markStaffAttendance,
    updateStaffRoster,
} from '../../../services/staffAttendanceService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    ConfirmDialog,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageHeader,
    SearchInput,
    SectionCard,
    SelectInput,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const EXCLUDED_STAFF_ROLES = new Set([
    'superadmin',
    'super_admin',
    'owner',
    'admin',
    'manager',
    'store_manager',
    'customer',
]);

const ATTENDANCE_BADGE_STYLES = {
    present: { bg: '#ecfdf5', color: '#047857' },
    late: { bg: '#fffbeb', color: '#b45309' },
    half_day: { bg: '#eef2ff', color: '#4338ca' },
    absent: { bg: '#fef2f2', color: '#dc2626' },
    on_leave: { bg: '#f1f5f9', color: '#475569' },
};

const ROSTER_BADGE_STYLES = {
    scheduled: { bg: '#eef2ff', color: '#4338ca' },
    completed: { bg: '#ecfdf5', color: '#047857' },
    cancelled: { bg: '#f1f5f9', color: '#64748b' },
    absent: { bg: '#fef2f2', color: '#dc2626' },
};

const extractTimeHHMM = (isoOrTime) => {
    if (!isoOrTime) return '';
    const str = String(isoOrTime);
    const tMatch = str.match(/T(\d{2}:\d{2})/);
    if (tMatch) return tMatch[1];
    const hMatch = str.match(/^(\d{2}:\d{2})/);
    return hMatch ? hMatch[1] : '';
};

const toIsoDateTime = (dateStr, hhmm) => {
    if (!dateStr || !hhmm) return null;
    const clean = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
    return `${dateStr}T${clean}`;
};

const toApiTime = (hhmm) => {
    if (!hhmm) return '';
    return hhmm.length === 5 ? `${hhmm}:00` : hhmm;
};

const formatWorkedMinutes = (mins) => {
    if (mins === null || mins === undefined) return '—';
    const num = Number(mins);
    if (!Number.isFinite(num) || num < 0) return '—';
    const hrs = Math.floor(num / 60);
    const rem = num % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
};

const ManagerStaffPage = () => {
    const { storeId, user, hasAnyPermission } = useAuth();

    const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'attendance' | 'rosters'

    // Dynamic permission discovery from backend /roles/permissions & /roles/matrix
    const [permAudit, setPermAudit] = useState({ discoveredCodes: [], loaded: false });

    // ── Staff Directory State (Existing) ───────────────────────────────────
    const [staff, setStaff] = useState([]);
    const [roles, setRoles] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState(null);
    const [form, setForm] = useState({ full_name: '', email: '', phone: '', role_id: '', password: '' });
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});

    // ── Attendance State (GET /staff-attendance, POST /mark, /check-in, /check-out) ─
    const [attRows, setAttRows] = useState([]);
    const [attTotal, setAttTotal] = useState(0);
    const [attTotalPages, setAttTotalPages] = useState(1);
    const [attPage, setAttPage] = useState(1);
    const [attPageSize, setAttPageSize] = useState(20);
    const [attLoading, setAttLoading] = useState(false);
    const [attError, setAttError] = useState('');
    const [attFilters, setAttFilters] = useState({ user_id: '', status: 'all', date_from: '', date_to: '' });

    const [selfCheckBusy, setSelfCheckBusy] = useState(false);
    const [selfCheckNote, setSelfCheckNote] = useState('');

    const [markModalOpen, setMarkModalOpen] = useState(false);
    const [markForm, setMarkForm] = useState({
        user_id: '',
        attendance_date: new Date().toISOString().slice(0, 10),
        status: 'present',
        check_in_time: '',
        check_out_time: '',
        notes: '',
    });
    const [markBusy, setMarkBusy] = useState(false);
    const [markErr, setMarkErr] = useState('');
    const [markFieldErrs, setMarkFieldErrs] = useState({});

    // ── Rosters State (GET/POST /rosters, PUT/DELETE /rosters/{schedule_id}) ─
    const [rosterRows, setRosterRows] = useState([]);
    const [rosterTotal, setRosterTotal] = useState(0);
    const [rosterTotalPages, setRosterTotalPages] = useState(1);
    const [rosterPage, setRosterPage] = useState(1);
    const [rosterPageSize, setRosterPageSize] = useState(20);
    const [rosterLoading, setRosterLoading] = useState(false);
    const [rosterError, setRosterError] = useState('');
    const [rosterFilters, setRosterFilters] = useState({ user_id: '', status: 'all', date_from: '', date_to: '' });

    const [rosterModalOpen, setRosterModalOpen] = useState(false);
    const [editingRoster, setEditingRoster] = useState(null);
    const [rosterForm, setRosterForm] = useState({
        user_id: '',
        shift_date: new Date().toISOString().slice(0, 10),
        shift_name: 'Regular',
        start_time: '09:00',
        end_time: '18:00',
        status: 'scheduled',
        notes: '',
    });
    const [rosterBusy, setRosterBusy] = useState(false);
    const [rosterErr, setRosterErr] = useState('');
    const [rosterFieldErrs, setRosterFieldErrs] = useState({});
    const [deleteRosterTarget, setDeleteRosterTarget] = useState(null);
    const [deleteRosterBusy, setDeleteRosterBusy] = useState(false);

    // Inspect dynamic backend permission codes once
    useEffect(() => {
        let active = true;
        inspectAttendanceBackendPermissions()
            .then((res) => {
                if (active) {
                    setPermAudit({ discoveredCodes: res.discoveredCodes || [], loaded: true });
                }
            })
            .catch(() => {
                if (active) setPermAudit({ discoveredCodes: [], loaded: true });
            });
        return () => { active = false; };
    }, []);

    // Helper: if backend permission catalog returned explicit codes matching an action, enforce hasAnyPermission against them;
    // otherwise rely on backend enforcement and surface 403 cleanly without inventing permission strings.
    const checkDiscoveredPerm = useCallback(
        (regex) => {
            const matching = permAudit.discoveredCodes.filter((c) => regex.test(String(c).toLowerCase()));
            if (matching.length > 0) {
                return hasAnyPermission(matching);
            }
            return true;
        },
        [permAudit.discoveredCodes, hasAnyPermission]
    );

    const canSelfCheckInOut = useMemo(() => {
        if (!user?.id || !storeId) return false;
        const selfCodes = permAudit.discoveredCodes.filter((c) =>
            /check.?in|self|attendance/.test(String(c).toLowerCase())
        );
        if (selfCodes.length > 0) {
            return hasAnyPermission(selfCodes);
        }
        return true;
    }, [user?.id, storeId, permAudit.discoveredCodes, hasAnyPermission]);

    const staffById = useMemo(() => {
        const map = new Map();
        staff.forEach((m) => {
            if (m?.id != null) map.set(Number(m.id), m);
        });
        if (user?.id != null && !map.has(Number(user.id))) {
            map.set(Number(user.id), user);
        }
        return map;
    }, [staff, user]);

    const resolveStaffLabel = useCallback(
        (uid) => {
            const member = staffById.get(Number(uid));
            return member?.full_name || member?.name || `Staff #${uid}`;
        },
        [staffById]
    );

    // ── Load Staff Directory & Roles ────────────────────────────────────────
    const loadStaffAndRoles = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError('');
        try {
            const [staffRes, rolesRes] = await Promise.all([
                storeService.getStoreStaff(storeId).catch(async () => {
                    const fallback = await userService.getUsersByStore({ store_id: storeId });
                    return fallback?.data || fallback;
                }),
                userService.getRoles().catch(() => ({ data: [] })),
            ]);

            const rawStaff = Array.isArray(staffRes)
                ? staffRes
                : (staffRes?.staff || staffRes?.items || staffRes?.data || []);
            setStaff(rawStaff);

            const rawRolesData = rolesRes?.data || rolesRes;
            const rawRoles = Array.isArray(rawRolesData)
                ? rawRolesData
                : (rawRolesData?.items || rawRolesData?.roles || rawRolesData?.data || []);
            const allowedRoles = rawRoles.filter(
                (r) => !EXCLUDED_STAFF_ROLES.has(String(r?.name || '').trim().toLowerCase())
            );
            setRoles(allowedRoles);
        } catch (err) {
            setError(extractManagerError(err, 'Failed to fetch branch staff directory.').message);
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadStaffAndRoles();
    }, [loadStaffAndRoles]);

    // ── Load Staff Attendance ───────────────────────────────────────────────
    const loadAttendance = useCallback(async () => {
        if (!storeId) return;
        setAttLoading(true);
        setAttError('');
        try {
            const res = await getStaffAttendance({
                store_id: storeId,
                user_id: attFilters.user_id || undefined,
                status: attFilters.status,
                date_from: attFilters.date_from || undefined,
                date_to: attFilters.date_to || undefined,
                page: attPage,
                page_size: attPageSize,
            });
            const norm = normalizeListResponse(res, attPageSize);
            setAttRows(norm.items);
            setAttTotal(norm.total);
            setAttTotalPages(norm.totalPages);
        } catch (err) {
            setAttError(extractManagerError(err, 'Failed to load branch staff attendance records.').message);
        } finally {
            setAttLoading(false);
        }
    }, [storeId, attFilters, attPage, attPageSize]);

    useEffect(() => {
        if (activeTab === 'attendance') {
            loadAttendance();
        }
    }, [activeTab, loadAttendance]);

    // ── Load Staff Rosters ──────────────────────────────────────────────────
    const loadRosters = useCallback(async () => {
        if (!storeId) return;
        setRosterLoading(true);
        setRosterError('');
        try {
            const res = await getStaffRosters({
                store_id: storeId,
                user_id: rosterFilters.user_id || undefined,
                status: rosterFilters.status,
                date_from: rosterFilters.date_from || undefined,
                date_to: rosterFilters.date_to || undefined,
                page: rosterPage,
                page_size: rosterPageSize,
            });
            const norm = normalizeListResponse(res, rosterPageSize);
            setRosterRows(norm.items);
            setRosterTotal(norm.total);
            setRosterTotalPages(norm.totalPages);
        } catch (err) {
            setRosterError(extractManagerError(err, 'Failed to load branch shift rosters.').message);
        } finally {
            setRosterLoading(false);
        }
    }, [storeId, rosterFilters, rosterPage, rosterPageSize]);

    useEffect(() => {
        if (activeTab === 'rosters') {
            loadRosters();
        }
    }, [activeTab, loadRosters]);

    // ── Staff Directory Handlers (Preserved Unchanged) ──────────────────────
    const filteredStaff = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return staff;
        return staff.filter(
            (s) =>
                String(s.full_name || '').toLowerCase().includes(q) ||
                String(s.email || '').toLowerCase().includes(q) ||
                String(s.phone || '').toLowerCase().includes(q)
        );
    }, [staff, search]);

    const openCreate = () => {
        setEditingStaff(null);
        setForm({ full_name: '', email: '', phone: '', role_id: roles[0]?.id ? String(roles[0].id) : '', password: '' });
        setFormError('');
        setFieldErrors({});
        setModalOpen(true);
    };

    const openEdit = (member) => {
        setEditingStaff(member);
        setForm({
            full_name: member.full_name || '',
            email: member.email || '',
            phone: member.phone || '',
            role_id: String(member.role_id || member.role?.id || ''),
            password: '',
        });
        setFormError('');
        setFieldErrors({});
        setModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setFormError('');
        setFieldErrors({});
        try {
            if (editingStaff) {
                const updatePayload = {
                    full_name: form.full_name.trim(),
                    ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
                    role_id: Number(form.role_id),
                    store_id: Number(storeId),
                    ...(form.password.trim() ? { password: form.password.trim() } : {}),
                };
                await userService.update(editingStaff.id, updatePayload);
                toast.success('Branch staff member updated.');
            } else {
                const formData = new FormData();
                formData.append('full_name', form.full_name.trim());
                formData.append('email', form.email.trim().toLowerCase());
                if (form.phone.trim()) formData.append('phone', form.phone.trim());
                formData.append('role_id', String(Number(form.role_id)));
                formData.append('store_id', String(Number(storeId)));
                formData.append('password', form.password);
                await userService.create(formData);
                toast.success('Branch staff member created.');
            }
            setModalOpen(false);
            loadStaffAndRoles();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save staff member.');
            setFormError(parsed.message);
            setFieldErrors(parsed.fieldErrors);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (member) => {
        if (busyId) return;
        setBusyId(member.id);
        try {
            if (member.is_active) {
                await userService.deactivate(member.id);
                toast.success(`${member.full_name} deactivated.`);
            } else {
                await userService.activate(member.id);
                toast.success(`${member.full_name} activated.`);
            }
            loadStaffAndRoles();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not change staff status.').message);
        } finally {
            setBusyId(null);
        }
    };

    // ── Attendance Action Handlers ──────────────────────────────────────────
    const handleSelfCheckIn = async () => {
        if (selfCheckBusy || !storeId) return;
        setSelfCheckBusy(true);
        try {
            await checkInStaffAttendance({ store_id: Number(storeId), notes: selfCheckNote });
            toast.success('Checked in successfully.');
            setSelfCheckNote('');
            loadAttendance();
        } catch (err) {
            toast.error(extractManagerError(err, 'Self check-in failed.').message);
        } finally {
            setSelfCheckBusy(false);
        }
    };

    const handleSelfCheckOut = async () => {
        if (selfCheckBusy) return;
        setSelfCheckBusy(true);
        try {
            await checkOutStaffAttendance({ notes: selfCheckNote });
            toast.success('Checked out successfully.');
            setSelfCheckNote('');
            loadAttendance();
        } catch (err) {
            toast.error(extractManagerError(err, 'Self check-out failed.').message);
        } finally {
            setSelfCheckBusy(false);
        }
    };

    const openMarkModal = (row = null) => {
        setMarkForm({
            user_id: row?.user_id ? String(row.user_id) : (staff[0]?.id ? String(staff[0].id) : ''),
            attendance_date: row?.attendance_date || new Date().toISOString().slice(0, 10),
            status: row?.status || 'present',
            check_in_time: extractTimeHHMM(row?.check_in_at),
            check_out_time: extractTimeHHMM(row?.check_out_at),
            notes: row?.notes || '',
        });
        setMarkErr('');
        setMarkFieldErrs({});
        setMarkModalOpen(true);
    };

    const handleMarkSubmit = async (e) => {
        e.preventDefault();
        if (markBusy) return;
        if (!markForm.user_id || !markForm.attendance_date || !markForm.status) {
            setMarkErr('Staff member, date, and attendance status are required.');
            return;
        }
        setMarkBusy(true);
        setMarkErr('');
        setMarkFieldErrs({});
        try {
            await markStaffAttendance({
                user_id: Number(markForm.user_id),
                store_id: Number(storeId),
                attendance_date: markForm.attendance_date,
                status: markForm.status,
                check_in_at: toIsoDateTime(markForm.attendance_date, markForm.check_in_time),
                check_out_at: toIsoDateTime(markForm.attendance_date, markForm.check_out_time),
                notes: markForm.notes,
            });
            toast.success('Staff attendance saved.');
            setMarkModalOpen(false);
            loadAttendance();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to mark attendance.');
            setMarkErr(parsed.message);
            setMarkFieldErrs(parsed.fieldErrors);
        } finally {
            setMarkBusy(false);
        }
    };

    // ── Roster Action Handlers ──────────────────────────────────────────────
    const openRosterModal = (row = null) => {
        setEditingRoster(row);
        setRosterForm({
            user_id: row?.user_id ? String(row.user_id) : (staff[0]?.id ? String(staff[0].id) : ''),
            shift_date: row?.shift_date || new Date().toISOString().slice(0, 10),
            shift_name: row?.shift_name || 'Regular',
            start_time: extractTimeHHMM(row?.start_time) || '09:00',
            end_time: extractTimeHHMM(row?.end_time) || '18:00',
            status: row?.status || 'scheduled',
            notes: row?.notes || '',
        });
        setRosterErr('');
        setRosterFieldErrs({});
        setRosterModalOpen(true);
    };

    const handleRosterSubmit = async (e) => {
        e.preventDefault();
        if (rosterBusy) return;
        const cleanShiftName = rosterForm.shift_name.trim();
        if (cleanShiftName.length < 2) {
            setRosterFieldErrs({ shift_name: 'Shift name must be at least 2 characters.' });
            return;
        }
        if (!rosterForm.shift_date || !rosterForm.start_time || !rosterForm.end_time) {
            setRosterErr('Shift date, start time, and end time are required.');
            return;
        }
        setRosterBusy(true);
        setRosterErr('');
        setRosterFieldErrs({});
        try {
            if (editingRoster) {
                await updateStaffRoster(editingRoster.id, {
                    shift_date: rosterForm.shift_date,
                    shift_name: cleanShiftName,
                    start_time: toApiTime(rosterForm.start_time),
                    end_time: toApiTime(rosterForm.end_time),
                    status: rosterForm.status,
                    notes: rosterForm.notes,
                });
                toast.success(`Roster #${editingRoster.id} updated.`);
            } else {
                if (!rosterForm.user_id) {
                    setRosterFieldErrs({ user_id: 'Select a branch staff member.' });
                    setRosterBusy(false);
                    return;
                }
                await createStaffRoster({
                    user_id: Number(rosterForm.user_id),
                    store_id: Number(storeId),
                    shift_date: rosterForm.shift_date,
                    shift_name: cleanShiftName,
                    start_time: toApiTime(rosterForm.start_time),
                    end_time: toApiTime(rosterForm.end_time),
                    notes: rosterForm.notes,
                });
                toast.success('Shift roster scheduled.');
            }
            setRosterModalOpen(false);
            loadRosters();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save shift roster.');
            setRosterErr(parsed.message);
            setRosterFieldErrs(parsed.fieldErrors);
        } finally {
            setRosterBusy(false);
        }
    };

    const handleConfirmDeleteRoster = async () => {
        if (!deleteRosterTarget || deleteRosterBusy) return;
        setDeleteRosterBusy(true);
        try {
            await deleteStaffRoster(deleteRosterTarget.id);
            toast.success(`Roster #${deleteRosterTarget.id} deleted.`);
            setDeleteRosterTarget(null);
            loadRosters();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to delete shift roster.').message);
        } finally {
            setDeleteRosterBusy(false);
        }
    };

    // ── Table Column Definitions ────────────────────────────────────────────
    const staffColumns = [
        {
            key: 'full_name',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{r.full_name || '—'}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.email}</div>
                </div>
            ),
        },
        { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
        {
            key: 'role',
            label: 'Role',
            render: (r) => {
                const rName = typeof r.role === 'object' ? r.role?.name : (r.role || r.role_name || '—');
                return (
                    <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: '#eef2ff', color: '#4338ca' }}>
                        {String(rName).toUpperCase()}
                    </span>
                );
            },
        },
        {
            key: 'is_active',
            label: 'Status',
            render: (r) => (
                <span style={{ fontWeight: 700, fontSize: 12, color: r.is_active ? '#047857' : '#dc2626' }}>
                    {r.is_active ? 'Active' : 'Inactive'}
                </span>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => {
                const roleName = String(typeof r.role === 'object' ? r.role?.name : r.role || '').toLowerCase();
                const isProtected = EXCLUDED_STAFF_ROLES.has(roleName) && roleName !== 'customer';
                return (
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                        <PermissionGate permission="users:update">
                            <button
                                type="button"
                                disabled={isProtected}
                                onClick={() => openEdit(r)}
                                style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: isProtected ? 'not-allowed' : 'pointer', opacity: isProtected ? 0.5 : 1, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                                <BsPencilFill size={11} /> Edit
                            </button>
                            <button
                                type="button"
                                disabled={busyId === r.id || isProtected}
                                onClick={() => handleToggleStatus(r)}
                                style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: isProtected ? 'not-allowed' : 'pointer', opacity: isProtected ? 0.5 : 1, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                                {r.is_active ? <BsToggleOn size={15} color="#059669" /> : <BsToggleOff size={15} color="#64748b" />}
                                {r.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                        </PermissionGate>
                    </div>
                );
            },
        },
    ];

    const attendanceColumns = [
        {
            key: 'user_id',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{resolveStaffLabel(r.user_id)}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>ID #{r.user_id}{r.schedule_id ? ` · Schedule #${r.schedule_id}` : ''}</div>
                </div>
            ),
        },
        { key: 'attendance_date', label: 'Date', render: (r) => r.attendance_date || '—' },
        {
            key: 'status',
            label: 'Status',
            render: (r) => {
                const st = String(r.status || '').toLowerCase();
                const badge = ATTENDANCE_BADGE_STYLES[st] || { bg: '#f1f5f9', color: '#475569' };
                return (
                    <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: badge.bg, color: badge.color }}>
                        {st.replace('_', ' ').toUpperCase()}
                    </span>
                );
            },
        },
        {
            key: 'check_in_at',
            label: 'Check In',
            render: (r) => (r.check_in_at ? new Date(r.check_in_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'),
        },
        {
            key: 'check_out_at',
            label: 'Check Out',
            render: (r) => (r.check_out_at ? new Date(r.check_out_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'),
        },
        { key: 'worked_minutes', label: 'Worked', render: (r) => formatWorkedMinutes(r.worked_minutes) },
        { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) =>
                checkDiscoveredPerm(/mark|override|update|write|manage|attendance/) ? (
                    <button
                        type="button"
                        onClick={() => openMarkModal(r)}
                        style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                        <BsPencilFill size={11} /> Override
                    </button>
                ) : null,
        },
    ];

    const rosterColumns = [
        {
            key: 'user_id',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{resolveStaffLabel(r.user_id)}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>ID #{r.user_id}</div>
                </div>
            ),
        },
        { key: 'shift_date', label: 'Shift Date', render: (r) => r.shift_date || '—' },
        { key: 'shift_name', label: 'Shift Name', render: (r) => <strong>{r.shift_name || 'Regular'}</strong> },
        {
            key: 'time',
            label: 'Timings',
            render: (r) => `${extractTimeHHMM(r.start_time) || r.start_time} – ${extractTimeHHMM(r.end_time) || r.end_time}`,
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => {
                const st = String(r.status || '').toLowerCase();
                const badge = ROSTER_BADGE_STYLES[st] || { bg: '#f1f5f9', color: '#475569' };
                return (
                    <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: badge.bg, color: badge.color }}>
                        {st.toUpperCase()}
                    </span>
                );
            },
        },
        { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
                <div style={{ display: 'inline-flex', gap: 6 }}>
                    {checkDiscoveredPerm(/roster|schedule|update|write|manage/) && (
                        <button
                            type="button"
                            onClick={() => openRosterModal(r)}
                            style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                            <BsPencilFill size={11} /> Edit
                        </button>
                    )}
                    {checkDiscoveredPerm(/roster|schedule|delete|manage/) && (
                        <button
                            type="button"
                            onClick={() => setDeleteRosterTarget(r)}
                            style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                            <BsTrashFill size={11} /> Delete
                        </button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div>
            {/* Header */}
            <PageHeader
                title="Branch Staff, Attendance & Rosters"
                subtitle={`Manage Cashiers, branch attendance logs, and shift schedules locked to Store #${storeId}`}
                actions={
                    <>
                        {activeTab === 'directory' && (
                            <>
                                <Button variant="secondary" onClick={loadStaffAndRoles} loading={loading} icon={<BsArrowRepeat size={14} />}>
                                    Refresh
                                </Button>
                                <PermissionGate permission="users:create">
                                    <Button variant="primary" onClick={openCreate} icon={<BsPlus size={16} />}>
                                        Add Branch Staff
                                    </Button>
                                </PermissionGate>
                            </>
                        )}

                        {activeTab === 'attendance' && (
                            <>
                                <Button variant="secondary" onClick={loadAttendance} loading={attLoading} icon={<BsArrowRepeat size={14} />}>
                                    Refresh
                                </Button>
                                {checkDiscoveredPerm(/mark|override|create|write|manage|attendance/) && (
                                    <Button variant="primary" onClick={() => openMarkModal()} icon={<BsPlus size={16} />}>
                                        Mark Attendance
                                    </Button>
                                )}
                            </>
                        )}

                        {activeTab === 'rosters' && (
                            <>
                                <Button variant="secondary" onClick={loadRosters} loading={rosterLoading} icon={<BsArrowRepeat size={14} />}>
                                    Refresh
                                </Button>
                                {checkDiscoveredPerm(/roster|schedule|create|write|manage/) && (
                                    <Button variant="primary" onClick={() => openRosterModal()} icon={<BsPlus size={16} />}>
                                        Create Shift Roster
                                    </Button>
                                )}
                            </>
                        )}
                    </>
                }
            />

            {/* Sub-navigation Tabs */}
            <TabGroup
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'directory', label: 'Staff Directory', icon: <BsPeopleFill size={14} /> },
                    { id: 'attendance', label: 'Staff Attendance', icon: <BsClockHistory size={14} /> },
                    { id: 'rosters', label: 'Shift Rosters', icon: <BsCalendarWeek size={14} /> },
                ]}
            />

            {/* TAB 1: Staff Directory (Preserved) */}
            {activeTab === 'directory' && (
                <ManagerDataTable
                    columns={staffColumns}
                    rows={filteredStaff}
                    loading={loading}
                    error={error}
                    onRetry={loadStaffAndRoles}
                    total={filteredStaff.length}
                    emptyText="No staff assigned to this branch yet."
                    toolbar={
                        <SearchInput
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onClear={() => setSearch('')}
                            placeholder="Search staff by name, email, or phone…"
                        />
                    }
                />
            )}

            {/* TAB 2: Staff Attendance */}
            {activeTab === 'attendance' && (
                <>
                    {canSelfCheckInOut && (
                        <SectionCard style={{ marginBottom: 14, padding: '12px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                                <div style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
                                    Self Attendance ({user?.full_name || user?.name || 'Current User'} · Store #{storeId})
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <TextInput
                                        type="text"
                                        value={selfCheckNote}
                                        onChange={(e) => setSelfCheckNote(e.target.value)}
                                        placeholder="Optional check-in / check-out note…"
                                        style={{ minWidth: 200, width: 'auto', height: 34 }}
                                    />
                                    <Button variant="success" size="sm" loading={selfCheckBusy} onClick={handleSelfCheckIn} icon={<BsBoxArrowInRight size={13} />}>
                                        Check In
                                    </Button>
                                    <Button variant="secondary" size="sm" loading={selfCheckBusy} onClick={handleSelfCheckOut} icon={<BsBoxArrowRight size={13} />}>
                                        Check Out
                                    </Button>
                                </div>
                            </div>
                        </SectionCard>
                    )}

                    <ManagerDataTable
                        columns={attendanceColumns}
                        rows={attRows}
                        loading={attLoading}
                        error={attError}
                        onRetry={loadAttendance}
                        page={attPage}
                        pageSize={attPageSize}
                        total={attTotal}
                        totalPages={attTotalPages}
                        onPageChange={setAttPage}
                        onPageSizeChange={(s) => {
                            setAttPageSize(s);
                            setAttPage(1);
                        }}
                        emptyText="No attendance records match the selected branch filters."
                        toolbar={
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
                                <SelectInput
                                    value={attFilters.user_id}
                                    onChange={(e) => {
                                        setAttFilters((p) => ({ ...p, user_id: e.target.value }));
                                        setAttPage(1);
                                    }}
                                    aria-label="Filter by staff"
                                    style={{ width: 'auto', minWidth: 165 }}
                                >
                                    <option value="">All Branch Staff</option>
                                    {staff.map((s) => (
                                        <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                                    ))}
                                </SelectInput>
                                <SelectInput
                                    value={attFilters.status}
                                    onChange={(e) => {
                                        setAttFilters((p) => ({ ...p, status: e.target.value }));
                                        setAttPage(1);
                                    }}
                                    aria-label="Filter by attendance status"
                                    style={{ width: 'auto', minWidth: 145 }}
                                >
                                    <option value="all">All Statuses</option>
                                    {ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </SelectInput>
                                <DateInput
                                    value={attFilters.date_from}
                                    onChange={(e) => {
                                        setAttFilters((p) => ({ ...p, date_from: e.target.value }));
                                        setAttPage(1);
                                    }}
                                    aria-label="Date from"
                                    style={{ width: 'auto' }}
                                />
                                <DateInput
                                    value={attFilters.date_to}
                                    onChange={(e) => {
                                        setAttFilters((p) => ({ ...p, date_to: e.target.value }));
                                        setAttPage(1);
                                    }}
                                    aria-label="Date to"
                                    style={{ width: 'auto' }}
                                />
                            </div>
                        }
                    />
                </>
            )}

            {/* TAB 3: Shift Rosters */}
            {activeTab === 'rosters' && (
                <ManagerDataTable
                    columns={rosterColumns}
                    rows={rosterRows}
                    loading={rosterLoading}
                    error={rosterError}
                    onRetry={loadRosters}
                    page={rosterPage}
                    pageSize={rosterPageSize}
                    total={rosterTotal}
                    totalPages={rosterTotalPages}
                    onPageChange={setRosterPage}
                    onPageSizeChange={(s) => {
                        setRosterPageSize(s);
                        setRosterPage(1);
                    }}
                    emptyText="No shift schedules found for this branch."
                    toolbar={
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
                            <SelectInput
                                value={rosterFilters.user_id}
                                onChange={(e) => {
                                    setRosterFilters((p) => ({ ...p, user_id: e.target.value }));
                                    setRosterPage(1);
                                }}
                                aria-label="Filter roster by staff"
                                style={{ width: 'auto', minWidth: 165 }}
                            >
                                <option value="">All Branch Staff</option>
                                {staff.map((s) => (
                                    <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                                ))}
                            </SelectInput>
                            <SelectInput
                                value={rosterFilters.status}
                                onChange={(e) => {
                                    setRosterFilters((p) => ({ ...p, status: e.target.value }));
                                    setRosterPage(1);
                                }}
                                aria-label="Filter roster by status"
                                style={{ width: 'auto', minWidth: 155 }}
                            >
                                <option value="all">All Roster Statuses</option>
                                {ROSTER_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </SelectInput>
                            <DateInput
                                value={rosterFilters.date_from}
                                onChange={(e) => {
                                    setRosterFilters((p) => ({ ...p, date_from: e.target.value }));
                                    setRosterPage(1);
                                }}
                                aria-label="Roster date from"
                                style={{ width: 'auto' }}
                            />
                            <DateInput
                                value={rosterFilters.date_to}
                                onChange={(e) => {
                                    setRosterFilters((p) => ({ ...p, date_to: e.target.value }));
                                    setRosterPage(1);
                                }}
                                aria-label="Roster date to"
                                style={{ width: 'auto' }}
                            />
                        </div>
                    }
                />
            )}

            {/* Add / Edit Staff Modal (Preserved) */}
            <Modal
                open={modalOpen}
                onClose={() => !saving && setModalOpen(false)}
                title={editingStaff ? 'Edit Branch Staff' : 'Add Branch Staff'}
                size="md"
                disableBackdropClose={saving}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-staff-form" variant="primary" loading={saving}>
                            {saving ? 'Saving…' : 'Save Staff'}
                        </Button>
                    </>
                }
            >
                <InlineAlert
                    variant="success"
                    message={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsShieldCheck size={14} /> Assigned Store locked to Store #{storeId}
                        </span>
                    }
                    style={{ marginBottom: 12 }}
                />

                <form id="mgr-staff-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <FormField label="Full Name" required error={fieldErrors.full_name}>
                        <TextInput type="text" required value={form.full_name} onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))} placeholder="Full Name *" />
                    </FormField>
                    <FormField label="Email" required={!editingStaff} error={fieldErrors.email}>
                        <TextInput type="email" required={!editingStaff} disabled={Boolean(editingStaff)} value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="Email *" />
                    </FormField>
                    <FormField label="Mobile Number">
                        <TextInput type="text" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} placeholder="Mobile Number" />
                    </FormField>
                    <FormField
                        label="Role"
                        required
                        hint={roles.length === 0 ? 'No assignable staff roles returned by /roles.' : ''}
                    >
                        <SelectInput required value={form.role_id} onChange={(e) => setForm((p) => ({ ...p, role_id: e.target.value }))}>
                            <option value="">Select branch role…</option>
                            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </SelectInput>
                    </FormField>
                    {!editingStaff && (
                        <FormField label="Initial Password" required>
                            <TextInput type="password" required value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} placeholder="Initial Password *" />
                        </FormField>
                    )}
                    <InlineAlert variant="error" message={formError} />
                </form>
            </Modal>

            {/* Mark / Override Attendance Modal */}
            <Modal
                open={markModalOpen}
                onClose={() => !markBusy && setMarkModalOpen(false)}
                title="Mark / Override Attendance"
                size="md"
                disableBackdropClose={markBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setMarkModalOpen(false)} disabled={markBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-mark-attendance-form" variant="primary" loading={markBusy}>
                            {markBusy ? 'Saving…' : 'Save Attendance'}
                        </Button>
                    </>
                }
            >
                <InlineAlert
                    variant="success"
                    message={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsShieldCheck size={14} /> Store locked to Store #{storeId}
                        </span>
                    }
                    style={{ marginBottom: 12 }}
                />

                <form id="mgr-mark-attendance-form" onSubmit={handleMarkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <FormField label="Staff Member" required error={markFieldErrs.user_id}>
                        <SelectInput required value={markForm.user_id} onChange={(e) => setMarkForm((p) => ({ ...p, user_id: e.target.value }))}>
                            <option value="">Select staff member…</option>
                            {staff.map((s) => (
                                <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                            ))}
                        </SelectInput>
                    </FormField>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Date" required error={markFieldErrs.attendance_date}>
                            <DateInput required value={markForm.attendance_date} onChange={(e) => setMarkForm((p) => ({ ...p, attendance_date: e.target.value }))} />
                        </FormField>
                        <FormField label="Status" required error={markFieldErrs.status}>
                            <SelectInput required value={markForm.status} onChange={(e) => setMarkForm((p) => ({ ...p, status: e.target.value }))}>
                                {ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Check-In Time">
                            <TextInput type="time" value={markForm.check_in_time} onChange={(e) => setMarkForm((p) => ({ ...p, check_in_time: e.target.value }))} />
                        </FormField>
                        <FormField label="Check-Out Time">
                            <TextInput type="time" value={markForm.check_out_time} onChange={(e) => setMarkForm((p) => ({ ...p, check_out_time: e.target.value }))} />
                        </FormField>
                    </div>

                    <FormField label="Notes">
                        <TextareaInput
                            rows={2}
                            maxLength={500}
                            value={markForm.notes}
                            onChange={(e) => setMarkForm((p) => ({ ...p, notes: e.target.value }))}
                            placeholder="Attendance notes (optional, max 500 chars)…"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={markErr} />
                </form>
            </Modal>

            {/* Create / Edit Shift Roster Modal */}
            <Modal
                open={rosterModalOpen}
                onClose={() => !rosterBusy && setRosterModalOpen(false)}
                title={editingRoster ? `Edit Roster #${editingRoster.id}` : 'Create Shift Roster'}
                size="md"
                disableBackdropClose={rosterBusy}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setRosterModalOpen(false)} disabled={rosterBusy}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-roster-form" variant="primary" loading={rosterBusy}>
                            {rosterBusy ? 'Saving…' : 'Save Roster'}
                        </Button>
                    </>
                }
            >
                <form id="mgr-roster-form" onSubmit={handleRosterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    {!editingRoster && (
                        <FormField label="Staff Member" required error={rosterFieldErrs.user_id}>
                            <SelectInput required value={rosterForm.user_id} onChange={(e) => setRosterForm((p) => ({ ...p, user_id: e.target.value }))}>
                                <option value="">Select staff member…</option>
                                {staff.map((s) => (
                                    <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Shift Date" required error={rosterFieldErrs.shift_date}>
                            <DateInput required value={rosterForm.shift_date} onChange={(e) => setRosterForm((p) => ({ ...p, shift_date: e.target.value }))} />
                        </FormField>
                        <FormField label="Shift Name" required error={rosterFieldErrs.shift_name}>
                            <TextInput
                                type="text"
                                required
                                minLength={2}
                                maxLength={50}
                                value={rosterForm.shift_name}
                                onChange={(e) => setRosterForm((p) => ({ ...p, shift_name: e.target.value }))}
                                placeholder="e.g., Morning / Regular"
                            />
                        </FormField>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField label="Start Time" required>
                            <TextInput type="time" required value={rosterForm.start_time} onChange={(e) => setRosterForm((p) => ({ ...p, start_time: e.target.value }))} />
                        </FormField>
                        <FormField label="End Time" required>
                            <TextInput type="time" required value={rosterForm.end_time} onChange={(e) => setRosterForm((p) => ({ ...p, end_time: e.target.value }))} />
                        </FormField>
                    </div>

                    {editingRoster && (
                        <FormField label="Roster Status">
                            <SelectInput value={rosterForm.status} onChange={(e) => setRosterForm((p) => ({ ...p, status: e.target.value }))}>
                                {ROSTER_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                    )}

                    <FormField label="Shift Notes">
                        <TextareaInput
                            rows={2}
                            maxLength={500}
                            value={rosterForm.notes}
                            onChange={(e) => setRosterForm((p) => ({ ...p, notes: e.target.value }))}
                            placeholder="Shift notes (optional)…"
                        />
                    </FormField>
                    <InlineAlert variant="error" message={rosterErr} />
                </form>
            </Modal>

            {/* Delete Roster Confirmation Modal */}
            <ConfirmDialog
                open={Boolean(deleteRosterTarget)}
                onClose={() => !deleteRosterBusy && setDeleteRosterTarget(null)}
                onConfirm={handleConfirmDeleteRoster}
                title={deleteRosterTarget ? `Delete Shift Roster #${deleteRosterTarget.id}?` : ''}
                message={
                    deleteRosterTarget
                        ? `Remove scheduled shift ${deleteRosterTarget.shift_name} on ${deleteRosterTarget.shift_date} for ${resolveStaffLabel(deleteRosterTarget.user_id)}?`
                        : ''
                }
                confirmText={deleteRosterBusy ? 'Deleting…' : 'Delete Roster'}
                variant="danger"
                loading={deleteRosterBusy}
            />
        </div>
    );
};

export default ManagerStaffPage;
