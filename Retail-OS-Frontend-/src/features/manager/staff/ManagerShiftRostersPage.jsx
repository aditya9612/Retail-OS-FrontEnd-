import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { BsCalendarWeek, BsDownload, BsPencilFill, BsPlus, BsPrinter, BsTrashFill } from 'react-icons/bs';
import {
    ROSTER_STATUS_OPTIONS,
    createStaffRoster,
    deleteStaffRoster,
    getStaffRosters,
    updateStaffRoster,
} from '../../../services/staffAttendanceService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    ConfirmDialog,
    DateInput,
    FormField,
    InlineAlert,
    Modal,
    PageContainer,
    PageHeader,
    SelectInput,
    TextareaInput,
    TextInput,
} from '../../../components/ui';
import {
    ROSTER_BADGE_STYLES,
    extractTimeHHMM,
    toApiTime,
    useBranchStaffDirectory,
} from './staffHelpers';
import './managerStaff.css';

const ManagerShiftRostersPage = () => {
    const { storeId, staff, checkDiscoveredPerm, resolveStaffLabel } = useBranchStaffDirectory();

    const [rosterRows, setRosterRows] = useState([]);
    const [rosterTotal, setRosterTotal] = useState(0);
    const [rosterTotalPages, setRosterTotalPages] = useState(1);
    const [rosterPage, setRosterPage] = useState(1);
    const [rosterPageSize, setRosterPageSize] = useState(20);
    const [rosterLoading, setRosterLoading] = useState(true);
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
    const [calendarWeekStart, setCalendarWeekStart] = useState(() => {
        const date = new Date();
        const day = date.getDay();
        date.setDate(date.getDate() - (day === 0 ? 6 : day - 1));
        date.setHours(0, 0, 0, 0);
        return date;
    });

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
        loadRosters();
    }, [loadRosters]);

    useEffect(() => {
        const timer = window.setInterval(loadRosters, 30000);
        return () => window.clearInterval(timer);
    }, [loadRosters]);

    const calendarDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
        const date = new Date(calendarWeekStart);
        date.setDate(date.getDate() + index);
        return date;
    }), [calendarWeekStart]);

    const toDateKey = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const calendarRosters = useMemo(() => calendarDays.map((day) => ({
        day,
        rows: rosterRows.filter((row) => String(row.shift_date || '').slice(0, 10) === toDateKey(day)),
    })), [calendarDays, rosterRows]);

    const exportRostersCsv = () => {
        const headers = ['Staff Member', 'Shift Date', 'Shift Name', 'Start Time', 'End Time', 'Status', 'Notes'];
        const rows = rosterRows.map((row) => [
            resolveStaffLabel(row.user_id), row.shift_date || '', row.shift_name || 'Regular',
            extractTimeHHMM(row.start_time) || row.start_time || '', extractTimeHHMM(row.end_time) || row.end_time || '',
            row.status || '', row.notes || '',
        ]);
        const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
        const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `shift-rosters-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const printRostersPdf = () => window.print();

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
                toast.success('Roster updated.');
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
            toast.success('Roster deleted.');
            setDeleteRosterTarget(null);
            loadRosters();
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to delete shift roster.').message);
        } finally {
            setDeleteRosterBusy(false);
        }
    };

    const rosterColumns = [
        {
            key: 'user_id',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{resolveStaffLabel(r.user_id)}</strong>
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
                <ActionButtonGroup align="end">
                    {checkDiscoveredPerm(/roster|schedule|update|write|manage/) && (
                        <ActionButton
                            intent="edit"
                            onClick={() => openRosterModal(r)}
                            icon={<BsPencilFill size={11} />}
                        >
                            Edit
                        </ActionButton>
                    )}
                    {checkDiscoveredPerm(/roster|schedule|delete|manage/) && (
                        <ActionButton
                            intent="delete"
                            onClick={() => setDeleteRosterTarget(r)}
                            icon={<BsTrashFill size={11} />}
                        >
                            Delete
                        </ActionButton>
                    )}
                </ActionButtonGroup>
            ),
        },
    ];

    return (
        <PageContainer className="manager-staff-page">
            <PageHeader
                icon={<BsCalendarWeek />}
                title="Shift Rosters"
                subtitle="Plan, update, and publish weekly staff shift schedules for this branch"
                actions={
                    <>
                        <Button variant="secondary" onClick={exportRostersCsv} icon={<BsDownload size={14} />}>Export CSV</Button>
                        <Button variant="secondary" onClick={printRostersPdf} icon={<BsPrinter size={14} />}>Export PDF</Button>
                        {checkDiscoveredPerm(/roster|schedule|create|write|manage/) && (
                            <Button variant="primary" onClick={() => openRosterModal()} icon={<BsPlus size={16} />}>
                                Create Shift Roster
                            </Button>
                        )}
                    </>
                }
            />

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

            <section className="staff-week-calendar" aria-label="Weekly shift calendar">
                <div className="staff-week-calendar__header">
                    <div><h2>Weekly calendar</h2><p>View scheduled shifts by day</p></div>
                    <div className="staff-week-calendar__controls">
                        <Button variant="secondary" onClick={() => setCalendarWeekStart((date) => { const next = new Date(date); next.setDate(next.getDate() - 7); return next; })}>Previous week</Button>
                        <Button variant="secondary" onClick={() => setCalendarWeekStart((date) => { const next = new Date(date); next.setDate(next.getDate() + 7); return next; })}>Next week</Button>
                    </div>
                </div>
                <div className="staff-week-calendar__grid">
                    {calendarRosters.map(({ day, rows }) => (
                        <div className="staff-week-calendar__day" key={toDateKey(day)}>
                            <div className="staff-week-calendar__day-title"><strong>{day.toLocaleDateString(undefined, { weekday: 'short' })}</strong><span>{day.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</span></div>
                            {rows.length === 0 ? <div className="staff-week-calendar__empty">No shifts</div> : rows.map((row) => (
                                <button type="button" className="staff-week-calendar__shift" key={row.id} onClick={() => openRosterModal(row)}>
                                    <strong>{row.shift_name || 'Regular'}</strong><span>{resolveStaffLabel(row.user_id)}</span><small>{extractTimeHHMM(row.start_time) || row.start_time} – {extractTimeHHMM(row.end_time) || row.end_time}</small>
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            </section>

            <Modal
                open={rosterModalOpen}
                onClose={() => !rosterBusy && setRosterModalOpen(false)}
                title={editingRoster ? 'Edit Shift Roster' : 'Create Shift Roster'}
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

            <ConfirmDialog
                open={Boolean(deleteRosterTarget)}
                onClose={() => !deleteRosterBusy && setDeleteRosterTarget(null)}
                onConfirm={handleConfirmDeleteRoster}
                title={deleteRosterTarget ? 'Delete Shift Roster?' : ''}
                message={
                    deleteRosterTarget
                        ? `Remove scheduled shift ${deleteRosterTarget.shift_name} on ${deleteRosterTarget.shift_date} for ${resolveStaffLabel(deleteRosterTarget.user_id)}?`
                        : ''
                }
                confirmText={deleteRosterBusy ? 'Deleting…' : 'Delete Roster'}
                variant="danger"
                loading={deleteRosterBusy}
            />
        </PageContainer>
    );
};

export default ManagerShiftRostersPage;
