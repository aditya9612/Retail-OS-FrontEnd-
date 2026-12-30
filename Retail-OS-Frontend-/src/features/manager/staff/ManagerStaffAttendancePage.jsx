import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsBoxArrowInRight,
    BsBoxArrowRight,
    BsCalendarCheck,
    BsPencilFill,
    BsPlus,
    BsShieldCheck,
} from 'react-icons/bs';
import {
    ATTENDANCE_STATUS_OPTIONS,
    checkInStaffAttendance,
    checkOutStaffAttendance,
    getStaffAttendance,
    markStaffAttendance,
} from '../../../services/staffAttendanceService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    Button,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SectionCard,
    SelectInput,
    TextareaInput,
    TextInput,
} from '../../../components/ui';
import {
    ATTENDANCE_BADGE_STYLES,
    extractTimeHHMM,
    formatWorkedMinutes,
    toIsoDateTime,
    useBranchStaffDirectory,
} from './staffHelpers';
import './managerStaff.css';

const ManagerStaffAttendancePage = () => {
    const {
        storeId,
        user,
        staff,
        checkDiscoveredPerm,
        canSelfCheckInOut,
        resolveStaffLabel,
    } = useBranchStaffDirectory();

    const [attRows, setAttRows] = useState([]);
    const [attTotal, setAttTotal] = useState(0);
    const [attTotalPages, setAttTotalPages] = useState(1);
    const [attPage, setAttPage] = useState(1);
    const [attPageSize, setAttPageSize] = useState(20);
    const [attLoading, setAttLoading] = useState(true);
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
        loadAttendance();
    }, [loadAttendance]);

    useEffect(() => {
        const timer = window.setInterval(loadAttendance, 30000);
        return () => window.clearInterval(timer);
    }, [loadAttendance]);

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

    const attendanceColumns = [
        {
            key: 'user_id',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{resolveStaffLabel(r.user_id)}</strong>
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
                    <ActionButton
                        intent="edit"
                        onClick={() => openMarkModal(r)}
                        icon={<BsPencilFill size={11} />}
                    >
                        Override
                    </ActionButton>
                ) : null,
        },
    ];

    return (
        <PageContainer className="manager-staff-page">
            <PageHeader
                icon={<BsCalendarCheck />}
                title="Staff Attendance"
                subtitle="Record daily check-ins, monitor branch attendance logs, and submit manager overrides"
                actions={
                    <>
                        {checkDiscoveredPerm(/mark|override|create|write|manage|attendance/) && (
                            <Button variant="primary" onClick={() => openMarkModal()} icon={<BsPlus size={16} />}>
                                Mark Attendance
                            </Button>
                        )}
                    </>
                }
            />

            {canSelfCheckInOut && (
                <SectionCard style={{ marginBottom: 14, padding: '12px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
                            Self Attendance ({user?.full_name || user?.name || 'Current User'})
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
                            <BsShieldCheck size={14} /> Current Branch Attendance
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
        </PageContainer>
    );
};

export default ManagerStaffAttendancePage;
